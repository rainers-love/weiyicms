/**
 * 唯一CMS (WeiyiCMS) 控制器基类与动态模型字段渲染器
 * 对应 frphp/lib/Controller.php + CommonController.php
 */
const WeiyiView = require('./view');
const funcs = require('../conf/functions');
const { M } = require('./db');
const HtmlPurifier = require('../extend/HtmlPurifier');

const homeViewInstance = new WeiyiView({ isAdmin: false });
const adminViewInstance = new WeiyiView({ isAdmin: true });

class BaseController {
  constructor(req, res, options = {}) {
    this.req = req;
    this.res = res;
    this.isAdmin = Boolean(options.isAdmin);
    this.controllerName = options.controller || 'Index';
    this.actionName = options.action || 'index';
    this.tplVars = {
      APP_CONTROLLER: this.controllerName,
      APP_ACTION: this.actionName
    };
    this._responded = false;
  }

  get session() {
    return this.req.session || {};
  }

  get isAjax() {
    return Boolean(
      this.req.xhr ||
      (this.req.headers['x-requested-with'] && this.req.headers['x-requested-with'].toLowerCase() === 'xmlhttprequest') ||
      this.frparam('ajax')
    );
  }

  get isMobile() {
    const ua = this.req.headers['user-agent'] || '';
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  }

  /**
   * 兼容 FrPHP 的参数获取方法 frparam(key, type, defaultVal, method)
   * type: 0=原样/数值, 1=字符串, 2=数组, 3=浮点, 4=富文本HTML, 5=文件名, 6=整型
   */
  frparam(key = null, type = 0, defaultVal = false, method = 'all') {
    const query = this.req.query || {};
    const body = this.req.body || {};
    const params = this.req.params || {};

    let source;
    const m = String(method || 'all').toLowerCase();
    if (m === 'get') {
      source = { ...params, ...query };
    } else if (m === 'post') {
      source = { ...body };
    } else {
      source = { ...params, ...query, ...body };
    }

    if (key === null || key === undefined) {
      return source;
    }

    let val = source[key];
    // 兼容 PHP 表单数组字段名如 tids[]
    if (val === undefined && source[`${key}[]`] !== undefined) {
      val = source[`${key}[]`];
    }

    if (val === undefined || val === null || val === '') {
      if (val === '' && type === 1 && defaultVal === false) return '';
      if (val === '0' || val === 0) {
        // 保留 0
      } else {
        return defaultVal;
      }
    }

    switch (Number(type)) {
      case 0:
        if (typeof val === 'string' && /^-?\d+$/.test(val.trim()) && val.trim().length < 15) {
          return parseInt(val.trim(), 10);
        }
        return val;
      case 1:
        return String(Array.isArray(val) ? val.join(',') : val).trim();
      case 2:
        if (Array.isArray(val)) return val;
        if (typeof val === 'string' && val.length > 0) return [val];
        return defaultVal || [];
      case 3:
        return parseFloat(val) || (defaultVal !== false ? defaultVal : 0);
      case 4:
        return this.isAdmin ? String(val) : HtmlPurifier.purify(String(val));
      case 5:
        return String(val).replace(/[^a-zA-Z0-9_\-.]/g, '');
      case 6:
        return parseInt(val, 10) || (defaultVal !== false ? defaultVal : 0);
      default:
        return val;
    }
  }

  assign(key, value) {
    if (key && typeof key === 'object') {
      Object.assign(this.tplVars, key);
    } else {
      this.tplVars[key] = value;
    }
  }

  async initCommonVars() {
    await funcs.refreshRuntimeStore();
    const webconf = funcs.webConfSync();
    const classtypedata = funcs.classTypeDataSync();
    const classtypetree = funcs.runtimeStore.classtypetree || [];

    this.assign('webconf', webconf);
    this.assign('classtypedata', classtypedata);
    this.assign('classtypetree', classtypetree);
    this.assign('classtypes', classtypetree);
    this.assign('common', '/static/common/');
    const isMobileDevice = Boolean(this.isMobile && Number(webconf.iswap) === 1);
    const tplName = isMobileDevice
      ? (webconf.wap_template || webconf.pc_template || 'cms')
      : (webconf.pc_template || 'cms');
    this.assign('isMobile', isMobileDevice);
    this.assign('current_template', tplName);
    this.assign('tpl', `/static/${tplName}/`);

    if (this.isAdmin) {
      const admin = this.session.admin || null;
      this.assign('admin', admin || { id: 0, gid: 1, isadmin: 1, classcontrol: 0, tids: '0' });
      this.assign('tids', admin?.tids ? `,${admin.tids},` : ',0,');
    } else {
      const member = this.session.member || null;
      this.assign('islogin', Boolean(member && member.id));
      this.assign('member', member || {});
    }
  }

