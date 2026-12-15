/**
 * 唯一CMS (WeiyiCMS) Node.js 建站系统主服务入口
 * 默认监听端口：3000 (可通过环境变量 PORT 覆盖)
 * 数据库：MySQL `weiyicms` (41 张表，与原站点结构 100% 保持一致)
 */
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const fs = require('fs');
const config = require('./conf/config');
const { pool } = require('./core/db');
const { sessionMiddleware } = require('./core/session');
const { refreshRuntimeStore } = require('./conf/functions');
const adminRouter = require('./app/admin/router');
const homeRouter = require('./app/home/router');

const app = express();

// 1. 基础中间件与安全头
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});
app.use(cookieParser());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// 健康检查接口（供 Docker / Nginx / 监控探活，不触发会话中间件）
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.status(200).json({
      status: 'ok',
      version: config.version,
      uptime: Math.floor(process.uptime()),
      db: 'connected'
    });
  } catch (err) {
    return res.status(503).json({
      status: 'degraded',
      version: config.version,
      uptime: Math.floor(process.uptime()),
      db: 'disconnected'
    });
  }
});

// 2. 会话与请求上下文中间件 (AsyncLocalStorage)
app.use(sessionMiddleware);

// 3. 静态资源服务
app.use('/static', express.static(config.paths.static, { maxAge: '7d' }));
app.use('/app/admin/t/tpl/style', express.static(path.join(config.paths.adminTpl, 'style'), { maxAge: '7d' }));
app.get('/favicon.ico', (req, res) => {
  const icoPath = path.join(config.paths.root, 'favicon.ico');
  if (fs.existsSync(icoPath)) {
    res.sendFile(icoPath);
  } else {
    res.status(204).end();
  }
});

// 4. 挂载后台管理路由与前台路由
app.use(adminRouter);
app.use(homeRouter);

// 5. 全局错误处理中间件
app.use((err, req, res, next) => {
  console.error('[WeiyiCMS Error]', req.method, req.originalUrl, err);
  if (res.headersSent) return next(err);
  const isDebug = Boolean(config.APP_DEBUG || config.debug);
  if (req.xhr || (req.headers['x-requested-with'] || '').toLowerCase() === 'xmlhttprequest' || req.query.ajax) {
    return res.status(500).json({
      code: 1,
      status: 0,
      msg: isDebug ? err.message : '服务器内部错误'
    });
  }
  res.status(500).type('html').send(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>系统提示 - 唯一CMS</title></head>
<body style="font-family:sans-serif;padding:40px;text-align:center;">
  <h2>系统运行提示</h2>
  <p style="color:#666;">${isDebug ? err.message : '页面加载出现异常，请稍后重试。'}</p>
  <p><a href="/" style="color:#1e9fff;">返回首页</a></p>
</body></html>`);
});

async function startServer(port = config.port) {
  await refreshRuntimeStore(true);
  return new Promise((resolve, reject) => {
    const server = app.listen(port, config.host, () => {
      console.log('============================================================');
      console.log(`  唯一CMS (WeiyiCMS) v${config.version} 已启动`);
      console.log(`  前台访问地址: http://127.0.0.1:${port}/`);
      console.log(`  后台安全入口: http://127.0.0.1:${port}/${config.admin_path || 'manage'}`);
      console.log(`  GEO 索引入口: http://127.0.0.1:${port}/llms.txt`);
      console.log(`  数据库名称  : ${config.db.database} (${config.db.host}:${config.db.port})`);
      console.log('============================================================');
      resolve(server);
    });
    server.on('error', reject);
  });
}

if (require.main === module) {
  // 兜底：记录未处理的异步异常，避免单个请求错误导致服务退出
  process.on('unhandledRejection', (reason) => {
    console.error('[WeiyiCMS UnhandledRejection]', reason);
  });

  let shuttingDown = false;
  const setupGracefulShutdown = (server) => {
    const shutdown = (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`[WeiyiCMS] 收到 ${signal} 信号，正在优雅停机...`);
      const forceTimer = setTimeout(() => {
        console.error('[WeiyiCMS] 优雅停机超时，强制退出');
        process.exit(1);
      }, 10000);
      if (typeof forceTimer.unref === 'function') forceTimer.unref();

      server.close(async () => {
        try {
          await pool.end();
        } catch (e) {}
        console.log('[WeiyiCMS] 服务与数据库连接池已安全关闭');
        process.exit(0);
      });
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  };

  startServer()
    .then(setupGracefulShutdown)
    .catch((err) => {
      console.error('Failed to start WeiyiCMS server:', err);
      process.exit(1);
    });
}

module.exports = { app, startServer };
