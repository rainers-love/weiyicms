const http = require('http');

http.get('http://127.0.0.1:3000/', res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => {
    const links = d.match(/<link\s+rel=["']stylesheet["'][^>]+>/gi);
    console.log('Stylesheet links:', links);
  });
});
