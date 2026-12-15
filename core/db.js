/**
 * 唯一CMS (WeiyiCMS) 数据库与 ORM 模型层 (对应 FrPHP Model + DB_API)
 * 支持 PDO 风格参数化预处理，内置后台操作日志钩子 (AdminLog)
 */
const mysql = require('mysql2/promise');
const config = require('../conf/config');
const { getCurrentContext } = require('./session');

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  charset: config.db.charset || 'utf8mb4',
  waitForConnections: true,
  connectionLimit: config.db.connectionLimit || 20,
  queueLimit: 0,
  multipleStatements: false
});

const DB_PREFIX = config.db.prefix || 'jz_';

let adminLogHook = null;
function registerAdminLogHook(hookObj) {
  adminLogHook = hookObj;
}

class Model {
  constructor(table = '', hasPrefix = true) {
    this.rawTable = String(table || '').trim().toLowerCase();
    if (!this.rawTable) {
      this.table = '';
    } else if (hasPrefix && !this.rawTable.startsWith(DB_PREFIX)) {
      this.table = DB_PREFIX + this.rawTable;
    } else {
      this.table = this.rawTable;
    }
    this._skipLog = false;
  }

  withoutLog() {
    this._skipLog = true;
    return this;
  }

  /**
   * 将 where 条件编译为 { sql, params }
   * 支持：
   * - 字符串 SQL 条件（如 "isshow=1 and tid in (1,2)"）
   * - 对象条件（如 { id: 5, isshow: 1 }）
   */
  buildWhere(where) {
    if (!where) {
      return { sql: '1=1', params: [] };
    }
    if (typeof where === 'string') {
      const trimmed = where.trim();
      if (!trimmed) return { sql: '1=1', params: [] };
      const cleaned = trimmed.replace(/^where\s+/i, '');
      return { sql: cleaned, params: [] };
    }
    // 支持参数化数组语法：[ 'sql with ? placeholders', [param1, param2] ] 或 [ 'sql with ?', param1, param2 ]
    if (Array.isArray(where)) {
      if (typeof where[0] === 'string') {
        const cleaned = where[0].trim().replace(/^where\s+/i, '');
        const params = Array.isArray(where[1]) ? where[1] : where.slice(1);
        return { sql: cleaned || '1=1', params };
      }
    }
    if (typeof where === 'object') {
      const parts = [];
      const params = [];
      for (const [k, v] of Object.entries(where)) {
        if (v === undefined) continue;
        const safeKey = String(k).replace(/[^a-zA-Z0-9_]/g, '');
        if (!safeKey) continue;
        if (v === null) {
          parts.push(`\`${safeKey}\` IS NULL`);
        } else if (Array.isArray(v)) {
          const op = String(v[0] || '').toLowerCase();
          if (op === 'in' && Array.isArray(v[1])) {
            if (v[1].length === 0) {
              parts.push('1=0');
            } else {
              parts.push(`\`${safeKey}\` IN (${v[1].map(() => '?').join(',')})`);
              params.push(...v[1]);
            }
          } else if (['>', '<', '>=', '<=', '!=', '<>', 'like'].includes(op)) {
            parts.push(`\`${safeKey}\` ${op.toUpperCase()} ?`);
            params.push(v[1]);
          } else {
            parts.push(`\`${safeKey}\` = ?`);
            params.push(v[0]);
          }
        } else {
          parts.push(`\`${safeKey}\` = ?`);
          params.push(v);
        }
      }
      return {
        sql: parts.length ? parts.join(' AND ') : '1=1',
        params
      };
    }
    return { sql: '1=1', params: [] };
  }

  async findAll(where = null, order = null, fields = null, limit = null) {
    const { sql: whereSql, params } = this.buildWhere(where);
    const cols = fields && fields !== 'null' ? fields : '*';
    let sql = `SELECT ${cols} FROM \`${this.table}\` WHERE ${whereSql}`;
    if (order && String(order).trim() !== '' && order !== 'null') {
      sql += ` ORDER BY ${order}`;
    }
    if (limit !== null && limit !== undefined && limit !== '' && limit !== 'null') {
      sql += ` LIMIT ${limit}`;
    }
    try {
      const [rows] = await pool.query(sql, params);
      return rows || [];
    } catch (err) {
      if (config.APP_DEBUG) {
        console.error('[DB findAll Error]', sql, params, err.message);
      } else {
        console.error('[DB findAll Error]', this.table, err.code || err.message);
      }
      return [];
    }
  }

  async find(where = null, order = null, fields = null) {
    const rows = await this.findAll(where, order, fields, 1);
    return rows && rows.length > 0 ? rows[0] : null;
  }

  async getField(where = null, field = 'id', order = null) {
    const row = await this.find(where, order, field);
    if (!row) return null;
    const cleanField = String(field).replace(/`/g, '').trim();
    return row[cleanField] !== undefined ? row[cleanField] : Object.values(row)[0];
  }

  async getCount(where = null) {
    const { sql: whereSql, params } = this.buildWhere(where);
    const sql = `SELECT COUNT(*) AS total FROM \`${this.table}\` WHERE ${whereSql}`;
    try {
      const [rows] = await pool.query(sql, params);
      return rows && rows[0] ? parseInt(rows[0].total, 10) || 0 : 0;
    } catch (err) {
      console.error('[DB getCount Error]', this.table, err.code || err.message);
      return 0;
    }
  }

  async getSum(where = null, field = 'id') {
    const { sql: whereSql, params } = this.buildWhere(where);
    const cleanField = String(field).replace(/[^a-zA-Z0-9_]/g, '');
    const sql = `SELECT SUM(\`${cleanField}\`) AS total FROM \`${this.table}\` WHERE ${whereSql}`;
    try {
      const [rows] = await pool.query(sql, params);
      return rows && rows[0] && rows[0].total !== null ? Number(rows[0].total) : 0;
    } catch (err) {
      console.error('[DB getSum Error]', this.table, err.code || err.message);
      return 0;
    }
  }

  async add(data = {}) {
    if (!data || typeof data !== 'object') return false;
    // Filter columns to valid table columns automatically if needed
    const validCols = await this.getTableColumns();
    const keys = [];
    const vals = [];
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined) continue;
      if (validCols.size > 0 && !validCols.has(k)) continue;
      keys.push(`\`${k}\``);
      vals.push(v);
    }
    if (keys.length === 0) return false;
    const placeholders = keys.map(() => '?').join(', ');
    const sql = `INSERT INTO \`${this.table}\` (${keys.join(', ')}) VALUES (${placeholders})`;
    const [result] = await pool.query(sql, vals);
    const insertId = result && result.insertId ? result.insertId : true;

