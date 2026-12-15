/**
 * Word 图片转存(HTML5) 对话框逻辑
 * 依赖 dialogs/internal.js 提供的全局对象：dialog、editor、domUtils、utils、$G
 */
(function () {
    var STATUS = ['待选择文件', '已匹配，待上传', '上传中…', '已上传', '上传失败'];
    var items = [];       // {path, name, file, status, url, title, err}
    var uploading = false;

    // HTML 转义，防止文件名中的特殊字符注入对话框
    function escapeHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function basename(p) {
        try { p = decodeURIComponent(p || ''); } catch (e) { p = p || ''; }
        var i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
        return i >= 0 ? p.substring(i + 1) : p;
    }

    function dirname(p) {
        try { p = decodeURIComponent(p || ''); } catch (e) { p = p || ''; }
        var i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
        return i >= 0 ? p.substring(0, i + 1) : '';
    }

    function render() {
        var html = '';
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            html += '<tr><td style="width:32px;">' + (i + 1) + '</td><td>' + escapeHtml(it.name) + '</td>' +
                '<td style="width:150px;" class="st' + it.status + '">' + STATUS[it.status] +
                (it.status === 4 && it.err ? '（' + escapeHtml(it.err) + '）' : '') + '</td></tr>';
        }
        if (!items.length) {
            html = '<tr><td style="padding:20px;color:#999;">未检测到 Word 本地图片</td></tr>';
        }
        $G('imgList').innerHTML = html;
        $G('imgCount').innerHTML = items.length;
    }

    function refreshButtons() {
        var ready = 0;
        for (var i = 0; i < items.length; i++) {
            if (items[i].status === 1) ready++;
        }
        $G('uploadBtn').className = (ready > 0 && !uploading) ? 'btn' : 'btn gray disabled';
    }

    // 初始化/刷新：从编辑器读取待转存的 word 本地图片
    function init() {
        items = [];
        uploading = false;
        $G('msg').innerHTML = '';
        $G('fileInput').value = '';
        var paths = [];
        try { paths = editor.execCommand('wordimage') || []; } catch (e) {}
        for (var i = 0; i < paths.length; i++) {
            items.push({ path: paths[i], name: basename(paths[i]), file: null, status: 0, url: '', title: '', err: '' });
        }
        $G('localDir').value = items.length ? dirname(items[0].path) : '';
        render();
        refreshButtons();
    }
    window.initWordImageHtml5 = init;

    // 选择文件后按文件名匹配
    function onFilesSelected() {
        var files = $G('fileInput').files, matched = 0, ignored = 0;
        for (var f = 0; f < files.length; f++) {
            var file = files[f], hit = false;
            for (var i = 0; i < items.length; i++) {
                var it = items[i];
                if ((it.status === 0 || it.status === 4) &&
                    it.name.toLowerCase() === file.name.toLowerCase()) {
                    it.file = file;
                    it.status = 1;
                    it.err = '';
                    matched++;
                    hit = true;
                    break;
                }
            }
            if (!hit) ignored++;
        }
        var msg = '已匹配 ' + matched + ' 张';
        if (ignored) msg += '，忽略 ' + ignored + ' 个不匹配文件';
        if (!matched && files.length) msg += '（请确认选择的是 Word 临时目录中的图片）';
        $G('msg').innerHTML = msg;
        render();
        refreshButtons();
    }

    // 顺序上传所有已匹配的文件
    function uploadAll() {
        if (uploading) return;
        var queue = [];
        for (var i = 0; i < items.length; i++) {
            if (items[i].status === 1) queue.push(items[i]);
        }
        if (!queue.length) return;

        uploading = true;
        refreshButtons();
        $G('msg').innerHTML = '正在上传…';
        if (dialog.buttons && dialog.buttons[0]) dialog.buttons[0].setDisabled(true);

        var uploadUrl = editor.getActionUrl(editor.getOpt('imageActionName') || 'uploadimage');
        var fieldName = editor.getOpt('imageFieldName') || 'upfile';

        function next() {
            if (!queue.length) return done();
            var it = queue.shift();
            it.status = 2;
            render();

            var fd = new FormData();
            fd.append(fieldName, it.file, it.name);
            fd.append('pictitle', it.name);

            var xhr = new XMLHttpRequest();
            xhr.open('POST', uploadUrl, true);
            xhr.onload = function () {
                try {
                    var json = (typeof xhr.responseText === 'string') ? eval('(' + xhr.responseText + ')') : xhr.responseText;
                    if (json && json.state === 'SUCCESS') {
                        it.status = 3;
                        it.url = json.url;
                        it.title = json.title || it.name;
                    } else {
                        it.status = 4;
                        it.err = (json && json.state) ? json.state : '返回异常';
                    }
                } catch (e) {
                    it.status = 4;
                    it.err = '解析失败';
                }
                next();
            };
            xhr.onerror = function () {
                it.status = 4;
                it.err = '网络错误';
                next();
            };
            xhr.send(fd);
        }

        function done() {
            uploading = false;
            var ok = 0, fail = 0;
            for (var i = 0; i < items.length; i++) {
                if (items[i].status === 3) ok++;
                if (items[i].status === 4) fail++;
            }
            $G('msg').innerHTML = '上传完成：成功 ' + ok + ' 张' + (fail ? '，失败 ' + fail + ' 张（可重新选择后再次上传）' : '');
            render();
            refreshButtons();
            if (dialog.buttons && dialog.buttons[0]) dialog.buttons[0].setDisabled(false);
        }

        next();
    }

    // 确定：把已上传的图片替换进编辑器
    dialog.onok = function () {
        var uploaded = [];
        for (var i = 0; i < items.length; i++) {
            if (items[i].status === 3) uploaded.push(items[i]);
        }
        if (!uploaded.length) return;

        var urlPrefix = editor.getOpt('imageUrlPrefix') || '',
            images = domUtils.getElementsByTagName(editor.document, 'img');
        editor.fireEvent('saveScene');
        for (var j = 0, img; img = images[j++];) {
            var src = img.getAttribute('word_img');
            if (!src) continue;
            var nm = basename(src).toLowerCase();
            for (var k = 0, it; it = uploaded[k++];) {
                if (it.name.toLowerCase() === nm) {
                    img.src = urlPrefix + it.url;
                    img.setAttribute('_src', urlPrefix + it.url);
                    img.setAttribute('title', it.title || it.name);
                    domUtils.removeAttributes(img, ['word_img', 'style', 'width', 'height']);
                    editor.fireEvent('selectionchange');
                    // 通知宿主页面内容已变化（极致CMS 用 contentChange 同步隐藏 textarea）
                    editor.fireEvent('contentChange');
                    break;
                }
            }
        }
        editor.fireEvent('saveScene');
    };

    utils.domReady(function () {
        $G('pickBtn').onclick = function () {
            $G('fileInput').click();
        };
        $G('fileInput').onchange = onFilesSelected;
        $G('uploadBtn').onclick = function () {
            if (this.className.indexOf('disabled') === -1) uploadAll();
        };
        init();
    });
})();
