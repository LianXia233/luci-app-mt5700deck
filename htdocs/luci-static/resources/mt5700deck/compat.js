// SPDX-License-Identifier: GPL-3.0-only
// Mt5700Deck compatibility & icon helpers. Public names use the MTD_ prefix.
// Icon font, rosette/ECG/FAB/brand SVGs are ported 1:1 from the reference WebUI.

'use strict';
'require baseclass';

var MTD_UI_VERSION = '1.0.6';

/* Inject the plugin stylesheet once. LuCI does not auto-load package CSS. */
if (typeof window !== 'undefined' && typeof document !== 'undefined' && !document.querySelector('link[data-mtd-css]')) {
	var mtdCss = document.createElement('link');
	mtdCss.rel = 'stylesheet';
	mtdCss.href = '/luci-static/resources/mt5700deck.css?v=' + MTD_UI_VERSION;
	mtdCss.setAttribute('data-mtd-css', MTD_UI_VERSION);
	document.head.appendChild(mtdCss);
}

/*
 * UI 文案统一翻译入口：页面以中文为源串，po/zh_Hans 维护中文翻译；
 * LuCI 浏览器提供全局 `_()`，Node/离线环境没有 `_` 时原样返回。
 */
function mtdTr(s) {
	if (typeof s !== 'string' || s === '') return s;
	if (typeof _ === 'function') {
		try { return _(s); } catch (e) { return s; }
	}
	return s;
}

/* Material Symbols ligatures — same font/system as the reference WebUI. */
var MTD_ICON_MAP = {
	dashboard: 'dashboard',
	grid: 'dashboard',
	status: 'monitor_heart',
	signal: 'monitor_heart',
	activity: 'monitor_heart',
	message: 'sms',
	terminal: 'terminal',
	settings: 'settings',
	refresh: 'autorenew',
	autorenew: 'autorenew',
	chevron: 'chevron_right',
	sync: 'sync',
	send: 'send',
	download: 'download',
	upload: 'upload',
	arrowUp: 'north',
	arrowDown: 'south',
	bolt: 'bolt',
	check: 'check_circle',
	alert: 'warning',
	warning: 'warning',
	clock: 'schedule',
	collapse: 'left_panel_close',
	sidebar: 'left_panel_close',
	sidebarOpen: 'left_panel_open',
	close: 'close',
	search: 'search',
	delete: 'delete',
	trash: 'delete',
	info: 'info',
	sim: 'sim_card',
	wifi: 'wifi',
	usb: 'usb',
	circle: 'circle',
	sun: 'light_mode',
	theme: 'dark_mode',
	auto: 'brightness_auto',
	memory: 'memory',
	layers: 'layers',
	key: 'vpn_key',
	globe: 'public',
	speed: 'speed',
	history: 'history',
	play: 'play_arrow',
	pause: 'pause',
	stop: 'stop_circle',
	edit: 'edit',
	devices: 'devices',
	security: 'security'
};

/* Self-drawn 24px stroke icons for glyphs the bundled Material Symbols subset
 * does not contain. Keeping them inline avoids the "help" fallback glyph. */
var MTD_SVG_ICONS = {
	dialpad: '<circle cx="6" cy="5" r="1.6"/><circle cx="12" cy="5" r="1.6"/><circle cx="18" cy="5" r="1.6"/>' +
		'<circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/>' +
		'<circle cx="6" cy="19" r="1.6"/><circle cx="12" cy="19" r="1.6"/><circle cx="18" cy="19" r="1.6"/>',
	lan: '<rect x="4" y="3.5" width="16" height="6" rx="1.6"/><rect x="2" y="14.5" width="8" height="6" rx="1.6"/>' +
		'<rect x="14" y="14.5" width="8" height="6" rx="1.6"/><path d="M12 9.5v2.5M6 12h12M6 12v2.5M18 12v2.5"/>',
	radar: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2"/><path d="M12 12l5.5-5.5"/>',
	event: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>',
	article: '<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14.5 3.5V8H19M9 12h7M9 15.5h7"/>',
	sms: '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z"/>' +
		'<path d="M7 10h10M7 13h6"/>',
	system_update: '<path d="M12 4v10M8 10.5l4 4 4-4"/><path d="M4.5 16.5v2.5a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-2.5"/>',
	add: '<path d="M12 5v14M5 12h14"/>',
	arrowBack: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
	chat: '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5z"/>'
};

