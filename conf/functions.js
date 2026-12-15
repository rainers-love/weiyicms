/**
 * 唯一CMS (WeiyiCMS) 全局辅助函数库
 * 对应 frphp/common/Functions.php + conf/Functions.php
 */
const crypto = require('crypto');
const os = require('os');
const config = require('./config');
const { M } = require('../core/db');
const { getCache, setCache } = require('../core/cache');
const { getCurrentContext } = require('../core/session');
const HtmlPurifier = require('../extend/HtmlPurifier');
const Geo = require('../extend/Geo');
const PasswordPolicy = require('../extend/PasswordPolicy');

// 内存运行时快照，保证模板内同步函数调用 (adminInfo / memberInfo / webConf / classTypeData 等) 零延迟返回
const runtimeStore = {
  webconf: null,
  classtypedata: null,
  classtypetree: null,
  admins: {},
  members: {},
  fieldsByMolds: {},
  moldsByBiaoshi: {},
  rulersByFc: {},
  rulersById: {},
  loadedAt: 0
};

async function refreshRuntimeStore(force = false) {
  const now = Date.now();
  if (!force && runtimeStore.webconf && now - runtimeStore.loadedAt < 10000) {
    return runtimeStore;
  }

  // 1. 系统配置 sysconfig
  const sysRows = await M('sysconfig').findAll();
  const wf = {};
  for (const r of sysRows) {
    if (r.field) wf[r.field] = r.data;
  }
  runtimeStore.webconf = wf;

  // 2. 栏目树 classtype
  const classRows = await M('classtype').findAll(null, 'orders desc,id asc');
  const tree = buildClassTree(classRows, wf);
  runtimeStore.classtypedata = tree.map;
  runtimeStore.classtypetree = tree.list;

  // 3. 管理员缓存
  const adminRows = await M('level').findAll();
  const admins = {};
  for (const a of adminRows) admins[a.id] = a;
  runtimeStore.admins = admins;

  // 4. 会员摘要缓存
  const memberRows = await M('member').findAll(null, 'id desc', null, 1000);
  const members = {};
  for (const m of memberRows) members[m.id] = m;
  runtimeStore.members = members;

  // 5. 字段缓存
  const fieldRows = await M('fields').findAll(null, 'orders desc,id asc');
  const fieldsByMolds = {};
  for (const f of fieldRows) {
    if (!fieldsByMolds[f.molds]) fieldsByMolds[f.molds] = [];
    fieldsByMolds[f.molds].push(f);
  }
  runtimeStore.fieldsByMolds = fieldsByMolds;

  // 6. 模型缓存
  const moldsRows = await M('molds').findAll(null, 'id asc');
  const moldsByBiaoshi = {};
  for (const m of moldsRows) moldsByBiaoshi[m.biaoshi] = m;
  runtimeStore.moldsByBiaoshi = moldsByBiaoshi;

  // 7. 权限规则缓存
  const rulerRows = await M('ruler').findAll(null, 'id asc');
  const rulersByFc = {};
  const rulersById = {};
  for (const r of rulerRows) {
    rulersById[r.id] = r;
    if (r.fc) rulersByFc[r.fc.toLowerCase()] = r;
  }
  runtimeStore.rulersByFc = rulersByFc;
  runtimeStore.rulersById = rulersById;

  // 8. 权限组缓存
  const levelGroupRows = await M('level_group').findAll();
  const levelGroups = {};
  for (const g of levelGroupRows) levelGroups[g.id] = g;
  runtimeStore.levelGroups = levelGroups;

  // 9. 轮播图分类缓存
  const collectTypeRows = await M('collect_type').findAll();
  const collectTypes = {};
  for (const c of collectTypeRows) collectTypes[c.id] = c;
  runtimeStore.collectTypes = collectTypes;

  // 10. 密码策略预热
  await PasswordPolicy.getPolicy();

  runtimeStore.loadedAt = now;
  return runtimeStore;
}

function invalidateRuntimeStore() {
  runtimeStore.loadedAt = 0;
  setCache('webconfig', null);
  setCache('classtypedata', null);
}

function buildClassTree(rows, wf = {}) {
  const ext = config.File_TXT_HIDE ? '' : (config.File_TXT || '.html');
  const map = {};
  const list = [];

  for (const r of rows) {
    const item = { ...r };
    if (item.gourl && String(item.gourl).trim() !== '') {
      item.url = item.gourl;
    } else {
      item.url = `/${item.htmlurl}${ext}`;
    }
    item.haschild = false;
    item.children = {
      ids: [item.id],
      list: [],
      lists: []
    };
    map[item.id] = item;
  }

  function computeLevel(pid = 0, lv = 0) {
    for (const r of rows) {
      if (Number(r.pid) === Number(pid)) {
        const node = map[r.id];
        node.level = lv;
        list.push(node);
        computeLevel(r.id, lv + 1);
      }
    }
  }
  computeLevel(0, 0);

  // 计算直接子栏目与所有后代 ID
  for (const id of Object.keys(map)) {
    const node = map[id];
    const directChildren = list.filter((x) => Number(x.pid) === Number(node.id) && Number(x.isclose) === 0);
    node.haschild = directChildren.length > 0;

    const allDescendantIds = [node.id];
    const allDescendantList = [];
    function collectDescendants(parentId) {
      for (const item of list) {
        if (Number(item.pid) === Number(parentId)) {
          allDescendantIds.push(item.id);
          allDescendantList.push(item);
          collectDescendants(item.id);
        }
      }
    }
    collectDescendants(node.id);
    node.children = {
      ids: allDescendantIds,
      list: directChildren,
      lists: allDescendantList
    };
  }

  return { map, list };
}

function webConfSync(str = null) {
  const wf = runtimeStore.webconf || {};
  if (!str) return wf;
  return wf[str] !== undefined ? wf[str] : '';
}

function webConf(str = null) {
  return webConfSync(str);
}

function classTypeDataSync() {
  return runtimeStore.classtypedata || {};
}

function classTypeData() {
  return classTypeDataSync();
}

function get_domain() {
  const ctx = getCurrentContext();
  if (ctx && ctx.req) {
    const proto = ctx.req.headers['x-forwarded-proto'] || ctx.req.protocol || 'http';
    const host = ctx.req.headers.host || `127.0.0.1:${config.port}`;
    return `${proto}://${host}`;
  }
  return config.domain || `http://127.0.0.1:${config.port}`;
}

function gourl(data, htmlurl = '') {
  if (!data) return '/';
  if (typeof data === 'object') {
    if (data.ownurl && String(data.ownurl).trim() !== '') {
      const own = String(data.ownurl).trim();
      return /^https?:\/\//i.test(own) ? own : '/' + own.replace(/^\/+/, '');
    }
    if (data.gourl && String(data.gourl).trim() !== '') {
      return data.gourl;
    }
    const id = data.id;
    const hurl = htmlurl || data.htmlurl || (runtimeStore.classtypedata && runtimeStore.classtypedata[data.tid]?.htmlurl) || 'article';
    const ext = config.File_TXT || '.html';
    return `/${hurl}/${id}${ext}`;
  }
  const hurl = htmlurl || 'article';
  return `/${hurl}/${data}.html`;
}

function U(routeStr = '', params = {}) {
  const ctx = getCurrentContext();
  const isAdmin = ctx && ctx.req ? Boolean(ctx.req.isAdminRoute) : true;
  let clean = String(routeStr || '').trim().replace(/^\/+|\/+$/g, '');
  const adminSlug = config.admin_path || 'manage';
  if (!clean) return isAdmin ? `/${adminSlug}/Index/index.html` : '/';

  const parts = clean.split('/');
  let prefix = isAdmin ? `/${adminSlug}` : '';
  if (clean.toLowerCase().startsWith('home/') || ['login', 'user', 'comment', 'message', 'order', 'mypay', 'tags', 'screen', 'common'].includes(parts[0].toLowerCase()) && !isAdmin) {
    prefix = '';
  }

  let pathPart = clean;
  if (parts.length === 1) {
    const ctrl = ctx && ctx.req && ctx.req.controllerName ? ctx.req.controllerName : 'Login';
    pathPart = `${ctrl}/${parts[0]}`;
  }

  const ext = '.html';
  let url = `${prefix}/${pathPart}`;
  if (params && typeof params === 'object' && Object.keys(params).length > 0) {
    const q = [];
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) {
        q.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
      }
    }
    if (!url.endsWith(ext)) url += ext;
    if (q.length) url += '?' + q.join('&');
  } else if (!url.endsWith(ext) && !url.includes('?')) {
    url += ext;
  }
  return url;
}

