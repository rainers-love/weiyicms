const fs = require('fs');

let c = fs.readFileSync('./app/admin/t/tpl/login.html', 'utf8');
c = c.replace("Powered by {fun JZLANG('极致CMS')}", "Powered by {fun JZLANG('WeiyiCMS')}");
if (!c.includes('#vercodeimg')) {
  console.log('vercodeimg not found in login.html');
}

if (!c.includes("$(document).on('click', '#vercodeimg'")) {
  c = c.replace(
    '$(function () {',
    `$(function () {\n\t\t$(document).on('click', '#vercodeimg', function () {\n\t\t\t$(this).attr('src', "{fun U('vercode')}?" + Math.random());\n\t\t});`
  );
}

fs.writeFileSync('./app/admin/t/tpl/login.html', c, 'utf8');
console.log('login.html patched successfully');
