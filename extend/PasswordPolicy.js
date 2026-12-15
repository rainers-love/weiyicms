/**
 * 唯一CMS (WeiyiCMS) 后台密码复杂度校验器 (PasswordPolicy)
 * 对应 frphp/extend/PasswordPolicy.php
 */
const crypto = require('crypto');
const { M } = require('../core/db');
const { setCache } = require('../core/cache');

class PasswordPolicy {
  static WEAK_BLACKLIST = new Set([
    '123456', '12345678', '123456789', '1234567890', '111111', '11111111',
    '000000', '00000000', '666666', '66666666', '888888', '88888888',
    '5201314', '1314520', 'a123456', 'abc123', 'aa123456', 'Abc123456',
    'admin', 'admin123', 'admin888', 'admin@123', 'administrator', 'root', 'root123',
    'test', 'test123', 'password', 'passwd', 'Passw0rd', 'P@ssw0rd', 'Password1',
    'qwerty', 'qwerty123', 'qwertyuiop', 'asdfgh', 'asdfghjkl', 'zxcvbnm',
    'letmein', 'welcome', 'iloveyou', 'monkey', 'dragon', 'sunshine',
    'superman', 'trustno1', 'master', 'michael', 'shadow', 'jessica',
    'football', 'baseball', 'computer', 'internet', 'samsung', 'weiyicms'
  ]);

  static DEFAULT_POLICY = {
    enabled: 1,
    min_length: 8,
    max_length: 64,
    require_number: 1,
    require_lower: 1,
    require_upper: 1,
    require_special: 1,
    forbid_common: 1,
    forbid_account: 1,
    forbid_repeat: 1
  };

  static _cachedPolicy = null;

  static async getPolicy() {
    if (PasswordPolicy._cachedPolicy) return PasswordPolicy._cachedPolicy;
    try {
      const row = await M('sysconfig').find({ field: 'admin_pass_policy' });
      if (row && row.data) {
        const parsed = JSON.parse(row.data);
        if (parsed && typeof parsed === 'object') {
          PasswordPolicy._cachedPolicy = { ...PasswordPolicy.DEFAULT_POLICY, ...parsed };
          return PasswordPolicy._cachedPolicy;
        }
      }
    } catch (e) {}
    PasswordPolicy._cachedPolicy = { ...PasswordPolicy.DEFAULT_POLICY };
    return PasswordPolicy._cachedPolicy;
  }

  static getPolicySync() {
    return PasswordPolicy._cachedPolicy || { ...PasswordPolicy.DEFAULT_POLICY };
  }

  static async savePolicy(arr = {}) {
    const current = await PasswordPolicy.getPolicy();
    const merged = {
      enabled: arr.enabled !== undefined ? (Number(arr.enabled) ? 1 : 0) : current.enabled,
      min_length: Math.max(4, Math.min(64, parseInt(arr.min_length || current.min_length, 10) || 8)),
      max_length: Math.max(8, Math.min(256, parseInt(arr.max_length || current.max_length, 10) || 64)),
      require_number: arr.require_number !== undefined ? (Number(arr.require_number) ? 1 : 0) : current.require_number,
      require_lower: arr.require_lower !== undefined ? (Number(arr.require_lower) ? 1 : 0) : current.require_lower,
      require_upper: arr.require_upper !== undefined ? (Number(arr.require_upper) ? 1 : 0) : current.require_upper,
      require_special: arr.require_special !== undefined ? (Number(arr.require_special) ? 1 : 0) : current.require_special,
      forbid_common: arr.forbid_common !== undefined ? (Number(arr.forbid_common) ? 1 : 0) : current.forbid_common,
      forbid_account: arr.forbid_account !== undefined ? (Number(arr.forbid_account) ? 1 : 0) : current.forbid_account,
      forbid_repeat: arr.forbid_repeat !== undefined ? (Number(arr.forbid_repeat) ? 1 : 0) : current.forbid_repeat
    };
    const json = JSON.stringify(merged);
    const exists = await M('sysconfig').find({ field: 'admin_pass_policy' });
    if (exists) {
      await M('sysconfig').update({ field: 'admin_pass_policy' }, { data: json });
    } else {
      await M('sysconfig').add({
        title: '后台密码复杂度策略',
        field: 'admin_pass_policy',
        type: 3,
        data: json,
        typeid: 0
      });
    }
    PasswordPolicy._cachedPolicy = merged;
    setCache('webconfig', null);
    return merged;
  }

