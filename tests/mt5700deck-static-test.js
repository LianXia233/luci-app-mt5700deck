// Static contract checks for the independent Mt5700Deck LuCI plugin.
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
function allFiles(dir, out) {
	out = out || [];
	fs.readdirSync(path.join(root, dir)).forEach((name) => {
		const rel = path.join(dir, name);
		const st = fs.statSync(path.join(root, rel));
		if (st.isDirectory()) allFiles(rel, out);
		else out.push(rel.replace(/\\/g, '/'));
	});
	return out;
}

const files = allFiles('htdocs').concat(allFiles('root')).filter((f) => /\.(js|css|json)$/.test(f));
let checks = 0;
function ok(cond, msg) { checks++; if (!cond) throw new Error(msg); }

const jsFiles = files.filter((f) => f.endsWith('.js'));
jsFiles.forEach((f) => {
	let src = read(f);
	ok(!/linkdeck|LinkDeck|LD_|\.ld-|--ld-/.test(src), `${f}: old namespace leaked`);
	try { new Function(src); } catch (e) { throw new Error(`${f}: syntax error: ${e.message}`); }
	checks++;
});

const css = read('htdocs/luci-static/resources/mt5700deck.css');
ok(!/\.ld-|--ld-/.test(css), 'CSS still uses old ld- prefix');
ok(/\.mtd-shell/.test(css) && /--mtd-primary/.test(css), 'CSS must define mtd- shell and tokens');
ok(/@media \(max-width: 859px\)/.test(css), 'CSS must contain tablet/mobile breakpoint');
ok(/@media \(max-width: 560px\)/.test(css), 'CSS must contain phone breakpoint');
ok(/@media \(min-width: 860px\)/.test(css), 'CSS must switch sheet to desktop drawer');
ok(/prefers-reduced-motion/.test(css), 'CSS must respect reduced motion');
ok(/\.mtd-rail\.is-collapsed/.test(css), 'CSS must support collapsed rail');
ok(/\.mtd-nav-slider/.test(css), 'CSS must include sliding bottom nav indicator');
ok(/\.mtd-status-card/.test(css) && /\.mtd-speed-card/.test(css), 'CSS must include status and speed cards');
[
	'mtd-live-pulse', 'mtd-rise', 'mtd-status-dot-pulse', 'mtd-shimmer',
	'mtd-ip-refresh-pulse', 'mtd-flower-spin', 'mtd-flower-counter-spin',
	'mtd-ecg-sweep', 'mtd-chart-beacon', 'mtd-wave-flow', 'mtd-radar-pulse',
	'mtd-radar-spin', 'mtd-ripple'
].forEach((k) => ok(css.indexOf('@keyframes ' + k) >= 0, `CSS missing cloned keyframes ${k}`));

const menu = JSON.parse(read('root/usr/share/luci/menu.d/luci-app-mt5700deck.json'));
Object.keys(menu).forEach((key) => {
	ok(key.indexOf('admin/mt5700deck') === 0, `menu key not namespaced: ${key}`);
	const action = menu[key].action || {};
	if (action.path) ok(action.path.indexOf('mt5700deck/') === 0, `view path not namespaced: ${action.path}`);
});

const acl = JSON.parse(read('root/usr/share/rpcd/acl.d/luci-app-mt5700deck.json'));
ok(!!acl['luci-app-mt5700deck'], 'ACL package name must be luci-app-mt5700deck');
ok(Array.isArray(acl['luci-app-mt5700deck'].read.ubus.mt5700), 'ACL must grant read on backend object mt5700');

const makefile = read('Makefile');
ok(/PKG_NAME:=luci-app-mt5700deck/.test(makefile), 'Makefile package name mismatch');
ok(!/luci-app-linkdeck/.test(makefile), 'Makefile still references old package');