function mtdSvgIcon(name, size) {
	var s = size || 24;
	return '<svg class="mtd-ms mtd-svg-icon" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" ' +
		'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ' +
		'aria-hidden="true">' + MTD_SVG_ICONS[name] + '</svg>';
}

function mtdIcon(name, size) {
	var s = size || 24;
	if (MTD_SVG_ICONS[name]) return mtdSvgIcon(name, s);
	var lig = MTD_ICON_MAP[name] || 'help';
	return '<span class="mtd-ms" style="font-size:' + s + 'px;width:' + s + 'px;height:' + s + 'px">' + lig + '</span>';
}

/* Smooth 10-petal Material 3 rosette path (G1 continuous, zero sharp kinks)
 * used by the status FAB and country badge — copied from reference icons.js. */
var MTD_FLOWER_PATH = (function () {
	var N = 60;
	var pts = [];
	for (var i = 0; i < N; i++) {
		var t = (i / N) * Math.PI * 2 - Math.PI / 2;
		var r = 44.5 + 3.8 * Math.cos(10 * (t + Math.PI / 2));
		pts.push([50 + r * Math.cos(t), 50 + r * Math.sin(t)]);
	}
	var d = '';
	for (var j = 0; j < N; j++) {
		var p0 = pts[j];
		var p1 = pts[(j + 1) % N];
		var mx = ((p0[0] + p1[0]) / 2).toFixed(2);
		var my = ((p0[1] + p1[1]) / 2).toFixed(2);
		if (j === 0) d += 'M' + mx + ' ' + my;
		else d += ' Q' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + ' ' + mx + ' ' + my;
	}
	var last = pts[0];
	var firstMidX = ((pts[0][0] + pts[1][0]) / 2).toFixed(2);
	var firstMidY = ((pts[0][1] + pts[1][1]) / 2).toFixed(2);
	return d + ' Q' + last[0].toFixed(2) + ' ' + last[1].toFixed(2) + ' ' + firstMidX + ' ' + firstMidY + 'Z';
})();

/* Flower/rosette blob used by the status FAB and badge. */
function mtdFlower(size, cls, withOrbit) {
	var s = size || 96;
	var orbit = withOrbit
		? '<circle class="mtd-flower-orbit" cx="50" cy="50" r="33.5" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.4" stroke-dasharray="4 7" stroke-linecap="round"/>'
		: '';
	return '<svg class="' + (cls || '') + '" viewBox="0 0 100 100" width="' + s + '" height="' + s + '" aria-hidden="true">' +
		'<path fill="currentColor" d="' + MTD_FLOWER_PATH + '"/>' + orbit + '</svg>';
}

/* Custom-drawn crisp vector Play / Pause glyphs for the status FAB. */
function mtdFabGlyph(running) {
	if (running) {
		return '<svg class="mtd-fab-svg" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">' +
			'<rect x="6.5" y="5.5" width="5" height="17" rx="2.5" fill="currentColor"/>' +
			'<rect x="16.5" y="5.5" width="5" height="17" rx="2.5" fill="currentColor"/>' +
			'</svg>';
	}
	return '<svg class="mtd-fab-svg" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">' +
		'<path fill="currentColor" d="M8.5 6.4c0-1.2 1.3-1.9 2.3-1.3l11.6 7.6c.9.6.9 2 0 2.6l-11.6 7.6c-1 .6-2.3-.1-2.3-1.3V6.4z"/>' +
		'</svg>';
}

