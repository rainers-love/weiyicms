/**
 * WeiyiCMS - 前台交互功能控制器模块
 * 负责验证码、点击量上报、在线心跳、文件上传、评论、留言反馈、前台订单生成
 */

const Vercode = require('../../../extend/Vercode');
const funcs = require('../../../conf/functions');
const { M } = require('../../../core/db');
const Page = require('../../../core/page');
const BaseController = require('../../../core/controller');
const HtmlPurifier = require('../../../extend/HtmlPurifier');
const Uploader = require('../../../extend/Uploader');
const { uploadMiddleware, requireMemberLogin, render404 } = require('../common');

function registerRoutes(router) {
  // =========================================================================
  // 1. 验证码 (/common/vercode)
  // =========================================================================
  router.all([
    '/common/vercode',
    '/common/vercode.html',
    '/common/vercode/name/:name',
    '/common/vercode/:name',
    '/login/vercode'
  ], (req, res) => {
    const codeName = req.params.name || req.query.name || req.query.code_name || 'frcode';
    const { code, svg } = Vercode.generate({ width: 100, height: 38, length: 4 });
    const c = code.toLowerCase();
    req.session[codeName] = c;
    req.session.frcode = c;
    req.session.message_vercode = c;
    req.session.login_vercode = c;
    req.session.reg_vercode = c;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.send(svg);
  });

  // =========================================================================
  // 2. 点击量更新统计 (/common/gohits)
  // =========================================================================
  router.all(['/common/gohits', '/common/gohits.html'], async (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'Common', action: 'gohits' });
    const id = ctrl.frparam('id', 6, 0);
    const molds = ctrl.frparam('molds', 1, 'article').toLowerCase();
    if (id > 0 && /^[a-zA-Z0-9_]+$/.test(molds)) {
      await M(molds).goInc({ id }, 'hits', 1);
      const row = await M(molds).find({ id }, 'hits');
      return ctrl.JsonReturn({ code: 0, hits: row ? row.hits : 0 });
    }
    return ctrl.JsonReturn({ code: 1, error: '参数错误' });
  });

  // =========================================================================
  // 3. 在线活跃更新 (/common/updateactive)
  // =========================================================================
  router.all(['/common/updateactive', '/common/updateactive.html'], async (req, res) => {
    const ctrl = new BaseController(req, res, { controller: 'Common', action: 'updateactive' });
    if (ctrl.session.member && ctrl.session.member.id) {
      const now = Math.floor(Date.now() / 1000);
      await M('member').update({ id: ctrl.session.member.id }, { logintime: now });
    }
    return ctrl.JsonReturn({ code: 0, msg: 'success' });
  });

  // =========================================================================
  // 4. 前台文件上传与 UEditor 支持 (/common/uploads)
  // =========================================================================
  router.all(
    ['/common/uploads', '/common/uploads.html', '/common/multiuploads', '/user/uploads', '/uploads/index'],
    uploadMiddleware.any(),
    async (req, res) => {
      const ctrl = new BaseController(req, res, { controller: 'Common', action: 'uploads' });
      await ctrl.initCommonVars();
      const webconf = funcs.webConfSync();

      // UEditor 协议支持
      if (req.query.action) {
        return Uploader.handleUeditor(req, res);
      }

      if (String(webconf.isopenhomeupload) === '0' && !ctrl.session.admin) {
        return ctrl.JsonReturn({ code: 1, error: 'Error: 已关闭前台上传文件功能' });
      }
      if (!ctrl.session.member && !ctrl.session.admin) {
        return ctrl.JsonReturn({ code: 1, error: 'Error: 请先登录后再上传文件！', msg: '请先登录后再上传文件！' });
      }

      const files = req.files || [];
      if (!files.length) {
        return ctrl.JsonReturn({ code: 1, error: 'Error: 请选择要上传的文件', msg: '请选择要上传的文件' });
      }

      const urls = [];
      for (const file of files) {
        const saved = await Uploader.saveUploadedFile(file, {
          molds: ctrl.frparam('molds', 1, 'Home'),
          tid: ctrl.frparam('tid', 6, 0),
          userid: ctrl.session.member?.id || ctrl.session.admin?.id || 0,
          pathType: 'Home'
        });
        if (!saved.ok) {
          return ctrl.JsonReturn({ code: 1, error: `Error: ${saved.error}`, msg: saved.error });
        }
        urls.push(saved.url);
      }

      return ctrl.JsonReturn({
        code: 0,
        status: 1,
        url: urls.length === 1 ? urls[0] : urls,
        urls,
        msg: '上传成功'
      });
    }
  );

  // =========================================================================
  // 5. 评论模块 (/comment/*)
  // =========================================================================
  router.all(['/comment/index', '/comment/index.html', '/comment/add'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Comment', action: 'index' });
      await ctrl.initCommonVars();
      const webconf = funcs.webConfSync();

      if (String(webconf.iscomment) === '0') {
        if (ctrl.isAjax) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('评论功能已关闭！') });
        return ctrl.Error(funcs.JZLANG('评论功能已关闭！'));
      }

      const tid = ctrl.frparam('tid', 6, 0);
      const aid = ctrl.frparam('aid', 6, 0);
      const pid = ctrl.frparam('pid', 6, 0);
      const zid = ctrl.frparam('zid', 6, 0);
      const body = HtmlPurifier.escape(ctrl.frparam('body', 1, '') || ctrl.frparam('textarea', 1, '') || ctrl.frparam('content', 1, ''));

      if (!body) {
        if (ctrl.isAjax) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('评论内容不能为空！') });
        return ctrl.Error(funcs.JZLANG('评论内容不能为空！'));
      }

      const userid = ctrl.session.member?.id || 0;
      if (userid === 0 && String(webconf.isopenhomecomment) === '0') {
        if (ctrl.isAjax) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('请先登录后再发表评论！') });
        return ctrl.Error(funcs.JZLANG('请先登录后再发表评论！'));
      }

      const isshow = Number(webconf.ischeckcomment) === 1 ? 0 : 1;
      await M('comment').add({
        tid,
        aid,
        pid,
        zid,
        userid,
        body,
        reply: '',
        likes: 0,
        addtime: Math.floor(Date.now() / 1000),
        isshow,
        isread: 0
      });

      if (aid > 0 && tid > 0) {
        const classtypedata = funcs.classTypeDataSync();
        const molds = classtypedata[tid]?.molds || 'article';
        await M(molds).goInc({ id: aid }, 'comment_num', 1);
      }

      const msg = isshow === 1 ? '评论发表成功！' : '评论已提交，审核后将显示！';
      if (ctrl.isAjax) {
        return ctrl.JsonReturn({ code: 0, msg: funcs.JZLANG(msg) });
      }
      return ctrl.Success(funcs.JZLANG(msg), req.headers.referer || '/');
    } catch (e) {
      next(e);
    }
  });

  router.all(['/comment/getlist', '/comment/getlist.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Comment', action: 'getlist' });
      const aid = ctrl.frparam('aid', 6, 0);
      const tid = ctrl.frparam('tid', 6, 0);
      const pageNum = Math.max(1, ctrl.frparam('page', 6, 1));
      const limit = Math.min(100, Math.max(1, ctrl.frparam('limit', 6, 10)));

      const whereObj = { isshow: 1, aid };
      if (tid > 0) {
        whereObj.tid = tid;
      }

      const pager = new Page('comment');
      const rows = await pager
        .where(whereObj)
        .orderby('id desc')
        .limit(limit)
        .page(pageNum)
        .go();

      const userIds = [...new Set(rows.map((r) => parseInt(r.userid, 10)).filter((u) => u > 0))];
      const userMap = {};
      if (userIds.length > 0) {
        const users = await M('member').findAll({ id: ['in', userIds] }, null, 'id,username,litpic');
        for (const u of users) {
          userMap[u.id] = u;
        }
      }
      const data = rows.map((r) => {
        const u = userMap[r.userid] || {};
        return {
          ...r,
          username: u.username || (r.userid === 0 ? '访客' : `用户${r.userid}`),
          litpic: u.litpic || '/static/modern/images/default-avatar.svg',
          format_time: funcs.date('Y-m-d H:i', r.addtime)
        };
      });

      return ctrl.JsonReturn({
        code: 0,
        data,
        sum: pager.sum,
        allpage: pager.allpage,
        page: pageNum
      });
    } catch (e) {
      next(e);
    }
  });

  // =========================================================================
  // 6. 在线留言模块 (/message/*)
  // =========================================================================
  router.all(['/message/index', '/message/index.html', '/message/add'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Message', action: 'index' });
      await ctrl.initCommonVars();
      const webconf = funcs.webConfSync();

      if (req.method !== 'POST') {
        return ctrl.Redirect('/');
      }

      const vercode = ctrl.frparam('vercode', 1, '').toLowerCase();
      const needMsgCode = Number(webconf.ismsgcode) === 1 || Number(webconf.messageyzm) === 1;
      if (needMsgCode) {
        const validCodes = [ctrl.session.frcode, ctrl.session.message_vercode].filter(Boolean);
        if (!vercode || !validCodes.includes(vercode)) {
          return ctrl.Error(funcs.JZLANG('验证码错误！'));
        }
      }

      const title = HtmlPurifier.escape(ctrl.frparam('title', 1, '在线留言'));
      const user = HtmlPurifier.escape(ctrl.frparam('user', 1, ''));
      const tel = HtmlPurifier.escape(ctrl.frparam('tel', 1, ''));
      const email = HtmlPurifier.escape(ctrl.frparam('email', 1, ''));
      const body = HtmlPurifier.escape(ctrl.frparam('body', 1, ''));
      const tid = ctrl.frparam('tid', 6, 0);
      const aid = ctrl.frparam('aid', 6, 0);

      if (!user && !body && !title) {
        return ctrl.Error(funcs.JZLANG('请填写留言信息！'));
      }

      await M('message').add({
        tid,
        aid,
        title,
        user,
        tel,
        email,
        body,
        ip: funcs.GetIP(),
        userid: ctrl.session.member?.id || 0,
        addtime: Math.floor(Date.now() / 1000),
        isshow: Number(webconf.ischeckmsg) === 1 ? 0 : 1
      });

      return ctrl.Success(funcs.JZLANG('提交成功，感谢您的反馈！'), req.headers.referer || '/');
    } catch (e) {
      next(e);
    }
  });

  router.get(['/message/details', '/message/details.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Message', action: 'details' });
      await ctrl.initCommonVars();
      const id = ctrl.frparam('id', 6, 0);
      const msg = await M('message').find({ id, isshow: 1 });
      if (!msg) return render404(ctrl);
      ctrl.assign('zfc', msg);
      ctrl.assign('jz', msg);
      return ctrl.display('message-details');
    } catch (e) {
      next(e);
    }
  });

  // =========================================================================
  // 7. 订单创建与提交 (/order/create)
  // =========================================================================
  router.all(['/order/create', '/order/create.html'], async (req, res, next) => {
    try {
      const ctrl = new BaseController(req, res, { controller: 'Order', action: 'create' });
      if (!requireMemberLogin(ctrl)) return;
      await ctrl.initCommonVars();
      const uid = ctrl.session.member.id;
      const now = Math.floor(Date.now() / 1000);
      const orderno = `WY${funcs.date('YmdHis', now)}${Math.floor(100 + Math.random() * 900)}`;

      const isDirect = ctrl.frparam('direct', 6, 0);
      let orderItems = [];
      let totalPrice = 0;
      let orderTitle = '在线商城订单';
      const classtypedata = funcs.classTypeDataSync();

      if (isDirect === 1) {
        // 单品直接下单购买
        const tid = ctrl.frparam('tid', 6, 0);
        const id = ctrl.frparam('id', 6, 0);
        const num = Math.max(1, ctrl.frparam('num', 6, 1));
        const molds = classtypedata[tid]?.molds || 'product';
        const prod = await M(molds).find({ id });
        if (!prod) return ctrl.Error('选购商品不存在！');
        const unitPrice = Number(prod.price) || 0;
        totalPrice = unitPrice * num;
        orderTitle = prod.title;
        orderItems.push(`${tid}-${id}-${num}-${unitPrice}`);
      } else {
        // 从购物车一键结算
        const cart = req.session.cart || [];
        if (cart.length === 0) {
          if (ctrl.isAjax) return ctrl.JsonReturn({ code: 1, msg: '购物车为空，请先选购商品！' });
          return ctrl.Error('购物车为空，请先选购商品！', funcs.U('User/cart'));
        }
        for (const item of cart) {
          const molds = classtypedata[item.tid]?.molds || 'product';
          const dbItem = await M(molds).find({ id: item.id });
          const unitPrice = dbItem ? (Number(dbItem.price) || 0) : (Number(item.price) || 0);
          const quantity = Math.max(1, Number(item.num) || 1);
          totalPrice += unitPrice * quantity;
          orderItems.push(`${item.tid}-${item.id}-${quantity}-${unitPrice}`);
        }
        orderTitle = cart[0]?.title ? `${cart[0].title} 等 ${cart.length} 件商品` : '在线商城订单';
      }

      const bodyStr = `||${orderItems.join('||')}||`;
      const receive_username = HtmlPurifier.escape(ctrl.frparam('username', 1, ctrl.session.member.username || ''));
      const receive_tel = HtmlPurifier.escape(ctrl.frparam('tel', 1, ctrl.session.member.tel || ''));
      const receive_email = HtmlPurifier.escape(ctrl.frparam('email', 1, ctrl.session.member.email || ''));
      const receive_address = HtmlPurifier.escape(ctrl.frparam('address', 1, ctrl.session.member.address || '线上交付'));

      await M('orders').add({
        userid: uid,
        orderno,
        ptype: 1,
        molds: 'orders',
        username: ctrl.session.member.username,
        tel: ctrl.session.member.tel || receive_tel,
        Showname: orderTitle,
        price: totalPrice.toFixed(2),
        body: bodyStr,
        receive_username,
        receive_tel,
        receive_email,
        receive_address,
        ispay: 0,
        isshow: 1,
        addtime: now
      });

      // 清空购物车
      if (isDirect !== 1) {
        req.session.cart = [];
      }

      if (ctrl.isAjax) {
        return ctrl.JsonReturn({
          code: 0,
          msg: '订单创建成功，正在前往收银台...',
          url: funcs.U('Order/pay', { orderno })
        });
      }
      return ctrl.Redirect(funcs.U('Order/pay', { orderno }));
    } catch (e) {
      next(e);
    }
  });
}

module.exports = {
  registerRoutes
};
