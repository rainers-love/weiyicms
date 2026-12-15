/**
 * 唯一CMS (WeiyiCMS) 异步模板编译引擎 (WeiyiView)
 * 同时兼容：
 * 1. zfc 专属命名空间标签：{zfc:loop}、{zfc:screen}、{zfc:nav}、{zfc:links}、{zfc:banner}、{zfc:tags}、{zfc:config}、{zfc:field}、{zfc:geo}、{zfc:date}、{zfc:include}
 * 2. 经典通用模板标签：{loop}、{screen}、{foreach}、{for}、{if}/{else if}/{else}、{fun}、{$var}、{php .../}、{include="..."}、{__CONST__}、{!--...--}
 */
const fs = require('fs');
const path = require('path');
const config = require('../conf/config');
const { M } = require('./db');
const Page = require('./page');
const funcs = require('../conf/functions');
const Geo = require('../extend/Geo');
const PasswordPolicy = require('../extend/PasswordPolicy');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

class WeiyiView {
  constructor(options = {}) {
    this.isAdmin = Boolean(options.isAdmin);
    this.tplDir = options.tplDir || (this.isAdmin ? config.paths.adminTpl : path.join(config.paths.homeTplBase, 'cms'));
    this.compiledCache = new Map();
  }

  /**
   * 解析并读取模板文件
   */
  getTemplateRoot(themeOverride = null) {
    if (this.isAdmin) return config.paths.adminTpl;
    const theme = themeOverride || (funcs.webConfSync && funcs.webConfSync('pc_template')) || 'cms';
    return path.join(config.paths.homeTplBase, theme);
  }

  resolveTemplatePath(name, themeOverride = null) {
    let clean = String(name || '').replace(/^@/, '').trim();
    // 安全防范：严格阻断路径穿越符 (../)
    clean = clean.replace(/\\/g, '/');
    if (clean.includes('../') || clean.includes('/..') || clean.includes('\0')) {
      return null;
    }

    const tplRoot = this.getTemplateRoot(themeOverride);

    const baseName = path.basename(tplRoot);
    if (!this.isAdmin && clean.startsWith(baseName + '/')) {
      clean = clean.slice(baseName.length + 1);
    }

    const candidates = [];
    const subdirs = this.isAdmin ? ['common', 'content', 'user', 'system', 'interactive', 'extension'] : ['common'];

    if (path.isAbsolute(clean)) {
      candidates.push(clean, clean + '.html');
    } else {
      const ext = (clean.endsWith('.html') || clean.endsWith('.php')) ? '' : '.html';
      candidates.push(path.join(tplRoot, clean + ext));
      if (!ext) candidates.push(path.join(tplRoot, clean));

      for (const sub of subdirs) {
        candidates.push(path.join(tplRoot, sub, clean + ext));
        if (!ext) candidates.push(path.join(tplRoot, sub, clean));
      }
      if (!this.isAdmin && path.basename(tplRoot) !== 'cms') {
        const fallbackRoot = path.join(config.paths.homeTplBase, 'cms');
        candidates.push(path.join(fallbackRoot, clean + ext));
        if (!ext) candidates.push(path.join(fallbackRoot, clean));
        for (const sub of subdirs) {
          candidates.push(path.join(fallbackRoot, sub, clean + ext));
        }
      }
    }

    const allowedRoots = [path.resolve(tplRoot)];
    if (!this.isAdmin && path.basename(tplRoot) !== 'cms') {
      allowedRoots.push(path.resolve(config.paths.homeTplBase, 'cms'));
    }

    const isInsideAllowedRoot = (targetPath) => {
      const resolved = path.resolve(targetPath);
      return allowedRoots.some((root) => {
        const rel = path.relative(root, resolved);
        return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
      });
    };

    for (const c of candidates) {
      if (!isInsideAllowedRoot(c)) continue;
      if (fs.existsSync(c) && fs.statSync(c).isFile()) {
        return path.resolve(c);
      }
    }
    return null;
  }

  /**
   * 递归展开 {include="..."} 与 {wy:include file="..."}
   */
  expandIncludes(content, depth = 0) {
    if (depth > 10) return content;
    let out = String(content || '');

    out = out.replace(/\{(?:zfc|wy):include\s+(?:file|filename)=["']([^"']+)["']\s*\/?\}/gi, (_, file) => {
      const resolved = this.resolveTemplatePath(file.trim());
      if (!resolved) return `<!-- Include not found: ${file} -->`;
      return this.expandIncludes(fs.readFileSync(resolved, 'utf8'), depth + 1);
    });

    out = out.replace(/\{include=["']([^"']+)["']\}/gi, (_, file) => {
      const resolved = this.resolveTemplatePath(file.trim());
      if (!resolved) return `<!-- Include not found: ${file} -->`;
      return this.expandIncludes(fs.readFileSync(resolved, 'utf8'), depth + 1);
    });

    return out;
  }

