const fs = require('fs');
const path = require('path');
const { M } = require('../core/db');

(async () => {
  const outFile = path.join(__dirname, '..', 'sql', 'weiyicms_latest.sql');
  console.log('正在导出最新全量数据库到:', outFile);

  const tableRows = await M().findSql('SHOW TABLES');
  const tableKey = Object.keys(tableRows[0])[0];
  const tables = tableRows.map(r => r[tableKey]);

  let sqlDump = `-- 唯一CMS (WeiyiCMS) 最新全量数据库备份
-- 导出时间: ${new Date().toISOString()}
-- 表数量: ${tables.length}

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

`;

  for (const table of tables) {
    const createRow = await M().findSql(`SHOW CREATE TABLE \`${table}\``);
    const createSql = createRow[0]['Create Table'];
    sqlDump += `-- ----------------------------\n`;
    sqlDump += `-- Table structure for ${table}\n`;
    sqlDump += `-- ----------------------------\n`;
    sqlDump += `DROP TABLE IF EXISTS \`${table}\`;\n`;
    sqlDump += `${createSql};\n\n`;

    const rows = await M().findSql(`SELECT * FROM \`${table}\``);
    if (rows.length > 0) {
      sqlDump += `-- ----------------------------\n`;
      sqlDump += `-- Records of ${table} (${rows.length} rows)\n`;
      sqlDump += `-- ----------------------------\n`;

      const cols = Object.keys(rows[0]);
      const colList = cols.map(c => `\`${c}\``).join(', ');

      const batchSize = 100;
      for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);
        const valRows = batch.map(row => {
          const vals = cols.map(col => {
            const val = row[col];
            if (val === null || val === undefined) return 'NULL';
            if (typeof val === 'number') return val;
            if (Buffer.isBuffer(val)) return `X'${val.toString('hex')}'`;
            const s = String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r');
            return `'${s}'`;
          });
          return `(${vals.join(', ')})`;
        });
        sqlDump += `INSERT INTO \`${table}\` (${colList}) VALUES\n${valRows.join(',\n')};\n`;
      }
      sqlDump += `\n`;
    }
  }

  sqlDump += `SET FOREIGN_KEY_CHECKS = 1;\n`;
  fs.writeFileSync(outFile, sqlDump, 'utf8');
  console.log(`成功导出！文件大小: ${(fs.statSync(outFile).size / 1024).toFixed(2)} KB`);
  process.exit(0);
})().catch(err => {
  console.error('导出失败:', err);
  process.exit(1);
});
