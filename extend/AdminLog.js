/**
 * 唯一CMS (WeiyiCMS) 后台全量字段级操作日志审计引擎 (AdminLog)
 * 对应 frphp/extend/AdminLog.php
 * 自动拦截 Model 层 add / update / delete 及登录/登出操作，计算字段级差异并脱敏敏感字段
 */
const { pool, DB_PREFIX, registerAdminLogHook } = require('../core/db');
const { getCurrentContext } = require('../core/session');

class AdminLog {
  static enabled = true;

  static SENSITIVE_FIELDS = new Set([
    'password', 'pwd', 'pass', 'oldpassword', 'newpassword', 'repassword', 'confirmpassword',
    'token', 'secret', 'apikey', 'api_key', 'salt', 'hash',
    'sessionid', 'session_id', 'cookie', 'authorization',
    'privatekey', 'private_key', 'access_token', 'refresh_token'
  ]);

  static MODULE_NAMES = {
    article: '文章管理',
    product: '商品管理',
    classtype: '栏目管理',
    member: '会员管理',
    member_group: '会员分组',
    orders: '订单管理',
    comment: '评论管理',
    message: '留言管理',
    links: '友情链接',
    link_type: '友链分类',
    collect: '轮播图管理',
    collect_type: '轮播图分类',
    molds: '模型管理',
    fields: '字段管理',
    sysconfig: '系统配置',
    level: '管理员',
    level_group: '管理员角色',
    ruler: '权限规则',
    layout: '桌面布局',
    attr: '推荐属性',
    chain: '站内内链',
    tags: 'TAG标签',
    page: '单页管理',
    pictures: '图库管理',
    plugins: '插件管理',
    recycle: '回收站',
    login: '登录认证'
  };

  static FIELD_LABELS = {
    id: 'ID',
    title: '标题',
    seo_title: 'SEO标题',
    classname: '栏目名称',
    seo_classname: 'SEO名称',
    keywords: '关键词',
    description: '简介/描述',
    body: '正文内容',
    litpic: '缩略图',
    price: '价格',
    stock_num: '库存',
    tid: '所属栏目',
    orders: '排序',
    isshow: '显示状态',
    istop: '置顶',
    ishot: '热门',
    istuijian: '推荐',
    hits: '点击量',
    name: '名称',
    username: '用户名',
    email: '邮箱',
    tel: '手机号',
    pass: '密码',
    password: '密码',
    status: '状态',
    gid: '所属角色组',
    data: '配置值',
    field: '字段标识',
    fieldname: '字段名称',
    htmlurl: 'URL标识',
    logintime: '登录时间',
    addtime: '添加时间'
  };

  static setEnabled(flag) {
    AdminLog.enabled = Boolean(flag);
  }

  static isSensitive(field) {
    const f = String(field || '').toLowerCase();
    return AdminLog.SENSITIVE_FIELDS.has(f);
  }

  static maskValue(field, val) {
    if (AdminLog.isSensitive(field)) {
      return val === '' || val === null || val === undefined ? '(空)' : '***';
    }
    if (val === null || val === undefined || val === '') return '(空)';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  }

  static getModuleName(table) {
    const clean = String(table || '').replace(new RegExp(`^${DB_PREFIX}`), '').toLowerCase();
    return AdminLog.MODULE_NAMES[clean] || clean;
  }

  static getFieldLabel(field) {
    return AdminLog.FIELD_LABELS[field] || field;
  }

  static isValueEqual(a, b) {
    if (a === b) return true;
    const sa = a === null || a === undefined ? '' : String(a).trim();
    const sb = b === null || b === undefined ? '' : String(b).trim();
    if (sa === sb) return true;
    if (/^-?\d+(\.\d+)?$/.test(sa) && /^-?\d+(\.\d+)?$/.test(sb)) {
      return Number(sa) === Number(sb);
    }
    return false;
  }