/* Custom-drawn animated ECG heartbeat SVG for the status card header. */
function mtdStatusPulse() {
	return '<svg class="mtd-ecg-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
		'<rect x="2.5" y="4" width="19" height="16" rx="4" stroke="currentColor" stroke-width="1.7" stroke-opacity="0.35"/>' +
		'<path class="mtd-ecg-line" d="M4.5 12.5h3.4l1.8-4.2 2.4 7.8 2.1-5.2 1.4 1.6h3.9" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>' +
		'</svg>';
}

/* Neko brand SVG copied from reference index.html (gradient IDs namespaced). */
function mtdBrandSvg() {
	return '<svg class="mtd-brand-svg mtd-neko-svg" viewBox="0 0 64 64" width="34" height="34" fill="none">' +
		'<defs>' +
			'<linearGradient id="mtd-nanally-hair" x1="12" y1="6" x2="52" y2="58" gradientUnits="userSpaceOnUse">' +
				'<stop offset="0" stop-color="#ff4d79"/>' +
				'<stop offset="0.55" stop-color="#e6275a"/>' +
				'<stop offset="1" stop-color="#b81442"/>' +
			'</linearGradient>' +
			'<linearGradient id="mtd-nanally-eye" x1="0" y1="0" x2="0" y2="1">' +
				'<stop offset="0" stop-color="#7f1d1d"/>' +
				'<stop offset="0.5" stop-color="#e11d48"/>' +
				'<stop offset="1" stop-color="#fda4af"/>' +
			'</linearGradient>' +
		'</defs>' +
		'<path d="M12 31c0-13 9-21 20-21s20 8 20 21v17c0 3.2-2.6 5.5-5.6 4.6-2-.6-3.4-2.4-3.4-5.2V34H21v13.4c0 2.8-1.4 4.6-3.4 5.2-3 .9-5.6-1.4-5.6-4.6V31Z" fill="url(#mtd-nanally-hair)"/>' +
		'<path class="mtd-neko-ahoge" d="M31.5 11.5c-.5-5 3.5-8.5 8-9.5-2.8 3.2-3.5 6.4-3.2 9.5Z" fill="#ff4d79"/>' +
		'<g class="mtd-neko-ear left">' +
			'<path d="M14.5 23.5L12.5 8.5c-.3-1.8 1.6-2.9 3.1-1.9l11.2 7.2Z" fill="#3a2c32" stroke="#e11d48" stroke-width="1.2" stroke-linejoin="round"/>' +
			'<path d="M16.2 21.5l-1.1-7.8c2 1.2 4.6 3 6.8 4.8l-1.8 1.6 1 1.6-2.8-.2Z" fill="#fff5f7"/>' +
		'</g>' +
		'<g class="mtd-neko-ear right">' +
			'<path d="M49.5 23.5l2-15c.3-1.8-1.6-2.9-3.1-1.9l-11.2 7.2Z" fill="#3a2c32" stroke="#e11d48" stroke-width="1.2" stroke-linejoin="round"/>' +
			'<path d="M47.8 21.5l1.1-7.8c-2 1.2-4.6 3-6.8 4.8l1.8 1.6-1 1.6 2.8-.2Z" fill="#fff5f7"/>' +
		'</g>' +
		'<path d="M17 60c2-7.5 7.5-11 15-11s13 3.5 15 11H17Z" fill="#27272f"/>' +
		'<path d="M23 50l9 10 9-10" fill="#ffffff"/>' +
		'<path d="M23 50l3.5 9.5M41 50l-3.5 9.5" stroke="#e11d48" stroke-width="1.8" stroke-linecap="round"/>' +
		'<path d="M30.5 52h3l1 8h-5l1-8Z" fill="#27272f"/>' +
		'<rect x="28" y="45" width="8" height="6" rx="2" fill="#ffe9df"/>' +
		'<rect x="26.5" y="47.2" width="11" height="2.4" rx="1.2" fill="#27272f"/>' +
		'<rect x="30.8" y="47" width="2.4" height="2.8" rx="0.6" stroke="#d4d4d8" stroke-width="0.9"/>' +
		'<path d="M17.5 28.5c0-7.8 6.2-12.5 14.5-12.5s14.5 4.7 14.5 12.5c0 9-5.8 17.2-14.5 18.2-8.7-1-14.5-9.2-14.5-18.2Z" fill="#fff0e8"/>' +
		'<path d="M16 29.5c.8-9.5 6.8-15.5 16-15.5s15.2 6 16 15.5c-2.5-3.2-4.8-5.6-7.2-6.8l-1.5 5.8-3.6-6.5-3.7 6.2-3.7-6.2-3.6 6.5-1.5-5.8c-2.4 1.2-4.7 3.6-7.2 6.8Z" fill="url(#mtd-nanally-hair)"/>' +
		'<path d="M16 27c-1 7.2-.2 14.5 2.4 19.5.8-4.4 1-9 .6-14.5Z" fill="url(#mtd-nanally-hair)"/>' +
		'<path d="M48 27c1 7.2.2 14.5-2.4 19.5-.8-4.4-1-9-.6-14.5Z" fill="url(#mtd-nanally-hair)"/>' +
		'<g class="mtd-neko-clip" transform="rotate(-12 22 19)">' +
			'<path d="M17.5 20.5l-.5-4 2.8 1.8c1.4-.4 3-.4 4.4 0l2.8-1.8-.5 4c.8 1.5.4 3.5-1.2 4.3-2 1-4.6 1-6.6 0-1.6-.8-2-2.8-1.2-4.3Z" fill="#27272f"/>' +
			'<circle cx="20.2" cy="21.5" r="1.4" stroke="#ff4d79" stroke-width="0.9"/>' +
			'<circle cx="23.8" cy="21.5" r="1.4" stroke="#ff4d79" stroke-width="0.9"/>' +
			'<path d="M21.4 21.5h1.2" stroke="#ff4d79" stroke-width="0.8"/>' +
		'</g>' +
		'<path d="M19.5 26.2l3 2.6M22.5 26.2l-3 2.6" stroke="#27272f" stroke-width="1.4" stroke-linecap="round"/>' +
		'<g class="mtd-neko-eyes">' +
			'<g class="mtd-neko-eye left">' +
				'<path d="M20.8 31c1.6-1.7 4.6-1.7 6.2 0" stroke="#2b2d42" stroke-width="1.9" stroke-linecap="round"/>' +
				'<ellipse cx="23.9" cy="33.8" rx="2.7" ry="3.3" fill="url(#mtd-nanally-eye)"/>' +
				'<circle cx="23.9" cy="34" r="1.35" fill="#450a0a"/>' +
				'<circle cx="25" cy="32.2" r="1.1" fill="#ffffff"/>' +
				'<circle cx="22.8" cy="35.6" r="0.6" fill="#ffffff" fill-opacity="0.9"/>' +
			'</g>' +
			'<g class="mtd-neko-eye right">' +
				'<path d="M37 31c1.6-1.7 4.6-1.7 6.2 0" stroke="#2b2d42" stroke-width="1.9" stroke-linecap="round"/>' +
				'<ellipse cx="40.1" cy="33.8" rx="2.7" ry="3.3" fill="url(#mtd-nanally-eye)"/>' +
				'<circle cx="40.1" cy="34" r="1.35" fill="#450a0a"/>' +
				'<circle cx="41.2" cy="32.2" r="1.1" fill="#ffffff"/>' +
				'<circle cx="39" cy="35.6" r="0.6" fill="#ffffff" fill-opacity="0.9"/>' +
			'</g>' +
		'</g>' +
		'<g stroke="#3f3f46" stroke-width="1.35">' +
			'<circle cx="23.9" cy="34" r="5.3"/>' +
			'<circle cx="40.1" cy="34" r="5.3"/>' +
			'<path d="M29.2 33.8c1.5-.8 4.1-.8 5.6 0"/>' +
			'<path d="M18.6 33.2l-2-.8M45.4 33.2l2-.8" stroke-linecap="round"/>' +
		'</g>' +
		'<ellipse cx="21" cy="38.2" rx="2.5" ry="1.2" fill="#fb7185" fill-opacity="0.55"/>' +
		'<ellipse cx="43" cy="38.2" rx="2.5" ry="1.2" fill="#fb7185" fill-opacity="0.55"/>' +
		'<path d="M29.5 40.5c1 .9 2 .9 2.5 0 .5.9 1.5.9 2.5 0" stroke="#be123c" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>' +
		'</svg>';
}

