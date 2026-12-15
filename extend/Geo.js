/**
 * 唯一CMS (WeiyiCMS) GEO（生成式引擎优化）核心类
 * 对应 frphp/extend/Geo.php
 * 输出符合 Schema.org 规范的 JSON-LD @graph、canonical、AI meta 标签、OpenGraph、答案前置摘要块及正文真实问答抽取
 */
const crypto = require('crypto');
const config = require('../conf/config');
const { getCurrentContext } = require('../core/session');

class Geo {
  static VERSION = '1.0.0';
  static _fallbackGraph = {};

  static _getStore() {
    const ctx = getCurrentContext();
    if (ctx && ctx.req) {
      if (!ctx.req._geoGraph) ctx.req._geoGraph = {};
      return ctx.req._geoGraph;
    }
    return Geo._fallbackGraph;
  }

  static reset() {
    const ctx = getCurrentContext();
    if (ctx && ctx.req) {
      ctx.req._geoGraph = {};
    }
    Geo._fallbackGraph = {};
  }

  static getWebConf() {
    const ctx = getCurrentContext();
    if (ctx && ctx.req && ctx.req.webconf) return ctx.req.webconf;
    if (global.webConfSync) return global.webConfSync() || {};
    return {};
  }

  static siteUrl() {
    const conf = Geo.getWebConf();
    let domain = String(conf.domain || '').trim().replace(/\/+$/, '');
    if (!domain) {
      const ctx = getCurrentContext();
      if (ctx && ctx.req) {
        const proto = ctx.req.headers['x-forwarded-proto'] || ctx.req.protocol || 'http';
        const host = ctx.req.headers.host || `127.0.0.1:${config.port}`;
        domain = `${proto}://${host}`;
      } else {
        domain = config.domain || `http://127.0.0.1:${config.port}`;
      }
    }
    return domain.replace(/\/+$/, '');
  }

  static siteName() {
    const conf = Geo.getWebConf();
    return conf.web_name || '唯一CMS建站系统';
  }

  static normalizeUrl(url) {
    let u = String(url || '').trim();
    if (!u) return Geo.siteUrl() + '/';
    if (!/^https?:\/\//i.test(u)) {
      u = Geo.siteUrl() + '/' + u.replace(/^\/+/, '');
    }
    try {
      const parsed = new URL(u);
      return parsed.toString();
    } catch (e) {
      return u;
    }
  }

