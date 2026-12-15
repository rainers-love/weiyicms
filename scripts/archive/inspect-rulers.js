const { M } = require('../../core/db');
(async () => {
  const rulers = await M('ruler').findAll("fc LIKE '%Sys%'");
  console.log('jz_ruler for Sys:', rulers.map(r => ({ id: r.id, name: r.name, fc: r.fc, pid: r.pid })));
  process.exit();
})();
