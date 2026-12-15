/**
 * SysController 系统设置、系统配置分组与桌面卡片
 */
const fs = require('fs');
const path = require('path');
const config = require('../../../conf/config');
const { M, Model } = require('../../../core/db');
const { clearCache } = require('../../../core/cache');
const Page = require('../../../core/page');
const funcs = require('../../../conf/functions');
const LoginGuard = require('../../../extend/LoginGuard');

async function handle(req, res, { ctrl, controller, action, currentAdmin, isSuperAdmin }) {
  await ctrl.initCommonVars();

  if (controller === 'Desktop') {
    const lists = await M('layout').findAll(null, 'id asc');
    ctrl.assign({ lists, sum: lists.length, pages: '' });
    return ctrl.display('desktop');
  }

  const act = (action || 'index').toLowerCase();

  if (act === 'index') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const allParams = ctrl.frparam();
      const sysRows = await M('sysconfig').findAll();
      for (const row of sysRows) {
        if (row.field && allParams[row.field] !== undefined) {
          const val = Array.isArray(allParams[row.field])
            ? allParams[row.field].join(',')
            : String(allParams[row.field]);
          if (val !== String(row.data ?? '')) {
            await M('sysconfig').update({ id: row.id }, { data: val });
          }
        }
      }
      clearCache();
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('配置保存成功！') });
    }

    const lists = await M('ctype').findAll(null, 'id asc');
    ctrl.assign({
      lists,
      admin: currentAdmin
    });
    return ctrl.display('sys');
  }

  if (act === 'ctype') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const allParams = ctrl.frparam();
      const sysRows = await M('sysconfig').findAll();
      for (const row of sysRows) {
        if (row.field && allParams[row.field] !== undefined) {
          const val = Array.isArray(allParams[row.field])
            ? allParams[row.field].join(',')
            : String(allParams[row.field]);
          if (val !== String(row.data ?? '')) {
            await M('sysconfig').update({ id: row.id }, { data: val });
          }
        }
      }
      clearCache();
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('配置保存成功！') });
    }

    const typeAction = ctrl.frparam('type', 1, 'base');
    let ctypedata = await M('ctype').find({ action: typeAction });
    if (!ctypedata) {
      ctypedata = (await M('ctype').find({ id: typeAction })) || (await M('ctype').find({ id: 1 }));
    }
    ctrl.assign({
      ctypedata: ctypedata || { title: '系统设置', id: 1 },
      admin: currentAdmin
    });
    return ctrl.display('ctype');
  }

  if (act === 'custom_del') {
    const field = ctrl.frparam('field', 1, '');
    if (field) {
      await M('sysconfig').delete({ field, sys: 0 });
      await funcs.refreshRuntimeStore(true);
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('删除成功！') });
  }

  if (act === 'pictures') {
    const pageNum = ctrl.frparam('page', 6, 1);
    const pageSize = ctrl.frparam('pageSize', 6, 20);
    const pager = new Page('pictures');
    const lists = await pager.where('1=1').orderby('id desc').limit(pageSize).page(pageNum).go();
    if (ctrl.frparam('ajax')) {
      const items = (lists || []).map(r => ({
        id: r.id,
        litpic: r.litpic,
        fileName: path.basename(r.litpic || ''),
        filetype: r.filetype || 'jpg',
        size: r.size || 0,
        addtime: r.addtime || 0
      }));
      return ctrl.JsonReturn({ code: 0, data: items, count: pager.sum });
    }
    ctrl.assign({
      lists,
      sum: pager.sum,
      listpage: pager.listpage,
      pages: pager.pageList(5, '?page=')
    });
    return ctrl.display('pictures');
  }

  if (act === 'deletepic') {
    const id = ctrl.frparam('id', 6, 0);
    await M('pictures').delete({ id });
    return ctrl.JsonReturn({ code: 0, status: 1, msg: '删除成功' });
  }

  if (act === 'datacache') {
    const lists = await M('cache').findAll(null, 'id desc');
    ctrl.assign('lists', lists);
    return ctrl.display('datacache');
  }

  if (act === 'delcache') {
    clearCache();
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('碎片缓存删除成功！') });
  }

  if (act === 'deletepicall') {
    const ids = ctrl.frparam('data', 1, '');
    if (ids) {
      const idArr = String(ids).split(',').map(x => parseInt(x, 10)).filter(x => x > 0);
      if (idArr.length) {
        await M().runSql(`DELETE FROM \`${config.db.prefix}pictures\` WHERE id IN (${idArr.join(',')})`);
      }
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('图库记录删除成功！') });
  }

  if (act === 'uploadcert') {
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('证书上传处理成功！') });
  }

  if (act === 'loginlog') {
    if (ctrl.frparam('ajax')) {
      const actionType = ctrl.frparam('action_type', 1, '');
      if (actionType === 'unlock') {
        LoginGuard.clearAll();
        return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('所有登录锁定已全部解除！') });
      }
      if (actionType === 'clear') {
        if (!isSuperAdmin) {
          return ctrl.JsonReturn({ code: 1, status: 0, msg: funcs.JZLANG('仅超级管理员可清空登录日志！') });
        }
        await M().runSql(`DELETE FROM \`${config.db.prefix}admin_log\` WHERE logtype='login' OR action='Login/index' OR action='login'`);
        return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('登录日志已全部清空！') });
      }

      const page = ctrl.frparam('page', 6, 1);
      const limit = Math.min(200, Math.max(1, ctrl.frparam('limit', 6, 10)));
      const offset = (page - 1) * limit;

      const whereParts = ["(logtype='login' OR action='Login/index' OR action='login')"];
      if (!isSuperAdmin) {
        const superAdmins = await M('level').findAll({ gid: 1 });
        const superIds = superAdmins.map((a) => a.id);
        if (superIds.length) {
          whereParts.push(`(adminid NOT IN (${superIds.join(',')}) OR adminid IS NULL OR adminid = ${currentAdmin.id})`);
        }
      }

      const username = ctrl.frparam('username', 1, '');
      if (username) {
        const u = username.replace(/'/g, "\\'");
        whereParts.push(`(adminname LIKE '%${u}%' OR title LIKE '%${u}%')`);
      }
      const ip = ctrl.frparam('ip', 1, '');
      if (ip) {
        const i = ip.replace(/'/g, "\\'");
        whereParts.push(`ip LIKE '%${i}%'`);
      }
      const status = ctrl.frparam('status', 1, '');
      if (status !== '' && status !== undefined && status !== null) {
        whereParts.push(`status = ${parseInt(status, 10) || 0}`);
      }

      const whereSql = whereParts.join(' AND ');
      const total = await M('admin_log').getCount(whereSql);
      const rows = await M('admin_log').findAll(whereSql, 'id desc', null, `${offset},${limit}`);
      const data = rows.map((r) => {
        let detail = r.summary || r.errmsg || '';
        if (!detail && r.detail) {
          try {
            const parsed = JSON.parse(r.detail);
            detail = parsed.errmsg || parsed.msg || (r.status === 1 ? '登录成功' : '验证失败');
          } catch(e) {
            detail = r.detail;
          }
        }
        return {
          id: r.id,
          username: r.adminname || r.title || '未知',
          ip: r.ip || '-',
          m: r.module || '登录认证',
          a: r.action || 'Login/index',
          t: funcs.date('Y-m-d H:i:s', r.addtime),
          status: r.status,
          statusText: r.status === 1 ? '<span class="layui-badge layui-bg-green">成功</span>' : '<span class="layui-badge layui-bg-red">失败</span>',
          detail: detail || (r.status === 1 ? '登录成功' : '失败')
        };
      });
      return ctrl.JsonReturn({ code: 0, count: total, data });
    }
    return ctrl.display('loginlog');
  }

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

  // =========================================================================
  // 全局关键字筛选功能：支持多关键字，跨模块检索并罗列出涉及文字与上下文
  // =========================================================================
  if (act === 'keyword_search' || act === 'keywords') {
    const rawKeywords = ctrl.frparam('keywords', 1, '').trim();
    const matchMode = ctrl.frparam('match_mode', 1, 'or').toLowerCase();
    const moldFilter = ctrl.frparam('molds', 1, 'all');

    const kwList = rawKeywords ? rawKeywords.split(/[\s,，;；]+/g).map(s => s.trim()).filter(Boolean) : [];

    const stripTags = (html = '') => {
      return String(html || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    };

    const extractSnippets = (text, fieldName = '内容', snippetLen = 45) => {
      if (!text) return [];
      const clean = stripTags(text);
      const lower = clean.toLowerCase();
      const snippets = [];

      for (const kw of kwList) {
        if (!kw) continue;
        const kwLower = kw.toLowerCase();
        let pos = 0;
        let count = 0;
        while ((pos = lower.indexOf(kwLower, pos)) !== -1 && count < 2) {
          const start = Math.max(0, pos - snippetLen);
          const end = Math.min(clean.length, pos + kw.length + snippetLen);
          let snippet = clean.slice(start, end);
          if (start > 0) snippet = '...' + snippet;
          if (end < clean.length) snippet = snippet + '...';

          for (const k of kwList) {
            if (!k) continue;
            const re = new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
            snippet = snippet.replace(re, '<mark class="kw-hl">$&</mark>');
          }
          snippets.push({ field: fieldName, text: snippet, keyword: kw });
          pos += kw.length;
          count++;
        }
      }
      return snippets;
    };

    const results = [];
    const moduleCounts = {};

    if (kwList.length > 0) {
      const targets = [
        {
          name: '文章管理',
          molds: 'article',
          table: 'article',
          fields: ['title', 'description', 'keywords', 'body', 'author'],
          titleField: 'title',
          timeField: 'addtime',
          getEditUrl: (row) => funcs.U('Article/editarticle', { id: row.id })
        },
        {
          name: '商品管理',
          molds: 'product',
          table: 'product',
          fields: ['title', 'description', 'keywords', 'body'],
          titleField: 'title',
          timeField: 'addtime',
          getEditUrl: (row) => funcs.U('Product/editproduct', { id: row.id })
        },
        {
          name: '栏目管理',
          molds: 'classtype',
          table: 'classtype',
          fields: ['classname', 'description', 'keywords', 'body'],
          titleField: 'classname',
          timeField: null,
          getEditUrl: (row) => funcs.U('Classtype/editclass', { id: row.id })
        },
        {
          name: '系统设置',
          molds: 'sysconfig',
          table: 'sysconfig',
          fields: ['title', 'data', 'field'],
          titleField: 'title',
          timeField: null,
          getEditUrl: (row) => funcs.U('Sys/index')
        },
        {
          name: '留言咨询',
          molds: 'message',
          table: 'message',
          fields: ['title', 'user', 'tel', 'email', 'body'],
          titleField: 'title',
          timeField: 'addtime',
          getEditUrl: (row) => funcs.U('Message/editmessage', { id: row.id })
        },
        {
          name: '评论互动',
          molds: 'comment',
          table: 'comment',
          fields: ['body', 'user'],
          titleField: 'body',
          timeField: 'addtime',
          getEditUrl: (row) => funcs.U('Comment/commentdetails', { id: row.id })
        },
        {
          name: 'TAG标签',
          molds: 'tags',
          table: 'tags',
          fields: ['keywords'],
          titleField: 'keywords',
          timeField: null,
          getEditUrl: (row) => funcs.U('Tags/edittags', { id: row.id })
        },
        {
          name: '客户评价',
          molds: 'pingjia',
          table: 'pingjia',
          fields: ['title', 'zhiye', 'description', 'body'],
          titleField: 'title',
          timeField: null,
          getEditUrl: (row) => funcs.U('Extmolds/edit', { molds: 'pingjia', id: row.id })
        }
      ];

      for (const t of targets) {
        if (moldFilter !== 'all' && moldFilter !== t.molds) continue;

        try {
          const kwClauses = kwList.map((kw) => {
            const escaped = kw.replace(/'/g, "\\'");
            return '(' + t.fields.map((f) => `\`${f}\` LIKE '%${escaped}%'`).join(' OR ') + ')';
          });
          const whereSql = kwClauses.join(matchMode === 'and' ? ' AND ' : ' OR ');

          const queryFields = ['id', ...t.fields];
          if (t.timeField) queryFields.push(t.timeField);
          const uniqueFields = Array.from(new Set(queryFields)).map((f) => `\`${f}\``).join(', ');

          const rows = await M(t.table).findAll(whereSql, 'id desc', uniqueFields, 50);

          for (const row of rows) {
            const allSnippets = [];
            const foundKws = new Set();

            for (const f of t.fields) {
              const val = row[f];
              if (!val) continue;
              const fSnippets = extractSnippets(val, f);
              for (const sn of fSnippets) {
                allSnippets.push(sn);
                foundKws.add(sn.keyword);
              }
            }

            if (allSnippets.length > 0) {
              const itemTitle = stripTags(row[t.titleField] || `ID #${row.id}`).slice(0, 80);
              const dateVal = t.timeField && row[t.timeField] ? funcs.date('Y-m-d H:i', row[t.timeField]) : '-';

              results.push({
                module: t.name,
                molds: t.molds,
                id: row.id,
                title: itemTitle,
                edit_url: t.getEditUrl(row),
                matched_keywords: Array.from(foundKws),
                snippets: allSnippets.slice(0, 4),
                date: dateVal
              });

              moduleCounts[t.name] = (moduleCounts[t.name] || 0) + 1;
            }
          }
        } catch (err) {
          console.error(`Keyword search error in ${t.table}:`, err.message);
        }
      }
    }

    if (ctrl.frparam('ajax') == 1) {
      return ctrl.JsonReturn({
        code: 0,
        count: results.length,
        data: results,
        keywords: kwList,
        moduleCounts
      });
    }

    ctrl.assign({
      keywords: rawKeywords,
      kwList,
      match_mode: matchMode,
      molds: moldFilter,
      results,
      total: results.length,
      module_counts: moduleCounts
    });

    return ctrl.display('system/keyword_search');
  }
}

module.exports = {
  handle
};
