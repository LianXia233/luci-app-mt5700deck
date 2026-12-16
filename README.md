# luci-app-mt5700deck

独立的 LuCI 前端插件，提供卡片圆角、柔和阴影、导航轨、渐变强调色、入场/脉冲/绘制动画与手机底部导航等现代化界面效果。

## 命名与隔离

| 项目 | 本插件 | 说明 |
| :--- | :--- | :--- |
| 包名 | `luci-app-mt5700deck` | 区别于现有 `luci-app-mt5700` |
| 菜单 | `admin/mt5700deck/*` | 区别于现有 `admin/modem/5g/*` |
| JS 模块 | `mt5700deck/*` | 区别于现有 `mt5700d/*` |
| CSS 前缀 | `mtd-`、变量 `--mtd-*` | 区别于现有 `mt5700-*`；样式全部限定在 `.mtd-shell` 内 |
| 全局对象 | `Mt5700DeckAPI` / `Mt5700DeckUI` / `Mt5700DeckCompat` | 不覆盖现有 `Mt5700*` 全局 |
| API 常量 | `MTD_*` | 插件自有常量前缀 |

后端 RPC 对象名 `mt5700`、UCI 配置 `mt5700d`、服务名 `mt5700d` 属于**既有后端契约**，仅作为字面量复用，不属于插件命名空间。

## 页面

- `状态总览`：模组标识、信号、SIM、USB 链路、实时上下行速率波形、流量统计；快慢双周期轮询，不阻塞 UI。下方“网络详情”提供网络、设备、SIM、APN 四个页签，展示 IMEI/IMSI/ICCID、固件、PLMN、漫游、IPv4/IPv6、网关/DNS、QoS 与签约速率。
- `短信中心`：读取列表、发送、删除；复用后端短信事务接口，前端不拼 PDU。
- `AT 终端`：只读快捷指令与自定义命令，结构化展示后端应答。
- `服务设置`：模块化配置入口，覆盖调制解调器连接、网络与界面、通知与推送、推送文案；保留外部 WebSocket/RPC 监听、认证密钥、企业微信/QQ 通道、定时推送和模板配置，保存后可重启后端。

## 后端对接

所有页面通过 LuCI 自身的 rpcd 桥接调用既有对象，新增 ACL 文件 `root/usr/share/rpcd/acl.d/luci-app-mt5700deck.json` 只声明本插件需要的方法：

- `mt5700.at` / `mt5700.batch` / `mt5700.events`
- `mt5700.netrate` / `mt5700.usage` / `mt5700.usb` / `mt5700.logs`
- `mt5700.sms`（读列表、写发送/删除）
- `service.list` / `service.set` / `rc.init`（设置页重启后端）
- UCI 配置包 `mt5700d` 的读写

本插件**不包含任何后端代码**，不重写 init.d、hotplug、rpcd ucode 或 Rust 服务。

## 安装

将本目录放到 OpenWrt 源码树的 `package/` 下（或 feeds 中的同名目录），选中 `luci-app-mt5700deck` 编译：

```sh
make package/luci-app-mt5700deck/compile V=s
```

运行时依赖 `luci-app-mt5700` 提供的 rpcd ucode 对象 `mt5700` 与 Rust 后端。

## GitHub Actions 云编译

推送到 `master`、推送 `v*` 标签或在 Actions 页面手动派发时，会使用 `openwrt/sdk:aarch64_cortex-a53-25.12.5` 构建面向 ARM64 Cortex-A53 的 APK。构建构件保留 7 天；`master` 成功后还会自动发布到固定 Release 标签 `latest-aarch64_cortex-a53`，推送 `v*` 标签时发布到对应版本标签。

Release 附件包括：

- `luci-app-mt5700deck-*.apk`
- `luci-i18n-mt5700deck-zh-cn-*.apk`
- `ARCH.txt`（SDK 实际架构、目标板和版本信息）
- `SHA256SUMS`

发布任务会删除除当前目标标签外的历史 GitHub Release，并先清理当前 Release 的旧附件再上传新包，因此 Releases 页面只保留最新一次发布；Git 标签不会被删除，版本历史仍可追溯。PR 构建只做检查和构件上传，不发布 Release。

