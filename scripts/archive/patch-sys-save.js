const fs = require('fs');

// 1. Patch common/style.html with safe JSON.parse
let styleHtml = fs.readFileSync('./app/admin/t/tpl/common/style.html', 'utf8');
if (!styleHtml.includes('_safeJsonParseInstalled')) {
  const polyfill = `
	<script>
	// 全局防御式 JSON.parse：避免 jQuery 自动解析 JSON 后模板代码重复 JSON.parse 导致抛错
	(function() {
		if (typeof JSON !== 'undefined' && JSON.parse && !window._safeJsonParseInstalled) {
			window._safeJsonParseInstalled = true;
			var _nativeParse = JSON.parse;
			JSON.parse = function(text, reviver) {
				if (text !== null && typeof text === 'object') {
					return text;
				}
				if (typeof text !== 'string') {
					return text;
				}
				try {
					return _nativeParse.call(JSON, text, reviver);
				} catch (e) {
					try {
						return (new Function('return ' + text))();
					} catch (e2) {
						return text;
					}
				}
			};
		}
	})();
	</script>
`;
  styleHtml = styleHtml.replace('<script type="text/javascript" src="{__Tpl_style__}/style/js/jquery.min.js"></script>',
    `<script type="text/javascript" src="{__Tpl_style__}/style/js/jquery.min.js"></script>${polyfill}`);
  fs.writeFileSync('./app/admin/t/tpl/common/style.html', styleHtml, 'utf8');
  console.log('common/style.html patched with safe JSON.parse');
}

// 2. Patch xadmin.js as well
let xadmin = fs.readFileSync('./app/admin/t/tpl/style/js/xadmin.js', 'utf8');
if (!xadmin.includes('_safeJsonParseInstalled')) {
  const xadminPolyfill = `
if (typeof JSON !== 'undefined' && JSON.parse && !window._safeJsonParseInstalled) {
	window._safeJsonParseInstalled = true;
	var _nativeParse = JSON.parse;
	JSON.parse = function(text, reviver) {
		if (text !== null && typeof text === 'object') return text;
		if (typeof text !== 'string') return text;
		try {
			return _nativeParse.call(JSON, text, reviver);
		} catch (e) {
			try { return (new Function('return ' + text))(); } catch (e2) { return text; }
		}
	};
}
`;
  xadmin = xadminPolyfill + '\n' + xadmin;
  fs.writeFileSync('./app/admin/t/tpl/style/js/xadmin.js', xadmin, 'utf8');
  console.log('xadmin.js patched with safe JSON.parse');
}

// 3. Patch sys.html
let sysHtml = fs.readFileSync('./app/admin/t/tpl/system/sys.html', 'utf8');

// Fix .sys-save-bar CSS so only active tab displays it
sysHtml = sysHtml.replace(
  `.sys-save-bar {\n\t\t\tposition: fixed;\n\t\t\tright: 24px;\n\t\t\ttop: 50%;\n\t\t\ttransform: translateY(-50%);\n\t\t\tz-index: 999;\n\t\t\tpadding: 0;\n\t\t\tmargin: 0;\n\t\t}`,
  `.sys-save-bar {\n\t\t\tdisplay: none;\n\t\t\tposition: fixed;\n\t\t\tbottom: 28px;\n\t\t\tright: 36px;\n\t\t\tz-index: 999;\n\t\t\tpadding: 0;\n\t\t\tmargin: 0;\n\t\t}\n\t\t.layui-tab-item.layui-show .sys-save-bar {\n\t\t\tdisplay: block;\n\t\t}\n\t\t.sys-save-bar .layui-btn {\n\t\t\theight: 44px;\n\t\t\tline-height: 44px;\n\t\t\tpadding: 0 28px;\n\t\t\tborder-radius: 8px;\n\t\t\tbox-shadow: 0 4px 16px rgba(37, 99, 235, 0.35);\n\t\t}`
);

// Fix submit in sys.html
const oldSysSubmitRegex = /form\.on\('submit\(\*\)'[\s\S]*?return false;\s*\n\s*\}\);/;
const newSysSubmit = `form.on('submit(*)', function(data){
			var loadIdx = layer.load(2, { shade: [0.1, '#fff'] });
			$.post("{fun U('Sys/index')}", data.field, function(res){
				layer.close(loadIdx);
				var r = (typeof res === 'string') ? JSON.parse(res) : res;
				if(r && (r.code === 0 || r.status === 1)){
					layer.msg(r.msg || '{fun JZLANG('配置保存成功！')}', {icon: 6, time: 1000}, function(){
						window.location.reload();
					});
				}else{
					layer.alert((r && r.msg) || '{fun JZLANG('保存失败！')}', {icon: 5});
				}
			}, 'json').fail(function(){
				layer.close(loadIdx);
				layer.alert('{fun JZLANG('网络异常或保存出错！')}', {icon: 5});
			});
			return false;
		});`;

sysHtml = sysHtml.replace(oldSysSubmitRegex, newSysSubmit);
fs.writeFileSync('./app/admin/t/tpl/system/sys.html', sysHtml, 'utf8');
console.log('sys.html patched with active-tab save bar and safe submit handler');

// 4. Patch ctype.html
let ctypeHtml = fs.readFileSync('./app/admin/t/tpl/system/ctype.html', 'utf8');
const oldCtypeSubmitRegex = /form\.on\('submit\(\*\)'[\s\S]*?return false;\s*\n\s*\}\);/;
const newCtypeSubmit = `form.on('submit(*)', function(data){
                var loadIdx = layer.load(2, { shade: [0.1, '#fff'] });
                $.post("{fun U('Sys/index')}", data.field, function(res){
                    layer.close(loadIdx);
                    var r = (typeof res === 'string') ? JSON.parse(res) : res;
                    if(r && (r.code === 0 || r.status === 1)){
                         layer.msg(r.msg || '{fun JZLANG('配置保存成功！')}', {icon: 6, time: 1000}, function(){
                             window.location.reload();
                         });
                    }else{
                         layer.alert((r && r.msg) || '{fun JZLANG('保存失败！')}', {icon: 5});
                    }
                }, 'json').fail(function(){
                    layer.close(loadIdx);
                    layer.alert('{fun JZLANG('网络异常或保存出错！')}', {icon: 5});
                });
                return false;
              });`;

ctypeHtml = ctypeHtml.replace(oldCtypeSubmitRegex, newCtypeSubmit);
fs.writeFileSync('./app/admin/t/tpl/system/ctype.html', ctypeHtml, 'utf8');
console.log('ctype.html patched with safe submit handler');
