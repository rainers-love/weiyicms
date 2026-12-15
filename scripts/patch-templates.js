const fs = require('fs');

// Patch attr-list.html
let attrList = fs.readFileSync('app/admin/t/tpl/attr-list.html', 'utf8');
attrList = attrList.replace(/table\.reload\('jizhi_table'/g, "table.reload('fieldtable'");
attrList = attrList.replace(/U\('changeStatus'\)/g, "U('Jzattr/changeStatus')");
attrList = attrList.replace(/var r = JSON\.parse\(r\);/g, "if (typeof r === 'string') { try { r = JSON.parse(r); } catch(e){} }");
fs.writeFileSync('app/admin/t/tpl/attr-list.html', attrList, 'utf8');

// Patch fields-list.html
let fieldsList = fs.readFileSync('app/admin/t/tpl/fields-list.html', 'utf8');
fieldsList = fieldsList.replace(/var r = JSON\.parse\(r\);/g, "if (typeof r === 'string') { try { r = JSON.parse(r); } catch(e){} }");
fs.writeFileSync('app/admin/t/tpl/fields-list.html', fieldsList, 'utf8');

console.log('Templates successfully patched');
