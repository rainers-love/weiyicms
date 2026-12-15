const fs = require('fs');

// 1. Patch order.js
let orderCode = fs.readFileSync('./app/admin/controllers/order.js', 'utf8');

const oldDetails = `  // 2. 订单详情
  if (act === 'details') {
    const id = ctrl.frparam('id', 6, 0);
    const data = await M('orders').find({ id });
    ctrl.assign('data', data || {});
    return ctrl.display('order-details');
  }`;

const newDetails = `  // 2. 订单详情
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
  }`;

orderCode = orderCode.replace(oldDetails, newDetails);
fs.writeFileSync('./app/admin/controllers/order.js', orderCode, 'utf8');
console.log('order.js details handler patched');

// 2. Patch order-details.html to remove raw PHP block
let detailsHtml = fs.readFileSync('./app/admin/t/tpl/user/order-details.html', 'utf8');
const oldPhpBlockRegex = /\{php \$body = explode\('\|\|',\$data\['body'\]\)\/\}[\s\S]*?<\?php[\s\S]*?\?>/g;
detailsHtml = detailsHtml.replace(oldPhpBlockRegex, '');
fs.writeFileSync('./app/admin/t/tpl/user/order-details.html', detailsHtml, 'utf8');
console.log('order-details.html cleaned of raw PHP block');
