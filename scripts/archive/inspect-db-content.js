const { pool } = require('../../core/db');

async function inspectTables() {
  const [links] = await pool.query("SELECT id, title, url FROM jz_links WHERE title LIKE '%极致%' OR url LIKE '%jizhi%'");
  console.log('--- jz_links ---', links);

  const [sys] = await pool.query("SELECT id, field, title, data FROM jz_sysconfig WHERE data LIKE '%极致%' OR data LIKE '%jizhi%'");
  console.log('--- jz_sysconfig ---', sys);

  const [classes] = await pool.query("SELECT id, classname, seo_classname, keywords, description FROM jz_classtype WHERE classname LIKE '%极致%' OR seo_classname LIKE '%极致%' OR description LIKE '%极致%' OR keywords LIKE '%极致%'");
  console.log('--- jz_classtype ---', classes);

  const [pj] = await pool.query("SELECT id, title, body FROM jz_pingjia WHERE title LIKE '%极致%' OR body LIKE '%极致%'");
  console.log('--- jz_pingjia ---', pj);

  const [arts] = await pool.query("SELECT id, title FROM jz_article WHERE title LIKE '%极致%'");
  console.log('--- jz_article ---', arts);

  process.exit();
}

inspectTables().catch(console.error);
