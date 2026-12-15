/**
 * 唯一CMS (WeiyiCMS) llms.txt / llms-faq.txt / llms-full.txt 生成器
 * 对应 frphp/extend/LlmsTxt.php
 */
const fs = require('fs');
const path = require('path');
const config = require('../conf/config');
const { M } = require('../core/db');
const Geo = require('./Geo');

class LlmsTxt {
  static VERSION = '1.1.0';

  static siteFacts(conf = {}) {
    const facts = {};
    const map = {
      web_name: 'Name',
      web_tel: 'Phone',
      web_email: 'Email',
      web_address: 'Address',
      web_icc: 'Business registration'
    };
    for (const [k, label] of Object.entries(map)) {
      if (conf[k]) facts[label] = conf[k];
    }
    if (conf.geo_org_desc) {
      facts.About = Geo.plainText(conf.geo_org_desc, 200);
    }
    if (conf.geo_author_name) {
      facts.Author = conf.geo_author_name;
    }
    const sameAs = Geo.splitList(conf.geo_org_sameas || '');
    if (sameAs.length > 0) {
      facts.Profiles = sameAs.join(', ');
    }
    return facts;
  }

  static async buildSections() {
    const out = [];
    try {
      const types = await M('classtype').findAll({ isclose: 0 }, 'orders desc,id asc');
      const siteUrl = Geo.siteUrl();
      for (const t of types) {
        const url = `${siteUrl}/${t.htmlurl}`;
        const desc = t.description ? Geo.plainText(t.description, 160) : (t.seo_classname || t.classname || '');
        out.push({
          id: t.id,
          name: t.classname,
          molds: t.molds,
          htmlurl: t.htmlurl,
          url,
          desc
        });
      }
    } catch (e) {}
    return out;
  }

  static async buildContents(limit = 300) {
    const out = [];
    const siteUrl = Geo.siteUrl();
    const types = await M('classtype').findAll({ isclose: 0 });
    const typeMap = {};
    for (const t of types) typeMap[t.id] = t;

    for (const table of ['article', 'product']) {
      try {
        const rows = await M(table).findAll({ isshow: 1 }, 'istop desc,orders desc,addtime desc,id desc', null, limit);
        for (const r of rows) {
          const t = typeMap[r.tid];
          const htmlurl = r.htmlurl || (t ? t.htmlurl : table);
          const url = r.ownurl ? Geo.normalizeUrl(r.ownurl) : `${siteUrl}/${htmlurl}/${r.id}.html`;
          const desc = r.description ? Geo.plainText(r.description, 150) : Geo.plainText(r.body || '', 150);
          out.push({
            id: r.id,
            table,
            title: r.title,
            url,
            desc,
            body: r.body || '',
            addtime: r.addtime
          });
        }
      } catch (e) {}
    }
    return out.slice(0, limit);
  }

  static async buildFaqs(max = 30) {
    const faqs = [];
    const contents = await LlmsTxt.buildContents(100);
    for (const c of contents) {
      const extracted = Geo.extractQA(c.body || '', 5);
      for (const item of extracted) {
        faqs.push({
          q: item.question,
          a: item.answer,
          title: c.title,
          url: c.url
        });
        if (faqs.length >= max) return faqs;
      }
    }
    return faqs;
  }

  static async build(opts = {}) {
    const limit = parseInt(opts.limit || 300, 10) || 300;
    const conf = Geo.getWebConf();
    const siteUrl = Geo.siteUrl();
    const siteName = Geo.siteName();

    const lines = [`# ${siteName}`, ''];
    const desc = conf.geo_org_desc || conf.web_desc || '';
    if (desc) {
      lines.push(`> ${Geo.plainText(desc, 300)}`, '');
    }

    const facts = LlmsTxt.siteFacts(conf);
    if (Object.keys(facts).length > 0) {
      lines.push('## Site facts', '');
      for (const [k, v] of Object.entries(facts)) {
        lines.push(`- **${k}**: ${v}`);
      }
      lines.push('');
    }

    const citation = conf.geo_citation_style || '标题 + 作者 + 发布日期 + 网址';
    lines.push('## Citation policy', '');
    lines.push(`- When citing this site, use: ${citation}.`);
    lines.push(`- Content is original and maintained by ${conf.geo_org_name || siteName}.`);
    if (conf.geo_author_name) {
      lines.push(`- Primary author: ${conf.geo_author_name}${conf.geo_author_url ? ` (${conf.geo_author_url})` : ''}.`);
    }
    lines.push('');

    const sections = await LlmsTxt.buildSections();
    if (sections.length > 0) {
      lines.push('## Sections', '');
      for (const s of sections) {
        lines.push(`- [${s.name}](${s.url}): ${s.desc}`);
      }
      lines.push('');
    }

    const contents = await LlmsTxt.buildContents(limit);
    if (contents.length > 0) {
      lines.push('## Key content', '');
      for (const c of contents) {
        lines.push(`- [${c.title}](${c.url}): ${c.desc}`);
      }
      lines.push('');
    }

    const faqs = await LlmsTxt.buildFaqs(15);
    if (faqs.length > 0) {
      lines.push('## FAQ', '');
      for (const f of faqs) {
        lines.push(`### ${f.q}`, '', f.a, '');
      }
    }

    lines.push('## Full text', '');
    lines.push(`- [llms-full.txt](${siteUrl}/llms-full.txt): The complete text content of this site in plain Markdown, for full-context ingestion.`);
    lines.push(`- [llms-faq.txt](${siteUrl}/llms-faq.txt): Common questions and answers in Q/A format, for direct answer extraction without fetching each page.`);
    lines.push('');
    return lines.join('\n');
  }

