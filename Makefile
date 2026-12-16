include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-mt5700deck
PKG_VERSION:=1.0.0
PKG_RELEASE:=2

LUCI_TITLE:=MT5700 控制台（独立 LuCI 插件）
LUCI_DESCRIPTION:=响应式 LuCI 管理界面，复用现有模组 RPC 后端
LUCI_DEPENDS:=+luci-base +rpcd +luci-app-mt5700
LUCI_PKGARCH:=all

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature

