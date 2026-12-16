include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-mt5700deck
PKG_VERSION:=1.0.0
PKG_RELEASE:=8

LUCI_TITLE:=MT5700 控制台（独立 LuCI 插件）
LUCI_DESCRIPTION:=响应式 LuCI 管理界面，复用现有模组 RPC 后端
# LuCI 运行框架与 rpcd 由目标 OpenWrt 固件提供；显式声明 +luci-base/+rpcd
# 会让最小 SDK 额外编译 LuCI C 组件并要求 ucode/lua/libnl 等完整开发依赖。
# 这里仅保留需要随包管理器解析的独立后端包。
LUCI_DEPENDS:=+luci-app-mt5700
LUCI_PKGARCH:=all

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature

