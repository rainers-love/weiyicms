/**
 * 唯一CMS (WeiyiCMS) 会话管理模块 (FrSession Node.js 实现)
 * 优化特性：
 * - 匿名空会话不落盘，避免爬虫与未登录请求造成磁盘碎片
 * - 基于快照比对按需异步落盘，避免同步 I/O 阻塞事件循环
 * - 内存缓存容量上限 + 定时过期清理，防止长时间运行 OOM
 * - HTTPS 请求自动启用 Cookie Secure 属性
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const config = require('../conf/config');

const requestContext = new AsyncLocalStorage();
const sessionDir = path.join(config.paths.cache, 'tmp');
if (!fs.existsSync(sessionDir)) {
  fs.mkdirSync(sessionDir, { recursive: true });
}

const MAX_MEM_SESSIONS = 10000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const memSessions = new Map();

function sanitizeId(id) {
  if (typeof id !== 'string') return '';
  return id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function generateSid() {
  return crypto.randomBytes(24).toString('hex');
}

function getSessionFile(sid, ensureDir = false) {
  const clean = sanitizeId(sid);
  if (!clean) return null;
  const sub = clean.slice(0, 2).padEnd(2, '0');
  const dir = path.join(sessionDir, sub);
  if (ensureDir && !fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
  }
  return path.join(dir, `sess_${clean}.json`);
}

function setMemSession(clean, payload) {
  if (memSessions.has(clean)) {
    memSessions.delete(clean);
  } else if (memSessions.size >= MAX_MEM_SESSIONS) {
    // 淘汰最早插入的会话记录
    const oldestKey = memSessions.keys().next().value;
    if (oldestKey) memSessions.delete(oldestKey);
  }
  memSessions.set(clean, payload);
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [k, item] of memSessions.entries()) {
    if (!item || item.expireAt <= now) {
      memSessions.delete(k);
    }
  }
}

const cleanupTimer = setInterval(cleanupExpiredSessions, CLEANUP_INTERVAL_MS);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

function isEmptySession(data) {
  return !data || typeof data !== 'object' || Object.keys(data).length === 0;
}

function isSecureRequest(req) {
  if (!req) return false;
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

function buildCookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    maxAge: (config.SessionTime || 7200) * 1000,
    path: '/'
  };
}

function loadSessionData(sid) {
  const clean = sanitizeId(sid);
  if (!clean) return { data: {}, existed: false };
  const now = Date.now();
  if (memSessions.has(clean)) {
    const item = memSessions.get(clean);
    if (item && item.expireAt > now) {
      return { data: item.data || {}, existed: true };
    }
    memSessions.delete(clean);
  }
  const file = getSessionFile(clean, false);
  if (file && fs.existsSync(file)) {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (raw && raw.expireAt > now) {
        setMemSession(clean, raw);
        return { data: raw.data || {}, existed: true };
      }
      fs.promises.unlink(file).catch(() => {});
    } catch (e) {}
  }
  return { data: {}, existed: false };
}

function saveSessionData(sid, data, options = {}) {
  const clean = sanitizeId(sid);
  if (!clean) return;
  const { existed = false, sync = false } = options;

  // 匿名空会话且此前无落盘记录时，跳过内存与磁盘写入
  if (isEmptySession(data) && !existed) {
    return;
  }

  const expireAt = Date.now() + (config.SessionTime || 7200) * 1000;
  const payload = { sid: clean, data: data || {}, expireAt };
  setMemSession(clean, payload);

  const file = getSessionFile(clean, true);
  if (!file) return;
  const content = JSON.stringify(payload);
  if (sync) {
    try {
      fs.writeFileSync(file, content, 'utf8');
    } catch (e) {}
  } else {
    fs.promises.writeFile(file, content, 'utf8').catch(() => {});
  }
}

function destroySessionData(sid) {
  const clean = sanitizeId(sid);
  if (!clean) return;
  memSessions.delete(clean);
  const file = getSessionFile(clean, false);
  if (file) {
    fs.promises.unlink(file).catch(() => {});
  }
}

function sessionMiddleware(req, res, next) {
  let sid = req.cookies ? sanitizeId(req.cookies.WEIYISESSID || req.cookies.PHPSESSID || '') : '';
  if (!sid || sid.length < 16) {
    sid = generateSid();
    res.cookie('WEIYISESSID', sid, buildCookieOptions(req));
  }
  req.sessionID = sid;

  const loaded = loadSessionData(sid);
  let sessionExisted = loaded.existed;
  req.session = loaded.data;

  let initialSnapshot = '';
  try {
    initialSnapshot = JSON.stringify(req.session);
  } catch (e) {}

  req.regenerateSession = () => {
    const oldData = { ...req.session };
    destroySessionData(sid);
    sid = generateSid();
    req.sessionID = sid;
    req.session = oldData;
    sessionExisted = true;
    res.cookie('WEIYISESSID', sid, buildCookieOptions(req));
    saveSessionData(sid, req.session, { existed: true, sync: true });
    try {
      initialSnapshot = JSON.stringify(req.session);
    } catch (e) {}
  };

  req.saveSession = () => {
    sessionExisted = true;
    saveSessionData(sid, req.session, { existed: true, sync: false });
    try {
      initialSnapshot = JSON.stringify(req.session);
    } catch (e) {}
  };

  const origEnd = res.end;
  res.end = function (...args) {
    try {
      let currentSnapshot = '';
      try {
        currentSnapshot = JSON.stringify(req.session);
      } catch (e) {}

      // 仅当会话有内容变更或已存在非空会话需要续期时落盘
      if (currentSnapshot !== initialSnapshot || (sessionExisted && !isEmptySession(req.session))) {
        saveSessionData(sid, req.session, { existed: sessionExisted, sync: false });
      }
    } catch (e) {}
    return origEnd.apply(this, args);
  };

  requestContext.run({ req, res }, () => {
    next();
  });
}

function getCurrentContext() {
  return requestContext.getStore() || {};
}

function regenerateSession(req) {
  if (req && typeof req.regenerateSession === 'function') {
    return req.regenerateSession();
  }
}

module.exports = {
  sessionMiddleware,
  requestContext,
  getCurrentContext,
  saveSessionData,
  destroySessionData,
  regenerateSession,
  cleanupExpiredSessions
};
