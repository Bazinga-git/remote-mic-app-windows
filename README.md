# RemoteMic（去广告 / 去会员个人清理版）

基于 [GetSayAll/remote-mic-app-windows](https://github.com/GetSayAll/remote-mic-app-windows)（GPL-3.0-only）修改的个人清理版：（已合并上游 2.0.7 的功能与稳定性修复，并彻底移除应用内更新与推荐页后端模块）：

- 移除「推荐」页（官网子 WebView 与商务合作弹窗）、抖音/小红书二维码、分享面板；
- 移除 Vokie / Typeless 链接中的推广追踪参数，移除手机版下载白名单；
- 移除设置页「官网」入口、检查更新 UI，更新器指向本地不可达地址，避免自动升级回官方带会员版本；
- 移除会员（Plus）相关 UI 残留与 opener 白名单中的会员/推广地址；
- 产品名、窗口标题、安装器名称替换为中性名称 `RemoteMic`，Logo/图标替换为新绘制的图标。

核心功能（蓝牙遥控器连接、按住说话、按键映射、音频输出、聚焦与翻页、组合动作、回眸、个人中心本机统计）保持原样。

## 下载

每次推送 `main` 会自动构建未签名 NSIS 安装包：

- Releases 页面：<https://github.com/Bazinga-git/remote-mic-app-windows/releases/tag/build-latest>
- 或 Actions → 最近一次 `Build Windows Installer` → Artifacts。

安装包未做代码签名，首次运行出现 SmartScreen 提示时选择「更多信息 → 仍要运行」。

## 本地构建

需要 Windows 10 1809+、Rust stable、Node 22、pnpm 10.15、VS Build Tools（C++ 桌面开发）、.NET 10 SDK。

```powershell
pnpm install --frozen-lockfile
node scripts\stage-bundle-inputs.cjs
node scripts\stage-phone-service.cjs
pnpm tauri build --bundles nsis
```

产物位于 `target\release\bundle\nsis\`。

## 许可

代码沿用上游 GPL-3.0-only；上游的 Logo/图标为专有品牌资产，本清理版已替换为自制图标。
