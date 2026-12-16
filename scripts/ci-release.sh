#!/usr/bin/env bash
# 发布当前 APK，并清理除本次目标标签外的历史 GitHub Release。
# 仅删除 Release 条目及其旧附件；保留 Git 标签，避免破坏版本溯源。
set -euo pipefail

ASSET_DIR="${1:-release-assets}"
KEEP_TAG="${RELEASE_TAG:-latest-aarch64_cortex-a53}"
ROLLING_TAG="latest-aarch64_cortex-a53"

: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
: "${GITHUB_SHA:?GITHUB_SHA is required}"
: "${GITHUB_REF:?GITHUB_REF is required}"
command -v gh >/dev/null 2>&1 || { echo "ERROR: GitHub CLI gh 不可用" >&2; exit 1; }

[[ -d "$ASSET_DIR" ]] || { echo "ERROR: 产物目录不存在: $ASSET_DIR" >&2; exit 1; }

MAIN_APK=$(find "$ASSET_DIR" -maxdepth 1 -type f -name 'luci-app-mt5700deck-*.apk' -print -quit)
I18N_APK=$(find "$ASSET_DIR" -maxdepth 1 -type f -name 'luci-i18n-mt5700deck-zh-cn-*.apk' -print -quit)
ARCH_FILE="$ASSET_DIR/ARCH.txt"
[ -n "$MAIN_APK" ] || { echo "ERROR: 缺少主 APK" >&2; exit 1; }
[ -n "$I18N_APK" ] || { echo "ERROR: 缺少中文语言 APK" >&2; exit 1; }
[ -f "$ARCH_FILE" ] || { echo "ERROR: 缺少 ARCH.txt" >&2; exit 1; }

(
	cd "$ASSET_DIR"
	sha256sum ./*.apk ARCH.txt > SHA256SUMS
)

mapfile -t ASSETS < <(
	find "$ASSET_DIR" -maxdepth 1 -type f \
		\( -name '*.apk' -o -name 'ARCH.txt' -o -name 'SHA256SUMS' \) \
		| sort
)

IS_TAG=false
if [[ "$GITHUB_REF" == refs/tags/* ]]; then
	IS_TAG=true
	TITLE="$KEEP_TAG"
else
	SHORT_SHA="${GITHUB_SHA::7}"
	TITLE="最新 ARM64 Cortex-A53 构建（${SHORT_SHA}）"
fi

echo "==> 清理除 $KEEP_TAG 外的历史 Release（Git 标签保留）"
while IFS=$'\t' read -r release_id tag_name; do
	[ -n "$release_id" ] || continue
	if [ "$tag_name" = "$KEEP_TAG" ]; then
		echo "保留当前 Release: $tag_name ($release_id)"
		continue
	fi
	echo "删除历史 Release: ${tag_name:-<draft>} ($release_id)"
	gh api -X DELETE "repos/${GITHUB_REPOSITORY}/releases/${release_id}" >/dev/null
done < <(
	gh api --paginate "repos/${GITHUB_REPOSITORY}/releases?per_page=100" \
		--jq '.[] | [.id, (.tag_name // "")] | @tsv'
)

# master 构建使用固定滚动标签，让 Release 始终指向最新提交；版本标签构建不移动标签。
if [ "$IS_TAG" != true ] && [ "$KEEP_TAG" = "$ROLLING_TAG" ]; then
	echo "==> 更新滚动标签 $ROLLING_TAG -> $GITHUB_SHA"
	git config user.name "github-actions[bot]"
	git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
	git tag -f "$ROLLING_TAG" "$GITHUB_SHA" >/dev/null
	git push -f origin "refs/tags/$ROLLING_TAG" >/dev/null
fi

NOTES_FILE=$(mktemp)
trap 'rm -f "$NOTES_FILE"' EXIT
{
	echo "## 自动构建产物"
	echo
	echo "- Commit: \`$GITHUB_SHA\`"
	echo "- 目标架构: \`aarch64_cortex-a53\`"
	echo "- OpenWrt: \`25.12.5\`"
	echo "- 包架构: \`all\`（纯 LuCI 包，依赖元数据按 Cortex-A53 SDK 生成）"
	echo
	echo "## 安装"
	echo
	echo '```sh'
	echo "apk add --allow-untrusted $(basename "$MAIN_APK") $(basename "$I18N_APK")"
	echo '```'
	echo
	echo "运行时仍需设备提供 \`luci-app-mt5700\` 后端包。"
	echo
	echo "## SHA256"
	echo
	echo '```text'
	cat "$ASSET_DIR/SHA256SUMS"
	echo '```'
} > "$NOTES_FILE"

if gh release view "$KEEP_TAG" >/dev/null 2>&1; then
	echo "==> 更新现有 Release: $KEEP_TAG"
	# 滚动标签已在上方显式移动；这里不能再传 --target，否则 gh 会按提交目标
	# 处理已存在的标签并可能返回 404。附件使用 --clobber 原子覆盖同名文件。
	gh release edit "$KEEP_TAG" \
		--title "$TITLE" \
		--notes-file "$NOTES_FILE"

	RELEASE_ID=$(gh api "repos/${GITHUB_REPOSITORY}/releases/tags/${KEEP_TAG}" --jq '.id')
	while IFS= read -r asset_id; do
		[ -n "$asset_id" ] || continue
		echo "删除旧附件 ID: $asset_id"
		gh api -X DELETE \
			"repos/${GITHUB_REPOSITORY}/releases/assets/${asset_id}" >/dev/null
	done < <(
		gh api --paginate \
			"repos/${GITHUB_REPOSITORY}/releases/${RELEASE_ID}/assets?per_page=100" \
			--jq '.[].id'
	)

	gh release upload "$KEEP_TAG" "${ASSETS[@]}" --clobber
else
	echo "==> 创建 Release: $KEEP_TAG"
	gh release create "$KEEP_TAG" \
		--target "$GITHUB_SHA" \
		--title "$TITLE" \
		--notes-file "$NOTES_FILE" \
		"${ASSETS[@]}"
fi

echo "==> Release 发布完成: $KEEP_TAG"
