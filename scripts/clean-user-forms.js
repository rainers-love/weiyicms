const fs = require('fs');

let add = fs.readFileSync('./static/cms/user/article-add.html', 'utf8');
add = add.replace(/jizhiform/g, 'wy_form');
add = add.replace(/jizhitip/g, 'wy_tip');
add = add.replace(/jizhi_body/g, 'wy_body');
add = add.replace(/jizhi_botton/g, 'wy_button');
fs.writeFileSync('./static/cms/user/article-add.html', add, 'utf8');

let info = fs.readFileSync('./static/cms/user/userinfo.html', 'utf8');
info = info.replace(/jizhiform/g, 'wy_form');
fs.writeFileSync('./static/cms/user/userinfo.html', info, 'utf8');

console.log('user forms cleaned');
