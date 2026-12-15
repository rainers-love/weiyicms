const { pool } = require('../../core/db');

async function cleanJizhi() {
  console.log('Cleaning jizhi / 极致 references from database...');

  // 1. jz_links
  await pool.query("UPDATE jz_links SET title='唯一CMS', url='/' WHERE id=1");
  await pool.query("UPDATE jz_links SET title='WeiyiCMS 开源社区', url='/' WHERE id=2");

  // 2. jz_sysconfig
  await pool.query("UPDATE jz_sysconfig SET data='唯一CMS,WeiyiCMS,内容管理系统,企业建站,快速建站,NodeJS CMS,全栈系统' WHERE field='web_keyword'");
  await pool.query("UPDATE jz_sysconfig SET data='WeiyiCMS（唯一CMS）是现代化内容管理系统，无商业授权，简单易用，帮您实现零基础搭建不同类型网站（企业站，门户站，个人博客站等），是您建站的好帮手。极速建站，就选唯一CMS。' WHERE field='web_desc'");
  await pool.query("UPDATE jz_sysconfig SET data='唯一CMS' WHERE field='send_name'");
  await pool.query("UPDATE jz_sysconfig SET data='唯一CMS' WHERE field='geo_org_name'");
  await pool.query("UPDATE jz_sysconfig SET data='WeiyiCMS（唯一CMS）是一套轻量现代化的开源内容管理系统，帮助中小企业与内容团队快速搭建官网、专题与产品展示站点，并原生输出面向现代搜索引擎的结构化数据。' WHERE field='geo_org_desc'");
  await pool.query("UPDATE jz_sysconfig SET data='WeiyiCMS 技术团队' WHERE field='geo_author_name'");
  await pool.query("UPDATE jz_sysconfig SET data='/about.html' WHERE field='geo_author_url'");
  await pool.query("UPDATE jz_sysconfig SET data='' WHERE field='plugins_config'");
  await pool.query("UPDATE jz_sysconfig SET data='' WHERE field='template_config'");

  // 3. jz_pingjia
  await pool.query("UPDATE jz_pingjia SET body=REPLACE(body, '极致CMS', '唯一CMS')");
  await pool.query("UPDATE jz_pingjia SET body=REPLACE(body, '极致', '系统')");

  // 4. jz_article
  await pool.query("UPDATE jz_article SET title=REPLACE(title, '极致CMS', '唯一CMS')");
  await pool.query("UPDATE jz_article SET body=REPLACE(body, '极致CMS', '唯一CMS') WHERE body IS NOT NULL");
  await pool.query("UPDATE jz_article SET body=REPLACE(body, 'jizhicms', 'weiyicms') WHERE body IS NOT NULL");

  console.log('Database references cleaned up successfully.');
  process.exit();
}

cleanJizhi().catch(err => {
  console.error(err);
  process.exit(1);
});
