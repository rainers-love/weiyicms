/**
 * 唯一CMS (WeiyiCMS) 缓存管理模块（有界内存 + 异步文件双层持久化缓存）
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../conf/config');

const MAX_CACHE_ITEMS = 5000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const memCache = new Map();
const dataDir = path.join(config.paths.cache, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

function getCacheFile(key) {
  const hash = crypto.createHash('md5').update(String(key)).digest('hex');
  return path.join(dataDir, `${hash}.json`);
}

function setMemCache(key, payload) {
  if (memCache.has(key)) {
    memCache.delete(key);
  } else if (memCache.size >= MAX_CACHE_ITEMS) {
    const oldestKey = memCache.keys().next().value;
    if (oldestKey !== undefined) memCache.delete(oldestKey);
  }
  memCache.set(key, payload);
}

function cleanupExpiredCache() {
  const now = Date.now();
  for (const [k, entry] of memCache.entries()) {
    if (entry && entry.expireAt && entry.expireAt <= now) {
      memCache.delete(k);
    }
  }
}

const cleanupTimer = setInterval(cleanupExpiredCache, CLEANUP_INTERVAL_MS);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

/**
 * 读取缓存
 * @param {string} key 缓存键
 * @returns {any|false} 未命中或过期返回 false
 */
function getCache(key) {
  if (!key) return false;
  const now = Date.now();
  if (memCache.has(key)) {
    const entry = memCache.get(key);
    if (!entry.expireAt || entry.expireAt > now) {
      return entry.value;
    }
    memCache.delete(key);
  }
  const file = getCacheFile(key);
  if (fs.existsSync(file)) {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!raw.expireAt || raw.expireAt > now) {
        setMemCache(key, raw);
        return raw.value;
      }
      fs.promises.unlink(file).catch(() => {});
    } catch (e) {
      return false;
    }
  }
  return false;
}

/**
 * 写入或删除缓存
 * @param {string} key 缓存键
 * @param {any} value 缓存值（传 null 或 undefined 则删除缓存）
 * @param {number} ttlSeconds 过期秒数（0 表示永不过期）
 */
function setCache(key, value, ttlSeconds = 0) {
  if (!key) return false;
  const file = getCacheFile(key);
  if (value === null || value === undefined) {
    memCache.delete(key);
    fs.promises.unlink(file).catch(() => {});
    return true;
  }
  const expireAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0;
  const payload = { key, value, expireAt, updatedAt: Date.now() };
  setMemCache(key, payload);
  fs.promises.writeFile(file, JSON.stringify(payload), 'utf8').catch(() => {});
  return true;
}

/**
 * 清空全部数据缓存
 */
function clearCache() {
  memCache.clear();
  if (fs.existsSync(dataDir)) {
    const files = fs.readdirSync(dataDir);
    for (const f of files) {
      if (f.endsWith('.json') || f.endsWith('.php')) {
        fs.promises.unlink(path.join(dataDir, f)).catch(() => {});
      }
    }
  }
  return true;
}

module.exports = {
  getCache,
  setCache,
  clearCache,
  cleanupExpiredCache
};
