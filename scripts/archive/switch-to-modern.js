const mysql = require('mysql2/promise');
const config = require('../../conf/config');

(async () => {
  const conn = await mysql.createConnection(config.db);
  const [rows] = await conn.query("SELECT field, data FROM jz_sysconfig WHERE field='pc_template'");
  console.log('Current pc_template:', rows);
  await conn.query("UPDATE jz_sysconfig SET data='modern' WHERE field='pc_template'");
  const [after] = await conn.query("SELECT field, data FROM jz_sysconfig WHERE field='pc_template'");
  console.log('After update:', after);
  await conn.end();
})();
