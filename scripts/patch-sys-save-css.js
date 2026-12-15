const fs = require('fs');

let c = fs.readFileSync('./app/admin/t/tpl/system/sys.html', 'utf8');

const startIdx = c.indexOf('.sys-save-bar {');
const endIdx = c.indexOf('</style>', startIdx);

if (startIdx !== -1 && endIdx !== -1) {
  const replacement = `.sys-save-bar {
			display: none;
			position: fixed;
			bottom: 28px;
			right: 36px;
			z-index: 999;
			padding: 0;
			margin: 0;
		}
		.layui-tab-item.layui-show .sys-save-bar {
			display: block;
		}
		.sys-save-bar .layui-btn {
			min-width: 110px;
			height: 44px;
			line-height: 44px;
			font-size: 15px;
			font-weight: 500;
			border-radius: 8px;
			box-shadow: 0 4px 16px rgba(37, 99, 235, 0.35);
		}
	`;
  c = c.slice(0, startIdx) + replacement + c.slice(endIdx);
  fs.writeFileSync('./app/admin/t/tpl/system/sys.html', c, 'utf8');
  console.log('Successfully replaced .sys-save-bar styles');
} else {
  console.log('Target not found', { startIdx, endIdx });
}
