// SPDX-License-Identifier: GPL-3.0-only
// Mt5700Deck - service settings: reference settings rows, M3 switches, key generator.

'use strict';
'require view';
'require uci';
'require mt5700deck/compat';
'require mt5700deck/api';
'require mt5700deck/ui';
/* global L, Mt5700DeckCompat, Mt5700DeckAPI, Mt5700DeckUI */

function mtdRandomKey() {
	var bytes = new Uint8Array(24);
	if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
	else for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
	var raw = '';
	for (var j = 0; j < bytes.length; j++) raw += String.fromCharCode(bytes[j]);
	return window.btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

return L.view.extend({
	render: function () {
		var C = window.Mt5700DeckCompat;
		var UI = window.Mt5700DeckUI;
		var API = window.Mt5700DeckAPI;
		var shell = UI.shell('服务设置', '独立配置 UI，读写现有后端 UCI 键', 'settings');

		var page = document.createElement('div');
		page.className = 'mtd-view mtd-page';
		shell.body.appendChild(page);

		page.innerHTML =
			'<div class="mtd-settings-group"><div class="mtd-settings-title">外部 WebSocket 服务</div>' +
				'<div class="mtd-settings-card">' +
					'<div class="mtd-settings-row"><div class="mtd-row-copy">' +
						'<div class="mtd-row-title">启用 RPC 服务监听</div>' +
						'<div class="mtd-row-desc">开启后后端监听 ws:// 供外部服务或插件接入</div></div>' +
						'<button class="mtd-switch" data-role="enabled" role="switch" aria-checked="false" aria-label="启用 RPC 服务监听" type="button"><span class="mtd-thumb"></span></button></div>' +
					'<div class="mtd-settings-row"><div class="mtd-row-copy">' +
						'<div class="mtd-row-title">监听范围</div>' +
						'<div class="mtd-row-desc">本机 127.0.0.1 / 局域网 0.0.0.0；局域网模式请配合系统防火墙并设置认证密钥</div></div>' +
						'<select class="mtd-select" data-role="scope">' +
							'<option value="local">本机（127.0.0.1）</option>' +
							'<option value="lan">局域网（0.0.0.0）</option>' +
						'</select></div>' +
					'<div class="mtd-settings-row"><div class="mtd-row-copy">' +
						'<div class="mtd-row-title">监听端口</div>' +
						'<div class="mtd-row-desc">范围 1~65535，默认 6767</div></div>' +
						'<input class="mtd-input mtd-input-num" data-role="port" type="number" min="1" max="65535" inputmode="numeric" placeholder="6767"></div>' +
					'<div class="mtd-settings-row"><div class="mtd-row-copy">' +
						'<div class="mtd-row-title">WebSocket 认证密钥（websocket_auth_key）</div>' +
						'<div class="mtd-row-desc">仅用于外部 WebSocket 握手，与 ubus 内部认证相互独立；留空表示不校验</div></div>' +
						'<div class="mtd-row" style="gap:8px;flex-wrap:nowrap">' +
							'<input class="mtd-input" data-role="wskey" autocomplete="off" placeholder="留空表示不校验">' +
							'<button class="mtd-btn" data-role="gen" type="button">' + C.icon('bolt', 16) + '随机生成</button>' +
						'</div></div>' +
				'</div></div>' +
			'<div class="mtd-settings-group"><div class="mtd-settings-title">内部认证与维护</div>' +
				'<div class="mtd-settings-card">' +
					'<div class="mtd-settings-row"><div class="mtd-row-copy">' +
						'<div class="mtd-row-title">LuCI 内部 ubus 认证密钥（ubus_auth_key）</div>' +
						'<div class="mtd-row-desc">供现有 rpcd 插件与 CLI 使用，不与上方 WebSocket 密钥互相回退</div></div>' +
						'<input class="mtd-input" data-role="ubuskey" autocomplete="off" placeholder="留空表示不校验"></div>' +
				'</div></div>' +
			'<div class="mtd-page-toolbar" style="justify-content:flex-end">' +
				'<button class="mtd-btn mtd-pressable" data-role="save" type="button">' + C.icon('check', 16) + '保存配置</button>' +
				'<button class="mtd-btn is-primary mtd-pressable" data-role="reload" type="button">' + C.icon('autorenew', 16) + '保存并重启后端</button>' +
			'</div>';

		var switchBtn = page.querySelector('[data-role="enabled"]');
		var scopeSel = page.querySelector('[data-role="scope"]');
		var portInput = page.querySelector('[data-role="port"]');
		var wsKey = page.querySelector('[data-role="wskey"]');
		var ubusKey = page.querySelector('[data-role="ubuskey"]');
		var saveBtn = page.querySelector('[data-role="save"]');
		var reloadBtn = page.querySelector('[data-role="reload"]');
		var enabled = false;

		switchBtn.addEventListener('click', function () {
			enabled = !UI.isSwitchOn(switchBtn);
			UI.setSwitch(switchBtn, enabled);
		});

		page.querySelector('[data-role="gen"]').addEventListener('click', function () {
			wsKey.value = mtdRandomKey();
			UI.toast('已生成 192-bit 随机密钥，保存后生效', 'ok');
		});

		function fill() {
			enabled = L.uci.get(API.backendConfig, 'config', 'ws_rpc_enabled') === '1';
			UI.setSwitch(switchBtn, enabled);
			scopeSel.value = L.uci.get(API.backendConfig, 'config', 'ws_rpc_scope') || 'local';
			portInput.value = L.uci.get(API.backendConfig, 'config', 'ws_rpc_port') || '6767';
			wsKey.value = L.uci.get(API.backendConfig, 'config', 'websocket_auth_key') || '';
			ubusKey.value = L.uci.get(API.backendConfig, 'config', 'ubus_auth_key') || '';
			shell.setLive('live', '配置已载入');
		}

		L.uci.load(API.backendConfig).then(fill).catch(function () {
			shell.setLive('wait', '配置读取失败');
			UI.toast('读取配置失败，请确认 rpcd ACL 已生效', 'error');
		});

		function collect() {
			var port = parseInt(portInput.value.trim(), 10);
			if (!isFinite(port) || port < 1 || port > 65535) throw new Error('端口必须是 1~65535 的整数');
			return {
				ws_rpc_enabled: UI.isSwitchOn(switchBtn) ? '1' : '0',
				ws_rpc_scope: scopeSel.value,
				ws_rpc_port: String(port),
				websocket_auth_key: wsKey.value.trim(),
				ubus_auth_key: ubusKey.value.trim()
			};
		}

		function persist() {
			var values = collect();
			Object.keys(values).forEach(function (k) {
				L.uci.set(API.backendConfig, 'config', k, values[k]);
			});
			return L.uci.save(API.backendConfig);
		}

		saveBtn.addEventListener('click', function () {
			var values;
			try { values = collect(); } catch (err) { UI.toast((err && err.message) || '保存失败', 'error'); return; }
			Object.keys(values).forEach(function (k) {
				L.uci.set(API.backendConfig, 'config', k, values[k]);
			});
			UI.setBusy(saveBtn, true);
			Promise.resolve(L.uci.save(API.backendConfig)).then(function () {
				UI.toast('配置已保存，重启后端后生效', 'ok');
			}).catch(function (err) {
				UI.toast((err && err.message) || '保存失败', 'error');
			}).then(function () { UI.setBusy(saveBtn, false); });
		});

		reloadBtn.addEventListener('click', function () {
			try { collect(); } catch (err) { UI.toast((err && err.message) || '配置无效', 'error'); return; }
			UI.confirm('重启后端服务', '配置将先保存，随后重启 mt5700d；现有 RPC 会短暂中断。').then(function (ok) {
				if (!ok) return;
				UI.setBusy(reloadBtn, true);
				return Promise.resolve(persist()).then(function () {
					return API.restartBackend();
				}).then(function () {
					UI.toast('配置已保存并重启后端', 'ok');
					shell.setLive('wait', '后端重启中');
					return new Promise(function (resolve) { window.setTimeout(resolve, 1800); });
				}).then(function () {
					return L.uci.load(API.backendConfig).then(fill);
				}).catch(function (err) {
					UI.toast((err && err.message) || '重启失败', 'error');
				}).then(function () { UI.setBusy(reloadBtn, false); });
			});
		});

		shell.onRefresh(function () {
			return L.uci.load(API.backendConfig).then(fill).catch(function () {
				UI.toast('刷新配置失败', 'error');
			});
		});

		return shell.el;
	}
});
