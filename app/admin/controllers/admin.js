/**
 * AdminController 与 RulersController 管理员、权限组与系统权限节点
 */
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const funcs = require('../../../conf/functions');
const PasswordPolicy = require('../../../extend/PasswordPolicy');

async function handle(req, res, { ctrl, controller, action }) {
  await ctrl.initCommonVars();

  if (controller === 'Rulers') {
    const rows = await M('ruler').findAll(null, 'id asc');
    const lists = funcs.getTree(funcs.set_class_haschild(rows));
    ctrl.assign({ lists, sum: lists.length });
    return ctrl.display('ruler-list');
  }

  const act = (action || 'index').toLowerCase();

  if (act === 'group') {
    const lists = await M('level_group').findAll(null, 'id asc');
    ctrl.assign({ lists, sum: lists.length, pages: '' });
    return ctrl.display('group-list');
  }

  if (act === 'adminadd') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const name = ctrl.frparam('name', 1, '').trim();
      const pass = ctrl.frparam('pass', 1, '');
      if (!name || !pass) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('用户名和密码不能为空！') });
      const gid = ctrl.frparam('gid', 6, 1);
      const email = ctrl.frparam('email', 1, '');
      const tel = ctrl.frparam('tel', 1, '');
      const isshow = ctrl.frparam('status', 6, 1);
      const now = Math.floor(Date.now() / 1000);
      await M('level').add({
        name,
        pass: PasswordPolicy.hashPassword(pass),
        gid,
        email,
        tel,
        status: isshow,
        isshow,
        regtime: now
      });
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('添加管理员成功！') });
    }
    const groups = await M('level_group').findAll(null, 'id asc');
    ctrl.assign({ groups });
    return ctrl.display('admin-add');
  }

  if (act === 'adminedit') {
    const id = ctrl.frparam('id', 6, 0);
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const gid = ctrl.frparam('gid', 6, 1);
      const email = ctrl.frparam('email', 1, '');
      const tel = ctrl.frparam('tel', 1, '');
      const status = ctrl.frparam('status', 6, 1);
      const pass = ctrl.frparam('pass', 1, '');
      const updates = { gid, email, tel, status, isshow: status };
      if (pass) updates.pass = PasswordPolicy.hashPassword(pass);
      await M('level').update({ id }, updates);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('修改成功！') });
    }
    const member = await M('level').find({ id });
    const groups = await M('level_group').findAll(null, 'id asc');
    ctrl.assign({ member, data: member, groups });
    return ctrl.display('admin-edit');
  }

  if (act === 'admindelete' || act === 'deleteall') {
    const id = ctrl.frparam('id', 6, 0);
    const dataIds = ctrl.frparam('data', 1, '');
    if (dataIds) {
      const ids = String(dataIds).split(',').map(x => parseInt(x, 10)).filter(x => x > 1);
      if (ids.length) await M().runSql(`DELETE FROM \`${config.db.prefix}level\` WHERE id IN (${ids.join(',')})`);
    } else if (id > 1) {
      await M('level').delete({ id });
    } else {
      return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('超级管理员不能删除！') });
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('删除成功！') });
  }

  if (act === 'change_status') {
    const id = ctrl.frparam('id', 6, 0);
    if (id === 1) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('超级管理员不能封禁！') });
    const level = await M('level').find({ id });
    if (level) {
      const newStatus = Number(level.status) === 1 ? 0 : 1;
      await M('level').update({ id }, { status: newStatus, isshow: newStatus });
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('状态更新成功！') });
  }

  // adminlist 表格 AJAX 数据接口与页面渲染
  const groups = await M('level_group').findAll(null, 'id asc');
  const gMap = {};
  for (const g of groups) gMap[g.id] = g.name;

  if (ctrl.frparam('ajax')) {
    const page = ctrl.frparam('page', 6, 1);
    const limit = ctrl.frparam('limit', 6, 10);
    const pager = new Page('level');
    const rows = await pager.where('1=1').orderby('id asc').limit(limit).page(page).go();
    const ajaxdata = (rows || []).map((v) => ({
      ...v,
      group: gMap[v.gid] || '普通管理员',
      new_logintime: v.logintime ? funcs.date('Y-m-d H:i:s', v.logintime) : '-',
      new_regtime: v.regtime ? funcs.date('Y-m-d H:i:s', v.regtime) : '-'
    }));
    return ctrl.JsonReturn({ code: 0, count: pager.sum, data: ajaxdata });
  }

  const fields_list = await M('fields').findAll({ molds: 'level', islist: 1 }, 'listorders desc');
  ctrl.assign({
    fields_list: fields_list || [],
    groups,
    fields_search: '',
    status: '',
    starttime: '',
    endtime: '',
    username: ''
  });
  return ctrl.display('admin-list');
}

module.exports = {
  handle
};
