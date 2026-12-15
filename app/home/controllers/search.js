/**
 * WeiyiCMS - 前台搜索与标签控制器模块
 * 负责全站搜索、多模型联合搜索、多条件属性筛选、TAGS 标签聚合
 */

const config = require('../../../conf/config');
const funcs = require('../../../conf/functions');
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const BaseController = require('../../../core/controller');
const { setupHomeGeo, buildBreadcrumb } = require('../common');

function registerRoutes(router) {
  // =========================================================================
  // 1. 单模型搜索 (/search)
  // =========================================================================
  router.all(['/search', '/search.html', '/home/search'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Home', action: 'search' });
      await ctrl.initCommonVars();
      setupHomeGeo(ctrl);

      const webconf = funcs.webConfSync();
      const classtypedata = funcs.classTypeDataSync();
      const allowedTables = String(webconf.search_table || 'article|product')
        .split('|')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      const molds = ctrl.frparam('molds', 1, 'article').toLowerCase();
      const word = ctrl.frparam('word', 1, '');
      const tid = ctrl.frparam('tid', 1, '');
      const pageNum = ctrl.frparam('page', 6, 1);
      const limit = ctrl.frparam('limit', 6, 15);

      if (!allowedTables.includes(molds)) {
        return ctrl.Error(funcs.JZLANG('搜索超出设定范围！'));
      }
      if (!word) {
        return ctrl.Error(funcs.JZLANG('请输入关键词搜索！'));
      }

      const searchFields = String(webconf.search_words || 'title').split('|').map((s) => s.trim()).filter(Boolean);
      const safeWord = word.replace(/'/g, "\\'");
      const likeParts = searchFields.map((col) => `\`${col}\` LIKE '%${safeWord}%'`);
      let sql = `isshow = 1 AND (${likeParts.join(' OR ')})`;

      if (tid) {
        if (ctrl.frparam('isall') && classtypedata[tid]) {
          sql += ` AND tid IN (${classtypedata[tid].children.ids.join(',')})`;
        } else {
          const safeTids = tid.split(',').map((n) => parseInt(n, 10)).filter((n) => !isNaN(n));
          if (safeTids.length) sql += ` AND tid IN (${safeTids.join(',')})`;
        }
      }

      const pager = new Page(molds);
      pager.typeurl = 'search';
      pager.baseUrl = `/search?molds=${encodeURIComponent(molds)}&word=${encodeURIComponent(word)}`;
      const data = await pager.where(sql).orderby('id desc').limit(limit).page(pageNum).go();
      for (const row of data) {
        if (!row.url) row.url = funcs.gourl(row, row.htmlurl);
        row.class_name = classtypedata[row.tid]?.classname || '';
        row.class_url = classtypedata[row.tid]?.url || '';
        row.class_litpic = classtypedata[row.tid]?.litpic || '';
        row.format_addtime = row.addtime ? funcs.date('Y-m-d H:i:s', row.addtime) : '';
      }

      ctrl.assign({
        word,
        molds,
        frpage: pageNum,
        currentpage: pageNum,
        lists: data,
        sum: pager.sum,
        listpage: pager.listpage,
        prevpage: pager.prevpage,
        nextpage: pager.nextpage,
        allpage: pager.allpage,
        pages: pager.pageList(5, '&page=')
      });

      if (ctrl.frparam('ajax') && webconf.isajax) {
        return ctrl.JsonReturn({
          code: 0,
          data,
          lists: pager.listpage,
          sum: pager.sum,
          allpage: pager.allpage,
          msg: 'success'
        });
      }

      return ctrl.display('search');
    } catch (e) {
      next(e);
    }
  });

  // =========================================================================
  // 2. 多模型联合搜索 (/searchAll)
  // =========================================================================
  router.all(['/searchAll', '/searchall', '/searchAll.html', '/home/searchall'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Home', action: 'searchAll' });
      await ctrl.initCommonVars();
      setupHomeGeo(ctrl);

      const webconf = funcs.webConfSync();
      const classtypedata = funcs.classTypeDataSync();
      const word = ctrl.frparam('word', 1, '');
      const pageNum = ctrl.frparam('page', 6, 1);
      const limit = ctrl.frparam('limit', 6, 15);
      if (!word) {
        return ctrl.Error(funcs.JZLANG('请输入关键词搜索！'));
      }

      const allowedTables = String(webconf.search_table_muti || 'article|product')
        .split('|')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const fieldsMuti = webconf.search_fields_muti || 'id,tid,title,litpic,description,addtime,htmlurl,ownurl,molds,hits';
      const searchWords = String(webconf.search_words_muti || 'title').split('|').map((s) => s.trim()).filter(Boolean);
      const safeWord = word.replace(/'/g, "\\'");
      const whereClause = `isshow = 1 AND (${searchWords.map((c) => `\`${c}\` LIKE '%${safeWord}%'`).join(' OR ')})`;

      const unions = allowedTables.map(
        (t) => `SELECT ${fieldsMuti} FROM \`${config.db.prefix}${t}\` WHERE ${whereClause}`
      );
      const unionSql = unions.join(' UNION ALL ');

      const pager = new Page();
      pager.typeurl = 'search';
      pager.baseUrl = `/searchAll?word=${encodeURIComponent(word)}`;
      const data = await pager.where(unionSql).setPage({ limit }).page(pageNum).goSql();
      for (const row of data) {
        row.url = funcs.gourl(row, row.htmlurl);
        row.class_name = classtypedata[row.tid]?.classname || '';
        row.class_url = classtypedata[row.tid]?.url || '';
        row.class_litpic = classtypedata[row.tid]?.litpic || '';
        row.format_addtime = row.addtime ? funcs.date('Y-m-d H:i:s', row.addtime) : '';
      }

      ctrl.assign({
        word,
        frpage: pageNum,
        currentpage: pageNum,
        lists: data,
        sum: pager.sum,
        listpage: pager.listpage,
        pagelist: pager.listpage,
        prevpage: pager.prevpage,
        nextpage: pager.nextpage,
        allpage: pager.allpage,
        pages: pager.pageList(5, '&page=')
      });

      if (ctrl.frparam('ajax')) {
        return ctrl.JsonReturn({ code: 0, data });
      }
      return ctrl.display('search');
    } catch (e) {
      next(e);
    }
  });

  // =========================================================================
  // 3. 多条件属性筛选 (/screen-molds-tid-...)
  // =========================================================================
  router.all(/^\/screen-(.+?)(?:\.html)?$/i, async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Screen', action: 'index' });
      await ctrl.initCommonVars();
      setupHomeGeo(ctrl);

      const classtypedata = funcs.classTypeDataSync();
      const webconf = funcs.webConfSync();
      const tail = req.params[0] || '';
      const segments = tail.split('-').filter((s) => s !== '');
      const molds = (segments[0] || 'product').toLowerCase();
      const tid = parseInt(segments[1] || '1', 10) || 1;
      const typeObj = classtypedata[tid] || Object.values(classtypedata).find((c) => c.molds === molds) || { id: tid, molds, classname: '筛选', lists_html: 'list' };

      let pageNum = ctrl.frparam('page', 6, 1);
      const filters = {};
      for (let i = 2; i < segments.length; i += 2) {
        const k = segments[i];
        const v = segments[i + 1];
        if (!k || v === undefined) continue;
        if (k === 'page') {
          pageNum = parseInt(v, 10) || 1;
        } else if (v !== '0' && v !== '') {
          filters[k] = v;
        }
      }

      const childIds = classtypedata[typeObj.id]?.children?.ids || [typeObj.id];
      let sql = `isshow = 1 AND (tid IN (${childIds.join(',')}) OR tids LIKE '%,${typeObj.id},%')`;

      for (const [fk, fv] of Object.entries(filters)) {
        if (!/^[a-zA-Z0-9_]+$/.test(fk)) continue;
        const fieldRow = await M('fields').find({ molds, field: fk });
        const safeVal = String(fv).replace(/'/g, "\\'");
        if (fieldRow && Number(fieldRow.fieldtype) === 8) {
          sql += ` AND \`${fk}\` LIKE '%,${safeVal},%'`;
        } else {
          sql += ` AND \`${fk}\` = '${safeVal}'`;
        }
      }

      const limit = parseInt(typeObj.lists_num || 15, 10) || 15;
      const pager = new Page(molds);
      pager.baseUrl = `/screen-${molds}-${tid}${funcs.change_parse_url(filters, '__none__')}`;
      const data = await pager.where(sql).orderby('istop desc,orders desc,id desc').limit(limit).page(pageNum).go();
      for (const row of data) {
        row.url = funcs.gourl(row, row.htmlurl);
        row.class_name = typeObj.classname;
        row.class_url = typeObj.url;
      }

      const { positions_data, positions } = buildBreadcrumb(typeObj, classtypedata, webconf);
      ctrl.assign({
        type: typeObj,
        filters,
        frpage: pageNum,
        currentpage: pageNum,
        lists: data,
        sum: pager.sum,
        listpage: pager.listpage,
        prevpage: pager.prevpage,
        nextpage: pager.nextpage,
        allpage: pager.allpage,
        pages: pager.pageList(5, '-page-'),
        positions_data,
        positions
      });

      let listsHtml = typeObj.lists_html || 'list';
      listsHtml = String(listsHtml).replace(/\.html$/i, '');
      return ctrl.display(`${molds}/${listsHtml}`);
    } catch (e) {
      next(e);
    }
  });

  // =========================================================================
  // 4. TAGS 标签聚合 (/tags/*)
  // =========================================================================
  router.all(
    ['/tags', '/tags.html', '/tags/index', '/tags/index.html', '/tags/index/id/:id', '/tags/index/tagname/:tagname'],
    async (req, res, next) => {
      try {
        const ctrl = new BaseController(req, res, { controller: 'Tags', action: 'index' });
        await ctrl.initCommonVars();
        setupHomeGeo(ctrl);

        const id = ctrl.frparam('id', 6, 0) || parseInt(String(req.params.id || '').replace(/\.html$/i, ''), 10) || 0;
        const tagname = ctrl.frparam('tagname', 1, '') || String(req.params.tagname || '').replace(/\.html$/i, '');
        const pageNum = ctrl.frparam('page', 6, 1);

        if (id > 0 || tagname) {
          const where = id > 0 ? { id, isshow: 1 } : { keywords: tagname, isshow: 1 };
          const tagRow = await M('tags').find(where);
          if (!tagRow) {
            return ctrl.Error(funcs.JZLANG('未找到相关TAG标签！'));
          }

          const safeKw = String(tagRow.keywords).replace(/'/g, "\\'");
          const sql = `SELECT id,tid,title,litpic,description,addtime,htmlurl,ownurl,molds,hits,tags FROM \`${config.db.prefix}article\` WHERE isshow=1 AND tags LIKE '%,${safeKw},%' UNION ALL SELECT id,tid,title,litpic,description,addtime,htmlurl,ownurl,molds,hits,tags FROM \`${config.db.prefix}product\` WHERE isshow=1 AND tags LIKE '%,${safeKw},%'`;
          const pager = new Page();
          pager.typeurl = 'search';
          pager.baseUrl = `/tags/index?id=${tagRow.id}`;
          const lists = await pager.where(sql).setPage({ limit: 15 }).page(pageNum).goSql();
          const classtypedata = funcs.classTypeDataSync();
          for (const r of lists) {
            r.url = funcs.gourl(r, r.htmlurl);
            r.class_name = classtypedata[r.tid]?.classname || '';
            r.class_url = classtypedata[r.tid]?.url || '';
          }

          ctrl.assign({
            tagname: tagRow.keywords,
            tags: tagRow,
            zfc: tagRow,
            jz: tagRow,
            type: { classname: tagRow.keywords, seo_classname: tagRow.keywords, description: tagRow.description || '' },
            lists,
            sum: pager.sum,
            listpage: pager.listpage,
            prevpage: pager.prevpage,
            nextpage: pager.nextpage,
            allpage: pager.allpage,
            pages: pager.pageList(5, '&page=')
          });
          return await ctrl.display('tags-details');
        }

        const pager = new Page('tags');
        pager.baseUrl = '/tags/index';
        const lists = await pager.where('isshow=1').orderby('orders desc,id desc').limit(50).page(pageNum).go();
        for (const r of lists) {
          r.url = `/tags/index/id/${r.id}.html`;
        }
        ctrl.assign({
          lists,
          sum: pager.sum,
          listpage: pager.listpage,
          pages: pager.pageList(5, '?page=')
        });
        return await ctrl.display('tags');
      } catch (e) {
        next(e);
      }
    }
  );
}

module.exports = {
  registerRoutes
};
