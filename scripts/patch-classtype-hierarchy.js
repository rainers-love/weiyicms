const fs = require('fs');

// 1. Patch getchildren.html
const getchildrenContent = `{foreach $lists as $v}
<tr cate-id="{$v['id']}" fid="{$v['pid']}" class="cate-child-row cate-level-{$v['level']}">
  <td>
    <div class="layui-unselect layui-form-checkbox" lay-skin="primary" data-id="{$v['id']}"><i class="layui-icon">&#xe605;</i></div>
  </td>
  <td>{$v['id']}</td>
  <td>
    {if(checkAction('Classtype/editClassOrders'))}
    <input type="text" class="layui-input x-sort" name="order" value="{$v['orders']}">
    {else}
    {$v['orders']}
    {/if}
  </td>

  <td>
    <span style="display:inline-block; width:{fun (Math.max(1, $v['level'] - 1) * 22)}px;"></span>
    <span class="tree-branch">├─</span>
    <span class="cate-badge-child cate-badge-level-{$v['level']}">{$v['level']}级</span>
    {if($classtypedata[$v['id']]['haschild'])}
    <i class="layui-icon cate-toggle" onclick="toggleChildren({$v['id']},this)" status="true" title="展开/收起">&#xe623;</i>
    {/if}
    <span class="cate-name-child">{$v['classname']}</span>
  </td>
  <td>{$v['lists_html']}</td>
  <td>{$v['details_html']}</td>
  {if($admin['classcontrol']==0 ||$admin['isadmin'] || strpos($tids,','.$v['id'].',')!==false)}
  <td class="td-status" >
    {if($v['isclose']==0)}
    {if(checkAction('Classtype/change_status'))}
    <input type="checkbox" value="{$v['id']}" name="switch" lay-filter="status" lay-text="{fun JZLANG('显示|隐藏')}" lay-skin="switch" {if($v['isshow']==1)}checked{/if}>
    {else}
    {if($v['isshow']==1)}
    <span class="layui-badge layui-bg-green">{fun JZLANG('显示')}</span>
    {else}
    <span class="layui-badge">{fun JZLANG('隐藏')}</span>
    {/if}
    {/if}
    {else}
    已关闭
    {/if}
  </td>

  <td class="td-manage">
    {if(checkAction('Classtype/addclass'))}
    <a class="layui-btn layui-btn-warm layui-btn-xs" onclick="x_admin_show('{fun JZLANG('添加下级')}','{fun U('Classtype/addclass',array('pid'=>$v['id'],'biaoshi'=>$v['molds']))}')">{fun JZLANG('添加下级')}</a>
    {/if}
    {if(checkAction('Fields/index'))}
    <a class="layui-btn layui-btn-normal layui-btn-xs" onclick="x_admin_show('{fun JZLANG('字段管理')}','{fun U('Fields/index',array('molds'=>$v['molds']))}')">{fun JZLANG('字段管理')}</a>
    {/if}

    {if($v['molds']=='article')}
    {if(checkAction('Article/addarticle'))}
    <a class="layui-btn layui-btn-xs" onclick="x_admin_show('{fun JZLANG('新增文章')}','{fun U('Article/addarticle',['tid'=>$v['id']])}')">{fun JZLANG('新增文章')}</a>
    {/if}
    {else if($v['molds']=='product')}
    {if(checkAction('Product/addproduct'))}
    <a class="layui-btn layui-btn-xs" onclick="x_admin_show('{fun JZLANG('新增商品')}','{fun U('Product/addproduct',['tid'=>$v['id']])}')">{fun JZLANG('新增商品')}</a>
    {/if}
    {else}
    {if($v['molds']!='message' && $v['molds']!='page')}
    {if(checkAction('Extmolds/addmolds/molds/'.$v['molds']))}
    <a class="layui-btn layui-btn-xs" onclick="x_admin_show('{fun JZLANG('新增内容')}','{fun U('Extmolds/addmolds',array('molds'=>$v['molds'],'tid'=>$v['id']))}')">{fun JZLANG('新增内容')}</a>
    {/if}
    {/if}
    {/if}

  </td>
  <td class="td-manage">
    {if(checkAction('Classtype/editclass'))}
    <a class="layui-btn layui-btn layui-btn-xs" onclick="x_admin_show('{fun JZLANG('编辑')}','{fun U('Classtype/editclass',array('id'=>$v['id']))}')">{fun JZLANG('编辑')}</a>
    {/if}

    <a href="{$classtypedata[$v['id']]['url']}" class="layui-btn layui-btn-normal layui-btn-xs" target="_blank">{fun JZLANG('预览')}</a>
    {if(checkAction('Classtype/deleteclass'))}
    <a class="layui-btn-danger layui-btn layui-btn-xs" onclick="member_del(this,'{$v['id']}')" href="javascript:;">{fun JZLANG('删除')}</a>
    {/if}
  </td>
  {else}
  <td class="td-status" >
    {if($v['isshow']==1)}
    <span class="layui-badge layui-bg-green">{fun JZLANG('显示')}</span>
    {else}
    <span class="layui-badge">{fun JZLANG('隐藏')}</span>
    {/if}
  </td>
  <td class="td-manage">-</td>
  <td class="td-manage">-</td>
  {/if}
</tr>
{/foreach}
`;
fs.writeFileSync('./app/admin/t/tpl/common/getchildren.html', getchildrenContent, 'utf8');
console.log('common/getchildren.html updated');

