const http = require('http');

const imgs = [
  '/static/upload/2022/01/26/202201263577.jpg',
  '/static/upload/2022/01/19/202201194641.jpg',
  '/static/upload/2022/01/22/202201226081.jpeg'
];

(async () => {
  for (const src of imgs) {
    await new Promise(r => {
      http.get(`http://127.0.0.1:3000${src}`, res => {
        console.log(`Image ${src} -> Status ${res.statusCode}`);
        r();
      });
    });
  }
})();
