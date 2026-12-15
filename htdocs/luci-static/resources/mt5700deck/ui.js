// SPDX-License-Identifier: GPL-3.0-only
/*
 * Mt5700Deck UI kit.
 * Source-level port of the reference WebUI primitives: collapsible rail,
 * floating mobile pill nav with computed sliding indicator, toasts with
 * dedup, responsive sheet/drawer with unsaved guard, anchored popovers,
 * press ripple, count-up numbers, smooth sparkline charts and wave bars.
 */

'use strict';
'require baseclass';
'require mt5700deck/compat';

var MTD_NAV = [
	{ id: 'status', title: '状态总览', icon: 'activity', path: 'admin/mt5700deck/status' },
	{ id: 'messages', title: '短信中心', icon: 'message', path: 'admin/mt5700deck/messages' },
	{ id: 'terminal', title: 'AT 终端', icon: 'terminal', path: 'admin/mt5700deck/terminal' },
	{ id: 'dial', title: '拨号设置', icon: 'dialpad', path: 'admin/mt5700deck/dial' },
	{ id: 'network_settings', title: '网络设置', icon: 'lan', path: 'admin/mt5700deck/network_settings' },
	{ id: 'modem_settings', title: '模组设置', icon: 'memory', path: 'admin/mt5700deck/modem_settings' },
	{ id: 'scan', title: '网络扫描', icon: 'radar', path: 'admin/mt5700deck/scan' },
	{ id: 'schedule', title: '定时任务', icon: 'event', path: 'admin/mt5700deck/schedule' },
	{ id: 'logs', title: '运行日志', icon: 'article', path: 'admin/mt5700deck/logs' },
	{ id: 'sms_settings', title: '短信设置', icon: 'sms', path: 'admin/mt5700deck/sms_settings' },
	{ id: 'settings', title: '服务设置', icon: 'settings', path: 'admin/mt5700deck/settings' },
	{ id: 'upgrade', title: '固件升级', icon: 'system_update', path: 'admin/mt5700deck/upgrade' }
];

function mtdEl(tag, cls, html) {
	var el = document.createElement(tag);
	if (cls) el.className = cls;
	if (html != null) el.innerHTML = html;
	return el;
}

function mtdUrl(path) {
	return (typeof L !== 'undefined' && typeof L.url === 'function') ? L.url(path) : '/' + path;
}

function mtdActiveIndex(active) {
	for (var i = 0; i < MTD_NAV.length; i++) if (MTD_NAV[i].id === active) return i;
	return 0;
}

function mtdCompat() { return window.Mt5700DeckCompat; }
function mtdEsc(text) { return mtdCompat().esc(text); }

/* Press feedback: Material-style ripple (same sizing/positioning as reference). */
function mtdBindRipple(root) {
	if (!root || root.__mtdRipple) return;
	root.__mtdRipple = true;
	root.addEventListener('pointerdown', function (event) {
		var target = event.target && event.target.closest ? event.target.closest('.mtd-pressable') : null;
		if (!target) return;
		var rect = target.getBoundingClientRect();
		var ripple = document.createElement('span');
		ripple.className = 'mtd-ripple';
		var size = Math.max(rect.width, rect.height);
		ripple.style.width = ripple.style.height = size + 'px';
		ripple.style.left = (event.clientX - rect.left - size / 2) + 'px';
		ripple.style.top = (event.clientY - rect.top - size / 2) + 'px';
		target.appendChild(ripple);
		window.setTimeout(function () { if (ripple.parentNode) ripple.parentNode.removeChild(ripple); }, 520);
	});
}

var mtdToastItems = [];

function mtdDropToast(item) {
	if (item.removed) return;
	item.removed = true;
	var index = mtdToastItems.indexOf(item);
	if (index >= 0) mtdToastItems.splice(index, 1);
	window.clearTimeout(item.timer);
	window.clearTimeout(item.fadeTimer);
	item.node.classList.remove('is-in');
	item.fadeTimer = window.setTimeout(function () { if (item.node.parentNode) item.node.parentNode.removeChild(item.node); }, 240);
}

