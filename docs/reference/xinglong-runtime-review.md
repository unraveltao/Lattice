# Xinglong Runtime Review

**日期：** 2026-11-09

**审查范围：** commits `8ba8efb` and `6bc17cb`

**结论：** 静态代码审查未发现阻断问题；浏览器测试未能执行。

## 范围与方法

独立审查覆盖两个提交中的动画数据结构、校验器、关键帧求值、通道组合、Rig 层级矩阵、Pivot 变换和 Canvas2D 绘制接入。审查也核对了缺少动画描述符时的静态兼容路径。自动化行为检查通过 TypeScript 转译后在 Node VM 中执行的纯函数断言，以及已新增的 `tests/pet-animation.html` 浏览器断言页；完整浏览器运行受本机网络沙箱限制，结果记为 **NOT TESTED**。

## 发现与判定

| 检查项 | 结论 | 证据与说明 |
| --- | --- | --- |
| AnimationTrack 数据结构 | PASS | `PetAnimationTrack` 按 Rig node id 持有有序关键帧；可选 `model.animation` 保持旧皮肤兼容。 |
| 非法数据和 Rig | PASS | 校验非有限数、非法缩放、重复 ID、缺失父级、循环、未知节点、非法轨道顺序和资源上限。 |
| 插值与循环边界 | PASS WITH FIX | 线性插值与非循环末帧夹紧保留；补充周期首尾间缺口的插值，避免循环回绕时跳变。浏览器页包含周期接缝断言，纯逻辑断言通过。 |
| 多通道组合 | PASS | 按 `base`、`secondary`、`overlay` 次序累加位移/旋转并相乘缩放；同一通道每个节点只允许一条轨道。 |
| Rig 父子矩阵与 Pivot | PASS WITH NOTE | 子节点世界矩阵使用 `parent × local`。补充非零子 Pivot 测试，验证子 Pivot 在父级变换后仍锚定于父级变换后的位置。 |
| Canvas2D 姿态绘制 | PASS / BROWSER NOT TESTED | `drawPose` 对静态路径保持原行为；存在矩阵时在模型坐标中应用变换。浏览器像素断言尚未运行。 |
| 暂停、播放结束、状态切换 | NOT IMPLEMENTED | 当前是纯数据求值器，没有时钟、播放控制器、暂停/恢复或状态切换调度。 |
| 实际 Pet 播放集成 | NOT IMPLEMENTED | `petMain` 尚未把 evaluator 接入渲染帧循环。 |

## 验证记录

- `npm run typecheck`：通过。
- `npm run check:docs`：通过。
- `git diff --check`：通过。
- 纯逻辑 Node VM 断言：循环接缝插值通过；非零子 Pivot 锚定通过。
- `npm run test:browser -- --base http://localhost:1421 --filter pet-animation`：未能运行。测试浏览器无法访问本机 HTTP 测试页；直接 HTTP 请求也被环境拒绝。没有绕过安全策略。

## 遗留风险

尚未在真实浏览器验证 Canvas2D 像素输出，亦没有动画播放时钟或 Pet 主循环集成。后续连接前应在允许的本地浏览器环境运行 `pet-animation` 断言页，并为状态切换、暂停和结束行为定义明确的运行时控制器。
