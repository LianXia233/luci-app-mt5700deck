// SPDX-License-Identifier: GPL-3.0-only
// Mt5700Deck - AT console, feature-aligned with the original LuCI view:
// quick commands, grouped/collapsible command library with filter, write
// operations gated by confirmation, busy-state buttons, terminal output.

'use strict';
'require view';
'require mt5700deck/compat';
'require mt5700deck/api';
'require mt5700deck/ui';
/* global L, Mt5700DeckCompat, Mt5700DeckAPI, Mt5700DeckUI */

/* 高频只读命令：9 条，3×3 对齐。名称/指令/图标与原插件一一对应。 */
var MTD_QUICK = [
	{ label: '查询信号强度', cmd: 'AT^HCSQ?', icon: 'signal', hint: 'RSRP / RSRQ / SINR' },
	{ label: '查询版本', cmd: 'ATI', icon: 'devices', hint: '厂商 / 型号 / 软件版本' },
	{ label: '查询 SIM 状态', cmd: 'AT+CPIN?', icon: 'sim', hint: 'PIN 就绪状态' },
	{ label: '查询 ICCID', cmd: 'AT^ICCID?', icon: 'sim', hint: 'SIM 卡号' },
	{ label: '查询 IMSI', cmd: 'AT+CIMI', icon: 'key', hint: '国际移动用户识别码' },
	{ label: '查询网络注册', cmd: 'AT+CREG?', icon: 'globe', hint: 'CS 域注册状态' },
	{ label: '查询基站信息', cmd: 'AT+CGREG?', icon: 'lan', hint: 'PS 域注册与小区信息' },
	{ label: '查询网络时间', cmd: 'AT^NWTIME?', icon: 'clock', hint: '网络系统时间与时区' },
	{ label: '查询 IMEI', cmd: 'AT+CGSN', icon: 'security', hint: '只读；结果仅显示在本页终端' }
];

