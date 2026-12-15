const http = require('http');

http.get('http://127.0.0.1:3000/contact.html', (res) => {
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    const m = data.match(/<title>([\s\S]*?)<\/title>/);
    console.log('Title:', m ? m[1] : 'null');
    console.log('Contains vercode img:', data.includes('/common/vercode'));
    console.log('Contains 极致:', data.includes('极致'));
    process.exit();
  });
});
