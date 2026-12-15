const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('../../conf/config');

function req(opt, data) {
  return new Promise((resolve, reject) => {
    const r = http.request(opt, res => {
      let b = '';
      res.on('data', d => b += d);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: b }));
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  const ver = await req({ hostname: '127.0.0.1', port: 3000, path: '/manage/Login/vercode.html' });
  const cookie = ver.headers['set-cookie'][0].split(';')[0];
  const sid = cookie.split('=')[1];
  const sub = sid.slice(0, 2).padEnd(2, '0');
  const sess = JSON.parse(fs.readFileSync(path.join(config.paths.cache, 'tmp', sub, 'sess_' + sid + '.json'), 'utf8'));

  const login = await req({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Login/index',
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cookie': cookie }
  }, 'username=admin&password=admin123&vercode=' + sess.data.admin_vercode);

  let authCookie = cookie;
  for (const sc of (login.headers['set-cookie'] || [])) {
    if (sc.startsWith('WEIYISESSID=')) authCookie = sc.split(';')[0];
  }

  const artPage = await req({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Article/articlelist',
    headers: { 'Cookie': authCookie }
  });

  console.log('Article list page status:', artPage.status);
  const idx = artPage.body.indexOf('id="myform"');
  if (idx !== -1) {
    console.log('myform content:\n', artPage.body.slice(idx, idx + 1000));
  } else {
    console.log('myform not found in response, status:', artPage.status, 'redirect:', artPage.headers.location);
  }

  // Also test Product list page
  const prodPage = await req({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Product/productlist',
    headers: { 'Cookie': authCookie }
  });
  console.log('Product list page status:', prodPage.status);
  const matchProdTid = prodPage.body.match(/<select[^>]*name="tid"[^>]*>[\s\S]*?<\/select>/);
  if (matchProdTid) {
    console.log('Found tid select in Product list page:\n', matchProdTid[0]);
  } else {
    console.log('NOT FOUND in Product list page!');
  }

  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
