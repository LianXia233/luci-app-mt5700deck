// SPDX-License-Identifier: GPL-3.0-only
// Mt5700Deck - live status dashboard (reference-cloned dashboard anatomy).

'use strict';
'require view';
'require mt5700deck/compat';
'require mt5700deck/api';
'require mt5700deck/ui';
'require mt5700deck/legacy/parse';
/* global L, Mt5700DeckCompat, Mt5700DeckAPI, Mt5700DeckUI, Parse */

function mtdFirstData(item) {
	if (!item) return '';
	if (item.data != null) return String(item.data);
	if (item.raw_data != null) return String(item.raw_data);
	if (item.error != null) return String(item.error);
	return '';
}

function mtdBatItem(bat, idx) {
	return (bat && bat.items && bat.items[idx]) || null;
}

/* ---- AT response parsing (values follow the module manual) ---- */
function mtdAtData(data, cmd) {
	if (!data) return null;
	var m = String(data).match(new RegExp(cmd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':\\s*([^\\r\\n]+)'));
	return m ? m[1].trim() : null;
}

function mtdConvRsrp(raw) { return raw === 0 ? -140 : (raw >= 97 ? -44 : -140 + raw); }
function mtdConvRsrq(raw) { return raw === 0 ? -19.5 : (raw >= 34 ? -3 : -19.5 + raw * 0.5); }
function mtdConvSinr(raw) {
	var v = raw === 0 ? -20 : (raw >= 251 ? 30 : -20 + raw * 0.2);
	v = Math.min(30, Math.max(-20, v));
	return Math.round(v * 10) / 10;
}
function mtdConvRssi(raw) { return raw === 0 ? -120 : (raw >= 96 ? -25 : -121 + raw); }

