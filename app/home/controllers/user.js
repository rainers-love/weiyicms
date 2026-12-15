/**
 * UserController 前台会员中心 (个人信息、密码、订单、购物车、收藏、文章发布)
 */
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const BaseController = require('../../../core/controller');
const funcs = require('../../../conf/functions');
const PasswordPolicy = require('../../../extend/PasswordPolicy');
const HtmlPurifier = require('../../../extend/HtmlPurifier');

function requireMemberLogin(ctrl) {
  if (!ctrl.session.member || !ctrl.session.member.id) {
    if (ctrl.isAjax) {
      ctrl.JsonReturn({ code: 1, status: 0, msg: funcs.JZLANG('您还未登录，请重新登录！'), url: funcs.U('Login/index') });
      return false;
    }
    ctrl.Redirect(funcs.U('Login/index'));
    return false;
  }
  return true;
}

/**
 * 解析订单商品字段 body 格式 "||tid-id-num-price||"
 */
async function parseOrderItems(orderBody) {
  if (!orderBody) return [];
  const classtypedata = funcs.classTypeDataSync();
  const tokens = String(orderBody).split('||').filter(Boolean);
  const items = [];
  for (const tok of tokens) {
    const parts = tok.split('-');
    const tid = Number(parts[0]) || 0;
    const id = Number(parts[1]) || 0;
    const num = Number(parts[2]) || 1;
    const price = parts[3] !== undefined ? Number(parts[3]) : null;
    if (!id) continue;
    const molds = classtypedata[tid]?.molds || 'product';
    const prod = await M(molds).find({ id });
    const unitPrice = price !== null ? price : (Number(prod?.price) || 0);
    items.push({
      id,
      tid,
      title: prod?.title || '在线商品',
      litpic: prod?.litpic || '/static/cms/nopic.jpg',
      url: prod ? funcs.gourl(prod, prod.htmlurl) : '#',
      price: unitPrice.toFixed(2),
      num,
      total: (unitPrice * num).toFixed(2)
    });
  }
  return items;
}

