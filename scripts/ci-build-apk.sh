#!/bin/sh
# 在 OpenWrt SDK 容器内构建 luci-app-mt5700deck 的 APK。
# 目标 SDK：aarch64_cortex-a53（mediatek/filogic，MT798x 等 ARM64 A53 平台）。
#
# 本插件是纯 LuCI 前端包，OpenWrt 会把包自身标记为 all/noarch；但仍使用
# cortex-a53 目标 SDK 解析依赖、生成与目标固件一致的 APK 仓库元数据。
set -eu

EXPECTED_ARCH="aarch64_cortex-a53"
OPENWRT_VER="25.12.5"
TARGET_DIR="mediatek/filogic"
PKG_NAME="luci-app-mt5700deck"
I18N_NAME="luci-i18n-mt5700deck-zh-cn"
RUNTIME_DEP="luci-app-mt5700"

WORK_DIR="${WORK_DIR:-/work}"
OUT_DIR="${OUT_DIR:-/out}"

if [ ! -f "$WORK_DIR/Makefile" ]; then
	SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
	WORK_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
fi
[ -f "$WORK_DIR/Makefile" ] || { echo "ERROR: WORK_DIR 中找不到 Makefile: $WORK_DIR" >&2; exit 1; }

mkdir -p "$OUT_DIR"
echo "==> WORK_DIR=$WORK_DIR OUT_DIR=$OUT_DIR EXPECTED_ARCH=$EXPECTED_ARCH"

# ---------- 1. 定位 SDK ----------
SDK_DIR=""
if [ -n "${MT5700_SDK_DIR:-}" ]; then
	SDK_DIR="$MT5700_SDK_DIR"
elif [ -f /builder/feeds.conf.default ] && [ -f /builder/Makefile ]; then
	SDK_DIR=/builder
else
	CANDIDATES=$(find /builder -maxdepth 1 -type d -name 'openwrt-sdk-*' 2>/dev/null || true)
	if [ -n "$CANDIDATES" ]; then
		SDK_DIR=$(printf '%s\n' "$CANDIDATES" | head -n 1)
	fi
fi

if [ -z "$SDK_DIR" ] || [ ! -f "$SDK_DIR/Makefile" ]; then
	echo "==> 未发现预置 SDK，下载 OpenWrt $OPENWRT_VER / $TARGET_DIR SDK"
	mkdir -p /builder
	BASE_URL="https://downloads.openwrt.org/releases/$OPENWRT_VER/targets/$TARGET_DIR"
	LISTING=$(curl -fsSL "$BASE_URL/")
	SDK_FILE=$(printf '%s\n' "$LISTING" | grep -oE 'openwrt-sdk-[^"<> ]+\.tar\.(xz|zst)' | grep -v '\.asc' | head -n 1)
	[ -n "$SDK_FILE" ] || { echo "ERROR: 未找到 SDK 文件" >&2; exit 1; }
	curl -fL --retry 3 "$BASE_URL/$SDK_FILE" -o /builder/sdk.tar
	curl -fsSL "$BASE_URL/sha256sums" -o /builder/sha256sums
	EXPECTED_SHA=$(awk -v f="$SDK_FILE" '$2==f || $2=="*"f {print $1; exit}' /builder/sha256sums)
	[ -n "$EXPECTED_SHA" ] || { echo "ERROR: sha256sums 中缺少 $SDK_FILE" >&2; exit 1; }
	( cd /builder && printf '%s  sdk.tar\n' "$EXPECTED_SHA" | sha256sum -c - )
	tar -xf /builder/sdk.tar -C /builder
	rm -f /builder/sdk.tar /builder/sha256sums
	SDK_DIR=$(find /builder -maxdepth 1 -type d -name 'openwrt-sdk-*' | head -n 1)
fi

[ -f "$SDK_DIR/Makefile" ] || { echo "ERROR: SDK 目录无效: $SDK_DIR" >&2; exit 1; }
cd "$SDK_DIR"
echo "==> SDK_DIR=$SDK_DIR"

# ---------- 2. 放入本插件源码 ----------
rm -rf "package/$PKG_NAME"
mkdir -p "package/$PKG_NAME"
tar -C "$WORK_DIR" -cf - Makefile htdocs po root | tar -C "package/$PKG_NAME" -xf -

# CI 只验证本前端包的打包过程。真实 mt5700d 后端由 luci-app-mt5700 仓库/包提供；
# 这里放置仅含元数据的构建桩，避免 defconfig 因 Kconfig 依赖缺失而取消选中。
# 该桩不会被收集为产物，也不会改变最终 APK 的运行时依赖声明。
if [ ! -d "package/$RUNTIME_DEP" ]; then
	STUB_DIR="package/ci-stub-$RUNTIME_DEP"
	mkdir -p "$STUB_DIR"
	cat > "$STUB_DIR/Makefile" <<'EOF'
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-mt5700
PKG_VERSION:=0-ci-metadata-stub
PKG_RELEASE:=1
PKGARCH:=all

