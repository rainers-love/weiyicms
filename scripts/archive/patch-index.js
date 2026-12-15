const fs = require('fs');
const file = 'h:/pro/jizhi/jizhicms/weiyicms/app/admin/t/tpl/index.html';
let content = fs.readFileSync(file, 'utf8');

// 1. 将清理缓存按钮改为 AJAX 触发
content = content.replace(
  /<a class="top_nav_right"\s+x_href="\{fun U\('index\/cleanCache'\)\}">[\s\S]*?<\/a>/,
  '<a href="javascript:;" id="btn-top-cleancache" title="{fun JZLANG(\'一键清理系统缓存与内存快照\')}"><i class="layui-icon layui-icon-refresh-3 jzicon"></i>{fun JZLANG(\'清理缓存\')}</a>'
);

// 2. 注入 AJAX 清理脚本
if (!content.includes('btn-top-cleancache')) {
  console.error('Failed to replace clean cache button');
  process.exit(1);
}

if (!content.includes('Index/cleanCache')) {
  const script = `
<script>
$(document).ready(function(){
  $('#btn-top-cleancache').on('click', function(e){
    e.preventDefault();
    var idx = layer.load(2, { shade: [0.1, '#fff'] });
    $.ajax({
      url: "{fun U('Index/cleanCache')}",
      type: 'GET',
      dataType: 'json',
      success: function(res){
        layer.close(idx);
        if (res && (res.code === 0 || res.status === 1)) {
          layer.msg(res.msg || "{fun JZLANG('缓存清理成功！')}", { icon: 1, time: 1500 });
        } else {
          layer.msg((res && res.msg) || "{fun JZLANG('清理失败')}", { icon: 2 });
        }
      },
      error: function(){
        layer.close(idx);
        layer.msg("{fun JZLANG('网络异常')}", { icon: 2 });
      }
    });
  });
});
</script>
`;
  content = content.replace('{include="footer"}', '{include="footer"}\n' + script);
}

fs.writeFileSync(file, content, 'utf8');
console.log('Successfully updated index.html');