  static md5(str) {
    return crypto.createHash('md5').update(String(str)).digest('hex');
  }

  /**
   * 沿用原有存储哈希格式 md5(md5(plain) + 'YF')
   */
  static hash(plain) {
    const inner = /^[0-9a-fA-F]{32}$/.test(String(plain)) ? String(plain).toLowerCase() : PasswordPolicy.md5(plain);
    return PasswordPolicy.md5(inner + 'YF');
  }

  static verify(plainOrMd5, storedHash) {
    return PasswordPolicy.hash(plainOrMd5) === String(storedHash || '').toLowerCase();
  }

  static isCommonPassword(pwd) {
    const s = String(pwd || '').trim();
    const lower = s.toLowerCase();
    if (PasswordPolicy.WEAK_BLACKLIST.has(s) || PasswordPolicy.WEAK_BLACKLIST.has(lower)) {
      return true;
    }
    if (/^\d{6,}$/.test(s)) return true;
    if (/^[a-zA-Z]{1,8}$/.test(s)) return true;
    if (/^(.{1,4})\1+$/.test(lower)) return true;
    if (/^(admin|root|test|user|pass|password|weiyi|jizhi)\d{1,6}$/i.test(s)) return true;
    const seqs = ['01234567890', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm'];
    for (const seq of seqs) {
      if (lower.length >= 6 && (seq.includes(lower) || seq.split('').reverse().join('').includes(lower))) {
        return true;
      }
    }
    return false;
  }

  static isSimilarToAccount(pwd, ctx = {}) {
    const lower = String(pwd || '').toLowerCase();
    for (const key of ['username', 'name', 'tel', 'email']) {
      let val = String(ctx[key] || '').trim().toLowerCase();
      if (!val) continue;
      if (key === 'email' && val.includes('@')) {
        val = val.split('@')[0];
      }
      if (val.length >= 3 && (lower === val || lower.includes(val))) {
        return true;
      }
    }
    return false;
  }

  static score(password) {
    const s = String(password || '');
    const len = s.length;
    if (!len) return 0;

    let total = 0;
    if (len >= 8) total += 16;
    if (len >= 10) total += 10;
    if (len >= 12) total += 8;
    if (len >= 16) total += 6;

    const hasNum = /\d/.test(s);
    const hasLower = /[a-z]/.test(s);
    const hasUpper = /[A-Z]/.test(s);
    const hasSpec = /[^a-zA-Z0-9\s]/.test(s);
    total += (hasNum ? 10 : 0) + (hasLower ? 10 : 0) + (hasUpper ? 10 : 0) + (hasSpec ? 10 : 0);

    const uniqueRatio = new Set(s.split('')).size / len;
    if (uniqueRatio >= 0.8) total += 12;
    else if (uniqueRatio >= 0.6) total += 8;
    else if (uniqueRatio >= 0.4) total += 4;

    let switches = 0;
    const cat = (c) => (/\d/.test(c) ? 1 : /[a-z]/.test(c) ? 2 : /[A-Z]/.test(c) ? 3 : 4);
    for (let i = 1; i < len; i++) {
      if (cat(s[i]) !== cat(s[i - 1])) switches++;
    }
    const switchRatio = len > 1 ? switches / (len - 1) : 0;
    if (switchRatio >= 0.6) total += 8;
    else if (switchRatio >= 0.4) total += 5;
    else if (switchRatio >= 0.25) total += 3;

    return Math.min(100, total);
  }

  static level(sc) {
    if (sc >= 80) return 'strong';
    if (sc >= 60) return 'medium';
    if (sc >= 40) return 'weak';
    return 'veryweak';
  }

  static async validate(password, context = {}) {
    const policy = await PasswordPolicy.getPolicy();
    return PasswordPolicy.validateWithPolicy(password, policy, context);
  }

  static validateWithPolicy(password, policy, context = {}) {
    const pwd = String(password || '');
    const sc = PasswordPolicy.score(pwd);
    const lv = PasswordPolicy.level(sc);
    const res = { pass: false, valid: false, msg: '', message: '', score: sc, level: lv };
    const finish = (ok, m) => {
      res.pass = ok;
      res.valid = ok;
      res.msg = m;
      res.message = m;
      return res;
    };

    if (!policy || !Number(policy.enabled)) {
      return finish(true, '');
    }

    const minL = parseInt(policy.min_length || 8, 10);
    const maxL = parseInt(policy.max_length || 64, 10);
    if (pwd.length < minL) {
      return finish(false, `密码长度不能少于 ${minL} 位`);
    }
    if (pwd.length > maxL) {
      return finish(false, `密码长度不能超过 ${maxL} 位`);
    }

    const missing = [];
    if (Number(policy.require_number || policy.need_digit) && !/\d/.test(pwd)) missing.push('数字');
    if (Number(policy.require_lower || policy.need_lower) && !/[a-z]/.test(pwd)) missing.push('小写字母');
    if (Number(policy.require_upper || policy.need_upper) && !/[A-Z]/.test(pwd)) missing.push('大写字母');
    if (Number(policy.require_special || policy.need_symbol) && !/[^a-zA-Z0-9\s]/.test(pwd)) missing.push('特殊字符');
    if (missing.length > 0) {
      return finish(false, `密码必须包含：${missing.join('、')}`);
    }

    if (Number(policy.forbid_repeat) && /(.)\1{3,}/.test(pwd)) {
      return finish(false, '密码不可包含 4 个及以上连续相同字符');
    }

    if (Number(policy.forbid_common) && PasswordPolicy.isCommonPassword(pwd)) {
      return finish(false, '密码过于简单或属于常见弱密码，请更换更复杂的密码');
    }

    if (Number(policy.forbid_account || policy.forbid_similar) && PasswordPolicy.isSimilarToAccount(pwd, context)) {
      return finish(false, '密码不可包含用户名、手机号或邮箱信息');
    }

    if (context.oldHash && PasswordPolicy.verify(pwd, context.oldHash)) {
      return finish(false, '新密码不可与当前密码相同');
    }

    return finish(true, '密码强度符合要求');
  }

  static hashPassword(password) {
    const s = String(password || '');
    // 若已是 32 位 hex md5（前端 hex_md5(plain)），拼接 'YF' 取 md5
    if (/^[0-9a-fA-F]{32}$/.test(s)) {
      return crypto.createHash('md5').update(s + 'YF').digest('hex');
    }
    // 若为明文，先 md5 再拼 'YF' 再 md5
    const firstMd5 = crypto.createHash('md5').update(s).digest('hex');
    return crypto.createHash('md5').update(firstMd5 + 'YF').digest('hex');
  }

  static verify(password, hashed) {
    if (!hashed) return false;
    return PasswordPolicy.hashPassword(password) === hashed;
  }

  static async strength(password, context = {}) {
    return PasswordPolicy.validate(password, context);
  }

  static ruleSummary(policy = null) {
    const p = policy || PasswordPolicy.getPolicySync();
    if (!Number(p.enabled)) return '无特殊限制';
    const parts = [`至少 ${p.min_length || 8} 位`];
    if (Number(p.require_number)) parts.push('含数字');
    if (Number(p.require_lower)) parts.push('含小写字母');
    if (Number(p.require_upper)) parts.push('含大写字母');
    if (Number(p.require_special)) parts.push('含特殊字符');
    if (Number(p.forbid_common)) parts.push('不可使用常见弱密码');
    return parts.join('、');
  }
}

module.exports = PasswordPolicy;
