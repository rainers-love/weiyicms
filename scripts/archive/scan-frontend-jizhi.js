const fs = require('fs');
const path = require('path');

function scanDir(dir) {
  let list = fs.readdirSync(dir);
  for (const f of list) {
    const full = path.join(dir, f);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      scanDir(full);
    } else if (f.endsWith('.html') || f.endsWith('.js') || f.endsWith('.css') || f.endsWith('.json')) {
      const content = fs.readFileSync(full, 'utf8');
      const matches = content.match(/(jizhicms|极致CMS|极致cms|极致|jizhi|留恋风)/gi);
      if (matches) {
        console.log(`[${full}] Found ${matches.length} occurrences: ${Array.from(new Set(matches)).join(', ')}`);
      }
    }
  }
}

scanDir('./static/cms');