function JZLANG(str = '') {
  return String(str ?? '');
}

const ZFCLANG = JZLANG;

function date(fmt = 'Y-m-d H:i:s', timestamp = null) {
  let d;
  if (timestamp === null || timestamp === undefined || timestamp === '') {
    d = new Date();
  } else {
    const n = Number(timestamp);
    if (!isNaN(n) && n > 0) {
      d = new Date(n < 1e11 ? n * 1000 : n);
    } else {
      d = new Date(timestamp);
    }
  }
  if (isNaN(d.getTime())) d = new Date();

  const pad = (v) => String(v).padStart(2, '0');
  const map = {
    Y: d.getFullYear(),
    y: String(d.getFullYear()).slice(-2),
    m: pad(d.getMonth() + 1),
    n: d.getMonth() + 1,
    d: pad(d.getDate()),
    j: d.getDate(),
    H: pad(d.getHours()),
    G: d.getHours(),
    i: pad(d.getMinutes()),
    s: pad(d.getSeconds())
  };
  return String(fmt).replace(/[YymndjHGis]/g, (k) => (map[k] !== undefined ? map[k] : k));
}

function formatTime(timestamp, fmt = 'Y-m-d H:i:s') {
  if (!timestamp || Number(timestamp) <= 0) return '-';
  return date(fmt, timestamp);
}

function newstr(str, len = 50, dot = '...') {
  const plain = Geo.plainText(str || '');
  if (plain.length <= len) return plain;
  return plain.slice(0, len) + dot;
}

function adminInfo(id, field = null) {
  const a = runtimeStore.admins[Number(id)] || runtimeStore.admins[1] || { id: 1, name: 'admin' };
  if (!field) return a;
  return a[field] !== undefined ? a[field] : 'admin';
}

function memberInfo(id, field = null) {
  const m = runtimeStore.members[Number(id)] || {
    id: Number(id) || 0,
    username: '匿名用户',
    litpic: '/static/cms/static/picture/author-01.png',
    email: '',
    signature: ''
  };
  if (!field) return m;
  return m[field] !== undefined ? m[field] : '';
}

function checkCollect(tid, id) {
  const ctx = getCurrentContext();
  if (!ctx || !ctx.req || !ctx.req.memberCollectSet) return false;
  return ctx.req.memberCollectSet.has(`${tid}_${id}`);
}

function checkLikes(tid, id) {
  const ctx = getCurrentContext();
  if (!ctx || !ctx.req || !ctx.req.memberLikesSet) return false;
  return ctx.req.memberLikesSet.has(`${tid}_${id}`);
}

function jz_show_fields(data = {}, fieldsStr = '') {
  if (!data || typeof data !== 'object') return [];
  const molds = data.molds || 'product';
  const allFields = runtimeStore.fieldsByMolds[molds] || [];
  const allowSet = fieldsStr
    ? new Set(String(fieldsStr).split(',').map((s) => s.trim()).filter(Boolean))
    : null;

  const out = [];
  for (const f of allFields) {
    if (allowSet && !allowSet.has(f.field)) continue;
    const rawVal = data[f.field];
    if (rawVal === undefined || rawVal === null || rawVal === '') continue;
    let displayVal = rawVal;
    if ([7, 8, 12].includes(Number(f.fieldtype)) && f.body) {
      const valMap = {};
      for (const pair of String(f.body).split(',')) {
        const [label, key] = pair.split('=');
        if (key !== undefined) valMap[String(key).trim()] = String(label).trim();
      }
      const chosen = String(rawVal)
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
        .map((k) => valMap[k] || k);
      displayVal = chosen.join('、');
    }
    out.push({
      field: f.field,
      title: f.fieldname,
      data: displayVal
    });
  }
  return out;
}

