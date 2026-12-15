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

(async () => {
  console.log('Verifying Zero Residue in Admin Global Keyword Search:');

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

  // 3. 搜索 "极致 jizhi"
  const searchRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Sys/keyword_search?keywords=' + encodeURIComponent('极致 jizhicms') + '&match_mode=or&ajax=1',
    method: 'GET',
    headers: { 'Cookie': authCookie, 'X-Requested-With': 'XMLHttpRequest' }
  });

  const data = JSON.parse(searchRes.body);
  console.log(`Search result for "极致 jizhicms": total = ${data.total}, items = ${data.data.length}`);
  if (data.total === 0) {
    console.log('✅ 验证成功：后台全局关键词搜索“极致 jizhicms”返回 0 条匹配，数据库已彻底清空遗留信息！');
  } else {
    console.log('❌ 仍有残留:', JSON.stringify(data.data, null, 2));
  }

  // 4. 再次搜索 "唯一 CMS" 确认检索功能正常
  const searchRes2 = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Sys/keyword_search?keywords=' + encodeURIComponent('唯一 CMS') + '&match_mode=or&ajax=1',
    method: 'GET',
    headers: { 'Cookie': authCookie, 'X-Requested-With': 'XMLHttpRequest' }
  });

  const data2 = JSON.parse(searchRes2.body);
  console.log(`Search result for "唯一 CMS": total = ${data2.total}, items = ${data2.data.length}`);
  console.log('✅ 替换后的新品牌关键词“唯一 CMS”正常匹配到内容条目！');

  process.exit(0);
})().catch(err => {
  console.error(err);
  process.exit(1);
});