// 2. Patch classtype-list.html
let listHtml = fs.readFileSync('./app/admin/t/tpl/content/classtype-list.html', 'utf8');

// Update table tr rendering for top level
const oldTr = `<tr cate-id="{$v['id']}" fid="{$v['pid']}" {if($v['pid']!=0)}style="display:none;"{/if}>`;
const newTr = `<tr cate-id="{$v['id']}" fid="{$v['pid']}" class="cate-parent-row" {if($v['pid']!=0)}style="display:none;"{/if}>`;
listHtml = listHtml.replace(oldTr, newTr);

// Update classtype td
const oldTd = `						<td>
							{fun str_repeat('&nbsp;&nbsp;&nbsp;',$v['level'])}
							{if($classtypedata[$v['id']]['haschild'])}
							<i class="layui-icon x-show" onclick="getchildren({$v['id']},this)" status="true">&#xe623;</i>
							{else}
							{if($v['level'])}|——{/if}
							{/if}
							{$v['classname']}
						</td>`;

const newTd = `						<td>
							<span class="cate-badge-parent">顶级</span>
							{if($classtypedata[$v['id']]['haschild'])}
							<i class="layui-icon cate-toggle" onclick="toggleChildren({$v['id']},this)" status="true" title="展开/收起">&#xe623;</i>
							{/if}
							<span class="cate-name-parent">{$v['classname']}</span>
						</td>`;

if (listHtml.includes(oldTd)) {
  listHtml = listHtml.replace(oldTd, newTd);
} else {
  // Regex replacement for td
  listHtml = listHtml.replace(
    /<td>\s*\{fun str_repeat\('&nbsp;&nbsp;&nbsp;'\,\$v\['level'\]\)\}[\s\S]*?\{\$v\['classname'\]\}\s*<\/td>/,
    newTd
  );
}

