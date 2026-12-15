const fs = require('fs');
const path = require('path');

function getAllJsFiles(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    if (file === 'node_modules' || file === '.git' || file === 'cache') continue;
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getAllJsFiles(fullPath));
    } else if (file.endsWith('.js')) {
      results.push(fullPath);
    }
  }
  return results;
}

const root = path.join(__dirname, '..');
const jsFiles = getAllJsFiles(root);

console.log(`=== 扫描项目 JS 文件 (${jsFiles.length} 个) ===`);

const potentialSqlInjections = [];
const idorChecks = [];

for (const f of jsFiles) {
  const content = fs.readFileSync(f, 'utf8');
  const relPath = path.relative(root, f);

  // 1. 扫描直接带模板字符串插值的 M() 查询
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    if (/M\([^)]+\)\.(find|select|where|update|delete|getCount|getField|goInc|goDec)\(`[^`]*\${/.test(line)) {
      potentialSqlInjections.push({
        file: relPath,
        line: idx + 1,
        code: line.trim()
      });
    }
    if (/pool\.query\(`[^`]*\${/.test(line) && !line.includes('DB_PREFIX') && !line.includes('this.table')) {
      potentialSqlInjections.push({
        file: relPath,
        line: idx + 1,
        code: line.trim()
      });
    }
  });
}

console.log('\n[1] 潜在 SQL 注入或裸字符串拼接查询:');
if (potentialSqlInjections.length === 0) {
  console.log('   未发现明显的直接裸插值 SQL');
} else {
  potentialSqlInjections.forEach(item => {
    console.log(`   - ${item.file}:${item.line} -> ${item.code}`);
  });
}
