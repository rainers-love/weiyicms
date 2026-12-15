/*!
 * UEditor 无 Flash 化加固补丁
 *
 * 背景：UEditor 1.4.3 成型于 Flash 时代，多处功能依赖 Flash：
 *   1. webuploader   —— 上传组件，Runtime.orders = 'html5,flash'，HTML5 失败回退 Flash
 *   2. video-js      —— 视频播放器，techOrder = ['html5','flash']，还会从 CDN 拉 swf
 *   3. ZeroClipboard —— 靠 Flash 实现「复制到剪贴板」
 *   4. wordimage     —— 文字转图片，用 fClipboard_ueditor.swf / imageUploader.swf
 *   5. dialogs/music —— 音乐播放器引用 swf
 *   6. dialogs/image|video|attachment —— 上传时传入 swf 路径
 *
 * Flash 已被所有主流浏览器彻底移除（2020 年底 Flash EOL），
 * 这些回退路径不但无用，还是实打实的攻击面：
 *   - SWF 可执行 ActionScript，能发起跨域请求、探测浏览器环境
 *   - video.js 默认从 vjs.zencdn.net 拉取 swf —— 第三方资源依赖 + 供应链风险
 *   - 保留 swf 意味着服务器还接受 .swf 上传
 *
 * 本脚本把所有 Flash 依赖改为纯 HTML5 实现，且不引入任何新依赖。
 */
