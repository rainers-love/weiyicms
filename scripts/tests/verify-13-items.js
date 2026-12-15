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
  // 1. 获取验证码和初始 session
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
  const sub = sid.slice(0, 2).padEnd(2, '0');
  const sessFile = path.join(config.paths.cache, 'tmp', sub, `sess_${sid}.json`);
  const sess = JSON.parse(fs.readFileSync(sessFile, 'utf8'));

  // 2. 带验证码登录
  const loginRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Login/index',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': `WEIYISESSID=${sid}`
    }
  }, `username=admin&password=admin123&vercode=${sess.data.admin_vercode}`);

  let authSid = sid;
  for (const sc of (loginRes.headers['set-cookie'] || [])) {
    const pair = sc.split(';')[0];
    if (pair.startsWith('WEIYISESSID=')) {
      authSid = pair.split('=')[1];
    }
  }
  const cookie = `WEIYISESSID=${authSid}`;

  console.log('=== 1. 验证 13 个功能菜单页面 GET 渲染 ===');
  const pages = [
    { name: '后台主框架', path: '/manage/Index/index', expectKw: 'left-nav' },
    { name: '控制台概览', path: '/manage/Index/welcome', expectKw: '控制台概览' },
    { name: '友情链接', path: '/manage/Links/index', expectKw: '友情链接' },
    { name: '友链分类', path: '/manage/Links/linktype', expectKw: 'linktype' },
    { name: '网站地图', path: '/manage/Sitemap/index', expectKw: 'sitemap' },
    { name: 'GEO控制台', path: '/manage/Geo/index', expectKw: 'GEO' },
    { name: 'GEO优化配置', path: '/manage/Geo/config', expectKw: 'GEO' },
    { name: '生成llms.txt', path: '/manage/Geo/llmstxt', expectKw: 'llms.txt' },
    { name: '会员列表', path: '/manage/Member/index', expectKw: 'member' },
    { name: '会员权限', path: '/manage/Member/membergroup', expectKw: 'membergroup' },
    { name: '管理员列表', path: '/manage/Admin/index', expectKw: 'admin' },
    { name: '订单列表', path: '/manage/Order/index', expectKw: 'orders' },
    { name: '充值列表', path: '/manage/Order/chongzhi', expectKw: 'chongzhi' },
    { name: '桌面设置', path: '/manage/Desktop/index', expectKw: 'desktop' },
    { name: '清理缓存', path: '/manage/Sys/datacache', expectKw: '缓存' },
    { name: '模板制作', path: '/manage/Sys/template', expectKw: 'template' },
    { name: '回收站', path: '/manage/Sys/recycle', expectKw: 'recycle' }
  ];

  for (const p of pages) {
    const res = await request({
      hostname: '127.0.0.1',
      port: 3000,
      path: p.path,
      method: 'GET',
      headers: { 'Cookie': cookie }
    });
    const containsKw = res.body.toLowerCase().includes(p.expectKw.toLowerCase());
    const hasPhp = /<\?php|<\?=/i.test(res.body);
    const isHtml = res.headers['content-type'] && res.headers['content-type'].includes('text/html');
    const ok = res.statusCode === 200 && containsKw && !hasPhp && isHtml;
    console.log(`[${ok ? 'PASS' : 'FAIL'}] ${p.name.padEnd(12, ' ')} -> Status: ${res.statusCode}, ContainsKw: ${containsKw}, NoPhp: ${!hasPhp}, IsHtml: ${Boolean(isHtml)}, Len: ${res.body.length}`);
  }

  console.log('\n=== 2. 验证各表格 AJAX 数据接口返回 (Layui Table 格式) ===');
  const ajaxEndpoints = [
    { name: '友情链接列表 AJAX', path: '/manage/Links/index?ajax=1' },
    { name: '会员列表 AJAX', path: '/manage/Member/index?ajax=1' },
    { name: '管理员列表 AJAX', path: '/manage/Admin/index?ajax=1' },
    { name: '订单列表 AJAX', path: '/manage/Order/index?ajax=1' },
    { name: '充值列表 AJAX', path: '/manage/Order/chongzhi?ajax=1' },
    { name: '回收站列表 AJAX', path: '/manage/Sys/recycle?ajax=1' },
    { name: 'GEO检测数据 AJAX', path: '/manage/Geo/check?ajax=1' },
    { name: 'llms.txt探测 AJAX', path: '/manage/Geo/detect_ai?ajax=1' }
  ];

  for (const ep of ajaxEndpoints) {
    const res = await request({
      hostname: '127.0.0.1',
      port: 3000,
      path: ep.path,
      method: 'GET',
      headers: { 'Cookie': cookie, 'X-Requested-With': 'XMLHttpRequest' }
    });
    let json = {};
    try { json = JSON.parse(res.body); } catch (e) { json = { code: -1, msg: 'JSON Parse Error' }; }
    const ok = res.statusCode === 200 && json.code === 0 && Array.isArray(json.data);
    console.log(`[${ok ? 'PASS' : 'FAIL'}] ${ep.name.padEnd(18, ' ')} -> Code: ${json.code}, Count: ${json.count !== undefined ? json.count : 'ok'}, Status: ${res.statusCode}`);
  }

  console.log('\n=== 3. 验证关键动作操作 (POST) ===');
  // 栏目子级动态获取
  const childRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Classtype/getchildren',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'id=1');
  const hasChildTr = childRes.body.includes('<tr') && childRes.body.includes('cate-child-row');
  console.log(`[${hasChildTr ? 'PASS' : 'FAIL'}] 栏目下级展开接口 -> Status: ${childRes.statusCode}, ContainsChildRow: ${hasChildTr}, Len: ${childRes.body.length}`);

  // 清除系统缓存动作
  const cleanCacheRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Sys/datacache',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'type=1');
  const cacheJson = JSON.parse(cleanCacheRes.body || '{}');
  console.log(`[${cacheJson.code === 0 ? 'PASS' : 'FAIL'}] 系统清理缓存接口 -> Status: ${cleanCacheRes.statusCode}, Code: ${cacheJson.code}, Msg: ${cacheJson.msg}`);

  // GEO 配置保存动作
  const saveGeoRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Geo/config',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'geo_org_name=唯一CMS测试&geo_org_desc=测试');
  const geoJson = JSON.parse(saveGeoRes.body || '{}');
  console.log(`[${geoJson.code === 0 ? 'PASS' : 'FAIL'}] GEO 配置保存接口 -> Status: ${saveGeoRes.statusCode}, Code: ${geoJson.code}, Msg: ${geoJson.msg}`);

  // 验证主框架中不存在已删除的插件列表菜单
  const mainIndex = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Index/index',
    method: 'GET',
    headers: { 'Cookie': cookie }
  });
  const hasPluginMenu = mainIndex.body.includes('插件列表') || mainIndex.body.includes('Plugins/index');
  console.log(`[${!hasPluginMenu ? 'PASS' : 'FAIL'}] 插件列表功能删除验证 -> Contains 插件列表: ${hasPluginMenu}`);

  console.log('\n=== 全部自动化校验运行完毕 ===');
  process.exit();
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
