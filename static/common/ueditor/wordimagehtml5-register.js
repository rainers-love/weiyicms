/**
 * Word 图片转存 - HTML5 版（不依赖 Flash）
 * 与原 wordimage（Flash 版）并存：
 * 粘贴 Word 内容后，自动列出待转存的本地图片，
 * 用户通过文件选择器批量选中对应图片，按文件名自动匹配并上传到服务器，最后替换占位图。
 * 通过 UE.registerUI 注册，按钮自动追加到工具栏末尾，无需修改工具栏配置。
 */
(function () {
    // 与 wordimage 相同的工具栏图标（sprites 中 -660px -40px 位置的 word 图标）+ 对话框尺寸
    var cssText =
        '.edui-default .edui-for-wordimagehtml5 .edui-icon{background-position:-660px -40px;}' +
        '.edui-default .edui-for-wordimagehtml5 .edui-dialog-content{width:640px;height:430px;overflow:hidden;}';
    var style = document.createElement('style');
    style.type = 'text/css';
    style.appendChild(document.createTextNode(cssText));
    (document.head || document.getElementsByTagName('head')[0]).appendChild(style);

    // index=1：按钮插到工具栏第 2 个位置（紧跟「图库」按钮），
    // 不传 index 会被追加到工具栏最末尾，用户很难发现
    UE.registerUI('wordimagehtml5', function (editor, uiName) {
        var title = (editor.options.labelMap && editor.options.labelMap[uiName]) || '图片转存(HTML5)';

        var dialog = new UE.ui.Dialog({
            iframeUrl: editor.ui.mapUrl('~/dialogs/wordimagehtml5/wordimagehtml5.html'),
            editor: editor,
            className: 'edui-for-wordimagehtml5',
            title: title,
            closeDialog: editor.getLang('closeDialog'),
            buttons: [
                {
                    className: 'edui-okbutton',
                    label: editor.getLang('ok'),
                    editor: editor,
                    onclick: function () { dialog.close(true); }
                },
                {
                    className: 'edui-cancelbutton',
                    label: editor.getLang('cancel'),
                    editor: editor,
                    onclick: function () { dialog.close(false); }
                }
            ]
        });
        editor.ui._dialogs[uiName + 'Dialog'] = dialog;

        var btn = new UE.ui.Button({
            className: 'edui-for-wordimagehtml5',
            title: title,
            label: '转存',
            showText: true,
            theme: editor.options.theme,
            onclick: function () {
                var images = [];
                try { images = editor.execCommand('wordimage') || []; } catch (e) {}
                if (images.length) {
                    dialog.render();
                    dialog.open();
                    // iframe 可能已被缓存，主动通知对话框刷新列表
                    setTimeout(function () {
                        try {
                            var iframe = dialog.getDom('iframe');
                            if (iframe && iframe.contentWindow && iframe.contentWindow.initWordImageHtml5) {
                                iframe.contentWindow.initWordImageHtml5();
                            }
                        } catch (e) {}
                    }, 300);
                } else {
                    alert('未检测到需要转存的 Word 本地图片。\n\n使用方法：从 Word 复制带图片的内容并粘贴到编辑器中，图片会显示为占位图，再点击本按钮进行转存。');
                }
            }
        });

        // 与原 wordimage 共用状态检测：有 Word 本地图片时点亮，否则置灰
        editor.addListener('selectionchange', function () {
            if (btn.getDom()) {
                var state = -1;
                try { state = editor.queryCommandState('wordimage'); } catch (e) {}
                btn.setDisabled(state == -1);
                btn.setChecked(state);
            }
        });

        return btn;
    }, 1);
})();
