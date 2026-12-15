# 唯一CMS (WeiyiCMS) - 新一代高性能 Node.js 企业级智能建站系统

<p align="center">
  <img src="./static/upload/opensource/brand-logo.svg" alt="WeiyiCMS Logo" width="220" />
</p>

<p align="center">
  <strong>基于纯粹 Node.js 异步非阻塞事件驱动架构构建的现代化内容管理与数字化建站平台</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-v18%20~%20v24-339933?logo=node.js" alt="Node.js" />
  <img src="https://img.shields.io/badge/Express-4.21+-000000?logo=express" alt="Express" />
  <img src="https://img.shields.io/badge/MySQL-5.7%20%2F%208.0-4479A1?logo=mysql" alt="MySQL" />
  <img src="https://img.shields.io/badge/Engine-WeiyiView%20v2.0-6366f1" alt="Template Engine" />
  <img src="https://img.shields.io/badge/Security-Enterprise%20Grade-10b981" alt="Security" />
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License" />
</p>

---

## 📖 项目简介

**唯一CMS (WeiyiCMS)** 是一套彻底摒弃传统 PHP 运行机制、使用 **100% 纯 Node.js (Express + MySQL + WeiyiView)** 原生打造的企业级开源建站系统。

系统针对企业数字化官网、行业解决方案展示、知识库发布以及在线轻商城等场景深度研发，具备**毫秒级极速响应、高并发事件驱动、自适应 Cyber/Bento 现代化设计规范、金融级原子支付闭环以及 AI/GEO 友好支持**等核心优势。

---

## 🖼️ 系统实机界面预览（12 张全链路实拍）

### 1. 前台站点与会员体系（Modern Cyber & Bento 深色主题）

| 前台科技感首页（Hero + 导航 + 核心指标） | 热门模板与解决方案卡片网格（全开源矢量封面） |
| :---: | :---: |
| ![前台首页](./docs/screenshots/home-hero.png) | ![热门模板网格](./docs/screenshots/home-templates.png) |

| 产品 / 模板中心列表页（多维筛选与栅格） | 产品详情与轻商城结算页（步进加购 + 立即购买） |
| :---: | :---: |
| ![产品列表页](./docs/screenshots/product-list.png) | ![产品详情页](./docs/screenshots/product-detail.png) |

| 技术文章详情与知识库阅读页 | 现代化会员登录与认证中心 |
| :---: | :---: |
| ![文章详情页](./docs/screenshots/article-detail.png) | ![会员登录页](./docs/screenshots/user-login.png) |

### 2. 后台管理系统、访问统计与 AI/GEO 运维

| 后台控制台概览（全站统计 + Node.js 环境监控） | 访问统计大盘（PV/蜘蛛 KPI + 访问趋势图 + 栏目排行） |
| :---: | :---: |
| ![后台控制台](./docs/screenshots/admin-dashboard.png) | ![访问统计大盘](./docs/screenshots/admin-visit.png) |

| GEO 生成式引擎优化控制台（`llms.txt` + AI 检测） | 多级栏目管理与自定义路由结构 |
| :---: | :---: |
| ![GEO 控制台](./docs/screenshots/admin-geo.png) | ![栏目管理](./docs/screenshots/admin-classtype.png) |

| 系统设置与全局参数配置 | 字段级后台安全操作审计日志 |
| :---: | :---: |
| ![系统设置](./docs/screenshots/admin-sysconfig.png) | ![操作审计日志](./docs/screenshots/admin-logs.png) |

> 本项目内置的静态示例封面、Banner、Logo 与默认头像均为 100% 原创 **MIT / CC0 开源矢量 SVG 素材**，详见 [`static/upload/opensource/README.md`](./static/upload/opensource/README.md)。

---

## ⚡ 核心特性矩阵

### 1. 🚀 纯粹 Node.js 异步高性能架构
- **0% PHP 代码**：全链路采用 Node.js 原生非阻塞 I/O，单实例并发吞吐量相较传统 PHP-FPM 提升数倍；
- **连接池化与内存缓存**：基于 MySQL2 连接池与运行时动态缓存（`RuntimeStore`），实现高频配置与栏目树毫秒级读取；
- **异步上下文追踪**：基于 Node.js 原生 `AsyncLocalStorage` 深度隔离多会话请求生命周期。

### 2. 🎨 现代科技风设计系统 (Modern Cyber & Bento Design)
- **7段式清晰页面架构**：前端模板标准拆分为 `top`、`header`、`banner`、`nav`、`body`、`page`、`footer`，结构清晰，维护便捷；
- **Cyber Dark 深色美学**：融合 Electric Indigo + Cyber Cyan + Mint Emerald 科技三色、微光质感（Glow）、毛玻璃效果与发光边框；
- **全端自适应响应式**：原生 Flexbox 与 CSS Grid 弹性栅格，完美自适应 PC、笔记本、iPad 及移动端屏幕。

