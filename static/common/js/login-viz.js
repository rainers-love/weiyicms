/*!
 * 极致CMS 后台登录页 —— 粒子连线网络背景
 * 纯 Canvas 实现，无第三方依赖
 * 特性：粒子漂浮 + 近距离连线 + 鼠标引力/斥力 + 视口自适应 + 性能降级
 */
(function (window, document) {
	'use strict';

	function JzLoginParticles(canvas, opts) {
		this.cv = canvas;
		this.ctx = canvas.getContext('2d');
		this.opts = Object.assign({
			count: 78,          // 粒子数（按屏幕面积自适应调整）
			maxDist: 138,       // 连线最大距离
			linkColor: 'rgba(125, 211, 252, ',  // 连线颜色前缀（后接 alpha）
			dotColor: 'rgba(186, 230, 253, ',
			dotSize: 1.7,
			mouseRadius: 168,    // 鼠标影响半径
			mousePush: 0.55,    // 鼠标排斥强度
			speed: 0.32         // 基础漂移速度
		}, opts || {});
		this.parts = [];
		this.mouse = { x: null, y: null, active: false };
		this.running = false;
		this.rafId = null;
		this.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		this._bind();
	}

	JzLoginParticles.prototype._bind = function () {
		var self = this;
		this._onResize = function () { self.resize(); };
		this._onMove = function (e) {
			var p = self._pointer(e);
			self.mouse.x = p.x;
			self.mouse.y = p.y;
			self.mouse.active = true;
		};
		this._onLeave = function () { self.mouse.active = false; self.mouse.x = self.mouse.y = null; };
		this._onVisibility = function () {
			if (document.hidden) { self.stop(); } else { self.start(); }
		};

		window.addEventListener('resize', this._onResize, { passive: true });
		window.addEventListener('mousemove', this._onMove, { passive: true });
		window.addEventListener('mouseleave', this._onLeave, { passive: true });
		document.addEventListener('visibilitychange', this._onVisibility);
	};

	JzLoginParticles.prototype._pointer = function (e) {
		var rect = this.cv.getBoundingClientRect();
		return {
			x: (e.clientX || 0) - rect.left,
			y: (e.clientY || 0) - rect.top
		};
	};

	JzLoginParticles.prototype.resize = function () {
		// 用 documentElement.clientWidth 而非 window.innerWidth：
		// innerWidth 含滚动条宽度，页面出现纵向滚动条时会比可视区宽，
		// 导致右侧出现空白区。
		// 同时不用 clientWidth/clientHeight —— canvas 为 fixed 定位时，
		// 若页面尚未完成布局，clientWidth 可能为 0，粒子会全部堆在左上角。
		var de = document.documentElement;
		var w = de.clientWidth || window.innerWidth || 1280;
		var h = de.clientHeight || window.innerHeight || 800;
		var dpr = Math.min(window.devicePixelRatio || 1, 2); // 限制 2 倍以省性能
		this.cv.width = Math.floor(w * dpr);
		this.cv.height = Math.floor(h * dpr);
		this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		this.w = w;
		this.h = h;

		// 粒子数按面积自适应（约每 16000 平方像素一个，最低 30 最高 110）
		var target = Math.round(Math.max(30, Math.min(110, (w * h) / 16000)));
		this._syncCount(target);

		// 布局变了，卡片区域需要重新测量
		this._cardDirty = true;
	};

	JzLoginParticles.prototype._syncCount = function (target) {
		var i;
		if (this.parts.length > target) {
			this.parts.length = target;
		} else {
			for (i = this.parts.length; i < target; i++) {
				this.parts.push(this._makePart(true));
			}
		}
	};

	JzLoginParticles.prototype._makePart = function (anywhere) {
		return {
			x: Math.random() * this.w,
			y: anywhere ? Math.random() * this.h : Math.random() * this.h,
			vx: (Math.random() - 0.5) * this.opts.speed,
			vy: (Math.random() - 0.5) * this.opts.speed,
			r: this.opts.dotSize + Math.random() * 1.5
		};
	};

	JzLoginParticles.prototype.start = function () {
		if (this.running) return;
		this.running = true;
		this._loop();
	};

	JzLoginParticles.prototype.stop = function () {
		this.running = false;
		if (this.rafId) cancelAnimationFrame(this.rafId);
		this.rafId = null;
	};

	JzLoginParticles.prototype._loop = function () {
		var self = this;
		if (!self.running) return;
		self._draw();
		self.rafId = requestAnimationFrame(function () { self._loop(); });
	};

	JzLoginParticles.prototype._draw = function () {
		var ctx = this.ctx, w = this.w, h = this.h;
		var parts = this.parts, i, j, p, q, dx, dy, d, alpha;

		ctx.clearRect(0, 0, w, h);

		// 登录卡片中心区域：让粒子在此处淡出，避免干扰表单阅读
		var card = this._cardRect();

		// 移动
		for (i = 0; i < parts.length; i++) {
			p = parts[i];
			p.x += p.vx;
			p.y += p.vy;

			// 边界反弹
			if (p.x < 0) { p.x = 0; p.vx = Math.abs(p.vx); }
			else if (p.x > w) { p.x = w; p.vx = -Math.abs(p.vx); }
			if (p.y < 0) { p.y = 0; p.vy = Math.abs(p.vy); }
			else if (p.y > h) { p.y = h; p.vy = -Math.abs(p.vy); }

			// 鼠标斥力
			if (this.mouse.active && this.mouse.x !== null) {
				dx = p.x - this.mouse.x;
				dy = p.y - this.mouse.y;
				d = Math.sqrt(dx * dx + dy * dy);
				if (d > 0 && d < this.opts.mouseRadius) {
					var force = (1 - d / this.opts.mouseRadius) * this.opts.mousePush;
					p.x += (dx / d) * force * 6;
					p.y += (dy / d) * force * 6;
				}
			}
		}

		// 连线
		var maxD = this.opts.maxDist;
		for (i = 0; i < parts.length; i++) {
			p = parts[i];
			for (j = i + 1; j < parts.length; j++) {
				q = parts[j];
				dx = p.x - q.x;
				dy = p.y - q.y;
				d = Math.sqrt(dx * dx + dy * dy);
				if (d < maxD) {
					alpha = (1 - d / maxD) * 0.42;
					// 端点若落在卡片区域内，整体降低不透明度
					alpha *= this._fadeOf(p, card) * this._fadeOf(q, card);
					if (alpha < 0.015) continue;
					ctx.strokeStyle = this.opts.linkColor + alpha.toFixed(3) + ')';
					ctx.lineWidth = 0.7;
					ctx.beginPath();
					ctx.moveTo(p.x, p.y);
					ctx.lineTo(q.x, q.y);
					ctx.stroke();
				}
			}
		}

		// 粒子
		for (i = 0; i < parts.length; i++) {
			p = parts[i];
			var fade = this._fadeOf(p, card);
			if (fade < 0.02) continue;
			ctx.fillStyle = this.opts.dotColor + (0.75 * fade).toFixed(3) + ')';
			ctx.beginPath();
			ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
			ctx.fill();
		}
	};

	/**
	 * 获取登录卡片的矩形区域（用于粒子避让）
	 * 结果缓存，仅在 resize 时刷新，避免每帧 querySelector
	 */
	JzLoginParticles.prototype._cardRect = function () {
		if (this._cardDirty !== false && this._cardInit) {
			// 已缓存且未标记为脏
			return this._card;
		}
		var el = document.querySelector('.jz-login-card');
		if (!el) { this._card = null; this._cardInit = true; this._cardDirty = false; return null; }
		var r = el.getBoundingClientRect();
		this._card = {
			x: r.left, y: r.top, w: r.width, h: r.height,
			cx: r.left + r.width / 2, cy: r.top + r.height / 2
		};
		this._cardInit = true;
		this._cardDirty = false;
		return this._card;
	};

	/**
	 * 粒子在卡片内的淡出系数：1=完全不透明，0=完全隐藏
	 */
	JzLoginParticles.prototype._fadeOf = function (p, card) {
		if (!card) return 1;
		var dx = p.x - card.cx;
		var dy = p.y - card.cy;
		// 用椭圆距离，超出卡片边界后平滑过渡
		var rx = card.w / 2 + 70;
		var ry = card.h / 2 + 70;
		var d = Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
		if (d >= 1) return 1;
		return d * 0.85;   // 越靠近中心越透明
	};

	// ---------- 对外入口 ----------
	var JzLoginViz = {
		/**
		 * 初始化登录页视觉
		 * @param {string|HTMLElement} target 画布选择器或元素
		 */
		init: function (target) {
			var cv = typeof target === 'string' ? document.querySelector(target) : target;
			if (!cv || !cv.getContext) return null;

			// 低性能设备降级：减少粒子
			var lowPower = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2)
				|| (navigator.deviceMemory && navigator.deviceMemory <= 2);
			var p = new JzLoginParticles(cv, lowPower ? { count: 34, maxDist: 110 } : {});
			p.resize();
			p.start();
			return p;
		},

		/**
		 * 密码可见性切换
		 * @param {string} inputSel 密码框选择器
		 * @param {string} eyeSel   图标元素选择器
		 */
		togglePassword: function (inputSel, eyeSel) {
			var input = document.querySelector(inputSel);
			var eye = document.querySelector(eyeSel);
			if (!input || !eye) return;
			eye.addEventListener('click', function () {
				var isText = input.getAttribute('type') === 'text';
				input.setAttribute('type', isText ? 'password' : 'text');
				eye.classList.toggle('is-visible', !isText);
				eye.setAttribute('title', isText ? '显示密码' : '隐藏密码');
				eye.setAttribute('aria-label', isText ? '显示密码' : '隐藏密码');
				input.focus();
			});
		},

		/**
		 * 按钮 loading 态
		 */
		busy: function (btn, on) {
			if (!btn) return;
			if (on) {
				btn.setAttribute('data-text', btn.textContent);
				btn.textContent = '登录中…';
				btn.setAttribute('disabled', 'disabled');
				btn.style.opacity = '.75';
			} else {
				btn.removeAttribute('disabled');
				btn.style.opacity = '';
				if (btn.getAttribute('data-text')) {
					btn.textContent = btn.getAttribute('data-text');
				}
			}
		}
	};

	window.JzLoginViz = JzLoginViz;

})(window, document);
