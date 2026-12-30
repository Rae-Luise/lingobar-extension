#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v swift >/dev/null 2>&1; then
  echo "❌ 未检测到 Swift 编译器。请等 Xcode 安装完成（打开一次同意许可协议），或运行：xcode-select --install"
  exit 1
fi

echo "🔨 正在编译 LingoBar Mac 原生悬浮条（首次编译约需 15–30 秒）..."
swift build -c release

APP_DIR="LingoBar.app"
rm -rf "$APP_DIR"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"

cp ".build/release/LingoBarMac" "$APP_DIR/Contents/MacOS/LingoBarMac"
cp "Sources/LingoBarMac/Resources/cards.json" "$APP_DIR/Contents/Resources/cards.json"

# Copy SwiftPM resource bundle if generated
if [ -d ".build/release/LingoBarMac_LingoBarMac.bundle" ]; then
  cp -R ".build/release/LingoBarMac_LingoBarMac.bundle" "$APP_DIR/Contents/Resources/"
fi

cat > "$APP_DIR/Contents/Info.plist" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>zh_CN</string>
  <key>CFBundleExecutable</key>
  <string>LingoBarMac</string>
  <key>CFBundleIdentifier</key>
  <string>com.lingobar.mac</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>LingoBar</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
EOF

# Ad-hoc sign so Apple Silicon macOS launches cleanly
codesign --force --deep --sign - "$APP_DIR" >/dev/null 2>&1 || true

# Stop any previous instance so only the new version runs
pkill -x LingoBarMac >/dev/null 2>&1 || true

echo ""
echo "✅ 编译完成！已生成：$PWD/LingoBar.app"
echo "💡 提示：你可以直接把 LingoBar.app 拖进「应用程序 (Applications)」文件夹，以后双击就能打开。"
echo "🚀 正在启动 LingoBar..."
open "$APP_DIR"
