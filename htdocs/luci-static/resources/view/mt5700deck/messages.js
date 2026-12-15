// SPDX-License-Identifier: GPL-3.0-only
// Mt5700Deck - IM style SMS centre: per-number threads, merged long SMS.

'use strict';
'require view';
'require mt5700deck/compat';
'require mt5700deck/api';
'require mt5700deck/ui';
/* global L, Mt5700DeckCompat, Mt5700DeckAPI, Mt5700DeckUI */

return L.view.extend({
	render: function () {
		var C = window.Mt5700DeckCompat;
		var UI = window.Mt5700DeckUI;
		var API = window.Mt5700DeckAPI;
		var shell = UI.shell('短信中心', '会话式短信收发，长短信自动合并', 'messages');

		var page = document.createElement('div');
		page.className = 'mtd-view mtd-page';
		shell.body.appendChild(page);
		page.innerHTML =
			'<div class="mtd-im">' +
				'<aside class="mtd-im-list">' +
					'<div class="mtd-page-toolbar">' +
						'<label class="mtd-search">' + C.icon('search', 20) +
							'<input class="mtd-input" data-role="search" placeholder="搜索号码或内容" autocomplete="off"></label>' +
						'<span class="mtd-grow"></span>' +
						'<button class="mtd-btn is-primary mtd-pressable" data-role="compose" type="button">' + C.icon('add', 16) + '新会话</button>' +
					'</div>' +
					'<div class="mtd-im-threads" data-role="threads"></div>' +
				'</aside>' +
				'<section class="mtd-im-chat">' +
					'<header class="mtd-im-chat-head">' +
						'<button class="mtd-icon-button mtd-im-back" data-role="back" type="button" aria-label="返回会话列表">' + C.icon('arrowBack', 20) + '</button>' +
						'<div class="mtd-im-chat-title"><b data-role="chat-number">选择一个会话</b><span data-role="chat-count"></span></div>' +
						'<button class="mtd-icon-button is-danger" data-role="delete-thread" type="button" title="删除整个会话" aria-label="删除整个会话">' + C.icon('delete', 20) + '</button>' +
					'</header>' +
					'<div class="mtd-im-bubbles" data-role="bubbles">' + UI.empty('从左侧选择一个号码查看对话', 'chat') + '</div>' +
					'<div class="mtd-im-composer">' +
						'<textarea class="mtd-textarea" data-role="draft" placeholder="输入短信内容，回车发送"></textarea>' +
						'<button class="mtd-btn is-primary mtd-pressable" data-role="send" type="button">' + C.icon('send', 16) + '发送</button>' +
					'</div>' +
				'</section>' +
			'</div>';

		var im = page.querySelector('.mtd-im');
		var searchInput = page.querySelector('[data-role="search"]');
		var threadsEl = page.querySelector('[data-role="threads"]');
		var bubblesEl = page.querySelector('[data-role="bubbles"]');
		var chatNumberEl = page.querySelector('[data-role="chat-number"]');
		var chatCountEl = page.querySelector('[data-role="chat-count"]');
		var draftEl = page.querySelector('[data-role="draft"]');
		var sendBtn = page.querySelector('[data-role="send"]');

		var messages = [];
		var threads = [];
		var activeNumber = null;

		function parseTime(value) {
			if (value == null || value === '') return 0;
			if (typeof value === 'string') {
				var sm = /^(\d{2})\/(\d{2})\/(\d{2}),(\d{2}):(\d{2}):(\d{2})$/.exec(value);
				if (sm) return new Date(2000 + Number(sm[1]), Number(sm[2]) - 1, Number(sm[3]), Number(sm[4]), Number(sm[5]), Number(sm[6])).getTime();
			}
			var n = Number(value);
			if (!isFinite(n)) return 0;
			return n < 1e11 ? n * 1000 : n;
		}

		function displayTime(value) {
			var sm = typeof value === 'string' ? /^\d{2}\/(\d{2}\/\d{2}),(\d{2}:\d{2}:\d{2})$/.exec(value) : null;
			if (sm) return sm[1] + ' ' + sm[2].slice(0, 5);
			var t = parseTime(value);
			if (!t) return '--:--';
			var d = new Date(t);
			function pad(x) { return String(x).padStart(2, '0'); }
			return pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
		}

		function normalizeEntry(e) {
			return {
				index: e.index != null ? e.index : (e.id != null ? e.id : ''),
				direction: e.direction === 'sent' || e.sent === true ? 'sent' : 'received',
				number: e.number || e.phone || e.address || '',
				content: e.content || e.body || e.text || e.error || '',
				time: e.time != null ? e.time : (e.timestamp != null ? e.timestamp : e.ts),
				t: parseTime(e.time != null ? e.time : (e.timestamp != null ? e.timestamp : e.ts)),
				concat: e.concat || null
			};
		}

		/* Concatenated SMS arrive as separate PDU parts with an out-of-order
		 * index. Reassemble by reference and partNumber before grouping. */
		function mergeSegments(list) {
			var buckets = {};
			var out = [];
			list.forEach(function (e) {
				var cc = e.concat;
				if (cc && cc.partsCount > 1 && cc.reference != null) {
					var key = e.direction + '|' + e.number + '|' + cc.reference;
					if (!buckets[key]) {
						buckets[key] = { parts: [], template: e };
						out.push(buckets[key]);
					}
					buckets[key].parts.push(e);
				} else {
					out.push({ parts: [e], template: e });
				}
			});
			return out.map(function (g) {
				if (g.parts.length === 1) return g.parts[0];
				g.parts.sort(function (a, b) {
					return Number(a.concat.partNumber || 0) - Number(b.concat.partNumber || 0);
				});
				return {
					index: g.parts[0].index,
					indices: g.parts.map(function (p) { return p.index; }),
					direction: g.template.direction,
					number: g.template.number,
					content: g.parts.map(function (p) { return p.content || ''; }).join(''),
					time: g.parts[0].time,
					t: g.parts[0].t,
					parts: g.parts.length
				};
			});
		}

		function buildThreads(raw) {
			messages = mergeSegments(raw.map(normalizeEntry)).sort(function (a, b) { return a.t - b.t; });
			var byNumber = {};
			messages.forEach(function (m) {
				var key = m.number || '未知号码';
				if (!byNumber[key]) byNumber[key] = [];
				byNumber[key].push(m);
			});
			threads = Object.keys(byNumber).map(function (number) {
				var list = byNumber[number];
				return { number: number, messages: list, last: list[list.length - 1] };
			}).sort(function (a, b) { return (b.last.t || 0) - (a.last.t || 0); });
			if (activeNumber && !byNumber[activeNumber]) activeNumber = null;
		}

		function initials(number) {
			var digits = String(number || '').replace(/\D/g, '');
			return digits ? digits.slice(-2) : '#';
		}

		function renderThreads() {
			var q = searchInput.value.trim().toLowerCase();
			var visible = threads.filter(function (thread) {
				if (!q) return true;
				return String(thread.number).toLowerCase().indexOf(q) >= 0 ||
					thread.messages.some(function (m) { return String(m.content || '').toLowerCase().indexOf(q) >= 0; });
			});
			if (!visible.length) {
				threadsEl.innerHTML = UI.empty(threads.length ? '没有符合条件的会话' : '暂无短信会话', 'chat');
				return;
			}
			threadsEl.innerHTML = visible.map(function (thread) {
				var last = thread.last;
				var preview = String(last.content || '').replace(/\s+/g, ' ').slice(0, 60) || '（空消息）';
				var active = thread.number === activeNumber ? ' is-active' : '';
				return '<button class="mtd-im-thread' + active + '" data-number="' + C.esc(thread.number) + '" type="button">' +
					'<span class="mtd-im-avatar">' + C.esc(initials(thread.number)) + '</span>' +
					'<span class="mtd-im-thread-main">' +
						'<span class="mtd-im-thread-top"><b>' + C.esc(thread.number) + '</b>' +
							'<time>' + C.esc(displayTime(last.time)) + '</time></span>' +
						'<span class="mtd-im-thread-preview">' + (last.direction === 'sent' ? '我: ' : '') + C.esc(preview) + '</span>' +
					'</span>' +
					'<span class="mtd-im-count">' + thread.messages.length + '</span>' +
				'</button>';
			}).join('');
		}

		function renderChat() {
			var thread = null;
			for (var i = 0; i < threads.length; i++) {
				if (threads[i].number === activeNumber) { thread = threads[i]; break; }
			}
			if (!thread) {
				im.classList.remove('is-chat-open');
				chatNumberEl.textContent = '选择一个会话';
				chatCountEl.textContent = '';
				bubblesEl.innerHTML = UI.empty('从左侧选择一个号码查看对话', 'chat');
				return;
			}
			im.classList.add('is-chat-open');
			chatNumberEl.textContent = thread.number;
			chatCountEl.textContent = thread.messages.length + ' 条';
			if (!thread.messages.length) {
				bubblesEl.innerHTML = UI.empty('还没有消息，发送第一条吧', 'chat');
				return;
			}
			bubblesEl.innerHTML = thread.messages.map(function (m) {
				var outgoing = m.direction === 'sent';
				return '<div class="mtd-im-bubble ' + (outgoing ? 'is-outgoing' : 'is-incoming') + '">' +
					'<div class="mtd-im-bubble-body">' + C.esc(m.content || '') + '</div>' +
					'<div class="mtd-im-bubble-meta">' +
						'<span>' + C.esc(displayTime(m.time)) + '</span>' +
						(m.parts ? '<span>' + m.parts + ' 段合并</span>' : '') +
						'<button class="mtd-im-bubble-del" data-index="' + C.esc(String(m.index)) + '" type="button" title="删除这条">删除</button>' +
					'</div></div>';
			}).join('');
			window.setTimeout(function () { bubblesEl.scrollTop = bubblesEl.scrollHeight; }, 0);
		}

		function load() {
			return API.sms('list').then(function (res) {
				if (!res || res.success === false) throw new Error((res && res.error) || '读取失败');
				var raw = res.entries || (res.result && res.result.entries) || res.messages || [];
				buildThreads(raw);
				renderThreads();
				renderChat();
				shell.setLive('live', '会话已同步');
			}).catch(function (err) {
				shell.setLive('wait', '读取失败');
				threadsEl.innerHTML = UI.empty((err && err.message) || '读取失败', 'chat');
			});
		}

		searchInput.addEventListener('input', renderThreads);

		threadsEl.addEventListener('click', function (ev) {
			var btn = ev.target.closest ? ev.target.closest('.mtd-im-thread') : null;
			if (!btn) return;
			activeNumber = btn.getAttribute('data-number');
			renderThreads();
			renderChat();
		});

		page.querySelector('[data-role="back"]').addEventListener('click', function () {
			activeNumber = null;
			renderThreads();
			renderChat();
		});

		bubblesEl.addEventListener('click', function (ev) {
			var btn = ev.target.closest ? ev.target.closest('.mtd-im-bubble-del') : null;
			if (!btn) return;
			var idx = btn.getAttribute('data-index');
			UI.confirm('删除短信', '确定删除第 ' + idx + ' 条短信？此操作不可撤销。').then(function (ok) {
				if (!ok) return;
				return API.sms('delete', { indices: [idx] }).then(function (res) {
					if (!res || res.success === false) throw new Error((res && res.error) || '删除失败');
					UI.toast('已删除', 'ok');
					return load();
				}).catch(function (err) { UI.toast((err && err.message) || '删除失败', 'error'); });
			});
		});

		page.querySelector('[data-role="delete-thread"]').addEventListener('click', function () {
			if (!activeNumber) return;
			var thread = null;
			for (var i = 0; i < threads.length; i++) if (threads[i].number === activeNumber) thread = threads[i];
			if (!thread) return;
			var indices = [];
			thread.messages.forEach(function (m) {
				(m.indices || [m.index]).forEach(function (idx) { if (idx !== '' && idx != null) indices.push(idx); });
			});
			UI.confirm('删除会话', '确定删除与 ' + activeNumber + ' 的全部 ' + thread.messages.length + ' 条消息？').then(function (ok) {
				if (!ok) return;
				if (!indices.length) { activeNumber = null; renderChat(); return; }
				return API.sms('delete', { indices: indices }).then(function (res) {
					if (!res || res.success === false) throw new Error((res && res.error) || '删除失败');
					UI.toast('会话已删除', 'ok');
					activeNumber = null;
					return load();
				}).catch(function (err) { UI.toast((err && err.message) || '删除失败', 'error'); });
			});
		});

		var sheet = UI.sheet('新建会话');
		sheet.body.innerHTML =
			'<div class="mtd-field"><label>目标号码</label>' +
				'<input class="mtd-input" data-role="dest" placeholder="例如 +8613800138000" autocomplete="off"></div>';
		sheet.actions.innerHTML =
			'<button class="mtd-btn is-ghost mtd-pressable" data-act="cancel" type="button">取消</button>' +
			'<button class="mtd-btn is-primary mtd-pressable" data-act="open" type="button">打开会话</button>';
		var destInput = sheet.body.querySelector('[data-role="dest"]');

		page.querySelector('[data-role="compose"]').addEventListener('click', function () {
			sheet.open();
			window.setTimeout(function () { destInput.focus(); }, 220);
		});
		sheet.actions.querySelector('[data-act="cancel"]').addEventListener('click', function () { sheet.close(); });
		sheet.actions.querySelector('[data-act="open"]').addEventListener('click', function () {
			var dest = destInput.value.trim();
			if (!dest) { UI.toast('请填写目标号码', ''); return; }
			activeNumber = dest;
			sheet.markSaved();
			sheet.close();
			renderThreads();
			renderChat();
		});

		function sendDraft() {
			if (!activeNumber) { UI.toast('请先选择或新建一个会话', ''); return; }
			var text = draftEl.value.trim();
			if (!text) { UI.toast('请输入短信内容', ''); return; }
			UI.setBusy(sendBtn, true);
			API.sms('send', { destination: activeNumber, message: text, dedup_key: activeNumber + '|' + text })
				.then(function (res) {
					if (!res || res.success === false) throw new Error((res && res.error) || '发送失败');
					UI.toast('短信已提交', 'ok');
					draftEl.value = '';
					return load();
				})
				.catch(function (err) { UI.toast((err && err.message) || '发送失败', 'error'); })
				.then(function () { UI.setBusy(sendBtn, false); });
		}
		sendBtn.addEventListener('click', sendDraft);
		draftEl.addEventListener('keydown', function (ev) {
			if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); sendDraft(); }
		});

		shell.onRefresh(load);
		load();
		return shell.el;
	}
});
