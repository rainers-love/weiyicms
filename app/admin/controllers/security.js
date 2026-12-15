/**
 * SecurityController 密码复杂度策略与审计日志中心
 */
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const { setCache } = require('../../../core/cache');
const Page = require('../../../core/page');
const funcs = require('../../../conf/functions');
const PasswordPolicy = require('../../../extend/PasswordPolicy');

async function strength(req, res, { ctrl }) {
  const password = ctrl.frparam('password', 1, '');
  const context = {
    username: ctrl.frparam('username', 1, ''),
    email: ctrl.frparam('email', 1, ''),
    tel: ctrl.frparam('tel', 1, '')
  };
  const resStrength = await PasswordPolicy.strength(password, context);
  resStrength.rejectMsg = resStrength.msg;
  return ctrl.JsonReturn({ code: 0, msg: 'success', data: resStrength });
}

async function handle(req, res, { ctrl, controller, action, currentAdmin, isSuperAdmin }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();

  // 1. 密码策略管理
  if (controller === 'Passpolicy') {
    if (act === 'strength') {
      return strength(req, res, { ctrl });
    }

    if (!isSuperAdmin) {
      return ctrl.Error(funcs.JZLANG('仅超级管理员可配置密码复杂度策略！'), funcs.U('Index/welcome'));
    }

    if (act === 'index') {
      const policy = await PasswordPolicy.getPolicy();
      const token = funcs.getRandChar(10);
      req.session.token = token;
      setCache(`admin_${currentAdmin.id}_token`, token);
      ctrl.assign({ policy, token });
      return ctrl.display('passpolicy');
    }

    if (act === 'save') {
      const arr = {
        enabled: ctrl.frparam('enabled') ? 1 : 0,
        min_length: ctrl.frparam('min_length', 6, 8),
        max_length: ctrl.frparam('max_length', 6, 64),
        need_digit: ctrl.frparam('need_digit') ? 1 : 0,
        need_lower: ctrl.frparam('need_lower') ? 1 : 0,
        need_upper: ctrl.frparam('need_upper') ? 1 : 0,
        need_symbol: ctrl.frparam('need_symbol') ? 1 : 0,
        forbid_common: ctrl.frparam('forbid_common') ? 1 : 0,
        forbid_similar: ctrl.frparam('forbid_similar') ? 1 : 0,
        forbid_repeat: ctrl.frparam('forbid_repeat') ? 1 : 0
      };
      const saved = await PasswordPolicy.savePolicy(arr);
      return ctrl.JsonReturn({ code: 0, msg: funcs.JZLANG('保存成功！'), data: saved });
    }

    if (act === 'selftest') {
      const samples = [
        '123456', 'admin', 'admin123', 'password', 'qwerty', 'abc123',
        'Admin@123', 'Abc12345', 'Weiyi@2026', 'a123456789', 'test', 'woaini'
      ];
      const rows = [];
      for (const s of samples) {
        const r = await PasswordPolicy.validate(s, {});
        rows.push({
          password: s,
          pass: r.pass ? 1 : 0,
          score: r.score,
          level: r.level,
          msg: r.msg
        });
      }
      ctrl.assign('rows', rows);
      return ctrl.display('passpolicy-selftest');
    }
  }

  // 2. 操作日志中心
  if (controller === 'Adminlog') {
    const typeTextMap = {
      login: '登录',
      logout: '登出',
      create: '新增',
      update: '修改',
      delete: '删除',
      other: '其它'
    };
    const typeColorMap = {
      login: 'layui-btn-green',
      logout: 'layui-btn-gray',
      create: 'layui-btn-blue',
      update: 'layui-btn-orange',
      delete: 'layui-btn-red',
      other: 'layui-btn-primary'
    };
    const moduleTextMap = {
      Login: '登录认证',
      Level: '管理员',
      Level_group: '权限组',
      Ruler: '菜单权限',
      Layout: '站点布局',
      Article: '内容',
      Category: '栏目',
      Config: '站点配置',
      Picture: '图片',
      Uploads: '上传管理',
      Sys: '系统功能'
    };

    if (act === 'index') {
      if (ctrl.frparam('ajax')) {
        const pageNo = Math.max(1, ctrl.frparam('page', 6, 1));
        const limit = Math.min(200, Math.max(1, ctrl.frparam('limit', 6, 20)));
        const whereParts = ['1=1'];

        const logtype = ctrl.frparam('logtype', 1, '');
        if (logtype) whereParts.push(`logtype = '${logtype.replace(/'/g, '')}'`);
        const mod = ctrl.frparam('module', 1, '');
        if (mod) whereParts.push(`module = '${mod.replace(/'/g, '')}'`);
        const adminname = ctrl.frparam('adminname', 1, '');
        if (adminname) whereParts.push(`adminname LIKE '%${adminname.replace(/'/g, '')}%'`);
        const ip = ctrl.frparam('ip', 1, '');
        if (ip) whereParts.push(`ip LIKE '%${ip.replace(/'/g, '')}%'`);
        const keyword = ctrl.frparam('keyword', 1, '');
        if (keyword) {
          const sk = keyword.replace(/'/g, '');
          whereParts.push(`(title LIKE '%${sk}%' OR summary LIKE '%${sk}%')`);
        }
        if (!isSuperAdmin) {
          whereParts.push(`adminid = ${Number(currentAdmin.id)}`);
        }

        const whereSql = whereParts.join(' AND ');
        const pager = new Page('admin_log');
        const rows = await pager.where(whereSql).orderby('id desc').limit(limit).page(pageNo).go();
        for (const r of rows) {
          r.time = funcs.date('Y-m-d H:i:s', r.addtime);
          r.typeText = typeTextMap[r.logtype] || r.logtype;
          r.typeColor = typeColorMap[r.logtype] || 'layui-btn-primary';
          r.statusText = r.status ? '成功' : '失败';
          r.detail = '';
          r.moduleText = moduleTextMap[r.module] || r.module;
        }
        return ctrl.JsonReturn({ code: 0, msg: '', count: pager.sum, data: rows });
      }
      return ctrl.display('adminlog/index');
    }

    if (act === 'detail') {
      const id = ctrl.frparam('id', 6, 0);
      const log = await M('admin_log').find({ id });
      if (!log) return ctrl.JsonReturn({ code: 1, msg: '日志不存在' });
      if (!isSuperAdmin && Number(log.adminid) !== Number(currentAdmin.id)) {
        return ctrl.JsonReturn({ code: 1, msg: '无权查看该日志' });
      }
      log.time = funcs.date('Y-m-d H:i:s', log.addtime);
      log.typeText = typeTextMap[log.logtype] || log.logtype;
      log.diffs = await M('admin_log_diff').findAll({ logid: id }, 'id asc');
      return ctrl.JsonReturn({ code: 0, msg: '', data: log });
    }

    if (act === 'modules') {
      const rows = await M('admin_log').findAll(null, 'module asc', 'DISTINCT module', 200);
      const data = rows.map((r) => r.module).filter(Boolean);
      return ctrl.JsonReturn({ code: 0, msg: '', data });
    }

    if (act === 'del') {
      const id = ctrl.frparam('id', 6, 0);
      const all = ctrl.frparam('all', 6, 0);
      const days = ctrl.frparam('days', 6, 0);
      if (id > 0) {
        await M().runSql(`DELETE FROM \`${config.db.prefix}admin_log_diff\` WHERE logid = ?`, [id]);
        await M().runSql(`DELETE FROM \`${config.db.prefix}admin_log\` WHERE id = ?`, [id]);
        return ctrl.JsonReturn({ code: 0, msg: '删除成功' });
      }
      if (all === 1) {
        await M().runSql(`DELETE FROM \`${config.db.prefix}admin_log_diff\``);
        const r = await M().runSql(`DELETE FROM \`${config.db.prefix}admin_log\``);
        return ctrl.JsonReturn({ code: 0, msg: `已清空全部日志（${r.affectedRows} 条）` });
      }
      if (days > 0) {
        const before = Math.floor(Date.now() / 1000) - days * 86400;
        const r = await M().runSql(`DELETE FROM \`${config.db.prefix}admin_log\` WHERE addtime < ?`, [before]);
        return ctrl.JsonReturn({ code: 0, msg: `已清理 ${r.affectedRows} 条日志` });
      }
      return ctrl.JsonReturn({ code: 1, msg: '请指定要清理的天数' });
    }
  }
}

module.exports = {
  handle,
  strength
};
