// SPDX-License-Identifier: GPL-3.0-only
/*
 * Mt5700Deck RPC client.
 *
 * Transport is LuCI's own rpcd bridge. The backend literals below (object
 * "mt5700", config "mt5700d", service "mt5700d") belong to the existing
 * modem backend and are kept verbatim for compatibility; every identifier
 * owned by this plugin is prefixed with MTD_ / Mt5700Deck.
 */

'use strict';
'require baseclass';
'require rpc';
'require mt5700deck/compat';

/* Backend literals - do not rename, they are the upstream RPC contract. */
var MTD_BACKEND_OBJECT = 'mt5700';
var MTD_BACKEND_CONFIG = 'mt5700d';
var MTD_BACKEND_SERVICE = 'mt5700d';

var MTD_RPC_AT = L.rpc.declare({ object: MTD_BACKEND_OBJECT, method: 'at', params: ['cmd'], expect: {} });
var MTD_RPC_BATCH = L.rpc.declare({ object: MTD_BACKEND_OBJECT, method: 'batch', params: ['cmds'], expect: {} });
var MTD_RPC_EVENTS = L.rpc.declare({ object: MTD_BACKEND_OBJECT, method: 'events', params: ['since'], expect: {} });
var MTD_RPC_NETRATE = L.rpc.declare({ object: MTD_BACKEND_OBJECT, method: 'netrate', params: ['device'], expect: {} });
var MTD_RPC_USAGE = L.rpc.declare({ object: MTD_BACKEND_OBJECT, method: 'usage', params: [], expect: {} });
var MTD_RPC_USAGE_CTL = L.rpc.declare({ object: MTD_BACKEND_OBJECT, method: 'usage_ctl', params: ['action', 'day', 'source'], expect: {} });
var MTD_RPC_USB = L.rpc.declare({ object: MTD_BACKEND_OBJECT, method: 'usb', params: [], expect: {} });
var MTD_RPC_LOGS = L.rpc.declare({ object: MTD_BACKEND_OBJECT, method: 'logs', params: ['since', 'limit', '_rid'], expect: {} });
var MTD_RPC_SMS = L.rpc.declare({
	object: MTD_BACKEND_OBJECT,
	method: 'sms',
	params: ['action', 'destination', 'message', 'smsc', 'mem', 'indices', 'session_id', 'ttl_ms', 'dedup_key', 'enable', 'number', 'items', 'all'],
	expect: {}
});
var MTD_RPC_SERVICE_DELETE = L.rpc.declare({ object: 'service', method: 'delete', params: ['name'], expect: {} });
var MTD_RPC_SERVICE_SET = L.rpc.declare({ object: 'service', method: 'set', params: ['name', 'instances'], expect: {} });
var MTD_RPC_RC_INIT = L.rpc.declare({ object: 'rc', method: 'init', params: ['name', 'action'], expect: {} });

function mtdWithTimeout(promise, ms, message) {
	return new Promise(function (resolve, reject) {
		var done = false;
		var timer = window.setTimeout(function () {
			if (done) return;
			done = true;
			reject(new Error(message || '后端请求超时'));
		}, ms);
		Promise.resolve(promise).then(function (value) {
			if (done) return;
			done = true;
			window.clearTimeout(timer);
			resolve(value);
		}, function (err) {
			if (done) return;
			done = true;
			window.clearTimeout(timer);
			reject(err);
		});
	});
}

var MTD_API = {
	backendObject: MTD_BACKEND_OBJECT,
	backendConfig: MTD_BACKEND_CONFIG,
	backendService: MTD_BACKEND_SERVICE,
	timeouts: { at: 6000, batch: 9000, netrate: 5000, usage: 5000, usb: 4000, sms: 20000, logs: 7000 },

	at: function (cmd) {
		return mtdWithTimeout(MTD_RPC_AT(cmd), MTD_API.timeouts.at, 'AT 命令超时');
	},

	batch: function (cmds) {
		return mtdWithTimeout(MTD_RPC_BATCH(cmds || []), MTD_API.timeouts.batch, '批量 AT 查询超时');
	},

	events: function (since) {
		return mtdWithTimeout(MTD_RPC_EVENTS(since || 0), 6000, '事件读取超时');
	},

	netrate: function (device) {
		return mtdWithTimeout(MTD_RPC_NETRATE(device || ''), MTD_API.timeouts.netrate, '接口计数读取超时');
	},

	usage: function () {
		return mtdWithTimeout(MTD_RPC_USAGE(), MTD_API.timeouts.usage, '流量统计读取超时');
	},

	usageCtl: function (action, day, source) {
		return mtdWithTimeout(MTD_RPC_USAGE_CTL(action, day, source), 5000, '流量操作超时');
	},

	usb: function () {
		return mtdWithTimeout(MTD_RPC_USB(), MTD_API.timeouts.usb, 'USB 信息读取超时');
	},

	logs: function (since, limit) {
		return mtdWithTimeout(MTD_RPC_LOGS(since || 0, limit || 80, ''), MTD_API.timeouts.logs, '日志读取超时');
	},

	/* opts keys mirror the upstream sms action contract; mtdSmsOrder keeps the
	 * positional binding stable (LuCI binds parameters by name declared above). */
	sms: function (action, opts) {
		opts = opts || {};
		var enable = (action === 'power' || action === 'set_ims') ? !!opts.enable : undefined;
		var all = (action === 'store_drop') ? !!opts.all : undefined;
		return mtdWithTimeout(MTD_RPC_SMS(
			action,
			opts.destination,
			opts.message,
			opts.smsc,
			opts.mem,
			opts.indices,
			opts.session_id,
			opts.ttl_ms,
			opts.dedup_key,
			enable,
			opts.number,
			opts.items,
			all
		), MTD_API.timeouts.sms, '短信操作超时');
	},

	restartBackend: function () {
		return MTD_RPC_SERVICE_DELETE({ name: MTD_BACKEND_SERVICE }).catch(function () {
			return null;
		}).then(function () {
			return MTD_RPC_RC_INIT({ name: MTD_BACKEND_SERVICE, action: 'start' });
		}).catch(function () {
			return MTD_RPC_SERVICE_SET({ name: MTD_BACKEND_SERVICE, instances: 1 });
		});
	}
};

var Mt5700DeckAPIRPCClass = L.Class.extend(MTD_API);
if (typeof window !== 'undefined') window.Mt5700DeckAPI = new Mt5700DeckAPIRPCClass();
return Mt5700DeckAPIRPCClass;
