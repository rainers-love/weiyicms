const http = require('http');

http.get('http://127.0.0.1:3000/index.php/admins/Login/index.html', res => {
  let b = '';
  res.on('data', c => b += c);
  res.on('end', () => {
    const idx = b.indexOf('$.post');
    console.log('Post line:', b.slice(idx, idx + 80));
    const rsaIdx = b.indexOf('RSA_PUB =');
    console.log('RSA_PUB line:', b.slice(rsaIdx, rsaIdx + 60));
  });
});
