const fs = require('fs');

let sysCode = fs.readFileSync('./app/admin/controllers/sys.js', 'utf8');

const oldBlockRegex = /if \(act === 'index'\)[\s\S]*?if \(act === 'custom_del'\)[\s\S]*?return ctrl\.JsonReturn\(\{ code: 0, status: 1, msg: funcs\.JZLANG\('删除成功！'\) \};\s*\n\s*\}/;

const newBlock = `  // 1. 系统设置保存与首页
  if (act === 'index' || act === 'save') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const allParams = ctrl.frparam();

      // 删除配置栏目
      if (ctrl.frparam('deltype') == 1) {
        const ctypeId = ctrl.frparam('ctype', 6, 0);
        if (ctypeId) {
          const hasConfig = await M('sysconfig').find({ typeid: ctypeId });
          if (hasConfig) {
            return ctrl.JsonReturn({ code: 1, status: 0, msg: funcs.JZLANG('配置栏下有自定义配置，无法删除配置栏！') });
          }
          await M('ctype').delete({ id: ctypeId });
          clearCache();
          await funcs.refreshRuntimeStore(true);
          return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('删除配置栏成功！') });
        }
      }

      // 新增自定义配置项
      if (ctrl.frparam('custom_title', 1) && ctrl.frparam('custom_type')) {
        const customTitle = ctrl.frparam('custom_title', 1);
        const customType = ctrl.frparam('custom_type', 6, 2);
        const customTips = ctrl.frparam('custom_tips', 1, '');
        const customCtype = ctrl.frparam('custom_ctype', 6, 1);
        const customConfig = (ctrl.frparam('custom_config', 1, '')).replace(/，/g, ',');
        let customField = ctrl.frparam('custom_fields', 1, '').trim();
        if (!customField) {
          const count = await M('sysconfig').getCount();
          customField = 'custom_' + (count + 1);
        }
        const exists = await M('sysconfig').find({ field: customField });
        if (!exists) {
          await M('sysconfig').add({
            title: customTitle,
            field: customField,
            data: '',
            tip: customTips,
            type: customType,
            typeid: customCtype,
            orders: 0,
            sys: 0,
            config: customConfig
          });
        }
      }

      // 批量更新系统配置项
      const sysRows = await M('sysconfig').findAll();
      for (const row of sysRows) {
        if (row.field && allParams[row.field] !== undefined) {
          const val = Array.isArray(allParams[row.field])
            ? allParams[row.field].join(',')
            : String(allParams[row.field]);
          if (val !== String(row.data ?? '')) {
            await M('sysconfig').update({ id: row.id }, { data: val });
          }
        }
      }

      // 排序更新
      if (allParams.orders && typeof allParams.orders === 'object') {
        for (const [fld, ord] of Object.entries(allParams.orders)) {
          await M('sysconfig').update({ field: fld }, { orders: parseInt(ord, 10) || 0 });
        }
      }

      clearCache();
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('配置保存成功！') });
    }

    const lists = await M('ctype').findAll(null, 'id asc');
    ctrl.assign({
      lists,
      admin: currentAdmin
    });
    return ctrl.display('sys');
  }

  // 2. 独立分类配置（基本配置、高级配置、搜索配置等）
  if (act === 'ctype') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const allParams = ctrl.frparam();
      const sysRows = await M('sysconfig').findAll();
      for (const row of sysRows) {
        if (row.field && allParams[row.field] !== undefined) {
          const val = Array.isArray(allParams[row.field])
            ? allParams[row.field].join(',')
            : String(allParams[row.field]);
          if (val !== String(row.data ?? '')) {
            await M('sysconfig').update({ id: row.id }, { data: val });
          }
        }
      }
      clearCache();
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('配置保存成功！') });
    }

    const typeAction = ctrl.frparam('type', 1, 'base');
    let ctypedata = await M('ctype').find({ action: typeAction });
    if (!ctypedata) {
      ctypedata = (await M('ctype').find({ id: typeAction })) || (await M('ctype').find({ id: 1 }));
    }
    ctrl.assign({
      ctypedata: ctypedata || { title: '系统设置', id: 1 },
      admin: currentAdmin
    });
    return ctrl.display('ctype');
  }

  // 3. 修改配置字段属性
  if (act === 'setfield') {
    const id = ctrl.frparam('id', 6, 0);
    const field = ctrl.frparam('field', 1, '').trim();
    const title = ctrl.frparam('title', 1, '').trim();
    const type = ctrl.frparam('type', 6, 2);
    const typeid = ctrl.frparam('typeid', 6, 1);
    if (!id || !field || !title) {
      return ctrl.JsonReturn({ code: 1, status: 0, msg: funcs.JZLANG('参数错误！') });
    }
    const safeField = field.replace(/'/g, "\\\\'");
    const exists = await M('sysconfig').find(\`id != \${id} AND field = '\${safeField}'\`);
    if (exists) {
      return ctrl.JsonReturn({ code: 1, status: 0, msg: funcs.JZLANG('配置字段已存在！') });
    }
    await M('sysconfig').update({ id }, {
      field,
      title,
      tip: ctrl.frparam('tip', 1, ''),
      orders: ctrl.frparam('orders', 6, 0),
      type,
      config: (ctrl.frparam('config', 1, '')).replace(/，/g, ','),
      typeid
    });
    clearCache();
    await funcs.refreshRuntimeStore(true);
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('操作成功！') });
  }

  // 4. 删除自定义配置
  if (act === 'custom_del') {
    const field = ctrl.frparam('field', 1, '');
    if (field) {
      await M('sysconfig').delete({ field, sys: 0 });
      clearCache();
      await funcs.refreshRuntimeStore(true);
    }
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('删除成功！') });
  }`;

sysCode = sysCode.replace(oldBlockRegex, newBlock);
fs.writeFileSync('./app/admin/controllers/sys.js', sysCode, 'utf8');
console.log('app/admin/controllers/sys.js upgraded successfully');
