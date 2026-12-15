const mysql = require('mysql2/promise');
const config = require('../../conf/config');

function stripTags(html = '') {
  return String(html || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractSnippets(text, keywords, snippetLen = 40) {
  if (!text) return { snippets: [], foundKws: [] };
  const clean = stripTags(text);
  const lower = clean.toLowerCase();
  const snippets = [];
  const foundKws = new Set();

  for (const kw of keywords) {
    if (!kw) continue;
    const kwLower = kw.toLowerCase();
    let pos = 0;
    while ((pos = lower.indexOf(kwLower, pos)) !== -1) {
      foundKws.add(kw);
      const start = Math.max(0, pos - snippetLen);
      const end = Math.min(clean.length, pos + kw.length + snippetLen);
      let snippet = clean.slice(start, end);
      if (start > 0) snippet = '...' + snippet;
      if (end < clean.length) snippet = snippet + '...';

      for (const k of keywords) {
        if (!k) continue;
        const re = new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        snippet = snippet.replace(re, '<mark class="kw-hl">$&</mark>');
      }
      snippets.push(snippet);
      if (snippets.length >= 2) break;
      pos += kw.length;
    }
  }

  return { snippets, foundKws: Array.from(foundKws) };
}

(async () => {
  const conn = await mysql.createConnection(config.db);
  const kwList = ['开源', '系统'];
  const matchMode = 'or';

  console.log('Testing keyword search for:', kwList, 'mode:', matchMode);

  // Article search
  const artFields = ['title', 'description', 'keywords', 'body'];
  const kwClauses = kwList.map(kw => {
    const escaped = kw.replace(/'/g, "\\'");
    return '(' + artFields.map(f => `\`${f}\` LIKE '%${escaped}%'`).join(' OR ') + ')';
  });
  const whereSql = kwClauses.join(matchMode === 'and' ? ' AND ' : ' OR ');
  const [articles] = await conn.query(`SELECT id, title, description, body, addtime FROM jz_article WHERE ${whereSql} LIMIT 5`);

  console.log(`Found ${articles.length} articles:`);
  for (const art of articles) {
    const combined = `${art.title} | ${art.description || ''} | ${art.body || ''}`;
    const { snippets, foundKws } = extractSnippets(combined, kwList);
    console.log(`  - [Article #${art.id}] ${art.title} (Hits: ${foundKws.join(', ')})`);
    console.log(`    Snippet: ${snippets[0]}`);
  }

  await conn.end();
})();
