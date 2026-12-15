/*!
 * 后台密码复杂度实时提示
 * 依赖 layui + jQuery
 * 用法：<script src="/static/common/js/passpolicy.js"></script>
 *       然后在密码输入框上调用：PassPolicy.bind('#L_pass', {username:'#L_name'});
 */
(function (window, $) {
	'use strict';

	var PassPolicy = {
		// 强度等级对应的展示配置
		levels: {
			veryweak: { text: '极弱', color: '#cf1322', pct: 15 },
			weak:     { text: '弱',   color: '#d4380d', pct: 35 },
			medium:   { text: '中',   color: '#d46b08', pct: 60 },
			strong:   { text: '强',   color: '#389e0d', pct: 85 }
		},

		/**
		 * 在密码框下方插入强度提示条
		 * @param {string} sel 密码输入框选择器
		 * @param {object} opt { username, email, tel, endpoint }
		 */
		bind: function (sel, opt) {
			opt = opt || {};
			var $input = $(sel);
			if (!$input.length) return;

			var endpoint = opt.endpoint || '/index.php/admins/passpolicy/strength.html';

			// 生成提示条 DOM（只生成一次）
			var $box = $input.next('.pp-strength-box');
			if (!$box.length) {
				$box = $('<div class="pp-strength-box"></div>');
				$box.html(
					'<div class="pp-strength-bar"><i class="pp-strength-fill"></i></div>' +
					'<div class="pp-strength-text"></div>'
				);
				$input.after($box);
			}
			var $fill = $box.find('.pp-strength-fill');
			var $text = $box.find('.pp-strength-text');

			var timer = null;

			function check() {
				var pwd = $input.val();
				if (!pwd) {
					$box.hide();
					return;
				}
				$box.show();

				// 本地即时反馈（不等网络，避免打字卡顿）
				var local = PassPolicy.localScore(pwd);
				PassPolicy.render($fill, $text, local.score, local.level, local.msg);

				// 服务端精确判定（异步，覆盖本地估算）
				clearTimeout(timer);
				timer = setTimeout(function () {
					$.post(endpoint, {
						password: pwd,
						username: opt.username ? $(opt.username).val() : '',
						email: opt.email ? $(opt.email).val() : '',
						tel: opt.tel ? $(opt.tel).val() : ''
					}, function (res) {
						if (typeof res === 'string') { try { res = JSON.parse(res); } catch (e) { return; } }
						if (!res || res.code !== 0 || !res.data) return;
						var d = res.data;
						if (d.pass) {
							PassPolicy.render($fill, $text, d.score, d.level, d.msg);
						} else {
							// 不达标：明确标红并给出原因
							$fill.css('width', '100%').css('background', '#cf1322');
							$text.html('<span class="pp-strength-reject">将被拒绝：' +
								PassPolicy.esc(d.rejectMsg) + '</span>');
						}
					}, 'json');
				}, 260);
			}

			$input.on('input keyup paste', check);
			// 账号名/邮箱变化时也重算（相似性检测依赖它们）
			if (opt.username) $(opt.username).on('input keyup blur', check);
			if (opt.email) $(opt.email).on('input keyup blur', check);
			if (opt.tel) $(opt.tel).on('input keyup blur', check);

			check();
		},

		/**
		 * 渲染强度条
		 */
		render: function ($fill, $text, score, level, msg) {
			var cfg = PassPolicy.levels[level] || PassPolicy.levels.weak;
			$fill.css('width', (cfg.pct) + '%').css('background', cfg.color);
			$text.html('<span style="color:' + cfg.color + '">强度：' + cfg.text +
				'（' + score + '分）</span> ' + PassPolicy.esc(msg || ''));
		},

		/**
		 * 本地快速估算（与服务端算法同源的前置版本，用于即时反馈）
		 */
		localScore: function (pwd) {
			var len = pwd.length;
			var types = 0;
			if (/[0-9]/.test(pwd)) types++;
			if (/[a-z]/.test(pwd)) types++;
			if (/[A-Z]/.test(pwd)) types++;
			if (/[^a-zA-Z0-9]/.test(pwd)) types++;

			var score = 0;
			if (len >= 8)  score += 16;
			if (len >= 10) score += 10;
			if (len >= 12) score += 8;
			if (len >= 16) score += 6;
			score += Math.min(40, types * 10);

			// 字符多样性
			var uniq = {}, c = 0;
			for (var i = 0; i < pwd.length; i++) {
				if (!uniq[pwd.charAt(i)]) { uniq[pwd.charAt(i)] = 1; c++; }
			}
			if (len > 0) {
				var ratio = c / len;
				if (ratio >= 0.8)     score += 12;
				else if (ratio >= 0.6) score += 8;
				else if (ratio >= 0.4) score += 4;
			}

			// 字符类别切换次数
			var cls = [], sw = 0, prev = -1;
			for (var k = 0; k < pwd.length; k++) {
				var ch = pwd.charAt(k), t;
				if (/[a-z]/.test(ch)) t = 0;
				else if (/[A-Z]/.test(ch)) t = 1;
				else if (/[0-9]/.test(ch)) t = 2;
				else t = 3;
				if (prev !== -1 && t !== prev) sw++;
				cls.push(t); prev = t;
			}
			if (len >= 3) {
				var sr = sw / (len - 1);
				if (sr >= 0.6)      score += 8;
				else if (sr >= 0.4) score += 5;
				else if (sr >= 0.25) score += 3;
			}
			if (score > 100) score = 100;

			var level = 'veryweak';
			if (score >= 80) level = 'strong';
			else if (score >= 60) level = 'medium';
			else if (score >= 40) level = 'weak';

			return { score: score, level: level, msg: '长度 ' + len + ' 位' };
		},

		esc: function (s) {
			return String(s === null || s === undefined ? '' : s)
				.replace(/&/g, '&amp;').replace(/</g, '&lt;')
				.replace(/>/g, '&gt;').replace(/"/g, '&quot;');
		}
	};

	window.PassPolicy = PassPolicy;

})(window, window.jQuery || window.layui.jquery);
