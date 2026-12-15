/**
 * InteractiveController 留言、评论、收藏、标签、属性与内链管理
 */
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const funcs = require('../../../conf/functions');
const { handleContentCrud } = require('./content');

async function handle(req, res, { ctrl, controller, action }) {
  await ctrl.initCommonVars();

  if (controller === 'Comment') {
    if (ctrl.frparam('ajax')) {
      const pager = new Page('comment');
      const rows = await pager.where('1=1').orderby('id desc').limit(ctrl.frparam('limit', 6, 15)).page(ctrl.frparam('page', 6, 1)).go();
      return ctrl.JsonReturn({ code: 0, count: pager.sum, data: rows });
    }
    return ctrl.display('comment-list');
  }

  if (controller === 'Message') {
    if (ctrl.frparam('ajax')) {
      const pager = new Page('message');
      const rows = await pager.where('1=1').orderby('id desc').limit(ctrl.frparam('limit', 6, 15)).page(ctrl.frparam('page', 6, 1)).go();
      return ctrl.JsonReturn({ code: 0, count: pager.sum, data: rows });
    }
    return ctrl.display('message-list');
  }

  if (controller === 'Collect') {
    const lists = await M('collect').findAll(null, 'orders desc,id desc');
    const collect_type = await M('collect_type').findAll();
    ctrl.assign({ lists, collect_type, sum: lists.length, pages: '' });
    return ctrl.display('collect-list');
  }

  if (controller === 'Tags') {
    return handleContentCrud(ctrl, 'tags', action);
  }

  if (controller === 'Jzattr') {
    const act = (action || 'index').toLowerCase();

    if (act === 'index') {
      const lists = await M('attr').findAll(null, 'id asc');
      if (ctrl.frparam('ajax')) {
        const ajaxdata = lists.map((v) => ({
          ...v,
          new_isshow: Number(v.isshow) === 1 ? funcs.JZLANG('显示') : funcs.JZLANG('隐藏')
        }));
        return ctrl.JsonReturn({ code: 0, count: ajaxdata.length, data: ajaxdata });
      }
      ctrl.assign({ lists, sum: lists.length });
      return ctrl.display('attr-list');
    }

    if (act === 'addattr') {
      const name = ctrl.frparam('v', 1, '').trim();
      if (!name) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('请输入属性名称！') });
      const exists = await M('attr').find({ name });
      if (exists) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('属性已存在！') });
      await M('attr').add({ name, isshow: 1 });
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, msg: funcs.JZLANG('添加成功！') });
    }

    if (act === 'editattr') {
      const id = ctrl.frparam('id', 6, 0);
      const name = ctrl.frparam('v', 1, '').trim();
      if (!id) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('参数错误！') });
      if (!name) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('请输入属性名称！') });
      const exists = await M('attr').find(['name = ? AND id != ?', [name, id]]);
      if (exists) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('属性已存在！') });
      await M('attr').update({ id }, { name });
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, msg: funcs.JZLANG('修改成功！') });
    }

    if (act === 'delattr') {
      const id = ctrl.frparam('id', 6, 0);
      if (id <= 3) {
        return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('系统属性只允许修改和隐藏，不允许删除！') });
      }
      await M('attr').delete({ id });
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, msg: funcs.JZLANG('删除成功！') });
    }

    if (act === 'changestatus') {
      const id = ctrl.frparam('id', 6, 0);
      const isshow = ctrl.frparam('value', 6, 0);
      await M('attr').update({ id }, { isshow });
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, info: funcs.JZLANG('修改成功！'), msg: funcs.JZLANG('修改成功！') });
    }
  }

  if (controller === 'Jzchain') {
    if (ctrl.frparam('ajax')) {
      const pager = new Page('chain');
      const rows = await pager.where('1=1').orderby('id desc').limit(ctrl.frparam('limit', 6, 15)).page(ctrl.frparam('page', 6, 1)).go();
      return ctrl.JsonReturn({ code: 0, count: pager.sum, data: rows });
    }
    return ctrl.display('chain-list');
  }
}

module.exports = {
  handle
};
