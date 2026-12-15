# 唯一CMS (WeiyiCMS) 模板引擎 (`WeiyiView`) 及功能标签使用说明文档

> **模板引擎名称**：`WeiyiView`（源码位于 [`weiyicms/core/view.js`](file:///h:/pro/jizhi/jizhicms/weiyicms/core/view.js)）  
> **前台模板目录**：`weiyicms/static/cms/`  
> **后台模板目录**：`weiyicms/app/admin/t/tpl/`

---

## 目录

1. [模板引擎架构与双语法特性](#1-模板引擎架构与双语法特性)
2. [全局内置模板变量速查表](#2-全局内置模板变量速查表)
3. [唯一CMS 专属命名空间标签 (`{wy:*}`)](#3-唯一cms-专属命名空间标签-wy)
   - [3.1 `{wy:config}` 系统配置输出标签](#31-wyconfig-系统配置输出标签)
   - [3.2 `{wy:field}` 当前内容字段输出标签](#32-wyfield-当前内容字段输出标签)
   - [3.3 `{wy:nav}` 导航栏目循环标签](#33-wynav-导航栏目循环标签)
   - [3.4 `{wy:banner}` 轮播图快捷循环标签](#34-wybanner-轮播图快捷循环标签)
   - [3.5 `{wy:links}` 友情链接快捷循环标签](#35-wylinks-友情链接快捷循环标签)
   - [3.6 `{wy:tags}` 热门TAG标签循环](#36-wytags-热门tag标签循环)
   - [3.7 `{wy:geo}` 生成式引擎优化头部标签](#37-wygeo-生成式引擎优化头部标签)
   - [3.8 `{wy:date}` 时间格式化标签](#38-wydate-时间格式化标签)
   - [3.9 `{wy:include}` 子模板引入标签](#39-wyinclude-子模板引入标签)
4. [万能数据查询循环标签 (`{wy:loop}` / `{loop}`)](#4-万能数据查询循环标签-wyloop--loop)
   - [4.1 支持的全部属性参数表](#41-支持的全部属性参数表)
   - [4.2 循环体内自动生成的派生变量](#42-循环体内自动生成的派生变量)
   - [4.3 典型场景代码示例](#43-典型场景代码示例)
5. [多条件属性筛选标签 (`{wy:screen}` / `{screen}`)](#5-多条件属性筛选标签-wyscreen--screen)
   - [5.1 标签属性说明](#51-标签属性说明)
   - [5.2 多条件筛选器完整示例](#52-多条件筛选器完整示例)
6. [基础语法标签（变量、条件分支、循环、原样输出）](#6-基础语法标签变量条件分支循环原样输出)
   - [6.1 变量输出与数组访问 `{$var}`](#61-变量输出与数组访问-var)
   - [6.2 条件判断 `{if}` / `{else if}` / `{else}` / `{/if}`](#62-条件判断-if--else-if--else--if)
   - [6.3 数组遍历 `{foreach}` 与计数循环 `{for}`](#63-数组遍历-foreach-与计数循环-for)
   - [6.4 公共模板包含 `{include="..."}`](#64-公共模板包含-include)
   - [6.5 原样输出防解析标签 `{!-- ... --}`](#65-原样输出防解析标签----)
7. [函数调用标签 `{fun ...}` 与内置辅助函数大全](#7-函数调用标签-fun--与内置辅助函数大全)
8. [GEO 生成式搜索引擎优化标签调用规范](#8-geo-生成式搜索引擎优化标签调用规范)

---

## 1. 模板引擎架构与双语法特性

**唯一CMS (`WeiyiView`)** 采用 **预编译异步函数（`AsyncFunction`）+ `Proxy` 安全作用域** 架构：

1. **双语法无缝兼容**：
   - **zfc 专属命名空间标签 (`{zfc:*}`)**：语义清晰、具备更高可读性与快捷封装（如 `{zfc:loop}`、`{zfc:nav}`、`{zfc:banner}`、`{zfc:links}`、`{zfc:field}`、`{zfc:geo}`）。
   - **经典通用模板标签**：100% 兼容模板中的 `{loop}`、`{screen}`、`{foreach}`、`{if}`、`{fun}`、`{php .../}`、`{include="..."}`，无需复杂改动即可直接渲染。
2. **安全链式求值**：模板中访问多级字典（如 `{$classtypedata[$v['tid']]['classname']}`）时，引擎在编译期自动转换为可选链安全访问，即使某个中间变量未定义或为空，也不会抛出运行时异常，而是平滑输出空字符串。
3. **自动异步数据库查询**：在模板任意位置编写 `{wy:loop}`、`{loop}`、`{wy:screen}`、`{screen}`，编译器自动生成 `await` 数据库查询指令，支持无限层级的嵌套循环。

---

## 2. 全局内置模板变量速查表

在所有前台模板中，以下变量均由控制器自动注入，可直接使用：

| 变量名 | 类型 | 适用范围 | 说明与常用属性 |
| :--- | :--- | :--- | :--- |
| `{$webconf}` | Object | 全站通用 | 系统配置字典，如 `{$webconf['web_name']}`（网站名称）、`{$webconf['web_logo']}`、`{$webconf['web_desc']}`、`{$webconf['web_keyword']}`、`{$webconf['web_tel']}` |
| `{$classtypedata}` | Object | 全站通用 | 以栏目 `id` 为键的栏目树全量哈希表：`<br>`- `{$classtypedata[2]['classname']}`：栏目名称`<br>`- `{$classtypedata[2]['url']}`：栏目链接`<br>`- `{$classtypedata[2]['children']['list']}`：直接子栏目数组`<br>`- `{$classtypedata[2]['children']['ids']}`：含自身与所有后代栏目 ID 数组 |
| `{$classtypetree}` | Array | 全站通用 | 扁平化带层级深度（`level`）的完整栏目数组 |
| `{$tpl}` | String | 全站通用 | 当前前台主题静态资源前缀路径（默认 `/static/cms/`） |
| `{$common}` | String | 全站通用 | 公共静态资源前缀路径（默认 `/static/common/`） |
| `{$ishome}` | Boolean | 首页为 `true` | 当前页面是否为网站首页，常用于导航栏高亮判断 `{if($ishome)}class="active"{/if}` |
| `{$islogin}` | Boolean | 全站通用 | 当前访客是否已登录会员账号 |
| `{$member}` | Object | 会员登录后 | 当前登录会员信息（`id`, `username`, `tel`, `email`, `litpic`, `gid`, `gname`, `jifen`, `money`） |
| `{$type}` | Object | 栏目页/详情页/筛选页 | 当前所属栏目对象（`id`, `pid`, `classname`, `seo_classname`, `keywords`, `description`, `litpic`, `body`, `molds`, `url`, `htmlurl`） |
| `{$positions}` | String | 栏目页/详情页 | 自动生成的面包屑导航 HTML（含首页到当前栏目的 `<a>` 链接） |
| `{$positions_data}` | Array | 栏目页/详情页 | 面包屑导航结构化数组，可自行用 `{foreach $positions_data as $v}` 定制渲染 |
| `{$lists}` | Array | 栏目页/搜索页/TAG页 | 当前页的数据记录列表 |
| `{$sum}` | Number | 栏目页/搜索页/TAG页 | 满足条件的总记录条数 |
| `{$allpage}` | Number | 栏目页/搜索页/TAG页 | 总页数 |
| `{$frpage}` | Number | 栏目页/搜索页/TAG页 | 当前页码（从 `1` 开始） |
| `{$pages}` | String | 栏目页/搜索页/TAG页 | 组合好的分页 HTML 代码片段 |
| `{$listpage}` | Object | 栏目页/搜索页/TAG页 | 结构化分页对象（`prev`, `next`, `home`, `last`, `current_num`, `allpage`, `list` 数组） |
| `{$jz}` | Object | 详情页/TAG详情页 | 当前文章/商品/单页的完整字段对象（`id`, `tid`, `title`, `seo_title`, `keywords`, `description`, `body`, `litpic`, `hits`, `zan`, `addtime`, `url`, `tags` 等） |
| `{$aprev}` / `{$anext}` | Object | 详情页 | 上一篇 / 下一篇对象（存在时含 `{$aprev['title']}`、`{$aprev['url']}`，不存在时为 `null`） |
| `{$filters}` | Object | 多条件筛选页 | 当前已激活的筛选项键值对（如 `{$filters['colors']}`） |
| `{$word}` | String | 搜索结果页 | 当前搜索关键词 |
| `{$geoAnswer}` | String | 详情页 | GEO 自动生成的答案摘要块 HTML（含 `data-geo-answer="true"`） |
| `{$geoFaq}` | Array | 详情页 | GEO 从正文中自动提取的问答对数组 `[{question, answer}]` |

---

## 3. 唯一CMS 专属命名空间标签 (`{wy:*}`)

### 3.1 `{wy:config}` 系统配置输出标签

用于直接读取 `jz_sysconfig` 中的配置值：

```html
<!-- 输出网站名称 -->
<title>{wy:config name="web_name"}</title>

<!-- 输出备案号与联系电话 -->
<p>联系电话：{wy:config name="web_tel"} | 备案号：{wy:config name="web_icp"}</p>
```

### 3.2 `{wy:field}` 当前内容字段输出标签

用于在详情页输出当前内容（`$jz`）的指定字段，支持通过 `len` 属性自动截取纯文本长度：

```html
<h1>{wy:field name="title"}</h1>
<p class="summary">{wy:field name="description" len="120"}</p>
<div class="article-body">{wy:field name="body"}</div>
```

### 3.3 `{wy:nav}` 导航栏目循环标签

快捷遍历指定父级栏目（默认 `pid="0"` 顶级栏目）下所有处于显示状态的栏目：

```html
<ul class="main-nav">
  <li class="{if($ishome)}active{/if}"><a href="/">网站首页</a></li>
  {wy:nav pid="0" as="nav"}
  <li class="{if(isset($type['id']) && ($type['id']==$nav['id'] || $type['pid']==$nav['id']))}active{/if}">
    <a href="{$nav['url']}">{$nav['classname']}</a>
    {if($nav['haschild'])}
    <ul class="sub-menu">
      {foreach $nav['children']['list'] as $sub}
      <li><a href="{$sub['url']}">{$sub['classname']}</a></li>
      {/foreach}
    </ul>
    {/if}
  </li>
  {/wy:nav}
</ul>
```

### 3.4 `{wy:banner}` 轮播图快捷循环标签

快捷查询 `jz_collect` 轮播图表（支持 `tid` 指定轮播分类、`limit` 指定条数）：

```html
<div class="hero-slider">
  {wy:banner tid="1" limit="5" as="b"}
  <div class="slide-item">
    <a href="{$b['url']}" target="_blank">
      <img src="{$b['litpic']}" alt="{$b['title']}" />
    </a>
  </div>
  {/wy:banner}
</div>
```

### 3.5 `{wy:links}` 友情链接快捷循环标签

快捷查询 `jz_links` 友情链接表：

```html
<div class="friend-links">
  <span>友情链接：</span>
  {wy:links tid="1" limit="20" as="lk"}
  <a href="{$lk['url']}" target="_blank" rel="noopener">{$lk['title']}</a>
  {/wy:links}
</div>
```

### 3.6 `{wy:tags}` 热门TAG标签循环

快捷查询 `jz_tags` 热门标签表：

```html
<div class="tag-cloud">
  {wy:tags limit="15" as="t"}
  <a href="{$t['url']}" class="tag-item">{$t['keywords']}</a>
  {/wy:tags}
</div>
```

### 3.7 `{wy:geo}` 生成式引擎优化头部标签

在 `<head>` 中一行代码输出 Canonical、OpenGraph 及 Schema.org JSON-LD `@graph` 结构化数据脚本：

```html
<head>
  <meta charset="utf-8" />
  <title>{wy:config name="web_name"}</title>
  {wy:geo type="website"}
</head>
```

### 3.8 `{wy:date}` 时间格式化标签

将 Unix 秒级时间戳按 PHP `date` 格式符号（`Y`, `m`, `d`, `H`, `i`, `s`）格式化输出：

```html
<span class="pub-date">{wy:date format="Y-m-d" time="$v['addtime']"}</span>
<span class="pub-time">{wy:date format="Y年m月d日 H:i" time="$jz['addtime']"}</span>
```

### 3.9 `{wy:include}` 子模板引入标签

```html
{wy:include file="header"}
<!-- 页面主体 -->
{wy:include file="footer"}
```

---

## 4. 万能数据查询循环标签 (`{wy:loop}` / `{loop}`)

`{wy:loop ...}...{/wy:loop}` 与 `{loop ...}...{/loop}` 完全等价，可用于查询数据库中任意模型表或系统表。

### 4.1 支持的全部属性参数表

| 属性名 | 是否必填 | 示例值 | 功能说明 |
| :--- | :---: | :--- | :--- |
| `table` | 否 | `table="article"` | 指定查询的数据表名（不含前缀 `jz_`）。若不填但传了 `tid`，系统会自动根据该栏目的模型识别表名 |
| `tid` | 否 | `tid="2"` 或 `tid="1,2,3"` 或 `tid="$type['id']"` | 指定栏目 ID（支持单个、逗号分隔多个或模板变量） |
| `isall` | 否 | `isall="1"` | 是否包含所指定栏目的全部子孙栏目及副栏目（`tids`）内容 |
| `isshow` | 否 | `isshow="1"` | 审核显示状态过滤（`1`=已审核显示） |
| `jzattr` | 否 | `jzattr="1"` 或 `jzattr="1,2"` | 按推荐属性筛选（如 `1`=置顶，`2`=热点，`3`=推荐） |
| `limit` | 否 | `limit="10"` 或 `limit="2,8"` | 限制返回条数，或设置 `偏移量,条数` |
| `orderby` | 否 | `orderby="istop desc,orders desc,id desc"` | 排序规则（默认 `id desc`） |
| `fields` | 否 | `fields="id,tid,title,litpic,url,addtime"` | 指定查询返回的数据库字段，提升大表查询性能 |
| `as` | 否 | `as="v"` | 循环项变量名（默认为 `v`，在循环体内使用 `{$v['字段名']}`） |
| `notempty` | 否 | `notempty="litpic"` 或 `notempty="litpic\|description"` | 仅查询指定字段非空的记录（常用于图文列表排除无缩略图文章） |
| `empty` | 否 | `empty="ownurl"` | 仅查询指定字段为空的记录 |
| `in` | 否 | `in="id\|1,3,5,8"` | 指定字段 `IN (...)` 条件过滤 |
| `notin` | 否 | `notin="id\|2,4"` | 指定字段 `NOT IN (...)` 条件过滤 |
| `like` | 否 | `like="title\|CMS,keywords\|建站"` | 模糊匹配查询，多个条件之间为 `OR` 关系 |
| `notlike` | 否 | `notlike="title\|测试"` | 排除包含指定关键词的记录 |
| `day` | 否 | `day="7"` | 仅查询最近 N 天内发布的记录 |
| `sql` | 否 | `sql="hits > 100 AND price <= 500"` | 自定义原生 SQL `WHERE` 附加条件 |
| `ispage` | 否 | `ispage="1"` | 在任意模板中开启独立分页查询 |
| `jzpage` | 否 | `jzpage="p"` | 配合 `ispage="1"` 自定义分页 URL 参数名（默认 `page`） |
| `notjz` | 否 | `notjz="1"` | 查询不带 `jz_` 前缀的外部自定义表 |
| *任意表字段* | 否 | `istop="1"` / `member_id="5"` | 任何非保留字属性都会自动转化为相等查询条件 `` `field` = 'val' `` |

### 4.2 循环体内自动生成的派生变量

假设设置 `as="v"`（默认），则在 `{wy:loop}` / `{loop}` 内部及紧随其后的位置自动生成以下变量：

- `{$v}`：当前行数据对象（自动附带计算好的详情链接 `{$v['url']}`）
- `{$v_n}`：当前循环序号（从 `1` 开始计数：`1, 2, 3...`）
- `{$v_key}`：当前数组下标（从 `0` 开始计数：`0, 1, 2...`）
- `{$v_sum}`：总记录条数（开启 `ispage="1"` 时为符合条件的总数）
- `{$v_allpage}`：总页数（开启 `ispage="1"` 时有效）
- `{$v_listpage}`：结构化分页数组（开启 `ispage="1"` 时有效）
- `{$v_pages}`：分页 HTML 字符串（开启 `ispage="1"` 时有效）

### 4.3 典型场景代码示例

#### 示例 1：调用指定栏目（含子栏目）带缩略图的推荐文章

```html
<div class="featured-articles">
  {wy:loop tid="2" isall="1" isshow="1" notempty="litpic" orderby="istop desc,orders desc,id desc" limit="6" as="v"}
  <div class="article-card">
    <span class="badge">NO.{$v_n}</span>
    <a href="{$v['url']}">
      <img src="{$v['litpic']}" alt="{$v['title']}" />
      <h4>{fun newstr($v['title'], 40)}</h4>
    </a>
    <p>{fun newstr($v['description'], 80)}</p>
    <time>{fun date('Y-m-d', $v['addtime'])}</time>
  </div>
  {/wy:loop}
</div>
```

#### 示例 2：嵌套循环（遍历所有一级产品栏目及其下属前 4 个产品）

```html
{wy:loop table="classtype" pid="1" isshow="1" orderby="orders desc,id asc" as="cat"}
<section class="category-block">
  <div class="cat-header">
    <h2>{$cat['classname']}</h2>
    <a href="{$cat['url']}">查看更多 &rarr;</a>
  </div>
  <div class="product-grid">
    {wy:loop table="product" tid="$cat['id']" isall="1" isshow="1" limit="4" as="prod"}
    <div class="product-item">
      <a href="{$prod['url']}">
        <img src="{$prod['litpic']}" alt="{$prod['title']}" />
        <h5>{$prod['title']}</h5>
        <span class="price">￥{$prod['price']}</span>
      </a>
    </div>
    {/wy:loop}
  </div>
</section>
{/wy:loop}
```

---

## 5. 多条件属性筛选标签 (`{wy:screen}` / `{screen}`)

用于在商品列表或案例列表页动态输出「品牌、颜色、类型、价格区间」等多维组合筛选栏。

### 5.1 标签属性说明

| 属性名 | 是否必填 | 示例值 | 说明 |
| :--- | :---: | :--- | :--- |
| `molds` | 是 | `molds="product"` | 筛选的目标模型标识 |
| `tid` | 否 | `tid="$type['id']"` | 仅展示绑定到指定栏目的筛选字段 |
| `fields` | 否 | `fields="colors,brand"` | 仅展示指定的几个字段标识 |
| `orderby` | 否 | `orderby="orders desc,id desc"` | 筛选项字段排序方式 |
| `as` | 否 | `as="s"` | 循环变量名（默认 `v`） |

### 5.2 多条件筛选器完整示例

```html
<div class="filter-box">
  {wy:screen molds="product" orderby="orders desc" as="s"}
  <div class="filter-row">
    <strong class="filter-label">{$s['fieldname']}：</strong>
    <!-- "全部" 选项（清除当前维度的筛选，保留其他维度） -->
    <a href="{$s['url']}" class="{if(!isset($filters[$s['field']]))}is-checked{/if}">全部</a>
    <!-- 遍历该字段下的所有枚举可选项 -->
    {foreach $s['list'] as $ss}
    <a href="{$ss['url']}"
       class="{if(isset($filters[$s['field']]) && strpos(','.$filters[$s['field']].',', ','.$ss['key'].',')!==false)}is-checked{/if}">
      {$ss['value']}
    </a>
    {/foreach}
  </div>
  {/wy:screen}
</div>
```

---

## 6. 基础语法标签（变量、条件分支、循环、原样输出）

### 6.1 变量输出与数组访问 `{$var}`

```html
<!-- 标量输出 -->
<span>{$word}</span>

<!-- 对象/关联数组键值访问 -->
<h1>{$jz['title']}</h1>

<!-- 嵌套动态键访问 -->
<a href="{$classtypedata[$v['tid']]['url']}">{$classtypedata[$v['tid']]['classname']}</a>
```

### 6.2 条件判断 `{if}` / `{else if}` / `{else}` / `{/if}`

支持标准比较运算符（`==`, `!=`, `>`, `<`, `>=`, `<=`）、逻辑运算符（`&&`, `||`, `!`）及内置函数调用：

```html
{if($islogin)}
  <span>欢迎您，{$member['username']}！<a href="{fun U('User/index')}">会员中心</a></span>
{else}
  <a href="{fun U('Login/index')}">登录</a> | <a href="{fun U('Login/register')}">注册</a>
{/if}
```

### 6.3 数组遍历 `{foreach}` 与计数循环 `{for}`

```html
<!-- 方式一：仅遍历值（自动生成 $v_n 序号与 $v_key 键名） -->
{foreach $lists as $v}
  <p>{$v_n}. {$v['title']}</p>
{/foreach}

<!-- 方式二：同时指定键变量与值变量 -->
{foreach $lists as $k => $v}
  <p>索引 {$k}：{$v['title']}</p>
{/foreach}

<!-- 计数 for 循环 -->
{for $i=1;$i<=5;$i++}
  <i class="star">★</i>
{/for}
```

### 6.4 公共模板包含 `{include="..."}`

```html
{include="style"}
{include="header"}
{include="footer"}
{include="user/style"}
```

### 6.5 原样输出防解析标签 `{!-- ... --}`

当页面中需要展示模板语法本身（如技术文档或前端 Vue/Layui 模板占位符）而不希望被 `WeiyiView` 编译时，使用 `{!-- ... --}` 包裹：

```html
<code>{!--loop table="article" limit="5" as="v"--}</code>
<!-- 浏览器实际输出：{loop table="article" limit="5" as="v"} -->
```

---

## 7. 函数调用标签 `{fun ...}` 与内置辅助函数大全

在模板中使用 `{fun 函数名(参数...)}` 即可调用任意内置辅助函数：

| 函数调用示例 | 功能说明 |
| :--- | :--- |
| `{fun date('Y-m-d H:i:s', $v['addtime'])}` | 将秒级时间戳格式化为日期字符串 |
| `{fun formatTime($v['addtime'], 'Y-m-d')}` | 语义化相对时间（如“刚刚”、“5分钟前”、“3天前”） |
| `{fun newstr($v['description'], 60)}` | 按字符长度安全截取字符串并补充 `...` |
| `{fun strip_tags($v['body'])}` | 去除 HTML 标签提取纯文本 |
| `{fun htmlspecialchars($v['title'])}` | HTML 实体转义 |
| `{fun U('User/orderdetails', ['orderno'=>$v['orderno']])}` | 生成前后台控制器路由 URL |
| `{fun gourl($v, $v['htmlurl'])}` | 生成内容详情页标准静态化 URL |
| `{fun webConf('web_name')}` | 读取系统配置指定项 |
| `{fun JZLANG('首页')}` | 多语言词条翻译输出 |
| `{fun adminInfo($v['userid'], 'name')}` | 根据后台管理员 ID 获取管理员名称或头像 |
| `{fun memberInfo($v['member_id'], 'username')}` | 根据会员 ID 获取会员昵称或头像 |
| `{fun checkCollect($v['tid'], $v['id'])}` | 判断当前登录会员是否已收藏该内容（返回 `true`/`false`） |
| `{fun checkLikes($v['tid'], $v['id'])}` | 判断当前访客/会员是否已点赞该内容（返回 `true`/`false`） |
| `{fun jz_show_fields($jz, 'body,title')}` | 遍历返回当前内容的所有自定义扩展字段展示键值对 |
| `{fun checkAction('Article/deletearticle')}` | 后台模板判断当前管理员是否拥有某项路由权限 |
| `{fun explode(',', $jz['tags'])}` | 字符串分割为数组 |
| `{fun implode(' / ', $arr)}` | 数组拼接为字符串 |
| `{fun count($lists)}` | 统计数组或对象元素个数 |
| `{fun str_repeat('--', $v['level'])}` | 重复字符串指定次数（常用于栏目层级缩进） |

---

## 8. GEO 生成式搜索引擎优化标签调用规范

为了使 ChatGPT、Claude、Perplexity、DeepSeek、豆包等生成式 AI 搜索引擎能够高准确度理解并引用站点内容，推荐在模板中遵循以下 GEO 标签规范：

### 8.1 详情页模板 (`article-details.html` / `details.html`)

```html
<head>
  <meta charset="utf-8" />
  <title>{if($jz['seo_title'])}{$jz['seo_title']}{else}{$jz['title']}{/if} - {$webconf['web_name']}</title>
  <!-- 1. 输出 Canonical、OpenGraph 与 Article/Product/BreadcrumbList/FAQPage JSON-LD 图谱 -->
  {php
  echo \Geo::head(array(
      'canonical' => isset($jz['url']) ? $jz['url'] : '',
      'type'      => 'article',
      'opengraph' => array(
          'title'       => isset($jz['seo_title']) && $jz['seo_title'] ? $jz['seo_title'] : $jz['title'],
          'description' => isset($jz['description']) ? $jz['description'] : '',
          'image'       => isset($jz['litpic']) ? $jz['litpic'] : '',
          'url'         => isset($jz['url']) ? $jz['url'] : '',
          'type'        => 'article',
          'site_name'   => $webconf['web_name'],
      ),
  ));
  /}
</head>
<body>
  <article>
    <h1>{$jz['title']}</h1>
    <!-- 2. 输出 AI 可直接引用的答案摘要块 (Answer Block) -->
    {php echo $geoAnswer; /}
    <!-- 3. 输出正文内容 -->
    <div class="article-content">{$jz['body']}</div>
  </article>
</body>
```
