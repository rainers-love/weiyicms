/**
 * 音频上传（HTML5）—— 富文本插入本地音频文件
 *
 * 点击工具栏「音频」按钮选择音频文件（mp3/wav/ogg/m4a/mid），
 * 上传到服务器（复用 UEditor 协议的 uploadvideo 通道，
 * 后端 videoAllowFiles 已含音频格式），成功后插入 HTML5 <audio>。
 *
 * 用 <audio controls> 而非 UEditor 原生音乐插件（原插件依赖
 * 已下线的百度音乐 API 与 Flash，已改造为直链模式，本按钮补上本地上传）。
 */
(function () {
    var cssText =
        '.edui-default .edui-for-jzaudio .edui-icon{background-position:-480px -40px;}';
    var style = document.createElement('style');
    style.type = 'text/css';
    style.appendChild(document.createTextNode(cssText));
    (document.head || document.getElementsByTagName('head')[0]).appendChild(style);

    var ACCEPT = '.mp3,.wav,.ogg,.m4a,.mid,.aac,audio/*';

    UE.registerUI('jzaudio', function (editor, uiName) {
        var uploading = false;
        var imgSeq = 0;

        // 隐藏文件选择框
        var input = document.createElement('input');
        input.type = 'file';
        input.accept = ACCEPT;
        input.style.display = 'none';
        document.body.appendChild(input);

        function toast(msg, time) {
            try {
                editor.fireEvent('showmessage', { content: msg, timeout: time || 3000 });
            } catch (e) {}
        }

        // 复用 UEditor 协议的 uploadvideo 通道（videoAllowFiles 含音频格式）
        function uploadFile(file) {
            var uploadUrl = editor.getActionUrl(editor.getOpt('videoActionName') || 'uploadvideo');
            var fieldName = editor.getOpt('videoFieldName') || 'upfile';
            var urlPrefix = editor.getOpt('imageUrlPrefix') || '';
            var fd = new FormData();
            fd.append(fieldName, file, file.name);
            return new Promise(function (resolve, reject) {
                var xhr = new XMLHttpRequest();
                xhr.open('POST', uploadUrl, true);
                xhr.onload = function () {
                    try {
                        var json = eval('(' + xhr.responseText + ')');
                        if (json && json.state === 'SUCCESS') {
                            resolve(urlPrefix + json.url);
                        } else {
                            reject(new Error((json && json.state) || '上传失败'));
                        }
                    } catch (e) {
                        reject(new Error('上传返回解析失败'));
                    }
                };
                xhr.onerror = function () { reject(new Error('网络错误')); };
                xhr.send(fd);
            });
        }

        function extOf(name) {
            var m = /\.([a-z0-9]+)$/i.exec(name || '');
            return m ? m[1].toLowerCase() : 'mp3';
        }

        function doUpload(file) {
            if (uploading) return;
            // 前端格式预检（与后端 videoAllowFiles 对齐）
            if (!/\.(mp3|wav|ogg|m4a|mid|aac)$/i.test(file.name)) {
                alert('仅支持 mp3 / wav / ogg / m4a / mid / aac 格式的音频文件。');
                return;
            }
            uploading = true;
            toast('正在上传音频…', 60000);

            uploadFile(file).then(function (url) {
                editor.focus();
                // 文件选择框弹出会丢失编辑器内的选区（Range），
                // 无有效选区时 insertHtml 会静默失败 —— 先把光标定位到正文末尾
                try {
                    var range = editor.selection.getRange();
                    // selectNodeContents（不是 selectNode）：后者会把范围定位到
                    // body 节点之外，insertHtml 时抛 HierarchyRequestError
                    range.selectNodeContents(editor.body).collapse(false).select(true);
                } catch (e) {}
                // HTML5 <audio> 控件：宽度 100% 自适应编辑器与前台
                // src 属性值做 HTML 转义，防文件名特殊字符注入
                var safe = String(url).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
                // 注意结尾的 &nbsp; 段落：UEditor 的 hasContents() 不把
                // <audio> 识别为内容（dtd 里没有该标签），只含 audio 的文档
                // 会被判为空文档，getContent() 返回空串 → 正文存库丢失。
                // 附带一个含 &nbsp; 的段落让 hasContents 为 true。
                editor.execCommand('insertHtml',
                    '<audio controls preload="none" src="' + safe + '" '
                    + 'style="width:100%"></audio><p>&nbsp;</p>');
                // 手动触发内容变化：宿主页面靠 contentChange 把 HTML 同步到隐藏 textarea
                try { editor.fireEvent('contentChange'); } catch (e) {}
                toast('音频上传完成', 3000);
            }).catch(function (err) {
                if (window.console) console.warn(err);
                alert('音频上传失败：' + (err && err.message ? err.message : '未知错误'));
            }).then(function () {
                uploading = false;
            });
        }

        input.onchange = function () {
            var file = input.files && input.files[0];
            if (file) doUpload(file);
            input.value = '';
        };

        var btn = new UE.ui.Button({
            className: 'edui-for-jzaudio',
            title: '音频上传',
            label: '音频',
            showText: true,
            theme: editor.options.theme,
            onclick: function () {
                if (uploading) { toast('正在上传中，请稍候…'); return; }
                input.click();
            }
        });
        return btn;
    }, 3);
})();
