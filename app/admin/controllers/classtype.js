/**
 * ClasstypeController 栏目与分类管理
 */
const fs = require('fs');
const path = require('path');
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const funcs = require('../../../conf/functions');
const Pinyin = require('../../../extend/Pinyin');

async function handle(req, res, { ctrl, action }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();
  ctrl.assign('fields_biaoshi', 'classtype');

  if (act === 'index') {
    const molds = await M('molds').findAll({ ismust: 1 });
    ctrl.assign({
      molds: { biaoshi: 'classtype', name: '栏目' },
      moldslist: molds,
      classtypes: funcs.runtimeStore.classtypetree || []
    });
    return ctrl.display('classtype-list');
  }

  if (act === 'addclass') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const classname = ctrl.frparam('classname', 1, '');
      if (!classname) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('栏目名称不能为空！') });
      let htmlurl = ctrl.frparam('htmlurl', 1, '');
      if (!htmlurl) htmlurl = Pinyin.getPinyin(classname);
      const extraData = await funcs.get_fields_data(ctrl.frparam(), 'classtype');
      const record = {
        ...extraData,
        classname,
        seo_classname: ctrl.frparam('seo_classname', 1, ''),
        keywords: ctrl.frparam('keywords', 1, ''),
        description: ctrl.frparam('description', 1, ''),
        body: ctrl.frparam('body', 4, ''),
        litpic: ctrl.frparam('litpic', 1, ''),
        molds: ctrl.frparam('molds', 1, 'article'),
        pid: ctrl.frparam('pid', 6, 0),
        htmlurl,
        lists_html: (ctrl.frparam('lists_html_write', 1, '') || ctrl.frparam('lists_html', 1, 'list')).replace(/\.html$/i, ''),
        details_html: (ctrl.frparam('details_html_write', 1, '') || ctrl.frparam('details_html', 1, 'details')).replace(/\.html$/i, ''),
        lists_num: ctrl.frparam('lists_num', 6, 10),
        orders: ctrl.frparam('orders', 6, 0),
        isshow: ctrl.frparam('isshow', 6, 1),
        ishome: ctrl.frparam('ishome', 6, 1),
        isclose: ctrl.frparam('isclose', 6, 0),
        gourl: ctrl.frparam('gourl', 1, '')
      };
      delete record['go'];
      const newId = await M('classtype').add(record);
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, id: newId, msg: funcs.JZLANG('栏目添加成功！') });
    }
    const molds = await M('molds').findAll();
    ctrl.assign({
      pid: ctrl.frparam('pid', 6, 0),
      biaoshi: ctrl.frparam('biaoshi', 1, 'article'),
      fields_biaoshi: 'classtype',
      molds,
      classtypes: funcs.runtimeStore.classtypetree || []
    });
    return ctrl.display('classtype-add');
  }

  if (act === 'addmany') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const molds = ctrl.frparam('molds', 1, 'article');
      const pid = ctrl.frparam('pid', 6, 0);
      const rawNames = ctrl.frparam('classname', 1, '');
      const lines = rawNames.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      for (const line of lines) {
        const [cname, customUrl] = line.split('|');
        await M('classtype').add({
          classname: cname.trim(),
          htmlurl: (customUrl && customUrl.trim()) || Pinyin.getPinyin(cname.trim()),
          molds,
          pid,
          lists_html: ctrl.frparam('lists_html', 1, 'list'),
          details_html: ctrl.frparam('details_html', 1, 'details'),
          lists_num: ctrl.frparam('lists_num', 6, 10),
          isshow: ctrl.frparam('isshow', 6, 1),
          orders: 0
        });
      }
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('批量添加成功！') });
    }
    const molds = await M('molds').findAll();
    ctrl.assign({ molds, fields_biaoshi: 'classtype', classtypes: funcs.runtimeStore.classtypetree || [] });
    return ctrl.display('classtype-addmany');
  }

  if (act === 'editclass') {
    const id = ctrl.frparam('id', 6, 0);
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const classname = ctrl.frparam('classname', 1, '');
      const extraData = await funcs.get_fields_data(ctrl.frparam(), 'classtype');
      const updates = {
        ...extraData,
        classname,
        seo_classname: ctrl.frparam('seo_classname', 1, ''),
        keywords: ctrl.frparam('keywords', 1, ''),
        description: ctrl.frparam('description', 1, ''),
        body: ctrl.frparam('body', 4, ''),
        litpic: ctrl.frparam('litpic', 1, ''),
        molds: ctrl.frparam('molds', 1, 'article'),
        pid: ctrl.frparam('pid', 6, 0),
        htmlurl: ctrl.frparam('htmlurl', 1, '') || Pinyin.getPinyin(classname),
        lists_html: (ctrl.frparam('lists_html_write', 1, '') || ctrl.frparam('lists_html', 1, '')).replace(/\.html$/i, ''),
        details_html: (ctrl.frparam('details_html_write', 1, '') || ctrl.frparam('details_html', 1, '')).replace(/\.html$/i, ''),
        lists_num: ctrl.frparam('lists_num', 6, 10),
        orders: ctrl.frparam('orders', 6, 0),
        isshow: ctrl.frparam('isshow', 6, 1),
        ishome: ctrl.frparam('ishome', 6, 1),
        isclose: ctrl.frparam('isclose', 6, 0),
        gourl: ctrl.frparam('gourl', 1, '')
      };
      delete updates['go'];
      delete updates['id'];
      await M('classtype').update({ id }, updates);
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('栏目修改成功！') });
    }
    const data = await M('classtype').find({ id });
    const molds = await M('molds').findAll();
    ctrl.assign({ data, molds, fields_biaoshi: 'classtype', classtypes: funcs.runtimeStore.classtypetree || [] });
    return ctrl.display('classtype-edit');
  }

  if (act === 'changeclass') {
    const pid = ctrl.frparam('pid', 6, 0);
    const tids = ctrl.frparam('tids', 1, '');
    if (tids) {
      const tidArr = tids.split(',').map(x => parseInt(x, 10)).filter(x => x > 0);
      for (const tid of tidArr) {
        if (tid === pid) continue;
        await M('classtype').update({ id: tid }, { pid });
      }
      await funcs.refreshRuntimeStore(true);
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('批量修改栏目成功！') });
  }

  if (act === 'deleteclass') {
    const id = ctrl.frparam('id', 6, 0);
    const hasChild = await M('classtype').find({ pid: id });
    if (hasChild) {
      return ctrl.JsonReturn({ code: 1, status: 0, msg: funcs.JZLANG('请先删除该栏目下的子栏目！') });
    }
    await M('classtype').delete({ id });
    await funcs.refreshRuntimeStore(true);
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('栏目删除成功！') });
  }

  if (act === 'change_status') {
    const id = ctrl.frparam('id', 6, 0);
    const row = await M('classtype').find({ id });
    if (row) {
      await M('classtype').update({ id }, { isshow: Number(row.isshow) === 1 ? 0 : 1 });
      await funcs.refreshRuntimeStore(true);
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: '更新成功' });
  }

  if (act === 'editclassorders') {
    const id = ctrl.frparam('id', 6, 0);
    const orders = ctrl.frparam('orders', 6, 0);
    await M('classtype').update({ id }, { orders });
    await funcs.refreshRuntimeStore(true);
    return ctrl.JsonReturn({ code: 0, status: 1, msg: '排序已更新' });
  }

  // 10. 异步获取下级/子级栏目树结构 HTML
  if (act === 'getchildren') {
    const id = ctrl.frparam('id', 6, 0);
    const lists = await M('classtype').findAll({ pid: id }, 'orders desc,id asc');
    const classtypedata = funcs.classTypeDataSync() || {};
    const parent = classtypedata[id] || (await M('classtype').find({ id })) || {};
    const parentLevel = Number(parent.level || (parent.pid == 0 ? 0 : 1));

    for (const item of (lists || [])) {
      const cached = classtypedata[item.id];
      item.level = (cached && cached.level != null) ? cached.level : (parentLevel + 1);
      // Ensure haschild is accurately set
      if (cached && cached.haschild !== undefined) {
        item.haschild = cached.haschild;
      } else {
        const childCount = await M('classtype').getCount({ pid: item.id });
        item.haschild = childCount > 0 ? 1 : 0;
      }
    }

    ctrl.assign({
      lists: lists || [],
      classtypedata: classtypedata || {},
      tids: ctrl.session.admin?.tids || ''
    });
    return ctrl.display('getchildren');
  }

  if (act === 'get_pinyin') {
    const classname = ctrl.frparam('classname', 1, '');
    return ctrl.JsonReturn({ code: 0, data: Pinyin.getPinyin(classname) });
  }

  if (act === 'get_html' || act === 'gethtml') {
    const molds = ctrl.frparam('molds', 1, 'article').toLowerCase();
    const webconf = funcs.webConfSync();
    const theme = webconf.pc_template || 'cms';
    const templateBase = path.join(config.paths.root, 'static', theme);
    const moldDir = path.join(templateBase, molds);

    const fileArray = [];
    const seenValues = new Set();

    const scanHtmlFiles = (dir) => {
      if (!fs.existsSync(dir)) return;
      try {
        const files = fs.readdirSync(dir);
        for (const f of files) {
          if (f.endsWith('.html') && !f.startsWith('.')) {
            const val = f.replace(/\.html$/i, '');
            if (!seenValues.has(val)) {
              seenValues.add(val);
              fileArray.push({
                html: f,
                value: val
              });
            }
          }
        }
      } catch (e) {}
    };

    scanHtmlFiles(moldDir);
    scanHtmlFiles(templateBase);

    const mRow = (await M('molds').find({ biaoshi: molds })) || {};
    const defaultList = (mRow.list_html || 'list').replace(/\.html$/i, '');
    const defaultDetail = (mRow.details_html || 'details').replace(/\.html$/i, '');

    if (!fileArray.length) {
      fileArray.push({ html: `${defaultList}.html`, value: defaultList });
      fileArray.push({ html: `${defaultDetail}.html`, value: defaultDetail });
    }

    return ctrl.JsonReturn({
      code: 0,
      data: fileArray,
      lists_html: defaultList,
      details_html: defaultDetail
    });
  }
}

module.exports = {
  handle
};
