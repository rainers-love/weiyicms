/**
 * FieldsController 自定义字段管理与联动接口
 */
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const BaseController = require('../../../core/controller');
const funcs = require('../../../conf/functions');

async function handle(req, res, { ctrl, action }) {
  await ctrl.initCommonVars();
  const act = (action || 'index').toLowerCase();

  if (act === 'fieldslist') {
    const molds = ctrl.frparam('molds', 1, 'article');
    if (ctrl.frparam('ajax')) {
      const rows = await M('fields').findAll({ molds }, 'islist desc, listorders desc');
      return ctrl.JsonReturn({ code: 0, count: rows.length, data: rows });
    }
    const moldObj = await M('molds').find({ biaoshi: molds });
    ctrl.assign({ molds: moldObj || { biaoshi: molds, name: molds } });
    return ctrl.display('fields-list-show');
  }

  if (act === 'get_fields') {
    const tid = ctrl.frparam('tid', 6, 0);
    const molds = ctrl.frparam('molds', 1, 'article');
    const id = ctrl.frparam('id', 6, 0);
    const isext = ctrl.frparam('isext', 6, 0);
    const html = await BaseController.renderFieldsHtml({ tid, molds, id, isext, isAdmin: true });
    return res.type('html').send(html);
  }

  if (act === 'getselect') {
    const id = ctrl.frparam('id', 6, 0);
    const fields = await M('fields').find({ id });
    if (!fields) {
      return ctrl.JsonReturn({ code: 1, msg: '未找到字段！' });
    }
    const body = String(fields.body || '').split(',');
    const field = (body[1] || 'name').toLowerCase();
    const ft = Number(fields.fieldtype);
    let targetMolds = '';
    if (ft === 13 || ft === 16) {
      targetMolds = await M('molds').getField({ id: Number(body[0]) }, 'biaoshi');
    } else if (ft === 20 || ft === 21) {
      const classtypedata = funcs.classTypeDataSync();
      const tid = Number(body[0]);
      targetMolds = classtypedata[tid]?.molds || 'article';
    }
    if (!targetMolds) {
      return ctrl.JsonReturn({ code: 1, msg: '关联绑定配置错误！' });
    }

    const isCheck = ctrl.frparam('check');
    const value = ctrl.frparam('value', 1, '');
    if (isCheck) {
      let lists = [];
      if (value) {
        if (ft === 13 || ft === 21) {
          lists = await M(targetMolds).findAll({ id: value });
        } else {
          const idArr = String(value).split(',').map(n => parseInt(n, 10)).filter(n => !isNaN(n) && n > 0);
          if (idArr.length) {
            lists = await M(targetMolds).findAll(`id IN (${idArr.join(',')})`);
          }
        }
      }
      const out = lists.map(r => ({
        value: r.id,
        name: r[field] !== undefined ? r[field] : (r.title || r.name || r.username || r.id),
        selected: true
      }));
      return ctrl.JsonReturn({ code: 0, data: out });
    }

    const key = ctrl.frparam('key', 1, '');
    let where = 'isshow=1';
    if (key) {
      where = `${field} LIKE '%${key.replace(/'/g, "\\'")}%' AND isshow=1`;
    }
    const lists = await M(targetMolds).findAll(where, 'id desc', null, key ? 50 : 20);
    const out = lists.map(r => ({
      value: r.id,
      name: r[field] !== undefined ? r[field] : (r.title || r.name || r.username || r.id)
    }));
    return ctrl.JsonReturn({ code: 0, data: out });
  }

  if (act === 'getliandong') {
    const id = ctrl.frparam('id', 6, 0);
    const fields = await M('fields').find({ id });
    if (!fields) return ctrl.JsonReturn({ code: 1, msg: '未找到字段！' });
    const body = String(fields.body || '').split(',');
    const key = ctrl.frparam('key', 1, '');
    const linkField = ctrl.frparam('field', 1, '');
    const fieldShow = (body[1] || 'name').toLowerCase();
    let targetMolds = '';
    if (Number(fields.fieldtype) === 13 || Number(fields.fieldtype) === 16) {
      targetMolds = await M('molds').getField({ id: Number(body[0]) }, 'biaoshi');
    } else {
      const classtypedata = funcs.classTypeDataSync();
      const tid = Number(body[0]);
      targetMolds = classtypedata[tid]?.molds || 'article';
    }
    if (!targetMolds) return ctrl.JsonReturn({ code: 1, msg: '关联绑定配置错误！' });
    const where = linkField && key ? `${linkField}='${key.replace(/'/g, "\\'")}'` : '1=1';
    const lists = await M(targetMolds).findAll(where, 'id desc', null, key ? 50 : 20);
    const out = lists.map(r => ({
      value: r.id,
      name: r[fieldShow] !== undefined ? r[fieldShow] : (r.title || r.name || r.id)
    }));
    return ctrl.JsonReturn({ code: 0, data: out });
  }

  if (act === 'index') {
    const molds = ctrl.frparam('molds', 1, 'article').toLowerCase();
    const moldsRow = (await M('molds').find({ biaoshi: molds })) || { biaoshi: molds, name: molds };
    const lists = await M('fields').findAll({ molds }, 'orders desc,id asc');

    if (ctrl.frparam('ajax')) {
      const typeNames = {
        1: '单行文本', 2: '多行文本', 3: '富文本', 4: '数字', 5: '单图片', 6: '多图片',
        7: '下拉选项', 8: '多选框', 9: '单文件', 10: '多文件', 11: '时间日期', 12: '单选按钮',
        13: '单选关联', 14: '金额数值', 15: '多行列表', 16: '多选关联', 18: '副栏目',
        19: 'TAG标签', 20: '绑定栏目多选', 21: '绑定栏目单选'
      };
      const ajaxData = lists.map((v) => ({
        ...v,
        isadmin: Number(v.isadmin) === 1 ? '显示' : '隐藏',
        isshow: Number(v.isshow) === 1 ? '显示' : '隐藏',
        ishome: Number(v.ishome) === 1 ? '显示' : '隐藏',
        issearch: Number(v.issearch) === 1 ? '显示' : '隐藏',
        islist: Number(v.islist) === 1 ? '显示' : '隐藏',
        ismust: Number(v.ismust) === 1 ? '是' : '否',
        isext: Number(v.isext) === 1 ? '是' : '否',
        fieldtypename: typeNames[v.fieldtype] || '通用字段',
        edit_url: funcs.U('Fields/editFields', { id: v.id })
      }));
      return ctrl.JsonReturn({ code: 0, count: ajaxData.length, data: ajaxData });
    }

    ctrl.assign({ molds: moldsRow, lists, classtypetree: funcs.runtimeStore.classtypetree || [] });
    return ctrl.display('fields-list');
  }

  if (act === 'addfields') {
    const molds = ctrl.frparam('molds', 1, 'article').toLowerCase();
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const field = ctrl.frparam('field', 1, '').toLowerCase().trim();
      const fieldname = ctrl.frparam('fieldname', 1, '').trim();
      if (!field || !fieldname) {
        return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('字段名与标识不能为空！') });
      }
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(field)) {
        return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('字段标识只能由字母、数字和下划线组成，且必须以字母开头！') });
      }
      const exists = await M('fields').find({ molds, field });
      if (exists) {
        return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('该字段已存在！') });
      }

      const fieldtype = ctrl.frparam('fieldtype', 6, 1);
      const fieldlong = ctrl.frparam('fieldlong', 1, '255');
      const ismust = ctrl.frparam('ismust', 6, 0);
      const isshow = ctrl.frparam('isshow', 6, 1);
      const isadmin = ctrl.frparam('isadmin', 6, 1);
      const issearch = ctrl.frparam('issearch', 6, 0);
      const islist = ctrl.frparam('islist', 6, 0);
      const isext = ctrl.frparam('isext', 6, 0);
      const orders = ctrl.frparam('orders', 6, 0);
      const tips = ctrl.frparam('tips', 1, '');
      const body = ctrl.frparam('body', 1, '');
      const vdata = ctrl.frparam('vdata', 1, '');
      let tids = ctrl.frparam('tids', 1, '');
      if (tids && !tids.startsWith(',')) tids = `,${tids},`;

      const tableName = `${config.db.prefix}${molds}`;
      let colDef = `VARCHAR(${fieldlong || 255}) DEFAULT ''`;
      if ([2, 3, 6, 15].includes(fieldtype)) {
        colDef = 'TEXT';
      } else if (fieldtype === 4) {
        colDef = "INT(11) NOT NULL DEFAULT '0'";
      } else if (fieldtype === 14) {
        colDef = "DECIMAL(10,2) NOT NULL DEFAULT '0.00'";
      }
      try {
        await M().runSql(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${field}\` ${colDef}`);
      } catch (e) {}

      const newId = await M('fields').add({
        field,
        molds,
        fieldname,
        tips,
        fieldtype,
        fieldlong,
        body,
        orders,
        ismust,
        isshow,
        isadmin,
        issearch,
        islist,
        isext,
        vdata,
        tids
      });
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, id: newId, msg: funcs.JZLANG('字段添加成功！') });
    }
    ctrl.assign('molds', molds);
    ctrl.assign('classtypetree', funcs.runtimeStore.classtypetree || []);
    return ctrl.display('fields-add');
  }

  if (act === 'editfields') {
    const id = ctrl.frparam('id', 6, 0);
    if (ctrl.frparam('go') == 1 || req.method === 'POST') {
      const old = await M('fields').find({ id });
      if (!old) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('字段不存在！') });
      const fieldname = ctrl.frparam('fieldname', 1, '').trim();
      const tips = ctrl.frparam('tips', 1, '');
      const fieldtype = ctrl.frparam('fieldtype', 6, old.fieldtype);
      const fieldlong = ctrl.frparam('fieldlong', 1, old.fieldlong || '255');
      const body = ctrl.frparam('body', 1, '');
      const orders = ctrl.frparam('orders', 6, 0);
      const ismust = ctrl.frparam('ismust', 6, 0);
      const isshow = ctrl.frparam('isshow', 6, 1);
      const isadmin = ctrl.frparam('isadmin', 6, 1);
      const issearch = ctrl.frparam('issearch', 6, 0);
      const islist = ctrl.frparam('islist', 6, 0);
      const isext = ctrl.frparam('isext', 6, 0);
      const vdata = ctrl.frparam('vdata', 1, '');
      let tids = ctrl.frparam('tids', 1, '');
      if (tids && !tids.startsWith(',')) tids = `,${tids},`;

      await M('fields').update(
        { id },
        {
          fieldname,
          tips,
          fieldtype,
          fieldlong,
          body,
          orders,
          ismust,
          isshow,
          isadmin,
          issearch,
          islist,
          isext,
          vdata,
          tids
        }
      );
      await funcs.refreshRuntimeStore(true);
      return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('字段修改成功！') });
    }
    const data = await M('fields').find({ id });
    ctrl.assign('data', data || {});
    ctrl.assign('classtypetree', funcs.runtimeStore.classtypetree || []);
    return ctrl.display('fields-edit');
  }

  if (act === 'deletefields') {
    const id = ctrl.frparam('id', 6, 0);
    const f = await M('fields').find({ id });
    if (!f) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('字段不存在！') });
    if (Number(f.issys) === 1) {
      return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('系统字段不允许删除！') });
    }
    try {
      const tableName = `${config.db.prefix}${f.molds}`;
      await M().runSql(`ALTER TABLE \`${tableName}\` DROP COLUMN \`${f.field}\``);
    } catch (e) {}
    await M('fields').delete({ id });
    await funcs.refreshRuntimeStore(true);
    return ctrl.JsonReturn({ code: 0, status: 1, msg: funcs.JZLANG('字段删除成功！') });
  }

  if (act === 'editfieldsvalue') {
    const id = ctrl.frparam('id', 6, 0);
    const field = ctrl.frparam('field', 1, '');
    let value = ctrl.frparam('value', 1, '');
    if (['isadmin', 'isshow', 'ishome', 'issearch', 'islist', 'ismust', 'isext'].includes(field)) {
      value = Number(value) === 1 ? 1 : 0;
    }
    await M('fields').update({ id }, { [field]: value });
    await funcs.refreshRuntimeStore(true);
    return ctrl.JsonReturn({ code: 0, status: 1, msg: '修改成功！' });
  }

  if (act === 'changetid') {
    const dataStr = ctrl.frparam('data', 1, '');
    const tid = ctrl.frparam('tid', 6, 0);
    const ids = dataStr.split(',').map((s) => Number(s.trim())).filter((n) => !isNaN(n) && n > 0);
    if (!ids.length) return ctrl.JsonReturn({ code: 1, msg: funcs.JZLANG('请选择对象！') });
    for (const fId of ids) {
      const old = await M('fields').find({ id: fId });
      if (!old) continue;
      let oldTids = String(old.tids || '').split(',').filter(Boolean);
      if (tid > 0 && !oldTids.includes(String(tid))) {
        oldTids.push(String(tid));
      }
      const newTids = oldTids.length ? `,${oldTids.join(',')},` : '';
      await M('fields').update({ id: fId }, { tids: newTids });
    }
    await funcs.refreshRuntimeStore(true);
    return ctrl.JsonReturn({ code: 0, msg: funcs.JZLANG('批量绑定栏目成功！') });
  }

  if (act === 'changeorders') {
    const id = ctrl.frparam('id', 6, 0);
    const orders = ctrl.frparam('orders', 6, 0);
    await M('fields').update({ id }, { orders });
    await funcs.refreshRuntimeStore(true);
    return ctrl.JsonReturn({ code: 0, status: 1, msg: '排序已更新' });
  }
}

module.exports = {
  handle
};
