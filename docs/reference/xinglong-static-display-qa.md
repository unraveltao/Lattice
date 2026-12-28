# Xinglong Static Display QA

**日期：** 2026-11-09

**状态：** BLOCKED — 缺少可核验 Xinglong 展示素材。

## 结果

本轮没有把鲸鱼皮肤、旧占位图或诊断素材冒充 Xinglong，也没有生成伪造的桌面截图。

| 检查项 | 结果 | 说明 |
| --- | --- | --- |
| 冻结星珑 PNG 可读并验证 | BLOCKED | 本 Worktree 与授权检查位置没有找到该文件；无法核验尺寸、哈希、透明通道或授权状态。 |
| 现有静态 Pet Renderer | IMPLEMENTED | Pet 的 Canvas2D Renderer 支持按 `PetModel` 部件贴图绘制静态姿态；无动画描述符时保持静态。 |
| Xinglong 静态展示接入 | NOT IMPLEMENTED | 缺少可合法使用且可核验的星珑资源，未添加资源路径或接入展示入口。 |
| 实际应用运行截图 / 录屏 | NOT TESTED | 本轮没有启动 Tauri，也没有可供运行的 Xinglong 资源。 |
| 透明、比例、边缘和定位验收 | NOT TESTED | 需要实际冻结 PNG 和目标窗口中的可见渲染。 |

## 代码现状

当前皮肤加载由 `src/petMain.tsx` 读取平台返回的皮肤模型与资源；`src/runtime/pet/rig.ts::drawPose` 以模型坐标和图层 z 序绘制静态部件。当前用户资源目录中仅发现 `whale` 皮肤。没有新增代码以避免虚构角色素材或改变现有皮肤流程。

## 解除阻塞所需输入

1. 已批准的 Main Character Asset v1.0 PNG，且实际 SHA-256 与冻结清单一致。
2. 明确该静态展示素材可在本地原型中使用；它不必包含尾巴动画拆件。
3. 目标 Pet 皮肤描述符或已授权的角色资源目录。

拿到素材后，先以静态、原比例、透明底展示并提供真实运行截图，再进行动画图层工作。不得以动画素材缺失为由阻塞静态展示，也不得以诊断层替代生产素材。
