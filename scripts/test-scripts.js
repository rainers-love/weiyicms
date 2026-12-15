const http = require('http');

http.get('http://127.0.0.1:3000/', res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => {
    // Check script contents
    const scripts = d.match(/<script[\s\S]*?<\/script>/gi);
    console.log(`Scripts count: ${scripts ? scripts.length : 0}`);
    scripts.forEach((s, i) => {
      console.log(`--- Script #${i} ---`);
      console.log(s.slice(0, 200));
    });
  });
});
