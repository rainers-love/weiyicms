const http = require('http');
const crypto = require('crypto');

function md5(str) {
  return crypto.createHash('md5').update(str).digest('hex');
}

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

(async () => {
  // 1. GET login page
  const r1 = await request({ host: '127.0.0.1', port: 3000, path: '/index.php/admins/Login/index.html', method: 'GET' });
  const cookie = r1.headers['set-cookie'] ? r1.headers['set-cookie'][0].split(';')[0] : '';
  const rsaMatch = /RSA_PUB = '([^']+)';/.exec(r1.body);
  const pubKey = rsaMatch ? rsaMatch[1] : '';

  console.log('1. RSA Key extracted len:', pubKey.length);

  // Helper to encrypt password using RSA public key (just like JSEncrypt does)
  function rsaEncrypt(pwdHex, singleLineKey) {
    // Reconstruct PEM
    const pem = `-----BEGIN PUBLIC KEY-----\n${singleLineKey.replace('-----BEGIN PUBLIC KEY-----', '').replace('-----END PUBLIC KEY-----', '').trim()}\n-----END PUBLIC KEY-----`;
    const encrypted = crypto.publicEncrypt(
      {
        key: pem,
        padding: crypto.constants.RSA_PKCS1_PADDING
      },
      Buffer.from(pwdHex, 'utf8')
    );
    return encrypted.toString('base64');
  }

  // Test 1: admin / admin (with RSA encrypt)
  for (const [u, p] of [['admin', 'admin'], ['admin', 'admin123'], ['editor', 'editor'], ['editor', 'editor123']]) {
    const pwdHex = md5(p);
    const encPwd = rsaEncrypt(pwdHex, pubKey);
    const postData = `username=${encodeURIComponent(u)}&password=${encodeURIComponent(encPwd)}`;

    const r = await request({
      host: '127.0.0.1',
      port: 3000,
      path: '/index.php/admins/Login/index.html',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData),
        'Cookie': cookie,
        'X-Requested-With': 'XMLHttpRequest'
      }
    }, postData);

    console.log(`Test [${u} / ${p}] with RSA:`, r.status, r.body);
  }
})();
