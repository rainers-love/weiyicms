const http = require('http');

async function testAdminClasstype() {
  const { M } = require('../../core/db');
  const admin = await M('level').find({ id: 1 });
  console.log('Admin found:', admin.name, 'id:', admin.id);

  const BaseController = require('../../core/controller');
  const classtypeCtrl = require('../../app/admin/controllers/classtype');
  
  let output = '';
  const mockReq = {
    method: 'POST',
    session: { admin: { ...admin, isadmin: 1 } },
    headers: { 'x-requested-with': 'XMLHttpRequest' },
    body: { id: 1 },
    query: {},
    params: {},
    originalUrl: '/manage/Classtype/getchildren'
  };
  const mockRes = {
    type(t) { return this; },
    status(s) { return this; },
    setHeader() {},
    send(data) { output = data; },
    json(data) { output = JSON.stringify(data); }
  };
  const ctrl = new BaseController(mockReq, mockRes, { isAdmin: true, controller: 'Classtype', action: 'getchildren' });
  
  await classtypeCtrl.handle(mockReq, mockRes, { ctrl, action: 'getchildren' });
  console.log('getchildren output length:', output.length);
  console.log('Contains cate-child-row:', output.includes('cate-child-row'));
  console.log('Contains cate-badge-child:', output.includes('cate-badge-child'));
  console.log('Contains 免费模板 (child of 1):', output.includes('免费模板'));
  console.log('Contains 商业模板 (child of 1):', output.includes('商业模板'));
  console.log('Contains toggleChildren:', output.includes('toggleChildren'));
  console.log('Preview snippet:\n', output.substring(0, 500));

  process.exit();
}

testAdminClasstype().catch(console.error);
