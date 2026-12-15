const { M } = require('../../core/db');

async function run() {
  const cfg = await M('sysconfig').findAll("field LIKE '%code%' OR field LIKE '%vercode%'");
  for (const c of cfg) {
    console.log(`ID: ${c.id}, Field: ${c.field}, Title: ${c.title}, Data: ${c.data}`);
  }
}

run().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