function registerRoutes(router) {
  router.all(['/user', '/user.html', '/user/index', '/user/index.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'index' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;
      const member = await M('member').find({ id: uid });
      req.session.member = { ...ctrl.session.member, ...member, pass: undefined };
      ctrl.assign('member', req.session.member);

      const orders_total = await M('orders').getCount({ userid: uid, isshow: 1 });
      const orders_unpay = await M('orders').getCount({ userid: uid, isshow: 1, ispay: 0 });
      const cart_num = (req.session.cart || []).length;
      const article_num = await M('article').getCount({ member_id: uid });
      const comment_num = await M('comment').getCount({ userid: uid });
      const collect_num = String(member.collection || member.collect || '').split('|').filter(Boolean).length;
      const msg_num = await M('task').getCount({ userid: uid, isread: 0 });
      const recent_orders = await M('orders').findAll({ userid: uid, isshow: 1 }, 'id desc', null, 5);
      for (const ord of recent_orders) {
        ord.items = await parseOrderItems(ord.body);
      }
      ctrl.assign({
        orders_total,
        orders_unpay,
        cart_num,
        article_num,
        comment_num,
        collect_num,
        msg_num,
        recent_orders
      });
      return ctrl.display('user/index');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/userinfo', '/user/userinfo.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'userinfo' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;

      if (req.method === 'POST') {
        const updates = {
          username: HtmlPurifier.escape(ctrl.frparam('username', 1, ctrl.session.member.username)),
          tel: HtmlPurifier.escape(ctrl.frparam('tel', 1, '')),
          email: HtmlPurifier.escape(ctrl.frparam('email', 1, '')),
          litpic: HtmlPurifier.escape(ctrl.frparam('litpic', 1, '')),
          signature: HtmlPurifier.escape(ctrl.frparam('signature', 1, '')),
          address: HtmlPurifier.escape(ctrl.frparam('address', 1, '')),
          province: HtmlPurifier.escape(ctrl.frparam('province', 1, '')),
          city: HtmlPurifier.escape(ctrl.frparam('city', 1, ''))
        };
        await M('member').update({ id: uid }, updates);
        const fresh = await M('member').find({ id: uid });
        req.session.member = { ...req.session.member, ...fresh, pass: undefined };
        await funcs.refreshRuntimeStore(true);
        return ctrl.Success(funcs.JZLANG('资料修改成功！'), funcs.U('User/userinfo'));
      }

      return ctrl.display('user/userinfo');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/password', '/user/password.html', '/user/changePassword'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'password' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;

      if (req.method === 'POST') {
        const oldpass = ctrl.frparam('oldpass', 1, '') || ctrl.frparam('password', 1, '');
        const newpass = ctrl.frparam('newpass', 1, '');
        const repass = ctrl.frparam('repass', 1, '') || ctrl.frparam('repassword', 1, '');

        const memberRow = await M('member').find({ id: uid });
        if (memberRow.pass !== PasswordPolicy.hashPassword(oldpass)) {
          return ctrl.Error(funcs.JZLANG('原密码不正确！'));
        }
        if (newpass !== repass) {
          return ctrl.Error(funcs.JZLANG('两次新密码输入不一致！'));
        }
        const policyRes = await PasswordPolicy.validate(newpass, {
          username: memberRow.username,
          scene: 'member'
        });
        if (!policyRes.valid) {
          return ctrl.Error(policyRes.message);
        }

        await M('member').update({ id: uid }, { pass: PasswordPolicy.hashPassword(newpass) });
        return ctrl.Success(funcs.JZLANG('密码修改成功！'), funcs.U('User/index'));
      }

      return ctrl.display('user/password');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/notify', '/user/notify.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'notify' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;
      const pageNum = ctrl.frparam('page', 6, 1);
      const pager = new Page('task');
      pager.baseUrl = '/user/notify';
      const lists = await pager.where(`userid=${uid}`).orderby('id desc').limit(15).page(pageNum).go();
      ctrl.assign({
        lists,
        sum: pager.sum,
        listpage: pager.listpage,
        pages: pager.pageList(5, '?page=')
      });
      return ctrl.display('user/notify');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/getmsg', '/user/getmsg.html'], async (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'User', action: 'getmsg' });
    if (!ctrl.session.member || !ctrl.session.member.id) {
      return ctrl.JsonReturn({ code: 0, data: 0 });
    }
    const count = await M('task').getCount({ userid: ctrl.session.member.id, isread: 0 });
    return ctrl.JsonReturn({ code: 0, data: count });
  });

  router.all(['/user/article', '/user/article.html', '/user/posts'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'article' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;
      const pageNum = ctrl.frparam('page', 6, 1);
      const molds = ctrl.frparam('molds', 1, 'article');
      const pager = new Page(molds);
      pager.baseUrl = `/user/article?molds=${molds}`;
      const lists = await pager.where(`member_id=${uid}`).orderby('id desc').limit(15).page(pageNum).go();
      const classtypedata = funcs.classTypeDataSync();
      for (const r of lists) {
        r.url = funcs.gourl(r, r.htmlurl);
        r.class_name = classtypedata[r.tid]?.classname || '';
      }
      ctrl.assign({
        molds,
        lists,
        sum: pager.sum,
        listpage: pager.listpage,
        pages: pager.pageList(5, '&page=')
      });
      return ctrl.display('user/article');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/release', '/user/release.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'release' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;
      const classtypedata = funcs.classTypeDataSync();

      if (req.method === 'POST') {
        const tid = ctrl.frparam('tid', 6, 1);
        const molds = ctrl.frparam('molds', 1, classtypedata[tid]?.molds || 'article');
        const id = ctrl.frparam('id', 6, 0);
        const title = HtmlPurifier.escape(ctrl.frparam('title', 1, ''));
        const body = ctrl.frparam('body', 4, '');
        const litpic = HtmlPurifier.escape(ctrl.frparam('litpic', 1, ''));
        const description = HtmlPurifier.escape(ctrl.frparam('description', 1, '')) || funcs.newstr(funcs.strip_tags(body), 180);

        if (!title) return ctrl.Error(funcs.JZLANG('标题不能为空！'));

        const payload = {
          tid,
          molds,
          title,
          litpic,
          description,
          body,
          htmlurl: classtypedata[tid]?.htmlurl || 'news',
          member_id: uid,
          isshow: Number(ctrl.session.member.isagree) === 1 ? 1 : 0,
          addtime: Math.floor(Date.now() / 1000)
        };

        if (id > 0) {
          await M(molds).update({ id, member_id: uid }, payload);
        } else {
          await M(molds).add(payload);
        }
        return ctrl.Success(funcs.JZLANG('发布成功！'), funcs.U('User/article'));
      }

      const id = ctrl.frparam('id', 6, 0);
      const molds = ctrl.frparam('molds', 1, 'article');
      let data = {};
      if (id > 0) {
        data = (await M(molds).find({ id, member_id: uid })) || {};
      }
      ctrl.assign({ id, molds, data });
      return ctrl.display('user/release');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/collect', '/user/collect.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'collect' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      ctrl.assign('lists', []);
      return ctrl.display('user/collect');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/collectAction', '/user/collectAction.html'], async (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'User', action: 'collectAction' });
    if (!requireMemberLogin(ctrl)) return;
    const tid = ctrl.frparam('tid', 6, 0);
    const id = ctrl.frparam('id', 6, 0);
    const uid = ctrl.session.member.id;
    const member = await M('member').find({ id: uid });
    let collect = String(member.collect || '');
    const token = `|${tid}-${id}|`;
    let msg = '收藏成功！';
    if (collect.includes(token)) {
      collect = collect.replace(token, '|');
      msg = '已取消收藏！';
    } else {
      collect = collect ? `${collect}${tid}-${id}|` : `|${tid}-${id}|`;
    }
    await M('member').update({ id: uid }, { collect });
    req.session.member.collect = collect;
    await funcs.refreshRuntimeStore(true);
    return ctrl.JsonReturn({ code: 0, status: 1, msg });
  });

  router.all(['/user/likes', '/user/likes.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'likes' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      ctrl.assign('lists', []);
      return ctrl.display('user/likes');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/likesAction', '/user/likesAction.html'], async (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'User', action: 'likesAction' });
    const tid = ctrl.frparam('tid', 6, 0);
    const id = ctrl.frparam('id', 6, 0);
    const classtypedata = funcs.classTypeDataSync();
    const molds = classtypedata[tid]?.molds || 'article';

    if (ctrl.session.member && ctrl.session.member.id) {
      const uid = ctrl.session.member.id;
      const member = await M('member').find({ id: uid });
      let likes = String(member.likes || '');
      const token = `|${tid}-${id}|`;
      if (likes.includes(token)) {
        likes = likes.replace(token, '|');
        await M(molds).goDec({ id }, 'zan', 1);
        await M('member').update({ id: uid }, { likes });
        req.session.member.likes = likes;
        await funcs.refreshRuntimeStore(true);
        return ctrl.JsonReturn({ code: 0, status: 1, msg: '已取消点赞！' });
      } else {
        likes = likes ? `${likes}${tid}-${id}|` : `|${tid}-${id}|`;
        await M(molds).goInc({ id }, 'zan', 1);
        await M('member').update({ id: uid }, { likes });
        req.session.member.likes = likes;
        await funcs.refreshRuntimeStore(true);
        return ctrl.JsonReturn({ code: 0, status: 1, msg: '点赞成功！' });
      }
    } else {
      await M(molds).goInc({ id }, 'zan', 1);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: '点赞成功！' });
    }
  });

  router.all(['/user/cart', '/user/cart.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'cart' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const cart = req.session.cart || [];
      ctrl.assign({ lists: cart, money: cart.reduce((s, x) => s + (Number(x.price) || 0) * (Number(x.num) || 1), 0) });
      return ctrl.display('user/cart');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/addcart', '/user/addcart.html'], async (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'User', action: 'addcart' });
    if (!requireMemberLogin(ctrl)) return;
    const tid = ctrl.frparam('tid', 6, 0);
    const id = ctrl.frparam('id', 6, 0);
    const num = Math.max(1, ctrl.frparam('num', 6, 1));
    const isDirect = ctrl.frparam('direct', 6, 0);
    const classtypedata = funcs.classTypeDataSync();
    const molds = classtypedata[tid]?.molds || 'product';
    const item = await M(molds).find({ id });
    if (!item) return ctrl.JsonReturn({ code: 1, msg: '商品不存在！' });

    if (isDirect === 1) {
      return ctrl.JsonReturn({
        code: 0,
        msg: '正在前往结算...',
        url: `/order/create?direct=1&tid=${tid}&id=${id}&num=${num}`
      });
    }

    if (!req.session.cart) req.session.cart = [];
    const exist = req.session.cart.find((x) => x.id === id && x.tid === tid);
    if (exist) {
      exist.num += num;
    } else {
      req.session.cart.push({
        id,
        tid,
        title: item.title,
        litpic: item.litpic,
        price: item.price || 0,
        num,
        url: funcs.gourl(item, item.htmlurl)
      });
    }
    return ctrl.JsonReturn({ code: 0, msg: '已成功加入购物车！', url: funcs.U('User/cart') });
  });

  router.all(['/user/updatecart', '/user/updatecart.html'], async (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'User', action: 'updatecart' });
    const key = ctrl.frparam('key', 1, '');
    const num = Math.max(1, ctrl.frparam('num', 6, 1));
    if (req.session.cart) {
      const item = req.session.cart.find((x) => `${x.tid}-${x.id}` === key || String(x.id) === key);
      if (item) item.num = num;
    }
    const cart = req.session.cart || [];
    const total = cart.reduce((s, x) => s + (Number(x.price) || 0) * (Number(x.num) || 1), 0);
    return ctrl.JsonReturn({ code: 0, msg: '已更新', total: total.toFixed(2) });
  });

  router.all(['/user/delcart', '/user/delcart.html'], async (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'User', action: 'delcart' });
    const key = ctrl.frparam('key', 1, '');
    if (req.session.cart) {
      req.session.cart = req.session.cart.filter((x) => `${x.tid}-${x.id}` !== key && String(x.id) !== key);
    }
    return ctrl.JsonReturn({ code: 0, msg: '移除成功！' });
  });

  router.all(['/user/order', '/user/order.html', '/user/orders', '/user/orders.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'orders' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;
      const status = ctrl.frparam('status', 1, 'all');
      const pageNum = ctrl.frparam('page', 6, 1);

      let where = `userid=${uid} AND isshow!=0`;
      if (status === 'unpay') where += ' AND ispay=0';
      else if (status === 'paid') where += ' AND ispay=1';

      const pager = new Page('orders');
      pager.baseUrl = `/user/orders?status=${status}`;
      const lists = await pager.where(where).orderby('id desc').limit(10).page(pageNum).go();

      for (const ord of lists) {
        ord.items = await parseOrderItems(ord.body);
      }

      const total_count = await M('orders').getCount({ userid: uid, isshow: 1 });
      const unpay_count = await M('orders').getCount({ userid: uid, isshow: 1, ispay: 0 });
      const paid_count = await M('orders').getCount({ userid: uid, isshow: 1, ispay: 1 });

      ctrl.assign({
        lists,
        status,
        total_count,
        unpay_count,
        paid_count,
        sum: pager.sum,
        listpage: pager.listpage,
        pages: pager.pageList(5, '&page=')
      });
      return ctrl.display('user/order');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/orderdel', '/user/orderdel.html'], async (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'User', action: 'orderdel' });
    if (!requireMemberLogin(ctrl)) return;
    const uid = ctrl.session.member.id;
    const orderno = ctrl.frparam('orderno', 1, '');
    const id = ctrl.frparam('id', 6, 0);
    const where = orderno ? { orderno, userid: uid } : { id, userid: uid };
    const order = await M('orders').find(where);
    if (!order) return ctrl.JsonReturn({ code: 1, msg: '订单不存在！' });
    if (order.ispay === 1) return ctrl.JsonReturn({ code: 1, msg: '已支付订单不可直接取消！' });
    await M('orders').update({ id: order.id }, { isshow: 0 });
    return ctrl.JsonReturn({ code: 0, msg: '订单已取消并移除！' });
  });

  router.all(['/user/orderdetails', '/user/orderdetails.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'orderdetails' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;
      const orderno = ctrl.frparam('orderno', 1, '');
      const id = ctrl.frparam('id', 6, 0);
      const where = orderno ? { orderno, userid: uid } : { id, userid: uid };
      const order = await M('orders').find(where);
      if (!order) return ctrl.Error(funcs.JZLANG('订单不存在！'));
      order.items = await parseOrderItems(order.body);
      ctrl.assign({ order, data: order });
      return ctrl.display('user/orderdetails');
    } catch (e) {
      next(e);
    }
  });

  // 在线收银台与支付网关 (/order/pay & /user/payment)
  router.all(['/order/pay', '/order/pay.html', '/user/payment', '/user/payment.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Order', action: 'pay' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;
      const member = await M('member').find({ id: uid });
      req.session.member = { ...ctrl.session.member, ...member, pass: undefined };
      ctrl.assign('member', req.session.member);

      const orderno = ctrl.frparam('orderno', 1, '');
      const id = ctrl.frparam('id', 6, 0);
      const where = orderno ? { orderno, userid: uid } : { id, userid: uid };
      const order = await M('orders').find(where);
      if (!order) return ctrl.Error(funcs.JZLANG('订单不存在！'));
      order.items = await parseOrderItems(order.body);

      // POST 提交支付处理
      if (req.method === 'POST' || ctrl.frparam('go') == 1) {
        if (order.ispay === 1) {
          if (ctrl.isAjax) return ctrl.JsonReturn({ code: 0, msg: '该订单已支付完成！', url: funcs.U('User/orderdetails', { orderno: order.orderno }) });
          return ctrl.Success('该订单已支付完成！', funcs.U('User/orderdetails', { orderno: order.orderno }));
        }

        const paytype = ctrl.frparam('paytype', 1, 'wallet'); // wallet, alipay, wechat
        const now = Math.floor(Date.now() / 1000);
        const orderPrice = Number(order.price) || 0;

        if (paytype === 'wallet' || paytype === '3') {
          // 1. 原子更新订单状态为已支付（限定 ispay = 0，防重入与并发双重支付）
          const updateOrderRes = await M('orders').runSql(
            `UPDATE \`${M('orders').table}\` SET ispay = 1, isshow = 2, paytime = ?, paytype = ? WHERE id = ? AND ispay = 0`,
            [now, '钱包支付', order.id]
          );
          if (!updateOrderRes || updateOrderRes.affectedRows === 0) {
            if (ctrl.isAjax) return ctrl.JsonReturn({ code: 0, msg: '该订单已支付完成！', url: funcs.U('User/orderdetails', { orderno: order.orderno }) });
            return ctrl.Success('该订单已支付完成！', funcs.U('User/orderdetails', { orderno: order.orderno }));
          }

          // 2. 原子扣减会员余额：条件限定 money >= ?，防止并发超额扣款
          const deductRes = await M('member').runSql(
            `UPDATE \`${M('member').table}\` SET money = money - ? WHERE id = ? AND money >= ?`,
            [orderPrice, uid, orderPrice]
          );
          if (!deductRes || deductRes.affectedRows === 0) {
            // 余额不足，回滚订单为未支付
            await M('orders').update({ id: order.id }, { ispay: 0, isshow: 1, paytime: 0, paytype: '' });
            const errMsg = `钱包余额不足，请先充值！`;
            if (ctrl.isAjax) return ctrl.JsonReturn({ code: 1, msg: errMsg, need_recharge: 1 });
            return ctrl.Error(errMsg, funcs.U('User/wallet'));
          }

          // 同步 session 余额
          const updatedMember = await M('member').find({ id: uid });
          req.session.member.money = Number(updatedMember?.money) || 0;

          // 记录购买日志
          await M('buylog').add({
            userid: uid,
            aid: order.id,
            orderno: order.orderno,
            type: 2,
            buytype: 'money',
            msg: '钱包支付',
            molds: 'orders',
            amount: orderPrice,
            money: orderPrice,
            addtime: now
          });

          // 发送消息通知
          await M('task').add({
            aid: order.id,
            tid: 0,
            userid: uid,
            puserid: uid,
            molds: 'orders',
            type: 'order_pay',
            body: `订单 ${order.orderno} 支付成功（钱包扣除 ￥${orderPrice.toFixed(2)}），我们会尽快为您发货！`,
            url: funcs.U('User/orderdetails', { orderno: order.orderno }),
            isread: 0,
            isshow: 1,
            addtime: now
          });

          if (ctrl.isAjax) {
            return ctrl.JsonReturn({ code: 0, msg: '支付成功！', url: funcs.U('User/orderdetails', { orderno: order.orderno }) });
          }
          return ctrl.Success('支付成功！', funcs.U('User/orderdetails', { orderno: order.orderno }));
        }

        // 在线快捷支付 (微信 / 支付宝)
        const payLabel = paytype === 'wechat' || paytype === '2' ? '微信支付' : '支付宝';
        const updateOnlineRes = await M('orders').runSql(
          `UPDATE \`${M('orders').table}\` SET ispay = 1, isshow = 2, paytime = ?, paytype = ? WHERE id = ? AND ispay = 0`,
          [now, payLabel, order.id]
        );
        if (!updateOnlineRes || updateOnlineRes.affectedRows === 0) {
          if (ctrl.isAjax) return ctrl.JsonReturn({ code: 0, msg: `${payLabel}已支付完成！`, url: funcs.U('User/orderdetails', { orderno: order.orderno }) });
          return ctrl.Success(`${payLabel}已支付完成！`, funcs.U('User/orderdetails', { orderno: order.orderno }));
        }

        await M('buylog').add({
          userid: uid,
          aid: order.id,
          orderno: order.orderno,
          type: 2,
          buytype: paytype,
          msg: `${payLabel}快捷支付`,
          molds: 'orders',
          amount: orderPrice,
          money: orderPrice,
          addtime: now
        });

        await M('task').add({
          aid: order.id,
          tid: 0,
          userid: uid,
          puserid: uid,
          molds: 'orders',
          type: 'order_pay',
          body: `订单 ${order.orderno} 已通过【${payLabel}】支付成功，金额 ￥${orderPrice.toFixed(2)}！`,
          url: funcs.U('User/orderdetails', { orderno: order.orderno }),
          isread: 0,
          isshow: 1,
          addtime: now
        });

        if (ctrl.isAjax) {
          return ctrl.JsonReturn({ code: 0, msg: `${payLabel}支付成功！`, url: funcs.U('User/orderdetails', { orderno: order.orderno }) });
        }
        return ctrl.Success(`${payLabel}支付成功！`, funcs.U('User/orderdetails', { orderno: order.orderno }));
      }

      ctrl.assign({ order, data: order });
      return ctrl.display('user/payment');
    } catch (e) {
      next(e);
    }
  });

  // 钱包与充值中心
  router.all(['/user/wallet', '/user/wallet.html', '/user/buy', '/user/recharge'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'wallet' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;
      const member = await M('member').find({ id: uid });
      req.session.member = { ...ctrl.session.member, ...member, pass: undefined };
      ctrl.assign('member', req.session.member);

      if (req.method === 'POST' || ctrl.frparam('go') == 1) {
        const money = ctrl.frparam('money', 3, 0);
        if (money <= 0) {
          if (ctrl.isAjax) return ctrl.JsonReturn({ code: 1, msg: '请输入合法的充值金额！' });
          return ctrl.Error('请输入合法的充值金额！');
        }
        const now = Math.floor(Date.now() / 1000);
        const orderno = `CZ${funcs.date('YmdHis', now)}${Math.floor(100 + Math.random() * 900)}`;
        const curMoney = Number(member.money) || 0;
        const newMoney = Number((curMoney + money).toFixed(2));

        await M('member').update({ id: uid }, { money: newMoney });
        req.session.member.money = newMoney;

        await M('buylog').add({
          userid: uid,
          aid: 0,
          orderno,
          type: 1,
          buytype: 'recharge',
          msg: '在线充值',
          molds: 'member',
          amount: money,
          money,
          addtime: now
        });

        if (ctrl.isAjax) {
          return ctrl.JsonReturn({ code: 0, msg: `恭喜您，已成功充值 ￥${money.toFixed(2)}！当前余额 ￥${newMoney.toFixed(2)}`, url: funcs.U('User/wallet') });
        }
        return ctrl.Success(`充值成功 ￥${money.toFixed(2)}！`, funcs.U('User/wallet'));
      }

      const lists = await M('buylog').findAll({ userid: uid }, 'id desc', null, 30);
      ctrl.assign({ lists, listpage: { prev: '', next: '', list: [] } });
      return ctrl.display('user/wallet');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/user/active', '/user/active.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'User', action: 'active' });
      await ctrl.initCommonVars();
      const uid = ctrl.frparam('uid', 6, ctrl.frparam('uname', 6, ctrl.session.member?.id || 1));
      const user = await M('member').find({ id: uid });
      if (!user) return ctrl.Error(funcs.JZLANG('用户不存在！'));
      ctrl.assign({ user, member: user, lists: [] });
      return ctrl.display('user/people');
    } catch (e) {
      next(e);
    }
  });
}

module.exports = {
  registerRoutes,
  requireMemberLogin
};
