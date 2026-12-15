/**
 * GeoController 前台标准文件输出 (llms.txt, robots.txt, sitemap.xml, RSS)
 */
const fs = require('fs');
const path = require('path');
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const funcs = require('../../../conf/functions');
const LlmsTxt = require('../../../extend/LlmsTxt');

function registerRoutes(router) {
  router.get(['/llms.txt', '/.well-known/llms.txt'], async (req, res, next) => {
    try {
      await funcs.refreshRuntimeStore();
      const txt = await LlmsTxt.buildLlmsTxt();
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.send(txt);
    } catch (e) {
      next(e);
    }
  });

  router.get('/llms-faq.txt', async (req, res, next) => {
    try {
      await funcs.refreshRuntimeStore();
      const txt = await LlmsTxt.buildLlmsFaqTxt();
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.send(txt);
    } catch (e) {
      next(e);
    }
  });

  router.get('/llms-full.txt', async (req, res, next) => {
    try {
      await funcs.refreshRuntimeStore();
      const txt = await LlmsTxt.buildLlmsFullTxt();
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.send(txt);
    } catch (e) {
      next(e);
    }
  });

  router.get('/robots.txt', async (req, res) => {
    const robotsPath = path.join(config.paths.root, 'robots.txt');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (fs.existsSync(robotsPath)) {
      return res.send(fs.readFileSync(robotsPath, 'utf8'));
    }
    return res.send(LlmsTxt.defaultRobotsTxt());
  });

  router.get('/sitemap.xml', async (req, res, next) => {
    try {
      await funcs.refreshRuntimeStore();
      const domain = funcs.get_domain();
      const classtypedata = funcs.classTypeDataSync();
      let urls = `  <url><loc>${domain}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>\n`;
      for (const c of Object.values(classtypedata)) {
        if (Number(c.isshow) === 1) {
          const loc = c.url.startsWith('http') ? c.url : `${domain}${c.url}`;
          urls += `  <url><loc>${loc}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>\n`;
        }
      }
      const articles = await M('article').findAll({ isshow: 1 }, 'id desc', 'id,tid,htmlurl,ownurl,addtime', 500);
      for (const a of articles) {
        const u = funcs.gourl(a, a.htmlurl);
        const loc = u.startsWith('http') ? u : `${domain}${u}`;
        urls += `  <url><loc>${loc}</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>\n`;
      }
      const products = await M('product').findAll({ isshow: 1 }, 'id desc', 'id,tid,htmlurl,ownurl,addtime', 500);
      for (const p of products) {
        const u = funcs.gourl(p, p.htmlurl);
        const loc = u.startsWith('http') ? u : `${domain}${u}`;
        urls += `  <url><loc>${loc}</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>\n`;
      }
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}</urlset>`;
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.send(xml);
    } catch (e) {
      next(e);
    }
  });

  router.get(['/rss', '/home/rss'], async (req, res, next) => {
    try {
      await funcs.refreshRuntimeStore();
      const webconf = funcs.webConfSync();
      const domain = funcs.get_domain();
      const articles = await M('article').findAll({ isshow: 1 }, 'id desc', null, 50);
      let items = '';
      for (const v of articles) {
        const link = `${domain}${funcs.gourl(v, v.htmlurl)}`;
        items += `<item><title><![CDATA[ ${v.title || ''} ]]></title><link>${link}</link><description><![CDATA[ ${v.description || ''} ]]></description></item>`;
      }
      const xml = `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>${webconf.web_name || '唯一CMS'}</title><link>${domain}</link><description>${webconf.web_desc || ''}</description>${items}</channel></rss>`;
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.send(xml);
    } catch (e) {
      next(e);
    }
  });
}

module.exports = {
  registerRoutes
};
