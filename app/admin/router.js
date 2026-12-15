/**
 * 唯一CMS (WeiyiCMS) 后台管理总路由与分发入口
 * 支持统一路由入口：
 *   - /manage
 *   - /manage/:controller/:action*
 *   - /admin.php, /admins 等兼容别名
 *
 * 控制器模块化拆分目录：
 *   - ./controllers/login.js       登录认证与会话管理
 *   - ./controllers/index.js       主页概览、缓存、备份、桌面与静态生成
 *   - ./controllers/content.js     文章、商品与扩展模型 CRUD
 *   - ./controllers/classtype.js   栏目与分类管理
 *   - ./controllers/fields.js      自定义字段与联动接口
 *   - ./controllers/molds.js       模型定义与管理
 *   - ./controllers/sys.js         系统配置与桌面组件
 *   - ./controllers/admin.js       管理员、角色组与权限节点
 *   - ./controllers/member.js      会员列表、会员权限与会员分组
 *   - ./controllers/order.js       订单管理与充值流水
 *   - ./controllers/links.js       友情链接与友链分类
 *   - ./controllers/recycle.js     回收站管理
 *   - ./controllers/interactive.js 互动模块（留言/评论/收藏/标签/属性/内链）
 *   - ./controllers/extension.js   扩展模块（插件/模板/微信公众号）
 *   - ./controllers/security.js    密码复杂度与审计日志
 *   - ./controllers/geo.js         生成式引擎优化与 llms.txt 控制台
 *   - ./controllers/uploads.js     文件上传与资源管理
 *   - ./controllers/visit.js       访问统计与大盘分析
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const config = require('../../conf/config');
const BaseController = require('../../core/controller');
const funcs = require('../../conf/functions');
const IpWhitelist = require('../../extend/IpWhitelist');

// 导入各业务域控制器
const loginCtrl = require('./controllers/login');
const indexCtrl = require('./controllers/index');
const contentCtrl = require('./controllers/content');
const classtypeCtrl = require('./controllers/classtype');
const fieldsCtrl = require('./controllers/fields');
const moldsCtrl = require('./controllers/molds');
const sysCtrl = require('./controllers/sys');
const adminCtrl = require('./controllers/admin');
const memberCtrl = require('./controllers/member');
const orderCtrl = require('./controllers/order');
const linksCtrl = require('./controllers/links');
const recycleCtrl = require('./controllers/recycle');
const interactiveCtrl = require('./controllers/interactive');
const extensionCtrl = require('./controllers/extension');
const securityCtrl = require('./controllers/security');
const geoCtrl = require('./controllers/geo');
const uploadsCtrl = require('./controllers/uploads');
const visitCtrl = require('./controllers/visit');

const router = express.Router();
const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }
});

// 控制器分发表
const controllerMap = {
  Login: loginCtrl.handle,
  Index: indexCtrl.handle,
  Article: contentCtrl.handle,
  Product: contentCtrl.handle,
  Extmolds: contentCtrl.handle,
  Classtype: classtypeCtrl.handle,
  Fields: fieldsCtrl.handle,
  Molds: moldsCtrl.handle,
  Sys: sysCtrl.handle,
  Desktop: sysCtrl.handle,
  Admin: adminCtrl.handle,
  Rulers: adminCtrl.handle,
  Member: memberCtrl.handle,
  Order: orderCtrl.handle,
  Links: linksCtrl.handle,
  Recycle: recycleCtrl.handle,
  Comment: interactiveCtrl.handle,
  Message: interactiveCtrl.handle,
  Collect: interactiveCtrl.handle,
  Tags: interactiveCtrl.handle,
  Jzattr: interactiveCtrl.handle,
  Jzchain: interactiveCtrl.handle,
  Template: extensionCtrl.handle,
  Wechat: extensionCtrl.handle,
  Passpolicy: securityCtrl.handle,
  Adminlog: securityCtrl.handle,
  Geo: geoCtrl.handle,
  Uploads: uploadsCtrl.handle,
  Common: uploadsCtrl.handle,
  Visit: visitCtrl.handle
};

/**
 * 解析 FrPHP 风格的附加路径参数，如 /molds/article/id/5.html -> req.query
 */
function parseExtraPathParams(extraPath, req) {
  if (!extraPath) return;
  const cleaned = String(extraPath).replace(/^\/+|\/+$/g, '').replace(/\.html$/i, '');
  if (!cleaned) return;
  const parts = cleaned.split('/').filter(Boolean);
  for (let i = 0; i < parts.length; i += 2) {
    const k = parts[i];
    const v = parts[i + 1];
    if (k && v !== undefined && req.query[k] === undefined) {
      try {
        req.query[k] = decodeURIComponent(v);
      } catch (e) {
        req.query[k] = v;
      }
    }
  }
}

/**
 * 统一后台总分发控制器
 */