  static parseTagAttributes(attrStr) {
    const attrs = {};
    const regex = /([a-zA-Z0-9_]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = regex.exec(String(attrStr || ''))) !== null) {
      const key = m[1].trim();
      const val = m[2] !== undefined ? m[2] : m[3];
      attrs[key] = val;
    }
    return attrs;
  }

  static attrValToJsExpr(val) {
    const s = String(val ?? '').trim();
    if (s.includes('$')) {
      return WeiyiView.phpExprToJs(s);
    }
    return JSON.stringify(s);
  }

  /**
   * 将 PHP 中的 array(...) 结构及 [... => ...] 关联数组转换为合法的 JS 对象或数组
   */
  static convertPhpArrays(str) {
    let s = str;
    // 1. 将 array(...) 替换为 [...]
    while (/\barray\s*\(/i.test(s)) {
      const m = /\barray\s*\(/i.exec(s);
      if (!m) break;
      const startIdx = m.index;
      const openParenIdx = startIdx + m[0].length - 1;
      let depth = 1;
      let i = openParenIdx + 1;
      while (i < s.length && depth > 0) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') depth--;
        i++;
      }
      if (depth === 0) {
        const inner = s.slice(openParenIdx + 1, i - 1);
        // 去掉末尾多余逗号
        const cleanInner = inner.replace(/,\s*$/, '');
        if (cleanInner.includes('=>')) {
          s = s.slice(0, startIdx) + '{' + cleanInner + '}' + s.slice(i);
        } else {
          s = s.slice(0, startIdx) + '[' + cleanInner + ']' + s.slice(i);
        }
      } else {
        break;
      }
    }

    // 2. 将包含 => 的方括号 [k => v] 转换为对象 {k: v}
    let out = '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '[') {
        let depth = 1;
        let j = i + 1;
        let hasTopArrow = false;
        while (j < s.length && depth > 0) {
          if (s[j] === '[' || s[j] === '(' || s[j] === '{') depth++;
          else if (s[j] === ']' || s[j] === ')' || s[j] === '}') depth--;
          else if (depth === 1 && s[j] === '=' && s[j + 1] === '>') {
            hasTopArrow = true;
          }
          j++;
        }
        if (depth === 0 && hasTopArrow) {
          const inner = WeiyiView.convertPhpArrays(s.slice(i + 1, j - 1));
          out += '{' + inner.replace(/=>/g, ':') + '}';
          i = j - 1;
          continue;
        }
      }
      out += s[i];
    }

    return out.replace(/=>/g, ':');
  }

  /**
   * 将 PHP 表达式转换为等效且安全的 JavaScript 表达式
   */
  static phpExprToJs(expr) {
    let s = String(expr || '').trim();
    if (!s) return '""';

    // 1. 保护字符串字面量
    const strings = [];
    s = s.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, (m) => {
      const idx = strings.length;
      // 处理多行字符串字面量
      strings.push(m.replace(/\r?\n/g, '\\n'));
      return `__STR_${idx}__`;
    });

    // 2. 替换 PHP 静态方法调用与常用常量
    s = s.replace(/\\?Geo::([a-zA-Z0-9_]+)/g, '__env.Geo.$1');
    s = s.replace(/\\?PasswordPolicy::([a-zA-Z0-9_]+)/g, '__env.PasswordPolicy.$1');
    s = s.replace(/\bJSON_UNESCAPED_UNICODE\b/g, '256');
    s = s.replace(/\bJSON_UNESCAPED_SLASHES\b/g, '64');

    // 3. 转换 array(...) 与 [k => v]
    s = WeiyiView.convertPhpArrays(s);

    // 4. 处理 PHP 字符串拼接点号 `.`（在转为 ?.[ 之前执行）
    s = s.replace(
      /(?<=__STR_\d+__|\$[a-zA-Z_][a-zA-Z0-9_]*|\]|\)|\bAPP_PATH|\bTpl_style|\bHOME_VIEW|\bTpl_template|\bAPP_HOME)\s*\.\s*(?=__STR_\d+__|\$[a-zA-Z_]|\\?[a-zA-Z_][a-zA-Z0-9_]*\s*\(|__env\.|\bAPP_PATH|\bTpl_style|\bHOME_VIEW|\bTpl_template|\bAPP_HOME)/g,
      ' + "" + '
    );

    // 5. 将 $var['a'][$b] 转为安全链式访问 $var?.['a']?.[$b]
    for (let pass = 0; pass < 6; pass++) {
      s = s.replace(/(\$[a-zA-Z_][a-zA-Z0-9_]*(?:\?\.\[[^\]]+\])*)\[([^\]]+)\]/g, '$1?.[$2]');
    }

    // 6. 替换已知全局函数名为 __env.funcName (自动包含 conf/functions.js 导出的全部函数)
    const knownFuncs = Array.from(
      new Set([
        ...Object.keys(funcs),
        'isset', 'empty', 'unserialize', 'rand', 'mt_rand', 'json_encode', 'json_decode',
        'md5', 'urlencode', 'urldecode', 'strtotime', 'number_format', 'max', 'min', 'abs',
        'JZLANG', 'ZFCLANG', 'U', 'webConf', 'gourl', 'date', 'formatTime', 'newstr',
        'adminInfo', 'memberInfo', 'checkCollect', 'checkLikes', 'jz_show_fields', 'zfc_show_fields',
        'jz_follow', 'zfc_follow', 'jz_fans', 'zfc_fans',
        'checkAction', 'frencode', 'frdecode', 'getRandChar', 'htmlspecialchars',
        'htmlspecialchars_decode', 'strip_tags', 'str_repeat', 'explode', 'implode',
        'strpos', 'stripos', 'in_array', 'is_array', 'count', 'trim', 'substr',
        'str_replace', 'round', 'ceil', 'floor', 'intval', 'floatval', 'time',
        'php_uname', 'php_sapi_name', 'get_cfg_var', 'get_children', 'has_children',
        'set_class_haschild', 'getTree'
      ])
    );
    const fnRegex = new RegExp(`(?<!\\.)\\b(${knownFuncs.join('|')})\\s*\\(`, 'g');
    s = s.replace(fnRegex, '__env.$1(');

    // 8. 还原字符串字面量
    s = s.replace(/__STR_(\d+)__/g, (_, idx) => strings[Number(idx)]);

    return s;
  }

  /**
   * 翻译模板中的 {php ... /} 块为异步 JS 语句
   */
  static phpBlockToJs(phpCode) {
    let code = String(phpCode || '').trim();
    if (!code) return '';

    // 1. Geo::head(...)
    if (/Geo::head\s*\(/i.test(code)) {
      let pre = '';
      if (/\$geoUrl\s*=/.test(code)) {
        pre = `var $geoUrl = ($type && $type['url']) ? $type['url'] : ''; if ($listpage && $listpage['current']) { $geoUrl = $listpage['current']; }\n`;
      }
      const match = code.match(/Geo::head\s*\(([\s\S]*)\)\s*;?\s*$/i);
      if (match) {
        const argJs = WeiyiView.phpExprToJs(match[1]);
        return `${pre}__out += __env.Geo.head(${argJs});\n`;
      }
    }

    // 2. echo $geoAnswer;
    if (/^\s*echo\s+\$geoAnswer\s*;?\s*$/.test(code)) {
      return `__out += ($geoAnswer ?? '');\n`;
    }

    // 3. common/style.html 中的 switch($webconf['admintpl'])
    if (/switch\s*\(\s*\$webconf\[['"]admintpl['"]\]\s*\)/.test(code)) {
      return `if ($webconf && $webconf['admintpl'] === 'tpl') {
        __out += '<script type="text/javascript" src="' + __env.CONST.Tpl_style + '/style/js/target_page.js"></script>';
      } else if ($webconf && $webconf['admintpl'] === 'default') {
        __out += '<script type="text/javascript" src="' + __env.CONST.Tpl_style + '/style/js/target_window.js"></script>';
      }\n`;
    }

    // 4. require(...uediter.php)
    if (/uediter\.php/.test(code)) {
      return `__out += __env.renderUeditorWidget($v, $data, typeof APP_CONTROLLER !== 'undefined' ? APP_CONTROLLER : '');\n`;
    }

    // 5. latestpost.html 中的分组 $n = $v_n%3; $newlist[$n][]=$v;
    if (/\$newlist\[\$n\]\[\]\s*=\s*\$v/.test(code)) {
      return `if (!Array.isArray($newlist)) $newlist = [[], [], []];
      var __grp = ($v_n % 3);
      if (!$newlist[__grp]) $newlist[__grp] = [];
      $newlist[__grp].push($v);\n`;
    }

    // 6. sys.html 中的 $allconfig 分组
    if (/\$allconfig\s*=\s*M\(['"]sysconfig['"]\)->findAll\(\)/.test(code)) {
      return `var $ctype = []; var $i = 0;
      var $allconfig = await __env.M('sysconfig').findAll(null, 'orders desc,id asc');
      var $newconfig = {};
      for (const __vs of $allconfig) {
        const __tid = __vs.typeid || 0;
        if (!$newconfig[__tid]) $newconfig[__tid] = [];
        $newconfig[__tid].push(__vs);
      }\n`;
    }

    // 7. $ctype[]=$v; $i++;
    if (/\$ctype\[\]\s*=\s*\$v/.test(code)) {
      return `if (!Array.isArray($ctype)) $ctype = []; $ctype.push($v); $i = ($i || 0) + 1;\n`;
    }

    // 8. beifen.html 中的备份文件大小计算
    if (/filesize\s*\(/.test(code)) {
      return `var $filesize = __env.calcBackupSize($v);\n`;
    }

    // 9. fields-add.html / fields-edit.html 中的 $levelgroup 查询
    if (/\$levelgroup\s*=\s*M\(['"]level_group['"]\)/.test(code)) {
      return `var $levelgroup = await __env.M('level_group').findAll(($admin && $admin['gid'] != 1) ? 'id!=1' : null);
      $levelgroup = __env.set_class_haschild($levelgroup);
      $levelgroup = __env.getTree($levelgroup);\n`;
    }

    // 10. wechat-caidan.html 中的 miniprogram 字段映射
    if (/miniprogram/.test(code)) {
      return `if (typeof $v !== 'undefined' && $v && $v['type'] == 'miniprogram') { $v['key'] = $v['appid']; $v['url'] = $v['pagepath']; }
      if (typeof $vv !== 'undefined' && $vv && $vv['type'] == 'miniprogram') { $vv['key'] = $vv['appid']; $vv['url'] = $vv['pagepath']; }\n`;
    }

    // 8. 通用单行赋值/输出
    const lines = code
      .split(';')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('//') && !l.includes('function ') && !l.includes('foreach'));

    const jsLines = [];
    for (const line of lines) {
      if (line.startsWith('echo ')) {
        const expr = WeiyiView.phpExprToJs(line.slice(5));
        jsLines.push(`__out += (${expr} ?? '');`);
      } else {
        const assignMatch = line.match(/^(\$[a-zA-Z_][a-zA-Z0-9_]*)(\[[^\]]+\])?\s*=\s*([\s\S]+)$/);
        if (assignMatch) {
          const varName = assignMatch[1];
          const propPart = assignMatch[2] || '';
          const rhs = WeiyiView.phpExprToJs(assignMatch[3]);
          if (propPart) {
            jsLines.push(`if (${varName}) { ${varName}${propPart} = ${rhs}; }`);
          } else {
            jsLines.push(`${varName} = ${rhs};`);
          }
        }
      }
    }
    return jsLines.join('\n') + '\n';
  }

  /**
   * 将模板内容编译为可执行 AsyncFunction
   */
  compileToFunction(rawHtml) {
    let html = this.expandIncludes(rawHtml);

    // 1. 保护 {!-- ... --} 原样输出标签
    const rawLiterals = [];
    html = html.replace(/\{!--([\s\S]*?)--\}/g, (_, inner) => {
      const idx = rawLiterals.length;
      rawLiterals.push(`{${inner}}`);
      return `__RAW_LITERAL_${idx}__`;
    });

    // 2. 修复原项目中可能存在的 `{fun JZLANG('顶')}}` 双右花括号笔误
    html = html.replace(/(\{fun\s+(?:JZLANG|ZFCLANG)\([^}]+\)\})\}/g, '$1');

    // 3. 匹配所有受支持的模板标签（包含 zfc: 命名空间与原生标签）
    const tagRegex = /\{(\/?(?:zfc:loop|zfc:screen|zfc:nav|zfc:links|zfc:banner|zfc:tags|zfc:config|zfc:field|zfc:geo|zfc:date|wy:loop|wy:screen|wy:nav|wy:links|wy:banner|wy:tags|wy:config|wy:field|wy:geo|wy:date|loop|screen|foreach|for|if|else\s*if|elseif|else)\b[^}]*|php\b[\s\S]*?\/|fun\s+[^}]+|\$[a-zA-Z_][a-zA-Z0-9_]*[^}]*|__[a-zA-Z0-9_]+__)\}/gi;

    let jsCode = `
      let __out = "";
      with (__scope) {
    `;

    let lastIndex = 0;
    let match;

    while ((match = tagRegex.exec(html)) !== null) {
      if (match.index > lastIndex) {
        const textChunk = html.slice(lastIndex, match.index);
        jsCode += `__out += ${JSON.stringify(textChunk)};\n`;
      }
      lastIndex = tagRegex.lastIndex;

      const rawTag = match[1].trim();

      // ---- 结束标签 ----
      if (/^\/(zfc:loop|zfc:screen|zfc:nav|zfc:links|zfc:banner|zfc:tags|wy:loop|wy:screen|wy:nav|wy:links|wy:banner|wy:tags|loop|screen|foreach|for)$/i.test(rawTag)) {
        jsCode += `}\n`;
        continue;
      }
      if (/^\/if$/i.test(rawTag)) {
        jsCode += `}\n`;
        continue;
      }
      if (/^else$/i.test(rawTag)) {
        jsCode += `} else {\n`;
        continue;
      }
      if (/^else\s*if\b|^elseif\b/i.test(rawTag)) {
        const condRaw = rawTag.replace(/^else\s*if\s*|^elseif\s*/i, '').trim();
        const unwrapped = condRaw.startsWith('(') && condRaw.endsWith(')') ? condRaw.slice(1, -1) : condRaw;
        const condJs = WeiyiView.phpExprToJs(unwrapped);
        jsCode += `} else if (__env.phpBool(${condJs})) {\n`;
        continue;
      }
      if (/^if\b/i.test(rawTag)) {
        const condRaw = rawTag.slice(2).trim();
        const unwrapped = condRaw.startsWith('(') && condRaw.endsWith(')') ? condRaw.slice(1, -1) : condRaw;
        const condJs = WeiyiView.phpExprToJs(unwrapped);
        jsCode += `if (__env.phpBool(${condJs})) {\n`;
        continue;
      }

      // ---- {foreach ...} ----
      if (/^foreach\b/i.test(rawTag)) {
        const body = rawTag.slice(7).trim().replace(/^\(|\)$/g, '');
        const asIdx = body.indexOf(' as ');
        if (asIdx !== -1) {
          const listExpr = WeiyiView.phpExprToJs(body.slice(0, asIdx).trim());
          const right = body.slice(asIdx + 4).trim();
          let keyVar = null;
          let valVar = '$v';
          if (right.includes('=>')) {
            const parts = right.split('=>');
            keyVar = parts[0].trim();
            valVar = parts[1].trim();
          } else {
            valVar = right;
          }
          const nVar = `${valVar}_n`;
          const kVar = keyVar || `${valVar}_key`;
          jsCode += `
            var ${nVar} = 0;
            for (var [${kVar}, ${valVar}] of __env.toEntries(${listExpr})) {
              ${nVar}++;
          `;
        } else {
          jsCode += `for (var __item of []) {\n`;
        }
        continue;
      }

      // ---- {for ...} ----
      if (/^for\b/i.test(rawTag)) {
        const forExpr = rawTag.slice(3).trim().replace(/^\(|\)$/g, '');
        const jsFor = WeiyiView.phpExprToJs(forExpr);
        jsCode += `for (${jsFor}) {\n`;
        continue;
      }

      // ---- {loop ...} / {zfc:loop ...} / {wy:loop ...} ----
      if (/^(?:zfc:|wy:)?loop\b/i.test(rawTag)) {
        const attrPart = rawTag.replace(/^(?:zfc:|wy:)?loop\s+/i, '');
        const attrs = WeiyiView.parseTagAttributes(attrPart);
        const asName = (attrs.as || 'v').replace(/^\$/, '');
        const varV = `$${asName}`;
        const propEntries = Object.entries(attrs).map(([k, v]) => `${JSON.stringify(k)}: ${WeiyiView.attrValToJsExpr(v)}`);
        jsCode += `
          var ${varV}_res = await __env.execLoop({ ${propEntries.join(', ')} }, __scope);
          var ${varV}_data = ${varV}_res.data;
          var ${varV}_sum = ${varV}_res.sum;
          var ${varV}_allpage = ${varV}_res.allpage;
          var ${varV}_listpage = ${varV}_res.listpage;
          var ${varV}_prevpage = ${varV}_res.prevpage;
          var ${varV}_nextpage = ${varV}_res.nextpage;
          var ${varV}_pages = ${varV}_res.pages;
          var ${varV}_n = 0;
          for (var [${varV}_key, ${varV}] of __env.toEntries(${varV}_data)) {
            ${varV}_n++;
        `;
        continue;
      }

      // ---- {screen ...} / {zfc:screen ...} / {wy:screen ...} ----
      if (/^(?:zfc:|wy:)?screen\b/i.test(rawTag)) {
        const attrPart = rawTag.replace(/^(?:zfc:|wy:)?screen\s+/i, '');
        const attrs = WeiyiView.parseTagAttributes(attrPart);
        const asName = (attrs.as || 'v').replace(/^\$/, '');
        const varV = `$${asName}`;
        const propEntries = Object.entries(attrs).map(([k, v]) => `${JSON.stringify(k)}: ${WeiyiView.attrValToJsExpr(v)}`);
        jsCode += `
          var ${varV}_data = await __env.execScreen({ ${propEntries.join(', ')} }, __scope);
          var ${varV}_n = 0;
          for (var [${varV}_key, ${varV}] of __env.toEntries(${varV}_data)) {
            ${varV}_n++;
        `;
        continue;
      }

      // ---- 快捷标签：{zfc:nav} / {zfc:links} / {zfc:banner} / {zfc:tags} ----
      if (/^(?:zfc|wy):(nav|links|banner|tags)\b/i.test(rawTag)) {
        const kind = rawTag.match(/^(?:zfc|wy):(nav|links|banner|tags)/i)[1].toLowerCase();
        const attrPart = rawTag.replace(/^(?:zfc|wy):(?:nav|links|banner|tags)\s*/i, '');
        const attrs = WeiyiView.parseTagAttributes(attrPart);
        const asName = (attrs.as || 'v').replace(/^\$/, '');
        const varV = `$${asName}`;
        const propEntries = Object.entries(attrs).map(([k, v]) => `${JSON.stringify(k)}: ${WeiyiView.attrValToJsExpr(v)}`);
        jsCode += `
          var ${varV}_data = await __env.execWyShortcut(${JSON.stringify(kind)}, { ${propEntries.join(', ')} }, __scope);
          var ${varV}_n = 0;
          for (var [${varV}_key, ${varV}] of __env.toEntries(${varV}_data)) {
            ${varV}_n++;
        `;
        continue;
      }

      // ---- 单标签：{zfc:config} / {zfc:field} / {zfc:geo} / {zfc:date} ----
      if (/^(?:zfc|wy):config\b/i.test(rawTag)) {
        const attrs = WeiyiView.parseTagAttributes(rawTag.replace(/^(?:zfc|wy):config\s*/i, ''));
        const key = attrs.name || attrs.field || 'web_name';
        jsCode += `__out += ($webconf?.[${JSON.stringify(key)}] ?? '');\n`;
        continue;
      }
      if (/^(?:zfc|wy):field\b/i.test(rawTag)) {
        const attrs = WeiyiView.parseTagAttributes(rawTag.replace(/^(?:zfc|wy):field\s*/i, ''));
        const key = attrs.name || 'title';
        const len = parseInt(attrs.len || '0', 10);
        if (len > 0) {
          jsCode += `__out += __env.newstr(($zfc?.[${JSON.stringify(key)}] ?? $jz?.[${JSON.stringify(key)}] ?? ''), ${len});\n`;
        } else {
          jsCode += `__out += (($zfc?.[${JSON.stringify(key)}] ?? $jz?.[${JSON.stringify(key)}] ?? ''));\n`;
        }
        continue;
      }
      if (/^(?:zfc|wy):geo\b/i.test(rawTag)) {
        const attrs = WeiyiView.parseTagAttributes(rawTag.replace(/^(?:zfc|wy):geo\s*/i, ''));
        const gType = attrs.type || 'website';
        jsCode += `__out += __env.Geo.head({ type: ${JSON.stringify(gType)}, canonical: $zfc?.url || $jz?.url || $type?.url || (__env.Geo.siteUrl() + '/') });\n`;
        continue;
      }
      if (/^(?:zfc|wy):date\b/i.test(rawTag)) {
        const attrs = WeiyiView.parseTagAttributes(rawTag.replace(/^(?:zfc|wy):date\s*/i, ''));
        const fmt = attrs.format || 'Y-m-d';
        const timeExpr = attrs.time ? WeiyiView.attrValToJsExpr(attrs.time) : 'null';
        jsCode += `__out += __env.date(${JSON.stringify(fmt)}, ${timeExpr});\n`;
        continue;
      }

      // ---- {php ... /} ----
      if (/^php\b/i.test(rawTag) && rawTag.endsWith('/')) {
        const phpInner = rawTag.slice(3, -1);
        jsCode += WeiyiView.phpBlockToJs(phpInner);
        continue;
      }

      // ---- {fun ...} ----
      if (/^fun\s+/i.test(rawTag)) {
        const fnExpr = WeiyiView.phpExprToJs(rawTag.slice(4).trim());
        jsCode += `__out += ((${fnExpr}) ?? '');\n`;
        continue;
      }

      // ---- {__CONST__} ----
      if (/^__([a-zA-Z0-9_]+)__$/.test(rawTag)) {
        const constName = rawTag.slice(2, -2);
        jsCode += `__out += (__env.CONST[${JSON.stringify(constName)}] ?? '');\n`;
        continue;
      }

      // ---- {$var...} ----
      if (rawTag.startsWith('$')) {
        const varExpr = WeiyiView.phpExprToJs(rawTag);
        jsCode += `__out += ((${varExpr}) ?? '');\n`;
        continue;
      }
    }

    if (lastIndex < html.length) {
      jsCode += `__out += ${JSON.stringify(html.slice(lastIndex))};\n`;
    }

    jsCode += `
      }
      return __out;
    `;

    const fn = new AsyncFunction('__scope', '__env', jsCode);
    return { fn, rawLiterals };
  }

  /**
   * 渲染指定模板并返回 HTML 字符串
   */
  async render(templateName, contextVars = {}) {
    const activeTheme = contextVars.current_template || (funcs.webConfSync && funcs.webConfSync('pc_template')) || 'cms';
    let filePath = this.resolveTemplatePath(templateName, activeTheme);

    // 智能回退机制：如果手机端模板未单独提供某个模板文件，自动优雅降级回退到 PC 端模板
    if (!filePath && !this.isAdmin) {
      const pcTheme = (funcs.webConfSync && funcs.webConfSync('pc_template')) || 'cms';
      if (pcTheme !== activeTheme) {
        filePath = this.resolveTemplatePath(templateName, pcTheme);
      }
    }

    if (!filePath) {
      throw new Error(`无法找到视图文件，页面模板：${templateName}`);
    }

    await funcs.refreshRuntimeStore();

    const stat = fs.statSync(filePath);
    const cacheKey = `${filePath}:${stat.mtimeMs}`;
    let compiled = this.compiledCache.get(cacheKey);
    if (!compiled) {
      const rawContent = fs.readFileSync(filePath, 'utf8');
      compiled = this.compileToFunction(rawContent);
      this.compiledCache.set(cacheKey, compiled);
    }

    const rawScope = {
      $webconf: funcs.webConfSync(),
      $classtypedata: funcs.classTypeDataSync(),
      $classtypetree: funcs.runtimeStore.classtypetree || [],
      $tpl: '/static/' + activeTheme + '/',
      $common: '/static/common/',
      $ishome: false,
      $islogin: false,
      $member: {},
      $isMobile: Boolean(contextVars.isMobile),
      $admin: {},
      $type: {},
      $zfc: {},
      $jz: {},
      $data: {},
      $molds: {},
      $lists: [],
      $listpage: { prev: '', next: '', list: [], current_num: 1 },
      $frpage: 1,
      $positions_data: [],
      $filters: {},
      $aprev: null,
      $anext: null,
      $geoAnswer: '',
      $geoFaq: [],
      $newlist: [[], [], []],
      $ctype: [],
      $i: 0,
      $tid: 0,
      $tids: '',
      $fields_search: '',
      $fields_biaoshi: 'article',
      $_SERVER: {
        SERVER_NAME: `127.0.0.1:${config.port}`,
        HTTP_HOST: `127.0.0.1:${config.port}`
      },
      JSON_UNESCAPED_UNICODE: 256,
      JSON_UNESCAPED_SLASHES: 64
    };

    for (const [k, v] of Object.entries(contextVars)) {
      const cleanKey = k.replace(/^\$/, '');
      rawScope[`$${cleanKey}`] = v;
      rawScope[cleanKey] = v;
    }

    // 使用 Proxy 拦截所有以 $ 开头变量及大写常量，未赋值时返回 undefined 而不抛 ReferenceError
    const scopeProxy = new Proxy(rawScope, {
      has(target, prop) {
        if (typeof prop === 'string' && (prop.startsWith('$') || /^[A-Z_]{3,}$/.test(prop))) return true;
        return prop in target;
      },
      get(target, prop) {
        if (prop === Symbol.unscopables) return undefined;
        return target[prop];
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      }
    });

    const env = WeiyiView.createRuntimeEnv(this.isAdmin);
    let output = await compiled.fn(scopeProxy, env);

    if (compiled.rawLiterals.length > 0) {
      output = output.replace(/__RAW_LITERAL_(\d+)__/g, (_, idx) => compiled.rawLiterals[Number(idx)] || '');
    }

    return output;
  }

  static createRuntimeEnv(isAdmin = false) {
    return {
      ...funcs,
      M,
      Geo,
      PasswordPolicy,
      CONST: {
        Tpl_style: '/app/admin/t/tpl',
        PHP_VERSION: `Node.js ${process.version} (WeiyiCMS 2.0)`,
        CORE_PATH: config.paths.root,
        APP_PATH: config.paths.root
      },
      phpBool(val) {
        if (!val) return false;
        if (val === '0' || val === 0) return false;
        if (Array.isArray(val)) return val.length > 0;
        if (typeof val === 'object') return Object.keys(val).length > 0;
        return Boolean(val);
      },
      empty(val) {
        return !this.phpBool(val);
      },
      isset(val) {
        if (typeof val === 'function') {
          try {
            const v = val();
            return v !== undefined && v !== null;
          } catch (e) {
            return false;
          }
        }
        return val !== undefined && val !== null;
      },
      unserialize(str) {
        if (!str) return [];
        if (Array.isArray(str) || typeof str === 'object') return str;
        try {
          return JSON.parse(str);
        } catch (e) {
          return [];
        }
      },
      calcBackupSize(v) {
        try {
          const base = String(v || '').replace(/\.(php|sql)$/i, '');
          const dir = path.join(config.paths.root, 'backup');
          let size = 0;
          for (const ext of ['.php', '.sql']) {
            const mainFile = path.join(dir, base + ext);
            if (fs.existsSync(mainFile)) size += fs.statSync(mainFile).size;
            for (let i = 1; i < 100; i++) {
              const partFile = path.join(dir, `${base}_v${i}${ext}`);
              if (fs.existsSync(partFile)) size += fs.statSync(partFile).size;
              else break;
            }
          }
          return `${Math.round((size / 1024) * 100) / 100}KB`;
        } catch (e) {
          return '0KB';
        }
      },
      toEntries(collection) {
        if (!collection) return [];
        if (Array.isArray(collection)) {
          return collection.map((v, i) => [i, v]);
        }
        if (typeof collection === 'object') {
          return Object.entries(collection);
        }
        return [];
      },
      explode(sep, str) {
        if (str === undefined || str === null || str === '') return [];
        return String(str).split(String(sep));
      },
      implode(sep, arr) {
        if (!Array.isArray(arr)) return '';
        return arr.join(String(sep));
      },
      strpos(haystack, needle) {
        const idx = String(haystack ?? '').indexOf(String(needle ?? ''));
        return idx === -1 ? false : idx;
      },
      stripos(haystack, needle) {
        const idx = String(haystack ?? '').toLowerCase().indexOf(String(needle ?? '').toLowerCase());
        return idx === -1 ? false : idx;
      },
      in_array(needle, arr) {
        if (!Array.isArray(arr)) return false;
        return arr.some((x) => String(x) === String(needle));
      },
      is_array(val) {
        return Array.isArray(val) || (Boolean(val) && typeof val === 'object');
      },
      count(val) {
        if (!val) return 0;
        if (Array.isArray(val)) return val.length;
        if (typeof val === 'object') return Object.keys(val).length;
        return 0;
      },
      str_repeat(str, times) {
        const n = Math.max(0, parseInt(times, 10) || 0);
        return String(str || '').repeat(n);
      },
      trim(str) {
        return String(str ?? '').trim();
      },
      substr(str, start, len) {
        const s = String(str ?? '');
        return len !== undefined ? s.substr(start, len) : s.slice(start);
      },
      str_replace(search, replace, subject) {
        return String(subject ?? '').split(String(search)).join(String(replace));
      },
      round(val, dec = 0) {
        const f = Math.pow(10, dec);
        return Math.round((Number(val) || 0) * f) / f;
      },
      ceil: Math.ceil,
      floor: Math.floor,
      intval(v) {
        return parseInt(v, 10) || 0;
      },
      floatval(v) {
        return parseFloat(v) || 0;
      },
      time() {
        return Math.floor(Date.now() / 1000);
      },
      rand(min = 0, max = 999999) {
        const a = Number(min) || 0;
        const b = Number(max) || 999999;
        return Math.floor(Math.random() * (b - a + 1)) + a;
      },
      mt_rand(min = 0, max = 999999) {
        return this.rand(min, max);
      },
      json_encode(val) {
        return JSON.stringify(val ?? null);
      },
      json_decode(str) {
        try {
          return JSON.parse(str);
        } catch (e) {
          return null;
        }
      },
      md5(str) {
        return funcs.md5(str);
      },
      urlencode(str) {
        return encodeURIComponent(String(str ?? ''));
      },
      urldecode(str) {
        return decodeURIComponent(String(str ?? ''));
      },
      strtotime(str) {
        const t = new Date(str).getTime();
        return isNaN(t) ? 0 : Math.floor(t / 1000);
      },
      number_format(num, dec = 2) {
        return (Number(num) || 0).toFixed(dec);
      },
      max: Math.max,
      min: Math.min,
      abs: Math.abs,
      get_children(node) {
        if (!node || !node.children || !Array.isArray(node.children.lists)) return [];
        return node.children.lists;
      },
      has_children(node) {
        return Boolean(node && node.haschild);
      },
      renderUeditorWidget(v = {}, data = {}, ctrl = '') {
        const rd = funcs.getRandChar(6);
        const field = v.field || 'body';
        const title = v.title || v.fieldname || '内容';
        const val = ctrl === 'Sys' ? (v.data || '') : (data[field] || '');
        return `<div class="layui-form-item layui-form-text">
          <label class="layui-form-label">${title}</label>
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
            <textarea id="editor-content-textarea-${field}${rd}" style="display:none; width:100%; height:350px; font-family:Consolas, Monaco, monospace; font-size:13px; line-height:1.6; padding:10px; border:1px solid #dcdfe6; border-radius:4px; box-sizing:border-box; background:#282c34; color:#abb2bf; resize:vertical;" name="${field}">${funcs.htmlspecialchars(val)}</textarea>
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
      },

      async execLoop(attrs, scope) {
        const classtypedata = scope.$classtypedata || funcs.classTypeDataSync();
        let table = attrs.table || '';
        if (!table && attrs.tid) {
          const firstTid = String(attrs.tid).split(',')[0].trim();
          table = classtypedata[firstTid]?.molds || 'article';
        }
        if (!table) table = 'article';

        const isall = attrs.isall !== undefined && attrs.isall !== '0' && attrs.isall !== false;
        const limit = attrs.limit ? String(attrs.limit) : null;
        const fields = attrs.fields || null;
        const orderby = attrs.orderby || 'id desc';
        const ispage = Boolean(attrs.ispage);
        const zfcpage = attrs.zfcpage || attrs.jzpage || 'page';
        const hasPrefix = attrs.notzfc === undefined && attrs.notjz === undefined;

        const whereParts = ['1=1'];

        if (attrs.tid !== undefined && attrs.tid !== '' && attrs.tid !== null) {
          const rawTids = String(attrs.tid)
            .split(',')
            .map((x) => parseInt(x.trim(), 10))
            .filter((x) => !isNaN(x));
          if (rawTids.length > 0) {
            if (isall) {
              const allIds = new Set();
              for (const id of rawTids) {
                allIds.add(id);
                const cIds = classtypedata[id]?.children?.ids || [];
                for (const cid of cIds) allIds.add(cid);
              }
              const idArr = Array.from(allIds);
              const tidsLikes = idArr.map((id) => `tids LIKE '%,${id},%'`).join(' OR ');
              whereParts.push(`(tid IN (${idArr.join(',')}) OR ${tidsLikes})`);
            } else {
              whereParts.push(`tid IN (${rawTids.join(',')})`);
            }
          }
        }

        const attrParam = attrs.zfcattr || attrs.jzattr;
        if (attrParam) {
          const attrIds = String(attrParam).split(',').map((s) => s.trim()).filter(Boolean);
          if (attrIds.length > 0) {
            const orSql = attrIds.map((a) => `(jzattr LIKE '%,${a.replace(/'/g, '')},%' OR zfcattr LIKE '%,${a.replace(/'/g, '')},%')`).join(' OR ');
            whereParts.push(`(${orSql})`);
          }
        }

        if (attrs.notempty) {
          for (const col of String(attrs.notempty).split('|').map((s) => s.trim()).filter(Boolean)) {
            whereParts.push(`(TRIM(\`${col}\`) != '' AND \`${col}\` IS NOT NULL)`);
          }
        }
        if (attrs.empty) {
          for (const col of String(attrs.empty).split('|').map((s) => s.trim()).filter(Boolean)) {
            whereParts.push(`(TRIM(\`${col}\`) = '' OR \`${col}\` IS NULL)`);
          }
        }

        if (attrs.in && String(attrs.in).includes('|')) {
          const [col, vals] = String(attrs.in).split('|');
          if (col && vals) whereParts.push(`\`${col.trim()}\` IN (${vals})`);
        }
        if (attrs.notin && String(attrs.notin).includes('|')) {
          const [col, vals] = String(attrs.notin).split('|');
          if (col && vals) whereParts.push(`\`${col.trim()}\` NOT IN (${vals})`);
        }

        if (attrs.like) {
          const likeClauses = [];
          for (const item of String(attrs.like).split(',')) {
            const [col, kw] = item.split('|');
            if (col && kw !== undefined) {
              likeClauses.push(`\`${col.trim()}\` LIKE '%${kw.replace(/'/g, "\\'")}%'`);
            }
          }
          if (likeClauses.length) whereParts.push(`(${likeClauses.join(' OR ')})`);
        }
        if (attrs.notlike) {
          const notClauses = [];
          for (const item of String(attrs.notlike).split(',')) {
            const [col, kw] = item.split('|');
            if (col && kw !== undefined) {
              notClauses.push(`(\`${col.trim()}\` NOT LIKE '%${kw.replace(/'/g, "\\'")}%' OR \`${col.trim()}\` IS NULL)`);
            }
          }
          if (notClauses.length) whereParts.push(`(${notClauses.join(' OR ')})`);
        }

        if (attrs.day) {
          const days = parseInt(attrs.day, 10);
          if (days > 0) {
            const since = Math.floor(Date.now() / 1000) - days * 86400;
            whereParts.push(`addtime >= ${since}`);
          }
        }

        if (attrs.sql) {
          whereParts.push(`(${attrs.sql})`);
        }

        const reserved = new Set([
          'table', 'tid', 'isall', 'zfcattr', 'jzattr', 'notempty', 'empty', 'in', 'notin',
          'like', 'notlike', 'day', 'sql', 'orderby', 'limit', 'fields', 'as',
          'ispage', 'zfcpage', 'jzpage', 'zfccache', 'jzcache', 'zfccachetime', 'jzcachetime', 'notzfc', 'notjz'
        ]);
        for (const [k, v] of Object.entries(attrs)) {
          if (reserved.has(k)) continue;
          if (/^[a-zA-Z0-9_]+$/.test(k)) {
            const safeVal = String(v ?? '').replace(/'/g, "\\'");
            whereParts.push(`\`${k}\` = '${safeVal}'`);
          }
        }

        const whereSql = whereParts.join(' AND ');
        let rows = [];
        let pageInfo = {
          sum: 0,
          allpage: 1,
          listpage: { prev: '', next: '', list: [], current_num: 1 },
          prevpage: '',
          nextpage: '',
          pages: ''
        };

        if (ispage) {
          const pagenum = parseInt(scope.$frpage || 1, 10) || 1;
          const pager = new Page(table, hasPrefix);
          pager.typeurl = 'tpl';
          pager.paged = zfcpage;
          rows = await pager.where(whereSql).fields(fields).orderby(orderby).limit(limit || 15).page(pagenum).go();
          pageInfo = {
            sum: pager.sum,
            allpage: pager.allpage,
            listpage: pager.listpage,
            prevpage: pager.prevpage,
            nextpage: pager.nextpage,
            pages: pager.pageList(3, `?${zfcpage}=`)
          };
        } else {
          rows = await M(table, hasPrefix).findAll(whereSql, orderby, fields, limit);
        }

        for (const r of rows) {
          if (r && r.url === undefined) {
            if (table === 'classtype') {
              r.url = classtypedata[r.id]?.url || `/${r.htmlurl}.html`;
            } else if (table === 'message') {
              r.url = `/message/details?id=${r.id}`;
            } else if (table === 'tags') {
              r.url = `/tags/index/id/${r.id}.html`;
            } else {
              r.url = funcs.gourl(r, r.htmlurl);
            }
          }
        }

        return {
          data: rows,
          ...pageInfo
        };
      },

      async execScreen(attrs, scope) {
        const molds = attrs.molds || 'product';
        const orderby = attrs.orderby || 'orders desc,id desc';
        const whereParts = [
          `fieldtype IN (7,8,12)`,
          `isshow = 1`,
          `field != 'isshow'`,
          `molds = '${String(molds).replace(/'/g, '')}'`
        ];
        if (attrs.tid) {
          const tids = String(attrs.tid).split('|').map((s) => s.trim()).filter(Boolean);
          if (tids.length) {
            whereParts.push(`(${tids.map((t) => `tids LIKE '%,${t},%'`).join(' OR ')})`);
          }
        }
        if (attrs.fields) {
          const fsList = String(attrs.fields).split(',').map((s) => `'${s.trim()}'`).join(',');
          whereParts.push(`field IN (${fsList})`);
        }

        const rows = await M('fields').findAll(whereParts.join(' AND '), orderby);
        const typeId = scope.$type?.id || 1;
        const filters = scope.$filters || {};
        const rootUrl = `/screen-${molds}-${typeId}`;

        for (const r of rows) {
          const vs = [];
          const pairs = String(r.body || '').split(',').filter(Boolean);
          for (const pair of pairs) {
            const [valLabel, keyVal] = pair.split('=');
            if (keyVal !== undefined) {
              const tail = funcs.change_parse_url(filters, r.field);
              vs.push({
                key: keyVal.trim(),
                value: valLabel.trim(),
                url: `${rootUrl}-${r.field}-${keyVal.trim()}${tail}.html`
              });
            }
          }
          r.list = vs;
          r.url = `${rootUrl}-${r.field}-0${funcs.change_parse_url(filters, r.field)}.html`;
        }
        return rows;
      },

      async execWyShortcut(kind, attrs, scope) {
        if (kind === 'nav') {
          const pid = attrs.pid !== undefined ? Number(attrs.pid) : 0;
          const all = Object.values(scope.$classtypedata || funcs.classTypeDataSync());
          return all.filter((c) => Number(c.pid) === pid && Number(c.isshow) === 1 && Number(c.isclose || 0) === 0);
        }
        if (kind === 'links') {
          return (await this.execLoop({ table: 'links', isshow: '1', orderby: 'orders desc,id desc', ...attrs }, scope)).data;
        }
        if (kind === 'banner') {
          return (await this.execLoop({ table: 'collect', isshow: '1', orderby: 'orders desc,id desc', ...attrs }, scope)).data;
        }
        if (kind === 'tags') {
          return (await this.execLoop({ table: 'tags', isshow: '1', orderby: 'num desc,id desc', ...attrs }, scope)).data;
        }
        return [];
      }
    };
  }
}

module.exports = WeiyiView;