var MTD_UI = {
	nav: MTD_NAV,
	$: function (selector, root) { return (root || document).querySelector(selector); },
	$$: function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); },
	esc: mtdEsc,
	tr: function (s) { return mtdCompat().tr(s); },
	bindRipple: mtdBindRipple,

	/* ------------------------------------------------------------- polling */
	every: function (key, fn, interval) {
		this.stop(key);
		this._timers = this._timers || {};
		this._timers[key] = window.setInterval(fn, interval || 2000);
		fn();
	},
	stop: function (key) {
		if (this._timers && this._timers[key]) { window.clearInterval(this._timers[key]); delete this._timers[key]; }
	},
	stopAll: function () {
		var self = this;
		Object.keys(this._timers || {}).forEach(function (key) { self.stop(key); });
	},
	polling: function (ms, fn) {
		var timer = null, stopped = false;
		function schedule(delay) {
			if (stopped || timer != null) return;
			timer = window.setTimeout(tick, delay == null ? ms : delay);
		}
		function tick() {
			timer = null;
			if (stopped) return;
			Promise.resolve().then(fn).catch(function () {}).then(function () {
				if (!stopped) schedule(ms);
			});
		}
		schedule(0);
		return {
			stop: function () { stopped = true; if (timer != null) { window.clearTimeout(timer); timer = null; } },
			start: function () { if (stopped) { stopped = false; schedule(0); } }
		};
	},

	/* ---------------------------------------------------------------- toast */
	toast: function (message, kind) {
		var stack = document.querySelector('.mtd-toast-stack');
		if (!stack) {
			stack = mtdEl('div', 'mtd-toast-stack');
			document.body.appendChild(stack);
		}
		var cls = kind === 'error' || kind === 'bad' ? 'is-error' : (kind === 'ok' ? 'is-ok' : '');
		var key = cls + '|' + message;
		var item = null;
		for (var i = 0; i < mtdToastItems.length; i++) {
			if (mtdToastItems[i].key === key) { item = mtdToastItems[i]; break; }
		}
		if (item) {
			window.clearTimeout(item.timer);
			window.clearTimeout(item.fadeTimer);
			item.node.classList.add('is-in');
			item.timer = window.setTimeout(function () { mtdDropToast(item); }, 3200);
			return;
		}
		var node = document.createElement('div');
		node.className = 'mtd-toast ' + cls;
		node.innerHTML = '<span class="mtd-toast-dot"></span><span>' + mtdEsc(message) + '</span>';
		stack.appendChild(node);
		item = { key: key, node: node, timer: null, fadeTimer: null, removed: false };
		mtdToastItems.push(item);
		window.requestAnimationFrame(function () { node.classList.add('is-in'); });
		item.timer = window.setTimeout(function () { mtdDropToast(item); }, 3200);
		while (mtdToastItems.length > 3) mtdDropToast(mtdToastItems[0]);
	},

	/* -------------------------------------------------------------- popover */
	showPopover: function (anchor, html, bind, opts) {
		opts = opts || {};
		if (this._activePopover && this._activePopover.close) this._activePopover.close();
		var pop = document.createElement('div');
		pop.className = 'mtd-ui-popover' + (opts.placement === 'top' ? ' is-top' : '');
		pop.setAttribute('role', 'dialog');
		pop.innerHTML = '<div class="mtd-ui-popover-card">' + html + '</div>';
		var card = pop.firstElementChild;
		var disposed = false;
		var self = this;

		function place() {
			if (opts.placement === 'top') return;
			pop.style.left = '';
			pop.style.top = '';
			pop.classList.remove('is-centered');
			var rect = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
			var w = pop.offsetWidth, h = pop.offsetHeight, m = 10;
			if (!rect || !rect.width || window.innerWidth < 560 || rect.top < h + m * 2) {
				pop.classList.add('is-centered');
				return;
			}
			var left = Math.max(m, Math.min(rect.left + rect.width / 2 - w / 2, window.innerWidth - w - m));
			var top = rect.top - h - m;
			if (top < m) top = Math.min(rect.bottom + m, window.innerHeight - h - m);
			pop.style.left = left + 'px';
			pop.style.top = Math.max(m, top) + 'px';
		}
		function close() {
			if (disposed) return;
			disposed = true;
			document.removeEventListener('pointerdown', onOutside, true);
			document.removeEventListener('keydown', onKey, true);
			if (self._activePopover && self._activePopover.close === close) self._activePopover = null;
			pop.classList.remove('is-in');
			window.setTimeout(function () { if (pop.parentNode) pop.parentNode.removeChild(pop); }, 180);
			if (typeof opts.onDismiss === 'function') opts.onDismiss();
		}
		function onOutside(event) {
			if (!disposed && opts.outsideClose !== false && !pop.contains(event.target)) close();
		}
		function onKey(event) {
			if (event.key === 'Escape') { event.stopPropagation(); close(); }
		}
		self._activePopover = { close: close };
		document.addEventListener('pointerdown', onOutside, true);
		document.addEventListener('keydown', onKey, true);
		document.body.appendChild(pop);
		mtdBindRipple(pop);
		if (typeof bind === 'function') bind(card, close);
		window.requestAnimationFrame(function () { pop.classList.add('is-in'); place(); });
		return { close: close, node: pop };
	},

	confirm: function (title, text, danger) {
		var self = this;
		return new Promise(function (resolve) {
			var settled = false;
			function finish(value) {
				if (settled) return;
				settled = true;
				resolve(value);
			}
			var trigger = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
			self.showPopover(trigger,
				'<div class="mtd-popover-title">' + mtdEsc(self.tr(title)) + '</div>' +
				'<div class="mtd-popover-note">' + mtdEsc(self.tr(text)) + '</div>' +
				'<div class="mtd-popover-actions">' +
					'<button class="mtd-btn mtd-btn-sm" data-cancel type="button">' + mtdEsc(self.tr('取消')) + '</button>' +
					'<button class="mtd-btn mtd-btn-sm ' + (danger === false ? 'is-primary' : 'is-danger') + '" data-confirm type="button">' + mtdEsc(self.tr('确定')) + '</button>' +
				'</div>',
				function (card, close) {
					/* Resolve BEFORE close(): close() fires onDismiss which settles
					 * false, so calling it first swallowed the confirm result. */
					card.querySelector('[data-cancel]').addEventListener('click', function () { finish(false); close(); });
					card.querySelector('[data-confirm]').addEventListener('click', function () { finish(true); close(); });
				},
				{ onDismiss: function () { finish(false); } });
		});
	},

	/* ---------------------------------------------------------------- sheet */
	sheet: function (title, opts) {
		opts = opts || {};
		var C = mtdCompat();
		var backdrop = mtdEl('div', 'mtd-sheet-backdrop');
		var sheet = mtdEl('section', 'mtd-sheet');
		sheet.setAttribute('role', 'dialog');
		sheet.setAttribute('aria-modal', 'true');
		sheet.setAttribute('aria-hidden', 'true');
		sheet.innerHTML =
			'<header class="mtd-sheet-head">' +
				'<div class="mtd-sheet-handle" aria-hidden="true"></div>' +
				'<h2 class="mtd-sheet-title"></h2>' +
				'<button class="mtd-icon-button mtd-sheet-close" data-role="close" type="button" aria-label="' + mtdEsc(C.tr('关闭')) + '">' + C.icon('close') + '</button>' +
			'</header>' +
			'<div class="mtd-sheet-body"></div>' +
			'<div class="mtd-sheet-actions"></div>';
		sheet.querySelector('.mtd-sheet-title').textContent = C.tr(title);
		var body = sheet.querySelector('.mtd-sheet-body');
		var actions = sheet.querySelector('.mtd-sheet-actions');
		var dirty = false;
		var isOpen = false;
		var keyHandler = null;

		body.addEventListener('input', function () { dirty = true; }, true);
		body.addEventListener('change', function () { dirty = true; }, true);

		function removeUnsavedBar() {
			var bar = body.querySelector('.mtd-unsaved-bar');
			if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
		}
		function showUnsavedBar() {
			var bar = body.querySelector('.mtd-unsaved-bar');
			if (bar) { bar.classList.remove('is-shown'); void bar.offsetWidth; bar.classList.add('is-shown'); return; }
			bar = document.createElement('div');
			bar.className = 'mtd-unsaved-bar is-shown';
			bar.innerHTML = '<span>有未保存的更改</span>' +
				'<button class="mtd-btn" data-keep type="button">继续编辑</button>' +
				'<button class="mtd-btn is-danger" data-discard type="button">放弃更改</button>';
			body.insertBefore(bar, body.firstChild);
			bar.querySelector('[data-keep]').addEventListener('click', function () {
				dirty = false;
				removeUnsavedBar();
			});
			bar.querySelector('[data-discard]').addEventListener('click', function () {
				dirty = false;
				removeUnsavedBar();
				close();
			});
		}
		function requestClose() {
			if (opts.busy && opts.busy()) return;
			if (dirty) { showUnsavedBar(); return; }
			close();
		}
		function open() {
			if (isOpen) return;
			isOpen = true;
			dirty = false;
			removeUnsavedBar();
			body.querySelectorAll('input, textarea').forEach(function (node) { node.value = ''; });
			document.body.appendChild(backdrop);
			document.body.appendChild(sheet);
			mtdBindRipple(sheet);
			sheet.setAttribute('aria-hidden', 'false');
			window.requestAnimationFrame(function () {
				backdrop.classList.add('is-in');
				sheet.classList.add('is-in');
			});
			keyHandler = function (event) {
				if (event.key === 'Escape' && isOpen) requestClose();
			};
			document.addEventListener('keydown', keyHandler);
			if (typeof opts.onOpen === 'function') opts.onOpen(body);
		}
		function close() {
			if (!isOpen) return;
			isOpen = false;
			backdrop.classList.remove('is-in');
			sheet.classList.remove('is-in');
			sheet.setAttribute('aria-hidden', 'true');
			dirty = false;
			removeUnsavedBar();
			if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
			window.setTimeout(function () {
				if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
				if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
			}, 300);
			if (typeof opts.onClose === 'function') opts.onClose();
		}
		sheet.querySelector('[data-role="close"]').addEventListener('click', requestClose);

		return {
			backdrop: backdrop,
			sheet: sheet,
			body: body,
			actions: actions,
			open: open,
			close: close,
			requestClose: requestClose,
			markSaved: function () { dirty = false; removeUnsavedBar(); },
			showUnsaved: function () { dirty = true; showUnsavedBar(); }
		};
	},

	/* ------------------------------------------------------------- widgets */
	switchHtml: function (key, on, label) {
		return '<button class="mtd-switch' + (on ? ' is-on' : '') + '" role="switch" aria-checked="' +
			(!!on) + '" aria-label="' + mtdEsc(label || key) + '" data-switch="' + mtdEsc(key) + '" type="button">' +
			'<span class="mtd-thumb"></span></button>';
	},
	setSwitch: function (el, on) {
		if (!el) return;
		var value = !!on;
		el.classList.toggle('is-on', value);
		el.setAttribute('aria-checked', String(value));
	},
	isSwitchOn: function (el) { return !!(el && el.classList.contains('is-on')); },

	head: function (title, opts) {
		opts = opts || {};
		var C = mtdCompat();
		return '<div class="mtd-card-head">' +
			'<span class="mtd-glyph">' + C.icon(opts.glyph || 'dashboard', 24) + '</span>' +
			'<span class="mtd-card-title">' + mtdEsc(C.tr(title)) + '</span>' +
			(opts.end ? '<span class="mtd-card-end">' + opts.end + '</span>' : '') +
			(opts.chevron ? '<span class="mtd-chevron">' + C.icon('chevron', 20) + '</span>' : '') +
			'</div>';
	},

	/* Card builder: reference anatomy (glyph tile + title + trailing slot). */
	card: function (title, iconName, opts) {
		opts = opts || {};
		var card = mtdEl('section', 'mtd-card' + (opts.cls ? ' ' + opts.cls : '') +
			(opts.tappable ? ' is-tappable' : '') + (opts.flush ? ' is-flush' : ''));
		card.innerHTML = this.head(title, {
			glyph: iconName || 'dashboard',
			end: opts.end || '',
			chevron: !!opts.chevron
		});
		var body = mtdEl('div', 'mtd-card-body');
		card.appendChild(body);
		card.body = body;
		card.setEnd = function (html) { card.querySelector('.mtd-card-end').innerHTML = html; };
		return card;
	},

	chip: function (text, tone, dot) {
		return '<span class="mtd-chip' + (tone ? ' is-' + tone : '') + '">' +
			(dot ? '<i class="mtd-chip-dot"></i>' : '') + mtdEsc(text) + '</span>';
	},

	kv: function (label, value) {
		return '<div class="mtd-kv"><span class="mtd-k">' + mtdEsc(label) + '</span>' +
			'<span class="mtd-v">' + mtdEsc(value) + '</span></div>';
	},

	/* Speed card matching the reference `.speed-card` layout. */
	speedCard: function (title, iconName, direction, cls) {
		var C = mtdCompat();
		var card = mtdEl('section', 'mtd-card mtd-speed-card' + (cls ? ' ' + cls : ''));
		card.setAttribute('data-role', 'speed-' + direction);
		card.innerHTML =
			'<div class="mtd-speed-head">' +
				'<span class="mtd-speed-label">' + C.icon(iconName, 16) + '<span>' + mtdEsc(C.tr(title)) + '</span></span>' +
				'<span class="mtd-peak" data-role="peak">' + mtdEsc(C.tr('峰值')) + ' 0 B/s</span>' +
			'</div>' +
			'<div class="mtd-speed-figure">' +
				'<span class="mtd-speed-value" data-role="value">0</span>' +
				'<span class="mtd-speed-unit" data-role="unit">B/s</span>' +
			'</div>' +
			'<div class="mtd-speed-total" data-role="total">' + mtdEsc(C.tr('累计')) + ' 0 B</div>' +
			'<div class="mtd-speed-chart is-' + direction + '" data-role="chart"></div>';
		card.valueEl = card.querySelector('[data-role="value"]');
		card.unitEl = card.querySelector('[data-role="unit"]');
		card.peakEl = card.querySelector('[data-role="peak"]');
		card.totalEl = card.querySelector('[data-role="total"]');
		card.chartEl = card.querySelector('[data-role="chart"]');
		return card;
	},

	/* Smooth sparkline with area fill; animates on each redraw (reference ui.js). */
	renderChart: function (node, values, opts) {
		opts = opts || {};
		if (!node) return;
		var height = opts.height || Math.max(88, node.clientHeight || 96);
		var width = node.clientWidth || 300;
		var data = (values || []).slice(-60);
		if (!data.length) { node.innerHTML = ''; return; }
		var max = Math.max.apply(null, data.concat([opts.minScale || 1024])) * 1.12;
		var stepX = data.length > 1 ? width / (data.length - 1) : width;
		var points = data.map(function (v, i) {
			var x = i * stepX;
			var ratio = Math.sqrt(Math.max(0, v) / max);
			var y = height - ratio * (height - 12) - 4;
			return [x.toFixed(1), y.toFixed(1)];
		});
		var path = 'M' + points[0][0] + ' ' + points[0][1];
		for (var i = 1; i < points.length; i++) {
			var prev = points[i - 1], cur = points[i];
			var mx = ((Number(prev[0]) + Number(cur[0])) / 2).toFixed(1);
			path += ' C' + mx + ' ' + prev[1] + ' ' + mx + ' ' + cur[1] + ' ' + cur[0] + ' ' + cur[1];
		}
		var area = path + ' L' + width + ' ' + height + ' L0 ' + height + ' Z';
		var tone = opts.tone || (node.classList.contains('is-up') ? 'up' : node.classList.contains('is-down') ? 'down' : 'up');
		var lastPt = points[points.length - 1];
		var gradientId = 'mtd-grad-' + tone + '-' + Math.round(Math.random() * 1e6);
		var gridY1 = (height * 0.35).toFixed(1);
		var gridY2 = (height * 0.68).toFixed(1);
		node.innerHTML =
			'<svg viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="none" class="mtd-chart-svg">' +
			'<defs><linearGradient id="' + gradientId + '" x1="0" y1="0" x2="0" y2="1">' +
			'<stop offset="0" stop-color="var(--mtd-chart-' + tone + ')" stop-opacity="0.38"/>' +
			'<stop offset="1" stop-color="var(--mtd-chart-' + tone + ')" stop-opacity="0.03"/></linearGradient></defs>' +
			'<line x1="0" y1="' + gridY1 + '" x2="' + width + '" y2="' + gridY1 + '" stroke="var(--mtd-line)" stroke-dasharray="3 4"/>' +
			'<line x1="0" y1="' + gridY2 + '" x2="' + width + '" y2="' + gridY2 + '" stroke="var(--mtd-line)" stroke-dasharray="3 4"/>' +
			'<path class="mtd-chart-area" d="' + area + '" fill="url(#' + gradientId + ')"/>' +
			'<path class="mtd-chart-line" d="' + path + '" stroke="var(--mtd-chart-' + tone + ')" stroke-width="2" fill="none" stroke-linecap="round"/>' +
			'<circle class="mtd-chart-dot-glow" cx="' + lastPt[0] + '" cy="' + lastPt[1] + '" r="5" fill="var(--mtd-chart-' + tone + ')"/>' +
			'<circle class="mtd-chart-dot" cx="' + lastPt[0] + '" cy="' + lastPt[1] + '" r="2.5" fill="var(--mtd-chart-' + tone + ')"/>' +
			'</svg>';
	},

	/* Two series in one chart: upload (up tone) and download (down tone)
	 * overlaid with separate gradients, used by the merged mobile speed card. */
	renderDualChart: function (node, upValues, downValues, opts) {
		opts = opts || {};
		if (!node) return;
		var height = opts.height || Math.max(88, node.clientHeight || 96);
		var width = node.clientWidth || 300;
		var up = (upValues || []).slice(-60), down = (downValues || []).slice(-60);
		if (!up.length && !down.length) { node.innerHTML = ''; return; }
		var max = Math.max.apply(null, up.concat(down, [opts.minScale || 1024])) * 1.12;
		function seriesPath(data) {
			if (!data.length) return null;
			var stepX = data.length > 1 ? width / (data.length - 1) : width;
			var pts = data.map(function (v, i) {
				var ratio = Math.sqrt(Math.max(0, v) / max);
				return [ (i * stepX).toFixed(1), (height - ratio * (height - 12) - 4).toFixed(1) ];
			});
			var path = 'M' + pts[0][0] + ' ' + pts[0][1];
			for (var i = 1; i < pts.length; i++) {
				var prev = pts[i - 1], cur = pts[i];
				var mx = ((Number(prev[0]) + Number(cur[0])) / 2).toFixed(1);
				path += ' C' + mx + ' ' + prev[1] + ' ' + mx + ' ' + cur[1] + ' ' + cur[0] + ' ' + cur[1];
			}
			return { path: path, area: path + ' L' + width + ' ' + height + ' L0 ' + height + ' Z', last: pts[pts.length - 1] };
		}
		var upS = seriesPath(up), downS = seriesPath(down);
		var uid = 'mtd-grad-up-' + Math.round(Math.random() * 1e6);
		var did = 'mtd-grad-down-' + Math.round(Math.random() * 1e6);
		var gridY1 = (height * 0.35).toFixed(1), gridY2 = (height * 0.68).toFixed(1);
		var svg = '<svg viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="none" class="mtd-chart-svg">' +
			'<defs>' +
				'<linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1">' +
					'<stop offset="0" stop-color="var(--mtd-chart-up)" stop-opacity="0.34"/>' +
					'<stop offset="1" stop-color="var(--mtd-chart-up)" stop-opacity="0.02"/></linearGradient>' +
				'<linearGradient id="' + did + '" x1="0" y1="0" x2="0" y2="1">' +
					'<stop offset="0" stop-color="var(--mtd-chart-down)" stop-opacity="0.30"/>' +
					'<stop offset="1" stop-color="var(--mtd-chart-down)" stop-opacity="0.02"/></linearGradient>' +
			'</defs>' +
			'<line x1="0" y1="' + gridY1 + '" x2="' + width + '" y2="' + gridY1 + '" stroke="var(--mtd-line)" stroke-dasharray="3 4"/>' +
			'<line x1="0" y1="' + gridY2 + '" x2="' + width + '" y2="' + gridY2 + '" stroke="var(--mtd-line)" stroke-dasharray="3 4"/>';
		if (downS) svg += '<path class="mtd-chart-area" d="' + downS.area + '" fill="url(#' + did + ')"/>' +
			'<path class="mtd-chart-line" d="' + downS.path + '" stroke="var(--mtd-chart-down)" stroke-width="2" fill="none" stroke-linecap="round"/>' +
			'<circle class="mtd-chart-dot" cx="' + downS.last[0] + '" cy="' + downS.last[1] + '" r="2.5" fill="var(--mtd-chart-down)"/>';
		if (upS) svg += '<path class="mtd-chart-area" d="' + upS.area + '" fill="url(#' + uid + ')"/>' +
			'<path class="mtd-chart-line" d="' + upS.path + '" stroke="var(--mtd-chart-up)" stroke-width="2" fill="none" stroke-linecap="round"/>' +
			'<circle class="mtd-chart-dot" cx="' + upS.last[0] + '" cy="' + upS.last[1] + '" r="2.5" fill="var(--mtd-chart-up)"/>';
		node.innerHTML = svg + '</svg>';
	},

	/* Animated sinusoidal wave usage bar (reference ui.js). */
	wave: function (share, width, height) {
		var w = width || 300, h = height || 12;
		var p = Math.max(0, Math.min(100, Math.round((Number(share) || 0) * 100)));
		var fillW = Math.max(8, w * p / 100);
		var clipId = 'mtd-wave-clip-' + Math.round(Math.random() * 1e6);
		var sine = 'M0 ' + (h / 2);
		for (var x = 0; x <= w + 60; x += 20) {
			var y = (h / 2) + (x % 40 === 0 ? -2.2 : 2.2);
			sine += ' Q' + (x + 10) + ' ' + y + ' ' + (x + 20) + ' ' + (h / 2);
		}
		return '<defs><clipPath id="' + clipId + '"><rect x="0" y="0" width="' + fillW + '" height="' + h + '" rx="' + (h / 2) + '"/></clipPath></defs>' +
			'<rect x="0" y="' + ((h - 6) / 2) + '" width="' + w + '" height="6" rx="3" class="mtd-wave-track"/>' +
			'<g clip-path="url(#' + clipId + ')">' +
				'<rect x="0" y="' + ((h - 6) / 2) + '" width="' + fillW + '" height="6" rx="3" class="mtd-wave-fill" opacity="0.28"/>' +
				'<path class="mtd-wave-sine" d="' + sine + '" fill="none" stroke="var(--mtd-primary)" stroke-width="3" stroke-linecap="round"/>' +
			'</g>';
	},

	/* Empty / skeleton (reference anatomy, radar rings exact markup). */
	empty: function (text, glyph) {
		var C = mtdCompat();
		return '<div class="mtd-empty">' +
			'<div class="mtd-empty-stage">' +
				'<svg class="mtd-empty-radar" viewBox="0 0 80 80" width="76" height="76" aria-hidden="true">' +
					'<circle class="mtd-radar-ring r1" cx="40" cy="40" r="22" fill="none" stroke="currentColor" stroke-width="1.2"/>' +
					'<circle class="mtd-radar-ring r2" cx="40" cy="40" r="34" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3 5"/>' +
				'</svg>' +
				'<span class="mtd-empty-icon">' + C.icon(glyph || 'info', 28) + '</span>' +
			'</div>' +
			'<span>' + mtdEsc(C.tr(text || '暂无数据')) + '</span></div>';
	},

	skeleton: function (count) {
		var rows = '';
		for (var i = 0; i < (count || 3); i++) {
			rows += '<div class="mtd-sk-row" style="animation-delay:' + (i * 0.12) + 's"></div>';
		}
		return '<div class="mtd-skeleton">' + rows + '</div>';
	},

	countUp: function (node, target, format) {
		if (!node) return;
		var from = Number(node.dataset.value || 0);
		var to = Number(target) || 0;
		if (Math.abs(to - from) < 0.01) {
			node.textContent = format ? format(to) : String(to);
			node.dataset.value = String(to);
			return;
		}
		var start = performance.now();
		var step = function (now) {
			var t = Math.min(1, (now - start) / 360);
			var eased = 1 - Math.pow(1 - t, 3);
			var value = from + (to - from) * eased;
			node.textContent = format ? format(value) : String(Math.round(value));
			if (t < 1) window.requestAnimationFrame(step);
			else node.dataset.value = String(to);
		};
		window.requestAnimationFrame(step);
	},

	setBusy: function (btn, busy) {
		if (!btn) return;
		btn.classList.toggle('is-busy', !!busy);
		btn.disabled = !!busy;
	},

	/* Build the full shell (reference index.html anatomy, adapted to LuCI links). */
	shell: function (title, subtitle, active, opts) {
		opts = opts || {};
		var C = mtdCompat();
		document.body.classList.add('mtd-page-active');
		var wrap = mtdEl('div', 'mtd-shell');
		/* LuCI is an SPA: leaving this view destroys its DOM but the body class
		 * would linger and keep hiding the native navigation on every other page.
		 * Drop it as soon as the shell is detached so LuCI's own menu returns. */
		var leaveObserver = null;
		if (typeof MutationObserver === 'function') {
			leaveObserver = new MutationObserver(function () {
				if (!document.querySelector('.mtd-shell')) {
					document.body.classList.remove('mtd-page-active');
					leaveObserver.disconnect();
				}
			});
			leaveObserver.observe(document.body, { childList: true, subtree: true });
		}
		/* The status page has its own speed cards; hide the header traffic pill
		 * there, but keep it (live) on every other page. */
		if (active === 'status') wrap.classList.add('is-status-page');
		var appShell = mtdEl('div', 'mtd-app-shell');

		var rail = mtdEl('aside', 'mtd-rail');
		rail.innerHTML =
			'<div class="mtd-rail-head">' +
				'<div class="mtd-brand" aria-hidden="true">' + C.brandSvg() +
					'<span class="mtd-brand-name">' + mtdEsc(C.tr('MT5700 控制台')) + '</span>' +
				'</div>' +
				'<button class="mtd-rail-btn mtd-rail-top" data-role="rail-toggle" type="button" aria-label="收起导航" title="收起导航">' + C.icon('sidebar', 20) + '</button>' +
			'</div>' +
			'<nav class="mtd-rail-nav" aria-label="主导航">' +
			MTD_NAV.map(function (item, idx) {
				return '<a class="mtd-rail-item mtd-pressable' + (item.id === active ? ' is-active' : '') + '" href="' + mtdUrl(item.path) + '" data-index="' + idx + '" title="' + mtdEsc(C.tr(item.title)) + '">' +
					C.icon(item.icon, 20) + '<span class="mtd-rail-label">' + mtdEsc(C.tr(item.title)) + '</span></a>';
			}).join('') +
			'</nav>' +
			'<div class="mtd-rail-foot">' +
				'<a class="mtd-rail-back" href="' + mtdUrl('admin/status/overview') + '" title="' + mtdEsc(C.tr('返回 LuCI 概览')) + '">' +
					C.icon('dashboard', 18) + '<span>' + mtdEsc(C.tr('返回 LuCI 概览')) + '</span></a>' +
				'<span class="mtd-rail-version">v' + mtdEsc(C.version) + ' · ' + mtdEsc(C.tr('独立插件')) + '</span>' +
			'</div>';

		var main = mtdEl('main', 'mtd-main');
		var header = mtdEl('header', 'mtd-app-header');
		var trTitle = C.tr(title);
		var trSub = C.tr(subtitle);
		header.innerHTML =
			'<div class="mtd-header-copy">' +
				'<h1>' + mtdEsc(trTitle) + '</h1>' +
				'<div class="mtd-header-mini" aria-hidden="true">' +
					'<span class="mtd-mini-row">' + C.icon('arrowUp', 12) + '<b data-role="mini-up">0 B/s</b></span>' +
					'<span class="mtd-mini-row">' + C.icon('arrowDown', 12) + '<b data-role="mini-down">0 B/s</b></span>' +
				'</div>' +
				'<p class="mtd-header-sub">' + mtdEsc(trSub) + '</p>' +
			'</div>' +
			'<div class="mtd-header-actions">' +
				'<span class="mtd-live-dot" data-role="live-dot" title="' + mtdEsc(C.tr('等待数据')) + '"></span>' +
				'<div class="mtd-header-traffic" aria-hidden="true">' +
					'<span class="mtd-traffic-up">' + C.icon('arrowUp', 14) + '<b>0 B/s</b></span>' +
					'<span class="mtd-traffic-down">' + C.icon('arrowDown', 14) + '<b>0 B/s</b></span>' +
				'</div>' +
				'<a class="mtd-round-action mtd-pressable mtd-back-luci" href="' + mtdUrl('admin/status/overview') + '" aria-label="' + mtdEsc(C.tr('返回 LuCI 概览')) + '" title="' + mtdEsc(C.tr('返回 LuCI 概览')) + '">' + C.icon('dashboard', 20) + '</a>' +
				'<button class="mtd-round-action mtd-pressable" data-role="refresh" type="button" aria-label="' + mtdEsc(C.tr('刷新')) + '" title="' + mtdEsc(C.tr('刷新')) + '">' + C.icon('refresh') + '</button>' +
			'</div>';

		var viewRoot = mtdEl('section', 'mtd-view-root');
		viewRoot.setAttribute('aria-live', 'polite');
		var body = mtdEl('div', 'mtd-dashboard');
		viewRoot.appendChild(body);
		main.appendChild(header);
		main.appendChild(viewRoot);
		appShell.appendChild(rail);
		appShell.appendChild(main);
		wrap.appendChild(appShell);

		/* Mobile floating pill nav with computed sliding highlight. */
		var bottom = mtdEl('nav', 'mtd-bottom-nav');
		bottom.setAttribute('aria-label', '移动导航');
		bottom.innerHTML =
			'<span class="mtd-nav-slider" aria-hidden="true"></span>' +
			MTD_NAV.map(function (item, idx) {
				return '<a class="mtd-bottom-item' + (item.id === active ? ' is-active' : '') + '" href="' + mtdUrl(item.path) + '" data-index="' + idx + '">' +
					'<span class="mtd-nav-glyph">' + C.icon(item.icon, 25) + '</span>' +
					'<span class="mtd-nav-label">' + mtdEsc(C.tr(item.title)) + '</span></a>';
			}).join('');
		wrap.appendChild(bottom);
		mtdBindRipple(wrap);

		function positionSlider() {
			var slider = bottom.querySelector('.mtd-nav-slider');
			var activeEl = bottom.querySelector('.mtd-bottom-item.is-active');
			if (!slider || !activeEl || window.innerWidth >= 860) return;
			var offset = activeEl.offsetLeft + (activeEl.offsetWidth - slider.offsetWidth) / 2;
			slider.style.transform = 'translateX(' + offset + 'px)';
			bottom.scrollLeft = Math.max(0, activeEl.offsetLeft - (bottom.clientWidth - activeEl.offsetWidth) / 2);
		}

		/* Collapsible rail (desktop), persisted like the reference sidebar. */
		var toggle = rail.querySelector('[data-role="rail-toggle"]');
		function syncCollapseUi(collapsed) {
			toggle.setAttribute('aria-label', collapsed ? '展开导航' : '收起导航');
			toggle.setAttribute('title', collapsed ? '展开导航' : '收起导航');
			toggle.innerHTML = C.icon(collapsed ? 'sidebarOpen' : 'sidebar', 20);
		}
		try {
			if (window.localStorage && window.localStorage.getItem('mt5700deck.rail') === 'collapsed') {
				rail.classList.add('is-collapsed');
				syncCollapseUi(true);
			}
		} catch (e) { /* private mode */ }
		toggle.addEventListener('click', function () {
			var collapsed = rail.classList.toggle('is-collapsed');
			syncCollapseUi(collapsed);
			try {
				if (window.localStorage) window.localStorage.setItem('mt5700deck.rail', collapsed ? 'collapsed' : 'full');
			} catch (e) { /* ignore */ }
			positionSlider();
		});

		var liveDot = header.querySelector('[data-role="live-dot"]');
		var refreshBtn = header.querySelector('[data-role="refresh"]');
		var trafficBox = header.querySelector('.mtd-header-traffic');
		var miniUp = header.querySelector('[data-role="mini-up"]');
		var miniDown = header.querySelector('[data-role="mini-down"]');

		var api = {
			el: wrap,
			body: body,
			view: viewRoot,
			header: header,
			actions: header.querySelector('.mtd-header-actions'),

			setLive: function (state, text) {
				var tone = state === 'live' || state === 'wait' || state === 'mock' ? state : 'off';
				liveDot.className = 'mtd-live-dot is-' + tone;
				if (text) liveDot.setAttribute('title', text);
			},

			setTraffic: function (down, up) {
				trafficBox.innerHTML =
					'<span class="mtd-traffic-up">' + C.icon('arrowUp', 14) + '<b>' + mtdEsc(up) + '</b></span>' +
					'<span class="mtd-traffic-down">' + C.icon('arrowDown', 14) + '<b>' + mtdEsc(down) + '</b></span>';
				miniUp.textContent = up;
				miniDown.textContent = down;
			},

			setRefreshBusy: function (busy) {
				refreshBtn.classList.toggle('is-busy', !!busy);
				refreshBtn.disabled = !!busy;
			},

			onRefresh: function (fn) {
				refreshBtn.addEventListener('click', function () {
					if (refreshBtn.classList.contains('is-busy')) return;
					api.setRefreshBusy(true);
					Promise.resolve().then(fn).catch(function () {}).then(function () {
						api.setRefreshBusy(false);
					});
				});
			}
		};

		if (typeof opts.onRefresh === 'function') api.onRefresh(opts.onRefresh);

		/* Live header traffic on non-status pages. The status page drives the
		 * header itself from its own fast sampler, so only poll elsewhere. */
		if (active !== 'status' && window.Mt5700DeckAPI && typeof window.Mt5700DeckAPI.netrate === 'function') {
			var lastNet = null, lastNetAt = 0, netBusy = false;
			var netTimer = window.setInterval(function () {
				if (!document.body.contains(wrap)) { window.clearInterval(netTimer); return; }
				if (netBusy) return;
				netBusy = true;
				window.Mt5700DeckAPI.netrate('').then(function (res) {
					if (!res || res.success === false) return;
					var rx = Number(res.rx_bytes) || 0;
					var tx = Number(res.tx_bytes) || 0;
					var now = Date.now();
					if (lastNet && lastNetAt && now > lastNetAt && rx >= lastNet.rx && tx >= lastNet.tx) {
						var dt = (now - lastNetAt) / 1000;
						api.setTraffic(C.rate((rx - lastNet.rx) / dt), C.rate((tx - lastNet.tx) / dt));
						api.setLive('live', '实时采样中');
					}
					lastNet = { rx: rx, tx: tx };
					lastNetAt = now;
				}).catch(function () { api.setLive('wait', '速率采样暂停'); })
					.then(function () { netBusy = false; });
			}, 3000);
		}

		window.requestAnimationFrame(function () {
			window.requestAnimationFrame(function () {
				viewRoot.classList.add('view-in');
				positionSlider();
			});
		});
		var resizeTimer = null;
		window.addEventListener('resize', function () {
			if (!document.body.contains(wrap)) return;
			if (resizeTimer) window.clearTimeout(resizeTimer);
			resizeTimer = window.setTimeout(positionSlider, 120);
		});

		return api;
	}
};

var Mt5700DeckUIClass = L.Class.extend(MTD_UI);
if (typeof window !== 'undefined') window.Mt5700DeckUI = new Mt5700DeckUIClass();
return Mt5700DeckUIClass;
