# luci-app-mt5700deck

独立的 LuCI 前端插件，采用 flclash WebUI 的视觉语言（卡片圆角、柔和阴影、导航轨、渐变强调色、入场/脉冲/绘制动画与手机底部导航），但**不使用 flclash 的包名、模块名、类名或接口名**，也不修改 `luci-app-mt5700` 仓库中的任何文件。

## 命名与隔离

| 项目 | 本插件 | 说明 |
| :--- | :--- | :--- |
| 包名 | `luci-app-mt5700deck` | 区别于现有 `luci-app-mt5700` |
| 菜单 | `admin/mt5700deck/*` | 区别于现有 `admin/modem/5g/*` |
| JS 模块 | `mt5700deck/*` | 区别于现有 `mt5700d/*` |
| CSS 前缀 | `mtd-`、变量 `--mtd-*` | 区别于现有 `mt5700-*`；样式全部限定在 `.mtd-shell` 内 |
| 全局对象 | `Mt5700DeckAPI` / `Mt5700DeckUI` / `Mt5700DeckCompat` | 不覆盖现有 `Mt5700*` 全局 |
| API 常量 | `MTD_*` | 不复用 flclash 的常量名 |

后端 RPC 对象名 `mt5700`、UCI 配置 `mt5700d`、服务名 `mt5700d` 属于**既有后端契约**，仅作为字面量复用，不属于插件命名空间。

## 页面

- `状态总览`：模组标识、信号、SIM、USB 链路、实时上下行速率波形、流量统计；快慢双周期轮询，不阻塞 UI。
- `短信中心`：读取列表、发送、删除；复用后端短信事务接口，前端不拼 PDU。
- `AT 终端`：只读快捷指令与自定义命令，结构化展示后端应答。
- `服务设置`：独立配置外部 WebSocket 监听开关/范围/端口、WebSocket 认证密钥与 LuCI 内部 ubus 认证密钥，支持随机生成与保存后重启后端。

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

运行时依赖 `luci-app-mt5700`（提供 rpcd ucode 对象 `mt5700` 与 Rust 后端），但不会改动它的页面或文件。

## 视觉与动效（源码级复刻）

CSS 变量、布局尺寸、圆角、阴影、缓动与关键帧逐条对照参考 WebUI 后重新命名到 `mtd-`：

- **设计令牌**：`22px / 16px / 999px` 圆角、`#2f7cf6` 主色、`#8b5cf6` 下行色、亮/暗双主题 Surface 色阶、`cubic-bezier(.22,.61,.36,1)` 缓动。
- **壳层**：桌面 164px 可折叠导航轨（折叠 68px，localStorage 记忆），手机悬浮胶囊底栏 + 滑动指示器；顶部实时 `live-dot` 脉冲、上下行流量胶囊、圆形刷新按钮。
- **卡片**：34px 字形图标砖、22px 大圆角、悬浮上浮；状态卡含旋转花环徽章、ECG 扫描线、状态芯片脉冲、大字号主信息；速率卡含贴边渐变面积图、末点信标呼吸、描线动画。
- **动效关键帧**：`rise` 阶梯入场、`live-pulse`、`status-dot-pulse`、`shimmer`、`ip-refresh-pulse`、`flower-spin`/`flower-counter-spin`、`ecg-sweep`、`chart-beacon`、`wave-flow`、`draw`、`radar-pulse`/`radar-spin`、`ripple`、`spin`，并统一在 `prefers-reduced-motion` 下关闭。
- **交互组件**：M3 弹性开关（thumb 弹跳）、胶囊按钮与按压涟漪、分段胶囊/横向滚动芯片、雷达空态、骨架屏、居中 Toast、确认对话框、右下抽屉（≥860px）/ 底部 Sheet（<860px）与未保存提示条。
- **响应式断点**：`860px` 切换抽屉与移动布局，`560px` 单列卡片与全宽搜索。

## 页面与功能适配

- `状态总览`：状态卡 + 双速率卡 + 流量/模组信息卡，快慢双周期轮询；`netrate` 差分绘制实时曲线，`usage_ctl reset` 可清零。
- `短信中心`：搜索、全部/接收/已发送分段过滤、卡片式短信项、删除确认、撰写抽屉（未保存保护、发送中锁）。
- `AT 终端`：横向快捷指令芯片、历史命令上下键、等宽日志卡（时间/级别/消息三列）。
- `服务设置`：总开关 + 监听范围/端口、独立 WebSocket 密钥（随机生成）、内部 ubus 密钥、保存并重启后端。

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
