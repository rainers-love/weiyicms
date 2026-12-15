const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('../../conf/config');

(async () => {
  const vercodeRes = await new Promise(r => http.get('http://127.0.0.1:3000/manage/Login/vercode.html', r));
  let cookie = vercodeRes.headers['set-cookie'][0].split(';')[0];
  const sid = cookie.split('=')[1];
  const sub = sid.slice(0, 2).padEnd(2, '0');
  const sess = JSON.parse(fs.readFileSync(path.join(config.paths.cache, 'tmp', sub, 'sess_' + sid + '.json'), 'utf8'));

  const req = http.request('http://127.0.0.1:3000/manage/Login/index', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cookie': cookie }
  }, (res) => {
    let authCookie = cookie;
    for (const sc of (res.headers['set-cookie'] || [])) {
      if (sc.startsWith('WEIYISESSID=')) authCookie = sc.split(';')[0];
    }
    
    // Now post system settings
    const postData = 'web_name=测试网站SEO名称&web_desc=测试网站SEO描述';
    const sReq = http.request('http://127.0.0.1:3000/manage/Sys/index', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Cookie': authCookie,
        'X-Requested-With': 'XMLHttpRequest'
      }
    }, (sRes) => {
      let data = '';
      sRes.on('data', c => data += c);
      sRes.on('end', () => {
        console.log('Sys/index POST status:', sRes.statusCode);
        console.log('Sys/index POST response:', data);
        process.exit();
      });
    });
    sReq.write(postData);
    sReq.end();
  });
  req.write('username=admin&password=admin123&vercode=' + sess.data.admin_vercode);
  req.end();
})();
