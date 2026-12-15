const fs = require('fs');

// Patch sys.html
let sysHtml = fs.readFileSync('./app/admin/t/tpl/system/sys.html', 'utf8');

// Add node-tag CSS to sys.html style
const nodeTagCss = `
		.node-tag {
			display: inline-flex;
			align-items: center;
			gap: 4px;
			padding: 2px 8px;
			background: #eff6ff;
			color: #2563eb;
			border: 1px solid #bfdbfe;
			border-radius: 6px;
			font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
			font-size: 11.5px;
			font-weight: 500;
			cursor: pointer;
			user-select: all;
			transition: all .18s ease;
		}
		.node-tag:hover {
			background: #2563eb;
			color: #ffffff;
			border-color: #1d4ed8;
			box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);
		}
		.node-tag::before {
			content: "Node";
			display: inline-block;
			font-size: 9px;
			font-weight: 700;
			padding: 0 3px;
			border-radius: 3px;
			background: #dbeafe;
			color: #1e40af;
			margin-right: 2px;
		}
		.node-tag:hover::before {
			background: rgba(255, 255, 255, 0.25);
			color: #ffffff;
		}
`;

if (!sysHtml.includes('.node-tag')) {
  sysHtml = sysHtml.replace('.sys-save-bar {', `${nodeTagCss}\n\t\t.sys-save-bar {`);
}

// Replace copy span in sys.html
sysHtml = sysHtml.replace(
  /<span data-clipboard-action="copy"[^>]*>\{!--\$webconf\['\{\$v\['field'\]\}'\]--\}<\/span>/g,
  `<span class="copy node-tag" data-clipboard-text="&#123;fun webConf('{$v['field']}')&#125;" title="{fun JZLANG('点击复制Node.js调用代码')}">&#123;fun webConf('{$v['field']}')&#125;</span>`
);

fs.writeFileSync('./app/admin/t/tpl/system/sys.html', sysHtml, 'utf8');
console.log('sys.html updated for Node.js webConf tags');

// Patch ctype.html
let ctypeHtml = fs.readFileSync('./app/admin/t/tpl/system/ctype.html', 'utf8');
if (!ctypeHtml.includes('.node-tag')) {
  ctypeHtml = ctypeHtml.replace('</head>', `<style>${nodeTagCss}</style>\n</head>`);
}

ctypeHtml = ctypeHtml.replace(
  /<span data-clipboard-action="copy"[^>]*>\{!--\$webconf\['\{\$v\['field'\]\}'\]--\}<\/span>/g,
  `<span class="copy node-tag" data-clipboard-text="&#123;fun webConf('{$v['field']}')&#125;" title="{fun JZLANG('点击复制Node.js调用代码')}">&#123;fun webConf('{$v['field']}')&#125;</span>`
);

fs.writeFileSync('./app/admin/t/tpl/system/ctype.html', ctypeHtml, 'utf8');
console.log('ctype.html updated for Node.js webConf tags');
