const http = require('http');
const { M } = require('../../core/db');

function request(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body
        });
      });
    });
    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

(async () => {
  // 1. 登录后台获取 Cookie
  const loginPost = 'username=admin&password=admin&vercode=frcode';
  const loginRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/manage/Login/index',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(loginPost),
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, loginPost);

  const setCookies = loginRes.headers['set-cookie'] || [];
  const cookie = setCookies[setCookies.length - 1]?.split(';')[0];
  if (!cookie) {
    console.error('无法登录获取 Cookie');
    process.exit(1);
  }

  // 2. 获取全部 ruler 菜单
  const rulers = await M('ruler').findAll(null, 'pid asc, id asc');
  console.log(`共读取到 ${rulers.length} 个权限与菜单项，开始逐一探测...`);

  const results = [];
  for (const r of rulers) {
    if (!r.fc || r.fc === '#' || r.fc.includes('{')) continue;

    // 格式化请求路径，兼容 Sys/ctype/type/wechatbind -> Sys/ctype?type=wechatbind
    let reqPath = r.fc;
    if (reqPath.includes('/type/')) {
      const parts = reqPath.split('/type/');
      reqPath = `${parts[0]}?type=${parts[1]}`;
    }

    const testUrl = `/manage/${reqPath}`;
    try {
      const res = await request({
        hostname: '127.0.0.1',
        port: 3000,
        path: testUrl,
        method: 'GET',
        headers: { Cookie: cookie }
      });

      const isDummy = res.body.includes('executed') && res.body.includes('"code":0');
      const isError = res.statusCode >= 400 || res.body.includes('系统运行提示') || res.body.includes('fatal_error');
      const isRedirectLogin = res.statusCode === 302 && (res.headers.location || '').includes('Login');

      results.push({
        id: r.id,
        name: r.name,
        fc: r.fc,
        pid: r.pid,
        isdesktop: r.isdesktop,
        status: res.statusCode,
        isDummy,
        isError,
        isRedirectLogin,
        bodyPreview: res.body.slice(0, 100).replace(/\r?\n/g, ' ')
      });
    } catch (e) {
      results.push({
        id: r.id,
        name: r.name,
        fc: r.fc,
        pid: r.pid,
        isdesktop: r.isdesktop,
        status: 0,
        isError: true,
        errMsg: e.message
      });
    }
  }

  const errors = results.filter((x) => x.isError || x.status >= 400);
  const dummies = results.filter((x) => x.isDummy);
  const desktopMenus = results.filter((x) => x.isdesktop === 1);

  console.log('\n=== 诊断汇总 ===');
  console.log(`总探测项: ${results.length}`);
  console.log(`异常错误项 (4xx/5xx/异常): ${errors.length}`);
  console.log(`兜底未实现项 (返回 executed JSON): ${dummies.length}`);

  if (errors.length) {
    console.log('\n--- 存在错误的菜单/功能 ---');
    for (const e of errors) {
      console.log(`[ID ${e.id}] ${e.name} (${e.fc}) -> 状态 ${e.status} | ${e.bodyPreview || e.errMsg}`);
    }
  }

  if (dummies.length) {
    console.log('\n--- 仅返回空兜底的菜单/功能 ---');
    for (const d of dummies) {
      console.log(`[ID ${d.id}] ${d.name} (${d.fc}) -> isdesktop:${d.isdesktop}`);
    }
  }

  console.log('\n--- 桌面主要展示菜单状态 ---');
  for (const m of desktopMenus) {
    console.log(`[ID ${m.id}] ${m.name} (${m.fc}) -> 状态: ${m.status}, 兜底: ${m.isDummy}, 错误: ${m.isError}`);
  }

  process.exit(0);
})();