    if (!this._skipLog && adminLogHook && this._shouldAudit()) {
      try {
        await adminLogHook.logCreate(this.rawTable, insertId, data);
      } catch (e) {}
    }
    return insertId;
  }

  async update(where, data = {}) {
    if (!data || typeof data !== 'object') return false;
    const validCols = await this.getTableColumns();
    const sets = [];
    const setParams = [];
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined) continue;
      if (validCols.size > 0 && !validCols.has(k)) continue;
      sets.push(`\`${k}\` = ?`);
      setParams.push(v);
    }
    if (sets.length === 0) return true;

    const { sql: whereSql, params: whereParams } = this.buildWhere(where);

    let oldRows = [];
    const doAudit = !this._skipLog && adminLogHook && this._shouldAudit();
    if (doAudit) {
      try {
        const [rows] = await pool.query(
          `SELECT * FROM \`${this.table}\` WHERE ${whereSql} LIMIT 50`,
          whereParams
        );
        oldRows = rows || [];
      } catch (e) {}
    }

    const sql = `UPDATE \`${this.table}\` SET ${sets.join(', ')} WHERE ${whereSql}`;
    const [result] = await pool.query(sql, [...setParams, ...whereParams]);

    if (doAudit && oldRows.length > 0) {
      try {
        await adminLogHook.logUpdate(this.rawTable, oldRows, data);
      } catch (e) {}
    }
    return result ? result.affectedRows >= 0 : true;
  }

  async delete(where) {
    if (!where) return false;
    const { sql: whereSql, params: whereParams } = this.buildWhere(where);

    let oldRows = [];
    const doAudit = !this._skipLog && adminLogHook && this._shouldAudit();
    if (doAudit) {
      try {
        const [rows] = await pool.query(
          `SELECT * FROM \`${this.table}\` WHERE ${whereSql} LIMIT 50`,
          whereParams
        );
        oldRows = rows || [];
      } catch (e) {}
    }

    const sql = `DELETE FROM \`${this.table}\` WHERE ${whereSql}`;
    const [result] = await pool.query(sql, whereParams);

    if (doAudit && oldRows.length > 0) {
      try {
        await adminLogHook.logDelete(this.rawTable, oldRows);
      } catch (e) {}
    }
    return result ? result.affectedRows >= 0 : true;
  }

  async goInc(where, field, vp = 1) {
    const { sql: whereSql, params } = this.buildWhere(where);
    const cleanField = String(field).replace(/[^a-zA-Z0-9_]/g, '');
    const step = Number(vp) || 1;
    const sql = `UPDATE \`${this.table}\` SET \`${cleanField}\` = COALESCE(\`${cleanField}\`, 0) + ? WHERE ${whereSql}`;
    const [res] = await pool.query(sql, [step, ...params]);
    return res;
  }

  async goDec(where, field, vp = 1) {
    const { sql: whereSql, params } = this.buildWhere(where);
    const cleanField = String(field).replace(/[^a-zA-Z0-9_]/g, '');
    const step = Number(vp) || 1;
    const sql = `UPDATE \`${this.table}\` SET \`${cleanField}\` = COALESCE(\`${cleanField}\`, 0) - ? WHERE ${whereSql}`;
    const [res] = await pool.query(sql, [step, ...params]);
    return res;
  }

  async findSql(sql, params = []) {
    const [rows] = await pool.query(sql, params);
    return Array.isArray(rows) ? rows : [];
  }

  async runSql(sql, params = []) {
    const [result] = await pool.query(sql, params);
    return result;
  }

  async getTableColumns() {
    if (!this.table) return new Set();
    if (Model._colCache.has(this.table)) {
      return Model._colCache.get(this.table);
    }
    try {
      const [rows] = await pool.query(`SHOW COLUMNS FROM \`${this.table}\``);
      const colSet = new Set(rows.map((r) => r.Field));
      Model._colCache.set(this.table, colSet);
      return colSet;
    } catch (e) {
      return new Set();
    }
  }

  static clearColumnCache(table = null) {
    if (table) {
      const full = table.startsWith(DB_PREFIX) ? table : DB_PREFIX + table;
      Model._colCache.delete(full);
    } else {
      Model._colCache.clear();
    }
  }

  _shouldAudit() {
    if (['admin_log', 'admin_log_diff', 'visit_log', 'visit_day'].includes(this.rawTable)) {
      return false;
    }
    const ctx = getCurrentContext();
    if (!ctx || !ctx.req) return false;
    return Boolean(ctx.req.isAdminRoute || (ctx.req.session && ctx.req.session.admin));
  }
}

Model._colCache = new Map();

function M(table = '', hasPrefix = true) {
  return new Model(table, hasPrefix);
}

module.exports = {
  pool,
  DB_PREFIX,
  Model,
  M,
  registerAdminLogHook
};
