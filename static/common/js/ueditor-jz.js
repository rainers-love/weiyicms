/*!
 * 极致CMS —— 百度 UEditor (UEditor 1.4.3) 集成封装
 *
 * 相比原 wangEditor 方案的变化：
 * 1. 使用百度官方 UEditor，前端不再自研上传逻辑 —— 改为标准 UEditor 协议
 *    （serverUrl 指向项目内置的 app 下的 UploadsController.php，
 *      该控制器已实现 config/uploadimage/uploadscrawl/uploadvideo/uploadfile/
 *      catchimage/listimage/listfile 全部 action）
 * 2. 保留项目自定义的「本地图库」功能（UEditor 原生没有），
 *    以自定义按钮 jzgallery 的形式挂到工具栏
 * 3. 内容同步改为监听 UEditor 的 contentChange 事件写回隐藏 textarea
 *
 * 用法：
 *   JzUEditor.create('#editor_xxx', {
 *     initialContent: '...',
 *     serverUrl: '/index.php/admins/uploads/index',
 *     galleryUrl: '/index.php/admins/sys/pictures'
 *   });
 */
(function (window, document) {
	'use strict';

	var JzUEditor = {
		/** 已创建的编辑器实例，按容器 id 索引 */
		_instances: {},

		/**
		 * 创建编辑器
		 * @param {string} containerId 编辑器容器元素 id
		 * @param {object} opt {
		 *     initialContent: 初始 HTML,
		 *     serverUrl:      服务端接口地址（后台/前台不同）,
		 *     galleryUrl:     本地图库列表接口地址,
		 *     width/height:   编辑器尺寸,
		 *     placeholder:    占位提示
		 *   }
		 */
		create: function (containerId, opt) {
			opt = opt || {};
			if (!window.UE) {
				console.error('[JzUEditor] UEditor 核心未加载，请检查 ueditor.all.min.js');
				return null;
			}
			if (this._instances[containerId]) {
				try { this._instances[containerId].destroy(); } catch (e) {}
				this._instances[containerId] = null;
			}

			// 服务端地址：实例级优先，其次全局
			if (opt.serverUrl) {
				window.UEDITOR_CONFIG.serverUrl = opt.serverUrl;
			}

			var self = this;

			var editor = new window.UE.getEditor(containerId, {
				initialContent: opt.initialContent || '',
				placeholder: opt.placeholder || '请输入内容...',
				wordImageUrl: '',
				allowDivTransToP: true,
				autoupdate: false,
				charset: 'utf-8',
				elementPathEnabled: false,
				wordCount: true,
				maximumWords: 200000,
				wordOverflow: 'allow',
				autoHeightEnabled: false,
				height: opt.height || 350,
				width: opt.width || '100%',
				// 安全：禁止脚本执行。
				// UEditor 的 XSS 过滤器（xssFilterRules / inputXssFilter）会剥离
				// <script>、on* 事件属性、javascript: 伪协议等，
				// 但 allowScripts=1 会让这些危险内容原样保留，
				// 形成「存储型 XSS」——管理员在后台编辑的内容会在前台访客浏览器里执行。
				// 后台编辑器无需执行脚本，必须关闭。
				allowScripts: 0,
				// 强制开启 XSS 过滤（输入 + 输出）
				xssFilterRules: true,
				inputXssFilter: true,
				// 移除 UEditor 默认的 iframe 过滤器（保持与原 wangEditor 输出一致的宽松度），
				// 但仍保留 XSS 过滤，避免脚本注入
				// 自定义按钮：本地图库
				toolbars: (window.UEDITOR_CONFIG.toolbars || []).map(function (row) {
					return row.map(function (item) {
						return item === 'jzgallery' ? 'jzgallery' : item;
					});
				})
			});

			this._instances[containerId] = editor;

			// 注入自定义按钮
			this._registerGalleryButton(editor, opt);

			// 内容变化时写回隐藏 textarea
			if (opt.textareaId) {
				var ta = document.getElementById(opt.textareaId);
				if (ta) {
					editor.addListener('contentChange', function () {
						ta.value = self._getContentSafe(editor);
					});
				}
			}

			// 就绪后同步一次初始内容
			editor.addListener('ready', function () {
				self._instances[containerId] = editor;
				// Word 图片转存（HTML5 版）：粘贴 Word 内容时把图片转存到服务器
				self._setupPasteTransfer(editor, opt);
				if (opt.onReady) opt.onReady(editor);
			});

			return editor;
		},

		/**
		 * 安全取内容
		 *
		 * UEditor 的 hasContents() 只认识它 dtd 里的标签（img/br/p...），
		 * 不认识 <audio>/<video> 等新标签 —— 只含这些标签的文档
		 * 会被判为「空文档」，getContent() 直接返回空串，
		 * 导致音频/视频明明插入了、正文存库却是空的。
		 * 这里传自定义判定函数：body 有任何非空白内容即视为非空。
		 */
		_getContentSafe: function (editor) {
			try {
				return editor.getContent(null, function () {
					return editor.body && editor.body.innerHTML.replace(/\s|&nbsp;/g, '') !== '';
				});
			} catch (e) {
				return editor.getContent();
			}
		},

		/**
		 * Word 图片转存 —— HTML5 版
		 *
		 * 背景：UEditor 1.4.3 原生的 wordimage 对话框依赖 Flash
		 * （tangram.js + fClipboard_ueditor.swf），Flash 退役后功能失效。
		 * 本实现不依赖 Flash：
		 *   现代浏览器从 Word/WPS 粘贴内容时，图片以 base64 data URI
		 *   形式出现在编辑器里（file:/// 引用也会被浏览器转成 base64）。
		 *   只需在粘贴完成后扫描这些 img，把 base64 内容 POST 到
		 *   UEditor 协议的 uploadscrawl 接口（后端现成、带图片真实性校验），
		 *   拿到服务器地址后替换 img.src —— 效果与原 wordimage 一致。
		 */
		_setupPasteTransfer: function (editor, opt) {
			var self = this;
			editor.addListener('afterpaste', function () {
				self._transferPasteImages(editor);
			});
		},

		/**
		 * 扫描编辑器里的 base64 图片并逐个转存
		 *
		 * 串行上传（避免 Word 里几十张图同时并发把后端压垮）；
		 * 全部完成后手动 fireEvent('contentChange') 同步隐藏 textarea
		 * （直接改 img.src 不会触发 UEditor 的 contentChange 事件）。
		 */
		_transferPasteImages: function (editor) {
			var self = this;
			var serverUrl = (editor.options && editor.options.serverUrl)
				|| (window.UEDITOR_CONFIG && window.UEDITOR_CONFIG.serverUrl) || '';
			if (!serverUrl) return;

			var doc = editor.document;
			if (!doc || !doc.querySelectorAll) return;

			var imgs = doc.querySelectorAll('img[src^="data:image"]');
			if (!imgs.length) return;

			var list = Array.prototype.slice.call(imgs);
			var ok = 0, fail = 0;
			var tip = this._showPasteTip(editor, '正在转存 Word 图片 0/' + list.length + ' …');

			function next(i) {
				if (i >= list.length) {
					var msg = '图片转存完成：成功 ' + ok + ' 张'
						+ (fail ? '，失败 ' + fail + ' 张（可重新粘贴）' : '');
					setTimeout(function () { self._hidePasteTip(editor, tip); }, 2500);
					try { editor.fireEvent('contentChange'); } catch (e) {}
					return;
				}
				var img = list[i];
				var src = String(img.getAttribute('src') || '');
				var m = src.match(/^data:image\/([a-z0-9.+-]+);base64,(.+)$/i);
				if (!m) { fail++; return next(i + 1); }

				// 体积预检：base64 长度超过 ~6.8MB（原文件约 5MB）直接放弃，
				// 后端 scrawlMaxSize 与 PHP post_max_size 都容不下
				if (m[2].length > 5 * 1024 * 1024 * 1.37) {
					fail++;
					img.setAttribute('data-jz-transfer', 'failed');
					return next(i + 1);
				}

				var xhr = new XMLHttpRequest();
				xhr.open('POST', serverUrl + '?action=uploadscrawl', true);
				xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
				xhr.withCredentials = true;
				xhr.onreadystatechange = function () {
					if (xhr.readyState !== 4) return;
					var res = null;
					try { res = JSON.parse(xhr.responseText); } catch (e) {}
					if (res && res.state === 'SUCCESS' && res.url) {
						img.setAttribute('src', res.url);
						// 必须同步 _src：UEditor 的 inputRule 给粘贴图设置了 _src=data:...，
						// outputRule 序列化时会用 _src 覆盖 src —— 不同步的话
						// 编辑器里看着已转存，getContent() 写回 textarea 又变回 base64
						img.setAttribute('_src', res.url);
						img.removeAttribute('word_img');
						img.removeAttribute('data-jz-transfer');
						ok++;
					} else {
						fail++;
						img.setAttribute('data-jz-transfer', 'failed');
					}
					self._showPasteTip(editor, '正在转存 Word 图片 ' + (i + 1) + '/' + list.length + ' …');
					next(i + 1);
				};
				xhr.send('upfile=' + encodeURIComponent(m[2]));
			}
			next(0);
		},

		/**
		 * 编辑器顶部的转存进度浮层（不依赖 layui，通用组件自带）
		 */
		_showPasteTip: function (editor, text) {
			var cont = editor.container;
			if (!cont) return null;
			var tip = cont.querySelector('.jz-paste-tip');
			if (!tip) {
				tip = document.createElement('div');
				tip.className = 'jz-paste-tip';
				tip.style.cssText = 'position:absolute;top:4px;left:50%;transform:translateX(-50%);'
					+ 'z-index:9999;background:rgba(0,0,0,.7);color:#fff;font-size:12px;'
					+ 'padding:5px 14px;border-radius:14px;pointer-events:none;transition:opacity .3s;';
				cont.style.position = cont.style.position || 'relative';
				cont.appendChild(tip);
			}
			tip.textContent = text;
			tip.style.opacity = '1';
			tip.style.display = 'block';
			return tip;
		},

		_hidePasteTip: function (editor, tip) {
			if (!tip) {
				var cont = editor.container;
				tip = cont && cont.querySelector('.jz-paste-tip');
			}
			if (!tip) return;
			tip.style.opacity = '0';
			setTimeout(function () { if (tip.parentNode) tip.style.display = 'none'; }, 350);
		},

		/**
		 * 注册「本地图库」自定义按钮
		 *
		 * UEditor 1.4.3 的自定义按钮签名是：
		 *   UE.registerUI(name, execFn, index, id)
		 * execFn 内部 this 指向编辑器实例，参数为 (editor, name)，
		 * 且**必须返回一个按钮对象**（不是普通 DOM）——
		 * 工具栏会调用它的 getHtmlTpl() / renderHtml() / postRender()。
		 *
		 * 正确做法是继承 baidu.editor.ui.Button 基类。
		 */
		_registerGalleryButton: function (editor, opt) {
			if (!window.UE || !window.UE.registerUI) return;
			if (!window.baidu || !window.baidu.editor || !window.baidu.editor.ui) return;
			var self = this;
			var galleryUrl = opt.galleryUrl || '';
			var btnId = opt.instanceId || ('jzgallery-' + Math.random().toString(36).slice(2, 8));

			window.UE.registerUI('jzgallery', function (ed, name) {
				// 继承 UEditor 按钮基类
				var Btn = window.baidu.editor.ui.Button;
				if (!Btn) return null;
				// cssRules 会被 UEditor 编译成
				//   .edui-for-jzgallery .edui-icon{background-position:...}
				// 从而复用雪碧图里的「图片相册」图标。
				// （UEditor 的图标是雪碧图 + background-position，不是独立类名，
				//   所以不能靠替换 className 来换图标。）
				var btn = new Btn({
					name: 'jzgallery',
					title: '本地图库',
					label: '图库',
					showIcon: true,
					showText: true,
					className: 'edui-for-jzgallery',
					cssRules: 'background-position:-726px -77px;'
				});

				// 点击打开图库
				btn.addListener('click', function () {
					self.openGallery(ed, galleryUrl);
				});

				return btn;
			}, 0, btnId);
		},

		/**
		 * 打开本地图库弹窗
		 */
		openGallery: function (editor, galleryUrl) {
			var self = this;
			var modalId = 'jz-gallery-modal';
			var listId = 'jz-gallery-list';
			var infoId = 'jz-gallery-info';

			// 已存在则复用
			var modal = document.getElementById(modalId);
			if (!modal) {
				modal = document.createElement('div');
				modal.id = modalId;
				modal.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;bottom:0;' +
					'background:rgba(0,0,0,.55);z-index:99999;';
				modal.innerHTML =
					'<div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);' +
					'width:min(1000px,92vw);height:min(78vh,760px);background:#fff;border-radius:8px;' +
					'display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.4)">' +
					'<div style="padding:16px 20px;border-bottom:1px solid #eee;display:flex;' +
					'justify-content:space-between;align-items:center">' +
					'<h3 style="margin:0;font-size:16px;font-weight:600">本地图库</h3>' +
					'<button id="jz-gallery-close" type="button" style="padding:6px 16px;background:#f0f0f0;' +
					'border:none;border-radius:4px;cursor:pointer;color:#666">关闭</button></div>' +
					'<div id="' + listId + '" style="padding:16px 20px;flex:1;overflow-y:auto;' +
					'display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;align-content:start"></div>' +
					'<div style="padding:12px 20px;border-top:1px solid #eee;display:flex;' +
					'justify-content:space-between;align-items:center">' +
					'<div id="' + infoId + '" style="color:#666;font-size:13px">加载中...</div>' +
					'<div style="display:flex;gap:10px;align-items:center">' +
					'<button id="jz-gallery-prev" type="button" style="padding:6px 15px;background:#f0f0f0;' +
					'border:none;border-radius:4px;cursor:pointer;color:#666">上一页</button>' +
					'<button id="jz-gallery-next" type="button" style="padding:6px 15px;background:#f0f0f0;' +
					'border:none;border-radius:4px;cursor:pointer;color:#666">下一页</button>' +
					'<button id="jz-gallery-insert" type="button" style="padding:7px 20px;background:#1890ff;' +
					'color:#fff;border:none;border-radius:4px;cursor:pointer">插入选中图片</button>' +
					'</div></div></div>';
				document.body.appendChild(modal);

				document.getElementById('jz-gallery-close').onclick = function () {
					modal.style.display = 'none';
				};
				modal.addEventListener('click', function (e) {
					if (e.target === modal) modal.style.display = 'none';
				});
			}

			var page = 1;
			var pageSize = 20;
			var total = 0;
			var selected = [];

			// 列表容器引用。
			// 注意：必须提到 openGallery 的作用域 —— 之前它声明在 load() 内部，
			// 而「插入选中图片」的 onclick 处理器在 openGallery 作用域，
			// 引用 list 时会抛 ReferenceError: list is not defined，
			// 导致点「插入选中图片」毫无反应。
			var list = document.getElementById(listId);

			// 加载图片
			function load() {
				list = document.getElementById(listId) || list;
				list.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;color:#999">加载中...</div>';
				$.ajax({
					url: galleryUrl,
					type: 'GET',
					dataType: 'json',
					data: { ajax: 1, page: page, pageSize: pageSize },
					success: function (res) {
						selected = [];
						var items = [];
						if (res && res.code === 0 && res.data) {
							items = res.data;
							total = res.count || res.total || items.length;
						}
						if (!items.length) {
							list.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;color:#999">' +
								'暂无图片，请先上传</div>';
						} else {
							var html = '';
							for (var i = 0; i < items.length; i++) {
								var it = items[i];
								// 后端 Sys/pictures 返回的字段是 litpic（图片路径），
								// 同时兼容 url/path/src 等其他命名。
								var url = it.litpic || it.url || it.path || it.src || '';
								url = JzUEditor.normalizeUrl(url);
								if (!url) continue;
							// 缩略图统一 120x120 的方格，用 contain 而不是 cover：
							// cover 会把小尺寸图（如 1x1 占位图）拉伸铺满整个格子，
							// 看起来就是一块纯色，用户会误以为图库坏了。
							// contain 保持原始比例，小图就显示为小图。
							html += '<div class="jz-gallery-item" data-url="' + url + '" ' +
								'title="' + url + '" ' +
								'style="border:2px solid #eee;border-radius:6px;overflow:hidden;cursor:pointer;' +
								'background:#fafafa;position:relative;' +
								'transition:border-color .15s,transform .15s">' +
								'<img src="' + url + '" ' +
								'style="width:100%;height:120px;object-fit:contain;display:block;background:#fafafa" ' +
								'onerror="this.style.visibility=\'hidden\'" ' +
								'onload="this.style.visibility=\'visible\'">' +
								'</div>';
							}
							list.innerHTML = html;
							// 绑定选中
							var nodes = list.querySelectorAll('.jz-gallery-item');
							for (var k = 0; k < nodes.length; k++) {
								(function (node) {
									node.onclick = function () {
										if (node.classList.contains('selected')) {
											node.classList.remove('selected');
											node.style.borderColor = '#eee';
										} else {
											node.classList.add('selected');
											node.style.borderColor = '#1890ff';
										}
										selected = list.querySelectorAll('.jz-gallery-item.selected');
									};
								})(nodes[k]);
							}
						}
						// 页数按「实际取回的条数」算。
						// 后端 Page 默认每页 10 条，pageSize 也不一定被采纳，
						// 若固定用 pageSize 算会算出错误的总页数
						// （比如 34 张 / 20 = 2 页，但实际每页只有 10 条 → 4 页）。
						var perPage = items.length > 0 ? items.length : pageSize;
						var pages = Math.max(1, Math.ceil(total / perPage));
						document.getElementById(infoId).textContent =
							'第 ' + page + ' / ' + pages + ' 页（共 ' + total + ' 张）';
					},
					error: function () {
						document.getElementById(listId).innerHTML =
							'<div style="grid-column:1/-1;text-align:center;padding:40px;color:#f5222d">加载失败</div>';
					}
				});
			}

			document.getElementById('jz-gallery-prev').onclick = function () {
				if (page > 1) { page--; load(); }
			};
			document.getElementById('jz-gallery-next').onclick = function () {
				// 越界保护：已到最后一页就不再前进
				var pages = Math.max(1, Math.ceil(total / (pageSize || 1)));
				if (page >= pages) return;
				page++; load();
			};
			document.getElementById('jz-gallery-insert').onclick = function () {
				var sel = list.querySelectorAll('.jz-gallery-item.selected');
				if (!sel.length) {
					alert('请先选择图片');
					return;
				}
				for (var i = 0; i < sel.length; i++) {
					// UEditor 1.4.3 没有 editor.insertHtml() 方法，
					// 插入 HTML 的正确方式是 execCommand('insertHtml', html)。
					editor.execCommand('insertHtml',
						'<img src="' + sel[i].getAttribute('data-url') + '" alt="" style="max-width:100%" />');
				}
				modal.style.display = 'none';
			};

			modal.style.display = 'block';
			load();
		},

		/**
		 * URL 归一化 —— 把后端返回的各种形式统一成可直接用于 src 的绝对路径
		 *
		 * 后端 Sys/pictures 返回的 litpic 形如：
		 *   /static/upload/2026/10/22/a.jpg   （站点绝对路径）
		 *   static/upload/.../a.jpg           （相对路径，缺前导斜杠）
		 *   http://cdn.example.com/a.jpg      （外链）
		 *
		 * 若不处理，第 2 种会被浏览器按当前页面路径解析成
		 * 「/index.php/admins/article/xxx」这种错误地址。
		 */
		normalizeUrl: function (url) {
			if (!url) return '';
			url = String(url).trim();
			if (url === '') return '';
			// 已是完整外链或 data:
			if (/^(https?:)?\/\//i.test(url) || /^data:/i.test(url)) {
				return url;
			}
			// 补前导斜杠，变成站点绝对路径
			if (url.charAt(0) !== '/') {
				url = '/' + url;
			}
			return url;
		},

		/**
		 * 取编辑器内容
		 */
		getContent: function (containerId) {
			var ed = this._instances[containerId];
			return ed ? ed.getContent() : '';
		},

		/**
		 * 取纯文本
		 */
		getText: function (containerId) {
			var ed = this._instances[containerId];
			return ed ? ed.getContent() : '';
		},

		/**
		 * 设置内容
		 */
		setContent: function (containerId, html) {
			var ed = this._instances[containerId];
			if (ed) ed.setContent(html || '');
		},

		/**
		 * 销毁
		 */
		destroy: function (containerId) {
			var ed = this._instances[containerId];
			if (ed) {
				try { ed.destroy(); } catch (e) {}
				delete this._instances[containerId];
			}
		}
	};

	window.JzUEditor = JzUEditor;

})(window, document);