  async display(templateName) {
    if (this._responded) return;
    try {
      await this.initCommonVars();
      const view = this.isAdmin ? adminViewInstance : homeViewInstance;
      const html = await view.render(templateName, this.tplVars);
      this._responded = true;
      this.res.type('html').send(html);
    } catch (e) {
      // 渲染失败只影响当前请求，不能让未捕获的 Promise 拒绝拖垮整个进程
      console.error('[WeiyiCMS View Error]', templateName, e);
      if (!this._responded && !this.res.headersSent) {
        this._responded = true;
        this.res.status(500).type('html').send(
          `<!DOCTYPE html><html><head><meta charset="utf-8"><title>模板渲染错误</title></head>` +
          `<body style="font-family:sans-serif;padding:40px;"><h3>模板渲染错误：${funcs.htmlspecialchars(templateName)}</h3>` +
          `<pre style="color:#c00;white-space:pre-wrap;">${funcs.htmlspecialchars(e.message)}</pre></body></html>`
        );
      }
    }
  }

  JsonReturn(data) {
    if (this._responded) return;
    this._responded = true;
    this.res.json(data);
  }

  Redirect(url) {
    if (this._responded) return;
    this._responded = true;
    this.res.redirect(url || '/');
  }

  Success(msg, url = null, waitSec = 1) {
    if (this._responded) return;
    if (this.isAjax) {
      return this.JsonReturn({ code: 0, status: 1, msg, url });
    }
    this._responded = true;
    const jumpScript = url
      ? `setTimeout(function(){ window.location.href = ${JSON.stringify(url)}; }, ${waitSec * 1000});`
      : `setTimeout(function(){ history.back(); }, ${waitSec * 1000});`;
    this.res.type('html').send(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${funcs.htmlspecialchars(msg)}</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Microsoft YaHei",sans-serif;background:#f5f7fa;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
.box{background:#fff;padding:32px 48px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.08);text-align:center;max-width:420px}
.icon{font-size:48px;color:#16b777;margin-bottom:12px}.msg{font-size:18px;color:#333;margin-bottom:16px}
.link a{color:#1e9fff;text-decoration:none;font-size:14px}</style></head>
<body><div class="box"><div class="icon">✓</div><div class="msg">${funcs.htmlspecialchars(msg)}</div>
<div class="link"><a href="${url || 'javascript:history.back();'}">如果浏览器没有自动跳转，请点击这里</a></div></div>
<script>${jumpScript}</script></body></html>`);
  }

  Error(msg, url = null, waitSec = 2) {
    if (this._responded) return;
    if (this.isAjax) {
      return this.JsonReturn({ code: 1, status: 0, msg, url });
    }
    this._responded = true;
    const jumpScript = url
      ? `setTimeout(function(){ window.location.href = ${JSON.stringify(url)}; }, ${waitSec * 1000});`
      : `setTimeout(function(){ history.back(); }, ${waitSec * 1000});`;
    this.res.type('html').send(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${funcs.htmlspecialchars(msg)}</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Microsoft YaHei",sans-serif;background:#f5f7fa;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
.box{background:#fff;padding:32px 48px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.08);text-align:center;max-width:420px}
.icon{font-size:48px;color:#ff5722;margin-bottom:12px}.msg{font-size:18px;color:#333;margin-bottom:16px}
.link a{color:#1e9fff;text-decoration:none;font-size:14px}</style></head>
<body><div class="box"><div class="icon">✕</div><div class="msg">${funcs.htmlspecialchars(msg)}</div>
<div class="link"><a href="${url || 'javascript:history.back();'}">返回上一页</a></div></div>
<script>${jumpScript}</script></body></html>`);
  }

  /**
   * 后台列表搜索字段组装（对应 CommonController::fields_search）
   */
  async buildFieldsSearch(molds) {
    const cleanMolds = String(molds || 'article').toLowerCase();
    const fieldsList = await M('fields').findAll(
      `molds='${cleanMolds}' AND issearch=1`,
      'orders desc,id asc'
    );
    let fieldsSearchHtml = '';
    const whereParts = [];

    // 获取分类栏目树（确保栏目为规范的下拉选择）
    let classtypetree = funcs.runtimeStore?.classtypetree;
    if (!classtypetree || classtypetree.length === 0) {
      const cRows = await M('classtype').findAll({ isshow: 1 }, 'orders desc,id asc');
      classtypetree = funcs.getTree(funcs.set_class_haschild(cRows || []));
    }

    for (const f of fieldsList) {
      const val = this.frparam(f.field, 1, '');
      const safeTitle = funcs.htmlspecialchars(f.fieldname);
      const safeVal = funcs.htmlspecialchars(val);
      const ft = Number(f.fieldtype);

      // 1. 栏目分类筛选（tid 字段或 fieldtype 为 17, 18, 20, 21 等）
      if (f.field === 'tid' || [13, 17, 18, 20, 21].includes(ft) && (f.field === 'tid' || f.fieldname.includes('栏目'))) {
        let opts = `<option value="">请选择${safeTitle}</option>`;
        const matched = (classtypetree || []).filter(c => !cleanMolds || c.molds === cleanMolds);
        const listToRender = matched.length > 0 ? matched : classtypetree;
        for (const c of listToRender) {
          const sel = String(val) === String(c.id) ? 'selected' : '';
          const indent = '--'.repeat(c.level || 0);
          opts += `<option value="${c.id}" ${sel}>${indent}${funcs.htmlspecialchars(c.classname)}</option>`;
        }
        fieldsSearchHtml += `<div class="layui-input-inline"><select name="${f.field}" lay-search="" class="layui-input">${opts}</select></div>`;
        continue;
      }

      // 2. 推荐属性筛选 (jzattr 字段或 fieldtype 为 16)
      if (f.field === 'jzattr' || (ft === 16 && f.field === 'jzattr')) {
        let opts = `<option value="">请选择${safeTitle}</option>`;
        const attrRows = await M('attr').findAll({ isshow: 1 }, 'id asc');
        for (const a of (attrRows || [])) {
          const sel = String(val) === String(a.id) ? 'selected' : '';
          opts += `<option value="${a.id}" ${sel}>${funcs.htmlspecialchars(a.name)}</option>`;
        }
        fieldsSearchHtml += `<div class="layui-input-inline"><select name="${f.field}" class="layui-input">${opts}</select></div>`;
        continue;
      }

      // 3. 单选下拉 / 多选下拉 / 单选按钮 (7, 8, 12)
      if ([7, 8, 12].includes(ft)) {
        let opts = `<option value="">请选择${safeTitle}</option>`;
        for (const pair of String(f.body || '').split(',').filter(Boolean)) {
          const [label, k] = pair.split('=');
          if (k !== undefined) {
            const sel = String(val) === String(k.trim()) ? 'selected' : '';
            opts += `<option value="${funcs.htmlspecialchars(k.trim())}" ${sel}>${funcs.htmlspecialchars(label.trim())}</option>`;
          }
        }
        fieldsSearchHtml += `<div class="layui-input-inline"><select name="${f.field}" class="layui-input">${opts}</select></div>`;
        if (val !== '' && f.field !== 'isshow') {
          if (ft === 8) {
            whereParts.push(`\`${f.field}\` LIKE '%,${val.replace(/'/g, "\\'")},%'`);
          } else {
            whereParts.push(`\`${f.field}\` = '${val.replace(/'/g, "\\'")}'`);
          }
        }
        continue;
      }

      // 4. 普通文本输入框（如 title 等）
      fieldsSearchHtml += `<div class="layui-input-inline"><input type="text" name="${f.field}" placeholder="请输入${safeTitle}" value="${safeVal}" autocomplete="off" class="layui-input"></div>`;
      if (val !== '' && f.field !== 'title') {
        whereParts.push(`\`${f.field}\` LIKE '%${val.replace(/'/g, "\\'")}%'`);
      }
    }

    return {
      fields_list: fieldsList,
      fields_search: fieldsSearchHtml,
      whereSql: whereParts.join(' AND ')
    };
  }

  /**
   * 渲染后台动态扩展字段表单 HTML（对应 FieldsController::get_fields）
   */
  static async renderFieldsHtml({ tid = 0, molds = 'article', id = 0, isext = 0, isAdmin = true }) {
    const cleanMolds = String(molds || 'article').toLowerCase();
    let data = {};
    if (id > 0) {
      data = (await M(cleanMolds).find({ id: Number(id) })) || {};
    }

    const whereParts = [
      `molds='${cleanMolds}'`,
      `isext=${Number(isext) === 1 ? 1 : 0}`,
      isAdmin ? 'isadmin=1' : 'isshow=1'
    ];

    if (tid && !['orders', 'level', 'level_group', 'tags', 'attr', 'chain', 'collect', 'collect_type', 'links', 'link_type', 'pictures', 'comment'].includes(cleanMolds)) {
      whereParts.push(`(tids LIKE '%,${tid},%' OR tids IS NULL OR tids = '')`);
    }

    const allFields = await M('fields').findAll(whereParts.join(' AND '), 'orders desc,id asc');
    const classtypetree = funcs.runtimeStore.classtypetree || [];
    let html = '';

    for (const v of allFields) {
      const field = v.field;
      if (field === 'id' || field === 'tid') continue;

      const fieldname = funcs.htmlspecialchars(v.fieldname || field);
      const tips = v.tips
        ? `<div class="layui-form-mid layui-word-aux"><i data-info="${funcs.htmlspecialchars(v.tips)}" data-field="f${v.id}" class="layui-sys-icon layui-icon layui-icon-about f${v.id}"></i></div>`
        : '';
      const mustMark = Number(v.ismust) === 1 ? '<span class="x-red">*</span>' : '';
      const layVerify = Number(v.ismust) === 1 ? ' required="" lay-verify="required" ' : '';
      const rawVal = data[field] !== undefined && data[field] !== null ? data[field] : (v.vdata ?? '');
      const val = funcs.htmlspecialchars(String(rawVal));
      const ft = Number(v.fieldtype);
      const rd = Math.random().toString(36).substring(2, 8);

      // 1. 单行文本
      if (ft === 1) {
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <input type="text" id="${field}" value="${val}" name="${field}" ${layVerify} autocomplete="off" class="layui-input">
          </div>
          ${tips}
        </div>`;
      }
      // 2. 多行文本
      else if (ft === 2) {
        html += `<div class="layui-form-item layui-form-text">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-block">
            <textarea class="layui-textarea" id="${field}" name="${field}" ${layVerify}>${val}</textarea>
          </div>
          ${tips}
        </div>`;
      }
      // 3. 富文本编辑器 (现代化 WangEditor 5 + 百度 UEditor 兼容降级，支持实时切换 HTML 源码编辑)
      else if (ft === 3) {
        html += `<div class="layui-form-item layui-form-text">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-block" style="width:100%;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <button type="button" id="btn-toggle-source-${field}${rd}" class="layui-btn layui-btn-xs layui-btn-primary" title="查看并直接编辑HTML源码">
                <i class="layui-icon">&#xe64e;</i> HTML 源码
              </button>
              <span id="editor-mode-tip-${field}${rd}" style="font-size:12px; color:#999;">当前模式：可视化编辑</span>
            </div>
            <div id="wangeditor-wrap-${field}${rd}" style="border: 1px solid #dcdfe6; border-radius: 4px; background:#fff; position: relative; z-index: 10;">
              <div id="wangeditor-toolbar-${field}${rd}" style="border-bottom: 1px solid #eee;"></div>
              <div id="wangeditor-editor-${field}${rd}" style="height: 350px; overflow-y: hidden;"></div>
            </div>
            <div id="ueditor-wrap-${field}${rd}" style="display:none; border: 1px solid #ccc; background:#fff;">
              <script id="editor-${field}${rd}" type="text/plain" style="height: 350px; width:100%;"></script>
            </div>
            <textarea id="editor-content-textarea-${field}${rd}" style="display:none; width:100%; height:350px; font-family:Consolas, Monaco, monospace; font-size:13px; line-height:1.6; padding:10px; border:1px solid #dcdfe6; border-radius:4px; box-sizing:border-box; background:#282c34; color:#abb2bf; resize:vertical;" name="${field}">${funcs.htmlspecialchars(String(rawVal || ''))}</textarea>
          </div>
        </div>
        <script>
        $(document).ready(function(){
          var textareaId = "editor-content-textarea-${field}${rd}";
          var ta = document.getElementById(textareaId);
          var h = ta ? ta.value : "";
          var curEditorInstance = null;

          if (window.wangEditor && window.wangEditor.createEditor) {
            try {
              var ed = window.wangEditor.createEditor({
                selector: "#wangeditor-editor-${field}${rd}",
                html: h || "<p></p>",
                config: {
                  placeholder: "请输入内容...",
                  onChange: function(e) { if (ta) ta.value = e.getHtml(); },
                  MENU_CONF: {
                    uploadImage: {
                      server: "${funcs.U('Common/uploads')}",
                      fieldName: "file",
                      maxFileSize: 50 * 1024 * 1024,
                      customInsert: function(res, insertFn) {
                        if (res && res.code === 0 && res.url) insertFn(res.url, "", "");
                      }
                    }
                  }
                }
              });
              window.wangEditor.createToolbar({ editor: ed, selector: "#wangeditor-toolbar-${field}${rd}" });
              curEditorInstance = ed;
            } catch(e) {}
          }
          if (!curEditorInstance && window.JzUEditor) {
            $("#wangeditor-wrap-${field}${rd}").hide();
            $("#ueditor-wrap-${field}${rd}").show();
            var ue = JzUEditor.create("editor-${field}${rd}", {
              initialContent: h,
              serverUrl: "${funcs.U('Uploads/index')}",
              galleryUrl: "${funcs.U('Sys/pictures')}",
              instanceId: "editor-${field}${rd}",
              height: 350,
              textareaId: textareaId
            });
            curEditorInstance = ue;
            if (ue) {
              ue.addListener("contentChange", function(){
                if (ta) ta.value = (window.JzUEditor && JzUEditor._getContentSafe) ? JzUEditor._getContentSafe(ue) : ue.getContent();
              });
            }
          }

          var isSourceMode_${field}${rd} = false;
          $("#btn-toggle-source-${field}${rd}").on("click", function(){
            if (!isSourceMode_${field}${rd}) {
              var val = "";
              if (curEditorInstance && curEditorInstance.getHtml) {
                val = curEditorInstance.getHtml();
              } else if (curEditorInstance && curEditorInstance.getContent) {
                val = curEditorInstance.getContent();
              } else if (ta) {
                val = ta.value;
              }
              if (ta) ta.value = val;
              $("#wangeditor-wrap-${field}${rd}").hide();
              $("#ueditor-wrap-${field}${rd}").hide();
              $(ta).show();
              $(this).html('<i class="layui-icon">&#xe605;</i> 可视化模式').addClass('layui-btn-normal').removeClass('layui-btn-primary');
              $("#editor-mode-tip-${field}${rd}").text("当前模式：HTML 源码编辑");
              isSourceMode_${field}${rd} = true;
            } else {
              var val2 = ta ? ta.value : "";
              if (curEditorInstance && curEditorInstance.setHtml) {
                curEditorInstance.setHtml(val2);
              } else if (curEditorInstance && curEditorInstance.setContent) {
                curEditorInstance.setContent(val2);
              }
              $(ta).hide();
              $("#wangeditor-wrap-${field}${rd}").show();
              $(this).html('<i class="layui-icon">&#xe64e;</i> HTML 源码').removeClass('layui-btn-normal').addClass('layui-btn-primary');
              $("#editor-mode-tip-${field}${rd}").text("当前模式：可视化编辑");
              isSourceMode_${field}${rd} = false;
            }
          });
        });
        </script>`;
      }
      // 4. 数字
      else if (ft === 4) {
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <input type="number" id="${field}" value="${val || 0}" name="${field}" ${layVerify} autocomplete="off" class="layui-input">
          </div>
          ${tips}
        </div>`;
      }
      // 5. 单图片
      else if (ft === 5) {
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <input name="${field}" placeholder="上传图片" type="text" class="layui-input" id="${field}" ${layVerify} value="${val}" />
            <div class="layui-progress" id="${field}_propress" style="display:none;" lay-filter="${field}_propress" lay-showPercent="yes">
              <div class="layui-progress-bar layui-bg-green" lay-percent="0%"></div>
            </div>
          </div>
          <div class="layui-input-inline">
            <button class="layui-btn layui-btn-primary" id="LAY_${field}_upload" type="button">选择图片</button>
          </div>
          <div class="layui-input-inline">
            <img id="${field}_img" class="img-responsive img-thumbnail" style="max-width: 200px;" src="${val || '/static/cms/nopic.jpg'}" onerror="this.src='/static/cms/nopic.jpg';">
            <button type="button" onclick="deleteImage_auto(this,'${field}')" class="layui-btn layui-btn-sm layui-btn-radius layui-btn-danger" title="删除这张图片">删除</button>
          </div>
          ${tips}
        </div>
        <script>
        layui.use(['upload','layer','element'], function(){
          var upload_${field} = layui.upload;
          var layer = layui.layer;
          var element = layui.element;
          upload_${field}.render({
            elem: '#LAY_${field}_upload',
            url: '/index.php/admins/Common/uploads',
            data: { tid: function(){ return $('#tid').val(); }, molds: '${cleanMolds}' },
            accept: 'images',
            acceptMime: 'image/*',
            before: function(){ $('#${field}_propress').show(); },
            done: function(res){
              if(res.code == 0){
                $('#${field}_img').attr('src', res.url);
                $('#${field}').val(res.url);
                setTimeout(function(){ $('#${field}_propress').hide(); }, 2000);
              } else {
                layer.alert(res.error || res.msg, {icon: 5});
              }
            },
            error: function(){ layer.alert('上传异常！'); }
          });
        });
        </script>`;
      }
      // 6. 多图片图集
      else if (ft === 6) {
        let previewHtml = '';
        if (rawVal) {
          const items = String(rawVal).split('||').filter(Boolean);
          for (const item of items) {
            const [picUrl, picDes] = item.split('|');
            previewHtml += `<div class="upload-icon-img layui-input-inline"><div class="upload-pre-item"><img src="${funcs.htmlspecialchars(picUrl)}" class="img" width="200px" height="200px"><input name="${field}_urls[]" type="text" class="layui-input" value="${funcs.htmlspecialchars(picUrl)}" /><input name="${field}_des[]" type="text" class="layui-input" placeholder="文字描述" value="${funcs.htmlspecialchars(picDes || '')}" /><a class="layui-btn layui-btn-sm layui-btn-radius layui-btn-danger delete_file">删除</a><a class="layui-btn layui-btn-sm layui-btn-radius imgorder" onclick="goleft(this)">左移</a><a class="layui-btn layui-btn-sm layui-btn-radius imgorder" onclick="goright(this)">右移</a></div></div>`;
          }
        }
        html += `<fieldset class="layui-elem-field">
          <legend>${fieldname}</legend>
          <div class="layui-field-box">
            <div class="layui-input-block">
              <div class="site-demo-upbar">
                <button type="button" class="layui-btn" id="LAY_${field}_upload"><i class="layui-icon">&#xe67c;</i>上传图片</button>
                ${tips}
              </div>
            </div>
            <div class="layui-input-block">
              <span class="preview_${field}">${previewHtml}</span>
            </div>
            <div class="layui-progress" id="${field}_propress" style="display:none;" lay-filter="${field}_propress" lay-showPercent="yes">
              <div class="layui-progress-bar layui-bg-green" lay-percent="0%"></div>
            </div>
          </div>
        </fieldset>
        <script>
        layui.use(['upload','layer','element'], function(){
          var upload_${field} = layui.upload;
          var layer = layui.layer;
          var element = layui.element;
          upload_${field}.render({
            elem: '#LAY_${field}_upload',
            url: '/index.php/admins/Common/uploads',
            data: { tid: function(){ return $('#tid').val(); }, molds: '${cleanMolds}' },
            multiple: true,
            accept: 'images',
            acceptMime: 'image/*',
            before: function(){ $('#${field}_propress').show(); },
            done: function(res){
              if(res.code == 0){
                $('.preview_${field}').append('<div class="upload-icon-img layui-input-inline"><div class="upload-pre-item"><img src="' + res.url + '" class="img" width="200px" height="200px"><input name="${field}_urls[]" type="text" class="layui-input" value="' + res.url + '" /><input name="${field}_des[]" type="text" class="layui-input" placeholder="文字描述" value="" /><a class="layui-btn layui-btn-sm layui-btn-radius layui-btn-danger delete_file">删除</a><a class="layui-btn layui-btn-sm layui-btn-radius imgorder" onclick="goleft(this)">左移</a><a class="layui-btn layui-btn-sm layui-btn-radius imgorder" onclick="goright(this)">右移</a></div></div>');
                setTimeout(function(){ $('#${field}_propress').hide(); }, 2000);
              } else {
                layer.alert(res.error || res.msg, {icon: 5});
              }
            }
          });
        });
        </script>`;
      }
      // 7. 单选下拉
      else if (ft === 7) {
        let opts = '';
        for (const pair of String(v.body || '').split(',').filter(Boolean)) {
          const [label, k] = pair.split('=');
          if (k !== undefined) {
            const checked = String(rawVal) === String(k.trim());
            opts += `<option value="${funcs.htmlspecialchars(k.trim())}" ${checked ? 'selected="selected"' : ''}>${funcs.htmlspecialchars(label.trim())}</option>`;
          }
        }
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <select name="${field}" lay-search="" id="${field}">
              <option value="">请选择</option>
              ${opts}
            </select>
          </div>
          ${tips}
        </div>
        <script>layui.use('form', function(){ layui.form.render('select'); });</script>`;
      }
      // 8. 多选复选框
      else if (ft === 8) {
        let boxes = '';
        for (const pair of String(v.body || '').split(',').filter(Boolean)) {
          const [label, k] = pair.split('=');
          if (k !== undefined) {
            const checked = String(rawVal || '').includes(`,${k.trim()},`);
            boxes += `<input type="checkbox" title="${funcs.htmlspecialchars(label.trim())}" name="${field}[]" value="${funcs.htmlspecialchars(k.trim())}" ${checked ? 'checked="checked"' : ''}>`;
          }
        }
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-block">${boxes}</div>
          ${tips}
        </div>
        <script>layui.use('form', function(){ layui.form.render('checkbox'); });</script>`;
      }
      // 9. 单文件附件
      else if (ft === 9) {
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <input name="${field}" type="text" class="layui-input" id="${field}" ${layVerify} value="${val}" />
            <button type="button" class="layui-btn" id="LAY_${field}_upload"><i class="layui-icon">&#xe67c;</i>上传附件</button>
            <button class="layui-btn layui-btn-warm" id="LAY_${field}_gallery" type="button">图库</button>
          </div>
          ${tips}
        </div>
        <script>
        layui.use('upload', function(){
          var upload_${field} = layui.upload;
          upload_${field}.render({
            elem: '#LAY_${field}_upload',
            url: '/index.php/admins/Common/uploads',
            data: { tid: function(){ return $('#tid').val(); }, molds: '${cleanMolds}' },
            accept: 'file',
            done: function(res){
              if(res.code == 0){
                $('#${field}').val(res.url);
              } else {
                layer.alert(res.error || res.msg, {icon: 5});
              }
            }
          });
        });
        </script>`;
      }
      // 10. 多文件附件
      else if (ft === 10) {
        let filesHtml = '';
        if (rawVal) {
          const items = String(rawVal).split('||').filter(Boolean);
          for (const item of items) {
            const [fUrl, fDes] = item.split('|');
            filesHtml += `<div class="upload-icon-img layui-input-inline"><div class="upload-pre-item"><input name="${field}_urls[]" type="text" class="layui-input" value="${funcs.htmlspecialchars(fUrl)}" /><input name="${field}_des[]" type="text" class="layui-input" placeholder="文字描述" value="${funcs.htmlspecialchars(fDes || '')}" /><a class="layui-btn layui-btn-sm layui-btn-radius layui-btn-danger delete_file">删除</a></div></div>`;
          }
        }
        html += `<fieldset class="layui-elem-field">
          <legend>${fieldname}</legend>
          <div class="layui-field-box">
            <div class="layui-input-block">
              <button type="button" class="layui-btn" id="LAY_${field}_upload"><i class="layui-icon">&#xe67c;</i>上传附件</button>
              ${tips}
            </div>
            <div class="layui-input-block">
              <span class="preview_${field}">${filesHtml}</span>
            </div>
          </div>
        </fieldset>
        <script>
        layui.use('upload', function(){
          var upload_${field} = layui.upload;
          upload_${field}.render({
            elem: '#LAY_${field}_upload',
            url: '/index.php/admins/Common/uploads',
            data: { tid: function(){ return $('#tid').val(); }, molds: '${cleanMolds}' },
            multiple: true,
            accept: 'file',
            done: function(res){
              if(res.code == 0){
                $('.preview_${field}').append('<div class="upload-icon-img layui-input-inline"><div class="upload-pre-item"><input name="${field}_urls[]" type="text" class="layui-input" value="' + res.url + '" /><input name="${field}_des[]" type="text" class="layui-input" placeholder="文字描述" value="" /><a class="layui-btn layui-btn-sm layui-btn-radius layui-btn-danger delete_file">删除</a></div></div>');
              }
            }
          });
        });
        </script>`;
      }
      // 11. 时间戳
      else if (ft === 11) {
        const timeVal = rawVal && !isNaN(Number(rawVal)) && Number(rawVal) > 0
          ? funcs.date('Y-m-d H:i:s', Number(rawVal))
          : (rawVal || funcs.date('Y-m-d H:i:s'));
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <input id="laydate_${field}" value="${funcs.htmlspecialchars(timeVal)}" name="${field}" ${layVerify} autocomplete="off" class="layui-input">
          </div>
          ${tips}
        </div>
        <script>
        layui.use('laydate', function(){
          layui.laydate.render({ elem: '#laydate_${field}', type: 'datetime', trigger: 'click' });
        });
        </script>`;
      }
      // 12. 单选按钮 radio
      else if (ft === 12) {
        let radios = '';
        for (const pair of String(v.body || '').split(',').filter(Boolean)) {
          const [label, k] = pair.split('=');
          if (k !== undefined) {
            const checked = String(rawVal) === String(k.trim());
            radios += `<input type="radio" name="${field}" value="${funcs.htmlspecialchars(k.trim())}" title="${funcs.htmlspecialchars(label.trim())}" ${checked ? 'checked="checked"' : ''}>`;
          }
        }
        html += `<div class="layui-form-item" pane>
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">${radios}</div>
          ${tips}
        </div>
        <script>layui.use('form', function(){ layui.form.render('radio'); });</script>`;
      }
      // 13. 单选关联 (xmSelect) & 21. 绑定栏目单选
      else if (ft === 13 || ft === 21) {
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <input type="hidden" id="${field}" name="${field}" value="${val}">
            <div id="${field}_xmselect"></div>
          </div>
          ${tips}
        </div>
        <script>
        var ${field}_xmselect = xmSelect.render({
          el: "#${field}_xmselect",
          autoRow: true,
          toolbar: { show: true },
          list: ["ALL", "CLEAR"],
          filterable: true,
          radio: true,
          remoteSearch: true,
          remoteMethod: function(val, cb, show){
            $.get("/index.php/admins/Fields/getSelect", { id: "${v.id}", key: val }, function(res){
              if(res.code == 0 && res.data){ cb(res.data); } else { cb([]); }
            }, "json");
          },
          on: function(r){
            if(r["arr"] && r["arr"].length > 0){
              $("#${field}").val(r["arr"][0].value);
            } else {
              $("#${field}").val("");
            }
          }
        });
        $.get("/index.php/admins/Fields/getSelect", { id: "${v.id}", value: "${val}", check: 1 }, function(res){
          if(res.code == 0 && res.data && res.data.length){
            ${field}_xmselect.setValue(res.data);
            $("#${field}").val("${val}");
          }
        }, "json");
        </script>`;
      }
      // 14. 小数
      else if (ft === 14) {
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <input type="text" id="${field}" value="${val}" name="${field}" ${layVerify} autocomplete="off" class="layui-input">
          </div>
          ${tips}
        </div>`;
      }
      // 15. 多行录入
      else if (ft === 15) {
        let linesHtml = '';
        if (rawVal) {
          const lines = String(rawVal).split('||').filter(Boolean);
          for (const line of lines) {
            linesHtml += `<div class="layui-input-block" style="margin-bottom:8px;"><input type="text" style="width:500px;" value="${funcs.htmlspecialchars(line)}" name="${field}[]" autocomplete="off" class="layui-input layui-input-inline"><button type="button" class="layui-btn layui-btn-danger layui-btn-sm layui-input-inline ${field}_del">删除</button></div>`;
          }
        } else {
          linesHtml = `<div class="layui-input-block" style="margin-bottom:8px;"><input type="text" style="width:500px;" value="" name="${field}[]" autocomplete="off" class="layui-input"></div>`;
        }
        html += `<fieldset class="layui-elem-field">
          <legend>${fieldname}</legend>
          <div class="layui-field-box">
            <div class="layui-input-block" id="${field}_space">${linesHtml}</div>
            <div class="layui-form-mid layui-word-aux"><button type="button" class="layui-btn" id="${field}_add">新增</button>${tips}</div>
          </div>
        </fieldset>
        <script>
        $(document).ready(function(){
          $("#${field}_add").click(function(){
            var h = '<div class="layui-input-block" style="margin-bottom:8px;"><input type="text" style="width:500px;" value="" name="${field}[]" autocomplete="off" class="layui-input layui-input-inline"><button type="button" class="layui-btn layui-btn-danger layui-btn-sm layui-input-inline ${field}_del">删除</button></div>';
            $("#${field}_space").append(h);
          });
          $(document).on("click", ".${field}_del", function(){ $(this).parent().remove(); });
        });
        </script>`;
      }
      // 16. 多选关联 (xmSelect) & 20. 绑定栏目多选
      else if (ft === 16 || ft === 20) {
        const cleanVal = String(rawVal || '').replace(/^,|,$/g, '');
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <input type="hidden" id="${field}" name="${field}" value="${funcs.htmlspecialchars(cleanVal)}">
            <div id="${field}_xmselect"></div>
          </div>
          ${tips}
        </div>
        <script>
        var ${field}_xmselect = xmSelect.render({
          el: "#${field}_xmselect",
          autoRow: true,
          toolbar: { show: true },
          list: ["ALL", "CLEAR"],
          filterable: true,
          remoteSearch: true,
          remoteMethod: function(val, cb, show){
            $.get("/index.php/admins/Fields/getSelect", { id: "${v.id}", key: val }, function(res){
              if(res.code == 0 && res.data){ cb(res.data); } else { cb([]); }
            }, "json");
          },
          on: function(r){
            var s = [];
            for(var i=0; i<r["arr"].length; i++){ s.push(r["arr"][i].value); }
            $("#${field}").val(s.join(","));
          }
        });
        $.get("/index.php/admins/Fields/getSelect", { id: "${v.id}", value: "${funcs.htmlspecialchars(cleanVal)}", check: 1 }, function(res){
          if(res.code == 0 && res.data && res.data.length){
            ${field}_xmselect.setValue(res.data);
            $("#${field}").val("${funcs.htmlspecialchars(cleanVal)}");
          }
        }, "json");
        </script>`;
      }
      // 18. 副栏目 (tids xmSelect)
      else if (ft === 18) {
        const tidsItems = classtypetree
          .filter((vv) => vv.molds === cleanMolds)
          .map((vv) => ({ name: `${'--'.repeat(vv.level || 0)}${vv.classname}`, value: vv.id }));
        const curTids = String(data.tids || '').split(',').filter(Boolean);
        const tidsSelected = tidsItems.filter((it) => curTids.includes(String(it.value)));

        html += `<div class="layui-form-item">
          <label for="tids" class="layui-form-label">副栏目</label>
          <div class="layui-input-inline">
            <div id="tids"></div>
          </div>
        </div>
        <script>
        var tids_obj = xmSelect.render({
          el: "#tids",
          language: "zn",
          toolbar: { show: true },
          list: ["ALL", "CLEAR"],
          data: ${JSON.stringify(tidsItems)}
        });
        tids_obj.setValue(${JSON.stringify(tidsSelected)});
        </script>`;
      }
      // 19. TAG 标签 (tagsInput)
      else if (ft === 19) {
        const cleanTag = String(rawVal || '').replace(/^,|,$/g, '');
        html += `<div class="layui-form-item layui-form-text">
          <label for="${field}" class="layui-form-label">${fieldname} [ 按Enter回车自动添加 ]</label>
          <div class="layui-input-block">
            <input id="${field}" type="text" class="${field}" name="${field}" value="${funcs.htmlspecialchars(cleanTag)}" autocomplete="off" class="layui-input" />
          </div>
        </div>
        <script>
        $(function(){
          if ($("#${field}").tagsInput) {
            $("#${field}").tagsInput({ width: "auto", defaultText: "添加一个标签" });
          }
        });
        </script>`;
      }
      // 兜底：单行文本
      else {
        html += `<div class="layui-form-item">
          <label for="${field}" class="layui-form-label">${mustMark}${fieldname}</label>
          <div class="layui-input-inline">
            <input type="text" id="${field}" value="${val}" name="${field}" ${layVerify} autocomplete="off" class="layui-input">
          </div>
          ${tips}
        </div>`;
      }
    }

    return html;
  }
}

module.exports = BaseController;
