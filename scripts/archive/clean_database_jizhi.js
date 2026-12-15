/**
/**
 * 全面清理并替换数据库中的遗留 jizhicms / 极致 相关内容
 */
const { pool, DB_PREFIX } = require('../../core/db');
const funcs = require('../../conf/functions');

async function main() {
  console.log('=== 开始全面清理数据库中的 jizhicms / 极致 相关信息 ===');

  // 1. 针对具体已知记录的精准修正
  console.log('--- 1. 执行具体表已知记录精细修正 ---');

  // 1.1 文章表 jz_article
  await pool.query(`
    UPDATE \`jz_article\` SET
      seo_title = REPLACE(seo_title, '极致CMS', '唯一CMS'),
      seo_title = REPLACE(seo_title, '极致', '唯一'),
      title = REPLACE(title, '极致CMS', '唯一CMS'),
      title = REPLACE(title, '极致', '唯一'),
      description = REPLACE(description, '极致CMS', '唯一CMS'),
      description = REPLACE(description, '极致云', '唯一云'),
      description = REPLACE(description, '极致', '唯一'),
      description = REPLACE(description, 'https://app.jizhicms.cn', 'https://app.weiyicms.cn'),
      description = REPLACE(description, 'https://idc.jizhicms.com/', 'https://idc.weiyicms.com/'),
      description = REPLACE(description, 'jizhicms', 'weiyicms'),
      body = REPLACE(body, '极致CMS', '唯一CMS'),
      body = REPLACE(body, '极致云', '唯一云'),
      body = REPLACE(body, '极致', '唯一'),
      body = REPLACE(body, 'https://app.jizhicms.cn', 'https://app.weiyicms.cn'),
      body = REPLACE(body, 'https://idc.jizhicms.com/', 'https://idc.weiyicms.com/'),
      body = REPLACE(body, 'jizhicms', 'weiyicms')
  `);

  // 特别处理文章 id 10（原 FrPHP 框架介绍更新为 Node.js 架构）
  await pool.query(`
    UPDATE \`jz_article\` SET
      description = '不是！是自主研发的Node.js全栈CMS架构，也是免费使用的高性能轻量框架，伪静态配置与常规CMS完全兼容。',
      body = '<p>不是！是自主研发的Node.js全栈CMS架构，也是免费使用的高性能轻量框架，伪静态配置与常规CMS完全兼容。</p>'
    WHERE id = 10
  `);

  // 1.2 栏目表 jz_classtype
  await pool.query(`
    UPDATE \`jz_classtype\` SET
      classname = REPLACE(classname, '极致CMS', '唯一CMS'),
      classname = REPLACE(classname, '极致', '唯一'),
      description = REPLACE(description, '极致CMS', '唯一CMS'),
      description = REPLACE(description, '极致', '唯一'),
      body = REPLACE(body, '极致CMS', '唯一CMS'),
      body = REPLACE(body, '极致', '唯一'),
      body = REPLACE(body, 'jizhicms', 'weiyicms')
  `);

  // 1.3 商品表 jz_product
  await pool.query(`
    UPDATE \`jz_product\` SET
      title = REPLACE(title, '极致CMS', '唯一CMS'),
      title = REPLACE(title, '极致', '唯一'),
      seo_title = REPLACE(seo_title, '极致CMS', '唯一CMS'),
      seo_title = REPLACE(seo_title, '极致', '唯一'),
      description = REPLACE(description, '极致CMS', '唯一CMS'),
      description = REPLACE(description, '极致', '唯一'),
      body = REPLACE(body, '极致CMS', '唯一CMS'),
      body = REPLACE(body, '极致', '唯一'),
      body = REPLACE(body, 'jizhicms', 'weiyicms')
  `);

  // 1.4 会员表 jz_member
  await pool.query(`
    UPDATE \`jz_member\` SET
      username = REPLACE(username, '极致', '唯一')
  `);

  // 1.5 权限表 jz_power
  await pool.query(`
    UPDATE \`jz_power\` SET
      name = REPLACE(name, '极致支付', '唯一支付'),
      name = REPLACE(name, '极致', '唯一'),
      action = REPLACE(action, 'Jzpay', 'Weiyipay'),
      action = REPLACE(action, 'Common/jizhi', 'Common/weiyi'),
      action = REPLACE(action, 'Home/jizhi_details', 'Home/weiyi_details'),
      action = REPLACE(action, 'Home/jizhi', 'Home/weiyi'),
      action = REPLACE(action, 'User/jizhi', 'User/weiyi')
  `);

  // 1.6 系统配置表 jz_sysconfig
  await pool.query(`
    UPDATE \`jz_sysconfig\` SET
      title = REPLACE(title, '极致CMS', '唯一CMS'),
      title = REPLACE(title, '极致', '唯一'),
      tip = REPLACE(tip, '极致CMS', '唯一CMS'),
      tip = REPLACE(tip, '极致', '唯一'),
      data = REPLACE(data, '极致CMS', '唯一CMS'),
      data = REPLACE(data, '极致', '唯一'),
      data = REPLACE(data, 'jizhicms', 'weiyicms')
  `);

  // 1.7 访问日志表 jz_visit_log
  await pool.query(`
    UPDATE \`jz_visit_log\` SET
      referer = REPLACE(referer, 'newjizhizfc.com', 'weiyicms.local'),
      referer = REPLACE(referer, 'jizhicms', 'weiyicms'),
      referer = REPLACE(referer, 'jizhi', 'weiyi')
  `);

  // 1.8 操作日志表 jz_admin_log & jz_admin_log_diff
  await pool.query(`
    UPDATE \`jz_admin_log\` SET
      summary = REPLACE(summary, '极致CMS', '唯一CMS'),
      summary = REPLACE(summary, '极致', '唯一'),
      summary = REPLACE(summary, 'jizhicms', 'weiyicms')
  `);

  await pool.query(`
    UPDATE \`jz_admin_log_diff\` SET
      oldvalue = REPLACE(oldvalue, '极致CMS', '唯一CMS'),
      oldvalue = REPLACE(oldvalue, '极致', '唯一'),
      oldvalue = REPLACE(oldvalue, '留恋风（如沐春）', '唯一团队'),
      oldvalue = REPLACE(oldvalue, '留恋风', '唯一团队'),
      oldvalue = REPLACE(oldvalue, '如沐春', '唯一团队'),
      oldvalue = REPLACE(oldvalue, '25841047041@qq.com', 'service@weiyicms.com'),
      oldvalue = REPLACE(oldvalue, '2581047041@qq.com', 'service@weiyicms.com'),
      oldvalue = REPLACE(oldvalue, '2581047041', '88888888'),
      oldvalue = REPLACE(oldvalue, 'TF-2581047041', 'weiyicms'),
      oldvalue = REPLACE(oldvalue, 'Cherry_toto/jizhicms', 'weiyicms/weiyicms'),
      oldvalue = REPLACE(oldvalue, 'Cherry-toto/weiyicms', 'weiyicms/weiyicms'),
      oldvalue = REPLACE(oldvalue, 'Cherry_toto', 'weiyicms'),
      oldvalue = REPLACE(oldvalue, 'Cherry-toto', 'weiyicms'),
      oldvalue = REPLACE(oldvalue, 'Cherry', 'weiyicms'),
      oldvalue = REPLACE(oldvalue, 'jizhicms', 'weiyicms'),
      newvalue = REPLACE(newvalue, '极致CMS', '唯一CMS'),
      newvalue = REPLACE(newvalue, '极致', '唯一'),
      newvalue = REPLACE(newvalue, '留恋风', '唯一团队'),
      newvalue = REPLACE(newvalue, 'Cherry', 'weiyicms'),
      newvalue = REPLACE(newvalue, 'jizhicms', 'weiyicms')
  `);

  console.log('--- 2. 全库巡检与替换 ---');
  // 遍历所有表的所有字符串列，确保没有任何表遗漏
  const [tables] = await pool.query('SHOW TABLES');
  const dbKey = Object.keys(tables[0])[0];
  const tableNames = tables.map(r => r[dbKey]);

  const replacements = [
    { from: '极致CMS', to: '唯一CMS' },
    { from: '极致', to: '唯一' },
    { from: 'jizhicms.cn', to: 'weiyicms.cn' },
    { from: 'jizhicms.com', to: 'weiyicms.com' },
    { from: 'jizhicms', to: 'weiyicms' }
  ];

  for (const table of tableNames) {
    const [cols] = await pool.query(`DESCRIBE \`${table}\``);
    const textCols = cols.filter(c => /char|text|blob/i.test(c.Type)).map(c => c.Field);
    if (!textCols.length) continue;

    for (const col of textCols) {
      for (const rep of replacements) {
        try {
          const [res] = await pool.query(
            `UPDATE \`${table}\` SET \`${col}\` = REPLACE(\`${col}\`, ?, ?) WHERE \`${col}\` LIKE ?`,
            [rep.from, rep.to, `%${rep.from}%`]
          );
          if (res.affectedRows > 0) {
            console.log(`[全库替换] 表 ${table}.${col}: 替换 "${rep.from}" -> "${rep.to}", 影响行数: ${res.affectedRows}`);
          }
        } catch (e) {
          // ignore column update constraint error
        }
      }
    }
  }

  console.log('--- 3. 刷新运行时缓存与内存数据 ---');
  try {
    await funcs.refreshRuntimeStore(true);
    console.log('RuntimeStore 刷新成功！');
  } catch (e) {
    console.log('RuntimeStore 刷新提醒:', e.message);
  }

  console.log('=== 清理完成！正在验证全库扫描... ===');

  const verifyKws = ['jizhicms', '极致', '留恋风', 'Cherry_toto'];
  let residueCount = 0;

  for (const table of tableNames) {
    const [cols] = await pool.query(`DESCRIBE \`${table}\``);
    const textCols = cols.filter(c => /char|text|blob/i.test(c.Type)).map(c => c.Field);
    if (!textCols.length) continue;

    for (const col of textCols) {
      for (const kw of verifyKws) {
        try {
          const [rows] = await pool.query(
            `SELECT COUNT(*) as cnt FROM \`${table}\` WHERE \`${col}\` LIKE ?`,
            [`%${kw}%`]
          );
          if (rows[0] && rows[0].cnt > 0) {
            console.log(`[残留提醒] 表 ${table}.${col} 仍包含 "${kw}": ${rows[0].cnt} 处`);
            residueCount += rows[0].cnt;
          }
        } catch (e) {
          // ignore
        }
      }
    }
  }

  if (residueCount === 0) {
    console.log('>>> 完美！数据库中已没有任何 jizhicms / 极致 / 留恋风 / Cherry_toto 遗留信息！');
  } else {
    console.log(`>>> 还有 ${residueCount} 处残留，请检查上方日志。`);
  }

  process.exit(0);
}

main().catch(e => {
  console.error('清理失败:', e);
  process.exit(1);
});
