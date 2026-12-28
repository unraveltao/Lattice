# Xinglong Native Source Discovery

**日期：** 2026-11-09

**结论：** `SOURCE UNAVAILABLE`（限于本轮明确检查的授权路径与文件）。

## 检查范围

本轮只检查 Pet 专用 Worktree、当前用户 Pet 资源目录、`D:\Downloads` 中名称与 Xinglong / P2.0.6 / Tail / Main Character 相关的文件，以及此前明确提及的 Deepsea 审查包中与 Xinglong Rig/素材有关的条目。没有全盘扫描，没有访问其他 Worktree。

| 位置 | 检查结果 |
| --- | --- |
[Local development path omitted from public archive.]
| `%APPDATA%\com.iron-tom.lattice\pets` | 发现已安装的 `whale` 皮肤，不是 Xinglong。不能用它代表星珑。 |
| `D:\Downloads` 相关文件 | 发现 `Codex-B-Xinglong-P2.0.6-R1-G0.1-G2-Task.md` 和 Deepsea 审查/素材 ZIP；ZIP 中可见相关材料是 Deepsea 文档及 Xinglong Rig 基线摘录，没有 Xinglong 冻结 PNG 或 P2.0.6-R1 候选图层。 |

## 素材状态

| 素材 | 状态 | 证据结论 |
| --- | --- | --- |
| Xinglong Main Character Asset v1.0 | NOT FOUND IN INSPECTED PATHS | 本轮无法读取并验证冻结 PNG，不能复算其哈希或用于产品展示。此前提供的哈希字符串不是本机文件证据。 |
| 原生分层源（PSD / KRA / ORA） | NOT FOUND IN INSPECTED PATHS | 未发现可检查的原生工程，故不能判定隐藏尾根画稿是否存在。 |
| Tail_Rigid / Tail_Tuft / Base_Rest | NOT FOUND IN INSPECTED PATHS | 没有发现可核验的生产图层。历史诊断结论不等于当前可用文件。 |
| Hidden Tail Root / CleanPlate | SOURCE UNAVAILABLE | 原生源文件不可得；结论不是“原画缺失”。 |
| Ownership / Semantic masks 与 manifest | NOT FOUND IN INSPECTED PATHS | 本轮无实际文件可计算 SHA-256。 |
| 本机已安装 Pet 素材 | FOUND: whale only | 路径 `%APPDATA%\com.iron-tom.lattice\pets\whale`；它与 Xinglong 资产无关。 |

## 下一步获取方式

请将已批准的 Xinglong 冻结主立绘及原生分层工程放入 Pet 专用 Worktree 的独立资产输入目录，或提供本任务明确授权的素材包路径。若只能提供扁平 PNG，应单独记录隐藏区域信息不可由该文件验证；不得据此猜画或生成 CleanPlate。取得文件后重新记录实际来源、格式、尺寸、图层树和 SHA-256。
