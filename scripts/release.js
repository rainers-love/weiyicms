#!/usr/bin/env node
/**
 * 唯一CMS (WeiyiCMS) 自动化版本发布脚本
 * 用法:
 *   node scripts/release.js patch|minor|major|<x.y.z> [--dry-run] [--no-tag]
 * 示例:
 *   npm run release:patch
 *   node scripts/release.js 2.1.0 --dry-run
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PKG_PATH = path.join(ROOT, 'package.json');
const LOCK_PATH = path.join(ROOT, 'package-lock.json');
const CHANGELOG_PATH = path.join(ROOT, 'CHANGELOG.md');

function run(cmd, options = {}) {
  return execSync(cmd, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: options.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe']
  });
}

function parseSemver(ver) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(ver).trim());
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

function nextVersion(current, target) {
  const parsed = parseSemver(current);
  if (!parsed) throw new Error(`当前版本号格式非法: ${current}`);
  if (target === 'patch') return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
  if (target === 'minor') return `${parsed.major}.${parsed.minor + 1}.0`;
  if (target === 'major') return `${parsed.major + 1}.0.0`;
  if (parseSemver(target)) return target;
  throw new Error(`无效的目标版本参数: "${target}"，请使用 patch | minor | major 或 X.Y.Z`);
}

function getLatestTag() {
  try {
    return run('git describe --tags --abbrev=0').trim();
  } catch {
    return null;
  }
}

function getCommitsSince(tag) {
  const range = tag ? `${tag}..HEAD` : 'HEAD';
  try {
    const out = run(`git log ${range} --pretty=format:"%h|%s"`).trim();
    if (!out) return [];
    return out.split(/\r?\n/).map((line) => {
      const idx = line.indexOf('|');
      return { hash: line.slice(0, idx), subject: line.slice(idx + 1) };
    });
  } catch {
    return [];
  }
}

function buildChangelogSection(version, commits) {
  const today = new Date().toISOString().slice(0, 10);
  const groups = {
    '### Added': [],
    '### Fixed': [],
    '### Changed': [],
    '### Docs': [],
    '### Other': []
  };

  for (const c of commits) {
    const s = c.subject;
    const item = `- ${s} (\`${c.hash}\`)`;
    if (/^feat(\(.+\))?:/i.test(s)) groups['### Added'].push(item);
    else if (/^fix(\(.+\))?:/i.test(s)) groups['### Fixed'].push(item);
    else if (/^(refactor|perf|style)(\(.+\))?:/i.test(s)) groups['### Changed'].push(item);
    else if (/^docs(\(.+\))?:/i.test(s)) groups['### Docs'].push(item);
    else groups['### Other'].push(item);
  }

  const lines = [`## [${version}] - ${today}`, ''];
  let hasItems = false;
  for (const [heading, list] of Object.entries(groups)) {
    if (list.length > 0) {
      hasItems = true;
      lines.push(heading, ...list, '');
    }
  }
  if (!hasItems) {
    lines.push('### Changed', `- 常规版本发布 v${version}`, '');
  }
  return lines.join('\n');
}

function updateChangelog(section) {
  const header = '# Changelog\n\n本项目遵循 [Semantic Versioning 2.0.0](https://semver.org/) 与 [Keep a Changelog](https://keepachangelog.com/) 规范。\n\n';
  if (!fs.existsSync(CHANGELOG_PATH)) {
    fs.writeFileSync(CHANGELOG_PATH, `${header}${section}\n`, 'utf8');
    return;
  }
  const existing = fs.readFileSync(CHANGELOG_PATH, 'utf8');
  const firstReleaseIdx = existing.search(/^## \[/m);
  if (firstReleaseIdx === -1) {
    fs.writeFileSync(CHANGELOG_PATH, `${existing.trimEnd()}\n\n${section}\n`, 'utf8');
  } else {
    const updated =
      existing.slice(0, firstReleaseIdx) +
      section +
      '\n' +
      existing.slice(firstReleaseIdx);
    fs.writeFileSync(CHANGELOG_PATH, updated, 'utf8');
  }
}

function main() {
  const args = process.argv.slice(2);
  const target = args.find((a) => !a.startsWith('--'));
  const dryRun = args.includes('--dry-run');
  const noTag = args.includes('--no-tag');

  if (!target) {
    console.error('用法: node scripts/release.js patch|minor|major|<x.y.z> [--dry-run] [--no-tag]');
    process.exit(1);
  }

  // 1. 校验 Git 工作区是否干净
  const status = run('git status --porcelain').trim();
  if (status && !dryRun) {
    console.error('[Release] 工作区存在未提交改动，请先提交或暂存后再发版：\n' + status);
    process.exit(1);
  }

  // 2. 计算新版本号
  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
  const newVer = nextVersion(pkg.version, target);
  const tagName = `v${newVer}`;

  // 检查 Tag 是否已存在
  const existingTags = run('git tag -l').split(/\r?\n/).map((t) => t.trim());
  if (existingTags.includes(tagName)) {
    console.error(`[Release] 标签 ${tagName} 已存在，请更换版本号。`);
    process.exit(1);
  }

  // 3. 收集提交日志并生成变更段
  const prevTag = getLatestTag();
  const commits = getCommitsSince(prevTag);
  const changelogSection = buildChangelogSection(newVer, commits);

  console.log(`[Release] 当前版本: v${pkg.version} -> 目标版本: ${tagName}`);
  console.log(`[Release] 上一标签: ${prevTag || '(无)'}，本次收录提交数: ${commits.length}`);

  if (dryRun) {
    console.log('\n--- [DRY-RUN] 预览 CHANGELOG 新增内容 ---\n');
    console.log(changelogSection);
    console.log('--- [DRY-RUN] 未写入任何文件，未执行 Git 提交与打标 ---');
    return;
  }

  // 4. 写入 package.json
  pkg.version = newVer;
  fs.writeFileSync(PKG_PATH, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

  // 5. 同步 package-lock.json（若存在）
  const filesToStage = ['package.json', 'CHANGELOG.md'];
  if (fs.existsSync(LOCK_PATH)) {
    const lock = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
    lock.version = newVer;
    if (lock.packages && lock.packages['']) {
      lock.packages[''].version = newVer;
    }
    fs.writeFileSync(LOCK_PATH, JSON.stringify(lock, null, 2) + '\n', 'utf8');
    filesToStage.push('package-lock.json');
  }

  // 6. 更新 CHANGELOG.md
  updateChangelog(changelogSection);

  // 7. Git 提交并打标签
  run(`git add ${filesToStage.join(' ')}`);
  run(`git commit -m "chore(release): ${tagName}"`, { inherit: true });
  if (!noTag) {
    run(`git tag -a ${tagName} -m "Release ${tagName}"`, { inherit: true });
  }

  console.log(`\n[Release] 发布准备完成: ${tagName}`);
  console.log(`[Release] 如需推送到远程仓库，请执行: git push origin main --follow-tags`);
}

main();
