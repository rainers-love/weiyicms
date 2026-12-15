const fs = require('fs');
const file = 'h:/pro/jizhi/jizhicms/weiyicms/app/home/router.js';
let content = fs.readFileSync(file, 'utf8');

const recordVisitFunc = `
/**
 * 访客统计记录 (异步写入 jz_visit_log 与聚合 jz_visit_day)
 */
async function recordVisit(req, meta = {}) {
  try {
    const rawPath = req.path || '/';
    if (
      rawPath.startsWith('/static') ||
      rawPath.startsWith('/common/vercode') ||
      rawPath.startsWith('/common/gohits') ||
      rawPath.endsWith('.js') ||
      rawPath.endsWith('.css') ||
      rawPath.endsWith('.png') ||
      rawPath.endsWith('.jpg') ||
      rawPath.endsWith('.jpeg') ||
      rawPath.endsWith('.gif') ||
      rawPath.endsWith('.ico') ||
      rawPath.endsWith('.txt') ||
      rawPath.endsWith('.xml')
    ) {
      return;
    }

    const ua = req.headers['user-agent'] || '';
    const referer = req.headers['referer'] || '';
    const ip = funcs.get_client_ip ? funcs.get_client_ip(req) : (req.headers['x-forwarded-for']?.split(',')[0].trim() || req.ip || '127.0.0.1');

    // 爬虫 / 蜘蛛检测
    const isSpider = /baiduspider|googlebot|bingbot|bytespider|sogouspider|sogou|yisouspider|360spider|yandex|duckduckbot|slurp|facebookexternalhit|twitterbot|ahrefs|semrush|dotbot/i.test(ua) ? 1 : 0;

    // 移动端检测
    const isMobile = /mobile|android|iphone|ipad|ipod|micromessenger|windows phone/i.test(ua) ? 1 : 0;

    // 操作系统检测
    let os = 'Other';
    if (/windows nt 10/i.test(ua)) os = 'Windows 10/11';
    else if (/windows nt 6\\.3/i.test(ua)) os = 'Windows 8.1';
    else if (/windows nt 6\\.1/i.test(ua)) os = 'Windows 7';
    else if (/windows/i.test(ua)) os = 'Windows';
    else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
    else if (/android/i.test(ua)) os = 'Android';
    else if (/mac os x/i.test(ua)) os = 'macOS';
    else if (/linux/i.test(ua)) os = 'Linux';

    // 浏览器检测
    let browser = 'Other';
    if (/micromessenger/i.test(ua)) browser = 'WeChat';
    else if (/edg\\//i.test(ua)) browser = 'Edge';
    else if (/chrome\\//i.test(ua)) browser = 'Chrome';
    else if (/safari\\//i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';
    else if (/firefox\\//i.test(ua)) browser = 'Firefox';
    else if (/msie|trident/i.test(ua)) browser = 'IE';
    else if (isSpider) browser = 'Spider';

    const now = Math.floor(Date.now() / 1000);
    const nowDate = new Date();
    const today = Math.floor(new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime() / 1000);

    const tid = Number(meta.tid || 0);
    const molds = String(meta.molds || '');
    const aid = Number(meta.aid || 0);
    const classname = String(meta.classname || '其他');
    const title = String(meta.title || meta.url || req.originalUrl || '/');
    const url = String(meta.url || req.originalUrl || '/');
    const memberId = Number(req.session?.member?.id || 0);

    // 1. 写入明细表
    await M('visit_log').add({
      aid,
      molds,
      tid,
      classname,
      title: title.slice(0, 255),
      url: url.slice(0, 255),
      referer: referer.slice(0, 255),
      ip,
      os,
      browser,
      user_agent: ua.slice(0, 255),
      ismobile: isMobile,
      is_spider: isSpider,
      member_id: memberId,
      day: today,
      addtime: now
    });

    // 2. 更新或新建每日聚合表
    const existDay = await M('visit_day').find({ day: today, tid, molds });
    if (existDay && existDay.id) {
      if (isSpider) {
        await M().runSql(\`UPDATE \\\`\${config.db.prefix}visit_day\\\` SET spider = spider + 1 WHERE id = ?\`, [existDay.id]);
      } else {
        await M().runSql(\`UPDATE \\\`\${config.db.prefix}visit_day\\\` SET pv = pv + 1 WHERE id = ?\`, [existDay.id]);
      }
    } else {
      await M('visit_day').add({
        day: today,
        tid,
        molds,
        pv: isSpider ? 0 : 1,
        spider: isSpider ? 1 : 0
      });
    }
  } catch (err) {
    // 异步统计吞掉异常，绝不影响前台展现
  }
}
`;

