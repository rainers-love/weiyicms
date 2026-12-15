const http = require('http');

async function testUrl(url) {
  return new Promise((resolve) => {
    http.get('http://127.0.0.1:3000' + url, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          len: body.length,
          type: res.headers['content-type'] || '',
          snippet: body.slice(0, 100).replace(/\r?\n/g, ' ')
        });
      });
    }).on('error', (err) => resolve({ status: 500, error: err.message }));
  });
}

async function run() {
  const tests = [
    '/',
    '/llms.txt',
    '/robots.txt',
    '/sitemap.xml',
    '/common/vercode',
    '/search?word=CMS',
    '/searchAll?word=CMS',
    '/tags',
    '/login.html',
    '/news.html',
    '/product.html',
    '/screen-product-1.html'
  ];

  console.log('=== 前台微内核路由测试 ===');
  let passCount = 0;
  for (const t of tests) {
    const res = await testUrl(t);
    const ok = res.status >= 200 && res.status < 400;
    if (ok) passCount++;
    console.log(`[${ok ? 'PASS' : 'FAIL'}] ${t.padEnd(25)} -> Status: ${res.status}, Len: ${res.len}, Type: ${res.type}`);
  }
  console.log(`\n前台测试结果: ${passCount}/${tests.length} 通过`);
}

run();