/* ---------- 对齐参考插件的网络详情与配置模块 ---------- */
const statusJs = read('htdocs/luci-static/resources/view/mt5700deck/status.js');
[
	'AT+CIMI', 'AT+CGSN', 'AT+CGMR', 'AT+CGREG?', 'AT^DHCP?',
	'AT^DSAMBR=', 'AT+C5GQOSRDP='
].forEach((token) => ok(statusJs.indexOf(token) >= 0, `status.js missing modem query ${token}`));
['网络信息', '设备信息', 'SIM 卡信息', 'APN 信息', '签约速率', 'IMSI', 'ICCID'].forEach((label) => {
	ok(statusJs.indexOf(label) >= 0, `status.js missing detail label ${label}`);
});
ok(/mtdParsePdpAddresses/.test(statusJs) && /mtdParseDhcp/.test(statusJs), 'status.js must parse IPv4/IPv6/DHCP details');
ok(/\.mtd-detail-grid/.test(css) && /\.mtd-detail-tab\.is-active/.test(css), 'CSS must style network detail tabs');

/* 顶部状态卡信息层级：不能只放大显示模组型号。 */
[
	'模组型号', 'RSRP 接收功率', 'SINR 信噪比', '主小区频段', 'SIM 卡状态',
	'data-role="operator"', 'data-role="rsrp-note"', 'data-role="sinr-note"',
	'data-role="band-note"', 'data-role="sim-note"'
].forEach((token) => ok(statusJs.indexOf(token) >= 0, `status hero missing ${token}`));
ok(/function signalQuality/.test(statusJs) && /function sinrQuality/.test(statusJs), 'status hero must explain signal quality');
ok(!/data-role="chips"/.test(statusJs), 'status hero should use structured metric tiles instead of the old chip row');
ok(/\.mtd-hero-metrics/.test(css) && /\.mtd-hero-metric\[data-tone="good"\]/.test(css), 'CSS must style structured hero metrics and tones');
ok(/@media \(max-width: 640px\)[\s\S]*\.mtd-hero-metrics/.test(css), 'status hero must adapt metric grid on mobile');

const settingsJs = read('htdocs/luci-static/resources/view/mt5700deck/settings.js');
[
	'legacy/config-connection', 'legacy/config-network',
	'legacy/config-notify', 'legacy/config-templates'
].forEach((token) => ok(settingsJs.indexOf(token) >= 0, `settings.js missing config module ${token}`));
const configBundle = [
	'config-connection.js', 'config-network.js', 'config-notify.js', 'config-templates.js'
].map((name) => read(`htdocs/luci-static/resources/mt5700deck/legacy/${name}`)).join('\n');
['调制解调器连接', '网络与界面', '通知与推送', '推送文案'].forEach((label) => {
	ok(configBundle.indexOf(label) >= 0, `config modules missing title ${label}`);
});
ok(/MtConfigDrawer\.open/.test(settingsJs), 'settings.js must open modular configuration drawer');
ok(acl['luci-app-mt5700deck'].write.ubus.rc.includes('init'), 'ACL must allow service restart via rc.init');
ok(acl['luci-app-mt5700deck'].write.ubus.service.includes('set'), 'ACL must allow procd service recovery via ubus');

