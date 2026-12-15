/**
 * WeiyiCMS - 前台首页与动态内容路由分发模块
 * 负责网站首页展示、栏目列表、内容详情页、单页及动态通配解析
 */

const path = require('path');
const fs = require('fs');
const config = require('../../../conf/config');
const funcs = require('../../../conf/functions');
const BaseController = require('../../../core/controller');
const { setupHomeGeo, renderColumnListPage, renderDetailsPage, render404 } = require('../common');

function registerRoutes(router) {
  // =========================================================================
  // 1. 网站首页
  // =========================================================================
  router.get(['/', '/index.html', '/index.php', '/home/index'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Home', action: 'index' });
      await ctrl.initCommonVars();
      setupHomeGeo(ctrl);
      ctrl.assign('ishome', true);
      return ctrl.display('index');
    } catch (e) {
      next(e);
    }
  });

  // =========================================================================
  // 2. 动态栏目列表 / 内容详情 / 自定义单页通配路由
  // =========================================================================
  router.get('*', async (req, res, next) => {
    try {
      // 排除后台与静态资源路径
      const rawPath = req.path || '/';
      const adminPathPrefix = '/' + (config.admin_path || 'manage');
      if (
        rawPath.startsWith('/admin') ||
        rawPath.startsWith(adminPathPrefix) ||
        rawPath.startsWith('/admins') ||
        rawPath.startsWith('/admin.php') ||
        rawPath.startsWith('/index.php/admins') ||
        rawPath.startsWith('/static/') ||
        rawPath.startsWith('/app/admin/')
      ) {
        return next();
      }

      const ctrl = new BaseController(req, res, { controller: 'Home', action: 'dispatch' });
      await funcs.refreshRuntimeStore();
      const classtypedata = funcs.classTypeDataSync();

      let cleanUrl = rawPath.replace(/^\/+|\/+$/g, '').replace(/\.html$/i, '');
      if (!cleanUrl || cleanUrl === 'index' || cleanUrl === 'index.php') {
        await ctrl.initCommonVars();
        setupHomeGeo(ctrl);
        ctrl.assign('ishome', true);
        return ctrl.display('index');
      }

      // 构建 htmlurl -> 栏目对象 映射
      const byHtmlurl = {};
      for (const c of Object.values(classtypedata)) {
        if (c.htmlurl && Number(c.isclose || 0) === 0) {
          byHtmlurl[String(c.htmlurl).toLowerCase()] = c;
        }
      }

      // 情况 A: 精确匹配栏目页 /{htmlurl}.html
      const exactCol = byHtmlurl[cleanUrl.toLowerCase()];
      if (exactCol) {
        const pageNum = ctrl.frparam('page', 6, 1);
        return renderColumnListPage(ctrl, exactCol, pageNum);
      }

      // 情况 B: 含斜杠 /{htmlurl}/{id}.html 或 /{htmlurl}/{htmlurl}-{page}.html
      if (cleanUrl.includes('/')) {
        const parts = cleanUrl.split('/');
        const lastSegment = parts.pop();
        const parentHtmlurl = parts.join('/').toLowerCase();
        const col = byHtmlurl[parentHtmlurl];

        if (col) {
          if (/^\d+$/.test(lastSegment)) {
            return renderDetailsPage(ctrl, col, parseInt(lastSegment, 10));
          }
          if (lastSegment.includes('-')) {
            const dashParts = lastSegment.split('-');
            const pNum = parseInt(dashParts.pop(), 10);
            if (pNum > 0) {
              return renderColumnListPage(ctrl, col, pNum);
            }
          }
        }
      }

      // 情况 C: 栏目分页 /{htmlurl}-{page}.html
      if (cleanUrl.includes('-')) {
        const dashParts = cleanUrl.split('-');
        const maybePage = parseInt(dashParts.pop(), 10);
        const baseHtmlurl = dashParts.join('-').toLowerCase();
        if (maybePage > 0 && byHtmlurl[baseHtmlurl]) {
          return renderColumnListPage(ctrl, byHtmlurl[baseHtmlurl], maybePage);
        }
      }

      // 情况 D: 自定义页面 static/cms/page/{cleanUrl}.html
      const customPageTpl = path.join(config.paths.homeTplBase, 'cms', 'page', `${cleanUrl}.html`);
      if (fs.existsSync(customPageTpl)) {
        await ctrl.initCommonVars();
        setupHomeGeo(ctrl);
        return ctrl.display(`page/${cleanUrl}`);
      }

      // 情况 E: 404
      return render404(ctrl);
    } catch (e) {
      next(e);
    }
  });
}

module.exports = {
  registerRoutes
};
