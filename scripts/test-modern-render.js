const http = require('http');

function get(path) {
  return new Promise((resolve) => {
    http.get(`http://127.0.0.1:3000${path}`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ status: res.statusCode, data });
      });
    }).on('error', (err) => resolve({ status: 500, error: err.message }));
  });
}

(async () => {
  const routes = [
    '/',
    '/product.html',
    '/news.html',
    '/about-us.html',
    '/contact.html',
    '/search?word=系统'
  ];

  console.log('Testing modern theme routes:');
  for (const r of routes) {
    const res = await get(r);
    const hasError = res.data?.includes('Internal Server Error') || res.status >= 400;
    const hasJizhi = /jizhi/i.test(res.data) && !res.data.includes('jizhi.jpg');
    console.log(`Route [${r}] -> Status: ${res.status}, Length: ${res.data?.length}, Error: ${hasError}, HasJizhi: ${hasJizhi}`);
    if (hasError) {
      console.log('Error Preview:', res.data?.slice(0, 300));
    }
  }

  // Also test an article detail and product detail
  // First find an article URL from /news.html
  const newsRes = await get('/news.html');
  const matchArt = newsRes.data?.match(/href="([^"]+\.html)"/g);
  console.log('Sample links found:', matchArt?.slice(0, 5));
})();