if (!content.includes('async function recordVisit')) {
  content = content.replace('const router = express.Router();', 'const router = express.Router();\n' + recordVisitFunc);
}

// 首页记录访客
if (!content.includes("recordVisit(req, { tid: 0, classname: '首页'")) {
  content = content.replace(
    "ctrl.assign('ishome', true);",
    "ctrl.assign('ishome', true);\n    const webconf = funcs.webConfSync();\n    recordVisit(req, { tid: 0, classname: '首页', molds: '', aid: 0, title: webconf.web_name || '首页', url: '/' });"
  );
}

// 详情页记录访客
if (!content.includes('aid: details.id,')) {
  content = content.replace(
    "if (ctrl.frparam('ajax') && webconf.isajax) {\n    return ctrl.JsonReturn({ code: 0, jz: details, prev: aprev, next: anext });\n  }",
    "recordVisit(ctrl.req, {\n    tid: typeObj.id,\n    classname: typeObj.classname,\n    molds,\n    aid: details.id,\n    title: details.title,\n    url: details.url || ctrl.req.originalUrl\n  });\n\n  if (ctrl.frparam('ajax') && webconf.isajax) {\n    return ctrl.JsonReturn({ code: 0, jz: details, prev: aprev, next: anext });\n  }"
  );
}

// 栏目列表页记录访客
if (!content.includes('tid: typeObj.id,\n    classname: typeObj.classname,\n    molds,\n    aid: 0,')) {
  content = content.replace(
    "if (ctrl.frparam('ajax') && webconf.isajax) {\n    return ctrl.JsonReturn({\n      code: 0,\n      data,\n      type: fullType,",
    "recordVisit(ctrl.req, {\n    tid: typeObj.id,\n    classname: typeObj.classname,\n    molds,\n    aid: 0,\n    title: fullType.classname,\n    url: fullType.url || ctrl.req.originalUrl\n  });\n\n  if (ctrl.frparam('ajax') && webconf.isajax) {\n    return ctrl.JsonReturn({\n      code: 0,\n      data,\n      type: fullType,"
  );
}

// 排除后台路径与动态后台路径
content = content.replace(
  "    // 排除后台与静态资源路径\n    const rawPath = req.path || '/';\n    if (\n      rawPath.startsWith('/admins') ||\n      rawPath.startsWith('/admin.php') ||\n      rawPath.startsWith('/index.php/admins') ||\n      rawPath.startsWith('/static/') ||\n      rawPath.startsWith('/app/admin/')\n    ) {",
  "    // 排除后台与静态资源路径\n    const rawPath = req.path || '/';\n    const adminPathPrefix = '/' + (config.admin_path || 'manage');\n    if (\n      rawPath.startsWith('/admin') ||\n      rawPath.startsWith(adminPathPrefix) ||\n      rawPath.startsWith('/admins') ||\n      rawPath.startsWith('/admin.php') ||\n      rawPath.startsWith('/index.php/admins') ||\n      rawPath.startsWith('/static/') ||\n      rawPath.startsWith('/app/admin/')\n    ) {"
);

fs.writeFileSync(file, content, 'utf8');
console.log('Successfully patched app/home/router.js');
