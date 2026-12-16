# luci-app-mt5700deck

面向 **MT5700M-CN** 5G 模组的独立 LuCI 控制台前端。它在 [`luci-app-mt5700`](https://github.com/LianXia233/luci-app-mt5700) 已有 RPC 后端之上提供现代化、响应式的管理界面，覆盖状态监控、短信、AT 终端、拨号与射频配置、运行日志和 FOTA 升级，不重复实现后端服务。

> **搭配后端**：[`LianXia233/luci-app-mt5700`](https://github.com/LianXia233/luci-app-mt5700)
>
> 本插件只提供 LuCI 前端代码与权限声明；`mt5700d` 服务、rpcd ucode 对象和模组控制逻辑仍由该后端仓库提供。

![MT5700 控制台状态总览预览图](docs/images/status-overview.png)

*状态总览桌面端预览：模组状态、动态花形信号图标、实时速率、流量统计与模组信息；截图中的 ICCID/IMEI 等敏感字段已遮挡。*

## 功能概览

- **12 个完整页面**：状态总览、短信中心、AT 终端、拨号设置、网络设置、模组设置、网络扫描、定时任务、运行日志、短信设置、服务设置、固件升级。
- **独立命名空间**：包名 `luci-app-mt5700deck`，菜单 `admin/mt5700deck/*`，JS 模块 `mt5700deck/*`，CSS 前缀 `mtd-`，不会覆盖现有 `mt5700` / `mt5700d` 页面与样式。
- **桌面与移动端双布局**：桌面端使用可折叠侧边导航轨，窄屏切换为悬浮底部胶囊导航；卡片、工具栏、表单、表格和操作条会按可用宽度重新排列，而不是等比缩小。
- **统一设计系统**：圆角卡片、蓝色主色、柔和阴影、动态状态脉冲、速率曲线、按信号等级变化的 SVG 花形图标、亮/暗主题变量和 `prefers-reduced-motion` 降级。
- **真实后端对接**：通过 LuCI rpcd 调用 `mt5700` / `mt5700d`、UCI、服务与文件接口，复用现有短信、日志、锁频、FOTA 等后端事务能力。
- **自动构建发布**：GitHub Actions 使用 OpenWrt 25.12.5 Cortex-A53 SDK 构建 APK，并维护唯一滚动 Release。

## 页面说明

| 页面 | 主要能力 | 后端/指令侧依托 |
| :--- | :--- | :--- |
| **状态总览** | 模组型号、ICCID、运营商、RSRP/SINR、主小区频段、SIM 状态、采样时间与数据接口；动态信号等级图标、上下行并排速率与实时曲线、流量统计；网络详情包含网络、设备、SIM、APN 页签 | `mt5700.batch`、`netrate`、`usage`、`usage_ctl`；`CIMI/CGSN/CGMR/CGREG/DHCP/CGPADDR/CGDCONT/DSAMBR/C5GQOSRDP` 等只读指令 |
| **短信中心** | 按号码聚合会话、长短信合并、搜索、新会话/回复、发送与删除；移动端切换会话列表与聊天视图 | `mt5700.sms` |
| **AT 终端** | 9 条高频只读快捷指令、按手册章节分组的命令库、筛选、历史命令上下键、结构化终端结果；写操作与危险命令二次确认 | `mt5700.at` |
| **拨号设置** | 自动拨号开关、APN 与常用预设、拨号方式、USB/网口模式、后路由、DMZ、PDP 上下文增删改与激活 | `mt5700d` 拨号配置与 AT 命令 |
| **网络设置** | LTE/NR 锁频、邻区扫描（MONNC）、5G 选项、网络拒绝原因；锁频应用会切换飞行模式使配置生效 | AT 锁频、`C5GOPTION`、`^REJINFO` |
| **模组设置** | 设备信息与 IMEI 修改、SIM 槽位/热插拔/PIN、飞行模式、NR/LTE 载波聚合、VoNR、DSS、网卡速率、电源管理、系统配置、温度保护和重置 | 对应 MT5700 AT 指令 |
| **网络扫描** | 按 RAT/PLMN/频段/频点/PCI/子载波间隔筛选，异步接收扫频进度与结果，结果可一键转为锁频配置；离开页面会收掉本页发起的扫描 | `cellscan` 事件与扫频指令 |
| **定时任务** | 夜间/日间两套锁频计划，配置检测间隔、无服务超时、解锁下发和飞行模式切换，支持启停与下次切换状态 | `AT+SCHED` 与 UCI 持久化 |
| **运行日志** | 后端内存缓冲、插件日志文件和 syslog 三路合并；21 个类别分组筛选、关键词高亮、级别/来源过滤、长消息折叠、通知记录、导出与清空 | `mt5700.logs`、日志文件与 syslog |
| **短信设置** | IMS 与短信服务开关、短信中心号码、存储位置及用量、清空短信、USSD 查询 | `AT^IMSSWITCH`、`AT+CSCA`、`AT+CPMS`、`AT+CUSD` |
| **服务设置** | 四张配置模块卡片：调制解调器连接、网络与界面、通知与推送、推送文案；PC 右侧抽屉/移动端底部面板，未保存保护和保存后重启后端 | UCI `mt5700d`、`service.*`、`rc.init` |
| **固件升级** | FOTA 版本查询、下载进度、断点续传、取消下载、下载完成后确认升级；页面重载后恢复挂起或可升级状态 | `AT^FOTAMODE`、`AT^FOTAOEMDL`、`AT^FOTASTATE`、`AT^FWUP` |

## 界面与响应式设计

### 桌面端

- 左侧固定可折叠导航轨（展开 `164px`，折叠 `68px`），折叠状态写入浏览器 `localStorage`。
- 顶部显示页面标题、说明与实时状态指示；主区域采用卡片网格组织状态、速率、流量和模组信息。
- 服务设置等复杂表单在宽屏使用右侧抽屉，避免整页跳转和上下文丢失。

### 移动端与高分屏手机

- `859px` 以下切换为底部悬浮胶囊导航，12 个导航项支持横向滑动，不再裁切最后一个入口。
- 状态花形内只显示随 RSRP 等级和无数据状态变化的动态 SVG 图标，不重复显示数值；具体 RSRP/SINR 仍在指标卡中展示。
- 窄屏下保留花形并缩放到型号信息行右侧，与左侧 NR 花形垂直居中同轴，不删除装饰也不遮挡 ICCID/运营商。
- 上传/下载速率在手机端也保持左右并排，仅压缩间距、字号和图表高度。
- `859px` 以下将其他双列卡片降为单列，AT 工具栏改为“输入框独占一行 + 发送/清空等宽”，设置页操作按钮纵向铺满。
- 长 IMEI、IPv6、规格值和表格单元格允许换行或横向滚动；动态视口与底部安全区使用 `env(safe-area-inset-bottom)`。
- 主内容底部预留 `108–116px + 安全区`，保证最后一张卡片和操作区完整位于浮动导航上方。
- 日志页移动端取消嵌套滚动框，改为整页自然滚动；分类栏横向滑动，筛选工具栏按 `1100px / 859px / 640px / 480px` 逐级降列。

### 视觉系统

- **设计令牌**：`--mtd-primary: #2f7cf6`，`22px / 16px / 999px` 圆角，亮/暗双主题 Surface 色阶，统一 `cubic-bezier(.22,.61,.36,1)` 缓动。
- **组件状态**：统一 46×27 蓝色拨杆开关、胶囊按钮、分段控件、Toast、确认对话框、骨架屏和空状态。
- **动效**：`rise` 入场、实时脉冲、ECG 扫线、花形旋转、速率描线、雷达扫描与按压涟漪；在 `prefers-reduced-motion: reduce` 下关闭动画。
- **可访问性**：保留真实按钮/表单语义、键盘操作、可见焦点、`aria-label` 和状态文本，不只依赖颜色传达状态。

## 命名空间与隔离

| 项目 | 本插件 | 说明 |
| :--- | :--- | :--- |
| 包名 | `luci-app-mt5700deck` | 区别于 `luci-app-mt5700` |
| 菜单 | `admin/mt5700deck/*` | 区别于现有 `admin/modem/5g/*` |
| JS 模块 | `mt5700deck/*` | 区别于现有 `mt5700d/*` |
| CSS 前缀 | `mtd-`、变量 `--mtd-*` | 区别于现有 `mt5700-*`；样式限定在 `.mtd-shell` 内 |
| 全局对象 | `Mt5700DeckAPI` / `Mt5700DeckUI` / `Mt5700DeckCompat` | 不覆盖现有 `Mt5700*` 全局 |
| API 常量 | `MTD_*` | 插件自有常量前缀 |

后端 RPC 对象名 `mt5700` / `mt5700d`、UCI 配置 `mt5700d` 和服务名 `mt5700d` 属于既有后端契约，仅作为字面量复用。

## 后端对接与权限

搭配后端仓库：[`https://github.com/LianXia233/luci-app-mt5700`](https://github.com/LianXia233/luci-app-mt5700)。部署或升级前建议先确认两端版本与 rpcd 方法集合匹配；`luci-app-mt5700` 提供 `mt5700` / `mt5700d` 对象与 `mt5700d` 服务，本插件只发起调用并声明权限。

所有页面通过 LuCI rpcd 桥接调用既有对象；ACL 文件位于 `root/usr/share/rpcd/acl.d/luci-app-mt5700deck.json`。

- **模组 RPC**：`mt5700.at` / `batch` / `events` / `netrate` / `usage` / `usage_ctl` / `logs` / `usb` / `sms`、`notify_test`、QQ 绑定与二维码相关方法。
- **服务与配置**：UCI `mt5700d` 读写、`service.list/set/delete`、`rc.init`、只读网络配置与状态查询。
- **文件接口**：读取配置文件、插件日志、通知日志、syslog 与串口设备列表；仅在必要路径内声明读写权限。
- **前端不包含后端代码**：不重写 `init.d`、hotplug、rpcd ucode 或 Rust 服务；升级插件不会替换现有 `mt5700d` 后端。

## 安装

### 从 GitHub Release 安装

运行环境需要：

- OpenWrt 25.12.x（`apk` 包管理器）；
- 已安装并配置搭配后端 [`luci-app-mt5700`](https://github.com/LianXia233/luci-app-mt5700) 与 `mt5700d` 服务；
- 固件自带 `luci-base`、`rpcd` 与 LuCI 运行框架。

从 [滚动 Release](https://github.com/LianXia233/luci-app-mt5700deck/releases/tag/latest-aarch64_cortex-a53) 下载主包与中文语言包后安装：

```sh
apk add --allow-untrusted \
  luci-app-mt5700deck-1.0.0-r8.apk \
  luci-i18n-mt5700deck-zh-cn-*.apk
```

实际补丁版本请以下载到的滚动 Release 文件名为准；安装后建议清空浏览器/LuCI WebView 缓存再刷新页面。

`dist/` 目录是仓库早期本地构建的历史产物（r1），不代表当前版本；正式安装请优先使用 Actions 发布的滚动 Release。

### 从 OpenWrt 源码或 SDK 编译

将本仓库放到 OpenWrt 源码树或 feed 的 `package/` 下：

```sh
make package/luci-app-mt5700deck/compile V=s
```

本包为纯 LuCI 前端包，`PKGARCH` 为 `all`，运行时依赖由 [`luci-app-mt5700`](https://github.com/LianXia233/luci-app-mt5700) 提供。CI 使用 Cortex-A53 SDK 仅是为了生成与目标固件一致的 APK 依赖元数据。

## GitHub Actions 云构建

工作流：`.github/workflows/build-apk.yml`。

- **触发条件**：推送到 `master`、推送 `v*` 标签、Pull Request、Actions 手动派发。
- **静态检查**：运行零依赖 Node 静态契约测试 `tests/mt5700deck-static-test.js`。
- **构建环境**：`openwrt/sdk:aarch64_cortex-a53-25.12.5`，`ARCH_PACKAGES=aarch64_cortex-a53`，目标板 `mediatek/filogic`。
- **CI 动作版本**：使用 Node24 原生版本 `actions/checkout@v7`、`actions/upload-artifact@v7`、`actions/download-artifact@v8`。
- **产物**：主包 APK、中文语言包 APK、`ARCH.txt`、`SHA256SUMS`。

### 发布策略

- `master` 和手动派发构建成功后更新固定滚动标签 `latest-aarch64_cortex-a53`，并将该 Git 标签移动到最新提交。
- `v*` 标签构建发布到对应同名 Release。
- 发布脚本会删除除当前目标标签外的历史 GitHub Release（保留 Git 标签），并先清理当前 Release 旧附件再上传新包，因此 Releases 页面只保留最新一份。
- Pull Request 只做检查和构件上传，不发布 Release。

## 目录结构

```text
luci-app-mt5700deck/
├── .github/workflows/build-apk.yml   # 静态检查、A53 构建与滚动发布
├── docs/images/status-overview.png   # README 预览图
├── htdocs/luci-static/resources/
│   ├── mt5700deck.css                # 全部 mtd-* 设计系统与响应式样式
│   ├── mt5700deck/                   # api.js、ui.js、compat.js、legacy 兼容层
│   └── view/mt5700deck/              # 12 个页面视图
├── po/                               # LuCI 文案模板与简体中文翻译
├── root/usr/share/
│   ├── luci/menu.d/                  # 菜单与页面路由
│   └── rpcd/acl.d/                   # LuCI 权限声明
├── scripts/ci-build-apk.sh           # SDK 构建脚本
├── scripts/ci-release.sh             # 唯一滚动 Release 发布脚本
├── tests/mt5700deck-static-test.js   # 命名空间、菜单、CSS、翻译与 CI 契约测试
├── Makefile
└── README.md
```

## 开发与验证

### 静态契约测试

```sh
node tests/mt5700deck-static-test.js
```

当前基线：**218 checks passed**。测试覆盖命名空间隔离、菜单/ACL/JS 语法、设计令牌与关键帧、响应式断点、动态信号 SVG、速率卡移动端并排、状态卡花形对齐与底部安全间距、AT 工具栏、日志筛选与布局、统一控件、翻译文件一致性、README 预览资源、搭配后端链接以及 CI 工作流版本约束。

### JS 语法检查

```sh
node --check htdocs/luci-static/resources/mt5700deck/compat.js
node --check htdocs/luci-static/resources/view/mt5700deck/status.js
```

### 浏览器与真机验证范围

仓库内验证包含静态测试、模拟 RPC 数据和桌面/高分屏手机尺寸（如 430px、720px、858px、1440px）的无头 Chromium 截图检查。以下内容仍依赖真实设备环境确认：

- 真实 MT5700 模组与 `mt5700d` 服务返回的 AT 响应差异；
- 不同固件 LuCI 主题对 `.mtd-shell` 外层排版和底部安全区的影响；
- 真机 WebView 缓存刷新、触摸手势、键盘遮挡和系统字体缩放；
- 写命令（锁频、切卡、IMEI、FOTA、重启/恢复出厂）的固件级行为。

## 文档与翻译

- 界面可见文案以简体中文为源串；共享组件经 `mt5700deck/compat.js` 的 `tr()`（`C.tr`）调用 LuCI 全局 `_()`，Node/离线环境自动回退原文。
- `po/templates/luci-app-mt5700deck.pot` 与 `po/zh_Hans/luci-app-mt5700deck.po` 保持同一 msgid 集合，菜单标题全部覆盖；静态测试检查 PO/POT 一致性与翻译入口。
- 语言包会生成 `/usr/lib/lua/luci/i18n/luci-app-mt5700deck.zh-cn.lmo`，并通过 uci-defaults 将 LuCI 语言设为简体中文。

## 安全提示

- AT 终端写命令、模组重置、IMEI 修改、清空短信和 FOTA 升级等操作作用于真实模组；请确认当前设备与业务允许执行。
- 状态总览截图中的 ICCID、IMEI 等敏感字段在文档示例中已遮挡；提交 Issue 或截图时请自行脱敏。
- 通知通道、QQ 绑定和推送模板等配置由 UCI `mt5700d` 管理，前端页面仅负责编辑、展示和调用后端接口。

## 许可声明

仓库内源文件头部使用 `SPDX-License-Identifier: GPL-3.0-only` 声明，遵循 GPL-3.0-only。