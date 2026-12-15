const { M } = require('../../core/db');
(async () => {
  const ctype = await M('ctype').findAll();
  console.log('jz_ctype:', ctype.map(c => ({ id: c.id, title: c.title, action: c.action })));
  const menus = await M('menu').findAll("title LIKE '%系统设置%' OR title LIKE '%网站设置%' OR title LIKE '%基本设置%'");
  console.log('jz_menu:', menus.map(m => ({ id: m.id, title: m.title, url: m.url })));
  process.exit();
})();
