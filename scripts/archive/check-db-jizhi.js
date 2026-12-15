const { pool } = require('../../core/db');

async function checkDatabase() {
  const [tables] = await pool.query('SHOW TABLES');
  const tableKey = Object.keys(tables[0])[0];
  
  for (const t of tables) {
    const tableName = t[tableKey];
    // skip system logs
    if (tableName.includes('admin_log') || tableName.includes('visit_log')) continue;
    const [cols] = await pool.query(`SHOW COLUMNS FROM \`${tableName}\``);
    const textCols = cols.filter(c => /char|text/i.test(c.Type)).map(c => `\`${c.Field}\``);
    if (textCols.length === 0) continue;
    
    const conditions = textCols.map(col => `${col} LIKE '%jizhi%' OR ${col} LIKE '%极致%'`).join(' OR ');
    const [matches] = await pool.query(`SELECT COUNT(*) as cnt FROM \`${tableName}\` WHERE ${conditions}`);
    if (matches[0].cnt > 0) {
      console.log(`Table ${tableName}: ${matches[0].cnt} records matching jizhi/极致`);
    }
  }
  process.exit();
}

checkDatabase().catch(console.error);
