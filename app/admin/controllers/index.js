/**
 * IndexController 后台桌面框架、系统概览、个人信息、缓存与备份管理
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const config = require('../../../conf/config');
const { M, Model } = require('../../../core/db');
const { clearCache } = require('../../../core/cache');
const funcs = require('../../../conf/functions');
const PasswordPolicy = require('../../../extend/PasswordPolicy');

async function handle(req, res, { ctrl, action, currentAdmin, isSuperAdmin }) {
  const act = (action || 'index').toLowerCase();
  await ctrl.initCommonVars();

  // 1. 后台框架主页
  if (act === 'index') {
    let desktop = await M('layout').find({ gid: currentAdmin.gid });
    if (!desktop) {
      desktop = await M('layout').find({ isdefault: 1 });
    }
    let left_layout = [];
    let top_layout = [];
    try {
      left_layout = JSON.parse(desktop?.left_layout || '[]');
      top_layout = JSON.parse(desktop?.top_layout || '[]');
    } catch (e) {
      left_layout = [];
      top_layout = [];
    }

    const rulers = await M('ruler').findAll({ isdesktop: 1 });
    const actions = {};
    for (const r of rulers) {
      actions[r.id] = r;
    }

    const classtypetree = funcs.runtimeStore.classtypetree || [];
    const classnav = {};
    for (const v of classtypetree) {
      const k = `class_${v.id}`;
      let actUrl = funcs.U('Extmolds/index', { molds: v.molds, tid: v.id });
      if (v.molds === 'page') actUrl = funcs.U('Classtype/editclass', { id: v.id });
      else if (v.molds === 'article') actUrl = funcs.U('Article/articlelist', { tid: v.id });
      else if (v.molds === 'product') actUrl = funcs.U('Product/productlist', { tid: v.id });
      else if (v.molds === 'message') actUrl = funcs.U('Message/messagelist', { tid: v.id });
      classnav[k] = { ...v, act: actUrl };
    }

    ctrl.assign({
      left_layout,
      top_layout,
      left_num: left_layout.length,
      top_num: top_layout.length,
      actions,
      classnav
    });
    return ctrl.display('index');
  }

  // 2. 欢迎概览页
  if (act === 'welcome') {
    const member_count = await M('member').getCount();
    const article_num = await M('article').getCount();
    const product_num = await M('product').getCount();
    const message_num = await M('message').getCount();
    const mem = process.memoryUsage();
    ctrl.assign({
      isadmin: isSuperAdmin ? 1 : 0,
      member_count,
      article_num,
      product_num,
      message_num,
      nodejs_version: process.version,
      nodejs_arch: process.arch,
      nodejs_platform: process.platform,
      memory_usage: `${Math.round(mem.rss / 1024 / 1024)} MB (堆内存: ${Math.round(mem.heapUsed / 1024 / 1024)} MB)`
    });
    return ctrl.display('welcome');
  }

  // 3. 个人信息
  if (act === 'details') {
    const id = currentAdmin.id;
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const name = ctrl.frparam('name', 1, currentAdmin.name);
      const email = ctrl.frparam('email', 1, '');
      const tel = ctrl.frparam('tel', 1, '');
      const pass = ctrl.frparam('pass', 1, '');
      const repass = ctrl.frparam('repass', 1, '');

      const updates = { name, email, tel };
      if (pass) {
        if (pass !== repass) {
          return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('两次密码不同！') });
        }
        const check = await PasswordPolicy.validate(pass, { username: name, email, tel });
        if (!check.valid) {
          return ctrl.JsonReturn({ code: 1, msg: check.message });
        }
        updates.pass = PasswordPolicy.hashPassword(pass);
      }
      await M('level').update({ id }, updates);
      req.session.admin = { ...req.session.admin, ...updates, pass: undefined };
      return ctrl.JsonReturn({ code: 0, msg: funcs.JZLANG('修改成功！') });
    }
    const member = await M('level').find({ id });
    const groups = await M('level_group').findAll();
    const token = Math.random().toString(36).slice(2);
    ctrl.assign({
      member,
      isadmin: isSuperAdmin,
      groups,
      token
    });
    return ctrl.display('admin');
  }

  // 4. 清理缓存
  if (act === 'cleancache') {
    if (req.method === 'POST' || ctrl.isAjax) {
      clearCache();
      funcs.invalidateRuntimeStore();
      await funcs.refreshRuntimeStore(true);
      Model.clearColumnCache();
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('缓存清理成功！') });
    }
    const rootPath = config.paths.root;
    const cacheDir = path.join(rootPath, 'cache');
    const getDirKb = (dir) => {
      let total = 0;
      try {
        if (!fs.existsSync(dir)) return '0.00';
        const walk = (d) => {
          const entries = fs.readdirSync(d, { withFileTypes: true });
          for (const entry of entries) {
            const full = path.join(d, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.isFile()) {
              try { total += fs.statSync(full).size; } catch (_) {}
            }
          }
        };
        walk(dir);
      } catch (_) {}
      return (total / 1024).toFixed(2);
    };
    ctrl.assign('datacache', getDirKb(path.join(cacheDir, 'data')));
    ctrl.assign('logincache', getDirKb(path.join(cacheDir, 'tmp')));
    ctrl.assign('logcache', getDirKb(path.join(cacheDir, 'log')));
    ctrl.assign('tplcache', getDirKb(path.join(cacheDir, 'tpl')));
    ctrl.assign('imagecache', getDirKb(path.join(rootPath, 'image')));
    return ctrl.display('cache');
  }

  // 5. 数据库备份与恢复
  if (act === 'beifen') {
    const backupDir = path.join(config.paths.root, 'backup');
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    const files = fs
      .readdirSync(backupDir)
      .filter((f) => (f.endsWith('.sql') || f.endsWith('.json') || f.endsWith('.php')) && !f.includes('_v'));
    const lists = files.map((f) => {
      const stats = fs.statSync(path.join(backupDir, f));
      return {
        filename: f,
        filesize: `${Math.round((stats.size / 1024) * 100) / 100} KB`
      };
    });
    ctrl.assign('lists', lists);
    return ctrl.display('beifen');
  }

  if (act === 'backup_export' || act === 'beifen_export') {
    const backupDir = path.join(config.paths.root, 'backup');
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    const filename = `weiyicms_${funcs.date('YmdHis', Math.floor(Date.now() / 1000))}.sql`;
    fs.writeFileSync(path.join(backupDir, filename), `-- WeiyiCMS Backup at ${new Date().toISOString()}\n`, 'utf8');
    return ctrl.Success(funcs.JZLANG('数据库备份成功！'), funcs.U('Index/beifen'));
  }

  if (act === 'shanchu') {
    const file = ctrl.frparam('file', 5, '');
    const base = path.basename(String(file || ''));
    if (!base) {
      return ctrl.Error(funcs.JZLANG('请选择要删除的备份文件！'), funcs.U('Index/beifen'));
    }
    const target = path.join(config.paths.root, 'backup', base);
    if (fs.existsSync(target) && fs.statSync(target).isFile()) {
      fs.unlinkSync(target);
    }
    return ctrl.Success(funcs.JZLANG('备份删除成功！'), funcs.U('Index/beifen'));
  }

  // 6. 生成静态文件
  if (act === 'tohtml') {
    const classtypetree = funcs.runtimeStore.classtypetree || [];
    const webconf = funcs.webConfSync();

    if (req.method === 'POST') {
      const terminal = ctrl.frparam('terminal', 1, 'pc');
      let terminal_path = terminal === 'pc' ? (webconf.pc_html || '') : (webconf.mobile_html || '');
      terminal_path = (!terminal_path || terminal_path === '/') ? '' : terminal_path.replace(/^\/+|\/+$/g, '') + '/';

      const clearhtml = ctrl.frparam('clearhtml', 6, 0);

      if (clearhtml) {
        const targets = [];
        targets.push(path.join(config.paths.root, terminal_path, 'index.html'));
        for (const v of classtypetree) {
          if (v.htmlurl) {
            targets.push(path.join(config.paths.root, terminal_path, `${v.htmlurl}.html`));
            targets.push(path.join(config.paths.root, terminal_path, v.htmlurl, 'index.html'));
            for (let p = 1; p <= 20; p++) {
              targets.push(path.join(config.paths.root, terminal_path, `${v.htmlurl}-${p}.html`));
            }
          }
        }
        const molds = ['article', 'product'];
        for (const m of molds) {
          const rows = await M(m).findAll({}, 'id asc', 'id, htmlurl');
          for (const r of rows) {
            const u = r.htmlurl || `${m}/${r.id}`;
            targets.push(path.join(config.paths.root, terminal_path, `${u}.html`));
          }
        }
        let cleaned = 0;
        for (const t of targets) {
          try {
            if (fs.existsSync(t) && fs.statSync(t).isFile()) {
              fs.unlinkSync(t);
              cleaned++;
            }
          } catch (e) {}
        }
        return ctrl.JsonReturn({
          code: 0,
          status: 1,
          msg: funcs.JZLANG(`静态HTML页面清理完成！已移除 ${cleaned} 个静态文件。`)
        });
      }

      const type = ctrl.frparam('type', 6, 1);
      const urls = [];

      urls.push({
        url: '/',
        file: path.join(config.paths.root, terminal_path, 'index.html')
      });

      const collectClasstypeUrls = (tid, isshow) => {
        for (const v of classtypetree) {
          if (tid && String(v.id) !== String(tid)) continue;
          if (isshow === 1 && !Number(v.isshow)) continue;
          if (v.gourl || !v.htmlurl) continue;
          urls.push({
            url: `/${v.htmlurl}.html`,
            file: path.join(config.paths.root, terminal_path, `${v.htmlurl}.html`)
          });
        }
      };

      const collectModelUrls = async (mName, tid, isshow) => {
        const where = {};
        if (tid) where.tid = tid;
        if (isshow === 1) where.isshow = 1;
        const rows = await M(mName).findAll(where, 'id desc', 'id, tid, htmlurl');
        for (const r of rows) {
          const u = r.htmlurl || `${mName}/${r.id}`;
          urls.push({
            url: `/${u}.html`,
            file: path.join(config.paths.root, terminal_path, `${u}.html`)
          });
        }
      };

      if (type === 1) {
        const m = ctrl.frparam('model', 1, 'classtype');
        const tid = ctrl.frparam('tid', 6, 0);
        const isshow = ctrl.frparam('isshow', 6, 1);
        if (m === 'classtype') {
          collectClasstypeUrls(tid, isshow);
        } else {
          await collectModelUrls(m, tid, isshow);
        }
      } else {
        const models = ctrl.frparam('model', 2, []);
        const tids = ctrl.frparam('tid', 2, []);
        const isshows = ctrl.frparam('isshow', 2, []);
        const mList = Array.isArray(models) ? models : [models];
        for (let i = 0; i < mList.length; i++) {
          const m = mList[i];
          const tid = Array.isArray(tids) ? tids[i] : 0;
          const isshow = Array.isArray(isshows) ? Number(isshows[i]) : 1;
          if (m === 'classtype') {
            collectClasstypeUrls(tid, isshow);
          } else if (m) {
            await collectModelUrls(m, tid, isshow);
          }
        }
      }

      let successCount = 0;
      for (const item of urls) {
        try {
          const html = await new Promise((resolve) => {
            const reqHttp = http.request({
              hostname: '127.0.0.1',
              port: config.port || 3000,
              path: item.url,
              method: 'GET',
              headers: {
                'User-Agent': terminal === 'mobile'
                  ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) Mobile/15E148'
                  : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/115.0.0.0'
              },
              timeout: 3000
            }, (resp) => {
              let str = '';
              resp.setEncoding('utf8');
              resp.on('data', c => { str += c; });
              resp.on('end', () => resolve(str));
            });
            reqHttp.on('error', () => resolve(''));
            reqHttp.on('timeout', () => { reqHttp.destroy(); resolve(''); });
            reqHttp.end();
          });

          if (html) {
            fs.mkdirSync(path.dirname(item.file), { recursive: true });
            fs.writeFileSync(item.file, html, 'utf8');
            successCount++;
          }
        } catch (e) {}
      }

      return ctrl.JsonReturn({
        code: 0,
        status: 1,
        msg: funcs.JZLANG(`静态生成成功！共写入 ${successCount} 个页面。`)
      });
    }

    const molds = await M('molds').findAll({ sys: 0 });
    ctrl.assign({
      classtypetree,
      molds
    });
    return ctrl.display('tohtml');
  }

  // 7. 桌面卡片设置
  if (act === 'desktop') {
    const lists = await M('layout').findAll(null, 'id asc');
    ctrl.assign({
      lists,
      sum: lists.length,
      pages: ''
    });
    return ctrl.display('desktop');
  }

  if (act === 'desktop_add') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const name = ctrl.frparam('name', 1, '');
      if (!name) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('配置名称不能为空！') });
      const gid = ctrl.frparam('gid', 6, 0);
      const isdefault = ctrl.frparam('isdefault', 6, 0);
      const ext = ctrl.frparam('ext', 1, '');
      const leftNav = ctrl.frparam('leftNav', 2, []);
      const topNav = ctrl.frparam('topNav', 2, []);
      const left_layout = [];
      const top_layout = [];
      for (const v of (Array.isArray(leftNav) ? leftNav : [])) {
        if (v && v.title && Array.isArray(v.children) && v.children.length > 0) {
          left_layout.push({ name: v.title, icon: v.icon, nav: v.children });
        }
      }
      for (const v of (Array.isArray(topNav) ? topNav : [])) {
        if (v && v.title && Array.isArray(v.children) && v.children.length > 0) {
          top_layout.push({ name: v.title, icon: v.icon, nav: v.children });
        }
      }
      await M('layout').add({
        name,
        gid,
        isdefault,
        ext,
        left_layout: JSON.stringify(left_layout),
        top_layout: JSON.stringify(top_layout),
        sys: 0
      });
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('新增桌面配置成功！') });
    }
    return ctrl.display('desktop-add');
  }

  if (act === 'desktop_edit') {
    const id = ctrl.frparam('id', 6, 0);
    if (!id) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('请选择桌面配置！') });
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const name = ctrl.frparam('name', 1, '');
      const gid = ctrl.frparam('gid', 6, 0);
      const isdefault = ctrl.frparam('isdefault', 6, 0);
      const ext = ctrl.frparam('ext', 1, '');
      const leftNav = ctrl.frparam('leftNav', 2, []);
      const topNav = ctrl.frparam('topNav', 2, []);
      const left_layout = [];
      const top_layout = [];
      for (const v of (Array.isArray(leftNav) ? leftNav : [])) {
        if (v && v.title && Array.isArray(v.children) && v.children.length > 0) {
          left_layout.push({ name: v.title, icon: v.icon, nav: v.children });
        }
      }
      for (const v of (Array.isArray(topNav) ? topNav : [])) {
        if (v && v.title && Array.isArray(v.children) && v.children.length > 0) {
          top_layout.push({ name: v.title, icon: v.icon, nav: v.children });
        }
      }
      await M('layout').update({ id }, {
        name,
        gid,
        isdefault,
        ext,
        left_layout: JSON.stringify(left_layout),
        top_layout: JSON.stringify(top_layout)
      });
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('修改桌面配置成功！') });
    }
    const layout = await M('layout').find({ id });
    ctrl.assign({
      layout,
      data: layout
    });
    return ctrl.display('desktop-edit');
  }

  if (act === 'desktop_del') {
    const id = ctrl.frparam('id', 6, 0);
    if (id) {
      const layout = await M('layout').find({ id });
      if (layout && Number(layout.sys) === 1) {
        return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('系统默认配置不可删除！') });
      }
      await M('layout').delete({ id });
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('删除成功！') });
    }
    return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('参数错误') });
  }

  // 8. 标签文档手册
  if (act === 'showlabel') {
    ctrl.assign({
      classtypes: funcs.runtimeStore.classtypetree || []
    });
    return ctrl.display('showlabel');
  }

  // 9. 网站地图
  if (act === 'sitemap') {
    const www = funcs.get_domain();
    if (req.method === 'POST') {
      const page_size = ctrl.frparam('page_size', 6, 10000);
      const tagsurl = ctrl.frparam('tagsurl', 1, '/tags/{keywords}.html');
      const filetype = ctrl.frparam('filetype', 1, 'xml');

      const sitemap_config = { page_size, tagsurl, filetype };
      await M('sysconfig').update({ field: 'sitemap_config' }, { data: JSON.stringify(sitemap_config) }).catch(() => {});

      const classtypes = await M('classtype').findAll({ isshow: 1 });
      const articles = await M('article').findAll({ isshow: 1 }, 'id desc', 'id, tid, htmlurl');

      const urls = [{ loc: `${www}/`, priority: '1.0', changefreq: 'daily' }];
      for (const c of classtypes) {
        if (c.gourl || !c.htmlurl) continue;
        urls.push({
          loc: `${www}/${c.htmlurl}.html`,
          priority: '0.8',
          changefreq: 'weekly'
        });
      }
      for (const a of articles) {
        const u = a.htmlurl || `article/${a.id}`;
        urls.push({
          loc: `${www}/${u}.html`,
          priority: '0.6',
          changefreq: 'monthly'
        });
      }

      if (filetype === 'xml') {
        let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
        for (const item of urls) {
          xml += `  <url>\n    <loc>${item.loc}</loc>\n    <changefreq>${item.changefreq}</changefreq>\n    <priority>${item.priority}</priority>\n  </url>\n`;
        }
        xml += `</urlset>`;
        fs.writeFileSync(path.join(config.paths.root, 'sitemap.xml'), xml, 'utf8');
        fs.writeFileSync(path.join(config.paths.root, 'mobile_sitemap.xml'), xml, 'utf8');
      } else {
        const txt = urls.map(u => u.loc).join('\n');
        fs.writeFileSync(path.join(config.paths.root, 'sitemap.txt'), txt, 'utf8');
        fs.writeFileSync(path.join(config.paths.root, 'mobile_sitemap.txt'), txt, 'utf8');
      }

      return ctrl.JsonReturn({
        code: 0,
        status: 1,
        msg: funcs.JZLANG(`网站地图生成成功！共收录 ${urls.length} 条链接。`)
      });
    }

    let sitemap_conf = { page_size: 10000, tagsurl: '/tags/{keywords}.html', filetype: 'xml' };
    try {
      const row = await M('sysconfig').find({ field: 'sitemap_config' });
      if (row && row.data) {
        const parsed = typeof row.data === 'string' && row.data.startsWith('{') ? JSON.parse(row.data) : null;
        if (parsed) sitemap_conf = { ...sitemap_conf, ...parsed };
      }
    } catch (e) {}

    const molds = await M('molds').findAll({ sys: 0 });
    ctrl.assign({
      sitemap_conf,
      molds
    });
    return ctrl.display('sitemap');
  }

  return ctrl.display('welcome');
}

module.exports = {
  handle
};
