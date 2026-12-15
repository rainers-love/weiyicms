const fs = require('fs');
const file = 'h:/pro/jizhi/jizhicms/weiyicms/app/admin/router.js';
let content = fs.readFileSync(file, 'utf8');

// 1. MoldsController deletemolds
if (!content.includes("if (act === 'deletemolds')")) {
  const deleteMoldsCode = `
      if (act === 'deletemolds') {
        const id = ctrl.frparam('id', 6, 0);
        const mold = await M('molds').find({ id });
        if (!mold) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('模型不存在！') });
        if (Number(mold.sys) === 1) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('系统内置模型不可删除！') });

        await M('fields').delete({ molds: mold.biaoshi });
        await M('molds').delete({ id });
        try {
          await M().runSql(\`DROP TABLE IF EXISTS \\\`\${config.db.prefix}\${mold.biaoshi}\\\`\`);
        } catch(e) {}
        Model.clearColumnCache();
        await funcs.refreshRuntimeStore(true);
        return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('模型删除成功！') });
      }
`;
  content = content.replace("ctrl.assign('data', data || {});\n        return ctrl.display('molds-edit');\n      }", "ctrl.assign('data', data || {});\n        return ctrl.display('molds-edit');\n      }\n" + deleteMoldsCode);
}

// 2. SysController systypestatus, addctype, editctype, setfield, viewcache
if (!content.includes("if (act === 'systypestatus')")) {
  const sysConfigActions = `
      if (act === 'systypestatus') {
        const id = ctrl.frparam('id', 6, 0);
        const status = ctrl.frparam('status', 6, 1);
        await M('ctype').update({ id }, { isopen: status });
        await funcs.refreshRuntimeStore(true);
        return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('状态修改成功！') });
      }

      if (act === 'addctype') {
        if (ctrl.frparam('go') == 1 || req.method === 'POST') {
          const title = ctrl.frparam('title', 1, '');
          const actionName = ctrl.frparam('action', 1, '');
          if (!title || !actionName) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('分组名称与标识不能为空！') });
          await M('ctype').add({
            title,
            action: actionName,
            sys: 0,
            isopen: ctrl.frparam('isopen', 6, 1)
          });
          await funcs.refreshRuntimeStore(true);
          return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('添加成功！') });
        }
        return ctrl.display('systype-add');
      }

      if (act === 'editctype') {
        const id = ctrl.frparam('id', 6, 0);
        if (ctrl.frparam('go') == 1 || req.method === 'POST') {
          await M('ctype').update({ id }, {
            title: ctrl.frparam('title', 1, ''),
            action: ctrl.frparam('action', 1, ''),
            isopen: ctrl.frparam('isopen', 6, 1)
          });
          await funcs.refreshRuntimeStore(true);
          return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('修改成功！') });
        }
        const data = await M('ctype').find({ id });
        ctrl.assign('data', data || {});
        return ctrl.display('systype-edit');
      }

      if (act === 'setfield') {
        const field = ctrl.frparam('field', 1, '');
        const val = ctrl.frparam('data', 1, '');
        if (field) {
          await M('sysconfig').update({ field }, { data: val });
          await funcs.refreshRuntimeStore(true);
        }
        return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('配置更新成功！') });
      }

      if (act === 'viewcache') {
        return ctrl.JsonReturn({ code: 0, status: 1, data: '', msg: funcs.JZLANG('成功') });
      }
`;
  content = content.replace("if (act === 'delcache') {", sysConfigActions + "\n      if (act === 'delcache') {");
}

fs.writeFileSync(file, content, 'utf8');
console.log('Successfully patched all remaining admin actions');
