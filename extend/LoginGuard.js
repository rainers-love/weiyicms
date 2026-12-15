/**
 * 唯一CMS (WeiyiCMS) 后台登录失败锁定 (LoginGuard)
 * IP 与账号双维度防暴力破解（15 分钟窗口内连续失败 5 次锁定 15 分钟）
 */
const crypto = require('crypto');
const { getCache, setCache, clearCache } = require('../core/cache');
const funcs = require('../conf/functions');

class LoginGuard {
  static WINDOW = 900;     // 15 分钟
  static MAX_FAILS = 5;    // 5 次失败
  static LOCK_TIME = 900;  // 锁定 15 分钟

  static md5(str) {
    return crypto.createHash('md5').update(String(str || '')).digest('hex');
  }

  static check(scene, username, customIp = null) {
    const ip = customIp || funcs.GetIP();
    const remaining = LoginGuard.isLocked(ip, username);
    if (remaining) {
      return {
        locked: true,
        message: `登录失败次数过多，账号已临时锁定，请等待 ${Math.ceil(remaining / 60)} 分钟后再试！`
      };
    }
    return { locked: false };
  }

  static recordFailure(scene, username, customIp = null) {
    const ip = customIp || funcs.GetIP();
    LoginGuard.fail(ip, username);
    const remaining = LoginGuard.isLocked(ip, username);
    if (remaining) {
      return {
        locked: true,
        message: `连续输错密码达到 5 次，已被临时锁定 ${Math.ceil(remaining / 60)} 分钟！`
      };
    }
    return {
      locked: false,
      message: '账号或密码错误，请重试！'
    };
  }

  static isLocked(ip, username) {
    const now = Math.floor(Date.now() / 1000);
    const ipState = getCache('login_guard_ip_' + LoginGuard.md5(ip));
    const userState = getCache('login_guard_user_' + LoginGuard.md5(String(username || '').toLowerCase()));

    for (const state of [ipState, userState]) {
      if (state && typeof state === 'object' && state.lock_until && state.lock_until > now) {
        return Math.ceil(state.lock_until - now);
      }
    }
    return false;
  }

  static fail(ip, username) {
    const now = Math.floor(Date.now() / 1000);
    LoginGuard.bump('login_guard_ip_' + LoginGuard.md5(ip), now);
    LoginGuard.bump('login_guard_user_' + LoginGuard.md5(String(username || '').toLowerCase()), now);
  }

  static clear(sceneOrIp, username = null) {
    const user = username || sceneOrIp;
    const ip = username ? funcs.GetIP() : sceneOrIp;
    for (const testIp of [ip, '127.0.0.1', '::1', '::ffff:127.0.0.1']) {
      setCache('login_guard_ip_' + LoginGuard.md5(testIp), null);
    }
    if (user) {
      setCache('login_guard_user_' + LoginGuard.md5(String(user || '').toLowerCase()), null);
    }
  }

  static clearAll() {
    clearCache();
  }

  static bump(key, now) {
    let state = getCache(key);
    if (!state || typeof state !== 'object' || !state.count || !state.window_start) {
      state = { count: 0, window_start: now };
    }
    if (now - state.window_start > LoginGuard.WINDOW) {
      state = { count: 0, window_start: now };
    }
    state.count++;
    if (state.count >= LoginGuard.MAX_FAILS) {
      state.lock_until = now + LoginGuard.LOCK_TIME;
      setCache(key, state, LoginGuard.LOCK_TIME + LoginGuard.WINDOW);
      return;
    }
    const ttl = Math.max(1, LoginGuard.WINDOW - (now - state.window_start));
    setCache(key, state, ttl);
  }
}

module.exports = LoginGuard;
