const fs = require('fs');
const path = require('path');

function glob(dir) {
  for (const f of fs.readdirSync(dir)) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) glob(full);
    else if (f.endsWith('.html')) {
      const c = fs.readFileSync(full, 'utf8');
      if (c.includes('rules="all"') || c.includes('border="1"')) {
        console.log(full);
      }
    }
  }
}

glob('./app/admin/t/tpl');