  static extractReqInfo() {
    const ctx = getCurrentContext();
    const req = ctx ? ctx.req : null;
    const admin = req && req.session && req.session.admin ? req.session.admin : null;
    const ip = req
      ? String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || '127.0.0.1')
          .replace('::ffff:', '')
          .split(',')[0]
          .trim()
      : '127.0.0.1';
    const ua = req ? String(req.headers['user-agent'] || '').slice(0, 250) : 'CLI';
    const action = req ? `${req.controllerName || 'Admin'}/${req.actionName || 'index'}` : 'System/cli';
    return {
      adminid: admin ? parseInt(admin.id || 0, 10) : 0,
      adminname: admin ? String(admin.name || '') : '匿名',
      ip: ip === '::1' ? '127.0.0.1' : ip,
      useragent: ua,
      action
    };
  }

  static extractRecordTitle(row) {
    if (!row || typeof row !== 'object') return '';
    for (const k of ['title', 'classname', 'name', 'username', 'fieldname', 'keywords', 'orderno', 'field']) {
      if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
        return String(row[k]).trim().slice(0, 120);
      }
    }
    return row.id ? `#${row.id}` : '';
  }

  static async writeLog(entry, diffs = []) {
    if (!AdminLog.enabled) return null;
    const info = AdminLog.extractReqInfo();
    const now = Math.floor(Date.now() / 1000);
    const logRow = {
      logtype: entry.logtype || 'other',
      module: entry.module || '系统',
      action: entry.action || info.action,
      adminid: entry.adminid !== undefined ? entry.adminid : info.adminid,
      adminname: entry.adminname || info.adminname,
      ip: entry.ip || info.ip,
      useragent: entry.useragent || info.useragent,
      targetid: parseInt(entry.targetid || 0, 10) || 0,
      title: String(entry.title || '').slice(0, 250),
      summary: String(entry.summary || ''),
      detail: typeof entry.detail === 'string' ? entry.detail : JSON.stringify(entry.detail || {}),
      status: entry.status !== undefined ? Number(entry.status) : 1,
      errmsg: String(entry.errmsg || '').slice(0, 500),
      addtime: entry.addtime || now
    };

    try {
      const [res] = await pool.query(
        `INSERT INTO \`${DB_PREFIX}admin_log\`
        (\`logtype\`, \`module\`, \`action\`, \`adminid\`, \`adminname\`, \`ip\`, \`useragent\`, \`targetid\`, \`title\`, \`summary\`, \`detail\`, \`status\`, \`errmsg\`, \`addtime\`)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          logRow.logtype, logRow.module, logRow.action, logRow.adminid, logRow.adminname,
          logRow.ip, logRow.useragent, logRow.targetid, logRow.title, logRow.summary,
          logRow.detail, logRow.status, logRow.errmsg, logRow.addtime
        ]
      );
      const logId = res.insertId;

      if (logId && Array.isArray(diffs) && diffs.length > 0) {
        for (const d of diffs) {
          await pool.query(
            `INSERT INTO \`${DB_PREFIX}admin_log_diff\`
            (\`logid\`, \`field\`, \`label\`, \`oldvalue\`, \`newvalue\`, \`fieldtype\`)
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
              logId,
              String(d.field || '').slice(0, 60),
              String(d.label || d.field || '').slice(0, 100),
              String(d.oldvalue ?? ''),
              String(d.newvalue ?? ''),
              String(d.fieldtype || 'text').slice(0, 20)
            ]
          );
        }
      }
      return logId;
    } catch (e) {
      return null;
    }
  }

  static async logLogin(username, success = true, errmsg = '', adminId = 0) {
    return AdminLog.writeLog({
      logtype: 'login',
      module: '登录认证',
      action: 'Login/index',
      adminid: adminId,
      adminname: username || '匿名',
      title: username || '匿名',
      summary: success ? `管理员「${username}」登录成功` : `账号「${username}」登录失败：${errmsg}`,
      detail: { username, success, errmsg },
      status: success ? 1 : 0,
      errmsg: success ? '' : errmsg
    });
  }

  static async logLogout(admin = {}) {
    return AdminLog.writeLog({
      logtype: 'logout',
      module: '登录认证',
      action: 'Login/loginout',
      adminid: admin.id || 0,
      adminname: admin.name || '管理员',
      title: admin.name || '',
      summary: `管理员「${admin.name || ''}」退出登录`,
      detail: { id: admin.id, name: admin.name },
      status: 1
    });
  }

  static async logCreate(table, insertId, data = {}) {
    const sanitized = {};
    for (const [k, v] of Object.entries(data)) {
      sanitized[k] = AdminLog.maskValue(k, v);
    }
    const moduleName = AdminLog.getModuleName(table);
    const title = AdminLog.extractRecordTitle(data) || `#${insertId}`;
    return AdminLog.writeLog({
      logtype: 'create',
      module: moduleName,
      targetid: insertId,
      title,
      summary: `新增${moduleName}：${title}`,
      detail: { table, id: insertId, body: sanitized },
      status: 1
    });
  }

  static async logUpdate(table, oldRows = [], newData = {}) {
    const moduleName = AdminLog.getModuleName(table);
    for (const oldRow of oldRows) {
      const diffs = [];
      const summaryParts = [];
      for (const [field, newVal] of Object.entries(newData)) {
        if (field === 'id') continue;
        if (!(field in oldRow)) continue;
        const oldVal = oldRow[field];
        if (AdminLog.isValueEqual(oldVal, newVal)) continue;

        const label = AdminLog.getFieldLabel(field);
        const maskedOld = AdminLog.maskValue(field, oldVal);
        const maskedNew = AdminLog.maskValue(field, newVal);

        diffs.push({
          field,
          label,
          oldvalue: maskedOld,
          newvalue: maskedNew,
          fieldtype: typeof newVal === 'number' ? 'int' : 'text'
        });

        const shortOld = maskedOld.length > 40 ? maskedOld.slice(0, 40) + '...' : maskedOld;
        const shortNew = maskedNew.length > 40 ? maskedNew.slice(0, 40) + '...' : maskedNew;
        summaryParts.push(`${label}：${shortOld} → ${shortNew}`);
      }

      if (diffs.length === 0) continue;

      const title = AdminLog.extractRecordTitle(oldRow) || AdminLog.extractRecordTitle(newData);
      await AdminLog.writeLog(
        {
          logtype: 'update',
          module: moduleName,
          targetid: oldRow.id || 0,
          title,
          summary: `修改${moduleName}（${summaryParts.slice(0, 4).join('；')}）`,
          detail: { table, id: oldRow.id, diffCount: diffs.length },
          status: 1
        },
        diffs
      );
    }
  }

  static async logDelete(table, oldRows = []) {
    const moduleName = AdminLog.getModuleName(table);
    if (oldRows.length === 1) {
      const r = oldRows[0];
      const title = AdminLog.extractRecordTitle(r);
      const sanitized = {};
      for (const [k, v] of Object.entries(r)) {
        sanitized[k] = AdminLog.maskValue(k, v);
      }
      await AdminLog.writeLog({
        logtype: 'delete',
        module: moduleName,
        targetid: r.id || 0,
        title,
        summary: `删除${moduleName}：${title}`,
        detail: { table, id: r.id, deleted: sanitized },
        status: 1
      });
    } else if (oldRows.length > 1) {
      const ids = oldRows.map((r) => r.id).filter(Boolean);
      await AdminLog.writeLog({
        logtype: 'delete',
        module: moduleName,
        targetid: ids[0] || 0,
        title: `批量删除 (${oldRows.length} 条)`,
        summary: `批量删除${moduleName}共 ${oldRows.length} 条记录`,
        detail: { table, ids, count: oldRows.length },
        status: 1
      });
    }
  }
}

registerAdminLogHook(AdminLog);

module.exports = AdminLog;
