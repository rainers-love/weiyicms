const fs = require('fs');
const path = require('path');
const { M } = require('../../core/db');
const funcs = require('../../conf/functions');

async function removePluginsFeature() {
  console.log('=== 开始删除插件列表功能 ===');

  // 1. 从 jz_layout 菜单布局中剔除 插件列表 (value: "76")
  const layouts = await M('layout').findAll();
  for (const l of layouts) {
    let modified = false;

    // 清理 left_layout
    if (l.left_layout) {
      try {
        let leftArr = JSON.parse(l.left_layout);
        if (Array.isArray(leftArr)) {
          for (const grp of leftArr) {
            if (Array.isArray(grp.nav)) {
              const origLen = grp.nav.length;
              grp.nav = grp.nav.filter(item => {
                if (typeof item === 'string') return item !== '76';
                if (item && item.value) return String(item.value) !== '76';
                return true;
              });
              if (grp.nav.length !== origLen) modified = true;
            }
          }
          if (modified) {
            await M('layout').update({ id: l.id }, { left_layout: JSON.stringify(leftArr) });
            console.log(`[OK] 已从 Layout ID ${l.id} (left_layout) 剔除插件列表`);
          }
        }
      } catch (e) {
        console.error('Parse left_layout error:', e);
      }
    }

    // 清理 top_layout
    if (l.top_layout) {
      try {
        let topArr = JSON.parse(l.top_layout);
        if (Array.isArray(topArr)) {
          let topMod = false;
          for (const grp of topArr) {
            if (Array.isArray(grp.nav)) {
              const origLen = grp.nav.length;
              grp.nav = grp.nav.filter(item => {
                if (typeof item === 'string') return item !== '76';
                if (item && item.value) return String(item.value) !== '76';
                return true;
              });
              if (grp.nav.length !== origLen) topMod = true;
            }
          }
          if (topMod) {
            await M('layout').update({ id: l.id }, { top_layout: JSON.stringify(topArr) });
            console.log(`[OK] 已从 Layout ID ${l.id} (top_layout) 剔除插件列表`);
          }
        }
      } catch (e) {}
    }
  }

  // 2. 从 jz_ruler 表中删除 Plugins 对应权限节点
  const deletedRulers = await M().runSql("DELETE FROM `jz_ruler` WHERE fc LIKE 'Plugins%' OR id IN (75, 76, 133, 134, 139, 182)");
  console.log('[OK] 已从 jz_ruler 删除插件管理相关权限节点');

  // 3. 归档插件相关模板文件
  const backupDir = path.resolve(__dirname, '../../backup/plugins_backup');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const tplExtDir = path.resolve(__dirname, '../../app/admin/t/tpl/extension');
  const pluginFiles = [
    'plugins-list.html',
    'plugins-add.html',
    'plugins-body.html',
    'plugins-description.html',
    'plugins-update.html'
  ];

  for (const f of pluginFiles) {
    const src = path.join(tplExtDir, f);
    if (fs.existsSync(src)) {
      const dest = path.join(backupDir, f);
      fs.renameSync(src, dest);
      console.log(`[OK] 已将模板归档: ${f} -> backup/plugins_backup/`);
    }
  }

  // 4. 刷新全局运行时缓存
  await funcs.refreshRuntimeStore(true);
  console.log('[OK] 运行时菜单及系统存储已刷新');
  console.log('=== 插件列表功能删除完成 ===');
}

removePluginsFeature().then(() => process.exit(0)).catch(e => {
  console.error(e);
  process.exit(1);
});
