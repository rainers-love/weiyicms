const fs = require('fs');

let classtypeCode = fs.readFileSync('./app/admin/controllers/classtype.js', 'utf8');

const oldAct = `  // 10. 异步获取下级/子级栏目树结构 HTML
  if (act === 'getchildren') {
    const id = ctrl.frparam('id', 6, 0);
    const lists = await M('classtype').findAll({ pid: id }, 'orders desc,id asc');
    const classtypedata = funcs.classTypeDataSync();
    ctrl.assign({
      lists: lists || [],
      classtypedata: classtypedata || {},
      tids: ctrl.session.admin?.tids || ''
    });
    return ctrl.display('getchildren');
  }`;

const newAct = `  // 10. 异步获取下级/子级栏目树结构 HTML
  if (act === 'getchildren') {
    const id = ctrl.frparam('id', 6, 0);
    const lists = await M('classtype').findAll({ pid: id }, 'orders desc,id asc');
    const classtypedata = funcs.classTypeDataSync() || {};
    const parent = classtypedata[id] || (await M('classtype').find({ id })) || {};
    const parentLevel = Number(parent.level || (parent.pid == 0 ? 0 : 1));

    for (const item of (lists || [])) {
      const cached = classtypedata[item.id];
      item.level = (cached && cached.level != null) ? cached.level : (parentLevel + 1);
      // Ensure haschild is accurately set
      if (cached && cached.haschild !== undefined) {
        item.haschild = cached.haschild;
      } else {
        const childCount = await M('classtype').getCount({ pid: item.id });
        item.haschild = childCount > 0 ? 1 : 0;
      }
    }

    ctrl.assign({
      lists: lists || [],
      classtypedata: classtypedata || {},
      tids: ctrl.session.admin?.tids || ''
    });
    return ctrl.display('getchildren');
  }`;

classtypeCode = classtypeCode.replace(oldAct, newAct);
fs.writeFileSync('./app/admin/controllers/classtype.js', classtypeCode, 'utf8');
console.log('classtype.js updated for getchildren level and haschild');
