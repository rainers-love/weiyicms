/**
 * 唯一CMS (WeiyiCMS) 核心配置文件
 */
const path = require('path');
const pkg = require('../package.json');

module.exports = {
  appName: '唯一CMS (WeiyiCMS)',
  version: pkg.version,
  port: parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',
  domain: process.env.DOMAIN || 'http://127.0.0.1:3000',

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    database: process.env.DB_NAME || 'weiyicms',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '123456',
    prefix: process.env.DB_PREFIX || 'jz_',
    connectionLimit: 20,
    charset: 'utf8mb4'
  },

  redis: {
    enabled: false,
    host: '127.0.0.1',
    port: 6379,
    auth: null,
    expire: 1800
  },

  APP_DEBUG: process.env.APP_DEBUG === 'true',
  debug: process.env.APP_DEBUG === 'true',
  // 反向代理信任层数（Nginx 反代部署建议为 1，以便准确获取客户端真实 IP）
  trustProxy: process.env.TRUST_PROXY !== undefined ? parseInt(process.env.TRUST_PROXY, 10) || 0 : 1,
  // 后台安全入口配置：可自定义为任意路径（如 'manage'、'admin_sec'、'weiyi-admin' 等），杜绝 /admin 弱入口爆破
  admin_path: process.env.ADMIN_PATH || 'manage',
  // 是否保留 /admin 快捷别名访问（生产环境建议设置 ALLOW_ADMIN_ALIAS=false）
  allow_admin_alias: process.env.ALLOW_ADMIN_ALIAS !== undefined ? process.env.ALLOW_ADMIN_ALIAS === 'true' : true,
  // 后台访问 IP 白名单（留空表示不限制；支持单 IP、CIDR 网段如 192.168.1.0/24、通配符如 192.168.1.*，多个用逗号分隔）
  admin_ip_whitelist: (process.env.ADMIN_IP_WHITELIST || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean),
  // 非白名单 IP 访问后台时的响应状态码（默认 403；设为 404 可隐藏后台入口存在）
  admin_ip_deny_status: parseInt(process.env.ADMIN_IP_DENY_STATUS || '403', 10) === 404 ? 404 : 403,
  File_TXT: '.html',
  File_TXT_HIDE: false,
  CLASS_HIDE_SLASH: false,
  SessionTime: 7200,

  paths: {
    root: path.resolve(__dirname, '..'),
    static: path.resolve(__dirname, '../static'),
    cache: path.resolve(__dirname, '../cache'),
    backup: path.resolve(__dirname, '../backup'),
    adminTpl: path.resolve(__dirname, '../app/admin/t/tpl'),
    homeTplBase: path.resolve(__dirname, '../static')
  }
};
