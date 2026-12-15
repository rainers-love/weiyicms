/**
 * OrderController 订单管理与充值明细
 */
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const funcs = require('../../../conf/functions');

async function handle(req, res, { ctrl, action }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();

  // 1. 充值与流水记录
  if (act === 'czlist') {
    if (ctrl.frparam('ajax')) {
      const page = ctrl.frparam('page', 6, 1);
      const limit = ctrl.frparam('limit', 6, 10);
      const pager = new Page('buylog');
      let where = '1=1';
      const type = ctrl.frparam('type', 6, 0);
      if (type) where += ` and type=${type}`;
      const rows = await pager.where(where).orderby('id desc').limit(limit).page(page).go();

      let chongzhi_num = 0;
      let rechange_num = 0;
      let allmoney = 0.0;
      const allRows = await M('buylog').findAll();
      for (const r of allRows) {
        const m = parseFloat(r.money) || 0;
        if (Number(r.type) === 1) chongzhi_num += m;
        else if (Number(r.type) === 2) rechange_num += m;
        else allmoney += m;
      }

      const members = await M('member').findAll();
      const uMap = {};
      for (const m of members) uMap[m.id] = m.username;

      const ajaxdata = (rows || []).map((v) => {
        let new_type = '奖励';
        if (Number(v.type) === 1) new_type = '充值';
        else if (Number(v.type) === 2) new_type = '兑换';
        return {
          ...v,
          username: uMap[v.userid] || `用户#${v.userid}`,
          new_buytype: v.buytype === 'money' ? funcs.JZLANG('钱包') : funcs.JZLANG('积分'),
          new_type: funcs.JZLANG(new_type),
          new_addtime: v.addtime ? funcs.date('Y-m-d H:i:s', v.addtime) : '-'
        };
      });

      return ctrl.JsonReturn({
        code: 0,
        count: pager.sum,
        data: ajaxdata,
        all: pager.sum,
        chongzhi_num: Math.round(chongzhi_num * 100) / 100,
        rechange_num: Math.round(rechange_num * 100) / 100,
        allmoney: Math.round(allmoney * 100) / 100
      });
    }
    return ctrl.display('chongzhi-list');
  }

  // 2. 订单详情
  if (act === 'details') {
    const id = ctrl.frparam('id', 6, 0);
    const data = await M('orders').find({ id });
    const classtypedata = funcs.classTypeDataSync() || {};
    
    const items = [];
    if (data && data.body) {
      const parts = String(data.body).split('||');
      for (const p of parts) {
        if (!p.trim()) continue;
        const d = p.split('-');
        const tid = parseInt(d[0], 10);
        const aid = parseInt(d[1], 10);
        const num = parseFloat(d[2]) || 1;
        const price = parseFloat(d[3]) || 0;
        
        const type = classtypedata[tid];
        let info = null;
        if (type && type.molds && aid > 0) {
          info = await M(type.molds).find({ id: aid });
        }
        items.push({
          info: info || false,
          num,
          price,
          tid
        });
      }
    }
    
    ctrl.assign({
      data: data || {},
      new: items
    });
    return ctrl.display('order-details');
  }

  // 3. 删除订单
  if (act === 'deleteorder' || act === 'deleteall') {
    const id = ctrl.frparam('id', 6, 0);
    const dataIds = ctrl.frparam('data', 1, '');
    if (dataIds) {
      const ids = String(dataIds).split(',').map(x => parseInt(x, 10)).filter(x => x > 0);
      if (ids.length) await M().runSql(`DELETE FROM \`${config.db.prefix}orders\` WHERE id IN (${ids.join(',')})`);
    } else if (id) {
      await M('orders').delete({ id });
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('删除成功！') });
  }

  // 4. 默认订单列表
  if (ctrl.frparam('ajax')) {
    const page = ctrl.frparam('page', 6, 1);
    const limit = ctrl.frparam('limit', 6, 10);
    const pager = new Page('orders');
    const rows = await pager.where('1=1').orderby('id desc').limit(limit).page(page).go();

    const allOrders = await M('orders').findAll();
    let overpay_num = 0;
    let notpay_num = 0;
    let allmoney = 0.0;
    for (const o of allOrders) {
      const p = parseFloat(o.price) || 0;
      allmoney += p;
      if (Number(o.ispay) === 1) overpay_num++;
      else notpay_num++;
    }

    const ajaxdata = (rows || []).map((v) => ({
      ...v,
      new_paytime: v.paytime ? funcs.date('Y-m-d H:i:s', v.paytime) : '-',
      new_addtime: v.addtime ? funcs.date('Y-m-d H:i:s', v.addtime) : '-'
    }));

    return ctrl.JsonReturn({
      code: 0,
      count: pager.sum,
      data: ajaxdata,
      all: pager.sum,
      overpay_num,
      notpay_num,
      allmoney: Math.round(allmoney * 100) / 100
    });
  }

  const fields_list = await M('fields').findAll({ molds: 'orders', islist: 1 }, 'orders desc');
  ctrl.assign({
    fields_list: fields_list || [],
    fields_search: '',
    isshow: '',
    paytype: '',
    starttime: '',
    endtime: '',
    tel: '',
    username: '',
    orderno: ''
  });
  return ctrl.display('order-list');
}

module.exports = {
  handle
};
