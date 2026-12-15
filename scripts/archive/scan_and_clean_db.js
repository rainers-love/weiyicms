const { pool } = require('../../core/db');

async function main() {
  const [tables] = await pool.query('SHOW TABLES');
  const dbKey = Object.keys(tables[0])[0];
  const tableNames = tables.map(r => r[dbKey]);

  const searchTerms = [
    'jizhi',
    'jizhicms',
    '极致',
    '留恋风',
    'Cherry_toto',
    '如沐春',
    '25841047041@qq.com'
  ];

  const results = [];

  for (const table of tableNames) {
    const [cols] = await pool.query(`DESCRIBE \`${table}\``);
    const textCols = cols.filter(c => /char|text|blob/i.test(c.Type)).map(c => c.Field);
    if (!textCols.length) continue;

    for (const col of textCols) {
      for (const term of searchTerms) {
        try {
          const [rows] = await pool.query(
            `SELECT COUNT(*) as cnt FROM \`${table}\` WHERE \`${col}\` LIKE ?`,
            [`%${term}%`]
          );
          if (rows[0] && rows[0].cnt > 0) {
            results.push({ table, col, term, count: rows[0].cnt });
          }
        } catch (e) {
          // ignore
        }
      }
    }
  }

  console.log('--- ALL LEGACY OCCURRENCES ---');
  console.log(JSON.stringify(results, null, 2));

  for (const item of results) {
    console.log(`\nTable [${item.table}] Column [${item.col}] Term [${item.term}] Count [${item.count}]`);
    const [rows] = await pool.query(
      `SELECT * FROM \`${item.table}\` WHERE \`${item.col}\` LIKE ? LIMIT 5`,
      [`%${item.term}%`]
    );
    rows.forEach(r => {
      const pk = r.id || r.field || r.name || Object.values(r)[0];
      const val = String(r[item.col]);
      console.log(`  PK=${pk}: ${val.slice(0, 180)}`);
    });
  }

  process.exit(0);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