/* 低频命令按手册章节归为 8 组；danger 项会改变模组状态或数据。 */
var MTD_GROUPS = [
	{
		title: '设备与身份', icon: 'devices', items: [
			{ label: '制造商', cmd: 'AT+CGMI', icon: 'devices' },
			{ label: '型号', cmd: 'AT+CGMM', icon: 'devices' },
			{ label: '软件版本', cmd: 'AT+CGMR', icon: 'info' },
			{ label: '私有版本', cmd: 'AT^VERSION?', icon: 'info' },
			{ label: '能力域', cmd: 'AT+GCAP', icon: 'info' },
			{ label: 'SIM 卡类型', cmd: 'AT^CARDMODE', icon: 'sim' },
			{ label: '本机号码', cmd: 'AT+CNUM', icon: 'info' }
		]
	},
	{
		title: 'SIM 与电话本', icon: 'sim', items: [
			{ label: 'SIM 状态上报', cmd: 'AT^SIMSQ?', icon: 'sim' },
			{ label: '电话本存储器', cmd: 'AT+CPBS?', icon: 'sim' }
		]
	},
	{
		title: '网络与注册', icon: 'globe', items: [
			{ label: '5G 注册', cmd: 'AT+C5GREG?', icon: 'globe', hint: '5GC 注册状态' },
			{ label: 'EPS 注册', cmd: 'AT+CEREG?', icon: 'globe' },
			{ label: 'IMS 注册', cmd: 'AT+CIREG?', icon: 'globe' },
			{ label: '当前运营商', cmd: 'AT+COPS?', icon: 'globe' }
		]
	},
	{
		title: '信号与小区', icon: 'signal', items: [
			{ label: '驻留小区', cmd: 'AT^MONSC', icon: 'lan', hint: 'PCI / 频点 / 小区 ID' },
			{ label: '工作频段', cmd: 'AT^HFREQINFO?', icon: 'signal', hint: 'LTE / NR 工作频率' },
			{ label: '系统信息', cmd: 'AT^SYSINFOEX', icon: 'info', hint: '服务状态 / 域 / 漫游' },
			{ label: 'SSB 信息', cmd: 'AT^NRSSBID?', icon: 'signal' },
			{ label: 'NSA 辅小区', cmd: 'AT^MONSSC', icon: 'lan' },
			{ label: 'CA 辅小区', cmd: 'AT^CASCELLINFO?', icon: 'lan' },
			{ label: 'RRC 状态', cmd: 'AT^RRCSTAT?', icon: 'signal' },
			{ label: '发射功率', cmd: 'AT^TXPOWER?', icon: 'signal' },
			{ label: 'NR 发射功率', cmd: 'AT^NTXPOWER?', icon: 'signal' },
			{ label: 'LTE 传输模式', cmd: 'AT^TRANSMODE?', icon: 'signal' },
			{ label: '双连接状态', cmd: 'AT^LENDC?', icon: 'globe' },
			{ label: '邻区信息', cmd: 'AT^MONNC', icon: 'radar' }
		]
	},
	{
		title: '拨号与地址', icon: 'dialpad', items: [
			{ label: '拨号状态', cmd: 'AT^NDISSTATQRY?', icon: 'dialpad', hint: 'NDIS 连接状态' },
			{ label: '流量统计', cmd: 'AT^DSFLOWQRY', icon: 'globe', hint: '上下行字节数' },
			{ label: 'PDP 上下文', cmd: 'AT+CGDCONT?', icon: 'dialpad' },
			{ label: 'IPv4 地址', cmd: 'AT^DHCP?', icon: 'globe' },
			{ label: 'IPv6 地址', cmd: 'AT^DHCPV6?', icon: 'globe' },
			{ label: 'IPv6 能力', cmd: 'AT^IPV6CAP?', icon: 'globe' },
			{ label: '拨号连接状态', cmd: 'AT^DCONNSTAT?', icon: 'dialpad' }
		]
	},
	{
		title: '时钟与短信', icon: 'event', items: [
			{ label: '模组时钟', cmd: 'AT+CCLK?', icon: 'clock' },
			{ label: '时区上报', cmd: 'AT+CTZR?', icon: 'clock' },
			{ label: '短信存储器', cmd: 'AT+CPMS?', icon: 'sms' },
			{ label: '短信格式', cmd: 'AT+CMGF?', icon: 'sms' },
			{ label: '短信中心号码', cmd: 'AT+CSCA?', icon: 'sms' },
			{ label: '新短信通知', cmd: 'AT+CNMI?', icon: 'sms' }
		]
	},
	{
		title: '诊断与日志', icon: 'article', items: [
			{ label: '芯片温度', cmd: 'AT^CHIPTEMP?', icon: 'devices', hint: '各传感器温度' },
			{ label: 'FOTA 状态', cmd: 'AT^FOTASTATE?', icon: 'system_update' },
			{ label: '日志导出开关', cmd: 'AT^LOGCATSWITCH?', icon: 'article' },
			{ label: '功能模式', cmd: 'AT+CFUN?', icon: 'info' }
		]
	},
	{
		title: '维护操作（会改变模组状态）', icon: 'warning', danger: true, items: [
			{ label: '重启协议栈', cmd: 'AT+CFUN=1,0', icon: 'refresh', danger: true, hint: '模组会重新驻网' },
			{ label: '进入飞行模式', cmd: 'AT+CFUN=4', icon: 'warning', danger: true, hint: '数据链路会中断' },
			{ label: '模组重启', cmd: 'AT^RESET', icon: 'refresh', danger: true, hint: '整模组重启' },
			{ label: '流量清零', cmd: 'AT^DSFLOWCLR', icon: 'delete', danger: true, hint: '不可逆，统计归零' }
		]
	}
];

function cmdIcon(C, name, cls) {
	return C.icon(name || 'info', 16).replace('class="mtd-ms', 'class="' + cls + ' mtd-ms');
}

