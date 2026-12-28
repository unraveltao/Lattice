# Xinglong Desktop Pet End-to-End Report

**Task:** `PET-XINGLONG-004-R1`

**日期：** 2026-11-09

**分支：** `codex/pet-xinglong`

**基线 HEAD：** `4031b4c371a3a419446f1024d5d26ae90ea1d446`

## 结论

**总体状态：BLOCKED；未达到 LEVEL 4 验收。** Pet 资源管理、原生窗口创建/隐藏路径和运行状态上报已经接入代码，但当前环境无法完成 Rust 编译或访问 Tauri 配置的本机 Vite 地址，因此没有真实桌面窗口证据。资源已安装且 SHA-256 正确，不等于 Pet Runtime 已实际加载。

| 验收级别 | 状态 | 证据 |
| --- | --- | --- |
| LEVEL 1：Pet 资源加载 | PARTIAL / NOT VERIFIED | AppData PNG 与冻结基准 SHA-256 一致；代码加入摘要核验和模型引用检查。Pet WebView 未成功运行，运行时加载未证实。 |
| LEVEL 2：Windows 独立透明窗口 | BLOCKED | `tauri:dev` 等待 `127.0.0.1:1420`；本机请求被执行环境拒绝。没有真实窗口截图。 |
| LEVEL 3：显示、隐藏、拖动、位置记忆 | IMPLEMENTED / NOT VERIFIED | 控制命令、原生拖动和位置保存已接线；未能在 Windows 窗口中操作验证。 |
| LEVEL 4：窗口生命周期与稳定性 | BLOCKED | Rust 代码无法完成本机编译，窗口及退出生命周期没有运行时验证。 |

## 架构与调用链

Pet 继续运行于 Lattice 同一 Tauri 应用进程，使用独立 `pet` Webview Window。主窗口通过 Pet 设置页显式选择并显示 Xinglong；启动应用时不自动创建或弹出 Pet。Pet WebView 只获得事件监听和原生开始拖动能力，平台命令由 Rust 根据调用窗口 label 限定。

调用链为：设置页 `pet_status` 查询资源与原生窗口状态 → `pet_choose` 记录 Xinglong → `pet_set_hidden(false)` 创建/复用窗口 → `pet_boot` 读取所选皮肤 → `pet.html` 加载 `petMain.tsx` → 校验冻结 PNG 摘要、读取模型并用现有 Canvas2D `drawPose` 渲染 → 上报 Runtime 加载结果。拖动结束时 `pet_save_rect` 从原生窗口几何读取坐标并保存。

Pet 窗口为透明、无边框、置顶、无任务栏图标、不可调整大小且不抢焦点。新位置按主显示器工作区右下角计算，默认窗口尺寸为 `238×260` DIP，角色绘制保持比例。位置状态按显示器缩放因子在物理与逻辑坐标间转换，并在读写时夹回所选工作区。

## 修改清单

- `src-tauri/src/pet.rs`：显式显示生命周期、工作区/缩放位置换算、Pet 状态查询、加载状态上报、窗口来源限制、关闭时隐藏、拖动后保存原生几何。
- `src-tauri/src/lib.rs`：管理 Pet Runtime 状态、注册状态命令、移除启动自动弹窗；主窗口关闭时在 Pet 可见的情况下隐藏主窗以保留应用进程。
- `src-tauri/capabilities/pet.json`：Pet WebView 最小事件与原生拖动权限。
- `pet.html`、`src/petMain.tsx`：独立入口、冻结角色 PNG SHA-256 与模型引用验证、绘制成功/失败上报、原生拖动与位置记忆。
- `src/platform/SettingsMenu.tsx`、`src/App.tsx`、`src/runtime/i18n/shell.ts`、`src/styles.css`：Pet 管理入口、资源/运行/可见状态、显示/隐藏与错误反馈。
- `src-tauri/src/assistant_window.rs`：Quick Chat 显示/隐藏不再移动 Pet。
- `src-tauri/capabilities/pet.json` 已加入 `docs/reference/structure.md`；Tauri 命令数更新为 130。

