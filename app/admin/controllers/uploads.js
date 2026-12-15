/**
 * UploadsController 与 CommonController 文件上传与资源管理
 */
const fs = require('fs');
const path = require('path');
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const funcs = require('../../../conf/functions');
const Uploader = require('../../../extend/Uploader');

async function handle(req, res, { ctrl, controller, action }) {
  if (controller === 'Uploads') {
    return Uploader.handleUeditor(req, res);
  }

  if (controller === 'Common') {
    const act = (action || 'uploads').toLowerCase();
    if (act === 'uploads') {
      const file = (req.files && req.files.length) ? (req.files.find(f => f.fieldname === 'file') || req.files[0]) : null;
      if (!file) {
        return ctrl.JsonReturn({ code: 1000, error: '请选择要上传的文件！' });
      }
      const ext = path.extname(file.originalname).toLowerCase().replace(/^\./, '') || 'jpg';
      const webconf = funcs.webConfSync();
      const allowExts = String(webconf.fileType || 'png|jpg|jpeg|gif|bmp|webp|zip|rar|doc|docx|xls|xlsx|pdf|txt')
        .toLowerCase()
        .split(/[|,]/)
        .map(s => s.trim())
        .filter(Boolean);
      if (Uploader.DANGEROUS_EXTS.has(ext) || !allowExts.includes(ext)) {
        return ctrl.JsonReturn({ code: 1002, error: '文件类型不允许上传！' });
      }
      const maxKb = parseInt(webconf.fileSize || 0, 10);
      if (maxKb > 0 && (file.size / 1024) > maxKb) {
        return ctrl.JsonReturn({ code: 1003, error: '文件大小超过网站限制！' });
      }
      const now = new Date();
      const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
      const targetDir = path.join(config.paths.root, 'static/upload', dateStr);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      const filename = `${dateStr}${Math.floor(Math.random() * 9000 + 1000)}.${ext}`;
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
          tid: ctrl.frparam('tid', 6, 0),
          molds: ctrl.frparam('molds', 1, null)
        });
      } catch(e) {}
      return ctrl.JsonReturn({ code: 0, url: relUrl, msg: '上传成功' });
    }
  }
}

module.exports = {
  handle
};
