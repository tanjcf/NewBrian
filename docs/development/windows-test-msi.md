# Windows packaging (MSI + NSIS)

在 BRAIN 根目录双击 `package-msi.cmd`，按提示选择环境（test / production）并输入版本号，例如 `1.4.10`。
失败时窗口会保留错误信息；完成后显示 MSI / NSIS 路径。无需自行进入 `.materialized`。

也可以在 BRAIN 根目录的 PowerShell 中运行：

```powershell
.\package-msi.cmd
.\package-msi.cmd -Channel test -Version 1.4.10
.\package-msi.cmd -Channel production -Version 1.4.10
```

兼容入口：`package-test-msi.cmd` 固定走 test 环境，只提示版本号。

版本号必须为三段数字：主版本和次版本不超过 255，修订号不超过 65535。
不输入 `v` 前缀或 `-test` 后缀；测试标识由打包器添加到文件名。
版本号通过 electron-builder 的 `extraMetadata.version` 写入应用与安装包，不修改源文件版本。
升级测试应输入比已安装版本更高的版本号。

## 环境与产物

| 渠道 | 网关 | 预览 | 输出 |
|------|------|------|------|
| test | `http://203.0.113.10:8790/v1` | `http://203.0.113.10:3000` | `.materialized/windows/apps/desktop/release/test/` |
| production | `https://api.sinnauze.cn/v1` | `https://www.sinnauze.cn` | `.materialized/windows/apps/desktop/release/production/` |

**应用内自动更新主路径：NSIS** `NewBrain <版本>-setup[-production-unsigned].exe`。
MSI 仍会一并产出，供企业静默/手动安装；客户端默认按 `package_kind=nsis` 或 `.exe` URL 走「下载 → 就绪 → 重启安装」。

打包成功后会写出 `app-update-spring-<version>.json`（含 SHA-256 与本地路径），把 `download_url` 换成公开地址、填好 `notes` 后即可登记到 Spring `/api/desktop/v1/app-update`。

test / production 无签名证书时自动打未签名包（文件名含 `unsigned`）。
production 还要求干净 Git 工作区（`-AllowUnsigned` 时可放宽）。

## 应用内更新（Cockpit 式进度条）

1. 客户端发现新版本 → 弹窗展示 notes（取消 / 跳过此版本 / 立即更新）。
2. 应用内下载并 SHA-256 校验 → 「已就绪，重启后生效」。
3. 用户点「立即重启」→ 主程序退出 → **安装程序显示进度条**（NSIS `--updated /D=<安装目录>`，无 `/S`；MSI `/passive`；等待脚本用 wscript 启动，无黑框）→ 校验 `NewBrain.exe` 仍在 → 自动启动。
4. 启动后展示「更新成功」与版本对比。

与 Cockpit/Tauri `installMode: passive` 对齐：退出后的反馈来自安装包进度条，而不是完全无界面的 `/S`/`/qn`。

NSIS 必须带 `--updated`（与 electron-updater 一致）：否则 oneClick 会按「真卸载」清目录/快捷方式，若随后安装失败就会变成「升级后应用消失」。`installer.nsh` 杀进程用 `nsExec`（禁止 `ExecWait cmd.exe`，避免黑框）。

`--updated` 会把旧文件 rename 到 `%TEMP%\\nsn*\\.tmp\\old-install`。Windows 快捷方式跟踪可能把桌面图标改到该临时目录；升级失败后再装旧版若未覆盖 `.lnk`，双击会启动临时副本并报 `Cannot find package ...\\old-install\\resources\\...`。对策：`customInstall` 强制重写 Desktop/Start Menu 快捷方式到 `$INSTDIR`；延迟脚本拒绝从 `old-install` 启动，并在安装目录缺失时尝试从该临时树恢复。

安装失败时才会打开安装包作为后备；等待脚本不应再弹出 cmd/PowerShell 黑窗口。

**已中招机器急救**：删除桌面上的 `NewBrain.lnk`，直接运行 `%LOCALAPPDATA%\\.newbrain\\NewBrain.exe`（或重新安装一版带 `customInstall` 修复的 setup）；并可清理 `%TEMP%\\nsn*\\.tmp`。

缺少校验值会停止更新；下载支持断点续传；校验不一致不会安装。
用户目录下的 `.newbrain`、登录配置和项目数据不作为升级清理对象。

### Spring 双包登记（兼容旧 MSI 客户端）

同一 Windows 版本只登记一条发布记录，但可同时落盘 MSI + NSIS：

1. 上传 `*.msi`（draft）
2. 再上传同版本 `*-setup.exe`（不会覆盖 MSI）
3. 管理端列表确认 **MSI ✓ · NSIS ✓**
4. 升 canary → stable

行为约定：

- 旧客户端不发偏好头 → 默认领取 **MSI**（`package_kind=full`）
- 新客户端发 `X-Desktop-Package-Preference: nsis` → 领取 **setup.exe**
- 只传一侧时双方都会回退到仅有的那一侧（要兼容就必须双传）

## 更新安装与数据保留

MSI 使用固定的 UpgradeCode，恢复 MajorUpgrade，并允许相同版本的重新打包覆盖升级。
NSIS 一键安装默认当前用户目录，不删除用户数据。

源代码回归测试：`node --test platforms/windows/apps/desktop/build/msi-project-created.test.cjs`。
更新相关：`node --test platforms/windows/apps/desktop/src/main/desktop-app-update-patch.test.ts`。

打包前强制冒烟（`package-win-msi.ps1` 失败即停）：

- `SINGLE-INSTANCE-RESTORE-SMOKE-001` — 二次启动/托盘唤起走 `showMainWindow`
- `DESKTOP-TRAY-RESTORE-SMOKE-001` — 关窗隐藏不销毁；托盘右键弹出已缓存菜单（隐藏图标面板也能出来），不因读工作区卡住
- `MODEL-CHAT-DESTROYED-WINDOW-SMOKE-001` — 窗口已销毁时模型流不再抛 `Object has been destroyed`，不记 `model_request_failed`
- `DESKTOP-PET-HATCH-CHOICE-SMOKE-001` — 选择男宝/女宝必须把孵化结果返回选择页，失败要显示原因
- `DESKTOP-PET-CLOUD-UNAVAILABLE-SMOKE-001` — 宠物云 `/api/desktop/pet/health` 已通时，孵化不得显示「云端不可用」；空 token 先刷新，网关根 `/health` 的 404 不算云挂了
- `NSIS-SILENT-UPGRADE-SMOKE-001` — `installer.nsh` 无 cmd 黑框 + 重写桌面快捷方式
- `APP-UPDATE-SILENT-UPGRADE-SMOKE-001` — NSIS `--updated` 进度条（无 `/S`）、MSI `/passive`、old-install 恢复、跳过版本抑制
- `APP-UPDATE-SKIP-CANCEL-SMOKE-001` — 取消/跳过持久抑制，同版本不重弹
- `APP-UPDATE-VERIFY-NOTICE-SMOKE-001` — verify 失败不得拼进「更新说明」（英文 not found / 重复文案）
- `APP-UPDATE-SKIP-PROMPT-SMOKE-001` — 发现弹窗/自动提示文案与门禁
- `RELEASE-TOUR-1-5-SMOKE-001` — 仅 1.5 升级出特效与教学，完成后不再出现

发布仍需在 Spring 登记安装包和真实校验值；未登记的本地构建不会自动推送给用户。
test / production 无签名证书时自动打未签名包（文件名含 `unsigned`）。