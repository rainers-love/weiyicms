/**
 * Word 导入（.docx）- 依赖 mammoth.browser.min.js
 * 点击工具栏按钮 -> 选择 .docx 文件 -> 浏览器端解析为 HTML
 * -> 文档内嵌图片逐张上传到服务器（复用 uploadimage 接口）
 * -> 转换后的 HTML 经过编辑器白名单过滤后插入光标处。
 * 仅支持 .docx（Office Open XML），不支持老版二进制 .doc。
 */
(function () {
    // 与 wordimage 相同的 word 图标
    var cssText = '.edui-default .edui-for-wordimport .edui-icon{background-position:-660px -40px;}';
    var style = document.createElement('style');
    style.type = 'text/css';
    style.appendChild(document.createTextNode(cssText));
    (document.head || document.getElementsByTagName('head')[0]).appendChild(style);

    // index=2：按钮插到工具栏第 3 个位置（「图库」「转存」之后），
    // 不传 index 会追加到工具栏最末尾，难以发现
    UE.registerUI('wordimport', function (editor, uiName) {
        var title = (editor.options.labelMap && editor.options.labelMap[uiName]) || 'Word导入';
        var importing = false;
        var imgSeq = 0;

        // 隐藏文件选择框
        var input = document.createElement('input');
        input.type = 'file';
        input.accept = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        input.style.display = 'none';
        document.body.appendChild(input);

        function toast(msg, time) {
            try {
                editor.fireEvent('showmessage', { content: msg, timeout: time || 3000 });
            } catch (e) {}
        }

        function b64toBlob(b64, contentType) {
            var bin = atob(b64), len = bin.length, arr = new Uint8Array(len);
            for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
            return new Blob([arr], { type: contentType || 'image/png' });
        }

        function uploadBlob(blob, filename) {
            var uploadUrl = editor.getActionUrl(editor.getOpt('imageActionName') || 'uploadimage');
            var fieldName = editor.getOpt('imageFieldName') || 'upfile';
            var urlPrefix = editor.getOpt('imageUrlPrefix') || '';
            var fd = new FormData();
            fd.append(fieldName, blob, filename);
            fd.append('pictitle', filename);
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

        function doImport(file) {
            if (!/\.docx$/i.test(file.name)) {
                alert('仅支持 .docx 格式（Word 2007 及以上）。\n老版 .doc 请先在 Word 中另存为 .docx 后再导入。');
                return;
            }
            if (typeof mammoth === 'undefined') {
                alert('mammoth.js 未加载，无法解析 Word 文档。');
                return;
            }
            importing = true;
            toast('正在解析 Word 文档，图片会自动上传…', 60000);

            var reader = new FileReader();
            reader.onload = function () {
                var arrayBuffer = reader.result;
                var options = {
                    // 内嵌图片：转 Blob -> 上传服务器 -> 返回服务器地址
                    convertImage: mammoth.images.imgElement(function (image) {
                        return image.read('base64').then(function (b64) {
                            var ext = (image.contentType || 'image/png').split('/')[1] || 'png';
                            ext = ext.replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '') || 'png';
                            var filename = 'word_' + (+new Date()) + '_' + (++imgSeq) + '.' + ext;
                            return uploadBlob(b64toBlob(b64, image.contentType), filename)
                                .then(function (url) { return { src: url }; })
                                .catch(function (err) {
                                    // 单张失败不阻断整篇导入，保留空 src 由过滤规则清理
                                    if (window.console) console.warn('图片上传失败:', err);
                                    return {};
                                });
                        });
                    })
                };
                mammoth.convertToHtml({ arrayBuffer: arrayBuffer }, options)
                    .then(function (result) {
                        var html = result.value || '';
                        if (!html.replace(/<[^>]+>|\s|&nbsp;/g, '')) {
                            alert('未能从该文档解析出有效内容。');
                            return;
                        }
                        editor.focus();
                        // inserthtml 会经过 xssFilterRules 白名单过滤，保证入库内容干净
                        editor.execCommand('inserthtml', html);
                        var warns = (result.messages || []).length;
                        toast('Word 导入完成' + (warns ? '（' + warns + ' 条格式警告已忽略）' : ''), 3000);
                    })
                    .catch(function (err) {
                        if (window.console) console.error(err);
                        alert('Word 解析失败：' + (err && err.message ? err.message : '文件可能已损坏或不是有效的 docx'));
                    })
                    .then(function () {
                        importing = false;
                    });
            };
            reader.onerror = function () {
                importing = false;
                alert('文件读取失败，请重试。');
            };
            reader.readAsArrayBuffer(file);
        }

        input.onchange = function () {
            if (importing) { input.value = ''; return; }
            var file = input.files && input.files[0];
            if (file) doImport(file);
            input.value = '';
        };

        var btn = new UE.ui.Button({
            className: 'edui-for-wordimport',
            title: title,
            theme: editor.options.theme,
            onclick: function () {
                if (importing) { toast('正在导入中，请稍候…'); return; }
                input.click();
            }
        });
        return btn;
    }, 2);
})();
