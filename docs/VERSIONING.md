# 版本管理与发布规范 (WeiyiCMS)

## 1. 版本号规则 (SemVer 2.0.0)

版本号格式为 `MAJOR.MINOR.PATCH`（例如 `2.0.0`），以 `package.json` 中的 `version` 字段为**唯一数据源**（`conf/config.js` 自动读取该字段）：

- **MAJOR（主版本）**：不兼容的架构变更、数据库结构破坏性调整或模板语法不兼容升级。
- **MINOR（次版本）**：向下兼容的新功能模块（如新控制器、新插件、新主题、新 GEO 能力）。
- **PATCH（修订版）**：向下兼容的 Bug 修复、安全补丁、性能优化与文档修正。

---

## 2. 分支管理策略

| 分支名 | 用途 | 合并来源 | 生命周期 |
| :--- | :--- | :--- | :--- |
| `main` | 生产稳定分支，每次发版均打 `vX.Y.Z` 标签 | `dev` / `hotfix/*` | 永久 |
| `dev` | 日常开发集成分支 | `feature/*` / `fix/*` | 永久（按需启用） |
| `feature/<name>` | 新功能开发分支（如 `feature/wechat-pay`） | 从 `dev` 或 `main` 切出 | 合并后删除 |
| `fix/<name>` | 常规缺陷修复分支 | 从 `dev` 或 `main` 切出 | 合并后删除 |
| `hotfix/<name>` | 线上紧急安全或故障修复 | 从 `main` 切出 | 合回 `main`（及 `dev`）后删除 |

---

## 3. 提交信息规范 (Conventional Commits)

格式：`<type>(<scope>): <subject>`

常用 `type`：
- `feat`：新增功能（例：`feat(order): 增加优惠券抵扣逻辑`）
- `fix`：缺陷修复（例：`fix(auth): 修复登录验证码大小写敏感问题`）
- `refactor`：代码重构（不改变外部行为）
- `perf`：性能优化
- `docs`：文档变更
- `chore`：构建、依赖、脚本、配置维护
- `security`：安全加固与漏洞修复

---

## 4. 自动化发版流程

项目内置零依赖发版脚本 `scripts/release.js`：

```powershell
# 1. 预演发版（不改文件、不提交、不打标，仅预览 CHANGELOG 变更）
node scripts/release.js patch --dry-run

# 2. 正式升级并自动提交 + 打 Git Tag
npm run release:patch    # 2.0.0 -> 2.0.1
npm run release:minor    # 2.0.0 -> 2.1.0
npm run release:major    # 2.0.0 -> 3.0.0

# 或指定精确版本号
node scripts/release.js 2.1.0
```

脚本会自动执行：
1. 检查工作区是否干净；
2. 更新 `package.json`（及 `package-lock.json`）版本号；
3. 自动收集上一个 Tag 至今的提交并按类型写入 `CHANGELOG.md`；
4. 创建 `chore(release): vX.Y.Z` 提交并打附注标签 `vX.Y.Z`。

---

## 5. 关联远程仓库与回滚

```powershell
# 首次关联远程仓库（GitHub / Gitee / 自建 GitLab）
git remote add origin <你的仓库地址>
git push -u origin main --follow-tags

# 查看所有历史版本标签
git tag -n

# 回滚到指定版本（新建修复分支，不建议直接破坏 main 历史）
git checkout -b rollback/v2.0.0 v2.0.0
```

---

## 6. 忽略与安全红线

- 严禁提交 `.env`、生产数据库密码、`backup/*.sql`、`cache/`、`node_modules/`。
- 环境变量模板维护在 `.env.example` 中，新增环境变量时同步更新该文件。