include $(INCLUDE_DIR)/package.mk

define Package/luci-app-mt5700
  SECTION:=luci
  CATEGORY:=LuCI
  TITLE:=CI metadata stub for luci-app-mt5700
endef

define Package/luci-app-mt5700/description
 CI-only Kconfig metadata stub. The real backend package is supplied at runtime.
endef

define Build/Compile
endef

$(eval $(call BuildPackage,luci-app-mt5700))
EOF
fi

# ---------- 3. 初始化 LuCI feed ----------
if [ ! -f feeds/luci/luci.mk ]; then
	echo "==> 更新并安装 luci feed"
	./scripts/feeds update luci
	./scripts/feeds install luci
fi
[ -f feeds/luci/luci.mk ] || { echo "ERROR: feeds/luci/luci.mk 不可用" >&2; exit 1; }

# ---------- 4. 选中包并生成配置 ----------
rm -rf tmp
cat >> .config <<EOF
CONFIG_PACKAGE_${PKG_NAME}=m
CONFIG_PACKAGE_${I18N_NAME}=m
# CONFIG_LUCI_JSMIN is not set
EOF
make defconfig

ARCH_PKGS=$(sed -n 's/^CONFIG_TARGET_ARCH_PACKAGES="\(.*\)"$/\1/p' .config | head -n 1)
TGT_BOARD=$(sed -n 's/^CONFIG_TARGET_BOARD="\(.*\)"$/\1/p' .config | head -n 1)
TGT_SUB=$(sed -n 's/^CONFIG_TARGET_SUBTARGET="\(.*\)"$/\1/p' .config | head -n 1)
[ -n "$ARCH_PKGS" ] || ARCH_PKGS="$EXPECTED_ARCH"

echo "==> ARCH_PACKAGES=$ARCH_PKGS TARGET=${TGT_BOARD:-?}/${TGT_SUB:-?}"
if [ "$ARCH_PKGS" != "$EXPECTED_ARCH" ]; then
	echo "ERROR: SDK 实际架构 $ARCH_PKGS 与期望 $EXPECTED_ARCH 不一致" >&2
	exit 1
fi

grep -qE "^CONFIG_PACKAGE_${PKG_NAME}=[my]$" .config || {
	echo "ERROR: $PKG_NAME 未被 defconfig 选中" >&2
	grep -E "CONFIG_PACKAGE_(luci-app-mt5700|${PKG_NAME})" .config || true
	exit 1
}

# ---------- 5. 编译 ----------
# 纯 LuCI 包没有大型编译任务；单线程可避免 OpenWrt 包依赖并行构建时的竞态，
# 日志也与已验证的 mt5700 SDK 构建脚本保持一致。
echo "==> 开始编译 $PKG_NAME（单线程）"
make "package/$PKG_NAME/clean" V=s >/dev/null 2>&1 || true
make "package/$PKG_NAME/compile" V=s

# ---------- 6. 收集 APK ----------
DEST="$OUT_DIR/$ARCH_PKGS"
mkdir -p "$DEST"
find bin -type f \( -name '*.apk' -o -name '*.ipk' \) 2>/dev/null | while read -r pkg; do
	case "$(basename "$pkg")" in
		"${PKG_NAME}-"*|"${I18N_NAME}-"*) cp "$pkg" "$DEST/" ;;
	esac
done

cat > "$DEST/ARCH.txt" <<EOF
ARCH_PACKAGES=$ARCH_PKGS
EXPECTED_ARCH=$EXPECTED_ARCH
MATCH=yes
TARGET_BOARD=${TGT_BOARD:-unknown}
TARGET_SUBTARGET=${TGT_SUB:-unknown}
OPENWRT_VER=$OPENWRT_VER
PACKAGE_ARCH=all
NOTE=Pure LuCI package; OpenWrt marks the package itself architecture-independent.
EOF

echo "==> 产物目录 $DEST"
ls -lh "$DEST"

MAIN_PKG=$(find "$DEST" -maxdepth 1 -type f -name "${PKG_NAME}-*.apk" -print -quit)
[ -n "$MAIN_PKG" ] || { echo "ERROR: 未找到 ${PKG_NAME} APK" >&2; exit 1; }

echo "==> 构建成功: $(basename "$MAIN_PKG") ($(wc -c < "$MAIN_PKG") bytes)"
cat "$DEST/ARCH.txt"
