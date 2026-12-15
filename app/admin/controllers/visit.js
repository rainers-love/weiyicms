/**
 * VisitController 访问统计、流量大盘与内容排行
 */
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const funcs = require('../../../conf/functions');

async function handle(req, res, { ctrl, action, isSuperAdmin }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();

  // 1. 概览主页
  if (act === 'index') {
    return ctrl.display('visit-index');
  }

  // 2. 概览图表数据接口
  if (act === 'indexdata') {
    const days = Math.min(90, Math.max(1, ctrl.frparam('days', 6, 7)));
    const now = new Date();
    const todayStart = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000);
    const yestStart = todayStart - 86400;

    const todayPv = await M('visit_log').getCount({ day: todayStart, is_spider: 0 });
    const todayUvRows = await M().runSql(`SELECT COUNT(DISTINCT ip) AS uv FROM \`${config.db.prefix}visit_log\` WHERE day=? AND is_spider=0`, [todayStart]);
    const todayUv = todayUvRows[0]?.uv || 0;
    const todaySpider = await M('visit_log').getCount({ day: todayStart, is_spider: 1 });

    const yestPv = await M('visit_log').getCount({ day: yestStart, is_spider: 0 });
    const yestUvRows = await M().runSql(`SELECT COUNT(DISTINCT ip) AS uv FROM \`${config.db.prefix}visit_log\` WHERE day=? AND is_spider=0`, [yestStart]);
    const yestUv = yestUvRows[0]?.uv || 0;

    const allPv = await M('visit_log').getCount({ is_spider: 0 });
    const allUvRows = await M().runSql(`SELECT COUNT(DISTINCT ip) AS uv FROM \`${config.db.prefix}visit_log\` WHERE is_spider=0`);
    const allUv = allUvRows[0]?.uv || 0;

    const trend = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = todayStart - i * 86400;
      const pv = await M('visit_log').getCount({ day: d, is_spider: 0 });
      const uvRows = await M().runSql(`SELECT COUNT(DISTINCT ip) AS uv FROM \`${config.db.prefix}visit_log\` WHERE day=? AND is_spider=0`, [d]);
      const dateObj = new Date(d * 1000);
      trend.push({
        day: `${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`,
        pv,
        uv: uvRows[0]?.uv || 0
      });
    }

    const classRows = await M().runSql(
      `SELECT tid, classname, COUNT(*) AS pv FROM \`${config.db.prefix}visit_log\`
       WHERE is_spider=0 AND addtime >= ?
       GROUP BY tid, classname ORDER BY pv DESC LIMIT 10`,
      [todayStart - (days - 1) * 86400]
    );
    const classStat = classRows.map((r) => ({
      tid: r.tid || 0,
      classname: r.classname || '其他',
      pv: r.pv || 0
    }));

    return ctrl.JsonReturn({
      code: 0,
      msg: 'success',
      today: { pv: todayPv, uv: todayUv, spider: todaySpider },
      yest: { pv: yestPv, uv: yestUv },
      all: { pv: allPv, uv: allUv },
      trend,
      class: classStat,
      days
    });
  }

  // 3. 浏览记录
  if (act === 'lists') {
    if (ctrl.frparam('ajax')) {
      const whereParts = [];
      const tid = ctrl.frparam('tid', 6, 0);
      if (tid) whereParts.push(`tid=${tid}`);
      const molds = ctrl.frparam('molds', 1, '');
      if (molds) whereParts.push(`molds='${molds.replace(/'/g, "\\'")}'`);
      const ip = ctrl.frparam('ip', 1, '');
      if (ip) whereParts.push(`ip LIKE '%${ip.replace(/'/g, "\\'")}%'`);
      const word = ctrl.frparam('word', 1, '');
      if (word) {
        const w = word.replace(/'/g, "\\'");
        whereParts.push(`(title LIKE '%${w}%' OR url LIKE '%${w}%')`);
      }
      const stype = ctrl.frparam('stype', 6, 0);
      if (stype === 1) whereParts.push('is_spider=1');
      if (stype === 2) whereParts.push('is_spider=0 AND aid>0');
      if (stype === 3) whereParts.push('is_spider=0 AND aid=0');
      if (stype === 4) whereParts.push('is_spider=0 AND ismobile=1');
      if (stype === 5) whereParts.push("is_spider=0 AND referer IS NOT NULL AND referer!=''");

      const whereSql = whereParts.length ? whereParts.join(' AND ') : null;
      const page = ctrl.frparam('page', 6, 1);
      const limit = Math.min(200, Math.max(1, ctrl.frparam('limit', 6, 20)));
      const offset = (page - 1) * limit;

      const sum = await M('visit_log').getCount(whereSql);
      const rows = await M('visit_log').findAll(whereSql, 'id desc', null, `${offset},${limit}`);
      const data = rows.map((v) => {
        const u = v.url || '/';
        return {
          id: v.id,
          time: v.addtime ? funcs.date('Y-m-d H:i:s', v.addtime) : '',
          title: funcs.htmlspecialchars(v.title || u),
          url: funcs.htmlspecialchars(u),
          classname: v.classname || '其他',
          molds: v.molds || '',
          aid: v.aid || 0,
          ip: funcs.htmlspecialchars(v.ip || '-'),
          dev: `${v.is_spider ? '蜘蛛' : (v.ismobile ? '手机' : '电脑')} / ${v.os || '-'} / ${v.browser || '-'}`,
          referer: v.referer ? funcs.htmlspecialchars(v.referer) : '直接访问',
          member_id: v.member_id || 0
        };
      });
      return ctrl.JsonReturn({ code: 0, msg: 'success', count: sum, data });
    }
    return ctrl.display('visit-lists');
  }

  // 4. 内容排行
  if (act === 'content') {
    if (ctrl.frparam('ajax')) {
      const days = Math.min(90, Math.max(1, ctrl.frparam('days', 6, 30)));
      const now = new Date();
      const todayStart = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000);
      const since = todayStart - (days - 1) * 86400;

      const whereParts = [`is_spider=0 AND aid>0 AND addtime>=${since}`];
      const tid = ctrl.frparam('tid', 6, 0);
      if (tid) {
        const classtypedata = funcs.classTypeDataSync();
        const childIds = classtypedata[tid]?.children?.ids || [tid];
        whereParts.push(`tid IN (${childIds.join(',')})`);
      }
      const word = ctrl.frparam('word', 1, '');
      if (word) {
        whereParts.push(`title LIKE '%${word.replace(/'/g, "\\'")}%'`);
      }
      const whereSql = whereParts.join(' AND ');
      const page = ctrl.frparam('page', 6, 1);
      const limit = Math.min(200, Math.max(1, ctrl.frparam('limit', 6, 20)));
      const offset = (page - 1) * limit;

      const countRows = await M().runSql(`SELECT COUNT(*) AS total FROM (SELECT aid FROM \`${config.db.prefix}visit_log\` WHERE ${whereSql} GROUP BY molds, aid) t`);
      const sum = countRows[0]?.total || 0;

      const rows = await M().runSql(
        `SELECT molds, aid, tid, MAX(classname) AS classname, MAX(title) AS title,
                COUNT(*) AS pv, COUNT(DISTINCT ip) AS uv, MAX(addtime) AS lasttime
         FROM \`${config.db.prefix}visit_log\` WHERE ${whereSql}
         GROUP BY molds, aid, tid
         ORDER BY pv DESC LIMIT ${offset}, ${limit}`
      );

      const data = rows.map((v) => ({
        molds: v.molds,
        aid: v.aid,
        tid: v.tid,
        classname: v.classname || '其他',
        title: funcs.htmlspecialchars(v.title || `ID: ${v.aid}`),
        pv: v.pv || 0,
        uv: v.uv || 0,
        lasttime: v.lasttime ? funcs.date('Y-m-d H:i:s', v.lasttime) : '',
        url: `/${v.molds || 'article'}/${v.aid}.html`
      }));
      return ctrl.JsonReturn({ code: 0, msg: 'success', count: sum, data });
    }
    return ctrl.display('visit-content');
  }

  // 5. 清理记录
  if (act === 'clear') {
    if (ctrl.frparam('ajax')) {
      if (ctrl.frparam('isgo')) {
        const day = ctrl.frparam('day', 6, 30);
        const now = new Date();
        const todayStart = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000);
        const cutoff = todayStart - (day - 1) * 86400;
        const r1 = await M().runSql(`DELETE FROM \`${config.db.prefix}visit_log\` WHERE addtime < ?`, [cutoff]);
        await M().runSql(`DELETE FROM \`${config.db.prefix}visit_day\` WHERE day < ?`, [cutoff]);
        return ctrl.JsonReturn({ code: 0, msg: `清理完成，共删除 ${r1.affectedRows || 0} 条浏览记录` });
      }
      if (ctrl.frparam('clearall')) {
        if (!isSuperAdmin) return ctrl.JsonReturn({ code: 1, msg: '仅超级管理员可清空全部统计！' });
        await M().runSql(`TRUNCATE TABLE \`${config.db.prefix}visit_log\``);
        await M().runSql(`TRUNCATE TABLE \`${config.db.prefix}visit_day\``);
        return ctrl.JsonReturn({ code: 0, msg: '已清空全部浏览记录！' });
      }
    }
    const sum = await M('visit_log').getCount();
    const sumday = await M('visit_day').getCount();
    const first = await M('visit_log').find(null, 'addtime asc', null, 1);
    ctrl.assign({ sum, sumday, first: first || {} });
    return ctrl.display('visit-clear');
  }
}

module.exports = {
  handle
};