async function dispatchAdmin(req, res, next) {
  try {
    const rawCtrl = req.params.controller || 'Index';
    const rawAct = req.params.action || 'index';
    parseExtraPathParams(req.params[0], req);

    const controller = rawCtrl.charAt(0).toUpperCase() + rawCtrl.slice(1).toLowerCase();
    const action = rawAct;

    // 标记后台路由
    req.isAdminRoute = true;
    req.controllerName = controller;
    const ctrl = new BaseController(req, res, {
      isAdmin: true,
      controller,
      action
    });

    await funcs.refreshRuntimeStore();

    // 0. 后台访问 IP 白名单拦截（支持环境变量 ADMIN_IP_WHITELIST 与系统配置 admin_ip_whitelist 合并生效）
    const webconf = funcs.webConfSync ? funcs.webConfSync() : {};
    const mergedWhitelist = [
      ...IpWhitelist.parseRules(config.admin_ip_whitelist),
      ...IpWhitelist.parseRules(webconf.admin_ip_whitelist)
    ];
    if (mergedWhitelist.length > 0) {
      const ipCheck = IpWhitelist.check(req, mergedWhitelist);
      if (!ipCheck.allowed) {
        const denyStatus = config.admin_ip_deny_status === 404 ? 404 : 403;
        console.warn(`[WeiyiCMS Security] 拦截非白名单 IP 访问后台: ${ipCheck.ip || 'unknown'} -> ${req.originalUrl}`);
        if (ctrl.isAjax) {
          return res.status(denyStatus).json({
            code: 1,
            status: 0,
            msg: denyStatus === 404 ? 'Not Found' : '当前 IP 未在后台允许白名单内，访问已被拒绝'
          });
        }
        if (denyStatus === 404) {
          return res.status(404).type('html').send('<!DOCTYPE html><html><head><meta charset="utf-8"><title>404 Not Found</title></head><body style="font-family:sans-serif;padding:48px;text-align:center;"><h2>404 Not Found</h2></body></html>');
        }
        return res.status(403).type('html').send(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>403 Forbidden - 访问受限</title></head>
<body style="font-family:sans-serif;padding:48px;text-align:center;color:#334155;">
  <h2>403 访问受限</h2>
  <p>当前客户端 IP（<code>${ipCheck.ip || 'unknown'}</code>）未在后台允许白名单内。</p>
  <p><a href="/" style="color:#4f46e5;">返回首页</a></p>
</body></html>`);
      }
    }

    // 1. 免登录公开接口：登录认证与密码强度检测
    if (controller === 'Login') {
      return await loginCtrl.handle(req, res, { ctrl, action });
    }

    if (controller === 'Passpolicy' && action.toLowerCase() === 'strength') {
      return await securityCtrl.strength(req, res, { ctrl });
    }

    // 2. AI 助手功能停用拦截
    if (controller === 'Ai') {
      await ctrl.initCommonVars();
      const msg = funcs.JZLANG('AI 相关功能已停用下线！');
      if (ctrl.isAjax) {
        return ctrl.JsonReturn({ code: 1, msg, url: funcs.U('Index/welcome') });
      }
      return ctrl.Error(msg, funcs.U('Index/welcome'));
    }

    // 3. 登录态全局拦截
    if (!req.session || !req.session.admin || !req.session.admin.id) {
      if (ctrl.isAjax) {
        return ctrl.JsonReturn({
          code: 1,
          status: 0,
          msg: funcs.JZLANG('登录已过期，请重新登录！'),
          url: funcs.U('Login/index')
        });
      }
      return ctrl.Redirect(funcs.U('Login/index'));
    }

    const currentAdmin = req.session.admin;
    const isSuperAdmin = Number(currentAdmin.isadmin) === 1 || Number(currentAdmin.gid) === 1;

    // 4. 分发到对应业务模块
    const handler = controllerMap[controller];
    if (typeof handler === 'function') {
      return await handler(req, res, {
        ctrl,
        controller,
        action,
        currentAdmin,
        isSuperAdmin
      });
    }

    // 5. 兜底：尝试直接按模板名称渲染
    await ctrl.initCommonVars();
    const candidate1 = `${controller.toLowerCase()}-${action.toLowerCase()}`;
    const candidate2 = `${controller.toLowerCase()}/${action.toLowerCase()}`;
    const candidate3 = action.toLowerCase();
    for (const c of [candidate1, candidate2, candidate3]) {
      const tplFile = path.join(config.paths.adminTpl, `${c}.html`);
      if (fs.existsSync(tplFile)) {
        return ctrl.display(c);
      }
    }

    return ctrl.JsonReturn({ code: 0, msg: `${controller}/${action} executed` });
  } catch (e) {
    next(e);
  }
}

// 路由挂载
const adminSlug = String(config.admin_path || 'manage').replace(/^\/+|\/+$/g, '');
const basePatterns = [`/${adminSlug}`, `/${adminSlug}/`];
if (config.allow_admin_alias !== false && adminSlug !== 'admin') {
  basePatterns.push('/admin', '/admin/', '/admin.php', '/admins', '/admins/');
}

router.all(basePatterns, (req, res, next) => {
  if (req.path === '/admin' && adminSlug !== 'admin' && !req.query.c) {
    return res.redirect(`/${adminSlug}/Index/index.html`);
  }
  req.params.controller = req.query.c || 'Index';
  req.params.action = req.query.a || 'index';
  return dispatchAdmin(req, res, next);
});

const actionPatterns = [`/${adminSlug}/:controller/:action*`];
if (config.allow_admin_alias !== false && adminSlug !== 'admin') {
  actionPatterns.push('/admin/:controller/:action*', '/admins/:controller/:action*', '/admin.php/:controller/:action*');
}

router.all(actionPatterns, uploadMiddleware.any(), (req, res, next) => {
  if (req.params.action) {
    req.params.action = req.params.action.replace(/\.html$/i, '');
  }
  return dispatchAdmin(req, res, next);
});

const ctrlPatterns = [`/${adminSlug}/:controller`];
if (config.allow_admin_alias !== false && adminSlug !== 'admin') {
  ctrlPatterns.push('/admin/:controller', '/admins/:controller', '/admin.php/:controller');
}

router.all(ctrlPatterns, uploadMiddleware.any(), (req, res, next) => {
  if (req.params.controller) {
    req.params.controller = req.params.controller.replace(/\.html$/i, '');
  }
  req.params.action = 'index';
  return dispatchAdmin(req, res, next);
});

module.exports = router;
