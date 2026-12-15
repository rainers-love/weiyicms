const { M } = require('../../core/db');
(async () => {
  const conf = await M('sysconfig').findAll("field LIKE '%template%' OR field LIKE '%pc_%' OR field LIKE '%theme%'");
  console.log(conf.map(c => ({ field: c.field, title: c.title, data: c.data })));
  process.exit();
})();