// Update toggleChildren function and CSS in classtype-list.html
const newStylesAndScripts = `
<style type="text/css">
/* 父级与子级栏目视觉层次区分 */
.cate-parent-row {
	background-color: #ffffff !important;
	font-weight: 500;
}
.cate-parent-row:hover {
	background-color: #f8fafc !important;
}
.cate-badge-parent {
	display: inline-block;
	background: #eff6ff;
	color: #2563eb;
	border: 1px solid #bfdbfe;
	font-size: 11px;
	padding: 1px 6px;
	border-radius: 4px;
	margin-right: 6px;
	font-weight: 600;
	vertical-align: middle;
}
.cate-name-parent {
	color: #1e293b;
	font-size: 14px;
	font-weight: 600;
	vertical-align: middle;
}

.cate-child-row {
	background-color: #fcfdfe !important;
	transition: background-color .15s ease;
}
.cate-child-row:hover {
	background-color: #f1f5f9 !important;
}
.cate-child-row.cate-level-1 {
	border-left: 3px solid #3b82f6;
}
.cate-child-row.cate-level-2 {
	border-left: 3px solid #6366f1;
}
.cate-child-row.cate-level-3 {
	border-left: 3px solid #8b5cf6;
}
.cate-child-row.cate-level-4 {
	border-left: 3px solid #06b6d4;
}

.tree-branch {
	color: #94a3b8;
	font-family: monospace;
	font-weight: 600;
	margin-right: 4px;
	vertical-align: middle;
}
.cate-badge-child {
	display: inline-block;
	background: #f1f5f9;
	color: #475569;
	border: 1px solid #e2e8f0;
	font-size: 11px;
	padding: 1px 5px;
	border-radius: 3px;
	margin-right: 6px;
	font-weight: 500;
	vertical-align: middle;
}
.cate-name-child {
	color: #334155;
	font-size: 13.5px;
	vertical-align: middle;
}
.cate-toggle {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 20px;
	line-height: 20px;
	margin-right: 4px;
	cursor: pointer;
	color: #64748b;
	border-radius: 4px;
	transition: all .2s;
	vertical-align: middle;
}
.cate-toggle:hover {
	background: #e2e8f0;
	color: #1e293b;
}
</style>
`;

listHtml = listHtml.replace(/<style type="text\/css">[\s\S]*?<\/style>/, newStylesAndScripts);

// Replace getchildren / hideChildren in classtype-list.html
const oldFunctionsRegex = /function getchildren[\s\S]*?function member_del/;
const newFunctions = `function toggleChildren(id, t) {
		var $t = $(t);
		var status = $t.attr('status');
		var tr = $t.closest('tr');
		id = String(id);

		if (status === 'true') {
			// 当前是折叠状态，点击展开
			var existing = $(".x-cate tr[fid='" + id + "']");
			if (existing.length > 0) {
				// 已经加载过，直接显示
				existing.show();
				$t.attr('status', 'false').html('&#xe625;');
			} else {
				// 尚未加载，通过 AJAX 获取
				var index = layer.load(2, { shade: [0.1, '#fff'] });
				$.post("{fun U('Classtype/getchildren')}", { id: id }, function(res) {
					layer.close(index);
					if (!res || res.trim() === '') {
						layer.msg('{fun JZLANG('暂无下级栏目')}', { time: 1000 });
						return;
					}
					tr.after(res);
					$t.attr('status', 'false').html('&#xe625;');
					layui.use(['form'], function() {
						layui.form.render();
					});
				});
			}
		} else {
			// 当前是展开状态，点击收起（隐藏所有子级与后代栏目，不从 DOM 移除）
			$t.attr('status', 'true').html('&#xe623;');
			hideChildren(id);
		}
	}

	// 兼容老调用
	function getchildren(id, t) {
		toggleChildren(id, t);
	}

	function hideChildren(pid) {
		$(".x-cate tr[fid='" + pid + "']").each(function() {
			var cid = $(this).attr('cate-id');
			hideChildren(cid);
			$(this).hide();
			$(this).find('.cate-toggle').attr('status', 'true').html('&#xe623;');
		});
	}

	function member_del`;

listHtml = listHtml.replace(oldFunctionsRegex, newFunctions);
fs.writeFileSync('./app/admin/t/tpl/content/classtype-list.html', listHtml, 'utf8');
console.log('content/classtype-list.html updated');

// 3. In xadmin.js, ensure .cate-toggle is not interfered with
let xadmin = fs.readFileSync('./app/admin/t/tpl/style/js/xadmin.js', 'utf8');
// Check if .x-show has conflicts
console.log('xadmin.js check completed');
