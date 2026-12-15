const fs = require('fs');
const path = require('path');

const targetFile = path.resolve(__dirname, '../../app/admin/t/tpl/content/classtype-list.html');
let s = fs.readFileSync(targetFile, 'utf8');

const oldFuncRegex = /function\s+getchildren\s*\([^)]*\)\s*\{[\s\S]*?\n\t\}\s*(?=\/\*)/;

const newFuncCode = `function getchildren(id, t) {
		var status = $(t).attr('status');
		var tr = $(t).closest('tr');
		id = String(id);

		if (status === 'true') {
			// 当前是折叠状态，点击展开
			var index = layer.load(2, { shade: [0.1, '#fff'] });
			$.post("{fun U('Classtype/getchildren')}", { id: id }, function(res) {
				layer.close(index);
				if (!res || res.trim() === '') {
					layer.msg('{fun JZLANG('暂无下级栏目')}', { time: 1000 });
					return;
				}
				// 移除当前栏目原有的子行（防止重复展开）
				$(".x-cate tr[fid='" + id + "']").remove();
				tr.after(res);
				$(t).attr('status', 'false').html('&#xe625;');
				layui.use(['form'], function() {
					var form = layui.form;
					form.render();
				});
			});
		} else {
			// 当前是展开状态，点击折叠收起
			$(t).attr('status', 'true').html('&#xe623;');
			hideChildren(id);
		}
	}

	function hideChildren(pid) {
		$(".x-cate tr[fid='" + pid + "']").each(function() {
			var cid = $(this).attr('cate-id');
			hideChildren(cid);
			$(this).remove();
		});
	}

	`;

if (oldFuncRegex.test(s)) {
  s = s.replace(oldFuncRegex, newFuncCode);
  fs.writeFileSync(targetFile, s, 'utf8');
  console.log('SUCCESS: classtype-list.html getchildren updated!');
} else {
  console.log('ERROR: Regex failed to match');
}
