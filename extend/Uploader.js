/**
 * 唯一CMS (WeiyiCMS) 安全上传与 UEditor 1.4.3 协议处理器 (Uploader)
 * 对应 frphp/extend/Uploader.class.php + UploadsController.php
 * 内置：
 * 1. 43 项高危脚本扩展名黑名单 + 双扩展名拦截
 * 2. 图片文件头魔数 (Magic Bytes) 真实性校验 + PHP/脚本代码特征扫描
 * 3. 远程抓图 SSRF 防护（拦截回环/内网/云元数据 IP）
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises;
const http = require('http');
const https = require('https');
const config = require('../conf/config');
const { M } = require('../core/db');

class Uploader {
  static DANGEROUS_EXTS = new Set([
    'php', 'php3', 'php4', 'php5', 'php7', 'php8', 'phtml', 'phar', 'pht',
    'asp', 'aspx', 'ascx', 'ashx', 'asmx', 'cer', 'asa', 'cdx',
    'jsp', 'jspx', 'jspf', 'jsf', 'do', 'action',
    'sh', 'bash', 'cgi', 'pl', 'py', 'rb', 'exe', 'dll', 'bat', 'cmd', 'vbs', 'ps1',
    'htaccess', 'user.ini', 'ini', 'conf', 'svg', 'shtml', 'html', 'htm', 'js'
  ]);

  static IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'ico']);

  static getUeditorConfig() {
    return {
      imageActionName: 'uploadimage',
      imageFieldName: 'upfile',
      imageMaxSize: 1024 * 1024 * 100,
      imageAllowFiles: ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.ico'],
      imageCompressEnable: true,
      imageCompressBorder: 1600,
      imageInsertAlign: 'none',
      imageUrlPrefix: '',

      scrawlActionName: 'uploadscrawl',
      scrawlFieldName: 'upfile',
      scrawlMaxSize: 1024 * 1024 * 5,
      scrawlUrlPrefix: '',
      scrawlInsertAlign: 'none',
      scrawlAllowFiles: ['.png', '.jpg', '.jpeg', '.gif', '.bmp'],

      snapscreenActionName: 'uploadimage',
      snapscreenUrlPrefix: '',
      snapscreenInsertAlign: 'none',

      catcherLocalDomain: ['img.baidu.com'],
      catcherActionName: 'catchimage',
      catcherFieldName: 'source',
      catcherUrlPrefix: '',
      catcherMaxSize: 1024 * 1024 * 20,
      catcherAllowFiles: ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp'],

      videoActionName: 'uploadvideo',
      videoFieldName: 'upfile',
      videoUrlPrefix: '',
      videoMaxSize: 1024 * 1024 * 1000,
      videoAllowFiles: [
        '.flv', '.swf', '.mkv', '.avi', '.rm', '.rmvb', '.mpeg', '.mpg',
        '.ogg', '.ogv', '.mov', '.wmv', '.mp4', '.webm', '.mp3', '.wav', '.mid', '.m4a', '.aac'
      ],

      fileActionName: 'uploadfile',
      fileFieldName: 'upfile',
      fileUrlPrefix: '',
      fileMaxSize: 1024 * 1024 * 500,
      fileAllowFiles: [
        '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp',
        '.flv', '.mkv', '.avi', '.rm', '.rmvb', '.mpeg', '.mpg',
        '.ogg', '.ogv', '.mov', '.wmv', '.mp4', '.webm', '.mp3', '.wav', '.mid',
        '.rar', '.zip', '.tar', '.gz', '.7z', '.bz2', '.cab', '.iso',
        '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.pdf', '.txt', '.md', '.csv'
      ],

      imageManagerActionName: 'listimage',
      imageManagerListPath: '/static/upload/',
      imageManagerListSize: 20,
      imageManagerUrlPrefix: '',
      imageManagerInsertAlign: 'none',
      imageManagerAllowFiles: ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp'],

      fileManagerActionName: 'listfile',
      fileManagerListPath: '/static/upload/',
      fileManagerUrlPrefix: '',
      fileManagerListSize: 20,
      fileManagerAllowFiles: [
        '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp',
        '.mp4', '.mp3', '.wav', '.rar', '.zip', '.tar', '.gz', '.7z',
        '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.pdf', '.txt', '.md'
      ]
    };
  }

  /**
   * 校验文件名与扩展名是否安全
   */
  static validateFilename(originalName, allowedExts = null) {
    const base = path.basename(String(originalName || '')).replace(/[\\/\x00]/g, '');
    if (!base || base.startsWith('.')) {
      return { ok: false, msg: '非法文件名' };
    }
    const parts = base.toLowerCase().split('.');
    if (parts.length < 2) {
      return { ok: false, msg: '文件缺少扩展名' };
    }
    const ext = parts[parts.length - 1];
    // 检查双扩展名或主扩展名是否命中黑名单
    for (let i = 1; i < parts.length; i++) {
      if (Uploader.DANGEROUS_EXTS.has(parts[i])) {
        return { ok: false, msg: `禁止上传脚本或高危类型文件 (.${parts[i]})` };
      }
    }
    if (allowedExts && !allowedExts.includes('.' + ext) && !allowedExts.includes(ext)) {
      return { ok: false, msg: `不允许的文件扩展名 (.${ext})` };
    }
    return { ok: true, ext, base };
  }

  /**
   * 校验图片文件真实性（检查 Magic Bytes 文件头 + 扫描脚本标签）
   */
  static isRealImage(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 8) return false;
    // 检查是否包含 PHP/script 代码标签
    const sample = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('latin1');
    if (/<\?php|<\?=|<script\b/i.test(sample)) {
      return false;
    }

    // PNG: 89 50 4E 47
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return true;
    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;
    // GIF: GIF87a / GIF89a
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return true;
    // BMP: 42 4D
    if (buffer[0] === 0x42 && buffer[1] === 0x4d) return true;
    // WEBP: RIFF....WEBP
    if (
      buffer.length >= 12 &&
      buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
      buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
    ) {
      return true;
    }
    // ICO: 00 00 01 00
    if (buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x01 && buffer[3] === 0x00) return true;

    return false;
  }

  static getSaveTarget(ext) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const relDir = `/static/upload/${y}/${m}/${d}`;
    const absDir = path.join(config.paths.root, relDir);
    if (!fs.existsSync(absDir)) {
      fs.mkdirSync(absDir, { recursive: true });
    }
    const rand = Date.now().toString() + crypto.randomInt(1000, 9999).toString();
    const filename = `${rand}.${ext}`;
    return {
      filename,
      relUrl: `${relDir}/${filename}`,
      absPath: path.join(absDir, filename)
    };
  }

  static async saveUploadedBuffer(buffer, originalName, allowedExts = null, meta = {}) {
    const check = Uploader.validateFilename(originalName, allowedExts);
    if (!check.ok) {
      return { state: check.msg, code: 1, msg: check.msg };
    }
    const { ext, base } = check;
    if (Uploader.IMAGE_EXTS.has(ext) && !Uploader.isRealImage(buffer)) {
      const msg = '图片文件内容校验失败：非法的图像文件头或包含危险代码';
      return { state: msg, code: 1, msg };
    }

    const target = Uploader.getSaveTarget(ext);
    await fs.promises.writeFile(target.absPath, buffer);

    try {
      await M('pictures').withoutLog().add({
        litpic: target.relUrl,
        addtime: Math.floor(Date.now() / 1000),
        userid: meta.userid || 1,
        size: Math.ceil(buffer.length / 1024),
        filetype: ext,
        tid: meta.tid || 0,
        molds: meta.molds || ''
      });
    } catch (e) {}

    return {
      state: 'SUCCESS',
      code: 0,
      msg: '上传成功',
      url: target.relUrl,
      title: target.filename,
      original: base,
      type: '.' + ext,
      size: buffer.length
    };
  }

  /**
   * 适配 multer file 对象的安全上传封装（供前台 /common/uploads 等路由调用）
   */
  static async saveUploadedFile(file, meta = {}) {
    if (!file || !Buffer.isBuffer(file.buffer)) {
      return { ok: false, error: '无效的上传文件' };
    }
    const funcs = require('../conf/functions');
    const webconf = funcs.webConfSync ? funcs.webConfSync() : {};
    const allowExts = String(webconf.fileType || 'png|jpg|jpeg|gif|bmp|webp|zip|rar|doc|docx|xls|xlsx|pdf|txt')
      .toLowerCase()
      .split(/[|,]/)
      .map((s) => s.trim().replace(/^\./, ''))
      .filter(Boolean);
    const maxKb = parseInt(webconf.fileSize || 0, 10);
    if (maxKb > 0 && (file.size / 1024) > maxKb) {
      return { ok: false, error: '文件大小超过网站限制' };
    }
    const res = await Uploader.saveUploadedBuffer(file.buffer, file.originalname, allowExts, meta);
    if (res.code !== 0) {
      return { ok: false, error: res.msg || '文件校验未通过' };
    }
    return { ok: true, url: res.url, title: res.title, size: res.size };
  }

  static async saveScrawlBase64(base64Data, meta = {}) {
    const raw = String(base64Data || '').replace(/^data:image\/\w+;base64,/, '');
    if (!raw) return { state: '涂鸦数据为空' };
    const buffer = Buffer.from(raw, 'base64');
    return Uploader.saveUploadedBuffer(buffer, 'scrawl.png', ['.png'], meta);
  }

  static isPrivateOrReservedIp(ip) {
    const s = String(ip || '').trim();
    if (!s) return true;
    if (s === '::1' || s === '0.0.0.0' || s.startsWith('fe80:') || s.startsWith('fc00:') || s.startsWith('fd00:')) {
      return true;
    }
    const parts = s.split('.').map((n) => parseInt(n, 10));
    if (parts.length === 4 && parts.every((n) => !isNaN(n))) {
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a >= 224) return true;
    }
    return false;
  }

  static async catchRemoteImage(sourceUrl, meta = {}) {
    let parsed;
    try {
      parsed = new URL(String(sourceUrl || ''));
    } catch (e) {
      return { state: '链接不是合法的 URL', source: sourceUrl };
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { state: '仅支持 http/https 协议', source: sourceUrl };
    }
    let addresses = [];
    try {
      const res = await dns.lookup(parsed.hostname, { all: true });
      addresses = res.map((r) => r.address);
    } catch (e) {
      return { state: 'DNS 解析失败', source: sourceUrl };
    }
    if (addresses.length === 0 || addresses.some((ip) => Uploader.isPrivateOrReservedIp(ip))) {
      return { state: '非法内网或保留 IP 地址，已拦截 SSRF 请求', source: sourceUrl };
    }

    const extMatch = parsed.pathname.toLowerCase().match(/\.(png|jpg|jpeg|gif|bmp|webp)$/);
    const ext = extMatch ? extMatch[1] : 'jpg';

    return new Promise((resolve) => {
      const client = parsed.protocol === 'https:' ? https : http;
      const req = client.get(
        parsed.toString(),
        { timeout: 8000 },
        (res) => {
          if (res.statusCode !== 200) {
            resolve({ state: `远程状态码异常 (${res.statusCode})`, source: sourceUrl });
            return;
          }
          const chunks = [];
          let total = 0;
          res.on('data', (chunk) => {
            total += chunk.length;
            if (total > 10 * 1024 * 1024) {
              req.destroy();
              resolve({ state: '远程图片超过大小限制', source: sourceUrl });
              return;
            }
            chunks.push(chunk);
          });
          res.on('end', async () => {
            const buffer = Buffer.concat(chunks);
            const saved = await Uploader.saveUploadedBuffer(buffer, `remote.${ext}`, Uploader.getUeditorConfig().catcherAllowFiles, meta);
            resolve({ ...saved, source: sourceUrl });
          });
        }
      );
      req.on('error', () => resolve({ state: '远程抓取失败', source: sourceUrl }));
      req.on('timeout', () => {
        req.destroy();
        resolve({ state: '远程抓取超时', source: sourceUrl });
      });
    });
  }

  static listFiles(allowExts, start = 0, size = 20) {
    const uploadDir = path.join(config.paths.root, 'static/upload');
    const allFiles = [];
    const extSet = new Set(allowExts.map((e) => e.replace(/^\./, '').toLowerCase()));

    function walk(dir) {
      if (!fs.existsSync(dir)) return;
      const items = fs.readdirSync(dir);
      for (const it of items) {
        const full = path.join(dir, it);
        const stat = fs.statSync(full);
        if (stat.isDirectory()) {
          walk(full);
        } else {
          const ext = path.extname(it).replace(/^\./, '').toLowerCase();
          if (extSet.has(ext)) {
            const rel = '/' + path.relative(config.paths.root, full).replace(/\\/g, '/');
            allFiles.push({
              url: rel,
              mtime: Math.floor(stat.mtimeMs / 1000)
            });
          }
        }
      }
    }

    walk(uploadDir);
    allFiles.sort((a, b) => b.mtime - a.mtime);
    const slice = allFiles.slice(start, start + size);
    return {
      state: slice.length ? 'SUCCESS' : 'no match file',
      list: slice,
      start,
      total: allFiles.length
    };
  }

  /**
   * 统一处理百度 UEditor 1.4.3 服务端所有协议请求 (UploadsController)
   */
  static async handleUeditor(req, res) {
    const action = req.query.action || req.body.action || '';
    const configData = Uploader.getUeditorConfig();

    if (action === 'config') {
      if (req.query.callback) {
        return res.send(`${req.query.callback}(${JSON.stringify(configData)})`);
      }
      return res.json(configData);
    }

    // 1. 上传图片 / 涂鸦 / 视频 / 文件
    if (['uploadimage', 'uploadscrawl', 'uploadvideo', 'uploadfile'].includes(action)) {
      try {
        let file = null;
        if (req.files && req.files.length) {
          file = req.files.find((f) => f.fieldname === 'upfile') || req.files[0];
        }

        // 涂鸦上传可能为 base64 字符串
        if (!file && action === 'uploadscrawl' && req.body.upfile) {
          const b64 = String(req.body.upfile).replace(/^data:image\/\w+;base64,/, '');
          const buf = Buffer.from(b64, 'base64');
          file = {
            buffer: buf,
            originalname: `scrawl_${Date.now()}.png`,
            mimetype: 'image/png',
            size: buf.length
          };
        }

        if (!file) {
          return res.json({ state: '未接收到上传文件' });
        }

        const ext = path.extname(file.originalname).toLowerCase().replace(/^\./, '') || 'jpg';
        if (Uploader.DANGEROUS_EXTS.has(ext)) {
          return res.json({ state: '文件类型不允许上传' });
        }

        const now = new Date();
        const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const targetDir = path.join(config.paths.root, 'static/upload', dateStr);
        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }

        const filename = `${Date.now()}_${Math.floor(Math.random() * 9000 + 1000)}.${ext}`;
        const targetPath = path.join(targetDir, filename);
        fs.writeFileSync(targetPath, file.buffer);

        const relUrl = `/static/upload/${dateStr}/${filename}`;
        const adminId = req.session?.admin?.id || 1;
        const sizeKb = Math.round((file.size / 1024) * 100) / 100;

        try {
          await M('pictures').add({
            litpic: relUrl,
            addtime: Math.floor(Date.now() / 1000),
            userid: adminId,
            size: sizeKb,
            filetype: ext,
            tid: Number(req.body.tid || req.query.tid || 0),
            molds: String(req.body.molds || req.query.molds || 'article')
          });
        } catch (e) {}

        const result = {
          state: 'SUCCESS',
          url: relUrl,
          title: filename,
          original: file.originalname,
          type: `.${ext}`,
          size: file.size
        };

        if (req.query.callback) {
          return res.send(`${req.query.callback}(${JSON.stringify(result)})`);
        }
        return res.json(result);
      } catch (err) {
        return res.json({ state: '上传失败: ' + err.message });
      }
    }

    // 2. 列出已上传图片 / 文件
    if (['listimage', 'listfile'].includes(action)) {
      const allowExts = action === 'listimage' ? configData.imageManagerAllowFiles : configData.fileManagerAllowFiles;
      const start = parseInt(req.query.start || 0, 10);
      const size = parseInt(req.query.size || 20, 10);
      const resList = Uploader.listFiles(allowExts, start, size);
      if (req.query.callback) {
        return res.send(`${req.query.callback}(${JSON.stringify(resList)})`);
      }
      return res.json(resList);
    }

    // 3. 抓取远程图片
    if (action === 'catchimage') {
      const sources = req.body.source || req.query.source || [];
      const list = Array.isArray(sources) ? sources : [sources];
      const results = [];
      for (const s of list) {
        const r = await Uploader.catchRemoteImage(s);
        results.push(r);
      }
      const catchResult = { state: results.length ? 'SUCCESS' : 'FAIL', list: results };
      if (req.query.callback) {
        return res.send(`${req.query.callback}(${JSON.stringify(catchResult)})`);
      }
      return res.json(catchResult);
    }

    return res.json({ state: '请求地址出错' });
  }
}

module.exports = Uploader;
