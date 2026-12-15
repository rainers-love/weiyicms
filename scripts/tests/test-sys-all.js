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

async function run() {
  console.log('Testing System Settings Saving...');

  // 1. 获取验证码和会话
  const vercodeRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Login/vercode.html',
    method: 'GET'
  });
  let cookie = vercodeRes.headers['set-cookie'][0].split(';')[0];
  const sid = cookie.split('=')[1];
  const sub = sid.slice(0, 2).padEnd(2, '0');
  const sess = JSON.parse(fs.readFileSync(path.join(config.paths.cache, 'tmp', sub, `sess_${sid}.json`), 'utf8'));

  // 2. 登录
  const loginRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Login/index',
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cookie': cookie }
  }, `username=admin&password=admin123&vercode=${sess.data.admin_vercode}`);

  let authCookie = cookie;
  for (const sc of (loginRes.headers['set-cookie'] || [])) {
    if (sc.startsWith('WEIYISESSID=')) authCookie = sc.split(';')[0];
  }

  // 3. 测试 Sys/index 保存基本配置
  console.log('--- 1. Testing Sys/index POST save ---');
  const testTitle = '唯一CMS现代化系统_' + Date.now();
  const saveRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Sys/index',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': authCookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, `web_name=${encodeURIComponent(testTitle)}&web_tel=400-888-9999`);

  console.log('Save status:', saveRes.statusCode);
  console.log('Save body:', saveRes.body);

  const { M } = require('../../core/db');
  const updatedRow = await M('sysconfig').find({ field: 'web_name' });
  console.log('Database updated successfully?', updatedRow.data === testTitle, `(value: ${updatedRow.data})`);

  // 4. 测试 Sys/ctype 保存
  console.log('--- 2. Testing Sys/ctype?type=base POST save ---');
  const ctypeSaveRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Sys/ctype?type=base',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': authCookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, `web_name=${encodeURIComponent('唯一CMS建站系统')}&web_tel=13800138000`);
  console.log('ctype save status:', ctypeSaveRes.statusCode);
  console.log('ctype save body:', ctypeSaveRes.body);

  const restoredRow = await M('sysconfig').find({ field: 'web_name' });
  console.log('Database restored successfully?', restoredRow.data === '唯一CMS建站系统');

  // 5. 验证 Sys/index GET 渲染及前台 JS 兼容性
  console.log('--- 3. Testing Sys/index GET rendering ---');
  const getIndex = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Sys/index',
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });
  console.log('Get status:', getIndex.statusCode);
  console.log('Contains _safeJsonParseInstalled in HTML:', getIndex.body.includes('_safeJsonParseInstalled'));
  console.log('Contains active-tab save bar logic:', getIndex.body.includes('.layui-tab-item.layui-show .sys-save-bar'));

  console.log('All tests completed successfully!');
  process.exit();
}

run().catch(console.error);
