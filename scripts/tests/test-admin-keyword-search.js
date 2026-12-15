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
  console.log('Testing Admin Login and Global Keyword Search:');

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
  console.log('Login result:', loginRes.statusCode, 'AuthCookie:', authCookie);

  // 3. 测试 HTML 页面渲染
  const kwRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Sys/keyword_search?keywords=' + encodeURIComponent('开源 系统') + '&match_mode=or',
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });

  console.log('Keyword Search HTML Status:', kwRes.statusCode, 'Length:', kwRes.body?.length);
  const hasSnippets = kwRes.body?.includes('kw-snippet-row');
  const hasHighlight = kwRes.body?.includes('<mark class="kw-hl">');
  console.log('Contains snippets:', hasSnippets, 'Contains highlight:', hasHighlight);

  // 4. 测试 AJAX JSON 返回
  const ajaxRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Sys/keyword_search?keywords=' + encodeURIComponent('开源 系统') + '&match_mode=or&ajax=1',
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });

  console.log('AJAX Status:', ajaxRes.statusCode);
  const json = JSON.parse(ajaxRes.body);
  console.log(`AJAX Result count: ${json.count}, Keywords: ${json.keywords.join(', ')}`);
  console.log('Module distribution:', json.moduleCounts);
  if (json.data && json.data.length > 0) {
    console.log('Sample matched item:', {
      module: json.data[0].module,
      title: json.data[0].title,
      matched_keywords: json.data[0].matched_keywords,
      snippets_count: json.data[0].snippets.length,
      sample_snippet: json.data[0].snippets[0]
    });
  }
})();
