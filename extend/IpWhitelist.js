/**
 * 唯一CMS (WeiyiCMS) 后台访问 IP 白名单校验模块 (IpWhitelist)
 * 支持：
 * - 精确 IPv4 / IPv6（如 123.45.67.89、::1）
 * - IPv4 CIDR 网段（如 192.168.1.0/24、10.0.0.0/8）
 * - IPv4 通配符（如 192.168.1.*）
 * - 自动兼容 ::ffff: IPv4 映射前缀与本地回环地址
 */

function normalizeIp(rawIp) {
  let ip = String(rawIp || '').trim();
  if (!ip) return '';
  // 若传入 X-Forwarded-For 列表，取首个客户端 IP
  if (ip.includes(',')) {
    ip = ip.split(',')[0].trim();
  }
  // 去掉 IPv4-mapped IPv6 前缀 ::ffff:
  if (ip.toLowerCase().startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return ip;
}

function getClientIp(req) {
  if (!req) return '';
  return normalizeIp(req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || '');
}

function parseRules(input) {
  if (!input) return [];
  const rawList = Array.isArray(input)
    ? input
    : String(input).split(/[\s,;]+/);
  return rawList.map((item) => String(item || '').trim()).filter(Boolean);
}

function ipv4ToInt(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = (num << 8) | n;
  }
  return num >>> 0;
}

function isLoopback(ip) {
  return ip === '127.0.0.1' || ip === '::1' || ip === 'localhost';
}

function matchCidr(clientIp, rule) {
  const [netIp, prefixStr] = rule.split('/');
  if (!netIp || !/^\d{1,2}$/.test(prefixStr)) return false;
  const prefix = Number(prefixStr);
  if (prefix < 0 || prefix > 32) return false;
  const clientInt = ipv4ToInt(clientIp);
  const netInt = ipv4ToInt(netIp);
  if (clientInt === null || netInt === null) return false;
  if (prefix === 0) return true;
  const mask = (~0 << (32 - prefix)) >>> 0;
  return ((clientInt & mask) >>> 0) === ((netInt & mask) >>> 0);
}

function matchWildcard(clientIp, rule) {
  const ipParts = clientIp.split('.');
  const ruleParts = rule.split('.');
  if (ipParts.length !== 4 || ruleParts.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    if (ruleParts[i] === '*') continue;
    if (ruleParts[i] !== ipParts[i]) return false;
  }
  return true;
}

function matchRule(clientIp, rawRule) {
  const ip = normalizeIp(clientIp);
  const rule = normalizeIp(rawRule);
  if (!ip || !rule) return false;
  if (rule === '*') return true;
  if (ip.toLowerCase() === rule.toLowerCase()) return true;
  // 本地回环互认（配置 127.0.0.1 或 ::1 时兼容 localhost 访问）
  if (isLoopback(ip) && isLoopback(rule)) return true;
  if (rule.includes('/')) return matchCidr(ip, rule);
  if (rule.includes('*')) return matchWildcard(ip, rule);
  return false;
}

/**
 * 校验请求是否允许访问后台
 * @param {import('express').Request|string} reqOrIp Express req 或 IP 字符串
 * @param {string|string[]} rules 白名单规则（为空表示不启用限制，默认放行）
 */
function check(reqOrIp, rules) {
  const ip = typeof reqOrIp === 'string' ? normalizeIp(reqOrIp) : getClientIp(reqOrIp);
  const parsed = parseRules(rules);
  if (parsed.length === 0) {
    return { allowed: true, ip, matchedRule: null, enforced: false };
  }
  for (const rule of parsed) {
    if (matchRule(ip, rule)) {
      return { allowed: true, ip, matchedRule: rule, enforced: true };
    }
  }
  return { allowed: false, ip, matchedRule: null, enforced: true };
}

module.exports = {
  normalizeIp,
  getClientIp,
  parseRules,
  matchRule,
  check
};