/* ---------- ARM64 Cortex-A53 APK CI ---------- */
const ciWorkflow = read('.github/workflows/build-apk.yml');
const ciScript = read('scripts/ci-build-apk.sh');
const releaseScript = read('scripts/ci-release.sh');
ok(/openwrt\/sdk:aarch64_cortex-a53-25\.12\.5/.test(ciWorkflow), 'CI must use the aarch64_cortex-a53 OpenWrt SDK image');
ok(/actions\/checkout@v7(?:\.|\s|$)/m.test(ciWorkflow), 'CI must use Node24-native actions/checkout v7');
ok(/actions\/upload-artifact@v7(?:\.|\s|$)/m.test(ciWorkflow), 'CI must use Node24-native actions/upload-artifact v7');
ok(/actions\/download-artifact@v8(?:\.|\s|$)/m.test(ciWorkflow), 'CI must use Node24-native actions/download-artifact v8');
ok(!/actions\/(checkout|upload-artifact)@v[0-6](?:\.|\s|$)/m.test(ciWorkflow), 'CI must not use Node20-era checkout/upload actions');
ok(!/actions\/download-artifact@v[0-7](?:\.|\s|$)/m.test(ciWorkflow), 'CI must not use Node20-era download-artifact actions');
ok(/contents:\s*write/.test(ciWorkflow), 'Release job must have contents: write permission');
ok(/latest-aarch64_cortex-a53/.test(ciWorkflow), 'Branch builds must use a rolling A53 release tag');
ok(/EXPECTED_ARCH="aarch64_cortex-a53"/.test(ciScript), 'SDK build script must gate ARCH_PACKAGES to aarch64_cortex-a53');
ok(/luci-i18n-mt5700deck-zh-cn/.test(ciScript), 'SDK build script must collect the Chinese language APK');
ok(releaseScript.includes('gh api -X DELETE') && releaseScript.includes('repos/${GITHUB_REPOSITORY}/releases/${release_id}'), 'Release script must delete historical GitHub releases');
ok(/gh release (create|edit)/.test(releaseScript), 'Release script must create or update the kept release');
ok(/releases\/tags\/\$\{KEEP_TAG\}/.test(releaseScript), 'Release script must resolve the kept release via its tag before cleaning assets');
ok(/releases\/assets\/\$\{asset_id\}/.test(releaseScript), 'Release script must delete stale assets whose filenames differ by package release');
ok(/gh release upload[^\n]*--clobber/.test(releaseScript), 'Release script must atomically replace same-name release assets with gh upload --clobber');
const releaseEditBlock = releaseScript.match(/gh release edit[\s\S]*?RELEASE_ID=/);
ok(releaseEditBlock && !releaseEditBlock[0].includes('--target'), 'Existing rolling release edit must not pass --target after moving the tag');
ok(/SHA256SUMS/.test(releaseScript), 'Release script must publish checksums');
ok((fs.statSync('scripts/ci-release.sh').mode & 0o111) !== 0, 'scripts/ci-release.sh must be executable');


/* ---------- 中文 i18n 门禁 ---------- */
function parsePo(text) {
	const entries = [];
	let cur = null;
	let field = null;
	function push() {
		if (cur && cur.msgid) entries.push(cur);
		cur = null;
		field = null;
	}
	text.split(/\r?\n/).forEach(function (line) {
		if (/^\s*$/.test(line) || /^#/.test(line)) { push(); return; }
		let m = line.match(/^msgid\s+(.*)$/);
		if (m) {
			if (cur && (cur.msgid || cur.msgstr)) push();
			cur = { msgid: JSON.parse(m[1]), msgstr: '' };
			field = 'msgid';
			return;
		}
		m = line.match(/^msgstr\s+(.*)$/);
		if (m) { cur.msgstr += JSON.parse(m[1]); field = 'msgstr'; return; }
	});
	push();
	return entries;
}
const potEntries = parsePo(read('po/templates/luci-app-mt5700deck.pot'));
const poEntries = parsePo(read('po/zh_Hans/luci-app-mt5700deck.po'));
const potIds = potEntries.map((e) => e.msgid);
const poIds = poEntries.map((e) => e.msgid);
ok(new Set(potIds).size === potIds.length && new Set(poIds).size === poIds.length, 'PO/POT 存在重复 msgid');
ok(potIds.length === poIds.length && potIds.every((id) => poIds.indexOf(id) >= 0), 'PO 模板与 zh_Hans msgid 集合一致');
ok(poEntries.every((e) => e.msgstr !== ''), 'zh_Hans 每条 msgstr 非空');
ok(poEntries.some((e) => e.msgid !== e.msgstr), 'zh_Hans 至少包含实际翻译条目（生成 lmo）');
const menuTitles = Object.values(menu).map((m) => m.title).filter(Boolean);
ok(menuTitles.every((t) => poIds.indexOf(t) >= 0), '菜单标题均已汉化并进入 po');
const compatJs = read('htdocs/luci-static/resources/mt5700deck/compat.js');
const uiJs = read('htdocs/luci-static/resources/mt5700deck/ui.js');
ok(/function mtdTr\(s\)/.test(compatJs) && /typeof _ === 'function'/.test(compatJs), 'compat.js 提供兼容无 LuCI 的翻译入口');
ok(/C\.tr\(/.test(uiJs), '共享 UI 组件文案经过 C.tr()');

console.log(`mt5700deck static contract: ${checks} checks passed`);
