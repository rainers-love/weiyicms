const fs = require('fs');
const path = require('path');

function checkTemplates(dir) {
  const list = fs.readdirSync(dir);
  for (const f of list) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      checkTemplates(full);
    } else if (f.endsWith('.html')) {
      const content = fs.readFileSync(full, 'utf8');
      
      // Check for raw php tags
      if (/<\?php|<\?=/i.test(content)) {
        console.warn(`[WARN] ${full} contains raw PHP tags!`);
      }
      
      // Check for plugins references
      if (/Plugins\//i.test(content)) {
        console.warn(`[INFO] ${full} contains Plugins/ reference`);
      }
      
      // Check for broken style tags like in welcome.html before
      const styleMatches = content.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || [];
      const openStyles = (content.match(/<style[^>]*>/gi) || []).length;
      const closeStyles = (content.match(/<\/style>/gi) || []).length;
      if (openStyles !== closeStyles) {
        console.error(`[STYLE MISMATCH] ${full}: ${openStyles} open <style> vs ${closeStyles} close </style>`);
      }
    }
  }
}

checkTemplates('./app/admin/t/tpl');
console.log('Admin template syntax and structure check completed.');
