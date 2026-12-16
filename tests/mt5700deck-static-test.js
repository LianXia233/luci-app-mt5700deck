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
ok(/function signalQuality/.test(statusJs) && /function mtdSinrQuality/.test(statusJs), 'status hero must explain signal quality');
ok(!/var\s+sinrQuality\s*=\s*sinrQuality\(/.test(statusJs), 'status refresh must not shadow the SINR quality helper with a same-named local variable');
ok(/读取异常/.test(statusJs) && /console\.error\('MT5700 status render failed:/.test(statusJs), 'status render failures must leave a visible retry/error state');
ok(!/data-role="chips"/.test(statusJs), 'status hero should use structured metric tiles instead of the old chip row');
ok(/\.mtd-hero-metrics/.test(css) && /\.mtd-hero-metric\[data-tone="good"\]/.test(css), 'CSS must style structured hero metrics and tones');
ok(/@media \(max-width: 640px\)[\s\S]*\.mtd-hero-metrics/.test(css), 'status hero must adapt metric grid on mobile');
ok(/\.mtd-status-card \.mtd-country-badge[\s\S]*--mtd-primary/.test(css), 'unknown-state modem badge must use the brand color system instead of black');
(function () {
	const hero = statusJs.indexOf('mtd-hero-id-row');
	const stack = statusJs.indexOf('mtd-ip-stack', hero);
	const orb = statusJs.indexOf('mtd-signal-orb', stack);
	const metrics = statusJs.indexOf('mtd-hero-metrics', orb);
	ok(hero >= 0 && stack > hero && orb > stack && metrics > orb, 'signal flower must live in the identity row so it shares the NR flower center line');
})();
ok(statusJs.includes('function mtdSignalIconSvg'), 'signal flower must render a dedicated dynamic SVG icon');
ok(statusJs.includes('data-role="signal-icon"') && statusJs.includes('mtd-signal-slash'), 'signal SVG must include an offline/no-data state mark');
ok(!/data-role="signal-value"/.test(statusJs), 'signal flower must not duplicate the numeric RSRP readout');
const paintSignalSrc = extractFunction(statusJs, 'paintSignal');
ok(paintSignalSrc.includes("setAttribute('data-level'") && paintSignalSrc.includes("setAttribute('aria-label'"), 'paintSignal must expose level state and an accessible text label');
ok(/@keyframes mtd-signal-bar-pulse/.test(css) && /prefers-reduced-motion: reduce[\s\S]*mtd-signal-bar\.is-lit/.test(css), 'active signal bars must animate and respect reduced motion');

function extractFunction(src, name) {
	const start = src.indexOf(`function ${name}`);
	ok(start >= 0, `missing function ${name}`);
	const bodyStart = src.indexOf('{', start);
	let depth = 0;
	for (let i = bodyStart; i < src.length; i++) {
		if (src[i] === '{') depth++;
		if (src[i] === '}') {
			depth--;
			if (depth === 0) return src.slice(start, i + 1);
		}
	}
	throw new Error(`unbalanced function ${name}`);
}
const parseEons = new Function(`${extractFunction(statusJs, 'mtdParseEons')}; return mtdParseEons;`)();
ok(parseEons('^EONS: 0,46000,"","",0,"4E2D56FD79FB52A8"').name.includes('中国移动'), 'EONS UCS2 hex operator names must decode as UTF-16 code units');

/* 旧版控件与 LuCI 原生控件必须收敛到同一套 deck 样式。 */
ok(/\.mtd-shell \.mt5700-switch input\[type="checkbox"\]/.test(css), 'legacy switches must be unified with deck switch geometry');
ok(/\.mtd-shell \.mt5700-btn-primary[\s\S]*background: var\(--mtd-primary\)/.test(css), 'legacy primary buttons must use deck primary color');
ok(/\.mtd-shell \.cbi-button-remove[\s\S]*var\(--mtd-bad\)/.test(css), 'destructive buttons must use deck danger treatment');
ok(/@media \(max-width: 768px\)[\s\S]*\.mtd-detail-grid/.test(css), 'detail grids must collapse on narrow screens');
ok(/@media \(max-width: 768px\)[\s\S]*overflow-x: auto/.test(css), 'wide tables and tab strips must remain scrollable on mobile');
ok(/@media \(max-width: 859px\)[\s\S]*\.mt5700-grid-2[\s\S]*grid-template-columns: minmax\(0, 1fr\)/.test(css), 'legacy two-column cards must stack at the same breakpoint as bottom navigation');
ok(/\.mtd-terminal-toolbar[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/.test(css), 'AT terminal action row must not squeeze the send button into a clipped circle');
ok(/\.mtd-bottom-nav[\s\S]*overflow-x: auto/.test(css), 'long mobile navigation must scroll instead of clipping items');
ok(/\.mt-imei-code[\s\S]*overflow-wrap: anywhere/.test(css), 'long IMEI and IPv6 tokens must wrap inside narrow cards');
ok(/\.at-autorefresh input\[type="checkbox"\][\s\S]*width: 46px/.test(css), 'auto-refresh setting checkbox must use the unified switch geometry');
const uiJsForNav = read('htdocs/luci-static/resources/mt5700deck/ui.js');
ok((uiJsForNav.match(/\{ id: '/g) || []).length >= 10, 'deck has enough mobile destinations to require a scrollable nav');
ok(/MTD_UI_VERSION = '1\.0\.6'/.test(read('htdocs/luci-static/resources/mt5700deck/compat.js')), 'CSS cache-busting version must be bumped after visual changes');
const readme = read('README.md');
ok(fs.existsSync(path.join(root, 'docs/images/status-overview.png')), 'README preview screenshot must exist in docs/images');
ok(readme.includes('docs/images/status-overview.png'), 'README must embed the status overview preview screenshot');
ok(readme.includes('https://github.com/LianXia233/luci-app-mt5700'), 'README must link to the paired backend repository');
ok(!/\.mtd-status-inner \.mtd-signal-orb\s*\{\s*display:\s*none/.test(css), 'mobile status flower signal badge must remain visible');
const flowerAlignmentCss = css.slice(css.indexOf('状态花形信号标识与底部导航安全距离'));
ok(/\.mtd-hero-id-row \.mtd-signal-orb[\s\S]*?align-self:\s*center/.test(flowerAlignmentCss), 'desktop signal flower must center within the identity row');
ok(/top:\s*50%\s*!important[\s\S]*transform:\s*translateY\(-50%\)/.test(flowerAlignmentCss), 'mobile signal flower must vertically center with the identity row');
ok(/@media \(max-width: 859px\)[\s\S]*?\.mtd-status-card \.mtd-signal-orb[\s\S]*?display:\s*grid/.test(css), 'mobile flower signal badge must be compactly repositioned');
ok(/\.mtd-shell \.mtd-main[\s\S]*?padding-bottom:\s*calc\(116px/.test(css), 'mobile page bottom space must clear the floating navigation');
ok(/\.mtd-shell \.mt5700-logtoolbar[\s\S]*?border-radius:\s*18px/.test(css), 'log toolbar must use a grouped card layout');
ok(/@media \(max-width: 859px\)[\s\S]*?\.mtd-shell \.mt5700-loglist[\s\S]*?max-height:\s*none/.test(css), 'mobile log list should use natural page scrolling instead of a nested short scroll box');
ok(/@media \(min-width: 1101px\)[\s\S]*?\.mtd-shell \.mt5700-logtoolbar[\s\S]*?display:\s*grid/.test(css), 'wide log toolbar must use a dense aligned grid');
ok(/\.mtd-shell \.mt5700-logpanel-hint[\s\S]*?overflow-wrap:\s*anywhere/.test(css), 'long log panel hints must wrap instead of clipping');
ok(/@media \(max-width: 480px\)[\s\S]*?\.mtd-shell \.mt5700-logtoolbar[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\)/.test(css), 'narrow log toolbar controls must stack in one column');
const mobileGridRule = css.match(/\.mtd-shell \.mtd-detail-grid,[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\)\s*!important;\s*\}/);
ok(mobileGridRule && !mobileGridRule[0].includes('mtd-speed-pair'), 'mobile speed pair must not be forced into one stacked column');
const mobileSpeedCss = css.slice(css.indexOf('速率卡：手机端也保持上传/下载左右并排'));
ok(/grid-template-columns:\s*repeat\(2,\s*minmax\(0, 1fr\)\)\s*!important/.test(mobileSpeedCss), 'upload and download rates must remain side by side on phones');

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
