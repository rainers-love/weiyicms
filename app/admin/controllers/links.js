/**
 * LinksController 友情链接与友链分类
 */
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const funcs = require('../../../conf/functions');

async function handle(req, res, { ctrl, action }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();

  if (act === 'linktype') {
    const lists = await M('link_type').findAll(null, 'id asc');
    ctrl.assign({ lists, sum: lists.length });
    return ctrl.display('linktype-list');
  }

  if (act === 'linktypeadd') {
    const name = ctrl.frparam('name', 1, '');
    if (!name) return ctrl.JsonReturn({ code: 1, msg: '分类名称不能为空！' });
    await M('link_type').add({ name });
    return ctrl.JsonReturn({ code: 0, status: 1, msg: '添加成功！' });
  }

  if (act === 'linktypeedit') {
    const id = ctrl.frparam('id', 6, 0);
    const name = ctrl.frparam('name', 1, '');
    if (!id || !name) return ctrl.JsonReturn({ code: 1, msg: '参数错误！' });
    await M('link_type').update({ id }, { name });
    return ctrl.JsonReturn({ code: 0, status: 1, msg: '修改成功！' });
  }

  if (act === 'linktypedelete') {
    const id = ctrl.frparam('id', 6, 0);
    await M('link_type').delete({ id });
    return ctrl.JsonReturn({ code: 0, status: 1, msg: '删除成功！' });
  }

  if (act === 'addlinks') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const title = ctrl.frparam('title', 1, '');
      const url = ctrl.frparam('url', 1, '');
      const tid = ctrl.frparam('tid', 6, 0);
      const orders = ctrl.frparam('orders', 6, 0);
      const isshow = ctrl.frparam('isshow', 6, 1);
      const extra = await funcs.get_fields_data(ctrl.frparam(), 'links');
      await M('links').add({
        ...extra,
        title,
        url,
        tid,
        orders,
        isshow
      });
      return ctrl.JsonReturn({ code: 0, status: 1, msg: '添加成功！' });
    }
    const link_type = await M('link_type').findAll();
    ctrl.assign({ link_type, molds: { biaoshi: 'links', name: '友情链接' } });
    return ctrl.display('links-add');
  }

  if (act === 'editlinks') {
    const id = ctrl.frparam('id', 6, 0);
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const title = ctrl.frparam('title', 1, '');
      const url = ctrl.frparam('url', 1, '');
      const tid = ctrl.frparam('tid', 6, 0);
      const orders = ctrl.frparam('orders', 6, 0);
      const isshow = ctrl.frparam('isshow', 6, 1);
      const extra = await funcs.get_fields_data(ctrl.frparam(), 'links');
      await M('links').update({ id }, {
        ...extra,
        title,
        url,
        tid,
        orders,
        isshow
      });
      return ctrl.JsonReturn({ code: 0, status: 1, msg: '修改成功！' });
    }
    const data = await M('links').find({ id });
    const link_type = await M('link_type').findAll();
    ctrl.assign({ data, link_type, molds: { biaoshi: 'links', name: '友情链接' } });
    return ctrl.display('links-edit');
  }

  if (act === 'deletelinks' || act === 'deleteall') {
    const id = ctrl.frparam('id', 6, 0);
    const dataIds = ctrl.frparam('data', 1, '');
    if (dataIds) {
      const ids = String(dataIds).split(',').map(x => parseInt(x, 10)).filter(x => x > 0);
      if (ids.length) await M().runSql(`DELETE FROM \`${config.db.prefix}links\` WHERE id IN (${ids.join(',')})`);
    } else if (id) {
      await M('links').delete({ id });
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: '删除成功！' });
  }

  const link_type = await M('link_type').findAll();
  const tMap = {};
  for (const t of link_type) tMap[t.id] = t.name;

  if (ctrl.frparam('ajax')) {
    const page = ctrl.frparam('page', 6, 1);
    const limit = ctrl.frparam('limit', 6, 10);
    const pager = new Page('links');
    const rows = await pager.where('1=1').orderby('orders desc, id desc').limit(limit).page(page).go();
    const ajaxdata = (rows || []).map((v) => ({
      ...v,
      new_tid: tMap[v.tid] || '默认分类',
      new_isshow: Number(v.isshow) === 1 ? '显示' : '不显示',
      edit_url: funcs.U('Links/editlinks', { id: v.id })
    }));
    return ctrl.JsonReturn({ code: 0, count: pager.sum, data: ajaxdata });
  }

  const fields_list = await M('fields').findAll({ molds: 'links', islist: 1 }, 'orders desc');
  ctrl.assign({
    molds: { biaoshi: 'links', name: '友情链接' },
    fields_list: fields_list || [],
    link_type,
    fields_search: '',
    isshow: '',
    tid: ''
  });
  return ctrl.display('links-list');
}

module.exports = {
  handle
};
