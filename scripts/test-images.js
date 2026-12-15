const http = require('http');

http.get('http://127.0.0.1:3000/', res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => {
    const imgs = d.match(/<img\s+[^>]*src=["']([^"']+)["'][^>]*>/gi);
    console.log(`Total images found: ${imgs ? imgs.length : 0}`);
    if (imgs) {
      imgs.forEach(img => console.log('  ', img));
    }
  });
});