function mtdBytes(value) {
	var v = Number(value) || 0;
	if (v < 1024) return Math.round(v) + ' B';
	var units = ['KB', 'MB', 'GB', 'TB', 'PB'];
	var n = v, i = -1;
	do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
	return (n >= 100 ? n.toFixed(0) : n.toFixed(1)) + ' ' + units[i];
}

function mtdSplitBytes(value) {
	var v = Number(value) || 0;
	if (v < 1024) return { value: String(Math.round(v)), unit: 'B' };
	var units = ['KB', 'MB', 'GB', 'TB', 'PB'];
	var n = v, i = -1;
	do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
	return { value: n >= 100 ? n.toFixed(0) : n.toFixed(1), unit: units[i] };
}

var MTD_COMPAT = {
	version: MTD_UI_VERSION,
	tr: mtdTr,
	icon: mtdIcon,
	map: MTD_ICON_MAP,
	flower: mtdFlower,
	fabGlyph: mtdFabGlyph,
	statusPulse: mtdStatusPulse,
	brandSvg: mtdBrandSvg,

	esc: function (value) {
		return String(value == null ? '' : value)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	},

	bytes: mtdBytes,
	splitBytes: mtdSplitBytes,

	rate: function (bytesPerSec) {
		var split = mtdSplitBytes(bytesPerSec);
		return split.value + ' ' + split.unit + '/s';
	},

	count: function (value) {
		var v = Number(value) || 0;
		if (v >= 10000) return (v / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
		if (v >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
		return String(v);
	},

	duration: function (seconds) {
		var s = Math.max(0, Math.floor(Number(seconds) || 0));
		var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
		function pad(x) { return String(x).padStart(2, '0'); }
		if (h > 24) {
			var days = Math.floor(h / 24);
			return days + ' 天 ' + pad(h % 24) + ':' + pad(m) + ':' + pad(sec);
		}
		return pad(h) + ':' + pad(m) + ':' + pad(sec);
	},

	/* seconds epoch -> HH:MM:SS */
	clock: function (ts) {
		var d = new Date((Number(ts) || 0) * 1000);
		function pad(x) { return String(x).padStart(2, '0'); }
		if (isNaN(d.getTime())) return '--:--:--';
		return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
	},

	/* ms (or Date-parsable) timestamp -> HH:MM:SS */
	time: function (value) {
		if (value == null || value === '') return '--:--:--';
		var d = new Date(Number(value));
		if (isNaN(d.getTime())) return '--:--:--';
		function pad(x) { return String(x).padStart(2, '0'); }
		return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
	},

	clamp: function (value, min, max) {
		return Math.max(min, Math.min(max, Number(value) || 0));
	}
};

var Mt5700DeckCompatClass = L.Class.extend(MTD_COMPAT);
if (typeof window !== 'undefined') window.Mt5700DeckCompat = new Mt5700DeckCompatClass();
return Mt5700DeckCompatClass;
