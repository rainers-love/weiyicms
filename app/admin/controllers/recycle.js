/**
 * RecycleController 回收站管理
 */
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const funcs = require('../../../conf/functions');

async function handle(req, res, { ctrl, action }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();

  if (act === 'restore' || act === 'restoreall') {
    const id = ctrl.frparam('id', 6, 0);
    const dataIds = ctrl.frparam('data', 1, '');
    const idList = dataIds ? String(dataIds).split(',').map(x => parseInt(x, 10)).filter(x => x > 0) : (id ? [id] : []);

    for (const rid of idList) {
      const rec = await M('recycle').find({ id: rid });
      if (rec && rec.molds && rec.aid) {
        await M(rec.molds).update({ id: rec.aid }, { isshow: 1 }).catch(() => {});
        await M('recycle').delete({ id: rid });
      }
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('恢复成功！') });
  }

  if (act === 'del' || act === 'delall') {
    const id = ctrl.frparam('id', 6, 0);
    const dataIds = ctrl.frparam('data', 1, '');
    const idList = dataIds ? String(dataIds).split(',').map(x => parseInt(x, 10)).filter(x => x > 0) : (id ? [id] : []);

    for (const rid of idList) {
      const rec = await M('recycle').find({ id: rid });
      if (rec && rec.molds && rec.aid) {
        await M(rec.molds).delete({ id: rec.aid }).catch(() => {});
        await M('recycle').delete({ id: rid });
      }
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('彻底删除成功！') });
  }

  if (ctrl.frparam('ajax')) {
    const page = ctrl.frparam('page', 6, 1);
    const limit = ctrl.frparam('limit', 6, 10);
    const pager = new Page('recycle');
    const rows = await pager.where('1=1').orderby('id desc').limit(limit).page(page).go();
    const ajaxdata = (rows || []).map((v) => ({
      ...v,
      new_deltime: v.deltime ? funcs.date('Y-m-d H:i:s', v.deltime) : '-'
    }));
    return ctrl.JsonReturn({ code: 0, count: pager.sum, data: ajaxdata });
  }

  const lists = await M('recycle').findAll(null, 'id desc');
  ctrl.assign({ lists, sum: lists.length, pages: '' });
  return ctrl.display('recycle-list');
}

module.exports = {
  handle
};