### 3. 🛒 闭环商城与金融级安全支付
- **商品多端交互**：数量加减步进器、立即购买直达结算、异步加购弹窗；
- **现代化购物车清单**：支持商品增减联动、一键清空、移出商品、交付联系信息填报；
- **多通道在线收银台**：
  - **钱包余额支付**：实时核销会员余额；
  - **微信支付 / 支付宝**：主流快捷支付模拟与拓展通道；
- **并发双花防御（Anti-Double-Spending）**：
  - 采用**状态机乐观锁** `WHERE id = ? AND ispay = 0`，杜绝重复扣款与重入漏洞；
  - 采用**数据库原子条件扣减** `UPDATE SET money = money - ? WHERE id = ? AND money >= ?`，从物理层杜绝负余额风险。

### 4. 👤 全功能现代化会员中心 (User Center)
- **控制台仪表盘 (`/user/index`)**：4维统计 Bento 卡（余额、待付订单、购物车、投稿数）、最近订单记录；
- **我的订单 (`/user/orders`)**：全部 / 待付款 / 已支付状态过滤、订单详情时间轴 (`/user/orderdetails`)；
- **资金中心 (`/user/wallet`)**：¥50 / ¥100 / ¥200 / ¥500 快捷充值面额及流水明细；
- **安全与偏好**：个人基本资料维护、安全密码修改（强度检测）、我的收藏夹、内容投稿管理、站内通知中心。

### 5. 🛡️ 立体化企业级安全防护
- **100% 参数化防 SQL 注入**：内置动态查询构造器 `buildWhere()`，全面支持 `[sql, params]` 预编译数组语法，消除裸字符串拼接；
- **会话与 CSRF 加固**：会话 Cookie 强制开启 `HttpOnly` 与 `SameSite=Lax`，登录即刻轮换 Session ID（防 Session Fixation）；
- **安全 HTTP 响应头**：默认注入 `X-Content-Type-Options: nosniff`、`X-Frame-Options: SAMEORIGIN`、`X-XSS-Protection` 并屏蔽指纹；
- **高危上传阻断**：43 种脚本与危险扩展名黑名单、图片 Magic Bytes 文件头魔数深度探测、远程抓图 SSRF 隔离；
- **暴力破解防护 (LoginGuard)**：前后台防撞库机制，错误超限自动触发渐进式锁定时长；
- **服务端 XSS 净化 (HtmlPurifier)**：白名单清洗富文本，阻断恶意脚本注入与伪协议攻击。

### 6. 🌐 智能建站与 GEO (Generative Engine Optimization)
- **AI 知识图谱**：自动生成 Schema.org JSON-LD `@graph` 结构化元数据；
- **AI 爬虫协议友好**：内置生成符合生成式 AI 规范的 `/llms.txt` 与 `/llms-full.txt`；
- **12项 GEO 就绪度自检**：全自动对站点内容进行大模型检索优化评分。

---

## 🛠️ 系统架构与目录结构

```
weiyicms/
├── app/
│   ├── admin/                 # 后台管理控制器与视图 (Layui 现代后台)
│   │   ├── controllers/       # 内容、栏目、会员、系统设置、插件、安全日志控制器
│   │   └── t/tpl/             # 后台 Layui 模板页面
│   └── home/                  # 前台控制器与公用逻辑
│       ├── controllers/       # 用户中心 (user.js)、交互 (interactive.js)、登录 (login.js)
│       └── common.js          # 面包屑、GEO、访问统计核心中间件
├── conf/
│   ├── config.js              # 核心数据库、路径与系统基础配置
│   └── functions.js           # 标签解析、URL路由映射与辅助函数库
├── core/
│   ├── controller.js          # 控制器基类 (BaseController)
│   ├── db.js                  # 数据库连接池与参数化查询模型 (Model / M)
│   ├── page.js                # 仿 FrPHP 兼容分页引擎
│   ├── session.js             # AsyncLocalStorage 与文件/内存会话驱动
│   └── view.js                # WeiyiView 异步双语法模板编译引擎
├── extend/                    # 安全与扩展插件库
│   ├── Geo.js                 # 生成式引擎优化 (GEO) 处理器
│   ├── HtmlPurifier.js        # 服务端 HTML 白名单净化器
│   ├── LoginGuard.js          # 登录暴力破解渐进式锁定守护器
│   ├── PasswordPolicy.js      # 密码复杂度策略与 MD5-YF 算法兼容库
│   ├── Uploader.js            # 安全上传与 UEditor 协议处理器
│   └── Vercode.js             # SVG 动态安全验证码生成器
├── static/                    # 静态资源与前端主题模板
│   ├── modern/                # 现代科技主题 (Cyber & Bento Design)
│   │   ├── css/modern.css     # 主题样式表 (包含 Section 15 用户中心设计系统)
│   │   ├── product/           # 产品详情与列表页面
│   │   ├── user/              # 个人中心、订单、收银台、购物车、登录/注册视图
│   │   └── top.html, header.html, footer.html ... # 7段式拆分模块
│   └── upload/                # 安全上传附件目录
├── scripts/                   # 自动化运维、安全审计与端到端测试脚本
├── server.js                  # Node.js 主服务入口文件
└── package.json
```

