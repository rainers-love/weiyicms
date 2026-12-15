const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const config = require('../conf/config');
const { M } = require('../core/db');

function delay(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function requestHttp(options, postData) {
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
  const artifactDir = 'C:\\Users\\ZFC\\.gemini\\antigravity\\brain\\c9671279-44b6-47db-8540-0b5c42cdf7f5';
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const tempProfile = 'C:\\Users\\ZFC\\AppData\Local\\Temp\\edgetemp_cdp';

  // 1. 登录并获取会员 Cookie
  const vercodeRes = await requestHttp({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/common/vercode',
    method: 'GET'
  });
  const cookie = vercodeRes.headers['set-cookie']?.[0]?.split(';')?.[0] || '';
  const sid = cookie.split('=')[1];
  const sub = sid.slice(0, 2).padEnd(2, '0');
  const sess = JSON.parse(fs.readFileSync(path.join(config.paths.cache, 'tmp', sub, `sess_${sid}.json`), 'utf8'));
  const vercode = sess.data.login_vercode || sess.data.frcode || '';

  const loginRes = await requestHttp({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/login',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, `username=tester_vip&password=Pass123456&vercode=${vercode}`);

  let authCookieVal = sid;
  for (const sc of (loginRes.headers['set-cookie'] || [])) {
    if (sc.startsWith('WEIYISESSID=')) {
      authCookieVal = sc.split(';')[0].replace('WEIYISESSID=', '');
    }
  }
  console.log('获取已登录会员 SID:', authCookieVal);

  // 2. 启动 Headless Edge 带调试端口
  const port = 9333;
  const edgeProc = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tempProfile}`,
    '--disable-gpu',
    '--window-size=1440,1080',
    'about:blank'
  ]);

  await delay(2000);

  // 3. 获取 CDP WebSocket URL
  const versionRes = await fetch(`http://127.0.0.1:${port}/json/version`);
  const versionData = await versionRes.json();
  const wsUrl = versionData.webSocketDebuggerUrl;
  console.log('连接 CDP:', wsUrl);

  const ws = new WebSocket(wsUrl);
  let msgId = 1;
  const pending = new Map();

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    }
  };

  await new Promise(r => ws.onopen = r);

  function sendCmd(method, params = {}) {
    return new Promise((resolve) => {
      const id = msgId++;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  // 4. 创建新 Target / 页面
  const targetRes = await sendCmd('Target.createTarget', { url: 'about:blank' });
  const targetId = targetRes.result.targetId;
  const attachRes = await sendCmd('Target.attachToTarget', { targetId, flatten: true });
  const sessionId = attachRes.result.sessionId;

  function sendSessionCmd(method, params = {}) {
    return new Promise((resolve) => {
      const id = msgId++;
      pending.set(id, (res) => resolve(res.result));
      ws.send(JSON.stringify({ id, sessionId, method, params }));
    });
  }

  await sendSessionCmd('Network.enable');
  await sendSessionCmd('Network.setCacheDisabled', { cacheDisabled: true });
  await sendSessionCmd('Page.enable');

  // 设置会话 Cookie
  await sendSessionCmd('Network.setCookie', {
    name: 'WEIYISESSID',
    value: authCookieVal,
    domain: '127.0.0.1',
    path: '/'
  });

  // 3.5 先往购物车加入一件商品，以便截图展示真实的购物车清单
  await requestHttp({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/user/addcart',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': `WEIYISESSID=${authCookieVal}`,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'tid=6&id=1&num=2');

  // 创建一个测试订单以便截取收银台和订单详情页
  const orderRes = await requestHttp({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/order/create',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': `WEIYISESSID=${authCookieVal}`,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'username=测试客户&tel=13800138000&address=上海市浦东新区张江高科科技园&email=vip@weiyicms.com');
  const orderData = JSON.parse(orderRes.body);
  const payUrl = orderData.url || '/user/orders';
  const orderno = payUrl.match(/orderno=([A-Za-z0-9]+)/)?.[1] || '';

  // 再次加车一件以保持购物车有数据展示
  await requestHttp({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/user/addcart',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': `WEIYISESSID=${authCookieVal}`,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'tid=6&id=1&num=1');

  const targets = [
    { name: '01_home.png', url: 'http://127.0.0.1:3000/', wait: 1200 },
    { name: '02_product_details.png', url: 'http://127.0.0.1:3000/free/1.html', wait: 1200 },
    { name: '03_user_dashboard.png', url: 'http://127.0.0.1:3000/user/index', wait: 1200 },
    { name: '04_user_orders.png', url: 'http://127.0.0.1:3000/user/orders', wait: 1200 },
    { name: '05_user_wallet.png', url: 'http://127.0.0.1:3000/user/wallet', wait: 1200 },
    { name: '06_user_cart.png', url: 'http://127.0.0.1:3000/user/cart', wait: 1200 },
    { name: '07_order_cashier.png', url: `http://127.0.0.1:3000${payUrl}`, wait: 1200 },
    { name: '08_order_details.png', url: `http://127.0.0.1:3000/user/orderdetails?orderno=${orderno}`, wait: 1200 }
  ];

  for (const t of targets) {
    console.log(`正在抓取页面: ${t.url} ...`);
    await sendSessionCmd('Page.navigate', { url: t.url });
    await delay(t.wait);
    const shotRes = await sendSessionCmd('Page.captureScreenshot', { format: 'png' });
    if (shotRes?.data) {
      const filePath = path.join(artifactDir, t.name);
      fs.writeFileSync(filePath, Buffer.from(shotRes.data, 'base64'));
      console.log(`已成功保存截图: ${t.name}`);
    }
  }

  ws.close();
  edgeProc.kill();
  console.log('所有页面截图抓取完毕！');
  process.exit(0);
})().catch(err => {
  console.error('抓取失败:', err);
  process.exit(1);
});