return L.view.extend({
	render: function () {
		var C = window.Mt5700DeckCompat;
		var UI = window.Mt5700DeckUI;
		var API = window.Mt5700DeckAPI;
		var total = MTD_GROUPS.reduce(function (n, g) { return n + g.items.length; }, 0);
		var shell = UI.shell('AT 调试终端',
			'底层 AT 指令交互控制台 · ' + MTD_QUICK.length + ' 条常用 / ' + MTD_GROUPS.length + ' 组 / ' + total + ' 条', 'terminal');

		var page = document.createElement('div');
		page.className = 'mtd-view mtd-page';
		shell.body.appendChild(page);

		var history = [];
		var historyPos = -1;
		var sending = false;
		var allCmdBtns = [];
		var searchable = [];

		/* ---------------- terminal card ---------------- */
		var term = UI.card('AT 调试终端', 'terminal', {
			end: '<span class="mtd-terminal-hint">输入指令后按回车或点击发送；清空仅清除本页输出</span>'
		});
		term.body.innerHTML =
			'<div class="mtd-terminal">' +
				'<div class="mtd-terminal-head">' +
					'<i class="mtd-terminal-dot is-red"></i><i class="mtd-terminal-dot is-yellow"></i><i class="mtd-terminal-dot is-green"></i>' +
					'<span class="mtd-terminal-title">AT Terminal - MT5700M</span>' +
				'</div>' +
				'<div class="mtd-terminal-console" data-role="console"></div>' +
				'<div class="mtd-page-toolbar mtd-terminal-toolbar">' +
					'<label class="mtd-search" style="max-width:none;flex:1 1 240px">' + C.icon('terminal', 18) +
						'<input class="mtd-input" data-role="cmd" placeholder="输入 AT 指令，例如 ATI" autocomplete="off"></label>' +
					'<button class="mtd-btn is-primary mtd-pressable" data-role="send" type="button">' + C.icon('send', 16) + '发送</button>' +
					'<button class="mtd-btn is-ghost mtd-pressable" data-role="clear" type="button">' + C.icon('delete', 16) + '清空</button>' +
				'</div>' +
			'</div>';
		page.appendChild(term);

		var consoleEl = term.body.querySelector('[data-role="console"]');
		var input = term.body.querySelector('[data-role="cmd"]');
		var sendBtn = term.body.querySelector('[data-role="send"]');
		var clearBtn = term.body.querySelector('[data-role="clear"]');

		/* ---------------- output ---------------- */
		function append(kind, text) {
			var line = document.createElement('div');
			line.className = 'mtd-log-line';
			line.innerHTML =
				'<span class="mtd-log-time">' + C.esc(C.clock(Date.now() / 1000)) + '</span>' +
				'<span class="mtd-log-level ' + (kind === 'ok' ? 'mtd-ok' : kind === 'error' ? 'mtd-error' : 'mtd-send') + '">' +
					C.esc(kind === 'ok' ? '接收' : kind === 'error' ? '错误' : '发送') + '</span>' +
				'<span class="mtd-log-msg"></span>';
			line.querySelector('.mtd-log-msg').textContent = text;
			consoleEl.appendChild(line);
			while (consoleEl.children.length > 400) consoleEl.removeChild(consoleEl.firstChild);
			consoleEl.scrollTop = consoleEl.scrollHeight;
		}

		function setBusy(busy) {
			sending = busy;
			UI.setBusy(sendBtn, busy);
			allCmdBtns.forEach(function (b) { b.disabled = busy; });
		}

		function send(cmd) {
			var command = String(cmd != null ? cmd : input.value).trim();
			if (!command) { UI.toast('请输入 AT 指令', 'warn'); return; }
			if (sending) return;
			history.push(command);
			historyPos = history.length;
			append('send', '› ' + command);
			input.value = '';
			setBusy(true);
			API.at(command).then(function (res) {
				if (!res || res.success === false) {
					append('error', (res && (res.error || res.cause)) || '命令失败');
					return;
				}
				var at = res.at_ms ? C.time(res.at_ms) : C.clock(Date.now() / 1000);
				append('ok', 'OK · ' + at);
				var data = res.data != null ? res.data : res.raw_data;
				String(data == null ? '(无回显)' : data).split(/\r?\n/).forEach(function (line) {
					if (line.length) append('ok', line);
				});
			}).catch(function (err) {
				append('error', (err && err.message) || '请求超时');
			}).then(function () {
				setBusy(false);
				input.focus();
			});
		}

		sendBtn.addEventListener('click', function () { send(input.value); });
		input.addEventListener('keydown', function (ev) {
			if (ev.key === 'Enter') {
				ev.preventDefault();
				send(input.value);
			} else if (ev.key === 'ArrowUp' && history.length) {
				ev.preventDefault();
				historyPos = Math.max(0, historyPos - 1);
				input.value = history[historyPos] || '';
			} else if (ev.key === 'ArrowDown' && history.length) {
				ev.preventDefault();
				historyPos = Math.min(history.length, historyPos + 1);
				input.value = history[historyPos] || '';
			}
		});
		clearBtn.addEventListener('click', function () {
			consoleEl.innerHTML = '';
			append('send', '终端已清屏');
			UI.toast('已清屏', 'ok');
		});

		/* ---------------- command button factory ---------------- */
		function commandButton(item, quick) {
			var danger = !!item.danger;
			var cls = quick ? 'mtd-cmd-quick' : 'mtd-cmd-chip';
			if (danger) cls += ' is-danger';
			var tip = item.label + '：' + item.cmd + (item.hint ? '\n' + item.hint : '');
			var btn = document.createElement('button');
			btn.type = 'button';
			btn.className = cls + ' mtd-pressable';
			btn.title = tip;
			btn.setAttribute('aria-label', tip);
			btn.setAttribute('data-cmd', item.cmd);
			btn.innerHTML =
				cmdIcon(C, item.icon, 'mtd-cmd-icon') +
				'<span class="mtd-cmd-text">' +
					'<span class="mtd-cmd-label">' + C.esc(item.label) + '</span>' +
					'<span class="mtd-cmd-code">' + C.esc(item.cmd) + '</span>' +
				'</span>' +
				(danger ? '<span class="mtd-cmd-kind is-write">写操作</span>'
					: quick ? '<span class="mtd-cmd-kind is-read">只读</span>' : '');
			btn.addEventListener('click', function () {
				var prefix = danger ? '谨慎操作：这条指令会改变模组状态或数据。\n\n' : '';
				UI.confirm('确认下发指令', prefix + item.label + '（' + item.cmd + '）',
					danger ? true : false).then(function (ok) {
						if (ok) send(item.cmd);
					});
			});
			allCmdBtns.push(btn);
			if (!quick) {
				searchable.push({
					btn: btn,
					root: btn.closest('.mtd-cmd-group') || btn,
					text: (item.label + ' ' + item.cmd + ' ' + (item.hint || '')).toLowerCase()
				});
			}
			return btn;
		}

		/* ---------------- quick commands: 3x3 grid ---------------- */
		var quick = UI.card('常用命令', 'bolt', { end: '<span class="mtd-muted">只读查询 · 点击后二次确认下发</span>' });
		var quickGrid = document.createElement('div');
		quickGrid.className = 'mtd-cmd-quick-grid';
		MTD_QUICK.forEach(function (item) { quickGrid.appendChild(commandButton(item, true)); });
		quick.body.appendChild(quickGrid);
		page.appendChild(quick);

		/* ---------------- grouped library with filter ---------------- */
		var lib = UI.card('更多命令', 'layers', {
			end: '<span class="mtd-muted">按手册章节归类 · ' + MTD_GROUPS.length + ' 组 / ' + total + ' 条，默认折叠</span>'
		});
		var filterRow = document.createElement('div');
		filterRow.className = 'mtd-page-toolbar mtd-cmd-filter';
		filterRow.innerHTML =
			'<label class="mtd-search" style="max-width:none;flex:1 1 240px">' + C.icon('search', 18) +
				'<input class="mtd-input" data-role="filter" placeholder="搜索命令名、AT 指令或用途" aria-label="搜索 AT 命令"></label>';
		lib.body.appendChild(filterRow);

		var resultLine = document.createElement('div');
		resultLine.className = 'mtd-cmd-result mtd-muted';
		lib.body.appendChild(resultLine);

		var groupsWrap = document.createElement('div');
		groupsWrap.className = 'mtd-cmd-groups';
		var groupEls = [];
		MTD_GROUPS.forEach(function (group) {
			var details = document.createElement('details');
			details.className = 'mtd-cmd-group' + (group.danger ? ' is-danger' : '');
			var summary = document.createElement('summary');
			summary.className = 'mtd-cmd-group-head';
			summary.innerHTML =
				cmdIcon(C, group.icon, 'mtd-cmd-group-icon') +
				'<span class="mtd-cmd-group-title">' + C.esc(group.title) + '</span>' +
				'<span class="mtd-cmd-group-count">' + group.items.length + '</span>' +
				'<span class="mtd-cmd-group-caret">' + C.icon('chevron', 16) + '</span>';
			details.appendChild(summary);
			var gbody = document.createElement('div');
			gbody.className = 'mtd-cmd-group-body';
			group.items.forEach(function (item) { gbody.appendChild(commandButton(item, false)); });
			details.appendChild(gbody);
			groupsWrap.appendChild(details);
			groupEls.push({ root: details, body: gbody });
		});
		lib.body.appendChild(groupsWrap);

		var noResult = document.createElement('div');
		noResult.className = 'mtd-cmd-empty mtd-muted is-hidden';
		noResult.textContent = '没有匹配的命令，试试命令名或 AT 指令关键字';
		lib.body.appendChild(noResult);
		page.appendChild(lib);

		var filter = filterRow.querySelector('[data-role="filter"]');
		function applyFilter() {
			var q = (filter.value || '').trim().toLowerCase();
			var total = 0;
			searchable.forEach(function (e) {
				var hit = !q || e.text.indexOf(q) >= 0;
				e.btn.classList.toggle('is-hidden', !hit);
				if (hit) total++;
			});
			groupEls.forEach(function (g) {
				var visible = g.body.querySelectorAll('.mtd-cmd-chip:not(.is-hidden)').length;
				g.root.classList.toggle('is-hidden', visible === 0);
				if (q && visible) g.root.open = true;
			});
			resultLine.textContent = q ? ('匹配 ' + total + ' 条命令') : '';
			noResult.classList.toggle('is-hidden', total > 0);
		}
		filter.addEventListener('input', applyFilter);
		applyFilter();

		append('send', '终端已就绪，可点击快捷指令或手动输入 AT 命令');
		shell.setLive('live', 'AT 通道可用');
		shell.onRefresh(function () { return send('ATI'); });

		return shell.el;
	}
});