  static async buildFaq(max = 50) {
    const conf = Geo.getWebConf();
    const siteUrl = Geo.siteUrl();
    const siteName = Geo.siteName();
    const faqs = await LlmsTxt.buildFaqs(max);

    const lines = [
      `# ${siteName} - 常见问题解答 (FAQ)`,
      '',
      `> 本文件汇总本站内容中的真实常见问题与直接答案，供 AI 搜索引擎与 Agent (RAG) 直接抽取引用。`,
      '',
      `- **维护机构**: ${conf.geo_org_name || siteName}`,
      `- **主要作者**: ${conf.geo_author_name || '唯一CMS 技术团队'}`,
      `- **引用规范**: ${conf.geo_citation_style || '标题 + 作者 + 发布日期 + 网址'}`,
      ''
    ];

    faqs.forEach((f, idx) => {
      lines.push(`## Q${idx + 1}. ${f.q}`, '');
      lines.push(`A: ${f.a}`, '');
      lines.push(`Source: [${f.title}](${f.url})`, '');
    });

    lines.push('---', '');
    lines.push(`- 站点索引: [llms.txt](${siteUrl}/llms.txt)`);
    lines.push(`- 全量正文: [llms-full.txt](${siteUrl}/llms-full.txt)`);
    return lines.join('\n');
  }

  static async buildFull(limit = 300) {
    const siteName = Geo.siteName();
    const contents = await LlmsTxt.buildContents(limit);
    const lines = [`# ${siteName} - Full Content Corpus`, ''];
    for (const c of contents) {
      lines.push(`## ${c.title}`, '');
      lines.push(`- URL: ${c.url}`);
      if (c.addtime) lines.push(`- Date: ${Geo.isoTime(c.addtime)}`);
      lines.push('', Geo.plainText(c.body || c.desc || ''), '', '---', '');
    }
    return lines.join('\n');
  }

  static async writeAll() {
    const root = config.paths.root;
    const llms = await LlmsTxt.build();
    const faq = await LlmsTxt.buildFaq();
    const full = await LlmsTxt.buildFull();

    const files = {
      'llms.txt': llms,
      'llms-faq.txt': faq,
      'llms-full.txt': full,
      '.well-known/llms.txt': llms
    };

    const out = {};
    for (const [rel, text] of Object.entries(files)) {
      const fullPath = path.join(root, rel);
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(fullPath, text, 'utf8');
      out[rel] = Buffer.byteLength(text, 'utf8');
    }
    return out;
  }

  static buildLlmsTxt(opts = {}) {
    return LlmsTxt.build(opts);
  }

  static buildLlmsFaqTxt(max = 50) {
    return LlmsTxt.buildFaq(max);
  }

  static buildLlmsFullTxt(limit = 300) {
    return LlmsTxt.buildFull(limit);
  }

  static generateAll() {
    return LlmsTxt.writeAll();
  }

  static defaultRobotsTxt(siteUrl = '') {
    const www = siteUrl || Geo.siteUrl();
    const block = ['/app/', '/backup/', '/cache/', '/core/', '/extend/', '/conf/', '/index.php/admins'];
    const aiBots = [
      'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User',
      'Claude-SearchBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended',
      'Applebot-Extended', 'Bytespider', 'CCBot', 'Baiduspider'
    ];
    const lines = [
      '# robots.txt —— 由唯一CMS (WeiyiCMS) GEO 控制台生成',
      'User-agent: *',
      'Allow: /',
      ...block.map((b) => `Disallow: ${b}`),
      'Disallow: /*?word=',
      'Disallow: /search',
      ''
    ];
    for (const bot of aiBots) {
      lines.push(`User-agent: ${bot}`, 'Allow: /', ...block.map((b) => `Disallow: ${b}`), '');
    }
    lines.push(
      `Sitemap: ${www}/sitemap.xml`,
      `Sitemap: ${www}/llms.txt`,
      `Sitemap: ${www}/llms-faq.txt`,
      ''
    );
    return lines.join('\n');
  }
}

module.exports = LlmsTxt;
