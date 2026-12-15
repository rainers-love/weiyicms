/**
 * LoginController 前台会员登录、注册、找回密码与登出
 */
const { M } = require('../../../core/db');
const BaseController = require('../../../core/controller');
const funcs = require('../../../conf/functions');
const PasswordPolicy = require('../../../extend/PasswordPolicy');
const LoginGuard = require('../../../extend/LoginGuard');
const { regenerateSession } = require('../../../core/session');

function registerRoutes(router) {
  router.all(['/login', '/login.html', '/login/index', '/login/index.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Login', action: 'index' });
      await ctrl.initCommonVars();
      const webconf = funcs.webConfSync();

      if (req.method === 'POST') {
        const username = ctrl.frparam('username', 1, '') || ctrl.frparam('tel', 1, '');
        const password = ctrl.frparam('password', 1, '');
        const vercode = ctrl.frparam('vercode', 1, '').toLowerCase();

        if (!username || !password) {
          return ctrl.Error(funcs.JZLANG('账户或密码不能为空！'));
        }

        const needLoginCode = Number(webconf.islogincode) === 1 || Number(webconf.closehomevercode) !== 1;
        if (needLoginCode) {
          const validCodes = [ctrl.session.frcode, ctrl.session.login_vercode].filter(Boolean);
          if (!vercode || !validCodes.includes(vercode)) {
            return ctrl.Error(funcs.JZLANG('验证码错误！'));
          }
        }

        const guard = await LoginGuard.check('member', username);
        if (guard.locked) {
          return ctrl.Error(guard.message);
        }

        const hashed = PasswordPolicy.hashPassword(password);
        const user = await M('member').find([
          '(username = ? OR tel = ? OR email = ?) AND pass = ?',
          [username, username, username, hashed]
        ]);

        if (!user) {
          const failRes = await LoginGuard.recordFailure('member', username);
          return ctrl.Error(failRes.message);
        }
        if (Number(user.isshow) !== 1) {
          return ctrl.Error(funcs.JZLANG('您的账号已被冻结！'));
        }

        await LoginGuard.clear('member', username);
        const now = Math.floor(Date.now() / 1000);
        await M('member').update({ id: user.id }, { logintime: now });

        const group = await M('member_group').find({ id: user.gid || 1 });
        const memberSession = {
          ...user,
          pass: undefined,
          gname: group?.name || '普通会员',
          isagree: group?.isagree ?? 1,
          uploadsize: group?.uploadsize || 2048
        };
        regenerateSession(req);
        req.session.member = memberSession;
        await funcs.refreshRuntimeStore(true);

        const returnUrl = ctrl.session.return_url || funcs.U('User/index');
        return ctrl.Success(funcs.JZLANG('登录成功！'), returnUrl);
      }

      if (ctrl.session.member && ctrl.session.member.id) {
        return ctrl.Redirect(funcs.U('User/index'));
      }
      return ctrl.display('user/login');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/login/register', '/login/register.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Login', action: 'register' });
      await ctrl.initCommonVars();
      const webconf = funcs.webConfSync();

      if (req.method === 'POST') {
        if (String(webconf.isregister) === '0') {
          return ctrl.Error(funcs.JZLANG('系统已关闭会员注册！'));
        }
        const username = ctrl.frparam('username', 1, '');
        const tel = ctrl.frparam('tel', 1, '');
        const email = ctrl.frparam('email', 1, '');
        const password = ctrl.frparam('password', 1, '');
        const repassword = ctrl.frparam('repassword', 1, '');
        const vercode = ctrl.frparam('vercode', 1, '').toLowerCase();

        const needRegCode = Number(webconf.isregistercode) === 1 || Number(webconf.closehomevercode) !== 1;
        if (needRegCode) {
          const validCodes = [ctrl.session.frcode, ctrl.session.reg_vercode].filter(Boolean);
          if (!vercode || !validCodes.includes(vercode)) {
            return ctrl.Error(funcs.JZLANG('验证码错误！'));
          }
        }
        if (!username && !tel) {
          return ctrl.Error(funcs.JZLANG('请输入用户名或手机号！'));
        }
        if (password !== repassword) {
          return ctrl.Error(funcs.JZLANG('两次密码输入不一致！'));
        }

        const policyCheck = await PasswordPolicy.validate(password, {
          username: username || tel,
          scene: 'member'
        });
        if (!policyCheck.valid) {
          return ctrl.Error(policyCheck.message);
        }

        if (username) {
          const existU = await M('member').find({ username });
          if (existU) return ctrl.Error(funcs.JZLANG('该用户名已被注册！'));
        }
        if (tel) {
          const existT = await M('member').find({ tel });
          if (existT) return ctrl.Error(funcs.JZLANG('该手机号已被注册！'));
        }

        const now = Math.floor(Date.now() / 1000);
        const newId = await M('member').add({
          username: username || tel,
          tel,
          email,
          pass: PasswordPolicy.hashPassword(password),
          gid: 1,
          isshow: 1,
          regtime: now,
          logintime: now,
          jifen: 0,
          money: 0
        });

        const user = await M('member').find({ id: newId });
        req.session.member = { ...user, pass: undefined, gname: '普通会员' };
        await funcs.refreshRuntimeStore(true);
        return ctrl.Success(funcs.JZLANG('注册成功！'), funcs.U('User/index'));
      }

      return ctrl.display('user/register');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/login/forget', '/login/forget.html', '/login/mforget', '/login/mforget.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Login', action: 'forget' });
      await ctrl.initCommonVars();
      if (req.method === 'POST') {
        return ctrl.Success(funcs.JZLANG('找回密码申请已受理，请查收邮件或联系管理员！'), funcs.U('Login/index'));
      }
      return ctrl.display('user/forget');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/login/loginout', '/login/loginout.html', '/user/loginout'], (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'Login', action: 'loginout' });
    if (req.session) {
      delete req.session.member;
    }
    return ctrl.Redirect(funcs.U('Login/index'));
  });
}

module.exports = {
  registerRoutes
};
