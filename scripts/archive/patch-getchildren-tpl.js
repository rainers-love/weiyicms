const fs = require('fs');

let c = fs.readFileSync('./app/admin/t/tpl/common/getchildren.html', 'utf8');

c = c.replace(
  `<span style="display:inline-block; width:{fun (Math.max(1, $v['level'] - 1) * 22)}px;"></span>`,
  `<span style="display:inline-block; width:{fun (($v['level'] || 1) * 20)}px;"></span>`
);

c = c.replace(
  `{if($classtypedata[$v['id']]['haschild'])}`,
  `{if($v['haschild'] || (isset($classtypedata[$v['id']]) && $classtypedata[$v['id']]['haschild']))}`
);

fs.writeFileSync('./app/admin/t/tpl/common/getchildren.html', c, 'utf8');
console.log('common/getchildren.html updated with safe haschild and width');
