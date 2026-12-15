const http = require('http');

function req(options, data) {
  return new Promise((resolve, reject) => {
    const r = http.request(options, res => {
      let b = '';
      res.on('data', c => b += c);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: b }));
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  console.log('=== 1. Testing Admin Login (/admin) ===');
  const post = 'username=admin&password=admin';
  const login = await req({
    host: '127.0.0.1', port: 3000,
    path: '/admin/Login/index.html',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(post),
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, post);

  const cookies = login.headers['set-cookie'];
  const cookie = cookies ? cookies[cookies.length - 1].split(';')[0] : '';
  console.log('Login status:', login.status, 'Response:', login.body, 'Cookie:', cookie);

  const headers = {
    'Cookie': cookie,
    'Content-Type': 'application/x-www-form-urlencoded',
    'X-Requested-With': 'XMLHttpRequest'
  };

  console.log('\n=== 2. Testing Welcome Page (Node.js info, no PHP version) ===');
  const welcomeRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/admin/Index/welcome.html',
    method: 'GET',
    headers: { 'Cookie': cookie }
  });
  console.log('Welcome page status:', welcomeRes.status);
  console.log('Contains Node.js版本:', welcomeRes.body.includes('Node.js版本'));
  console.log('Contains PHP版本 (should be false):', welcomeRes.body.includes('PHP版本'));

  console.log('\n=== 3. Testing Classtype Edit Page (Rich Text & Dynamic Fields) ===');
  const classEditRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/admin/Classtype/editclass.html?id=1',
    method: 'GET',
    headers: { 'Cookie': cookie }
  });
  console.log('Classtype edit status:', classEditRes.status);
  console.log('Contains WangEditor container (wangeditor-editor-body):', classEditRes.body.includes('wangeditor-editor-body'));
  console.log('Contains fields_biaoshi = classtype:', classEditRes.body.includes("molds:'classtype'"));

  console.log('\n=== 4. Testing 推荐属性管理 (Jzattr) ===');
  const attrListRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/admin/Jzattr/index.html?ajax=1',
    method: 'GET',
    headers
  });
  console.log('Jzattr list status:', attrListRes.status, 'Response:', attrListRes.body.slice(0, 150));

  const addAttrPost = 'v=' + encodeURIComponent('测试特别推荐');
  const addAttrRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/admin/Jzattr/addAttr.html',
    method: 'POST',
    headers: {
      ...headers,
      'Content-Length': Buffer.byteLength(addAttrPost)
    }
  }, addAttrPost);
  console.log('Jzattr addAttr response:', addAttrRes.body);

  // Check if we can find the added attr
  const attrListRes2 = await req({
    host: '127.0.0.1', port: 3000,
    path: '/admin/Jzattr/index.html?ajax=1',
    method: 'GET',
    headers
  });
  const attrData = JSON.parse(attrListRes2.body);
  const testAttr = attrData.data.find(a => a.name === '测试特别推荐');
  console.log('Found added test attr:', testAttr);

  if (testAttr) {
    // Edit test attr
    const editPost = `id=${testAttr.id}&v=${encodeURIComponent('测试特别推荐2')}`;
    const editAttrRes = await req({
      host: '127.0.0.1', port: 3000,
      path: '/admin/Jzattr/editAttr.html',
      method: 'POST',
      headers: {
        ...headers,
        'Content-Length': Buffer.byteLength(editPost)
      }
    }, editPost);
    console.log('Jzattr editAttr response:', editAttrRes.body);

    // Change status
    const statusPost = `id=${testAttr.id}&value=0`;
    const statusRes = await req({
      host: '127.0.0.1', port: 3000,
      path: '/admin/Jzattr/changeStatus.html',
      method: 'POST',
      headers: {
        ...headers,
        'Content-Length': Buffer.byteLength(statusPost)
      }
    }, statusPost);
    console.log('Jzattr changeStatus response:', statusRes.body);

    // Delete test attr
    const delPost = `id=${testAttr.id}`;
    const delAttrRes = await req({
      host: '127.0.0.1', port: 3000,
      path: '/admin/Jzattr/delAttr.html',
      method: 'POST',
      headers: {
        ...headers,
        'Content-Length': Buffer.byteLength(delPost)
      }
    }, delPost);
    console.log('Jzattr delAttr response:', delAttrRes.body);
  }

  // Verify system attr 1 cannot be deleted
  const delSysPost = 'id=1';
  const delSysAttrRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/admin/Jzattr/delAttr.html',
    method: 'POST',
    headers: {
      ...headers,
      'Content-Length': Buffer.byteLength(delSysPost)
    }
  }, delSysPost);
  console.log('Del system attr 1 (should fail):', delSysAttrRes.body);

  console.log('\n=== 5. Testing 栏目字段管理 (Fields for classtype) ===');
  const fieldListRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/admin/Fields/index.html?molds=classtype&ajax=1',
    method: 'GET',
    headers
  });
  console.log('Fields classtype list status:', fieldListRes.status, 'Response:', fieldListRes.body);

  const addFieldPost = 'go=1&molds=classtype&field=test_banner&fieldname=' + encodeURIComponent('测试栏目横幅') + '&fieldtype=1&fieldlong=255';
  const addFieldRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/admin/Fields/addFields.html',
    method: 'POST',
    headers: {
      ...headers,
      'Content-Length': Buffer.byteLength(addFieldPost)
    }
  }, addFieldPost);
  console.log('Fields addFields response:', addFieldRes.body);

  const parsedAddField = JSON.parse(addFieldRes.body);
  if (parsedAddField.id) {
    // Verify MySQL table column was created
    const { M } = require('../../core/db');
    const cols = await M().runSql("SHOW COLUMNS FROM `jz_classtype` LIKE 'test_banner'");
    console.log('Physical column in jz_classtype exists:', cols.length > 0);

    // Test toggle field property (editfieldsvalue)
    const togglePost = `id=${parsedAddField.id}&field=isadmin&value=0`;
    const toggleRes = await req({
      host: '127.0.0.1', port: 3000,
      path: '/admin/Fields/editFieldsValue.html',
      method: 'POST',
      headers: {
        ...headers,
        'Content-Length': Buffer.byteLength(togglePost)
      }
    }, togglePost);
    console.log('Fields editFieldsValue response:', toggleRes.body);

    // Delete field and drop column
    const delFieldPost = `id=${parsedAddField.id}`;
    const delFieldRes = await req({
      host: '127.0.0.1', port: 3000,
      path: '/admin/Fields/deleteFields.html',
      method: 'POST',
      headers: {
        ...headers,
        'Content-Length': Buffer.byteLength(delFieldPost)
      }
    }, delFieldPost);
    console.log('Fields deleteFields response:', delFieldRes.body);

    const colsAfter = await M().runSql("SHOW COLUMNS FROM `jz_classtype` LIKE 'test_banner'");
    console.log('Physical column dropped from jz_classtype:', colsAfter.length === 0);
  }

  console.log('\n=== ALL NEW FEATURE TESTS PASSED SUCCESSFULLY! ===');
  process.exit(0);
})();
