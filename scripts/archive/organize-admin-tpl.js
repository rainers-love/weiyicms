const fs = require('fs');
const path = require('path');

const tplDir = path.resolve(__dirname, '../../app/admin/t/tpl');

const categories = {
  content: [
    'article-add.html', 'article-edit.html', 'article-list.html',
    'product-add.html', 'product-edit.html', 'product-list.html',
    'extmolds-add.html', 'extmolds-edit.html', 'extmolds-list.html',
    'classtype-add.html', 'classtype-addmany.html', 'classtype-edit.html', 'classtype-list.html',
    'fields-add.html', 'fields-edit.html', 'fields-list.html', 'fields-list-show.html', 'restrucfields.html',
    'molds-add.html', 'molds-edit.html', 'molds-list.html'
  ],
  user: [
    'admin-add.html', 'admin-edit.html', 'admin-list.html', 'admin.html',
    'group-add.html', 'group-edit.html', 'group-list.html',
    'power-add.html', 'power-edit.html', 'power-list.html', 'power-tree.html',
    'ruler-add.html', 'ruler-edit.html', 'ruler-list.html',
    'member-add.html', 'member-edit.html', 'member-list.html',
    'membergroup-add.html', 'membergroup-edit.html', 'membergroup-list.html',
    'order-details.html', 'order-list.html',
    'chongzhi-add.html', 'chongzhi-list.html'
  ],
  system: [
    'sys.html', 'systype.html', 'ctype.html',
    'pictures.html', 'loginlog.html',
    'desktop.html', 'desktop-add.html', 'desktop-edit.html',
    'passpolicy.html', 'passpolicy-selftest.html',
    'cache.html', 'addcache.html', 'editcache.html', 'datacache.html',
    'beifen.html'
  ],
  interactive: [
    'comment-add.html', 'comment-details.html', 'comment-list.html',
    'message-details.html', 'message-list.html',
    'links-add.html', 'links-edit.html', 'links-list.html',
    'linktype-add.html', 'linktype-edit.html', 'linktype-list.html',
    'attr-list.html', 'chain-list.html',
    'collect-add.html', 'collect-edit.html', 'collect-list.html',
    'collecttype-add.html', 'collecttype-edit.html', 'collecttype-list.html',
    'recycle-list.html'
  ],
  extension: [
    'plugins-add.html', 'plugins-body.html', 'plugins-description.html', 'plugins-list.html', 'plugins-update.html',
    'template-list.html', 'template-update.html',
    'wechat-caidan.html', 'wechat-sucai.html',
    'tohtml.html', 'sitemap.html',
    'visit-clear.html', 'visit-content.html', 'visit-index.html', 'visit-lists.html'
  ],
  common: [
    'menu.html', 'addmenu.html', 'editmenu.html',
    'getchildren.html', 'showlabel.html', 'unicode.html'
  ]
};

console.log('=== 开始对后台模板按业务领域进行分目录整理 ===');
let movedCount = 0;

for (const [category, files] of Object.entries(categories)) {
  const targetDir = path.join(tplDir, category);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  for (const file of files) {
    const src = path.join(tplDir, file);
    const dest = path.join(targetDir, file);
    if (fs.existsSync(src)) {
      // 移动文件至分类子目录
      fs.renameSync(src, dest);
      movedCount++;
    }
  }
}

console.log(`模板分类整理完成，已整理 ${movedCount} 个模板至分类目录！`);
