/**
 * 唯一CMS (WeiyiCMS) 服务端富文本白名单净化器 (HtmlPurifier)
 * 防御存储型 XSS：移除 <script>/<style>/<svg>/<object>/<embed>/<form>、on* 事件属性、危险伪协议与 CSS 表达式
 */

class HtmlPurifier {
  static ALLOWED_TAGS = new Set([
    'p', 'div', 'span', 'br', 'hr',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'sub', 'sup', 'small', 'mark',
    'ul', 'ol', 'li', 'dl', 'dt', 'dd',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
    'blockquote', 'pre', 'code',
    'a', 'img', 'video', 'audio', 'source', 'figure', 'figcaption',
    'section', 'article', 'header', 'footer', 'aside', 'nav', 'main',
    'iframe'
  ]);

  static DROP_WITH_CONTENT = [
    'script', 'style', 'noscript', 'svg', 'math', 'form', 'input', 'button',
    'select', 'textarea', 'object', 'embed', 'applet', 'base', 'meta', 'link', 'title', 'head'
  ];

  static clean(html) {
    if (html === null || html === undefined) return '';
    let str = String(html);
    if (!str.trim()) return '';

    // 1. 移除控制字符与空字节
    str = str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

    // 2. 移除 IE 条件注释与普通注释中的脚本
    str = str.replace(/<!--[\s\S]*?-->/g, '');

    // 3. 整块移除危险标签及其内容
    for (const tag of HtmlPurifier.DROP_WITH_CONTENT) {
      const re = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
      str = str.replace(re, '');
      const selfRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
      str = str.replace(selfRe, '');
    }

    // 4. 逐标签解析与属性白名单清洗
    str = str.replace(/<\/?([a-zA-Z0-9:-]+)([^>]*)>/g, (full, rawTag, rawAttrs) => {
      const tag = rawTag.toLowerCase();
      const isClosing = full.startsWith('</');
      if (!HtmlPurifier.ALLOWED_TAGS.has(tag)) {
        return '';
      }
      if (isClosing) {
        return `</${tag}>`;
      }

      const cleanAttrs = HtmlPurifier.cleanAttributes(tag, rawAttrs || '');
      const selfClose = /\/>\s*$/.test(full) || ['br', 'hr', 'img', 'source', 'col'].includes(tag);
      return `<${tag}${cleanAttrs}${selfClose && ['br', 'hr', 'img', 'source', 'col'].includes(tag) ? '' : ''}>`;
    });

    return str.trim();
  }

  static cleanAttributes(tag, attrString) {
    const out = [];
    const attrRegex = /([a-zA-Z0-9_:-]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let match;
    let hasSandbox = false;

    while ((match = attrRegex.exec(attrString)) !== null) {
      const name = match[1].toLowerCase();
      const val = match[2] !== undefined ? match[2] : (match[3] !== undefined ? match[3] : (match[4] || ''));

      // 拦截所有 on* 事件属性与 srcdoc
      if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction' || name === 'xlink:href') {
        continue;
      }

      if (['href', 'src', 'poster', 'action', 'data'].includes(name)) {
        if (!HtmlPurifier.isSafeUrl(val)) {
          continue;
        }
      }

      if (name === 'style') {
        const safeStyle = HtmlPurifier.cleanStyle(val);
        if (!safeStyle) continue;
        out.push(`style="${HtmlPurifier.escapeAttr(safeStyle)}"`);
        continue;
      }

      if (tag === 'iframe' && name === 'sandbox') {
        hasSandbox = true;
        out.push('sandbox=""');
        continue;
      }

      const allowedCommon = [
        'id', 'class', 'title', 'alt', 'width', 'height', 'align', 'valign',
        'colspan', 'rowspan', 'border', 'cellpadding', 'cellspacing',
        'href', 'target', 'rel', 'src', 'poster', 'controls', 'autoplay', 'loop', 'muted', 'preload',
        'type', 'start', 'reversed', 'word_img', '_src'
      ];
      if (allowedCommon.includes(name) || name.startsWith('data-')) {
        if (name.startsWith('data-') && /javascript:|vbscript:|data:/i.test(val)) continue;
        out.push(`${name}="${HtmlPurifier.escapeAttr(val)}"`);
      }
    }

    if (tag === 'iframe' && !hasSandbox) {
      out.push('sandbox=""');
    }

    return out.length ? ' ' + out.join(' ') : '';
  }

  static isSafeUrl(url) {
    const decoded = HtmlPurifier.decodeEntities(String(url || '')).replace(/[\s\x00-\x1F]+/g, '').toLowerCase();
    if (!decoded) return true;
    if (
      decoded.startsWith('javascript:') ||
      decoded.startsWith('vbscript:') ||
      decoded.startsWith('data:') ||
      decoded.startsWith('file:') ||
      decoded.startsWith('blob:')
    ) {
      return false;
    }
    if (/^[a-z0-9+.-]+:/.test(decoded)) {
      return /^(https?|mailto|tel|ftp):/.test(decoded);
    }
    return true;
  }

  static cleanStyle(style) {
    let s = HtmlPurifier.decodeEntities(String(style || ''));
    if (/expression\s*\(|javascript\s*:|vbscript\s*:|behavior\s*:|-moz-binding/i.test(s)) {
      return '';
    }
    s = s.replace(/position\s*:\s*fixed/gi, 'position:static');
    return s.trim();
  }

  static decodeEntities(str) {
    return String(str)
      .replace(/&#x([0-9a-fA-F]+);?/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&#([0-9]+);?/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
      .replace(/&colon;/gi, ':')
      .replace(/&tab;/gi, '\t')
      .replace(/&newline;/gi, '\n');
  }

  static escape(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  static escapeAttr(val) {
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}

module.exports = HtmlPurifier;
