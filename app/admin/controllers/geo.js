/**
 * GeoController 生成式引擎优化控制台
 */
const fs = require('fs');
const path = require('path');
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const funcs = require('../../../conf/functions');
const LlmsTxt = require('../../../extend/LlmsTxt');

async function handle(req, res, { ctrl, action }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();
  const webconf = funcs.webConfSync();

  const probeLlmsFiles = () => {
    const www = webconf.domain ? String(webconf.domain).replace(/\/+$/, '') : funcs.get_domain();
    const fileMap = {
      'llms.txt': `${www}/llms.txt`,
      'llms-full.txt': `${www}/llms-full.txt`,
      'llms-faq.txt': `${www}/llms-faq.txt`,
      '.well-known/llms.txt': `${www}/.well-known/llms.txt`
    };
    const out = [];
    for (const [name, url] of Object.entries(fileMap)) {
      const fp = path.join(config.paths.root, name);
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        const st = fs.statSync(fp);
        out.push({
          code: 0,
          file: name,
          url,
          msg: `${name}（${st.size} 字节，${funcs.date('Y-m-d H:i', Math.floor(st.mtimeMs / 1000))}）`
        });
      } else {
        out.push({ code: 1, file: name, url, msg: `${name} 尚未生成` });
      }
    }
    return out;
  };

  const buildReport = async () => {
    const items = [];
    items.push({
      group: '基础开关',
      name: 'GEO 优化总开关',
      ok: Boolean(webconf.geo_open && webconf.geo_open !== '0'),
      level: 'high',
      fix: '在「系统设置 → GEO优化配置」中开启',
      detail: webconf.geo_open && webconf.geo_open !== '0' ? '已开启' : '未开启：前台不会输出任何 GEO 标记'
    });

    const entityChecks = [
      ['geo_org_name', '机构/品牌名称', 'AI 判定"该引用谁"的核心实体，不能为空'],
      ['geo_org_desc', '机构简介', '进入 Organization schema 与 llms.txt，是 AI 建立实体认知的第一入口'],
      ['geo_org_logo', '机构 Logo', 'Organization.logo 结构化数据必需项'],
      ['geo_org_sameas', '实体同构链接', '与其他权威平台的资料页关联，显著提升引用可信度'],
      ['geo_author_name', '默认作者', '具名作者是 E-E-A-T 信号，泛称无引用价值']
    ];
    for (const [k, label, desc] of entityChecks) {
      const has = Boolean(webconf[k] && String(webconf[k]).trim() !== '');
      items.push({
        group: '实体信息（E-E-A-T）',
        name: label,
        ok: has,
        level: 'high',
        fix: `在「系统设置 → GEO优化配置」中填写：${label}`,
        detail: has ? '已填写' : `缺失：${desc}`
      });
    }

    const llmsPath = path.join(config.paths.root, 'llms.txt');
    const llmsExists = fs.existsSync(llmsPath);
    items.push({
      group: '机器可读入口',
      name: 'llms.txt 文件',
      ok: llmsExists,
      level: 'mid',
      fix: '点击下方「生成 llms.txt」按钮',
      detail: llmsExists ? `已生成（${fs.statSync(llmsPath).size} 字节）` : '未生成：AI Agent 无法快速了解站点全貌'
    });

    const fullPath = path.join(config.paths.root, 'llms-full.txt');
    const fullExists = fs.existsSync(fullPath);
    items.push({
      group: '机器可读入口',
      name: 'llms-full.txt 全量文本',
      ok: fullExists,
      level: 'low',
      fix: '点击下方「生成 llms.txt」按钮',
      detail: fullExists ? `已生成（${fs.statSync(fullPath).size} 字节）` : '未生成：AI 需逐页抓取，效率低'
    });

    const robotsPath = path.join(config.paths.root, 'robots.txt');
    let robotsOk = false;
    let robotsDetail = '未找到 robots.txt';
    if (fs.existsSync(robotsPath)) {
      const rb = fs.readFileSync(robotsPath, 'utf8');
      const hasAi = /GPTBot/i.test(rb) && /ClaudeBot/i.test(rb);
      const hasSitemap = /Sitemap:/i.test(rb);
      robotsOk = hasAi && hasSitemap;
      robotsDetail = hasAi
        ? hasSitemap
          ? '已放行 AI 爬虫且已声明 Sitemap'
          : '已放行 AI 爬虫，但缺少 Sitemap 声明'
        : '未显式放行 AI 爬虫';
    }
    items.push({
      group: '抓取放行',
      name: 'robots.txt 放行 AI 爬虫',
      ok: robotsOk,
      level: 'high',
      fix: '点击「重新生成 robots.txt」',
      detail: robotsDetail
    });

    const allArticles = await M('article').findAll({ isshow: 1 }, 'id desc', 'id,description,keywords');
    const totalArt = allArticles.length;
    const withDesc = allArticles.filter((a) => a.description && String(a.description).trim()).length;
    const withKeywords = allArticles.filter((a) => a.keywords && String(a.keywords).trim()).length;
    const stat = { total: totalArt, withDesc, withKeywords };

    items.push({
      group: '内容覆盖',
      name: '已发布内容数量',
      ok: totalArt > 0,
      level: 'high',
      fix: '发布更多原创内容',
      detail: `当前已发布内容 ${totalArt} 篇，其中 ${withDesc} 篇填了 description（${totalArt > 0 ? Math.round((withDesc * 100) / totalArt) : 0}%）`
    });
    items.push({
      group: '内容覆盖',
      name: 'description 填写率',
      ok: totalArt > 0 && withDesc >= totalArt * 0.8,
      level: 'mid',
      fix: '为内容补充 description',
      detail: `已填 ${withDesc} / ${totalArt}`
    });
    items.push({
      group: '技术基础',
      name: 'APP_DEBUG 关闭',
      ok: !config.debug,
      level: 'mid',
      fix: '生产环境保持 debug: false',
      detail: '已关闭，模板缓存生效'
    });

    const total = items.length;
    const pass = items.filter((i) => i.ok).length;
    const highFail = items.filter((i) => !i.ok && i.level === 'high').length;
    const score = total > 0 ? Math.round((pass * 100) / total) : 0;

    return {
      score,
      total,
      pass,
      highFail,
      items,
      stat,
      generated: funcs.date('Y-m-d H:i:s')
    };
  };

  if (act === 'index') {
    return ctrl.display('geo/index');
  }

  if (act === 'llmstxt') {
    if (ctrl.frparam('probe')) {
      return ctrl.JsonReturn({ code: 0, msg: '', data: probeLlmsFiles() });
    }
    if (ctrl.isAjax) {
      await LlmsTxt.generateAll();
      return ctrl.JsonReturn({
        code: 0,
        msg: 'llms.txt 系列文件已全部生成！',
        data: probeLlmsFiles()
      });
    }
    return ctrl.display('geo/llmstxt');
  }

  if (act === 'check') {
    const report = await buildReport();
    if (ctrl.isAjax) {
      return ctrl.JsonReturn({ code: 0, msg: '', data: report });
    }
    ctrl.assign({
      report,
      rScore: report.score,
      rPass: report.pass,
      rTotal: report.total,
      rHighFail: report.highFail,
      report_json: JSON.stringify(report)
    });
    return ctrl.display('geo/check');
  }

  if (act === 'robots') {
    const content = LlmsTxt.defaultRobotsTxt(funcs.get_domain());
    fs.writeFileSync(path.join(config.paths.root, 'robots.txt'), content, 'utf8');
    return ctrl.JsonReturn({ code: 0, msg: funcs.JZLANG('robots.txt 已更新') });
  }
}

module.exports = {
  handle
};
