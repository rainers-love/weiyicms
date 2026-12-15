# 唯一CMS (WeiyiCMS) v2.0 软件操作手册（前后台全功能指南）

> **软件名称**：唯一CMS（`weiyicms`）  
> **技术栈**：Node.js (Express 4 + MySQL2 Promise 连接池 + `WeiyiView` 异步双语法模板引擎)  
> **数据库名称**：`weiyicms`（MySQL 5.7+ / 8.0+，共 41 张数据表，表前缀 `jz_`）  
> **项目根目录**：`h:\pro\jizhi\jizhicms\weiyicms`

---

## 目录

1. [系统概述与架构设计](#1-系统概述与架构设计)
2. [环境要求与快速启动](#2-环境要求与快速启动)
3. [目录结构说明](#3-目录结构说明)
4. [数据库结构说明（41张表）](#4-数据库结构说明41张表)
5. [前台网站功能操作指南](#5-前台网站功能操作指南)
6. [后台管理系统操作指南](#6-后台管理系统操作指南)
   - [6.1 后台登录与安全防爆破](#61-后台登录与安全防爆破)
   - [6.2 后台桌面与控制台首页](#62-后台桌面与控制台首页)
   - [6.3 栏目管理（Classtype）](#63-栏目管理classtype)
   - [6.4 内容管理（文章/商品/单页/扩展模型）](#64-内容管理文章商品单页扩展模型)
   - [6.5 模型与自定义字段管理（Molds & Fields）](#65-模型与自定义字段管理molds--fields)
   - [6.6 会员、评论、留言与订单管理](#66-会员评论留言与订单管理)
   - [6.7 营销与SEO工具（TAG、推荐属性、内链、轮播、友链、回收站）](#67-营销与seo工具tag推荐属性内链轮播友链回收站)
   - [6.8 系统配置、图库、缓存与数据库备份](#68-系统配置图库缓存与数据库备份)
   - [6.9 AI 智能建站助手（仅超级管理员）](#69-ai-智能建站助手仅超级管理员)
   - [6.10 GEO 生成式引擎优化控制台](#610-geo-生成式引擎优化控制台)
   - [6.11 密码复杂度策略与安全合规](#611-密码复杂度策略与安全合规)
   - [6.12 后台操作审计日志（字段级 Diff）](#612-后台操作审计日志字段级-diff)
7. [常见问题排查（FAQ）](#7-常见问题排查faq)

---

## 1. 系统概述与架构设计

**唯一CMS（WeiyiCMS）** 是一套基于 Node.js 构建的企业级内容管理系统（CMS），完整继承并升级了原站点的数据模型、前后台业务闭环、AI 智能助手、GEO 生成式搜索引擎优化以及企业级安全加固能力。

### 核心特性

1. **100% 数据库结构兼容**：使用独立的新增数据库 `weiyicms`，完整保留全部 **41 张业务与扩展数据表**，无需迁移转换即可无缝读写。
2. **双语法异步模板引擎 (`WeiyiView`)**：
   - 支持 **唯一CMS 专属命名空间标签**：`{wy:loop}`、`{wy:screen}`、`{wy:nav}`、`{wy:links}`、`{wy:banner}`、`{wy:tags}`、`{wy:config}`、`{wy:field}`、`{wy:geo}`、`{wy:date}`、`{wy:include}`。
   - 同时 100% 兼容 **原生模板标签**：`{loop}`、`{screen}`、`{foreach}`、`{for}`、`{if}/{else if}/{else}`、`{fun ...}`、`{$var}`、`{php .../}`、`{include="..."}`。
3. **AI 智能建站助手 (`AiController`)**：支持接入 DeepSeek、OpenAI、通义千问（Qwen）、智谱 GLM、Moonshot、豆包等兼容 OpenAI 规范的大模型，提供 13 个 Function Calling 工具，支持对话改模板、可视化点选编辑、文件自动快照备份与一键回滚。
4. **GEO 生成式引擎优化 (`GeoController` + `LlmsTxt`)**：内置 Schema.org JSON-LD `@graph` 实体关系图谱、答案摘要块（Answer Block）、正文问答抽取（FAQPage）以及自动生成 `/llms.txt`、`/llms-faq.txt`、`/llms-full.txt`、`/.well-known/llms.txt`。
5. **企业级安全防护体系**：
   - 登录密码 RSA-2048 非对称加密传输 + `md5(md5(plain) + 'YF')` 存储兼容；
   - IP + 账号双维度防暴力破解（15 分钟 5 次失败自动锁定 15 分钟）；
   - 密码复杂度策略引擎（长度、字符种类、100+ 弱密码黑名单、防账户名相似、0~100 强度评分）；
   - 全量操作审计日志（自动记录新增/修改/删除及字段级变更前后对比 Diff，敏感字段自动脱敏）；
   - 服务端 HTML 白名单净化器（`HtmlPurifier`）与上传文件魔数校验。

---

## 2. 环境要求与快速启动

### 2.1 运行环境要求

- **Node.js**：v18.0.0 及以上（推荐 v20 / v22 / v24 LTS）
- **MySQL**：5.7.x 或 8.0.x（字符集 `utf8mb4`）
- **操作系统**：Windows / Linux / macOS 跨平台支持

### 2.2 快速启动步骤

```bash
# 1. 进入唯一CMS项目目录
cd h:\pro\jizhi\jizhicms\weiyicms

# 2. 安装依赖（已预装 express, mysql2, multer, cookie-parser）
npm install

# 3. 初始化或校验 MySQL `weiyicms` 数据库（自动检测并导入 41 张表）
npm run init-db

# 4. 运行全链路自动化自检（可选）
npm test

# 5. 启动唯一CMS服务（默认端口 3000）
npm start
```

启动成功后，控制台将输出：

- **前台访问地址**：`http://127.0.0.1:3000/`
- **后台管理地址**：`http://127.0.0.1:3000/admin.php`（或 `http://127.0.0.1:3000/index.php/admins/Login/index`）
- **GEO 索引入口**：`http://127.0.0.1:3000/llms.txt`

---

## 3. 目录结构说明

```text
weiyicms/
├── server.js                  # Express 主服务入口
├── package.json               # 项目配置与启动脚本
├── conf/
│   ├── config.js              # 数据库连接(weiyicms)、端口、路径与安全配置
│   └── functions.js           # 全局辅助函数库与内存高速缓存快照(runtimeStore)
├── core/
│   ├── cache.js               # 内存 + 文件双层缓存组件
│   ├── controller.js          # 控制器基类(BaseController)与动态字段表单渲染器
│   ├── db.js                  # MySQL2 Promise 连接池与 M() ORM 模型(含自动审计钩子)
│   ├── page.js                # 通用分页器(Page)
│   ├── session.js             # 会话管理中间件与 AsyncLocalStorage 请求上下文
│   └── view.js                # WeiyiView 异步双语法模板编译引擎
├── extend/
│   ├── AdminLog.js            # 后台操作日志与字段级 Diff 审计引擎
│   ├── Geo.js                 # GEO JSON-LD @graph 图谱与答案块生成器
│   ├── HtmlPurifier.js        # 服务端 HTML 白名单 XSS 过滤器
│   ├── LlmsTxt.js             # llms.txt / llms-faq.txt / llms-full.txt 生成器
│   ├── LoginGuard.js          # 登录防暴力破解组件
│   ├── PasswordPolicy.js      # 密码复杂度策略与强度评估引擎
│   ├── Pinyin.js              # 汉字转拼音 URL 别名生成器
│   ├── Uploader.js            # 文件上传与百度 UEditor 协议处理器
│   └── Vercode.js             # 纯 Node.js 矢量 SVG 验证码生成器
├── app/
│   ├── home/
│   │   └── router.js          # 前台全量控制器与路由分发
│   └── admin/
│       ├── router.js          # 后台 34 个管理控制器与路由分发
│       ├── ai-service.js      # AI 助手多平台接入与 13 个 Function Calling 工具实现
│       └── t/tpl/             # 后台管理系统视图模板 (109 个模板文件)
├── static/
│   ├── cms/                   # 前台默认主题模板 (60 个模板文件)
│   ├── common/                # 公共前端静态资源与 UEditor 组件
│   └── upload/                # 上传文件存储目录
├── sql/
│   └── weiyicms.sql           # 完整数据库结构与初始数据 SQL 备份
├── scripts/
│   ├── init-db.js             # 数据库初始化与表结构校验脚本
│   └── verify-all.js          # 全链路自动化回归测试套件
└── docs/
    ├── WEIYICMS_MANUAL.md     # 软件操作手册（本文档）
    └── TEMPLATE_TAGS_GUIDE.md # 模板引擎与功能标签使用说明文档
```

---

## 4. 数据库结构说明（41张表）

数据库名称为 **`weiyicms`**（表前缀 `jz_`），与原系统表结构 100% 保持一致：

| 分类 | 数据表名 | 用途说明 |
| :--- | :--- | :--- |
| **核心内容与栏目** | `jz_classtype` | 网站栏目表（支持无限级父子栏目、SEO标题、模板绑定、访问权限组） |
| | `jz_article` | 文章内容表（新闻动态、博客、常见问题等） |
| | `jz_product` | 商品/案例内容表（支持多图 `pictures`、价格 `price`、库存 `stock`、扩展筛选属性） |
| | `jz_page` | 单页模型扩展表 |
| | `jz_molds` | 内容模型定义表（`article`、`product`、`page`、`message` 等及自定义模型） |
| | `jz_fields` | 动态扩展字段定义表（支持 21 种表单控件与前台多条件筛选配置） |
| | `jz_attr` | 内容推荐属性表（头条、推荐、轮播、置顶等 `jzattr`） |
| | `jz_tags` | 全站 TAG 标签表 |
| | `jz_chain` | 正文关键词自动内链表 |
| | `jz_customurl` | 自定义别名 URL 路由映射表 |
| | `jz_recycle` | 内容回收站表（支持一键还原或彻底删除） |
| **轮播、友链与附件** | `jz_collect` / `jz_collect_type` | 轮播图/广告位及分类表 |
| | `jz_links` / `jz_link_type` | 友情链接及分类表 |
| | `jz_pictures` | 全站上传图片与附件资源库表 |
| **会员、互动与交易** | `jz_member` / `jz_member_group` | 注册会员及会员等级分组表 |
| | `jz_comment` | 内容评论与多级回复表 |
| | `jz_message` / `jz_messagetype` | 在线留言反馈及分类表 |
| | `jz_orders` / `jz_buylog` | 商城订单表与钱包充值/交易流水表 |
| | `jz_task` | 站内信与消息通知表 |
| **后台权限、安全与审计** | `jz_level` / `jz_level_group` | 后台管理员账号与角色权限组表 |
| | `jz_ruler` | 后台控制器/方法级权限节点表 |
| | `jz_layout` | 后台桌面顶部与左侧菜单布局配置表 |
| | `jz_sysconfig` / `jz_ctype` | 系统全局参数配置表（含 `ai_config`、`password_policy`、GEO 配置）与配置分组表 |
| | `jz_admin_log` | 后台操作审计主日志表 |
| | `jz_admin_log_diff` | 后台操作字段级变更明细表（记录 `oldval` 与 `newval`） |
| **扩展与插件表** | `jz_plugins`、`jz_hook`、`jz_cache`、`jz_vercode`、`jz_wechat`、`jz_pingjia`、`jz_baoming`、`jz_kazu`、`jz_mingong` | 插件管理、钩子、缓存规则、验证码及业务扩展模型表 |

---

## 5. 前台网站功能操作指南

1. **网站首页 (`/`)**：
   - 自动加载导航栏目树、首页轮播 Banner、推荐服务、最新案例展示、新闻动态、合作伙伴友链以及 GEO `Organization` / `WebSite` / `WebPage` JSON-LD 结构化数据。
2. **栏目列表页 (`/{htmlurl}.html` / `/{htmlurl}-{page}.html`)**：
   - 如 `/product.html`（公司产品）、`/news.html`（公司新闻）、`/about-us.html`（关于我们）、`/contact.html`（联系我们）、`/faq.html`（常见问题）。
   - 支持路径式分页（如 `/news-2.html`）与查询参数分页（`?page=2`），自动输出 `BreadcrumbList` 与 `ItemList` 结构化数据。
3. **内容详情页 (`/{htmlurl}/{id}.html`)**：
   - 如 `/znxw/1.html`、`/free/1.html`。
   - 自动执行正文关键词内链替换（`jz_chain`）、计算上一篇/下一篇、注入 GEO 答案摘要块（`$geoAnswer`）与正文自动抽取的 `FAQPage` 结构化数据。
4. **多条件属性筛选 (`/screen-{molds}-{tid}-{field}-{value}.html`)**：
   - 如 `/screen-product-1-colors-red.html`，支持多字段组合过滤与选中高亮（`$filters`）。
5. **全站搜索 (`/search` 与 `/searchAll`)**：
   - 单模型搜索：`/search?molds=article&word=关键词`
   - 跨模型联合搜索：`/searchAll?word=关键词`
6. **TAG 标签聚合 (`/tags.html` 与 `/tags/index/id/{id}.html`)**：
   - 聚合展示包含指定 TAG 的全部文章与商品。
7. **会员中心 (`/login/*` 与 `/user/*`)**：
   - **注册与登录**：`/login/register.html`、`/login/index.html`（强制执行密码复杂度策略与登录防爆破保护）。
   - **会员个人中心**：`/user/index.html`、修改资料（`/user/userinfo.html`）、修改密码（`/user/password.html`）、在线投稿（`/user/release.html`）、我的收藏/点赞（`/user/collect.html`、`/user/likes.html`）、购物车与订单管理（`/user/cart.html`、`/user/order.html`）。

---

## 6. 后台管理系统操作指南

### 6.1 后台登录与安全防爆破

- **访问入口**：`http://127.0.0.1:3000/admin.php` 或 `http://127.0.0.1:3000/index.php/admins/Login/index`
- **加密登录流程**：
  1. 登录页面加载时，服务端动态生成 RSA-2048 密钥对并将公钥注入页面；
  2. 提交表单时，前端使用 `JSEncrypt` 将明文密码加密为 `RSA_ENC:<base64>` 密文传输，防止网络抓包泄露明文；
  3. 同一 IP 或同一用户名在 15 分钟内连续输错密码 5 次，系统将自动锁定 15 分钟并记录安全审计日志。

### 6.2 后台桌面与控制台首页

- 登录成功后进入后台主框架（`Index/index`），顶部展示快捷菜单、清除缓存按钮、前台预览入口及当前管理员信息；
- 左侧树形菜单按权限动态渲染（非超级管理员自动隐藏 AI 助手菜单）；
- 欢迎页（`Index/welcome`）展示全站会员数、文章数、商品数、留言数统计及系统运行环境信息。

### 6.3 栏目管理（Classtype）

- **路径**：左侧菜单 `栏目管理 → 栏目列表`（`/index.php/admins/Classtype/index`）
- **核心操作**：
  - **新增栏目**：填写栏目名称、绑定内容模型（文章/商品/单页/留言等）、上级栏目、URL 别名（留空则自动根据中文名称生成拼音别名）、列表页模板与详情页模板。
  - **批量新增栏目**：支持按行输入 `栏目名称|英文别名` 一次性创建多个同级栏目。
  - **快捷操作**：列表内可直接修改排序权重、切换显示/隐藏状态、一键进入该栏目的内容列表。

### 6.4 内容管理（文章/商品/单页/扩展模型）

- **路径**：
  - 文章管理：`/index.php/admins/Article/articlelist`
  - 商品管理：`/index.php/admins/Product/productlist`
  - 扩展模型：`/index.php/admins/Extmolds/index/molds/{模型标识}`
- **核心操作**：
  - **多维检索**：支持按栏目、审核状态、推荐属性、标题关键词及自定义搜索字段过滤；
  - **富文本编辑**：内置百度 UEditor 编辑器，支持图片/视频/附件上传、在线图库选择与远程图片安全抓取；
  - **批量操作**：支持批量移动栏目、批量审核/退回、批量设置推荐属性（头条/推荐/置顶）、批量复制与批量移入回收站。

### 6.5 模型与自定义字段管理（Molds & Fields）

- **路径**：`模型管理 → 模型列表 / 字段管理`（`/index.php/admins/Molds/index`、`/index.php/admins/Fields/index/molds/article`）
- **支持 21 种字段控件类型**：
  - 单行文本(1)、小数(2)、富文本编辑器(3)、整型数字(4)、单图上传(5)、多图上传(6)、下拉选择(7)、多选框(8)、单附件(9)、多附件(10)、时间戳(11)、单选按钮(12)、关联单选(13)、价格(14)、多行文本(15)、关联多选(16)、栏目绑定(17)、副栏目绑定(18)、TAG标签(19)、推荐属性(20)、自定义(21)。
- 当字段类型为下拉(7)、多选(8)、单选(12)且开启前台显示时，前台模板可通过 `{wy:screen}` 或 `{screen}` 标签一键生成多条件筛选器。

### 6.6 会员、评论、留言与订单管理

- **会员管理**（`Member/index`、`Member/membergroup`）：管理注册会员账号、积分/余额调整、会员分组权限与上传配额。
- **评论管理**（`Comment/index`）：审核前台用户评论、查看关联文章与管理回复。
- **留言管理**（`Message/index`）：查看访客提交的在线咨询表单、联系方式与 IP 地址。
- **订单管理**（`Order/index`）：查看会员商城订单明细、收货信息与支付状态。

### 6.7 营销与SEO工具（TAG、推荐属性、内链、轮播、友链、回收站）

- **TAG 标签管理**（`Tags/index`）：管理关键词标签及关联内容聚合。
- **内链管理**（`Jzchain/index`）：配置正文关键词自动替换为超链接及单篇替换次数上限。
- **推荐属性**（`Jzattr/index`）：自定义推荐位标识（如 `jzattr="1"` 置顶、`jzattr="2"` 热点）。
- **轮播图与友链**（`Collect/index`、`Links/index`）：管理首页 Banner 与底部合作伙伴链接。
- **回收站**（`Recycle/index`）：被删除的内容自动进入回收站，支持误删还原。

### 6.8 系统配置、图库、缓存与数据库备份

- **系统设置**（`Sys/index`）：按分组管理网站基本信息、SEO 设置、上传白名单、邮箱与通知配置、安全设置、GEO 优化参数。
- **图库管理**（`Sys/pictures`）：集中预览与清理上传图片资源。
- **清除缓存**（`Index/cleanCache`）：一键刷新内存配置快照、栏目树缓存与文件缓存。
- **数据库备份**（`Index/beifen`）：支持一键导出 SQL 备份文件、查看备份体积与删除旧备份。

### 6.9 AI 智能建站助手（仅超级管理员）

- **安全权限**：仅超级管理员（`isadmin == 1`）可见并可访问，普通管理员访问任何 `/admins/Ai/*` 路由均被自动拦截。
- **三大功能页面**：
  1. **AI 对话工作台（`Ai/index`）**：通过自然语言指令让 AI 查询数据库、批量生成文章、修改前台模板或排查问题；
  2. **页面可视化编辑（`Ai/visual`）**：左侧实时预览前台网页並支持鼠标点选任意 DOM 元素，右侧对话下达修改指令，AI 自动定位对应 `.html` 模板文件完成修改；
  3. **AI 平台配置与长期记忆（`Ai/config`）**：配置 DeepSeek / OpenAI / 通义千问等平台 API Key、切换 `confirm`（关键写操作需人工点击确认）或 `full`（自动执行）模式，以及维护站点长期记忆笔记（`_memory.json`）。

### 6.10 GEO 生成式引擎优化控制台

- **路径**：`AI / GEO → GEO 控制台`（`/index.php/admins/Geo/index`）
- **核心功能**：
  1. **GEO 就绪度自检（`Geo/check`）**：从基础开关、E-E-A-T 实体信息（机构名称/简介/Logo/同构链接/具名作者）、机器可读入口（`llms.txt` / `llms-full.txt`）、`robots.txt` AI 爬虫放行、内容摘要覆盖率等 12 个维度进行打分（0~100 分）并给出修复建议；
  2. **一键生成 `llms.txt` 系列文件（`Geo/llmstxt`）**：自动生成 `/llms.txt`、`/llms-faq.txt`、`/llms-full.txt`、`/.well-known/llms.txt`；
  3. **一键更新 `robots.txt`（`Geo/robots`）**：显式放行 `GPTBot`、`ClaudeBot`、`PerplexityBot`、`Google-Extended`、`Bytespider`、`Baiduspider` 等主流 AI 搜索引擎爬虫，同时保护后台与系统敏感目录。

### 6.11 密码复杂度策略与安全合规

- **路径**：`/index.php/admins/Passpolicy/index`（仅超级管理员）
- **配置项**：策略启用开关、最小/最大长度（默认 8~64 位）、必须包含数字/小写字母/大写字母/特殊符号、禁止常见弱密码（内置 100+ 弱口令黑名单）、禁止与账号/邮箱/手机号相似、禁止连续 4 个相同字符。
- **自测工具**：访问 `/index.php/admins/Passpolicy/selftest` 可一键查看 12 组典型口令的实时拦截结果与强度评分。

### 6.12 后台操作审计日志（字段级 Diff）

- **路径**：`/index.php/admins/Adminlog/index`
- **审计范围**：自动拦截并记录管理员登录/登出、内容新增/修改/删除、栏目变更、系统配置修改、管理员与权限变更等操作。
- **字段级对比（Diff）**：点击日志列表右侧「详情」按钮，可查看本次修改前（`oldval`）与修改后（`newval`）的逐字段对比；所有密码、密钥、Token 字段自动脱敏为 `******`。

---

## 7. 常见问题排查（FAQ）

1. **修改了系统配置或栏目后前台未立即生效？**
   - 点击后台右上角「清除缓存」按钮（或调用 `/index.php/admins/Index/cleanCache`），即可立即刷新内存快照。
2. **如何修改默认监听端口或数据库连接参数？**
   - 编辑 [`weiyicms/conf/config.js`](file:///h:/pro/jizhi/jizhicms/weiyicms/conf/config.js)，或通过环境变量 `PORT=8080 DB_NAME=weiyicms npm start` 指定。
3. **后台登录提示“账户已被锁定”怎么办？**
   - 连续 5 次密码错误会触发 `LoginGuard` 15 分钟冷却保护；可等待 15 分钟自动解锁，或删除 `weiyicms/cache/data/` 下前缀为 `login_guard_` 的缓存文件立即解除锁定。
