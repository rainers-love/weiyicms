/**
 * MemberController 会员管理、会员权限与会员分组
 */
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const funcs = require('../../../conf/functions');
const PasswordPolicy = require('../../../extend/PasswordPolicy');

async function handle(req, res, { ctrl, action }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();

  if (act === 'power') {
    const rows = await M('power').findAll(null, 'id asc');
    const lists = funcs.getTree(funcs.set_class_haschild(rows || []));
    ctrl.assign({ lists, sum: (rows || []).length });
    return ctrl.display('power-list');
  }

  if (act === 'addrulers') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const name = ctrl.frparam('name', 1, '');
      const actVal = ctrl.frparam('action', 1, '');
      const pid = ctrl.frparam('pid', 6, 0);
      await M('power').add({ name, action: actVal, pid });
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('添加权限成功！') });
    }
    ctrl.assign('fields_biaoshi', 'power');
    return ctrl.display('power-add');
  }

  if (act === 'editrulers') {
    const id = ctrl.frparam('id', 6, 0);
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const name = ctrl.frparam('name', 1, '');
      const actVal = ctrl.frparam('action', 1, '');
      const pid = ctrl.frparam('pid', 6, 0);
      await M('power').update({ id }, { name, action: actVal, pid });
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('修改权限成功！') });
    }
    const data = await M('power').find({ id });
    ctrl.assign({ data, fields_biaoshi: 'power' });
    return ctrl.display('power-edit');
  }

  if (act === 'delrulers') {
    const id = ctrl.frparam('id', 6, 0);
    await M('power').delete({ id });
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('删除成功！') });
  }

  if (act === 'index') {
    const fields_list = await M('fields').findAll({ molds: 'member', islist: 1 }, 'listorders desc');
    if (ctrl.frparam('ajax')) {
      const page = ctrl.frparam('page', 6, 1);
      const limit = ctrl.frparam('limit', 6, 10);
      const pager = new Page('member');
      const rows = await pager.where('1=1').orderby('id desc').limit(limit).page(page).go();
      const groups = await M('member_group').findAll();
      const gMap = {};
      for (const g of groups) gMap[g.id] = g.name;

      const ajaxdata = (rows || []).map((v) => ({
        ...v,
        group_name: gMap[v.gid] || '普通会员',
        edit_url: funcs.U('Member/memberedit', { id: v.id }),
        new_regtime: v.regtime ? funcs.date('Y-m-d H:i:s', v.regtime) : '-',
        new_logintime: v.logintime ? funcs.date('Y-m-d H:i:s', v.logintime) : '-'
      }));
      return ctrl.JsonReturn({ code: 0, count: pager.sum, data: ajaxdata });
    }
    ctrl.assign({
      fields_list: fields_list || [],
      fields_search: ''
    });
    return ctrl.display('member-list');
  }

  if (act === 'memberadd') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const username = ctrl.frparam('username', 1, '');
      const pass = ctrl.frparam('pass', 1, '');
      if (!username || !pass) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('账号和密码不能为空！') });
      const gid = ctrl.frparam('gid', 6, 1);
      const email = ctrl.frparam('email', 1, '');
      const tel = ctrl.frparam('tel', 1, '');
      const isshow = ctrl.frparam('isshow', 6, 1);
      const now = Math.floor(Date.now() / 1000);
      const extra = await funcs.get_fields_data(ctrl.frparam(), 'member');
      await M('member').add({
        ...extra,
        username,
        pass: PasswordPolicy.hashPassword(pass),
        gid,
        email,
        tel,
        isshow,
        regtime: now
      });
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('添加会员成功！') });
    }
    const groups = await M('member_group').findAll();
    ctrl.assign({ groups });
    return ctrl.display('member-add');
  }

  if (act === 'memberedit') {
    const id = ctrl.frparam('id', 6, 0);
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const gid = ctrl.frparam('gid', 6, 1);
      const email = ctrl.frparam('email', 1, '');
      const tel = ctrl.frparam('tel', 1, '');
      const isshow = ctrl.frparam('isshow', 6, 1);
      const pass = ctrl.frparam('pass', 1, '');
      const extra = await funcs.get_fields_data(ctrl.frparam(), 'member');
      const updates = { ...extra, gid, email, tel, isshow };
      if (pass) updates.pass = PasswordPolicy.hashPassword(pass);
      await M('member').update({ id }, updates);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('修改成功！') });
    }
    const data = await M('member').find({ id });
    const groups = await M('member_group').findAll();
    ctrl.assign({ data, groups });
    return ctrl.display('member-edit');
  }

  if (act === 'member_del' || act === 'deleteall') {
    const id = ctrl.frparam('id', 6, 0);
    const dataIds = ctrl.frparam('data', 1, '');
    if (dataIds) {
      const ids = String(dataIds).split(',').map(x => parseInt(x, 10)).filter(x => x > 0);
      if (ids.length) await M().runSql(`DELETE FROM \`${config.db.prefix}member\` WHERE id IN (${ids.join(',')})`);
    } else if (id) {
      await M('member').delete({ id });
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('删除成功！') });
  }

  if (act === 'change_status') {
    const id = ctrl.frparam('id', 6, 0);
    const member = await M('member').find({ id });
    if (member) {
      const newStatus = Number(member.isshow) === 1 ? 0 : 1;
      await M('member').update({ id }, { isshow: newStatus });
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('状态更新成功！') });
  }

  if (act === 'membergroup') {
    const lists = await M('member_group').findAll(null, 'id asc');
    ctrl.assign('lists', lists);
    return ctrl.display('membergroup-list');
  }

  return ctrl.display('member-list');
}

module.exports = {
  handle
};
