# Changelog

本项目遵循 [Semantic Versioning 2.0.0](https://semver.org/) 与 [Keep a Changelog](https://keepachangelog.com/) 规范。

## [2.2.0] - 2026-12-15

### Added
- feat(security): add admin IP whitelist middleware with CIDR and wildcard support (`1b77a6f`)

## [2.1.3] - 2026-12-15

### Fixed
- fix(admin): restore missing layui.table declaration in article, product, and extmolds list templates (`1e672b7`)

## [2.1.2] - 2026-12-15

### Docs
- docs(readme): expand showcase to 12 screenshots including visit statistics dashboard (`d4818a2`)

## [2.1.1] - 2026-12-15

### Docs
- docs(readme): add frontend & admin showcase screenshots and fix logo path (`8b3e66b`)

## [2.1.0] - 2026-12-15

### Added
- feat(assets): replace legacy uploads with 16 MIT open-source SVG assets and sync SQL (`24e0516`)

### Fixed
- fix(admin): remove invalid backslash quote escape in admin index template (`7ac78f3`)

## [2.0.3] - 2026-12-15

### Fixed
- fix(interactive): implement Uploader.saveUploadedFile and parameterize comment list query (`11de5c2`)

### Changed
- perf(cache): bound memory cache with async persistence and scope LoginGuard IP clearing (`239dd65`)

## [2.0.2] - 2026-12-15

### Fixed
- fix(upload): enforce Uploader security checks and async writes in Common uploads (`396963e`)

### Other
- chore(scripts): organize scripts into root, tests/, and archive/ with README (`9b63457`)

## [2.0.1] - 2026-12-15

### Added
- feat(ops): add /health endpoint, graceful shutdown, trust proxy and docker-compose DB config (`0d51a15`)

### Fixed
- fix(security): sanitize DB identifiers, confine template paths and guard URI decoding (`eee3ea6`)

### Changed
- perf(session): skip empty session persistence, use async writes and bounded memory cache (`4cf4ee8`)

### Docs
- docs(license): add MIT LICENSE file (`bfe6bc0`)

## [2.0.0] - 2026-12-15

### Added
- 建立 `WeiyiCMS v2.0.0` 纯 Node.js（Express + MySQL2 + WeiyiView）版本基线。
- 前台系统：现代深色主题（`static/modern`）、7 段式模板架构、商品详情与购物结算闭环、完整会员中心（订单/钱包/收藏/投稿/站内通知）。
- 后台系统：18 个管理控制器与 Layui 后台视图，支持栏目/模型/字段/内容/订单/会员/回收站/访问统计/安全审计与系统配置。
- 安全与扩展模块：参数化查询构造器、`AsyncLocalStorage` 会话隔离、`LoginGuard` 防爆破、`HtmlPurifier` 富文本净化、安全文件上传、SVG 验证码、字段级操作审计（`AdminLog`）。
- AI / GEO 支持：自动生成 Schema.org JSON-LD、`llms.txt` / `llms-full.txt` / `llms-faq.txt` 与 GEO 后台检测。
- 容器与进程部署配置：`Dockerfile`、`docker-compose.yml`、`ecosystem.config.js`、`nginx.conf.example`。
- 工程版本管理基础设施：`.gitignore`、`.gitattributes`、`.env.example`、`scripts/release.js` 与 `docs/VERSIONING.md`，并将 `conf/config.js` 版本号统一关联至 `package.json`。
