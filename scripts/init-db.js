/**
 * 唯一CMS (WeiyiCMS) 数据库初始化与校验脚本
 * 用法：node scripts/init-db.js
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../conf/config');

async function initDatabase() {
  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true
  });

  console.log(`[1/3] 正在检查数据库 \`${config.db.database}\`...`);
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${config.db.database}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
  );
  await conn.query(`USE \`${config.db.database}\`;`);

  const [tables] = await conn.query('SHOW TABLES;');
  if (tables.length < 41) {
    const sqlPath = path.join(config.paths.root, 'sql', 'weiyicms.sql');
    if (fs.existsSync(sqlPath)) {
      console.log(`[2/3] 正在从 sql/weiyicms.sql 导入表结构与初始数据...`);
      const sqlContent = fs.readFileSync(sqlPath, 'utf8');
      await conn.query(sqlContent);
    }
  } else {
    console.log(`[2/3] 数据库 \`${config.db.database}\` 已包含完整的 ${tables.length} 张数据表。`);
  }

  const [finalTables] = await conn.query('SHOW TABLES;');
  await conn.query("UPDATE `jz_sysconfig` SET `data` = '唯一CMS建站系统' WHERE `field` = 'web_name';");
  console.log(`[3/3] 校验完成：当前 \`${config.db.database}\` 共计 ${finalTables.length} 张表，站点名称已设为「唯一CMS建站系统」。`);
  await conn.end();
}

if (require.main === module) {
  initDatabase().catch((err) => {
    console.error('Database init failed:', err);
    process.exit(1);
  });
}

module.exports = initDatabase;
