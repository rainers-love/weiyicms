const { M } = require('../../core/db');

async function run() {
  const rulers = await M('ruler').findAll("name LIKE '%插件%' OR fc LIKE '%Plugins%'");
  console.log('--- Ruler entries for Plugins ---');
  for (const r of rulers) {
    console.log(`ID: ${r.id}, Name: ${r.name}, FC: ${r.fc}, PID: ${r.pid}`);
  }

  const layouts = await M('layout').findAll();
  console.log('\n--- Layouts with Plugins ---');
  for (const l of layouts) {
    const leftHas = l.left_layout && l.left_layout.includes('Plugins');
    const topHas = l.top_layout && l.top_layout.includes('Plugins');
    if (leftHas || topHas) {
      console.log(`Layout ID ${l.id} (${l.name}): left=${leftHas}, top=${topHas}`);
    }
  }

  const plugins = await M('plugins').findAll().catch(() => []);
  console.log(`\nTable jz_plugins rows: ${plugins ? plugins.length : 0}`);
}

run().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