function mtdParseHcsq(text) {
	var str = mtdAtData(text, '^HCSQ');
	if (!str) return null;
	var p = str.split(',');
	var mode = p[0] ? p[0].replace(/"/g, '').trim() : '';
	var net = /NR/.test(mode) ? 'NR' : (/LTE/.test(mode) ? 'LTE' : (/WCDMA/.test(mode) ? 'WCDMA' : (/GSM/.test(mode) ? 'GSM' : mode)));
	function pick(i, conv) {
		if (i >= p.length) return null;
		var v = parseInt(p[i], 10);
		if (isNaN(v) || v === 255) return null;
		return conv(v);
	}
	var out = { mode: net, rssi: null, rsrp: null, rsrq: null, sinr: null };
	if (net === 'NR') {
		out.rsrp = pick(1, mtdConvRsrp);
		out.sinr = pick(2, mtdConvSinr);
		out.rsrq = pick(3, mtdConvRsrq);
	} else if (net === 'LTE') {
		out.rssi = pick(1, mtdConvRssi);
		out.rsrp = pick(2, mtdConvRsrp);
		out.sinr = pick(3, mtdConvSinr);
		out.rsrq = pick(4, mtdConvRsrq);
	} else {
		out.rssi = pick(1, mtdConvRssi);
	}
	return out;
}

function mtdSysMode(code) {
	var table = { '1': 'GSM', '3': 'WCDMA', '6': 'LTE', '7': 'NR' };
	return table[String(code).trim()] || String(code || '');
}

function mtdParseHfreq(text) {
	var out = [];
	if (!text) return out;
	String(text).split('\n').forEach(function (line) {
		var m = line.match(/\^HFREQINFO:\s*(.+)/);
		if (!m) return;
		var p = m[1].split(',').map(function (s) { return s.trim(); });
		if (p.length < 9 || (p.length - 2) % 7 !== 0) return;
		var sys = mtdSysMode(p[1]);
		for (var off = 2; off < p.length; off += 7) {
			var g = p.slice(off, off + 7);
			out.push({
				sysMode: sys,
				band: g[0] || '',
				dlFcn: g[1] || '',
				dlFreqKHz: parseInt(g[2], 10) || 0,
				dlBwKHz: parseInt(g[3], 10) || 0
			});
		}
	});
	return out;
}

function mtdParseC5greg(text) {
	var m = String(text || '').match(/\+C5GREG:\s*([^\r\n]+)/);
	if (!m) return null;
	var p = m[1].split(',').map(function (s) { return s.trim().replace(/^"|"$/g, ''); });
	var stat = parseInt(p[1], 10);
	var statText = { 0: '未注册', 1: '已注册（本地）', 2: '搜索中', 3: '被拒绝', 4: '未知', 5: '已注册（漫游）' }[stat] || '未知';
	return {
		stat: statText,
		statCode: stat,
		registered: stat === 1 || stat === 5,
		tac: p[2] || '',
		ci: p[3] || ''
	};
}

/* ^EONS: <mode>,<mccmnc>,"","",0,"<UCS2 hex>" */
function mtdParseEons(text) {
	var m = String(text || '').match(/\^EONS:\s*([^\r\n]+)/);
	if (!m) return null;
	var p = m[1].split(',');
	var code = (p[1] || '').replace(/"/g, '').trim();
	var hex = (p[5] || '').replace(/"/g, '').trim();
	var name = '';
	if (/^(?:[0-9A-Fa-f]{4})+$/.test(hex)) {
		var s = '';
		for (var i = 0; i < hex.length; i += 4) {
			var unit = parseInt(hex.substr(i, 4), 16);
			if (unit >= 0xD800 && unit <= 0xDBFF && i + 4 < hex.length) {
				var low = parseInt(hex.substr(i + 4, 4), 16);
				if (low >= 0xDC00 && low <= 0xDFFF) {
					s += String.fromCharCode(unit, low);
					i += 4;
					continue;
				}
			}
			s += String.fromCharCode(unit);
		}
		name = s.replace(/\u0000/g, '').trim();
	}
	var table = { '46000': '中国移动', '46001': '中国联通', '46002': '中国移动', '46003': '中国电信', '46011': '中国电信', '46013': '中国电信' };
	return { code: code, name: name || table[code] || '' };
}

function mtdParseTemp(text) {
	var m = String(text || '').match(/\^CHIPTEMP:\s*([^\r\n]+)/);
	if (!m) return null;
	var f = m[1].split(',');
	var v = parseInt(f[8] != null ? f[8] : f[0], 10);
	if (isNaN(v) || v >= 65535) return null;
	return Math.round(v) / 10;
}

function mtdCompressIPv6(groups) {
	var bestStart = -1, bestLen = 0, start = -1, len = 0;
	groups.forEach(function (g, i) {
		if (g === '0') {
			if (start < 0) start = i;
			len += 1;
			if (len > bestLen) { bestLen = len; bestStart = start; }
		} else {
			start = -1;
			len = 0;
		}
	});
	if (bestLen < 2) return groups.join(':');
	return groups.slice(0, bestStart).join(':') + '::' + groups.slice(bestStart + bestLen).join(':');
}

function mtdFormatPdpAddress(raw) {
	var parts = String(raw || '').split('.').map(function (v) { return Number(v); });
	if (parts.length === 4 && parts.every(function (n) { return Number.isInteger(n) && n >= 0 && n <= 255; }))
		return { address: parts.join('.'), family: 'IPv4' };
	if (parts.length === 16 && parts.every(function (n) { return Number.isInteger(n) && n >= 0 && n <= 255; })) {
		var groups = [];
		for (var i = 0; i < 16; i += 2)
			groups.push(((parts[i] << 8) | parts[i + 1]).toString(16));
		return { address: mtdCompressIPv6(groups), family: 'IPv6' };
	}
	return { address: raw, family: String(raw).indexOf(':') >= 0 ? 'IPv6' : '未知' };
}

/* AT+CGPADDR 一行可能同时携带 IPv4/IPv6，不能只取第一个引号字段。 */
function mtdParsePdpAddresses(text) {
	var out = [];
	String(text || '').split(/\r?\n/).forEach(function (line) {
		var cidMatch = line.match(/\+CGPADDR:\s*(\d+)/i);
		if (!cidMatch) return;
		var cid = parseInt(cidMatch[1], 10);
		var re = /"([^"]*)"/g, m;
		while ((m = re.exec(line)) !== null) {
			var raw = m[1].trim();
			if (raw) out.push(Object.assign({ cid: cid }, mtdFormatPdpAddress(raw)));
		}
	});
	return out;
}

function mtdParseCgpaddr(text) {
	var addrs = mtdParsePdpAddresses(text);
	var v4 = addrs.filter(function (a) { return a.family === 'IPv4'; })[0];
	return (v4 || addrs[0] || {}).address || null;
}

/* IMS/MMS/SUPL 等是模组预留专用承载，不能当作用户主数据 APN。 */
function mtdIsNonDataApn(apn) {
	var a = String(apn || '').trim().toLowerCase();
	if (!a) return false;
	if (/^(ims|xcap|sos|emergency|mms|supl|dun|fota|cbs|ia)([.\-_]|$)/.test(a)) return true;
	return /(^|[.\-_])ims([.\-_]|$)/.test(a);
}

/* +CGDCONT: <cid>,"<pdp type>","<apn>",...；空 APN 也合法，表示由核心网分配。 */
function mtdParseApn(text) {
	var picked = null;
	String(text || '').split(/\r?\n/).forEach(function (line) {
		var m = line.trim().match(/\+CGDCONT:\s*(\d+)\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"/i);
		if (!m || mtdIsNonDataApn(m[3])) return;
		var entry = { cid: m[1], type: m[2], apn: m[3] || '' };
		if (!picked || (String(picked.cid) !== '1' && entry.cid === '1')) picked = entry;
	});
	return picked;
}

function mtdParseCgreg(text) {
	var m = String(text || '').match(/\+CGREG:\s*\d+\s*,\s*(\d+)/i);
	if (!m) return null;
	var code = parseInt(m[1], 10);
	var textMap = { 0: '未注册', 1: '已注册（本地）', 2: '搜索中', 3: '被拒绝', 4: '未知', 5: '已注册（漫游）' };
	return { statCode: code, stat: textMap[code] || ('状态 ' + code), registered: code === 1 || code === 5 };
}

/* AT^DHCP? 地址字段为小端十六进制 IPv4。 */
function mtdHexToIP(hex) {
	var clean = String(hex || '').replace(/"/g, '').trim();
	if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) return clean;
	if (!/^[0-9A-Fa-f]+$/.test(clean)) return '';
	if (clean.length !== 8) clean = ('00000000' + clean).slice(-8);
	var bytes = [];
	for (var i = 0; i < 8; i += 2) bytes.push(parseInt(clean.substr(i, 2), 16) || 0);
	while (bytes.length < 4) bytes.push(0);
	return bytes.reverse().join('.');
}

function mtdParseDhcp(text) {
	var str = mtdAtData(text, '^DHCP');
	if (!str) return null;
	var d = str.split(',');
	if (d.length < 6) return null;
	return {
		ipv4: mtdHexToIP(d[0]),
		gateway: mtdHexToIP(d[2]),
		dns1: mtdHexToIP(d[4]),
		dns2: mtdHexToIP(d[5])
	};
}

function mtdFmtKbps(kbps) {
	var v = Number(kbps);
	if (!isFinite(v) || v <= 0) return '';
	if (v >= 1000) return (Math.round((v / 1000) * 10) / 10) + ' Mbps';
	return Math.round(v) + ' Kbps';
}

function mtdCleanIccid(text) {
	return String(text || '').replace(/[\r\n]+OK\s*$/i, '').replace(/^OK\s*/i, '').replace(/^\^ICCID:\s*/i, '').trim();
}

function mtdFmtBand(carrier) {
	if (!carrier || !carrier.band) return '--';
	var band = String(carrier.band);
	if (carrier.sysMode === 'NR') return band.indexOf('n') === 0 ? band : 'n' + band;
	if (carrier.sysMode === 'LTE') return band.indexOf('B') === 0 ? band : 'B' + band;
	return band;
}

function mtdFmtFreq(khz) {
	if (!khz) return '--';
	return (khz / 1000).toFixed(1) + ' MHz';
}

function mtdFmtBw(khz) {
	if (!khz) return '--';
	return (khz / 1000).toFixed(1) + ' MHz';
}

function mtdFmtSignal(v, unit) {
	return v == null ? '--' : v + ' ' + unit;
}

function mtdSignalIconSvg() {
	var heights = [10, 16, 22, 28, 34];
	var bars = '';
	for (var i = 0; i < heights.length; i++) {
		bars += '<rect class="mtd-signal-bar" data-bar="' + i + '"' +
			' x="' + (12 + i * 8) + '" y="' + (48 - heights[i]) + '"' +
			' width="5.5" height="' + heights[i] + '" rx="2.75"></rect>';
	}
	return '<svg class="mtd-signal-svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
		'<g class="mtd-signal-bars">' + bars + '</g>' +
		'<path class="mtd-signal-slash" d="M15 49 L49 15"></path>' +
	'</svg>';
}

return L.view.extend({
	render: function () {
		var C = window.Mt5700DeckCompat;
		var UI = window.Mt5700DeckUI;
		var API = window.Mt5700DeckAPI;
		var shell = UI.shell('状态总览', '模组链路、射频与流量的实时快照', 'status');

		/* ---------------- row 1: status card + down/up speed cards ---------------- */
		var row1 = document.createElement('div');
		row1.className = 'mtd-dash-row';

		var statusCard = document.createElement('section');
		statusCard.className = 'mtd-card mtd-status-card mtd-span-2';
		statusCard.setAttribute('data-role', 'status');
		statusCard.innerHTML =
			'<div class="mtd-status-inner">' +
				'<div class="mtd-status-main">' +
					'<div class="mtd-status-head">' +
						'<span class="mtd-glyph">' + C.statusPulse() + '</span>' +
						'<span class="mtd-card-title">状态</span>' +
						'<span class="mtd-chip" data-role="state-chip"><i class="mtd-chip-dot"></i>等待采样</span>' +
					'</div>' +
					'<div class="mtd-status-ip-row mtd-hero-id-row">' +
						'<button class="mtd-country-badge mtd-pressable" data-role="badge" type="button" aria-label="立即采样" title="点击立即采样">' +
							C.flower(52, 'mtd-flower-mask') +
							'<span class="mtd-country-code" data-role="mode">--</span>' +
						'</button>' +
					'<div class="mtd-ip-stack">' +
						'<span class="mtd-hero-eyebrow">模组型号</span>' +
						'<button class="mtd-ip-text" data-role="headline" type="button" title="点击复制模组标识">读取中…</button>' +
						'<div class="mtd-ip6" data-role="subline">ICCID --</div>' +
						'<span class="mtd-hero-operator" data-role="operator">等待网络注册</span>' +
					'</div>' +
					'<div class="mtd-start-toggle mtd-signal-orb is-running" data-role="fab" title="实时信号状态" role="img" aria-label="等待信号采样">' +
						C.flower(90, 'mtd-flower-bg', true) +
						'<span class="mtd-signal-icon" data-role="signal-icon" data-level="-1" data-tone="unknown">' +
							mtdSignalIconSvg() +
						'</span>' +
					'</div>' +
				'</div>' +
				'<div class="mtd-hero-metrics" data-role="metrics">' +
					'<div class="mtd-hero-metric" data-role="rsrp-tile" data-tone="unknown">' +
						'<span class="mtd-hero-metric-label">RSRP 接收功率</span>' +
						'<div class="mtd-hero-metric-value"><b data-role="rsrp">--</b><em>dBm</em></div>' +
						'<small data-role="rsrp-note">等待采样</small>' +
					'</div>' +
					'<div class="mtd-hero-metric" data-role="sinr-tile" data-tone="unknown">' +
						'<span class="mtd-hero-metric-label">SINR 信噪比</span>' +
						'<div class="mtd-hero-metric-value"><b data-role="sinr">--</b><em>dB</em></div>' +
						'<small data-role="sinr-note">等待采样</small>' +
					'</div>' +
					'<div class="mtd-hero-metric" data-role="band-tile" data-tone="plain">' +
						'<span class="mtd-hero-metric-label">主小区频段</span>' +
						'<div class="mtd-hero-metric-value is-text"><b data-role="band">--</b></div>' +
						'<small data-role="band-note">等待驻网</small>' +
					'</div>' +
					'<div class="mtd-hero-metric" data-role="sim-tile" data-tone="unknown">' +
						'<span class="mtd-hero-metric-label">SIM 卡状态</span>' +
						'<div class="mtd-hero-metric-value is-text"><b data-role="sim">--</b></div>' +
						'<small data-role="sim-note">等待检测</small>' +
					'</div>' +
				'</div>' +
					'<div class="mtd-status-cells">' +
						'<div class="mtd-status-cell"><div class="mtd-status-cell-label">上次采样</div>' +
							'<div class="mtd-status-cell-value" data-role="sampled">--:--:--</div></div>' +
						'<div class="mtd-status-cell"><div class="mtd-status-cell-label">数据接口</div>' +
							'<div class="mtd-status-cell-value is-muted" data-role="iface">--</div></div>' +
					'</div>' +
				'</div>' +
			'</div>';

		var speedDown = UI.speedCard('下载速率', 'arrowDown', 'down', 'mtd-span-1');
		var speedUp = UI.speedCard('上传速率', 'arrowUp', 'up', 'mtd-span-1');
		var speedPair = document.createElement('div');
		speedPair.className = 'mtd-speed-pair';
		speedPair.appendChild(speedUp);
		speedPair.appendChild(speedDown);
		/* One shared chart for the merged mobile card: both series overlaid. */
		var dualChart = document.createElement('div');
		dualChart.className = 'mtd-speed-dual-chart';
		dualChart.setAttribute('data-role', 'dual-chart');
		speedPair.appendChild(dualChart);
		row1.appendChild(statusCard);
		row1.appendChild(speedPair);
		shell.body.appendChild(row1);

		/* ---------------- row 2: usage card + modem info card ---------------- */
		var row2 = document.createElement('div');
		row2.className = 'mtd-dash-row';
		var usageCard = UI.card('流量统计', 'clock', {
			cls: 'mtd-span-2 mtd-usage-card',
			end: '<button class="mtd-btn mtd-btn-sm mtd-pressable" data-role="reset-usage" type="button">' + C.icon('autorenew', 16) + '清零</button>'
		});
		usageCard.body.innerHTML =
			'<div class="mtd-profile-usage" data-role="usage-body">' + UI.empty('正在读取流量统计', 'clock') + '</div>';
		var infoCard = UI.card('模组信息', 'terminal', { cls: 'mtd-span-2 mtd-info-card' });
		infoCard.body.innerHTML =
			'<div data-role="info-body">' + UI.empty('正在读取模组信息', 'terminal') + '</div>';
		row2.appendChild(usageCard);
		row2.appendChild(infoCard);
		shell.body.appendChild(row2);

		var detailCard = UI.card('网络详情', 'sim', { cls: 'mtd-span-4 mtd-info-card mtd-detail-card' });
		detailCard.body.innerHTML =
			'<div class="mtd-detail-tabs" role="tablist" aria-label="网络详情分类">' +
				'<button class="mtd-detail-tab is-active" type="button" data-tab="net">网络信息</button>' +
				'<button class="mtd-detail-tab" type="button" data-tab="device">设备信息</button>' +
				'<button class="mtd-detail-tab" type="button" data-tab="sim">SIM 卡信息</button>' +
				'<button class="mtd-detail-tab" type="button" data-tab="apn">APN 信息</button>' +
			'</div>' +
			'<div class="mtd-detail-body" data-role="detail-body"></div>';
		shell.body.appendChild(detailCard);

		var detailData = {
			mode: '', operator: '', reg: '', plmn: '', roaming: '', tacCi: '', temp: '', iface: '',
			model: '', manufacturer: '', firmware: '', imei: '',
			simStatus: '', imsi: '', iccid: '', qos: '', subRate: '',
			apn: '', cid: '', pdpType: '', ipv4: '', ipv6: '', gateway: '', dns: ''
		};
		var detailTab = 'net';

		function mtdDetailValue(v) {
			if (v == null) return '--';
			var s = String(v).trim();
			return (!s || s === '0.0.0.0' || s === '读取中...') ? '--' : s;
		}

		function renderDetail() {
			var body = detailCard.querySelector('[data-role="detail-body"]');
			if (!body) return;
			var d = detailData;
			function kv(label, value) { return UI.kv(label, mtdDetailValue(value)); }
			var html = '';

			if (detailTab === 'device') {
				html =
					kv('模组型号', d.model) +
					kv('制造厂商', d.manufacturer) +
					kv('固件版本', d.firmware) +
					kv('模组 IMEI', d.imei) +
					kv('芯片温度', d.temp === '' ? '' : d.temp + ' ℃') +
					kv('数据通信接口', d.iface);
			} else if (detailTab === 'sim') {
				html =
					kv('SIM 卡状态', d.simStatus) +
					kv('运营商代码 (PLMN)', d.plmn) +
					kv('网络注册与漫游', d.roaming) +
					kv('签约速率', d.subRate) +
					kv('QoS 等级 (5QI/QCI)', d.qos) +
					kv('IMSI', d.imsi) +
					kv('ICCID', d.iccid);
			} else if (detailTab === 'apn') {
				html =
					kv('APN 接入点', d.apn === '' ? '默认（核心网自动分配）' : d.apn) +
					kv('数据通道 (CID)', d.cid === '' ? '' : 'CID ' + d.cid) +
					kv('协议类型', d.pdpType) +
					kv('本机 IPv4', d.ipv4) +
					kv('本机 IPv6', d.ipv6) +
					kv('网关地址', d.gateway) +
					kv('DNS 服务器', d.dns);
			} else {
				html =
					kv('网络制式', d.mode) +
					kv('运营商', d.operator) +
					kv('注册状态', d.reg) +
					kv('PLMN / 漫游', [d.plmn, d.roaming].filter(Boolean).join(' · ')) +
					kv('TAC / CI', d.tacCi) +
					kv('芯片温度', d.temp === '' ? '' : d.temp + ' ℃') +
					kv('数据通信接口', d.iface) +
					kv('IPv4 / IPv6', [d.ipv4, d.ipv6].filter(Boolean).join(' / '));
			}

			body.innerHTML = '<div class="mtd-detail-grid">' + html + '</div>';
			var tabs = detailCard.querySelectorAll('.mtd-detail-tab');
			for (var i = 0; i < tabs.length; i++)
				tabs[i].classList.toggle('is-active', tabs[i].getAttribute('data-tab') === detailTab);
		}

		detailCard.querySelector('.mtd-detail-tabs').addEventListener('click', function (ev) {
			var btn = ev.target && ev.target.closest ? ev.target.closest('.mtd-detail-tab') : null;
			if (!btn) return;
			detailTab = btn.getAttribute('data-tab') || 'net';
			renderDetail();
		});

		function mtdBatchText(batch, cmd) {
			var items = (batch && batch.items) || [];
			for (var i = 0; i < items.length; i++) {
				if (String(items[i].cmd || '').toUpperCase() === String(cmd).toUpperCase())
					return mtdFirstData(items[i]);
			}
			return '';
		}

		/* 签约速率只查询数据承载 CID；DSAMBR 优先，C5GQOSRDP Session-AMBR 兜底。 */
		function loadContract(cid) {
			var dataCid = parseInt(cid || '1', 10);
			if (!isFinite(dataCid) || dataCid <= 0) dataCid = 1;
			return API.batch(['AT^DSAMBR=' + dataCid, 'AT+C5GQOSRDP=' + dataCid])
				.then(function (batch) {
					var P = window.Parse;
					var ds = P && P.parseDsambr ? P.parseDsambr(mtdBatchText(batch, 'AT^DSAMBR=' + dataCid)) : null;
					var q = P && P.parseC5gQosRdp ? P.parseC5gQosRdp(mtdBatchText(batch, 'AT+C5GQOSRDP=' + dataCid)) : null;

					if (ds && ds.cid === dataCid && (ds.dlAmbr || ds.ulAmbr)) {
						var dl = mtdFmtKbps(ds.dlAmbr), ul = mtdFmtKbps(ds.ulAmbr);
						detailData.subRate = (ul || dl) ? ('↑ ' + (ul || '--') + ' / ↓ ' + (dl || '--')) : '';
					}

					if (q && q.cid === dataCid) {
						detailData.qos = (q.qci != null && q.qci !== 0) ? String(q.qci) : '';
						if (!detailData.subRate && (q.ambrDl || q.ambrUl)) {
							var qDl = mtdFmtKbps(q.ambrDl), qUl = mtdFmtKbps(q.ambrUl);
							detailData.subRate = (qUl || qDl) ? ('↑ ' + (qUl || '--') + ' / ↓ ' + (qDl || '--')) : '';
						}
					}
				})
				.catch(function () { /* 首轮失败保持“未上报”，下轮只读查询自动重试 */ })
				.then(function () { renderDetail(); });
		}

		renderDetail();

		/* ---------------- state & polling ---------------- */
		var rxHistory = [];
		var txHistory = [];
		var rxPeak = 0, txPeak = 0;
		var last = null, lastAt = 0;
		var refreshInFlight = false;
		var readyState = false;

		function signalLevel(rsrp) {
			if (rsrp == null) return -1;
			if (rsrp >= -80) return 4;
			if (rsrp >= -90) return 3;
			if (rsrp >= -100) return 2;
			if (rsrp >= -110) return 1;
			return 0;
		}

		function signalQuality(rsrp) {
			if (rsrp == null) return { label: '等待采样', tone: 'unknown' };
			if (rsrp >= -80) return { label: '信号极佳', tone: 'good' };
			if (rsrp >= -90) return { label: '信号优秀', tone: 'good' };
			if (rsrp >= -100) return { label: '信号良好', tone: 'fair' };
			if (rsrp >= -110) return { label: '信号一般', tone: 'fair' };
			return { label: '信号较弱', tone: 'weak' };
		}

		function mtdSinrQuality(sinr) {
			if (sinr == null) return { label: '等待采样', tone: 'unknown' };
			if (sinr >= 20) return { label: '信噪比优秀', tone: 'good' };
			if (sinr >= 13) return { label: '信噪比良好', tone: 'good' };
			if (sinr >= 0) return { label: '信噪比一般', tone: 'fair' };
			return { label: '干扰较强', tone: 'weak' };
		}

		function setHeroMetric(role, value, note, tone) {
			var tile = statusCard.querySelector('[data-role="' + role + '-tile"]');
			var valueEl = statusCard.querySelector('[data-role="' + role + '"]');
			var noteEl = statusCard.querySelector('[data-role="' + role + '-note"]');
			if (valueEl) valueEl.textContent = value;
			if (noteEl) noteEl.textContent = note;
			if (tile && tone) tile.setAttribute('data-tone', tone);
		}

		function paintSignal(hcsq) {
			var orb = statusCard.querySelector('[data-role="fab"]');
			var icon = statusCard.querySelector('[data-role="signal-icon"]');
			var rsrp = hcsq && hcsq.rsrp != null ? hcsq.rsrp : null;
			var lvl = signalLevel(rsrp);
			var quality = signalQuality(rsrp);
			var toneClass = lvl < 0 ? 'is-unknown' : lvl >= 3 ? 'is-strong' : lvl >= 2 ? 'is-fair' : 'is-weak';

			orb.className = 'mtd-start-toggle mtd-signal-orb is-running ' + toneClass;
			orb.setAttribute('aria-label', '信号状态：' + quality.label);

			if (icon) {
				var bars = icon.querySelectorAll('.mtd-signal-bar');
				icon.setAttribute('data-level', String(lvl));
				icon.setAttribute('data-tone', quality.tone);
				for (var i = 0; i < bars.length; i++) {
					var lit = rsrp != null && i <= lvl;
					bars[i].classList.toggle('is-lit', lit);
				}
			}
		}

		function paintRunning() {
			statusCard.classList.add('is-running');
			var chip = statusCard.querySelector('[data-role="state-chip"]');
			chip.className = 'mtd-chip ' + (readyState ? 'is-ok' : 'is-warn');
			chip.innerHTML = '<i class="mtd-chip-dot"></i>' + (readyState ? '在线' : '未就绪');
		}

		function refreshRate() {
			return API.netrate('').then(function (res) {
				if (!res || res.success === false) throw new Error((res && res.error) || '接口计数不可用');
				var rx = Number(res.rx_bytes) || 0;
				var tx = Number(res.tx_bytes) || 0;
				var now = Date.now();
				var down = 0, up = 0;
				if (last && lastAt && now > lastAt && rx >= last.rx && tx >= last.tx) {
					var dt = (now - lastAt) / 1000;
					down = (rx - last.rx) / dt;
					up = (tx - last.tx) / dt;
				}
				last = { rx: rx, tx: tx };
				lastAt = now;
				rxHistory.push(down);
				txHistory.push(up);
				if (rxHistory.length > 60) rxHistory.shift();
				if (txHistory.length > 60) txHistory.shift();
				rxPeak = Math.max(rxPeak, down);
				txPeak = Math.max(txPeak, up);

				var d = C.splitBytes(down), u = C.splitBytes(up);
				UI.countUp(speedDown.valueEl, Number(d.value), function (v) { return v.toFixed(1); });
				speedDown.unitEl.textContent = d.unit + '/s';
				speedDown.peakEl.textContent = '峰值 ' + C.rate(rxPeak);
				speedDown.totalEl.textContent = '累计 ' + C.bytes(rx);
				UI.countUp(speedUp.valueEl, Number(u.value), function (v) { return v.toFixed(1); });
				speedUp.unitEl.textContent = u.unit + '/s';
				speedUp.peakEl.textContent = '峰值 ' + C.rate(txPeak);
				speedUp.totalEl.textContent = '累计 ' + C.bytes(tx);

				UI.renderChart(speedDown.chartEl, rxHistory, { minScale: 8192 });
				UI.renderChart(speedUp.chartEl, txHistory, { minScale: 8192 });
				UI.renderDualChart(speedPair.querySelector('[data-role="dual-chart"]'), txHistory, rxHistory, { minScale: 8192 });
				shell.setTraffic(C.rate(down), C.rate(up));
				shell.setLive('live', '实时采样中');
				statusCard.querySelector('[data-role="iface"]').textContent = res.device || '--';
			}).catch(function (err) {
				shell.setLive('wait', (err && err.message) || '等待数据');
			});
		}

		function refreshDevice() {
			var CMDS = ['ATI', 'AT^HCSQ?', 'AT^HFREQINFO?', 'AT+C5GREG?', 'AT+CPIN?',
				'AT^ICCID?', 'AT^EONS=2', 'AT^CHIPTEMP?', 'AT+CGDCONT?', 'AT+CGPADDR',
				'AT+CIMI', 'AT+CGSN', 'AT+CGMR', 'AT+CGREG?', 'AT^DHCP?'];
			return Promise.all([
				API.batch(CMDS).catch(function () { return null; }),
				API.usb().catch(function () { return null; })
			]).then(function (all) {
				var bat = all[0] || {};
				var usb = all[1] || {};
				var map = {};
				(bat.items || []).forEach(function (it) { map[String(it.cmd || '').toUpperCase()] = mtdFirstData(it); });

				var ati = map['ATI'] || '';
				var hcsq = mtdParseHcsq(map['AT^HCSQ?']);
				var carriers = mtdParseHfreq(map['AT^HFREQINFO?']);
				var reg = mtdParseC5greg(map['AT+C5GREG?']);
				var cpin = map['AT+CPIN?'] || '';
				var iccid = mtdCleanIccid(map['AT^ICCID?']);
				var eons = mtdParseEons(map['AT^EONS=2']);
				var operator = eons ? (eons.name ? eons.name + (eons.code ? ' (' + eons.code + ')' : '') : eons.code) : '';
				var temp = mtdParseTemp(map['AT^CHIPTEMP?']);
				var cgreg = mtdParseCgreg(map['AT+CGREG?']);
				var apnEntry = mtdParseApn(map['AT+CGDCONT?']);
				var pdpAddrs = mtdParsePdpAddresses(map['AT+CGPADDR']);
				var dataAddrs = apnEntry
					? pdpAddrs.filter(function (a) { return String(a.cid) === String(apnEntry.cid); })
					: [];
				if (!dataAddrs.length) dataAddrs = pdpAddrs;
				var pdpV4 = dataAddrs.filter(function (a) { return a.family === 'IPv4'; })[0];
				var pdpV6 = dataAddrs.filter(function (a) { return a.family === 'IPv6'; })[0];
				var dhcp = mtdParseDhcp(map['AT^DHCP?']);
				var ipv4 = (dhcp && dhcp.ipv4) || (pdpV4 && pdpV4.address) || '';
				var ipv6 = (pdpV6 && pdpV6.address) || '';
				var dnsList = dhcp ? [dhcp.dns1, dhcp.dns2].filter(function (v) {
					return v && v !== '0.0.0.0';
				}) : [];

				var atiManufacturer = (ati.match(/Manufacturer:\s*([^\r\n]+)/i) || [])[1];
				var atiRevision = (ati.match(/Revision:\s*([^\r\n]+)/i) || [])[1];
				var cgsn = String(map['AT+CGSN'] || '').match(/\b(\d{14,16})\b/);
				var imsiMatch = String(map['AT+CIMI'] || '').match(/\b(\d{14,16})\b/);
				var cgmrLines = String(map['AT+CGMR'] || '').split(/\r?\n/);
				var firmware = (atiRevision || '').trim();
				if (!firmware) {
					for (var fi = 0; fi < cgmrLines.length; fi++) {
						var fwLine = cgmrLines[fi].trim();
						if (fwLine && fwLine !== 'OK' && fwLine.indexOf('ERROR') === -1) {
							firmware = fwLine;
							break;
						}
					}
				}
				var imei = ((ati.match(/IMEI:\s*([0-9A-Za-z]+)/i) || [])[1] || (cgsn ? cgsn[1] : '') || '').trim();
				var imsi = imsiMatch ? imsiMatch[1] : '';
				var plmnCode = eons && eons.code ? String(eons.code) : '';
				var plmn = /^\d{5,6}$/.test(plmnCode) ? plmnCode.slice(0, 3) + ' ' + plmnCode.slice(3) : plmnCode;
				var roaming = '';
				if (reg && reg.statCode === 5) roaming = '已漫游';
				else if ((reg && reg.registered) || (cgreg && cgreg.registered)) roaming = '非漫游（本地网络）';
				else if (cgreg && cgreg.statCode === 5) roaming = '已漫游';
				else if (cgreg && cgreg.registered) roaming = '非漫游（本地网络）';

				var pdpType = apnEntry ? String(apnEntry.type || '').toUpperCase() : '';
				if (pdpType === 'IPV4V6') pdpType = 'IPv4 / IPv6 双栈';
				else if (pdpType === 'IP') pdpType = '仅 IPv4';
				else if (pdpType === 'IPV6') pdpType = '仅 IPv6';

				var cpinCode = (cpin.match(/\+CPIN:\s*([^\r\n]+)/i) || [])[1] || cpin;
				var simStatus = /READY/i.test(cpinCode) ? '正常 (READY)' : String(cpinCode || '').trim();
				var ifaceText = statusCard.querySelector('[data-role="iface"]').textContent;

				detailData.operator = operator || '';
				detailData.reg = reg ? reg.stat : (cgreg ? cgreg.stat : '');
				detailData.plmn = plmn;
				detailData.roaming = roaming;
				detailData.tacCi = reg ? ((reg.tac || '') + ' / ' + (reg.ci || '')) : '';
				detailData.temp = temp == null ? '' : temp;
				detailData.iface = ifaceText && ifaceText !== '--' ? ifaceText : '';
				detailData.manufacturer = (atiManufacturer || '').trim();
				detailData.firmware = firmware || '';
				detailData.imei = imei;
				detailData.simStatus = simStatus;
				detailData.imsi = imsi;
				detailData.iccid = iccid;
				detailData.apn = apnEntry ? (apnEntry.apn || '') : '';
				detailData.cid = apnEntry ? apnEntry.cid : '';
				detailData.pdpType = pdpType;
				detailData.ipv4 = ipv4 || '';
				detailData.ipv6 = ipv6 || '';
				detailData.gateway = dhcp && dhcp.gateway && dhcp.gateway !== '0.0.0.0' ? dhcp.gateway : '';
				detailData.dns = dnsList.join(' / ');
				renderDetail();
				loadContract(apnEntry ? apnEntry.cid : '1');

				var apn = apnEntry
					? ((apnEntry.apn || '默认（核心网分配）') + ' · ' + apnEntry.type + ' (CID ' + apnEntry.cid + ')')
					: '';
				var ip = ipv4 || mtdParseCgpaddr(map['AT+CGPADDR']);

				var modelMatch = ati.match(/^Model:\s*(.+)$/im);
				var model = modelMatch ? modelMatch[1].trim() : (ati.split(/\r?\n/)[0] || 'MT5700M');
				var mode = hcsq && hcsq.mode ? hcsq.mode : '--';
				var ready = /READY/i.test(cpin);
				readyState = ready;
				var sim = ready ? 'READY' : (cpin.replace(/^\+CPIN:\s*/i, '') || '--');
				var speed = (usb.success !== false && usb.speed_mbps) ? String(usb.speed_mbps) : '--';
				var mainCarrier = carriers.length ? carriers[0] : null;
				detailData.mode = mode || '';
				detailData.model = model || '';
				renderDetail();

				var rsrp = hcsq && hcsq.rsrp != null ? hcsq.rsrp : null;
				var sinr = hcsq && hcsq.sinr != null ? hcsq.sinr : null;
				var rsrpGrade = signalQuality(rsrp);
				var sinrGrade = mtdSinrQuality(sinr);
				var bandText = mainCarrier ? mtdFmtBand(mainCarrier) : '--';
				var bandNote = mainCarrier && mainCarrier.dlFreqKHz
					? mtdFmtFreq(mainCarrier.dlFreqKHz)
					: (mode && mode !== '--' ? mode + ' 主载波' : '等待驻网');
				var operatorText = operator || plmn || (ready ? '已识别 SIM，等待网络注册' : '等待 SIM 就绪');

				statusCard.querySelector('[data-role="mode"]').textContent = mode;
				statusCard.querySelector('[data-role="headline"]').textContent = model || 'MT5700M';
				statusCard.querySelector('[data-role="subline"]').textContent = iccid ? ('ICCID ' + iccid) : 'ICCID --';
				statusCard.querySelector('[data-role="operator"]').textContent = operatorText;
				setHeroMetric('rsrp', rsrp == null ? '--' : String(rsrp), rsrpGrade.label, ready ? rsrpGrade.tone : 'warn');
				setHeroMetric('sinr', sinr == null ? '--' : String(sinr), sinrGrade.label, ready ? sinrGrade.tone : 'warn');
				setHeroMetric('band', bandText, bandNote, 'plain');
				setHeroMetric(
					'sim',
					ready ? 'READY' : String(sim || '--'),
					ready ? 'SIM 已就绪' : '请检查 SIM 卡或 PIN 状态',
					ready ? 'good' : 'weak'
				);
				statusCard.querySelector('[data-role="sampled"]').textContent = C.clock(Date.now() / 1000);
				paintSignal(hcsq);
				paintRunning();

				var left = '';
				left += '<div class="mtd-info-sec">射频信号</div>';
				left += UI.kv('网络制式', mode);
				left += UI.kv('RSRP', mtdFmtSignal(hcsq && hcsq.rsrp, 'dBm'));
				left += UI.kv('RSRQ', mtdFmtSignal(hcsq && hcsq.rsrq, 'dB'));
				left += UI.kv('SINR', mtdFmtSignal(hcsq && hcsq.sinr, 'dB'));
				if (hcsq && hcsq.rssi != null) left += UI.kv('RSSI', mtdFmtSignal(hcsq.rssi, 'dBm'));

				left += '<div class="mtd-info-sec">网络与小区</div>';
				left += UI.kv('注册状态', reg ? reg.stat : '--');
				left += UI.kv('TAC / CI', reg ? ((reg.tac || '--') + ' / ' + (reg.ci || '--')) : '--');
				left += UI.kv('运营商', operator || '--');
				left += UI.kv('APN', apn || '--');
				left += UI.kv('IP 地址', ip || '--');

				var right = '';
				right += '<div class="mtd-info-sec">频段 / 载波</div>';
				if (!carriers.length) {
					right += UI.kv('载波', '--');
				} else {
					carriers.slice(0, 4).forEach(function (c, i) {
						right += UI.kv((i === 0 ? '主载波' : '辅载波 ' + i) + (c.sysMode ? ' · ' + c.sysMode : ''), mtdFmtBand(c));
						right += UI.kv('下行频点', c.dlFcn ? ('ARFCN ' + c.dlFcn + ' · ' + mtdFmtFreq(c.dlFreqKHz)) : '--');
						right += UI.kv('带宽', mtdFmtBw(c.dlBwKHz));
					});
				}

				right += '<div class="mtd-info-sec">模组与链路</div>';
				right += UI.kv('模组标识', model || '--');
				right += UI.kv('温度', temp == null ? '--' : temp + ' ℃');
				right += UI.kv('USB 链路', speed === '--' ? '--' : speed + ' Mbps');
				right += UI.kv('USB 产品', usb.product || '--');
				right += UI.kv('ICCID', iccid || '--');

				infoCard.body.querySelector('[data-role="info-body"]').innerHTML =
					'<div class="mtd-info-col">' + left + '</div>' +
					'<div class="mtd-info-col">' + right + '</div>';
			}).catch(function (err) {
				console.error('MT5700 status render failed:', err);
				statusCard.classList.remove('is-running');
				var chip = statusCard.querySelector('[data-role="state-chip"]');
				if (chip) {
					chip.className = 'mtd-chip is-bad';
					chip.innerHTML = '<i class="mtd-chip-dot"></i>读取异常';
				}
				var operatorEl = statusCard.querySelector('[data-role="operator"]');
				if (operatorEl) operatorEl.textContent = '设备数据解析失败，将在下个周期自动重试';
				var sampledEl = statusCard.querySelector('[data-role="sampled"]');
				if (sampledEl) sampledEl.textContent = C.clock(Date.now() / 1000);
			});
		}

		function paintUsage(data) {
			var totalRx = Number(data.total_rx) || 0;
			var totalTx = Number(data.total_tx) || 0;
			var sum = totalRx + totalTx;
			var share = sum > 0 ? totalTx / sum : 0;
			var pct = Math.round(share * 100);
			var rows = [
				['累计接收', C.bytes(totalRx)],
				['累计发送', C.bytes(totalTx)],
				['统计接口', data.device || '--'],
				['数据来源', data.source || '--'],
				['统计起始', data.start_ts ? C.clock(data.start_ts) : '--'],
				['上次更新', data.last_ts ? C.clock(data.last_ts) : '--']
			].map(function (row) {
				return '<div class="mtd-usage-row"><span>' + C.esc(row[0]) + '</span><strong>' + C.esc(row[1]) + '</strong></div>';
			}).join('');

			var rxPct = 100 - pct;
			var split =
				'<div class="mtd-usage-split">' +
					'<div class="mtd-usage-split-head">' +
						'<span class="mtd-usage-split-title">上下行占比</span>' +
						'<span class="mtd-usage-split-val">' +
							'<b class="is-up">↑ ' + pct + '%</b>' +
							'<b class="is-down">↓ ' + rxPct + '%</b>' +
						'</span>' +
					'</div>' +
					'<div class="mtd-usage-bar" role="img" aria-label="上行 ' + pct + '%，下行 ' + rxPct + '%">' +
						'<i class="mtd-usage-bar-up" style="width:' + pct + '%"></i>' +
						'<i class="mtd-usage-bar-down" style="width:' + rxPct + '%"></i>' +
					'</div>' +
					'<div class="mtd-usage-legend">' +
						'<span><i class="mtd-usage-dot is-up"></i>上行 ' + C.bytes(totalTx) + '</span>' +
						'<span><i class="mtd-usage-dot is-down"></i>下行 ' + C.bytes(totalRx) + '</span>' +
					'</div>' +
				'</div>';

			usageCard.body.querySelector('[data-role="usage-body"]').innerHTML =
				'<div class="mtd-usage-wrap">' +
					split +
					'<div class="mtd-usage-rows">' + rows + '</div>' +
				'</div>';
		}

		function refreshUsage() {
			return API.usage().then(function (res) {
				if (!res || res.success === false) throw new Error((res && res.error) || '统计不可用');
				paintUsage(res.result || res);
			}).catch(function (err) {
				usageCard.body.querySelector('[data-role="usage-body"]').innerHTML =
					UI.empty((err && err.message) || '统计暂不可用', 'clock');
			});
		}

		function refreshAll() {
			if (refreshInFlight) return Promise.resolve();
			refreshInFlight = true;
			shell.setRefreshBusy(true);
			statusCard.querySelector('[data-role="badge"]').classList.add('is-refreshing');
			return Promise.all([refreshRate(), refreshDevice(), refreshUsage()]).then(function () {
				refreshInFlight = false;
				shell.setRefreshBusy(false);
				statusCard.querySelector('[data-role="badge"]').classList.remove('is-refreshing');
			});
		}

		/* Polling runs continuously; the orb shows live signal strength (read-only). */
		var pollFast = UI.polling(3000, refreshRate);
		var pollSlow = UI.polling(15000, function () { return Promise.all([refreshDevice(), refreshUsage()]); });

		statusCard.querySelector('[data-role="badge"]').addEventListener('click', function () {
			refreshAll();
		});
		statusCard.querySelector('[data-role="headline"]').addEventListener('click', function () {
			var text = statusCard.querySelector('[data-role="headline"]').textContent;
			if (navigator.clipboard && navigator.clipboard.writeText) {
				navigator.clipboard.writeText(text).then(function () {
					UI.toast('已复制：' + text, 'ok');
				}).catch(function () { UI.toast(text, ''); });
			} else {
				UI.toast(text, '');
			}
		});
		shell.onRefresh(refreshAll);

		usageCard.querySelector('[data-role="reset-usage"]').addEventListener('click', function (ev) {
			var btn = ev.currentTarget;
			UI.confirm('清零流量统计', '将清零后端累计流量并写入持久文件，此操作不可撤销。').then(function (ok) {
				if (!ok) return;
				UI.setBusy(btn, true);
				return API.usageCtl('reset').then(function (res) {
					if (!res || res.success === false) throw new Error((res && res.error) || '清零失败');
					UI.toast('流量统计已清零', 'ok');
					return refreshUsage();
				}).catch(function (err) {
					UI.toast((err && err.message) || '清零失败', 'error');
				}).then(function () { UI.setBusy(btn, false); });
			});
		});

		var guard = window.setInterval(function () {
			if (!document.body.contains(shell.el)) {
				window.clearInterval(guard);
				pollFast.stop();
				pollSlow.stop();
			}
		}, 2000);

		return shell.el;
	}
});
