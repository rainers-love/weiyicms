/**
 * MoldsController 模型管理
 */
const { M } = require('../../../core/db');
const funcs = require('../../../conf/functions');

async function handle(req, res, { ctrl, action }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();

  if (act === 'index') {
    const lists = await M('molds').findAll(null, 'id asc');
    ctrl.assign({ lists, sum: lists.length, pages: '' });
    return ctrl.display('molds-list');
  }

  if (act === 'addmolds') {
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const name = ctrl.frparam('name', 1, '');
      const biaoshi = ctrl.frparam('biaoshi', 1, '').toLowerCase();
      if (!name || !biaoshi) return ctrl.JsonReturn({ code: 1, msg: '模型名称与标识不能为空！' });
      await M('molds').add({
        name,
        biaoshi,
        sys: 0,
        isopen: ctrl.frparam('isopen', 6, 1),
        isclasstype: ctrl.frparam('isclasstype', 6, 1),
        ismust: ctrl.frparam('ismust', 6, 1),
        list_html: ctrl.frparam('list_html', 1, 'list.html'),
        details_html: ctrl.frparam('details_html', 1, 'details.html')
      });
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: '添加成功！' });
    }
    return ctrl.display('molds-add');
  }

  if (act === 'editmolds') {
    const id = ctrl.frparam('id', 6, 0);
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      await M('molds').update(
        { id },
        {
          name: ctrl.frparam('name', 1, ''),
          isopen: ctrl.frparam('isopen', 6, 1),
          isclasstype: ctrl.frparam('isclasstype', 6, 1),
          ismust: ctrl.frparam('ismust', 6, 1),
          list_html: ctrl.frparam('list_html', 1, 'list.html'),
          details_html: ctrl.frparam('details_html', 1, 'details.html')
        }
      );
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: '修改成功！' });
    }
    const data = await M('molds').find({ id });
    ctrl.assign('data', data || {});
    return ctrl.display('molds-edit');
  }
}

module.exports = {
  handle
};
