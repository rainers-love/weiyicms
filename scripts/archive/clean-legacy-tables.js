const fs = require('fs');

const files = [
  './app/admin/t/tpl/common/menu.html',
  './app/admin/t/tpl/content/classtype-addmany.html',
  './app/admin/t/tpl/content/classtype-list.html',
  './app/admin/t/tpl/interactive/collect-list.html',
  './app/admin/t/tpl/system/datacache.html',
  './app/admin/t/tpl/system/pictures.html'
];

for (const file of files) {
  if (!fs.existsSync(file)) continue;
  let c = fs.readFileSync(file, 'utf8');
  c = c.replace(/border=["']1["']/gi, '');
  c = c.replace(/rules=["']all["']/gi, '');
  c = c.replace(/style=["']([^"']*?)height:\s*100px;?([^"']*?)["']/gi, 'style="$1$2"');
  fs.writeFileSync(file, c, 'utf8');
  console.log(`Cleaned legacy table attributes in ${file}`);
}
