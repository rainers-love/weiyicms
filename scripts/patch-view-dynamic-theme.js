const fs = require('fs');

// Patch core/view.js
let viewCode = fs.readFileSync('./core/view.js', 'utf8');

viewCode = viewCode.replace(
  `  resolveTemplatePath(name) {\n    let clean = String(name || '').replace(/^@/, '').trim();\n    const tplRoot = this.tplDir;`,
  `  getTemplateRoot() {\n    if (this.isAdmin) return config.paths.adminTpl;\n    const theme = (funcs.webConfSync && funcs.webConfSync('pc_template')) || 'cms';\n    return path.join(config.paths.homeTplBase, theme);\n  }\n\n  resolveTemplatePath(name) {\n    let clean = String(name || '').replace(/^@/, '').trim();\n    const tplRoot = this.getTemplateRoot();`
);

// Fallback logic in resolveTemplatePath
const oldCandidatesBlock = `      for (const sub of subdirs) {
        candidates.push(path.join(tplRoot, sub, clean + ext));
        if (!ext) candidates.push(path.join(tplRoot, sub, clean));
      }
    }`;

const newCandidatesBlock = `      for (const sub of subdirs) {
        candidates.push(path.join(tplRoot, sub, clean + ext));
        if (!ext) candidates.push(path.join(tplRoot, sub, clean));
      }
      if (!this.isAdmin && path.basename(tplRoot) !== 'cms') {
        const fallbackRoot = path.join(config.paths.homeTplBase, 'cms');
        candidates.push(path.join(fallbackRoot, clean + ext));
        if (!ext) candidates.push(path.join(fallbackRoot, clean));
        for (const sub of subdirs) {
          candidates.push(path.join(fallbackRoot, sub, clean + ext));
        }
      }
    }`;

viewCode = viewCode.replace(oldCandidatesBlock, newCandidatesBlock);

// Dynamic $tpl variable in render
viewCode = viewCode.replace(
  `$tpl: '/static/cms/',`,
  `$tpl: '/static/' + ((funcs.webConfSync && funcs.webConfSync('pc_template')) || 'cms') + '/',`
);

fs.writeFileSync('./core/view.js', viewCode, 'utf8');
console.log('core/view.js patched with dynamic template root & fallback');

// Patch core/controller.js
let ctrlCode = fs.readFileSync('./core/controller.js', 'utf8');
ctrlCode = ctrlCode.replace(
  `this.tplVars['$tpl'] = '/static/cms/';`,
  `this.tplVars['$tpl'] = '/static/' + (funcs.webConfSync('pc_template') || 'cms') + '/';`
);
fs.writeFileSync('./core/controller.js', ctrlCode, 'utf8');
console.log('core/controller.js patched with dynamic $tpl variable');
