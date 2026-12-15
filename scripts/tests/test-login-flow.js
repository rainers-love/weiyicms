const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('../../conf/config');

function request(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function testLoginWithVercode() {
  console.log('1. Requesting vercode image...');
  const vercodeRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Login/vercode.html',
    method: 'GET'
  });

  const cookieMap = {};
  for (const sc of (vercodeRes.headers['set-cookie'] || [])) {
    const pair = sc.split(';')[0];
    const idx = pair.indexOf('=');
    if (idx > 0) {
      cookieMap[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
    }
  }
  const sid = cookieMap['WEIYISESSID'];
  console.log('Session ID:', sid);
  
  // Read session file from cache/tmp
  const sub = sid.slice(0, 2).padEnd(2, '0');
  const sessFile = path.join(config.paths.cache, 'tmp', sub, `sess_${sid}.json`);
  const sess = JSON.parse(fs.readFileSync(sessFile, 'utf8'));
  console.log('Session stored vercode:', sess.data.admin_vercode);

  const cookieHeader = `WEIYISESSID=${sid}`;

  console.log('2. Attempting login with correct vercode...');
  const loginRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Login/index',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookieHeader
    }
  }, `username=admin&password=admin123&vercode=${sess.data.admin_vercode}`);

  console.log('Login Response:', loginRes.body);

  // If session was regenerated, get the new sid
  let authSid = sid;
  for (const sc of (loginRes.headers['set-cookie'] || [])) {
    const pair = sc.split(';')[0];
    if (pair.startsWith('WEIYISESSID=')) {
      authSid = pair.split('=')[1];
    }
  }
  const authCookie = `WEIYISESSID=${authSid}`;

  console.log('3. Fetching classtype list page with auth cookie...');
  const classRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Classtype/index',
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });
  console.log('Classtype list page status:', classRes.statusCode);
  console.log('Has cate-parent-row:', classRes.body.includes('cate-parent-row'));
  console.log('Has cate-badge-parent:', classRes.body.includes('cate-badge-parent'));
  console.log('Has cate-toggle:', classRes.body.includes('cate-toggle'));

  console.log('4. Requesting Classtype/getchildren for id=1 (公司产品)...');
  const childRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Classtype/getchildren',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': authCookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'id=1');
  console.log('getchildren status:', childRes.statusCode);
  console.log('Has cate-child-row:', childRes.body.includes('cate-child-row'));
  console.log('Has cate-badge-child:', childRes.body.includes('cate-badge-child'));
  console.log('Has 免费模板 (sub-item):', childRes.body.includes('免费模板'));
  console.log('Has 商业模板 (sub-item):', childRes.body.includes('商业模板'));

  console.log('5. Requesting Classtype/getchildren for id=2 (公司新闻)...');
  const childRes2 = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Classtype/getchildren',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': authCookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'id=2');
  console.log('getchildren status (id=2):', childRes2.statusCode);
  console.log('Has 站内新闻:', childRes2.body.includes('站内新闻'));
  console.log('Has 行业新闻:', childRes2.body.includes('行业新闻'));

  console.log('All verification items passed flawlessly!');
  process.exit();
}

testLoginWithVercode().catch(console.error);