function checkAction(fc = '') {
  const ctx = getCurrentContext();
  if (!ctx || !ctx.req || !ctx.req.session || !ctx.req.session.admin) return true;
  const admin = ctx.req.session.admin;
  if (Number(admin.isadmin) === 1 || Number(admin.gid) === 1) return true;
  const paction = String(admin.paction || '');
  if (!fc) return true;
  return paction.toLowerCase().includes(',' + String(fc).toLowerCase() + ',');
}

function frencode(id) {
  return Buffer.from(`weiyi_${id}`).toString('base64url');
}

function frdecode(str) {
  if (/^\d+$/.test(String(str))) return parseInt(str, 10);
  try {
    const raw = Buffer.from(String(str), 'base64url').toString('utf8');
    if (raw.startsWith('weiyi_')) {
      return parseInt(raw.slice(6), 10) || 0;
    }
  } catch (e) {}
  return parseInt(str, 10) || 0;
}

function getRandChar(length = 8) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function htmlspecialchars(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function htmlspecialchars_decode(str = '') {
  return String(str ?? '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function strip_tags(str = '') {
  return String(str ?? '').replace(/<[^>]+>/g, '');
}

function safe_html_filter(html = '') {
  return HtmlPurifier.clean(html);
}

function format_param(value, type = 0, defaultVal = false) {
  if (value === undefined || value === null) {
    return defaultVal !== false ? defaultVal : '';
  }
  switch (Number(type)) {
    case 0: {
      const n = parseInt(value, 10);
      return isNaN(n) ? (defaultVal !== false ? defaultVal : 0) : n;
    }
    case 1:
      return htmlspecialchars(String(value).trim());
    case 2:
      if (!Array.isArray(value)) return [];
      return value.map((v) => htmlspecialchars(String(v).trim()));
    case 3: {
      const f = parseFloat(value);
      return isNaN(f) ? (defaultVal !== false ? defaultVal : 0) : f;
    }
    case 4:
      return safe_html_filter(String(value));
    case 5:
      return strip_tags(String(value).trim());
    default:
      return String(value).trim();
  }
}

function get_fields_data(data = {}, molds = 'article', ishome = 0) {
  const fields = runtimeStore.fieldsByMolds[molds] || [];
  const out = { ...data };
  for (const f of fields) {
    if (ishome && Number(f.ishome) !== 1) continue;
    const fname = f.field;
    const ftype = Number(f.fieldtype);

    // 多图/多附件 (6 / 10): 提交的是 fname_urls[] 和 fname_des[]
    if (out[fname + '_urls']) {
      const urls = Array.isArray(out[fname + '_urls']) ? out[fname + '_urls'] : [out[fname + '_urls']];
      const des = Array.isArray(out[fname + '_des']) ? out[fname + '_des'] : [];
      const combined = urls.map((u, i) => (des[i] ? `${u}|${des[i]}` : u)).filter(Boolean);
      out[fname] = combined.join('||');
      delete out[fname + '_urls'];
      delete out[fname + '_des'];
      continue;
    }

    if (out[fname] === undefined) continue;

    if (ftype === 3) {
      // 富文本字段
      out[fname] = safe_html_filter(out[fname]);
    } else if (ftype === 8) {
      // 多选复选框
      const arr = Array.isArray(out[fname]) ? out[fname] : String(out[fname]).split(',').filter(Boolean);
      out[fname] = arr.length ? ',' + arr.join(',') + ',' : '';
    } else if (ftype === 16 || ftype === 20) {
      // 多选关联 / 绑定栏目多选: 存为 ,1,2,3,
      if (Array.isArray(out[fname])) {
        out[fname] = out[fname].length ? ',' + out[fname].join(',') + ',' : '';
      } else {
        const clean = String(out[fname] || '').replace(/^,|,$/g, '').trim();
        out[fname] = clean ? ',' + clean + ',' : '';
      }
    } else if (ftype === 19) {
      // TAG 标签: 存为 ,tag1,tag2,
      const clean = String(out[fname] || '').replace(/^,|,$/g, '').trim();
      out[fname] = clean ? ',' + clean + ',' : '';
    } else if (ftype === 15) {
      // 多行录入: 数组用 || 连接
      if (Array.isArray(out[fname])) {
        out[fname] = out[fname].filter(Boolean).join('||');
      }
    } else if (ftype === 11) {
      // 时间戳字段
      const v = out[fname];
      if (typeof v === 'string' && v.includes('-')) {
        out[fname] = Math.floor(new Date(v).getTime() / 1000) || Math.floor(Date.now() / 1000);
      } else {
        out[fname] = parseInt(v, 10) || Math.floor(Date.now() / 1000);
      }
    } else if (typeof out[fname] === 'string') {
      out[fname] = out[fname].trim();
    }
  }
  return out;
}

function change_parse_url(filters = {}, excludeField = '') {
  if (!filters || typeof filters !== 'object') return '';
  const parts = [];
  for (const [k, v] of Object.entries(filters)) {
    if (k === excludeField || !v) continue;
    parts.push(`${k}-${v}`);
  }
  return parts.length ? '-' + parts.join('-') : '';
}

function php_uname(mode = 'a') {
  if (mode === 's') return os.type();
  return `${os.type()} ${os.release()} (${os.arch()}) - Node.js ${process.version}`;
}

function php_sapi_name() {
  return `Node.js ${process.version} (Express HTTP Server)`;
}

function get_cfg_var(name) {
  if (name === 'upload_max_filesize') return '100M';
  return '';
}

function isWeixin() {
  const ctx = getCurrentContext();
  const ua = ctx?.req?.headers?.['user-agent'] || '';
  return /MicroMessenger/i.test(ua);
}

function isMobile() {
  const ctx = getCurrentContext();
  const ua = ctx?.req?.headers?.['user-agent'] || '';
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
}

function hasQQlogin() {
  return false;
}

function hasWeibologin() {
  return false;
}

function hasWxlogin() {
  return false;
}

function get_comment_num(aid = 0, tid = 0) {
  return 0;
}

function format_num(num) {
  const n = Number(num) || 0;
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function get_all_page(url, maxpage = 1) {
  return url;
}

function str_replace_limit(search, replace, subject, limit = -1) {
  let s = String(subject ?? '');
  const needle = String(search ?? '');
  if (!needle) return s;
  if (limit < 0) return s.split(needle).join(String(replace));
  let count = 0;
  let pos = 0;
  let out = '';
  while (count < limit) {
    const idx = s.indexOf(needle, pos);
    if (idx === -1) break;
    out += s.slice(pos, idx) + String(replace);
    pos = idx + needle.length;
    count++;
  }
  out += s.slice(pos);
  return out;
}

function set_class_haschild(rows = []) {
  const list = Array.isArray(rows) ? rows.map((r) => ({ ...r, haschild: false })) : [];
  const pidSet = new Set(list.map((r) => Number(r.pid || 0)));
  for (const r of list) {
    if (pidSet.has(Number(r.id))) {
      r.haschild = true;
    }
  }
  return list;
}

function getTree(rows = [], pid = 0, level = 0) {
  const out = [];
  for (const r of rows) {
    if (Number(r.pid || 0) === Number(pid)) {
      const copy = { ...r, level };
      out.push(copy);
      const children = getTree(rows, r.id, level + 1);
      for (const c of children) out.push(c);
    }
  }
  return out;
}

function GetIP() {
  const ctx = getCurrentContext();
  if (ctx && ctx.req) {
    const xff = ctx.req.headers['x-forwarded-for'];
    if (xff) return String(xff).split(',')[0].trim();
    return ctx.req.ip || ctx.req.socket?.remoteAddress || '127.0.0.1';
  }
  return '127.0.0.1';
}

function md5(str) {
  return crypto.createHash('md5').update(String(str ?? ''), 'utf8').digest('hex');
}

function get_custom(str = null) {
  return webConfSync(str);
}

function get_info_table(table, where = null, str = null) {
  let item = null;
  const t = String(table || '').toLowerCase();
  if (t === 'molds') {
    const key = (where && typeof where === 'object') ? (where.biaoshi || where.id) : where;
    if (where && where.biaoshi && runtimeStore.moldsByBiaoshi?.[where.biaoshi]) {
      item = runtimeStore.moldsByBiaoshi[where.biaoshi];
    } else {
      item = Object.values(runtimeStore.moldsByBiaoshi || {}).find(m => String(m.id) === String(key) || m.biaoshi === key);
    }
  } else if (t === 'level_group') {
    const id = (where && typeof where === 'object') ? (where.id !== undefined ? where.id : 0) : where;
    item = runtimeStore.levelGroups?.[id];
  } else if (t === 'collect_type') {
    const id = (where && typeof where === 'object') ? (where.id !== undefined ? where.id : 0) : where;
    item = runtimeStore.collectTypes?.[id];
  } else if (t === 'classtype') {
    const id = (where && typeof where === 'object') ? (where.id !== undefined ? where.id : 0) : where;
    item = runtimeStore.classtypedata?.[id];
  }
  if (!item) return '';
  return str ? (item[str] ?? '') : item;
}

function get_all_info_table(table, where = null, order = null, limit = null, field = null) {
  const t = String(table || '').toLowerCase();
  if (t === 'molds') return Object.values(runtimeStore.moldsByBiaoshi || {});
  if (t === 'level_group') return Object.values(runtimeStore.levelGroups || {});
  if (t === 'collect_type') return Object.values(runtimeStore.collectTypes || {});
  return [];
}

function format_fields(fields = null, data = null) {
  if (fields === null || fields === undefined) {
    return {
      string_10: '截取10个字',
      string_15: '截取15个字',
      date_1: '日期(Y-m-d)',
      date_2: '日期(Y-m-d H:i:s)'
    };
  }
  const fmt = typeof fields === 'string' ? fields : (fields?.format || '');
  switch (fmt) {
    case 'string_10':
      return newstr(data, 10);
    case 'string_15':
      return newstr(data, 15);
    case 'date_1':
      return data ? date('Y-m-d', data) : '';
    case 'date_2':
      return data ? date('Y-m-d H:i:s', data) : '';
    default:
      return data ?? '';
  }
}

global.webConfSync = webConfSync;
global.get_info_table = get_info_table;
global.get_all_info_table = get_all_info_table;
global.format_fields = format_fields;

module.exports = {
  runtimeStore,
  refreshRuntimeStore,
  invalidateRuntimeStore,
  buildClassTree,
  webConf,
  webConfSync,
  get_custom,
  classTypeData,
  classTypeDataSync,
  get_domain,
  gourl,
  U,
  JZLANG,
  ZFCLANG,
  date,
  formatTime,
  newstr,
  adminInfo,
  memberInfo,
  checkCollect,
  checkLikes,
  jz_show_fields,
  zfc_show_fields: jz_show_fields,
  checkAction,
  frencode,
  frdecode,
  getRandChar,
  htmlspecialchars,
  htmlspecialchars_decode,
  strip_tags,
  safe_html_filter,
  format_param,
  get_fields_data,
  change_parse_url,
  php_uname,
  php_sapi_name,
  get_cfg_var,
  isWeixin,
  isMobile,
  hasQQlogin,
  hasWeibologin,
  hasWxlogin,
  get_comment_num,
  format_num,
  get_all_page,
  str_replace_limit,
  set_class_haschild,
  getTree,
  GetIP,
  md5,
  get_info_table,
  get_all_info_table,
  format_fields
};
