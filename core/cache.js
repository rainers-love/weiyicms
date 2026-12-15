/**
 * 唯一CMS (WeiyiCMS) 缓存管理模块（内存 + 文件双层持久化缓存）
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../conf/config');

const memCache = new Map();
const dataDir = path.join(config.paths.cache, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

function getCacheFile(key) {
  const hash = crypto.createHash('md5').update(String(key)).digest('hex');
  return path.join(dataDir, `${hash}.json`);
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
        memCache.set(key, raw);
        return raw.value;
      }
      fs.unlinkSync(file);
    } catch (e) {
      return false;
    }
  }
  return false;
}

/**
 * 写入或删除缓存
 * @param {string} key 缓存键
 * @param {any} value 缓存值（传 null 或 false 则删除缓存）
 * @param {number} ttlSeconds 过期秒数（0 表示永不过期）
 */
function setCache(key, value, ttlSeconds = 0) {
  if (!key) return false;
  const file = getCacheFile(key);
  if (value === null || value === undefined) {
    memCache.delete(key);
    if (fs.existsSync(file)) {
      try { fs.unlinkSync(file); } catch (e) {}
    }
    return true;
  }
  const expireAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0;
  const payload = { key, value, expireAt, updatedAt: Date.now() };
  memCache.set(key, payload);
  try {
    fs.writeFileSync(file, JSON.stringify(payload), 'utf8');
  } catch (e) {}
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
        try { fs.unlinkSync(path.join(dataDir, f)); } catch (e) {}
      }
    }
  }
  return true;
}

module.exports = {
  getCache,
  setCache,
  clearCache
};
