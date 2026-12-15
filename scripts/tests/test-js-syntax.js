const http = require('http');
const vm = require('vm');

http.get('http://127.0.0.1:3000/', res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => {
    const scripts = d.match(/<script[\s\S]*?<\/script>/gi);
    scripts.forEach((s, i) => {
      if (s.includes('src=')) return;
      const code = s.replace(/<script[^>]*>/i, '').replace(/<\/script>/i, '');
      try {
        new vm.Script(code);
        console.log(`Script #${i} syntax: OK`);
      } catch (err) {
        console.error(`Script #${i} Syntax Error:`, err.message);
      }
    });
  });
});