冻结 PNG 未修改。安装文件：`%APPDATA%\com.iron-tom.lattice\pets\xinglong\tex\xinglong-main.png`；SHA-256 为 `fe2c1d4dc50c57446a514d0dd4fe666dd7791d919d26d0032f9ac7e1a792b394`，长度为 1,153,897 字节。皮肤数据引用 `model.json` 中单一 `xinglong-full` 部件，纹理 `xinglong-main`，画布框为 `[0, 0, 1199, 1312]`。

## 验证记录

| 检查 | 结果 | 说明 |
| --- | --- | --- |
| `npm run typecheck` | PASS | 退出码 0。 |
| `npm run build` | PASS | Vite 构建成功并输出 `dist/pet.html`；构建不验证 Rust 原生窗口。 |
| `npm run check:guards` | PASS | 130 条 Tauri 命令与 100 处静态 `invoke` 对账通过。 |
| `npm run check:docs` | PASS | 81 份 Markdown、550 条相对链接均通过；目录归属和应用清单一致。 |
| `git diff --check` | PASS | 无空白错误；仅报告了此前两份素材记录的 LF/CRLF 转换提示。 |
| `npm run test:browser -- --filter pet` | FAIL / 0 assertions | `pet-animation` 与 `pet-render` 均未返回 `#out`。本地 Vite 虽启动，测试浏览器无法获得断言页；没有测试断言被执行。 |
| `npm run tauri:dev` | BLOCKED | Vite 报告 ready，Tauri CLI 持续等待 `http://127.0.0.1:1420`。PowerShell 对同地址请求返回 socket access forbidden。进程由本轮 Ctrl+C 停止。 |
| `cargo +stable-x86_64-pc-windows-msvc check --offline` | BLOCKED | MSVC linker `link.exe` 未安装。GNU 工具链检查也因缺少 Windows import library `kernel32.dll_imports.lib` 失败。 |
| `cargo fmt --check` | NOT AVAILABLE | 活动 GNU Rust toolchain 未安装 `cargo-fmt`；没有安装新组件。 |
| Windows Pet 桌面截图 | NOT GENERATED | 没有创建出可确认的 Tauri Pet 窗口。 |

本机回环访问未尝试绕过 Sandbox；浏览器截图或静态图片不作为 Windows 原生窗口证据。

## 生命周期与安全边界

- 重复 Show 使用固定窗口 label，已有窗口不会重复创建。
- Hide 和 Pet 窗口关闭都隐藏窗口；Show 可复用窗口。
- 隐藏主窗口时，只要 Pet 可见就保留应用进程；应用显式退出仍由现有退出路径处理。
- 首次 Show 需明确选择 `xinglong`；不会因皮肤目录排序自动选择其他角色。
- Pet 命令分别限制为 `main` 或 `pet` 窗口调用；Pet capability 不授予系统命令能力。
- 角色资源错误通过 Pet Runtime 状态返回管理页；渲染失败会清空原生点击区域。

以上为代码路径审查结论。窗口创建幂等、关闭、隐藏主窗、退出、多显示器、DPI 和拖动恢复均未通过真机运行验证。

## 未解决问题

1. 缺少 Windows MSVC `link.exe`，Rust 改动没有编译验证；当前环境也没有 GNU Windows import libraries。
2. 本机回环 socket 访问被禁止，Tauri 无法连接 Vite `devUrl`，Chrome 测试页没有 `#out`。
3. 尚无真实桌面截图；透明边缘、置顶、非激活、初始右下定位、拖动、DPI、多显示器和生命周期均未验证。
4. 多显示器不同 DPI 下 Tauri 全局逻辑坐标转换需要真机核验，特别是负坐标显示器与断开显示器后的恢复。
5. 此次构建脚本生成的索引无额外 Git 差异；本轮没有修改 AppData 中的 Pet 状态文件。

## Git 与提交

- 分支：`codex/pet-xinglong`。
- 起始 HEAD：`4031b4c371a3a419446f1024d5d26ae90ea1d446`。
- 实施 Commit SHA：`a4e0a6acc0d46277878322989245cefa81966bcb`。
- Merge / Push：未执行。
