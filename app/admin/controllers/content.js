/**
 * ContentController 文章、商品与扩展模型的通用 CRUD
 */
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const funcs = require('../../../conf/functions');

/**
 * 通用内容模型 CRUD 处理器 (Article / Product / Extmolds 共用核心逻辑)
 */
async function handleContentCrud(ctrl, molds, action) {
  await ctrl.initCommonVars();
  const classtypedata = funcs.classTypeDataSync();
  const moldsRow = (await M('molds').find({ biaoshi: molds })) || { biaoshi: molds, name: molds, isclasstype: 1, ismust: 1, iscontrol: 0 };
  ctrl.assign('molds', moldsRow);
  ctrl.assign('fields_biaoshi', molds);

  const act = (action || 'index').toLowerCase();

  // 1. 列表页 + AJAX 表格数据
  if (act === 'index' || act === 'articlelist' || act === 'productlist') {
    const searchInfo = await ctrl.buildFieldsSearch(molds);
    ctrl.assign('fields_search', searchInfo.fields_search);
    ctrl.assign('fields_list', searchInfo.fields_list);
    ctrl.assign('tid', ctrl.frparam('tid', 6, 0));
    ctrl.assign('title', ctrl.frparam('title', 1, ''));
    ctrl.assign('isshow', ctrl.frparam('isshow', 6, 0));
    ctrl.assign('jzattr', ctrl.frparam('jzattr', 6, 0));

    if (ctrl.frparam('ajax')) {
      const page = Math.max(1, ctrl.frparam('page', 6, 1));
      const limit = Math.max(1, ctrl.frparam('limit', 6, 15));
      const whereParts = ['1=1'];

      const tid = ctrl.frparam('tid', 6, 0);
      if (tid > 0) {
        const cIds = classtypedata[tid]?.children?.ids || [tid];
        whereParts.push(`(tid IN (${cIds.join(',')}) OR tids LIKE '%,${tid},%')`);
      }
      const isshow = ctrl.frparam('isshow', 6, 0);
      if (isshow > 0) {
        whereParts.push(`isshow = ${isshow === 1 ? 1 : isshow === 2 ? 0 : isshow - 1}`);
      }
      const title = ctrl.frparam('title', 1, '');
      if (title) {
        const st = title.replace(/'/g, "\\'");
        whereParts.push(`(title LIKE '%${st}%' OR keywords LIKE '%${st}%')`);
      }
      const jzattr = ctrl.frparam('jzattr', 6, 0);
      if (jzattr > 0) {
        whereParts.push(`jzattr LIKE '%,${jzattr},%'`);
      }
      if (searchInfo.whereSql) {
        whereParts.push(searchInfo.whereSql);
      }

      const whereSql = whereParts.join(' AND ');
      const pager = new Page(molds);
      const rows = await pager.where(whereSql).orderby('istop desc,orders desc,id desc').limit(limit).page(page).go();

      const attrRows = await M('attr').findAll();
      const attrMap = {};
      for (const a of attrRows) attrMap[a.id] = a.name;

      for (const r of rows) {
        r.new_tid = classtypedata[r.tid]?.classname || '未分类';
        r.new_isshow = Number(r.isshow) === 1 ? '已审' : Number(r.isshow) === 2 ? '退回' : '未审';
        r.new_attr = String(r.jzattr || '')
          .split(',')
          .filter(Boolean)
          .map((id) => attrMap[id] || id)
          .join(',');
        r.new_addtime = r.addtime ? funcs.date('Y-m-d H:i:s', r.addtime) : '';
        r.url = funcs.gourl(r, r.htmlurl);
        r.edit_url =
          molds === 'article'
            ? funcs.U('Article/editarticle', { id: r.id })
            : molds === 'product'
            ? funcs.U('Product/editproduct', { id: r.id })
            : funcs.U('Extmolds/editmolds', { id: r.id, molds });
      }

      return ctrl.JsonReturn({
        code: 0,
        msg: '',
        count: pager.sum,
        data: rows
      });
    }

    const tplName = molds === 'article' ? 'article-list' : molds === 'product' ? 'product-list' : 'extmolds-list';
    return ctrl.display(tplName);
  }

  // 2. 新增内容
  if (act === 'addarticle' || act === 'addproduct' || act === 'addmolds') {
    if (ctrl.frparam('go') == 1 || ctrl.req.method === 'POST') {
      let data = { ...ctrl.frparam() };
      data = await funcs.get_fields_data(data, molds);
      const tid = ctrl.frparam('tid', 6, 0);

      if (Number(moldsRow.ismust) === 1 && !tid) {
        return ctrl.JsonReturn({ code: 1, status: 0, msg: funcs.JZLANG('请选择栏目！') });
      }
      if (!data.title && (molds === 'article' || molds === 'product')) {
        return ctrl.JsonReturn({ code: 1, status: 0, msg: funcs.JZLANG('标题不能为空！') });
      }

      const now = Math.floor(Date.now() / 1000);
      const addtimeStr = ctrl.frparam('addtime', 1, '');
      const addtime = addtimeStr ? Math.floor(new Date(addtimeStr).getTime() / 1000) || now : now;

      const tidsArr = ctrl.frparam('tids', 2, []);
      const jzattrArr = ctrl.frparam('jzattr', 2, []);

      const record = {
        ...data,
        tid,
        tids: Array.isArray(tidsArr) && tidsArr.length ? `,${tidsArr.join(',')},` : data.tids || '',
        jzattr: Array.isArray(jzattrArr) && jzattrArr.length ? `,${jzattrArr.join(',')},` : data.jzattr || '',
        htmlurl: classtypedata[tid]?.htmlurl || data.htmlurl || molds,
        molds,
        userid: ctrl.session.admin?.id || 1,
        addtime,
        isshow: ctrl.frparam('isshow', 6, 1),
        orders: ctrl.frparam('orders', 6, 0),
        hits: ctrl.frparam('hits', 6, 0)
      };
      delete record.go;
      delete record.ajax;
      delete record['tids[]'];
      delete record['jzattr[]'];

      const newId = await M(molds).add(record);
      return ctrl.JsonReturn({ code: 0, status: 1, id: newId, msg: funcs.JZLANG('添加成功！') });
    }

    ctrl.assign('tid', ctrl.frparam('tid', 6, 0));
    ctrl.assign('data', {});
    const tplName = molds === 'article' ? 'article-add' : molds === 'product' ? 'product-add' : 'extmolds-add';
    return ctrl.display(tplName);
  }

  // 3. 编辑内容
  if (act === 'editarticle' || act === 'editproduct' || act === 'editmolds') {
    const id = ctrl.frparam('id', 6, 0);
    if (ctrl.frparam('go') == 1 || ctrl.req.method === 'POST') {
      let data = { ...ctrl.frparam() };
      data = await funcs.get_fields_data(data, molds);
      const tid = ctrl.frparam('tid', 6, 0);
      const tidsArr = ctrl.frparam('tids', 2, []);
      const jzattrArr = ctrl.frparam('jzattr', 2, []);
      const addtimeStr = ctrl.frparam('addtime', 1, '');
      const addtime = addtimeStr ? Math.floor(new Date(addtimeStr).getTime() / 1000) : Math.floor(Date.now() / 1000);

      const updates = {
        ...data,
        tid,
        tids: Array.isArray(tidsArr) && tidsArr.length ? `,${tidsArr.join(',')},` : data.tids || '',
        jzattr: Array.isArray(jzattrArr) && jzattrArr.length ? `,${jzattrArr.join(',')},` : data.jzattr || '',
        htmlurl: classtypedata[tid]?.htmlurl || data.htmlurl || molds,
        addtime
      };
      delete updates.id;
      delete updates.go;
      delete updates.ajax;
      delete updates['tids[]'];
      delete updates['jzattr[]'];

      await M(molds).update({ id }, updates);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('修改成功！') });
    }

    const row = await M(molds).find({ id });
    if (!row) return ctrl.Error(funcs.JZLANG('未找到对应内容！'));
    ctrl.assign('data', row);
    const tplName = molds === 'article' ? 'article-edit' : molds === 'product' ? 'product-edit' : 'extmolds-edit';
    return ctrl.display(tplName);
  }

  // 4. 单条/批量删除（移入回收站）
  if (act === 'deletearticle' || act === 'deleteproduct' || act === 'deletemolds' || act === 'deleteall') {
    const id = ctrl.frparam('id', 6, 0);
    const dataStr = ctrl.frparam('data', 1, '');
    const ids = id > 0 ? [id] : dataStr.split(',').map((n) => parseInt(n, 10)).filter((n) => !isNaN(n) && n > 0);
    if (!ids.length) {
      return ctrl.JsonReturn({ code: 1, status: 0, msg: funcs.JZLANG('请选择要删除的数据！') });
    }
    for (const delId of ids) {
      const oldRow = await M(molds).find({ id: delId });
      if (oldRow) {
        await M('recycle').add({
          molds,
          aid: delId,
          tid: oldRow.tid || 0,
          title: oldRow.title || `${molds}#${delId}`,
          data: JSON.stringify(oldRow),
          addtime: Math.floor(Date.now() / 1000)
        });
        await M(molds).delete({ id: delId });
      }
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('删除成功！') });
  }

  // 5. 复制单条/批量复制
  if (act === 'copyarticle' || act === 'copyproduct' || act === 'copymolds' || act === 'copyall') {
    const id = ctrl.frparam('id', 6, 0);
    const dataStr = ctrl.frparam('data', 1, '');
    const ids = id > 0 ? [id] : dataStr.split(',').map((n) => parseInt(n, 10)).filter((n) => !isNaN(n) && n > 0);
    for (const cid of ids) {
      const orig = await M(molds).find({ id: cid });
      if (orig) {
        const clone = { ...orig };
        delete clone.id;
        clone.addtime = Math.floor(Date.now() / 1000);
        await M(molds).add(clone);
      }
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('复制成功！') });
  }

  // 6. 批量修改栏目 / 审核状态 / 推荐属性 / 排序
  if (act === 'changetype') {
    const tid = ctrl.frparam('tid', 6, 0);
    const ids = ctrl.frparam('data', 1, '').split(',').map((n) => parseInt(n, 10)).filter((n) => n > 0);
    if (tid > 0 && ids.length) {
      const htmlurl = classtypedata[tid]?.htmlurl || molds;
      await M(molds).update({ id: ['in', ids] }, { tid, htmlurl });
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('批量移动成功！') });
  }

  if (act === 'checkall') {
    const isshow = ctrl.frparam('isshow', 6, 1);
    const ids = ctrl.frparam('data', 1, '').split(',').map((n) => parseInt(n, 10)).filter((n) => n > 0);
    if (ids.length) {
      await M(molds).update({ id: ['in', ids] }, { isshow });
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('批量审核成功！') });
  }

  if (act === 'changeattribute') {
    const jzattr = ctrl.frparam('jzattr', 6, 0);
    const ids = ctrl.frparam('data', 1, '').split(',').map((n) => parseInt(n, 10)).filter((n) => n > 0);
    for (const aid of ids) {
      const row = await M(molds).find({ id: aid });
      if (row) {
        const cur = String(row.jzattr || '').split(',').filter(Boolean);
        if (cur.includes(String(jzattr))) {
          const next = cur.filter((x) => x !== String(jzattr));
          await M(molds).update({ id: aid }, { jzattr: next.length ? `,${next.join(',')},` : '' });
        } else {
          cur.push(String(jzattr));
          await M(molds).update({ id: aid }, { jzattr: `,${cur.join(',')},` });
        }
      }
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('属性修改成功！') });
  }

  if (act === 'editarticleorders' || act === 'editproductorders' || act === 'editorders') {
    const id = ctrl.frparam('id', 6, 0);
    const orders = ctrl.frparam('orders', 6, 0);
    await M(molds).update({ id }, { orders });
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('排序更新成功！') });
  }

  return ctrl.JsonReturn({ code: 0, status: 1, msg: 'ok' });
}

async function handle(req, res, { ctrl, controller, action }) {
  if (controller === 'Article') {
    return handleContentCrud(ctrl, 'article', action);
  }
  if (controller === 'Product') {
    return handleContentCrud(ctrl, 'product', action);
  }
  if (controller === 'Extmolds') {
    const molds = ctrl.frparam('molds', 1, 'article');
    return handleContentCrud(ctrl, molds, action);
  }
}

module.exports = {
  handle,
  handleContentCrud
};
