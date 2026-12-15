/**
 * UploadsController 与 CommonController 文件上传与资源管理
 */
const funcs = require('../../../conf/functions');
const Uploader = require('../../../extend/Uploader');

async function handle(req, res, { ctrl, controller, action }) {
  if (controller === 'Uploads') {
    return Uploader.handleUeditor(req, res);
  }

  if (controller === 'Common') {
    const act = (action || 'uploads').toLowerCase();
    if (act === 'uploads') {
      const file = (req.files && req.files.length)
        ? (req.files.find((f) => f.fieldname === 'file') || req.files[0])
        : null;
      if (!file) {
        return ctrl.JsonReturn({ code: 1000, error: '请选择要上传的文件！' });
      }

      const webconf = funcs.webConfSync();
      const allowExts = String(webconf.fileType || 'png|jpg|jpeg|gif|bmp|webp|zip|rar|doc|docx|xls|xlsx|pdf|txt')
        .toLowerCase()
        .split(/[|,]/)
        .map((s) => s.trim().replace(/^\./, ''))
        .filter(Boolean);

      const maxKb = parseInt(webconf.fileSize || 0, 10);
      if (maxKb > 0 && (file.size / 1024) > maxKb) {
        return ctrl.JsonReturn({ code: 1003, error: '文件大小超过网站限制！' });
      }

      // 复用 Uploader 统一执行双扩展名拦截、黑名单校验、图片魔数探测与脚本特征扫描
      const result = await Uploader.saveUploadedBuffer(file.buffer, file.originalname, allowExts, {
        userid: req.session?.admin?.id || 1,
        tid: ctrl.frparam('tid', 6, 0),
        molds: ctrl.frparam('molds', 1, '')
      });

      if (result.code !== 0) {
        return ctrl.JsonReturn({ code: 1002, error: result.msg || '文件校验未通过！' });
      }
      return ctrl.JsonReturn({ code: 0, url: result.url, msg: '上传成功' });
    }
  }
}

module.exports = {
  handle
};
