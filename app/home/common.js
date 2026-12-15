/**
 * 前台核心公用方法与页面渲染引擎 (Visit, GEO Schema, Breadcrumb, Details, List, 404)
 */
const multer = require('multer');
const config = require('../../conf/config');
const { M } = require('../../core/db');
const Page = require('../../core/page');
const funcs = require('../../conf/functions');
const Geo = require('../../extend/Geo');

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }
});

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

    const isSpider = /baiduspider|googlebot|bingbot|bytespider|sogouspider|sogou|yisouspider|360spider|yandex|duckduckbot|slurp|facebookexternalhit|twitterbot|ahrefs|semrush|dotbot/i.test(ua) ? 1 : 0;
    const isMobile = /mobile|android|iphone|ipad|ipod|micromessenger|windows phone/i.test(ua) ? 1 : 0;

    let os = 'Other';
    if (/windows nt 10/i.test(ua)) os = 'Windows 10/11';
    else if (/windows nt 6\.3/i.test(ua)) os = 'Windows 8.1';
    else if (/windows nt 6\.1/i.test(ua)) os = 'Windows 7';
    else if (/windows/i.test(ua)) os = 'Windows';
    else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
    else if (/android/i.test(ua)) os = 'Android';
    else if (/mac os x/i.test(ua)) os = 'macOS';
    else if (/linux/i.test(ua)) os = 'Linux';

    let browser = 'Other';
    if (/micromessenger/i.test(ua)) browser = 'WeChat';
    else if (/edg\//i.test(ua)) browser = 'Edge';
    else if (/chrome\//i.test(ua)) browser = 'Chrome';
    else if (/safari\//i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';
    else if (/firefox\//i.test(ua)) browser = 'Firefox';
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

    const existDay = await M('visit_day').find({ day: today, tid, molds });
    if (existDay && existDay.id) {
      if (isSpider) {
        await M().runSql(`UPDATE \`${config.db.prefix}visit_day\` SET spider = spider + 1 WHERE id = ?`, [existDay.id]);
      } else {
        await M().runSql(`UPDATE \`${config.db.prefix}visit_day\` SET pv = pv + 1 WHERE id = ?`, [existDay.id]);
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
  } catch (err) {}
}

/**
 * 初始化前台请求级 GEO 图谱并构建面包屑辅助方法
 */
function setupHomeGeo(ctrl) {
  const webconf = funcs.webConfSync();
  ctrl.assign('geoAnswer', '');
  ctrl.assign('geoFaq', []);

  if (!webconf.geo_open || webconf.geo_open === '0') {
    return false;
  }

  Geo.reset();
  const site = Geo.websiteSchema();
  Geo.organizationSchema();
  Geo.webPageSchema({
    url: Geo.siteUrl() + (ctrl.req.originalUrl || '/'),
    name: Geo.siteName(),
    description: webconf.web_desc || '',
    isPartOf: site['@id']
  });
  return true;
}

/**
 * 构建栏目面包屑数组与 HTML
 */
function buildBreadcrumb(typeObj, classtypedata, webconf) {
  const trail = [];
  let cur = typeObj;
  const visited = new Set();
  while (cur && cur.id && !visited.has(cur.id)) {
    visited.add(cur.id);
    trail.unshift(cur);
    cur = cur.pid ? classtypedata[cur.pid] : null;
  }
  const domain = funcs.get_domain();
  let positions = `<a href="${domain}">${funcs.JZLANG('首页')}</a>`;
  for (const item of trail) {
    positions += `  &gt;  <a href="${item.url}">${item.classname}</a>`;
  }
  return { positions_data: trail, positions };
}

/**
 * 正文内链替换 (jz_chain)
 */
async function applyInnerChains(bodyHtml) {
  if (!bodyHtml) return '';
  let con = String(bodyHtml);
  const chains = await M('chain').findAll({ isshow: 1 });
  if (!chains || !chains.length) return con;

  for (const v of chains) {
    const name = v.title;
    if (!name) continue;
    const newname = v.newtitle ? v.newtitle : name;
    const url = v.url;
    const num = parseInt(v.num, 10) || -1;
    const astr = url
      ? `<a href='${url}' target='_blank' title='${newname}'><strong>${newname}</strong></a>`
      : newname;
    con = funcs.str_replace_limit(name, astr, con, num);
  }
  return con;
}

/**
 * 渲染内容详情页
 */
async function renderDetailsPage(ctrl, typeObj, id) {
  await ctrl.initCommonVars();
  const geoEnabled = setupHomeGeo(ctrl);
  const classtypedata = funcs.classTypeDataSync();
  const webconf = funcs.webConfSync();

  const molds = typeObj.molds || 'article';
  const isAdminPreview = Boolean(ctrl.session.admin && ctrl.session.admin.id);
  const where = isAdminPreview
    ? { id: Number(id), tid: Number(typeObj.id) }
    : { id: Number(id), isshow: 1, tid: Number(typeObj.id) };

  const details = await M(molds).find(where);
  if (!details) {
    return render404(ctrl);
  }

  if (!details.url) {
    details.url = funcs.gourl(details, details.htmlurl);
  }
  if (details.body !== undefined) {
    details.body = await applyInnerChains(details.body);
  }

  details.class_name = typeObj.classname;
  details.class_url = typeObj.url;
  details.class_litpic = typeObj.litpic;
  details.format_addtime = details.addtime ? funcs.date('Y-m-d H:i:s', details.addtime) : '';

  const childIds = classtypedata[typeObj.id]?.children?.ids || [typeObj.id];
  const prevSql = `id < ${Number(id)} AND isshow = 1 AND tid IN (${childIds.join(',')})`;
  const nextSql = `id > ${Number(id)} AND isshow = 1 AND tid IN (${childIds.join(',')})`;
  const aprev = await M(molds).find(prevSql, 'id desc');
  const anext = await M(molds).find(nextSql, 'id asc');
  if (aprev) aprev.url = funcs.gourl(aprev, aprev.htmlurl);
  if (anext) anext.url = funcs.gourl(anext, anext.htmlurl);

  const { positions_data, positions } = buildBreadcrumb(typeObj, classtypedata, webconf);

  ctrl.assign({
    type: typeObj,
    id: Number(id),
    zfc: details,
    jz: details,
    aprev: aprev || null,
    anext: anext || null,
    positions_data,
    positions
  });

  if (geoEnabled) {
    if (molds === 'product' || molds === 'shop') {
      Geo.productSchema(details, typeObj);
    } else {
      Geo.articleSchema(details, typeObj);
    }
    if (positions_data.length) {
      Geo.breadcrumbSchema(positions_data);
    }
    if (webconf.geo_faq_from_body && details.body) {
      const qa = Geo.extractQA(details.body, 5);
      if (qa && qa.length) {
        ctrl.assign('geoFaq', qa);
        Geo.faqSchema(qa);
      }
    }
    if (webconf.geo_answer_block) {
      let answer = details.description || '';
      if (!answer && details.body) {
        answer = Geo.plainText(details.body, 300);
      }
      if (answer) {
        const question = details.seo_title || details.title || '';
        ctrl.assign('geoAnswer', Geo.answerBlock(question, answer, 320));
        Geo.speakableSchema([answer]);
      }
    }
  }

  recordVisit(ctrl.req, {
    tid: typeObj.id,
    classname: typeObj.classname,
    molds,
    aid: details.id,
    title: details.title,
    url: details.url || ctrl.req.originalUrl
  });

  if (ctrl.frparam('ajax') && webconf.isajax) {
    return ctrl.JsonReturn({ code: 0, jz: details, prev: aprev, next: anext });
  }

  let detailsHtml = typeObj.details_html;
  if (!detailsHtml) {
    detailsHtml = await M('molds').getField({ biaoshi: molds }, 'details_html');
  }
  detailsHtml = String(detailsHtml || 'details').replace(/\.html$/i, '');
  return ctrl.display(`${molds}/${detailsHtml}`);
}

/**
 * 渲染栏目列表页
 */
async function renderColumnListPage(ctrl, typeObj, pageNum = 1) {
  await ctrl.initCommonVars();
  const geoEnabled = setupHomeGeo(ctrl);
  const classtypedata = funcs.classTypeDataSync();
  const webconf = funcs.webConfSync();

  const fullType = { ...typeObj, url: classtypedata[typeObj.id]?.url || `/${typeObj.htmlurl}.html` };
  ctrl.assign('type', fullType);

  if (fullType.gids) {
    const gids = String(fullType.gids).split(',').map((s) => s.trim()).filter(Boolean);
    if (gids.length > 0) {
      if (!ctrl.session.member || !ctrl.session.member.id) {
        return ctrl.Redirect(funcs.U('Login/index'));
      }
      if (!gids.includes(String(ctrl.session.member.gid))) {
        return ctrl.Error(funcs.JZLANG('对不起，您没有访问权限！'));
      }
    }
  }

  const molds = fullType.molds || 'article';
  const childIds = classtypedata[fullType.id]?.children?.ids || [fullType.id];
  let sql = `isshow = 1 AND (tid IN (${childIds.join(',')}) OR tids LIKE '%,${fullType.id},%')`;

  const jzattr = ctrl.frparam('attr', 1, '');
  if (jzattr) {
    for (const s of jzattr.split('-').filter(Boolean)) {
      sql += ` AND jzattr LIKE '%,${s.replace(/'/g, '')},%'`;
    }
  }

  let limit = parseInt(ctrl.frparam('limit', 0, fullType.lists_num || 15), 10);
  if (!limit || limit <= 0) limit = 15;

  const orderMap = {
    1: 'istop desc,orders desc,addtime desc,id desc',
    2: 'istop desc,orders desc,id asc',
    3: 'istop desc,orders asc',
    4: 'istop desc,addtime desc',
    5: 'istop desc,id asc',
    6: 'istop desc,hits desc',
    7: 'istop desc,addtime asc'
  };
  const ot = ctrl.frparam('orders') || fullType.orderstype || 1;
  const orders = orderMap[ot] || orderMap[1];

  const pager = new Page(molds);
  pager.baseUrl = `/${fullType.htmlurl}`;
  const data = await pager.where(sql).orderby(orders).limit(limit).page(pageNum).go();
  const pages = pager.pageList(5, '-');

  for (const row of data) {
    if (!row.url) row.url = funcs.gourl(row, row.htmlurl);
    row.class_name = fullType.classname;
    row.class_url = fullType.url;
    row.class_litpic = fullType.litpic;
    row.format_addtime = row.addtime ? funcs.date('Y-m-d H:i:s', row.addtime) : '';
  }

  const { positions_data, positions } = buildBreadcrumb(fullType, classtypedata, webconf);

  ctrl.assign({
    frpage: pageNum,
    currentpage: pageNum,
    lists: data,
    sum: pager.sum,
    listpage: pager.listpage,
    prevpage: pager.prevpage,
    nextpage: pager.nextpage,
    allpage: pager.allpage,
    pages,
    filters: {},
    positions_data,
    positions
  });

  if (geoEnabled) {
    if (positions_data.length) Geo.breadcrumbSchema(positions_data);
    if (data.length) Geo.itemListSchema(data, fullType.classname || fullType.seo_classname || '');
  }

  recordVisit(ctrl.req, {
    tid: typeObj.id,
    classname: typeObj.classname,
    molds,
    aid: 0,
    title: fullType.classname,
    url: fullType.url || ctrl.req.originalUrl
  });

  if (ctrl.frparam('ajax') && webconf.isajax) {
    return ctrl.JsonReturn({
      code: 0,
      data,
      type: fullType,
      sum: pager.sum,
      allpage: pager.allpage
    });
  }

  let listsHtml = fullType.lists_html;
  if (!listsHtml) {
    listsHtml = await M('molds').getField({ biaoshi: molds }, 'list_html');
  }
  listsHtml = String(listsHtml || 'list').replace(/\.html$/i, '');
  return ctrl.display(`${molds}/${listsHtml}`);
}

/**
 * 404 与自定义 URL 处理
 */
async function render404(ctrl) {
  await ctrl.initCommonVars();
  const rawPath = (ctrl.req.path || '/').replace(/^\//, '');
  if (rawPath) {
    const custom = await M('customurl').find({ url: rawPath });
    if (custom) {
      const classtypedata = funcs.classTypeDataSync();
      if (custom.tid && classtypedata[custom.tid]) {
        return renderDetailsPage(ctrl, classtypedata[custom.tid], custom.aid);
      }
    }
  }
  ctrl.res.status(404);
  return ctrl.display('404');
}

/**
 * 会员登录状态守卫
 */
function requireMemberLogin(ctrl) {
  if (!ctrl.session.member || !ctrl.session.member.id) {
    if (ctrl.isAjax) {
      ctrl.Error(funcs.JZLANG('您还未登录，请重新登录！'), funcs.U('Login/index'));
    } else {
      ctrl.Redirect(funcs.U('Login/index'));
    }
    return false;
  }
  return true;
}

module.exports = {
  uploadMiddleware,
  recordVisit,
  setupHomeGeo,
  buildBreadcrumb,
  applyInnerChains,
  renderDetailsPage,
  renderColumnListPage,
  render404,
  requireMemberLogin
};