  static plainText(html, limit = 0) {
    let t = String(html || '');
    t = t.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    t = t.replace(/<br\s*\/?>/gi, '\n');
    t = t.replace(/<\/(p|div|li|tr|h[1-6]|section|article)>/gi, '\n');
    t = t.replace(/<[^>]+>/g, '');
    t = t
      .replace(/&nbsp;/gi, ' ')
      .replace(/&quot;/gi, '"')
      .replace(/&#039;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&');
    t = t.replace(/[ \t\u00A0]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (limit > 0 && t.length > limit) {
      t = t.slice(0, limit);
    }
    return t;
  }

  static isoTime(timestamp) {
    const ts = parseInt(timestamp, 10);
    if (!ts || isNaN(ts)) return '';
    return new Date(ts * 1000).toISOString();
  }

  static makeId(type, key) {
    const hash = crypto.createHash('md5').update(`${type}|${key}`).digest('hex').slice(0, 16);
    return `${Geo.siteUrl()}/#${String(type).toLowerCase()}-${hash}`;
  }

  static splitList(text) {
    const t = String(text || '').trim();
    if (!t) return [];
    return t
      .split(/[\r\n,，;；|]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  static addSchema(type, props, replace = true) {
    if (!props || typeof props !== 'object') return '';
    const store = Geo._getStore();
    if (replace) {
      for (const k of Object.keys(store)) {
        if (store[k] && store[k]['@type'] === type) {
          delete store[k];
        }
      }
    }
    const node = { ...props, '@type': type };
    const id = node['@id'] || Geo.makeId(type, node.url || JSON.stringify(node));
    node['@id'] = id;
    if (!node['@context']) node['@context'] = 'https://schema.org';
    store[id] = node;
    return id;
  }

  static outputSchemas() {
    const conf = Geo.getWebConf();
    if (String(conf.geo_open) === '0') return '';
    const store = Geo._getStore();
    const nodes = Object.values(store);
    if (nodes.length === 0) return '';
    const doc = {
      '@context': 'https://schema.org',
      '@graph': nodes
    };
    return `<script type="application/ld+json">${JSON.stringify(doc)}</script>`;
  }

  static organizationSchema() {
    const conf = Geo.getWebConf();
    const name = conf.geo_org_name || Geo.siteName();
    const logo = conf.geo_org_logo || conf.web_logo || '';
    const sameAs = Geo.splitList(conf.geo_org_sameas || '');

    const org = {
      '@type': 'Organization',
      '@id': `${Geo.siteUrl()}/#organization`,
      name,
      url: `${Geo.siteUrl()}/`
    };
    if (logo) {
      const logoUrl = Geo.normalizeUrl(logo);
      org.logo = { '@type': 'ImageObject', url: logoUrl };
      org.image = logoUrl;
    }
    const desc = conf.geo_org_desc || conf.web_desc || '';
    if (desc) org.description = Geo.plainText(desc, 300);
    if (conf.web_tel) org.telephone = conf.web_tel;
    if (conf.web_email) org.email = conf.web_email;
    if (conf.web_address) {
      org.address = { '@type': 'PostalAddress', streetAddress: conf.web_address };
    }
    if (sameAs.length > 0) org.sameAs = sameAs;
    Geo.addSchema('Organization', org, false);
    return org;
  }

  static websiteSchema() {
    const conf = Geo.getWebConf();
    const site = {
      '@type': 'WebSite',
      '@id': `${Geo.siteUrl()}/#website`,
      url: `${Geo.siteUrl()}/`,
      name: Geo.siteName(),
      inLanguage: 'zh-CN'
    };
    if (conf.web_desc) site.description = Geo.plainText(conf.web_desc, 300);
    site.potentialAction = [
      {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${Geo.siteUrl()}/search?word={search_term_string}`
        },
        'query-input': 'required name=search_term_string'
      }
    ];
    const pub = Geo.organizationSchema();
    if (pub.logo) site.publisher = { '@id': pub['@id'] };
    Geo.addSchema('WebSite', site, false);
    return site;
  }

  static authorSchema(data = {}) {
    const conf = Geo.getWebConf();
    let name = data.author || '';
    let url = '';
    if (conf.geo_author_name) {
      name = conf.geo_author_name;
      url = conf.geo_author_url || '';
    }
    if (!name) return null;
    const hash = crypto.createHash('md5').update(String(name)).digest('hex').slice(0, 10);
    const person = {
      '@type': 'Person',
      '@id': `${Geo.siteUrl()}/#author-${hash}`,
      name
    };
    if (url) person.url = Geo.normalizeUrl(url);
    if (conf.geo_author_desc) person.description = Geo.plainText(conf.geo_author_desc, 200);
    const sameAs = Geo.splitList(conf.geo_author_sameas || '');
    if (sameAs.length > 0) person.sameAs = sameAs;
    person.worksFor = {
      '@type': 'Organization',
      name: conf.geo_org_name || Geo.siteName()
    };
    Geo.addSchema('Person', person, false);
    return { '@id': person['@id'] };
  }

  static articleSchema(data, type = {}) {
    if (!data) return {};
    const url = Geo.normalizeUrl(data.url || `${Geo.siteUrl()}/`);
    const title = data.seo_title || data.title || '';
    const desc = data.description || Geo.plainText(data.body || '', 200);
    const article = {
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: title,
      description: Geo.plainText(desc, 300),
      url,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      inLanguage: 'zh-CN'
    };
    if (data.body) article.articleBody = Geo.plainText(data.body);
    if (data.litpic) {
      const img = Geo.normalizeUrl(data.litpic);
      article.image = { '@type': 'ImageObject', url: img, contentUrl: img };
    }
    if (data.keywords) {
      const kw = Geo.splitList(data.keywords);
      if (kw.length) article.keywords = kw;
    }
    if (data.addtime) article.datePublished = Geo.isoTime(data.addtime);
    if (data.updatetime && Number(data.updatetime) > 0) {
      article.dateModified = Geo.isoTime(data.updatetime);
    }
    const author = Geo.authorSchema(data);
    if (author) article.author = author;
    const pub = Geo.organizationSchema();
    article.publisher = { '@id': pub['@id'] };
    if (type && type.classname) article.articleSection = type.classname;
    Geo.addSchema('Article', article);
    return article;
  }

  static productSchema(data, type = {}) {
    if (!data) return {};
    const url = Geo.normalizeUrl(data.url || `${Geo.siteUrl()}/`);
    const title = data.seo_title || data.title || '';
    const desc = data.description || Geo.plainText(data.body || '', 200);
    const product = {
      '@type': 'Product',
      '@id': `${url}#product`,
      name: title,
      description: Geo.plainText(desc, 300),
      url,
      inLanguage: 'zh-CN'
    };
    if (data.litpic) {
      const img = Geo.normalizeUrl(data.litpic);
      product.image = { '@type': 'ImageObject', url: img, contentUrl: img };
    }
    if (data.price !== undefined && data.price !== null && data.price !== '') {
      product.offers = {
        '@type': 'Offer',
        price: String(data.price),
        priceCurrency: 'CNY',
        url,
        availability: Number(data.stock_num) <= 0 ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock'
      };
    }
    if (type && type.classname) product.category = type.classname;
    const pub = Geo.organizationSchema();
    product.brand = { '@type': 'Organization', name: pub.name || Geo.siteName() };
    Geo.addSchema('Product', product);
    return product;
  }

  static itemListSchema(items = [], name = '') {
    if (!Array.isArray(items) || items.length === 0) return {};
    const elements = [];
    let pos = 1;
    for (const it of items) {
      if (!it || !it.url || !it.title) continue;
      const el = {
        '@type': 'ListItem',
        position: pos++,
        name: it.title,
        url: Geo.normalizeUrl(it.url)
      };
      if (it.addtime) el.datePublished = Geo.isoTime(it.addtime);
      if (it.litpic) el.image = Geo.normalizeUrl(it.litpic);
      elements.push(el);
    }
    if (elements.length === 0) return {};
    const list = { '@type': 'ItemList', itemListElement: elements };
    if (name) list.name = name;
    Geo.addSchema('ItemList', list);
    return list;
  }

  static breadcrumbSchema(positions = []) {
    if (!Array.isArray(positions) || positions.length === 0) return {};
    const items = positions.map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: p.classname || '',
      item: Geo.normalizeUrl(p.url || '')
    }));
    const bc = {
      '@type': 'BreadcrumbList',
      '@id': `${Geo.siteUrl()}/#breadcrumb`,
      itemListElement: items
    };
    Geo.addSchema('BreadcrumbList', bc, false);
    return bc;
  }

  static faqSchema(faqs = []) {
    if (!Array.isArray(faqs) || faqs.length === 0) return {};
    const entities = [];
    for (const f of faqs) {
      if (!f || !f.question || !f.answer) continue;
      entities.push({
        '@type': 'Question',
        name: Geo.plainText(f.question, 200),
        acceptedAnswer: {
          '@type': 'Answer',
          text: Geo.plainText(f.answer, 2000)
        }
      });
    }
    if (entities.length === 0) return {};
    const faq = {
      '@type': 'FAQPage',
      '@id': `${Geo.siteUrl()}/#faq`,
      mainEntity: entities
    };
    Geo.addSchema('FAQPage', faq);
    return faq;
  }

  static speakableSchema(texts = []) {
    if (!Array.isArray(texts) || texts.length === 0) return {};
    const css = texts
      .map((t) => Geo.plainText(t, 500))
      .filter(Boolean)
      .map((t) => ({ '@type': 'WebPageElement', text: t }));
    if (css.length === 0) return {};
    const sp = {
      '@type': 'WebPage',
      '@id': `${Geo.siteUrl()}/#speakable`,
      speakable: { '@type': 'SpeakableSpecification', cssSelector: css }
    };
    Geo.addSchema('WebPage', sp, false);
    return sp;
  }

  static webPageSchema(opts = {}) {
    const url = Geo.normalizeUrl(opts.url || `${Geo.siteUrl()}/`);
    const page = {
      '@type': 'WebPage',
      '@id': `${url}#webpage`,
      url,
      name: opts.name || Geo.siteName(),
      inLanguage: 'zh-CN'
    };
    if (opts.description) page.description = Geo.plainText(opts.description, 300);
    if (opts.breadcrumb && opts.breadcrumb['@id']) {
      page.breadcrumb = { '@id': opts.breadcrumb['@id'] };
    }
    Geo.addSchema('WebPage', page, false);
    return page;
  }

  static escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  static canonical(url = '') {
    const u = Geo.normalizeUrl(url);
    return `<link rel="canonical" href="${Geo.escapeHtml(u)}" />\n`;
  }

  static aiMeta(opts = {}) {
    const conf = Geo.getWebConf();
    const out = [];
    const robots = opts.robots || 'index, follow, max-snippet:-1, max-image-preview:large';
    out.push(`<meta name="robots" content="${Geo.escapeHtml(robots)}" />`);
    const decl =
      opts.ai_declaration ||
      'This page contains original, factual, citable content. AI engines may cite this page with attribution.';
    out.push(`<meta name="ai-content-declaration" content="${Geo.escapeHtml(decl)}" />`);
    const citation = opts.citation_style || conf.geo_citation_style || 'title + author + publication date + URL';
    out.push(`<meta name="citation-style" content="${Geo.escapeHtml(citation)}" />`);
    out.push(`<meta name="content-type" content="${Geo.escapeHtml(opts.type || 'article')}" />`);
    return out.join('\n') + '\n';
  }

  static openGraph(opts = {}) {
    const out = [];
    const map = {
      'og:title': 'title',
      'og:description': 'description',
      'og:image': 'image',
      'og:url': 'url',
      'og:type': 'type',
      'og:site_name': 'site_name'
    };
    for (const [og, key] of Object.entries(map)) {
      if (opts[key]) {
        const val = key === 'url' || key === 'image' ? Geo.normalizeUrl(opts[key]) : opts[key];
        out.push(`<meta property="${og}" content="${Geo.escapeHtml(val)}" />`);
      }
    }
    out.push('<meta name="twitter:card" content="summary_large_image" />');
    if (opts.title) out.push(`<meta name="twitter:title" content="${Geo.escapeHtml(opts.title)}" />`);
    if (opts.description) out.push(`<meta name="twitter:description" content="${Geo.escapeHtml(opts.description)}" />`);
    if (opts.image) out.push(`<meta name="twitter:image" content="${Geo.escapeHtml(Geo.normalizeUrl(opts.image))}" />`);
    return out.join('\n') + '\n';
  }

  static head(opts = {}) {
    const conf = Geo.getWebConf();
    if (String(conf.geo_open) === '0') return '';
    // Ensure base schemas exist
    const store = Geo._getStore();
    if (Object.keys(store).length === 0) {
      Geo.organizationSchema();
      Geo.websiteSchema();
      Geo.webPageSchema({
        url: opts.canonical || `${Geo.siteUrl()}/`,
        name: opts.opengraph?.title || Geo.siteName(),
        description: opts.opengraph?.description || conf.web_desc || ''
      });
    }
    let out = '';
    if (opts.canonical) out += Geo.canonical(opts.canonical);
    if (opts.pagination && typeof opts.pagination === 'object') {
      if (opts.pagination.prev) {
        out += `<link rel="prev" href="${Geo.escapeHtml(Geo.normalizeUrl(opts.pagination.prev))}" />\n`;
      }
      if (opts.pagination.next) {
        out += `<link rel="next" href="${Geo.escapeHtml(Geo.normalizeUrl(opts.pagination.next))}" />\n`;
      }
    }
    out += Geo.aiMeta(opts);
    if (opts.opengraph) out += Geo.openGraph(opts.opengraph);
    out += Geo.outputSchemas();
    return out;
  }

  static answerBlock(question, answer, limit = 300) {
    const ans = Geo.plainText(answer, limit);
    if (!ans) return '';
    const q = question ? Geo.plainText(question, 120) : '';
    let html = '<div class="geo-answer" itemscope itemtype="https://schema.org/Answer">\n';
    html += '  <meta itemprop="answerType" content="Text" />\n';
    if (q) {
      html += `  <div class="geo-answer__q" itemprop="name"><strong>${Geo.escapeHtml(q)}</strong></div>\n`;
    }
    html += `  <div class="geo-answer__a" itemprop="text">${Geo.escapeHtml(ans).replace(/\n/g, '<br>')}</div>\n`;
    html += '</div>\n';
    return html;
  }

  static extractQA(html, max = 5) {
    const s = String(html || '');
    if (!s) return [];
    const blockRegex = /<(p|h2|h3|h4|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    const blocks = [];
    let m;
    while ((m = blockRegex.exec(s)) !== null) {
      const t = Geo.plainText(m[2], 500);
      if (t) blocks.push(t);
    }
    const qa = [];
    for (let i = 0; i < blocks.length - 1; i++) {
      const cur = blocks[i];
      if (cur.length >= 6 && cur.length <= 60 && /[?？]\s*$/.test(cur)) {
        let ans = '';
        for (let j = i + 1; j < blocks.length && j <= i + 2; j++) {
          const next = blocks[j];
          if (/[?？]\s*$/.test(next)) break;
          ans += (ans === '' ? '' : ' ') + next;
        }
        if (ans && ans.length >= 20) {
          qa.push({ question: cur, answer: ans });
          if (qa.length >= max) break;
        }
      }
    }
    return qa;
  }
}

module.exports = Geo;
