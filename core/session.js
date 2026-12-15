/**
 * 唯一CMS (WeiyiCMS) 会话管理模块 (FrSession Node.js 实现)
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

const memSessions = new Map();

function sanitizeId(id) {
  if (typeof id !== 'string') return '';
  return id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function generateSid() {
  return crypto.randomBytes(24).toString('hex');
}

function getSessionFile(sid) {
  const clean = sanitizeId(sid);
  if (!clean) return null;
  const sub = clean.slice(0, 2).padEnd(2, '0');
  const dir = path.join(sessionDir, sub);
  if (!fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
  }
  return path.join(dir, `sess_${clean}.json`);
}

function loadSessionData(sid) {
  const clean = sanitizeId(sid);
  if (!clean) return {};
  const now = Date.now();
  if (memSessions.has(clean)) {
    const item = memSessions.get(clean);
    if (item.expireAt > now) {
      return item.data;
    }
    memSessions.delete(clean);
  }
  const file = getSessionFile(clean);
  if (file && fs.existsSync(file)) {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (raw && raw.expireAt > now) {
        memSessions.set(clean, raw);
        return raw.data || {};
      }
      fs.unlinkSync(file);
    } catch (e) {}
  }
  return {};
}

function saveSessionData(sid, data) {
  const clean = sanitizeId(sid);
  if (!clean) return;
  const expireAt = Date.now() + (config.SessionTime || 7200) * 1000;
  const payload = { sid: clean, data: data || {}, expireAt };
  memSessions.set(clean, payload);
  const file = getSessionFile(clean);
  if (file) {
    try {
      fs.writeFileSync(file, JSON.stringify(payload), 'utf8');
    } catch (e) {}
  }
}

function destroySessionData(sid) {
  const clean = sanitizeId(sid);
  if (!clean) return;
  memSessions.delete(clean);
  const file = getSessionFile(clean);
  if (file && fs.existsSync(file)) {
    try { fs.unlinkSync(file); } catch (e) {}
  }
}

function sessionMiddleware(req, res, next) {
  let sid = req.cookies ? sanitizeId(req.cookies.WEIYISESSID || req.cookies.PHPSESSID || '') : '';
  if (!sid || sid.length < 16) {
    sid = generateSid();
    res.cookie('WEIYISESSID', sid, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: (config.SessionTime || 7200) * 1000,
      path: '/'
    });
  }
  req.sessionID = sid;
  req.session = loadSessionData(sid);

  req.regenerateSession = () => {
    const oldData = { ...req.session };
    destroySessionData(sid);
    sid = generateSid();
    req.sessionID = sid;
    req.session = oldData;
    res.cookie('WEIYISESSID', sid, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: (config.SessionTime || 7200) * 1000,
      path: '/'
    });
    saveSessionData(sid, req.session);
  };

  req.saveSession = () => {
    saveSessionData(sid, req.session);
  };

  const origEnd = res.end;
  res.end = function (...args) {
    try {
      saveSessionData(sid, req.session);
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
  regenerateSession
};
