const fs = require('fs');

function inspectMatches(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  console.log(`=== Matches in ${file} ===`);
  lines.forEach((line, idx) => {
    if (/(jizhicms|极致CMS|极致cms|极致|jizhi|留恋风)/i.test(line)) {
      console.log(`${idx + 1}: ${line.trim()}`);
    }
  });
}

inspectMatches('./static/cms/index.html');
inspectMatches('./static/cms/user/article-add.html');
inspectMatches('./static/cms/user/login.html');
inspectMatches('./static/cms/user/userinfo.html');
