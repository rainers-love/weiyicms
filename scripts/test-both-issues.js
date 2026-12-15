const http = require('http');
const crypto = require('crypto');

function md5(str) {
  return crypto.createHash('md5').update(str).digest('hex');
}

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

(async () => {
  console.log('=== TEST 1: FRONTEND STATIC PATHS & ASSETS ===');
  const homeRes = await request({ host: '127.0.0.1', port: 3000, path: '/', method: 'GET' });
  console.log('1. Home status:', homeRes.status, 'HTML length:', homeRes.body.length);

  const hasDoubleStatic = homeRes.body.includes('/static///');
  console.log('   Contains corrupted "/static///":', hasDoubleStatic, '(Must be false)');

  const cssMatch = homeRes.body.match(/\/static\/cms\/static\/css\/bootstrap\.min\.css/);
  console.log('   Correct bootstrap path found:', Boolean(cssMatch));

  // Test downloading the critical assets from browser screenshot
  const assetTests = [
    '/static/cms/static/css/bootstrap.min.css',
    '/static/cms/static/js/vendor.min.js',
    '/static/cms/static/js/plugins.min.js',
    '/static/cms/static/js/main.js',
    '/static/cms/static/picture/notification-white.png',
    '/static/cms/static/picture/user-white.png'
  ];

  for (const asset of assetTests) {
    const aRes = await request({ host: '127.0.0.1', port: 3000, path: asset, method: 'GET' });
    console.log(`   Asset [${asset}] -> Status: ${aRes.status}`);
  }

  console.log('\n=== TEST 2: BACKEND LOGIN (SIMULATING BROWSER LOGIN.HTML) ===');
  // Browser does: var pwd = hex_md5(data.field.password); and submits
  const credentials = [
    ['admin', 'admin'],
    ['admin', 'admin123'],
    ['editor', 'editor'],
    ['editor', 'editor123']
  ];

  for (const [username, password] of credentials) {
    // 1. Get login page to obtain session cookie
    const getLogin = await request({ host: '127.0.0.1', port: 3000, path: '/index.php/admins/Login/index.html', method: 'GET' });
    const sessCookie = getLogin.headers['set-cookie'] ? getLogin.headers['set-cookie'][0].split(';')[0] : '';

    // 2. Client calculates hex_md5
    const clientPwd = md5(password);
    const postData = `username=${encodeURIComponent(username)}&password=${encodeURIComponent(clientPwd)}`;

    const loginRes = await request({
      host: '127.0.0.1',
      port: 3000,
      path: '/index.php/admins/Login/index.html',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData),
        'Cookie': sessCookie,
        'X-Requested-With': 'XMLHttpRequest'
      }
    }, postData);

    console.log(`   Login [${username} / ${password}]:`, loginRes.status, loginRes.body);

    const loginCookie = loginRes.headers['set-cookie'] ? loginRes.headers['set-cookie'][0].split(';')[0] : sessCookie;

    // 3. Test visiting admin desktop
    const deskRes = await request({
      host: '127.0.0.1',
      port: 3000,
      path: '/index.php/admins/Index/index',
      method: 'GET',
      headers: { 'Cookie': loginCookie }
    });
    console.log(`      Visit /admins/Index/index with session -> Status: ${deskRes.status}`);
  }

  console.log('\n=== ALL TESTS FINISHED ===');
})();
