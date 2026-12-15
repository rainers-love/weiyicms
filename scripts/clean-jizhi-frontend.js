const fs = require('fs');

// 1. static/cms/index.html
let indexHtml = fs.readFileSync('./static/cms/index.html', 'utf8');
indexHtml = indexHtml.replace('<h1 class="hero-title">极致建站系统</h1>', '<h1 class="hero-title">{fun webConf(\'web_name\')}</h1>');
indexHtml = indexHtml.replace('https://www.jizhicms.cn/jizhicms.zip', 'javascript:layer.msg(\'最新安装包与源码已托管于本地/内部私有仓库\')');
fs.writeFileSync('./static/cms/index.html', indexHtml, 'utf8');
console.log('static/cms/index.html cleaned');

// 2. static/cms/message/contact-us.html (QQ groups / official external links)
let contact = fs.readFileSync('./static/cms/message/contact-us.html', 'utf8');
contact = contact.replace(/https:\/\/jq\.qq\.com\/\?_wv=1027&k=qOLqjBqR/g, '#');
contact = contact.replace(/<img src="\/common\/vercode\/name\/message_vercode\?\{fun getRandChar\(8\)\}" onclick="this\.src=this\.src\+'\?'\+Math\.random\(\)">/g,
  '<img src="/common/vercode?name=message_vercode" onclick="this.src=\'/common/vercode?name=message_vercode&\'+Math.random()" style="cursor:pointer;border-radius:4px;">');
fs.writeFileSync('./static/cms/message/contact-us.html', contact, 'utf8');
console.log('contact-us.html cleaned');

// 3. user templates cookie variables
let userLogin = fs.readFileSync('./static/cms/user/login.html', 'utf8');
userLogin = userLogin.replace(/jizhi_username/g, 'wy_username');
userLogin = userLogin.replace(/jizhi_login_token/g, 'wy_login_token');
userLogin = userLogin.replace(/id="jz_login"/g, 'id="wy_login"');
userLogin = userLogin.replace(/#jz_login/g, '#wy_login');
fs.writeFileSync('./static/cms/user/login.html', userLogin, 'utf8');
console.log('user/login.html cleaned');
