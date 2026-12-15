const http = require('http');

const cookie = 'weiyi_session_id=admin_test_session';

async function fetchPage(url, method = 'GET', body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url, 'http://127.0.0.1:3000');
    const req = http.request(u, {
      method,
      headers: {
        'Cookie': 'weiyicms_sess=test',
        ...headers
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function runTests() {
  console.log('Testing frontend & backend pages...');

  // 1. Frontend Homepage
  const home = await fetchPage('/');
  console.log('Frontend / Status:', home.status, 'Has 唯一CMS/WeiyiCMS?', home.body.includes('唯一CMS') || home.body.includes('WeiyiCMS'), 'Has 极致?', home.body.includes('极致'));

  // 2. Frontend Contact Us
  const contact = await fetchPage('/message/contact-us.html');
  console.log('Frontend Contact Status:', contact.status, 'Vercode tag present?', contact.body.includes('/common/vercode'));

  // 3. Frontend Vercode
  const vercode = await fetchPage('/common/vercode');
  console.log('Frontend Vercode Status:', vercode.status, 'Is SVG?', vercode.body.includes('<svg'));

  // 4. Admin Login Page
  const login = await fetchPage('/manage/Login/index.html');
  console.log('Admin Login Status:', login.status, 'Has vercode?', login.body.includes('name="vercode"'), 'Has WeiyiCMS?', login.body.includes('WeiyiCMS'), 'Has 极致CMS?', login.body.includes('极致CMS'));

  // 5. Admin Vercode
  const adminVercode = await fetchPage('/manage/Login/vercode.html');
  console.log('Admin Vercode Status:', adminVercode.status, 'Is SVG?', adminVercode.body.includes('<svg'));

  process.exit();
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
