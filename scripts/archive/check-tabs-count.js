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
    http.get('http://127.0.0.1:3000/manage/Sys/index', { headers: { 'Cookie': authCookie } }, (sRes) => {
      let data = '';
      sRes.on('data', c => data += c);
      sRes.on('end', () => {
        const tabs = data.match(/<li[^>]*>([\s\S]*?)<\/li>/gi) || [];
        console.log('Tabs rendered in tab title:', tabs.slice(0, 15).map(t => t.replace(/<[^>]+>/g, '').trim()));
        const tabItems = data.match(/<div class="layui-tab-item[^"]*"[^>]*>/gi) || [];
        console.log('Tab items count:', tabItems.length);
        process.exit();
      });
    });
  });
  req.write('username=admin&password=admin123&vercode=' + sess.data.admin_vercode);
  req.end();
})();
