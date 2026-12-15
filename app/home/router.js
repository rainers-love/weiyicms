/**
 * WeiyiCMS - 前台主路由分发器 (Router Entrypoint)
 * 采用微内核多控制器分发架构：
 * - common: 公共基础设施 (访客统计、GEO初始化、面包屑、正文内链、栏目/详情渲染引擎)
 * - controllers/geo: SEO/GEO 端点 (llms.txt / sitemap.xml / robots.txt / rss)
 * - controllers/interactive: 互动服务 (验证码 / 点击统计 / 在线心跳 / 文件上传 / 评论 / 留言 / 订单生成)
 * - controllers/search: 检索中心 (单模型搜索 / 全站搜索 / 动态多条件筛选 / TAG聚合)
 * - controllers/login: 会员认证 (登录 / 注册 / 密码找回 / 注销)
 * - controllers/user: 会员中心 (个人资料 / 密码 / 站内消息 / 文章发布 / 收藏点赞 / 购物车 / 我的订单 / 钱包 / 激活)
 * - controllers/index: 首页与动态内容通配路由 (Home / Column / Details / 404)
 */

const express = require('express');
const router = express.Router();

const geoCtrl = require('./controllers/geo');
const interactiveCtrl = require('./controllers/interactive');
const searchCtrl = require('./controllers/search');
const loginCtrl = require('./controllers/login');
const userCtrl = require('./controllers/user');
const indexCtrl = require('./controllers/index');

// 统一按序注册各模块路由
geoCtrl.registerRoutes(router);
interactiveCtrl.registerRoutes(router);
searchCtrl.registerRoutes(router);
loginCtrl.registerRoutes(router);
userCtrl.registerRoutes(router);
indexCtrl.registerRoutes(router); // 包含通配路由 *，必须置于最后

module.exports = router;
