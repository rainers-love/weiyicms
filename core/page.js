/**
 * 唯一CMS (WeiyiCMS) 分页引擎 (对应 FrPHP Page 类)
 */
const { M } = require('./db');
const config = require('../conf/config');

class Page {
  constructor(table, hasPrefix = true) {
    this.table = table;
    this.hasPrefix = hasPrefix;
    this._where = '1=1';
    this._fields = '*';
    this._orderby = 'id desc';
    this._limit = 15;
    this._page = 1;
    this.typeurl = '';
    this.paged = 'page';

    this.sum = 0;
    this.allpage = 1;
    this.currentPage = 1;
    this.listpage = {
      current: '',
      current_num: 1,
      prev: '',
      next: '',
      list: [],
      allpage: 1,
      count: 0
    };
    this.prevpage = '';
    this.nextpage = '';
    this.datalist = [];
  }

  where(w) {
    if (w) this._where = w;
    return this;
  }

  fields(f) {
    if (f && f !== 'null') this._fields = f;
    return this;
  }

  orderby(o) {
    if (o && o !== 'null') this._orderby = o;
    return this;
  }

  limit(l) {
    const n = parseInt(l, 10);
    if (n > 0) this._limit = n;
    return this;
  }

  page(p) {
    const n = parseInt(p, 10);
    this._page = n > 0 ? n : 1;
    return this;
  }

  setPage(opts = {}) {
    if (opts.limit) this.limit(opts.limit);
    if (opts.page) this.page(opts.page);
    return this;
  }

  async goSql(rawSql) {
    const sql = rawSql || this._where || '';
    if (!sql) return [];
    try {
      const countSql = `SELECT COUNT(*) AS total FROM (${sql}) AS _tbl_count`;
      const countRes = await M().runSql(countSql);
      this.sum = Number(countRes?.[0]?.total || 0);
    } catch (e) {
      this.sum = 0;
    }
    this.allpage = Math.max(1, Math.ceil(this.sum / this._limit));
    this.currentPage = Math.min(Math.max(1, this._page), this.allpage);
    const offset = (this.currentPage - 1) * this._limit;

    const pagedSql = `${sql} LIMIT ${offset}, ${this._limit}`;
    this.datalist = (await M().runSql(pagedSql)) || [];
    this.pageList(5);
    return this.datalist;
  }

  async go() {
    const model = M(this.table, this.hasPrefix);
    this.sum = await model.getCount(this._where);
    this.allpage = Math.max(1, Math.ceil(this.sum / this._limit));
    this.currentPage = Math.min(Math.max(1, this._page), this.allpage);
    const offset = (this.currentPage - 1) * this._limit;
    this.datalist = await model.findAll(
      this._where,
      this._orderby,
      this._fields,
      `${offset},${this._limit}`
    );
    this.pageList(5);
    return this.datalist;
  }

  pageList(pv = 5, urlPrefix = null) {
    const cur = this.currentPage;
    const total = this.allpage;
    const ext = config.File_TXT_HIDE ? '' : (config.File_TXT || '.html');

    const buildUrl = (pageNum) => {
      if (urlPrefix) {
        return `${urlPrefix}${pageNum}`;
      }
      if (this.typeurl === 'tpl') {
        return `?${this.paged}=${pageNum}`;
      }
      if (this.typeurl && this.typeurl.startsWith('/')) {
        const base = this.typeurl.replace(/\.html$/i, '');
        if (pageNum <= 1) return `${base}${ext}`;
        return `${base}-${pageNum}${ext}`;
      }
      return `?page=${pageNum}`;
    };

    const prevUrl = cur > 1 ? buildUrl(cur - 1) : '';
    const nextUrl = cur < total ? buildUrl(cur + 1) : '';
    const list = [];

    const half = Math.floor(pv / 2);
    let start = Math.max(1, cur - half);
    let end = Math.min(total, start + pv - 1);
    if (end - start + 1 < pv) {
      start = Math.max(1, end - pv + 1);
    }

    for (let i = start; i <= end; i++) {
      list.push({
        num: i,
        url: buildUrl(i)
      });
    }

    this.prevpage = prevUrl;
    this.nextpage = nextUrl;
    this.listpage = {
      current: buildUrl(cur),
      current_num: cur,
      prev: prevUrl,
      next: nextUrl,
      list,
      allpage: total,
      count: this.sum
    };

    let html = '<ul class="pagination">';
    if (prevUrl) {
      html += `<li class="page-item"><a class="page-link" href="${prevUrl}">«</a></li>`;
    }
    for (const item of list) {
      const active = item.num === cur ? ' active' : '';
      html += `<li class="page-item${active}"><a class="page-link" href="${item.url}">${item.num}</a></li>`;
    }
    if (nextUrl) {
      html += `<li class="page-item"><a class="page-link" href="${nextUrl}">»</a></li>`;
    }
    html += '</ul>';
    return html;
  }
}

module.exports = Page;