(function (window, document) {
	'use strict';

	// ================================================================
	// 1. webuploader —— 强制 HTML5 单通道，去掉 Flash 回退
	// ================================================================
	function patchWebUploader() {
		if (!window.WebUploader) return false;
		// Runtime.orders 决定按什么顺序尝试上传通道。
		// 置为 'html5' 后，HTML5 不可用时直接报错而不是加载 Flash。
		if (window.WebUploader.Runtime) {
			window.WebUploader.Runtime.orders = 'html5';
		}
		// Html5Only 的实现里没有 Flash 相关代码，直接标记一下便于排查
		window.WebUploader.__jzNoFlash = true;
		return true;
	}

	// ================================================================
	// 2. video.js —— 强制 HTML5，禁止从 CDN 拉取 swf
	// ================================================================
	function patchVideoJs() {
		if (!window.videojs) return false;
		try {
			// techOrder 只保留 html5 —— 播放器不会再去实例化 Flash  tech
			if (window.videojs.options) {
				window.videojs.options.techOrder = ['html5'];
			}
			// flash.swf 的地址即使不用也置空，避免任何 CDN 请求
			if (window.videojs.options && window.videojs.options.flash) {
				window.videojs.options.flash.swf = '';
			}
			window.videojs.options.flash = { swf: '' };
			// 未安装 Flash 时的提示文案里不要提 Adobe Flash Player
			if (window.videojs.options && window.videojs.options.notSupportedMessage) {
				window.videojs.options.notSupportedMessage =
					'抱歉，当前浏览器不支持该视频格式播放，请更换浏览器或使用 mp4/webm 格式。';
			}
			window.videojs.__jzNoFlash = true;
		} catch (e) {
			return false;
		}
		return true;
	}

	// ================================================================
	// 3. ZeroClipboard —— 用 execCommand('copy') 替代 Flash 剪贴板
	// ================================================================
	function installClipboardFallback() {
		/**
		 * 复制文本到剪贴板（无 Flash）
		 * @param {string} text
		 * @returns {boolean} 是否成功
		 */
		window.jzCopyToClipboard = function (text) {
			text = text == null ? '' : String(text);
			if (!text) return false;

			// 方案 1：现代浏览器 Clipboard API（需 https 或用户手势内）
			if (window.navigator && window.navigator.clipboard && window.isSecureContext) {
				try {
					window.navigator.clipboard.writeText(text);
					return true;
				} catch (e) {
					// 落到方案 2
				}
			}

			// 方案 2：execCommand —— 兼容性最好，无需 Flash
			try {
				var ta = document.createElement('textarea');
				ta.value = text;
				// 放到视口外但仍可聚焦（部分浏览器要求元素可见）
				ta.setAttribute('readonly', 'readonly');
				ta.style.position = 'fixed';
				ta.style.left = '-9999px';
				ta.style.top = '0';
				ta.style.opacity = '0';
				document.body.appendChild(ta);
				ta.select();
				if (ta.setSelectionRange) {
					ta.setSelectionRange(0, ta.value.length);
				}
				var ok = document.execCommand('copy');
				document.body.removeChild(ta);
				return ok;
			} catch (e) {
				return false;
			}
		};
		return true;
	}

	// ================================================================
	// 4. 提前注入 ZeroClipboard 的无 Flash 替身
	//
	// 这一步必须在 UEditor 核心加载**之前**完成，原因见 UEditor 源码：
	//   UE.plugin.register("copy", function () {
	//       ...
	//       window.ZeroClipboard ? a() : utils.loadFile(document, {
	//           src: ... + "third-party/zeroclipboard/ZeroClipboard.js"
	//       })
	//   })
	//
	// 只要 window.ZeroClipboard 已存在，UEditor 就不会去动态加载那个
	// 依赖 ZeroClipboard.swf 的第三方库 —— 而 swf 已从项目中删除。
	// ================================================================
	function installZeroClipboardStub() {
		if (window.jzZeroClipboardInstalled) return true;
		window.jzZeroClipboardInstalled = true;

		/**
		 * 无 Flash 的 ZeroClipboard 替身
		 * 保留 UEditor 用到的接口：config / on / destroy / setText / setHtml
		 */
		function ZeroClipboardStub() {
			var handlers = {};
			var api = {
				// UEditor 调用：ZeroClipboard.config({...})
				config: function (options) {
					api.options = options || {};
					return api;
				},
				// UEditor 调用：zeroclipboard.on('copy', fn)
				on: function (evt, fn) {
					if (!handlers[evt]) handlers[evt] = [];
					handlers[evt].push(fn);
					return api;
				},
				off: function (evt) {
					delete handlers[evt];
					return api;
				},
				// 触发事件（由 execCommand 复制成功后回调）
				emit: function (evt, arg) {
					var list = handlers[evt] || [];
					for (var i = 0; i < list.length; i++) {
						try { list[i](arg || {}); } catch (e) {}
					}
					return api;
				},
				// 复制文本到剪贴板（无 Flash）
				setText: function (text) {
					window.jzCopyToClipboard(text);
					return api;
				},
				setHtml: function (html) {
					// 无 Flash 环境下无法把富文本写入剪贴板，
					// 退化为复制纯文本，避免静默失败。
					var tmp = document.createElement('div');
					tmp.innerHTML = html == null ? '' : String(html);
					window.jzCopyToClipboard(tmp.innerText || tmp.textContent || '');
					return api;
				},
				// 触发 copy 事件（UEditor 用它取选区内容）
				copy: function () {
					try {
						var sel = window.getSelection ? window.getSelection() : null;
						api.emit('copy', {
							client: sel ? sel.toString() : ''
						});
					} catch (e) {}
					return api;
				},
				destroy: function () {
					handlers = {};
					return api;
				}
			};
			// UEditor 读取 instance.clipboard（某些版本用）
			api.clipboard = '';
			return api;
		}

		ZeroClipboardStub.config = function (options) {
			ZeroClipboardStub.options = options || {};
			return ZeroClipboardStub;
		};

		window.ZeroClipboard = ZeroClipboardStub;
		return true;
	}

	// ================================================================
	// 5. 移除 dialogs 里对 swf 的引用（上传组件 / 播放器）
	// ================================================================
	function stripSwfReferences() {
		// UEditor 的 dialogs 是动态加载的脚本，无法在页面层直接改。
		// 这里改为在 DOM 层面拦截：任何 <object>/<embed> 型 Flash 节点都被移除。
		if (window.MutationObserver) {
			var obs = new MutationObserver(function (mutations) {
				for (var i = 0; i < mutations.length; i++) {
					var added = mutations[i].addedNodes;
					for (var j = 0; j < added.length; j++) {
						var node = added[j];
						if (node.nodeType !== 1) continue;
						killFlashNode(node);
						// Flash 播放器常被包在 div 里
						if (node.querySelectorAll) {
							var inner = node.querySelectorAll('object[type*="shockwave"], embed[type*="shockwave"], object[data*="flash"], param[value*="shockwave"]');
							for (var k = 0; k < inner.length; k++) {
								killFlashNode(inner[k]);
							}
						}
						// 编辑器正文在 iframe 里，Flash 节点可能出现在 iframe 内部
						guardIframe(node);
					}
				}
			});
			obs.observe(document.documentElement, { childList: true, subtree: true });
		}
		return true;
	}

	/**
	 * 给 iframe 内部也加上 Flash 节点防护
	 *
	 * UEditor 的编辑区是一个 iframe，dialogs 弹出的播放器也常用 iframe。
	 * 主文档的 MutationObserver 观察不到 iframe 内部，
	 * 所以需要在 iframe 加载完成后，向其内部再注入一层观察。
	 */
	function guardIframe(el) {
		if (!el || el.nodeType !== 1) return;
		var frames = [];
		if (el.tagName === 'IFRAME') {
			frames.push(el);
		} else if (el.querySelectorAll) {
			var list = el.querySelectorAll('iframe');
			for (var i = 0; i < list.length; i++) frames.push(list[i]);
		}
		for (var f = 0; f < frames.length; f++) {
			attachFrameGuard(frames[f]);
		}
	}

	function attachFrameGuard(frame) {
		if (!frame || frame.__jzFlashGuarded) return;
		frame.__jzFlashGuarded = true;

		var tryInject = function () {
			var doc = null;
			try { doc = frame.contentDocument; } catch (e) { return; }
			if (!doc || !doc.body) return;

			// 先清理一次已存在的
			cleanFlashNodes(doc);

			// 再持续观察
			if (window.MutationObserver && doc.body) {
				var obs = new MutationObserver(function (mutations) {
					for (var i = 0; i < mutations.length; i++) {
						var added = mutations[i].addedNodes;
						for (var j = 0; j < added.length; j++) {
							if (added[j] && added[j].nodeType === 1) {
								cleanFlashNodes(added[j].ownerDocument || doc, added[j]);
							}
						}
					}
				});
				obs.observe(doc.body, { childList: true, subtree: true });
			}
		};

		frame.addEventListener('load', tryInject);
		// 某些 iframe 已经加载完成，立即尝试一次
		try { tryInject(); } catch (e) {}
	}

	function cleanFlashNodes(doc, root) {
		if (!doc) return;
		var scope = root || doc;
		if (!scope || !scope.querySelectorAll) return;
		var nodes = scope.querySelectorAll(
			'object[type*="shockwave"], embed[type*="shockwave"],' +
			'object[data*=".swf"], embed[data*=".swf"],' +
			'object[data*="shockwave"], param[value*="shockwave"]'
		);
		for (var i = 0; i < nodes.length; i++) {
			killFlashNode(nodes[i]);
		}
	}

	/**
	 * 移除单个 Flash 节点
	 */
	function killFlashNode(node) {
		if (!node || node.nodeType !== 1) return;
		var tag = (node.tagName || '').toLowerCase();
		var type = (node.getAttribute('type') || '').toLowerCase();
		var data = (node.getAttribute('data') || '').toLowerCase();
		var isFlash = (tag === 'embed' || tag === 'object' || tag === 'param')
			&& (type.indexOf('shockwave') >= 0 || type.indexOf('flash') >= 0
				|| data.indexOf('.swf') >= 0 || data.indexOf('shockwave') >= 0);
		if (isFlash && node.parentNode) {
			node.parentNode.removeChild(node);
		}
	}

	// ================================================================
	// 6. 初始化
	// ================================================================
	function init() {
		var applied = [];
		// 顺序重要：先注入剪贴板能力与 ZeroClipboard 替身，
		// 再补 webuploader / video.js。
		if (installClipboardFallback()) applied.push('clipboard');
		if (installZeroClipboardStub()) applied.push('zeroclipboard-stub');
		if (patchWebUploader()) applied.push('webuploader');
		if (patchVideoJs()) applied.push('video-js');
		if (stripSwfReferences()) applied.push('flash-dom-guard');

		// 暴露给外部检查
		window.JzNoFlash = {
			applied: applied,
			// 供测试用：确认 Flash 通道确实被关掉
			status: function () {
				return {
				 webUploaderOrders: window.WebUploader && window.WebUploader.Runtime
						? window.WebUploader.Runtime.orders : null,
				 videoTechOrder: window.videojs && window.videojs.options
						? window.videojs.options.techOrder : null,
				 hasCopyFallback: typeof window.jzCopyToClipboard === 'function',
				 flashNodesInDom: document.querySelectorAll(
						'object[type*="shockwave"], embed[type*="shockwave"], object[data*=".swf"]'
					).length
				};
			}
		};
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}

})(window, document);
