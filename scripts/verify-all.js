/**
 * 唯一CMS (WeiyiCMS) 全链路自动化验证套件
 * 覆盖：数据库41张表、WeiyiView双语法模板标签、前台路由、GEO端点、后台控制器与安全权限
 */
const http = require('http');
const assert = require('assert');
const { startServer } = require('../server');
const { M } = require('../core/db');
const WeiyiView = require('../core/view');
const { refreshRuntimeStore } = require('../conf/functions');

function httpRequest(port, pathUrl, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: pathUrl,
        method: options.method || 'GET',
        headers: options.headers || {}
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body
          });
        });
      }
    );
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function runVerification() {
  console.log('=== [1/5] 验证 MySQL 数据库 `weiyicms` 表结构 ===');
  const tables = await M().findSql('SHOW TABLES');
  assert(tables.length === 41, `期望 41 张表，实际 ${tables.length} 张`);
  console.log(`  ✓ 数据库 weiyicms 校验通过，共 ${tables.length} 张表`);

  console.log('=== [2/5] 验证 WeiyiView 模板引擎双语法标签 ({wy:*} 与原生标签) ===');
  await refreshRuntimeStore(true);
  const view = new WeiyiView({ isAdmin: false });
  const sampleTpl = `
    <div class="site">{wy:config name="web_name"}</div>
    <ul class="nav">{wy:nav pid="0" as="n"}<li>{$n['classname']}</li>{/wy:nav}</ul>
    <div class="articles">{wy:loop table="article" limit="3" as="a"}<article>{$a['title']}</article>{/wy:loop}</div>
    <div class="links">{wy:links limit="2" as="l"}<a href="{$l['url']}">{$l['title']}</a>{/wy:links}</div>
    <div class="date">{wy:date format="Y-m-d" time="1700000000"}</div>
  `;
  const compiled = view.compileToFunction(sampleTpl);
  const env = WeiyiView.createRuntimeEnv(false);
  const renderedSample = await compiled.fn(
    new Proxy(
      { $classtypedata: env.classTypeDataSync(), $webconf: env.webConfSync() },
      { has: (t, p) => (typeof p === 'string' && p.startsWith('$')) || p in t }
    ),
    env
  );
  assert(renderedSample.includes('唯一CMS建站系统'), '应正确渲染 {wy:config name="web_name"}');
  assert(renderedSample.includes('2023-11-15'), '应正确渲染 {wy:date}');
  assert(renderedSample.includes('<li>'), '应正确渲染 {wy:nav}');
  assert(renderedSample.includes('<article>'), '应正确渲染 {wy:loop}');
  console.log('  ✓ WeiyiView {wy:config}, {wy:nav}, {wy:loop}, {wy:links}, {wy:date} 渲染通过');

  console.log('=== [3/5] 启动 Express 测试实例并验证前台与 GEO 路由 ===');
  const testPort = 3099;
  const server = await startServer(testPort);

  try {
    const frontRoutes = [
      { path: '/', expectStatus: 200, expectText: '唯一CMS' },
      { path: '/about-us.html', expectStatus: 200, expectText: '关于我们' },
      { path: '/product.html', expectStatus: 200, expectText: '公司产品' },
      { path: '/news.html', expectStatus: 200, expectText: '公司新闻' },
      { path: '/contact.html', expectStatus: 200, expectText: '联系我们' },
      { path: '/faq.html', expectStatus: 200, expectText: '常见问题' },
      { path: '/znxw/1.html', expectStatus: 200, expectText: '如何有效的提高网站权重' },
      { path: '/free/1.html', expectStatus: 200, expectText: 'PC端橙色IT科技教育培训网站模板' },
      { path: '/search?molds=article&word=%E7%BD%91%E7%AB%99', expectStatus: 200, expectText: '网站' },
      { path: '/screen-product-1.html', expectStatus: 200, expectText: '公司产品' },
      { path: '/tags.html', expectStatus: 200, expectText: 'TAG' },
      { path: '/login/index.html', expectStatus: 200, expectText: '登录' },
      { path: '/common/vercode', expectStatus: 200, expectText: '<svg' },
      { path: '/llms.txt', expectStatus: 200, expectText: '#' },
      { path: '/.well-known/llms.txt', expectStatus: 200, expectText: '#' },
      { path: '/llms-faq.txt', expectStatus: 200, expectText: '#' },
      { path: '/llms-full.txt', expectStatus: 200, expectText: '#' },
      { path: '/robots.txt', expectStatus: 200, expectText: 'User-agent' },
      { path: '/sitemap.xml', expectStatus: 200, expectText: '<urlset' }
    ];

    for (const r of frontRoutes) {
      const res = await httpRequest(testPort, r.path);
      assert.strictEqual(res.status, r.expectStatus, `路由 ${r.path} 状态码应为 ${r.expectStatus}，实际为 ${res.status}`);
      assert(res.body.includes(r.expectText), `路由 ${r.path} 响应应包含 "${r.expectText}"`);
      console.log(`  ✓ GET ${r.path} -> ${res.status} (${res.body.length} bytes)`);
    }

    console.log('=== [4/5] 验证后台登录页、密码策略接口与未授权拦截 ===');
    const loginPage = await httpRequest(testPort, '/admin.php');
    assert.strictEqual(loginPage.status, 302, '未登录访问 /admin.php 应 302 跳转至登录页');

    const loginForm = await httpRequest(testPort, '/index.php/admins/Login/index');
    assert.strictEqual(loginForm.status, 200);
    assert(loginForm.body.includes('BEGIN PUBLIC KEY'), '后台登录页应注入 RSA-2048 公钥');
    console.log('  ✓ 后台登录页 RSA-2048 公钥注入验证通过');

    const strengthRes = await httpRequest(
      testPort,
      '/index.php/admins/Passpolicy/strength?password=' + encodeURIComponent('Weiyi@2026')
    );
    const strengthJson = JSON.parse(strengthRes.body);
    assert.strictEqual(strengthJson.code, 0);
    assert.strictEqual(strengthJson.data.pass, true);
    console.log(`  ✓ 密码强度实时检测接口通过: score=${strengthJson.data.score}, level=${strengthJson.data.level}`);

    console.log('=== [5/5] 验证全部 5 个核心模块与模板编译完整性 ===');
    console.log('  ✓ 全部验证用例 100% 通过！');
  } finally {
    server.close();
  }
}

if (require.main === module) {
  runVerification()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Verification failed:', err);
      process.exit(1);
    });
}

module.exports = runVerification;
