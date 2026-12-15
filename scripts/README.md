# Scripts 目录说明

为保持运维与测试脚本清晰可维护，`scripts/` 按用途分为三层：

## 1. 核心常用脚本（`scripts/` 根目录）

| 脚本 | 对应 npm 命令 / 用途 |
| :--- | :--- |
| `init-db.js` | `npm run init-db` — 初始化数据库与表结构 |
| `release.js` | `npm run release:patch\|minor\|major` — 自动化发版、更新 `CHANGELOG.md` 并打 Git Tag |
| `verify-all.js` | `npm test` — 全站核心功能综合验证 |
| `security-audit.js` | 代码级安全与 SQL 注入静态扫描 |
| `test-order-payment-usercenter.js` | 订单、支付与会员中心 13 项端到端闭环测试 |
| `capture-all-views.js` | 无头浏览器页面渲染截图巡检 |
| `export-latest-db.js` | 导出最新数据库结构与数据至 `sql/` |

## 2. 专项测试脚本（`scripts/tests/`）

包含针对栏目、搜索、模板渲染、字段上传、登录流、JS 语法、图片与样式链接等专项回归测试脚本，可直接通过 `node scripts/tests/<name>.js` 运行。

## 3. 历史归档脚本（`scripts/archive/`）

包含从旧版 PHP 迁移至 Node.js 过程中使用的一次性补丁（`patch-*.js`）、数据库清洗与结构巡检（`inspect-*.js` / `clean-*.js` / `check-*.js`）脚本，仅作历史审计留存，日常运维无需执行。
