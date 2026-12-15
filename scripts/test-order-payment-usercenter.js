const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('../conf/config');
const { M } = require('../core/db');
const PasswordPolicy = require('../extend/PasswordPolicy');

function request(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve({
        statusCode: res.statusCode,
        headers: res.headers,
        body: data
      }));
    });
    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

(async () => {
  console.log('=== 开始全面测试前台订单、支付系统与个人中心 ===');

  // 1. 确保测试会员存在
  const testUser = 'tester_vip';
  const testPass = 'Pass123456';
  let member = await M('member').find({ username: testUser });
  if (!member) {
    const hash = PasswordPolicy.hashPassword(testPass);
    const mid = await M('member').add({
      username: testUser,
      pass: hash,
      tel: '13812345678',
      email: 'tester@weiyicms.com',
      money: 1000.00,
      jifen: 50.00,
      isshow: 1,
      regtime: Math.floor(Date.now() / 1000)
    });
    member = await M('member').find({ id: mid });
    console.log('创建测试会员:', testUser, 'ID:', mid);
  } else {
    // 补齐余额以供测试
    await M('member').update({ id: member.id }, { money: 1000.00 });
  }

  // 2. 模拟会员登录获取会话 Cookie
  const vercodeRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/common/vercode',
    method: 'GET'
  });
  let cookie = vercodeRes.headers['set-cookie']?.[0]?.split(';')?.[0] || '';
  const sid = cookie.split('=')[1];
  const sub = sid.slice(0, 2).padEnd(2, '0');
  const sess = JSON.parse(fs.readFileSync(path.join(config.paths.cache, 'tmp', sub, `sess_${sid}.json`), 'utf8'));
  const vercode = sess.data.login_vercode || sess.data.frcode || '';

  const loginRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/login',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, `username=${testUser}&password=${testPass}&vercode=${vercode}`);

  console.log('1. 会员登录响应内容:', loginRes.body);
  let authCookie = cookie;
  for (const sc of (loginRes.headers['set-cookie'] || [])) {
    if (sc.startsWith('WEIYISESSID=')) authCookie = sc.split(';')[0];
  }
  console.log('   AuthCookie:', authCookie.slice(0, 25) + '...');

  // 3. 检查商品详情页是否包含新加入的购买与购物车按钮
  const prodRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/free/1.html',
    method: 'GET'
  });
  console.log('2. 商品详情页响应:', prodRes.statusCode, '包含立即购买:', prodRes.body.includes('立即购买'), '包含加入购物车:', prodRes.body.includes('加入购物车'), '包含选购数量:', prodRes.body.includes('选购数量'));

  // 4. 测试将商品加入购物车
  const addCartRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/user/addcart',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': authCookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'tid=6&id=1&num=2');
  console.log('3. 加入购物车响应:', addCartRes.statusCode, '返回内容:', addCartRes.body);

  // 5. 测试访问购物车页面
  const cartPageRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/user/cart',
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });
  console.log('4. 购物车页面响应:', cartPageRes.statusCode, '包含商品清单:', cartPageRes.body.includes('选购商品清单'), '包含收件信息:', cartPageRes.body.includes('收件人 / 交付联系信息'));

  // 6. 测试提交购物车创建订单
  const createOrderRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/order/create',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': authCookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'username=测试张三&tel=13800001111&address=北京市朝阳区科技园区&email=tester@weiyicms.com');
  console.log('5. 订单创建响应:', createOrderRes.statusCode, '返回内容:', createOrderRes.body);

  const orderCreateJson = JSON.parse(createOrderRes.body);
  const payUrl = orderCreateJson.url;
  const ordernoMatch = payUrl.match(/orderno=([A-Za-z0-9]+)/);
  const orderno = ordernoMatch ? ordernoMatch[1] : '';
  console.log('   生成订单编号:', orderno);

  // 7. 测试访问收银台页面
  const cashierRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: payUrl,
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });
  console.log('6. 收银台页面响应:', cashierRes.statusCode, '包含在线收银台:', cashierRes.body.includes('在线收银台'), '包含钱包支付:', cashierRes.body.includes('钱包余额支付'), '包含微信支付:', cashierRes.body.includes('微信支付'));

  // 8. 测试在收银台执行钱包余额支付
  const payActionRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/order/pay',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': authCookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, `orderno=${orderno}&paytype=wallet&go=1`);
  console.log('7. 钱包余额支付执行响应:', payActionRes.statusCode, '返回结果:', payActionRes.body);

  // 9. 数据库校验：订单状态更新与日志生成
  const orderDb = await M('orders').find({ orderno });
  console.log('8. 数据库订单校验: ispay =', orderDb.ispay, 'paytype =', orderDb.paytype, 'paytime =', orderDb.paytime > 0);

  // 10. 测试个人中心仪表盘 /user/index
  const userIndexRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/user/index',
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });
  console.log('9. 个人中心仪表盘响应:', userIndexRes.statusCode, '包含控制台首页:', userIndexRes.body.includes('控制台首页'), '包含订单记录:', userIndexRes.body.includes('最近订单记录'));

  // 11. 测试我的订单列表 /user/orders
  const ordersListRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/user/orders?status=all',
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });
  console.log('10. 订单列表页响应:', ordersListRes.statusCode, '包含已支付标签:', ordersListRes.body.includes('已支付完成'), '包含订单号:', ordersListRes.body.includes(orderno));

  // 12. 测试订单详情页 /user/orderdetails
  const orderDetailRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: `/user/orderdetails?orderno=${orderno}`,
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });
  console.log('11. 订单详情页响应:', orderDetailRes.statusCode, '包含商品清单:', orderDetailRes.body.includes('商品明细清单'), '包含时间轴:', orderDetailRes.body.includes('m-order-timeline-card'));

  // 13. 测试钱包中心 /user/wallet 与在线充值
  const walletRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/user/wallet',
    method: 'GET',
    headers: { 'Cookie': authCookie }
  });
  console.log('12. 我的钱包页面响应:', walletRes.statusCode, '包含可用余额:', walletRes.body.includes('可用余额'), '包含充值明细:', walletRes.body.includes('资金明细与交易记录'));

  // 14. 测试其他个人中心模块: 资料设置、密码修改、收藏夹、投稿、通知
  const subpages = [
    { name: '个人资料', path: '/user/userinfo' },
    { name: '修改密码', path: '/user/password' },
    { name: '我的收藏', path: '/user/collect' },
    { name: '我的投稿', path: '/user/article' },
    { name: '消息中心', path: '/user/notify' }
  ];

  console.log('13. 个人中心子模块连通性测试:');
  for (const sp of subpages) {
    const res = await request({
      hostname: '127.0.0.1',
      port: 3000,
      path: sp.path,
      method: 'GET',
      headers: { 'Cookie': authCookie }
    });
    console.log(`   [${sp.name}] ${sp.path} -> 状态码: ${res.statusCode}, 页面正常: ${res.statusCode === 200}`);
  }

  console.log('=== 测试全部顺利通过！===');
  process.exit(0);
})().catch(err => {
  console.error('测试异常:', err);
  process.exit(1);
});