本仓库是纯 LuCI 前端包，OpenWrt 包元数据中的 `PKGARCH` 为 `all`；CI 使用 Cortex-A53 目标 SDK 生成与目标固件一致的 APK 依赖元数据，产物可安装到对应 A53 固件，也可用于其他兼容 OpenWrt 架构。LuCI/rpcd 基础组件假定由目标固件提供，包管理器额外解析 `luci-app-mt5700` 后端包。

## 视觉与动效

CSS 变量、布局尺寸、圆角、阴影、缓动与关键帧统一使用 `mtd-` 命名空间：

- **设计令牌**：`22px / 16px / 999px` 圆角、`#2f7cf6` 主色、`#8b5cf6` 下行色、亮/暗双主题 Surface 色阶、`cubic-bezier(.22,.61,.36,1)` 缓动。
- **壳层**：桌面 164px 可折叠导航轨（折叠 68px，localStorage 记忆），手机悬浮胶囊底栏 + 滑动指示器；顶部实时 `live-dot` 脉冲、上下行流量胶囊、圆形刷新按钮。
- **卡片**：34px 字形图标砖、22px 大圆角、悬浮上浮；状态卡含旋转花环徽章、ECG 扫描线、状态芯片脉冲、大字号主信息；速率卡含贴边渐变面积图、末点信标呼吸、描线动画。
- **动效关键帧**：`rise` 阶梯入场、`live-pulse`、`status-dot-pulse`、`shimmer`、`ip-refresh-pulse`、`flower-spin`/`flower-counter-spin`、`ecg-sweep`、`chart-beacon`、`wave-flow`、`draw`、`radar-pulse`/`radar-spin`、`ripple`、`spin`，并统一在 `prefers-reduced-motion` 下关闭。
- **交互组件**：M3 弹性开关（thumb 弹跳）、胶囊按钮与按压涟漪、分段胶囊/横向滚动芯片、雷达空态、骨架屏、居中 Toast、确认对话框、右下抽屉（≥860px）/ 底部 Sheet（<860px）与未保存提示条。
- **响应式断点**：`860px` 切换抽屉与移动布局，`560px` 单列卡片与全宽搜索。

## 页面与功能适配

- `状态总览`：状态卡 + 双速率卡 + 流量/模组信息卡 + 网络详情卡，快慢双周期轮询；`netrate` 差分绘制实时曲线，`usage_ctl reset` 可清零；详情页签通过 `CIMI/CGSN/CGMR/CGREG/DHCP/CGPADDR/CGDCONT/DSAMBR/C5GQOSRDP` 等只读指令补齐设备、SIM、APN 与签约速率。
- `短信中心`：搜索、全部/接收/已发送分段过滤、卡片式短信项、删除确认、撰写抽屉（未保存保护、发送中锁）。
- `AT 终端`：横向快捷指令芯片、历史命令上下键、等宽日志卡（时间/级别/消息三列）。
- `服务设置`：四张配置模块卡片 + 独立抽屉表单，覆盖串口/by-id、网络接口、RPC/WebSocket 监听、DNS、锁屏、壁纸、通知通道、定时/巡检频率、QQ 绑定与推送模板；保存后通过 `rc.init`/ubus 重启或自愈后端。

## 文档与验证

- `tests/mt5700deck-static-test.js`：命名空间隔离、关键帧与断点齐备性、菜单/ACL/JS 语法契约检查。
  ```sh
  node tests/mt5700deck-static-test.js
  ```

## 中文与翻译（汉化）

- 界面可见文案以简体中文为源串；共享组件（页面标题、卡片、按钮、弹窗、Sheet、导航）统一经 `mt5700deck/compat.js` 的 `tr()`（`C.tr`）调用 LuCI 全局 `_()`，Node/离线环境自动回退原文。
- `po/templates/luci-app-mt5700deck.pot` 与 `po/zh_Hans/luci-app-mt5700deck.po` 保持同一 msgid 集合，菜单标题全部覆盖，`tests/mt5700deck-static-test.js` 内置 PO/POT 一致性与翻译入口门禁。
- 编译同时产出中文语言包 `luci-i18n-mt5700deck-zh-cn`：安装 `/usr/lib/lua/luci/i18n/luci-app-mt5700deck.zh-cn.lmo`，并通过 uci-defaults 将 LuCI 语言设为简体中文。
- `dist/` 下为 OpenWrt 25.12.5 SDK 编译产物（`luci-app-mt5700deck-1.0.0-r1.apk`、`luci-i18n-mt5700deck-zh-cn-*.apk` 与 `SHA256SUMS`）。