---

## 🚀 快速启动指南

### 1. 环境准备
- **Node.js**：v18.0.0 及以上（推荐 Node.js v20+ 或 v24+）
- **MySQL**：v5.7 或 v8.0+

### 2. 安装与配置
克隆或下载项目源码进入根目录：

```bash
cd weiyicms
npm install
```

检查并配置数据库连接配置 [`conf/config.js`](./conf/config.js)：

```javascript
module.exports = {
  port: 3000,
  host: '0.0.0.0',
  db: {
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: 'your_password',
    database: 'weiyicms',
    prefix: 'jz_'
  }
};
```

### 3. 初始化与运行
启动服务守护进程：

```bash
# 开发环境热重载
npm run dev

# 生产环境标准启动
npm start
```

服务默认监听端口：`http://127.0.0.1:3000`

---

## 🔑 访问入口与测试凭据

| 入口模块 | 访问地址 | 说明 / 默认账号密码 |
| :--- | :--- | :--- |
| **前台首页** | [http://127.0.0.1:3000/](http://127.0.0.1:3000/) | 科技深色 7段式现代化主页 |
| **商品购买详情** | [http://127.0.0.1:3000/free/1.html](http://127.0.0.1:3000/free/1.html) | 支持数量步进调节、加购与立即购买 |
| **购物车与结算** | [http://127.0.0.1:3000/user/cart](http://127.0.0.1:3000/user/cart) | 购物车清单与配送信息结算 |
| **会员登录** | [http://127.0.0.1:3000/login](http://127.0.0.1:3000/login) | **测试会员**：`tester_vip` / `Pass123456` |
| **后台管理入口** | [http://127.0.0.1:3000/manage](http://127.0.0.1:3000/manage) | **默认管理员**：`admin` / `admin123` |
| **GEO 知识图谱** | [http://127.0.0.1:3000/llms.txt](http://127.0.0.1:3000/llms.txt) | 大语言模型收录入口 |

---

## 🏷️ WeiyiView 模板引擎语法速查

系统支持**经典通用标签**与 **zfc 专属命名空间标签**双模式：

### 1. 栏目与列表循环
```html
<!-- 经典通用语法 -->
{loop table="article" isshow="1" limit="5" as="v"}
  <a href="{$v['url']}">{$v['title']}</a>
{/loop}

<!-- zfc 专属命名空间语法 -->
{zfc:loop table="product" isshow="1" limit="8" as="v"}
  <div class="m-card">
    <img src="{$v['litpic']}" alt="{$v['title']}" />
    <h3>{$v['title']}</h3>
    <span class="price">￥{$v['price']}</span>
  </div>
{/zfc:loop}
```

### 2. 多级导航调用
```html
{zfc:nav pid="0" as="v"}
  <li class="{if($v['id']==$classtype['id'])}active{/if}">
    <a href="{$v['url']}">{$v['classname']}</a>
    {if(count($v['children']))}
      <ul class="sub-nav">
        {foreach $v['children'] as $sub}
          <li><a href="{$sub['url']}">{$sub['classname']}</a></li>
        {/foreach}
      </ul>
    {/if}
  </li>
{/zfc:nav}
```

### 3. 多维属性筛选器 (Screen)
```html
{screen molds="product" as="s"}
  <div class="filter-row">
    <span>{$s['field_name']}：</span>
    {foreach $s['list'] as $opt}
      <a href="{$opt['url']}" class="{if($opt['active'])}active{/if}">{$opt['name']}</a>
    {/foreach}
  </div>
{/screen}
```

---

## 🧪 自动化测试套件

项目内置完备的端到端集成测试脚本，可一键验证整站运行通畅性与安全性：

```bash
# 运行完整订单、支付、结算与个人中心 13 项闭环测试
node scripts/test-order-payment-usercenter.js

# 运行代码级全量安全与 SQL 注入扫描器
node scripts/security-audit.js

# 自动调起无头浏览器抓取 8 大核心页面渲染截图
node scripts/capture-all-views.js
```

---

## 📄 开源许可

本项目遵循 [MIT License](./LICENSE) 协议开源，允许自由商用、客制化改造及衍生分发。
