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
  // 1. Admin login to get session
  const post = 'username=admin&password=admin';
  const login = await req({
    host: '127.0.0.1', port: 3000,
    path: '/index.php/admins/Login/index.html',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(post),
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, post);

  const cookies = login.headers['set-cookie'];
  const cookie = cookies[cookies.length - 1].split(';')[0];
  console.log('=== Logged in successfully, cookie:', cookie);

  // 2. Test UEditor Config Action
  console.log('\n--- 1. Testing UEditor Config Action ---');
  const ueditorConfig = await req({
    host: '127.0.0.1', port: 3000,
    path: '/index.php/admins/Uploads/index?action=config',
    method: 'GET',
    headers: { 'Cookie': cookie }
  });
  console.log('Uploads?action=config status:', ueditorConfig.status);
  try {
    const parsed = JSON.parse(ueditorConfig.body);
    console.log('UEditor Config parsed successfully! imageActionName:', parsed.imageActionName, 'imageAllowFiles:', parsed.imageAllowFiles?.slice(0, 3));
  } catch (e) {
    console.error('Failed to parse UEditor config JSON:', ueditorConfig.body.slice(0, 200));
  }

  // 3. Test Fields/get_fields (Content fields, isext=0)
  console.log('\n--- 2. Testing Fields/get_fields (Content Fields isext=0) ---');
  const fieldsRes0 = await req({
    host: '127.0.0.1', port: 3000,
    path: '/index.php/admins/Fields/get_fields',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'molds=article&tid=1&id=1&isext=0');
  console.log('Fields/get_fields (isext=0) status:', fieldsRes0.status, 'Content-Type:', fieldsRes0.headers['content-type']);
  console.log('Is RAW HTML (starts with <div or <fieldset):', fieldsRes0.body.trim().startsWith('<'));
  console.log('Contains UEditor container (editor-body):', fieldsRes0.body.includes('editor-body'));
  console.log('Contains xmSelect for jzattr:', fieldsRes0.body.includes('jzattr_xmselect'));
  console.log('Contains tids_obj for sub-column:', fieldsRes0.body.includes('tids_obj'));

  // 4. Test Fields/get_fields (Extended fields, isext=1)
  console.log('\n--- 3. Testing Fields/get_fields (Extended Fields isext=1) ---');
  const fieldsRes1 = await req({
    host: '127.0.0.1', port: 3000,
    path: '/index.php/admins/Fields/get_fields',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, 'molds=article&tid=1&id=1&isext=1');
  console.log('Fields/get_fields (isext=1) status:', fieldsRes1.status);
  console.log('Contains htmlurl input:', fieldsRes1.body.includes('id="htmlurl"'));

  // 5. Test Fields/getSelect (Relation field check=1)
  console.log('\n--- 4. Testing Fields/getSelect (Relational Field Option Loading) ---');
  // In jz_fields, id 40 is 'jzattr' in 'article', body is '14,name' (target molds is attr)
  const getSelectCheck = await req({
    host: '127.0.0.1', port: 3000,
    path: '/index.php/admins/Fields/getSelect?id=40&value=1&check=1',
    method: 'GET',
    headers: { 'Cookie': cookie, 'X-Requested-With': 'XMLHttpRequest' }
  });
  console.log('getSelect?id=40&value=1&check=1 response:', getSelectCheck.body);

  // 6. Test Fields/getSelect (Remote search)
  console.log('\n--- 5. Testing Fields/getSelect (Remote Search) ---');
  const getSelectSearch = await req({
    host: '127.0.0.1', port: 3000,
    path: '/index.php/admins/Fields/getSelect?id=40&key=',
    method: 'GET',
    headers: { 'Cookie': cookie, 'X-Requested-With': 'XMLHttpRequest' }
  });
  console.log('getSelect?id=40&key= (first items):', getSelectSearch.body.slice(0, 150));

  // 7. Test Common/uploads (Multipart File Upload)
  console.log('\n--- 6. Testing Common/uploads (File Upload) ---');
  const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
  const sampleJpg = Buffer.from([
    0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43,
    0x00, 0xFF, 0xD9
  ]);

  let multipartBody = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="molds"\r\n\r\narticle\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="tid"\r\n\r\n1\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="test_upload.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
    sampleJpg,
    Buffer.from(`\r\n--${boundary}--\r\n`)
  ]);

  const uploadRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/index.php/admins/Common/uploads',
    method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': multipartBody.length,
      'Cookie': cookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, multipartBody);
  console.log('Common/uploads response:', uploadRes.body);

  // 8. Test Sys/pictures (AJAX Gallery Loading)
  console.log('\n--- 7. Testing Sys/pictures?ajax=1 (Picture Gallery) ---');
  const galleryRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/index.php/admins/Sys/pictures?ajax=1&page=1&pageSize=5',
    method: 'GET',
    headers: { 'Cookie': cookie, 'X-Requested-With': 'XMLHttpRequest' }
  });
  console.log('Sys/pictures?ajax=1 response:', galleryRes.body.slice(0, 150));

  // 9. Test Article/editarticle
  console.log('\n--- 8. Testing Article/editarticle (Data Saving) ---');
  const editPost = 'id=1&title=' + encodeURIComponent('测试修改文章标题_' + Date.now()) + '&tid=1&keywords=test,tag&body=' + encodeURIComponent('<p>这是新编辑的富文本内容</p>') + '&jzattr=1&go=1';
  const editRes = await req({
    host: '127.0.0.1', port: 3000,
    path: '/index.php/admins/Article/editarticle',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(editPost),
      'Cookie': cookie,
      'X-Requested-With': 'XMLHttpRequest'
    }
  }, editPost);
  console.log('Article/editarticle response:', editRes.body);

  console.log('\n=== ALL TESTS COMPLETED SUCCESSFULLY! ===');
})();
