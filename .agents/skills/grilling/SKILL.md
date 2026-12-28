---
name: grilling
description: Lattice 项目专用的交付前审查。对照仓库不变量、用户数据风险和验证证据，检查方案或改动是否具备交付条件。
whenToUse: 在 Lattice 仓库任务中，完成判据不清、存在多种实现路径、涉及用户数据或已发布产物，或准备报告任务完成时。
---

# Unified Review（grilling）

This Skill is the single review entry point for plans and completed changes. It combines the existing risk questions with requirement, architecture, compatibility, UI, Git diff, test, and delivery review. It does not authorize changes or perform implementation.

"烤"不是否定，是**在花用户时间之前，先让方案自己撞一遍墙**。撞得过的问题答案会落盘；撞不过的那个问题，就是这次真正的风险。

## 0. 谁烤谁

- **先烤自己**：能从代码、文档、`git log`、跑一条命令得出答案的，不许拿去问人。
- **再烤用户**：只剩"这条我猜不出来"的问题才开口。一次 1–3 个，每个都带默认答案与理由。
- **不烤已经定了的**：`AGENTS.md` 的不变量、`ROADMAP` 里 accepted 的决定、用户这轮已经明确说过的话 —— 再问一遍等于让他重复劳动。

## 1. 通用的七刀

按这个顺序过，每刀给自己一句话的答案；答不上来的那刀就是风险：

| 刀 | 问题 | 答不上来意味着 |
| --- | --- | --- |
| 目标 | 做完之后，**用什么命令 / 什么画面**判定它成了？ | 目标不可判定，做完谁也不认 |
| 反例 | 什么情况下它**不该**生效？现在这条路径判得出来吗？ | 只有 happy path |
| 数据 | 用户会不会因此丢东西（布局、对话、key、未提交的工作）？ | 一次意外调用就删用户数据 |
| 并发 | 两条同时跑会怎样？第二次点击会怎样？ | 重复窗口 / 丢写 / 按钮永久变灰 |
| 失败 | 网断了、权限撤了、文件坏了、组件崩了，分别长什么样？ | 静默失败，界面显示"检查你的网络" |
| 回滚 | 发出去之后发现不对，怎么退回上一版？ | 没有退路 |
| 证据 | 我这次的"验过了"，是哪几条命令的哪几行输出？ | 没验，只是看过 |

## 2. 这个仓库专属的三刀

- **不变量**：这次改动碰的是第几条？碰了就要按那条的四五条"别踩回去"逐条对（`invariants` skill 按"我要动什么"查）。
- **一份事实只有一个家**：这个判据现在住在哪个文件？我是改它，还是在旁边新开一个（新开 = 以后两处互相骗）。
- **门禁到位没**：`typecheck` / 相关断言页 / `check:docs` / `rust` job —— 哪条会红？红了我知道为什么红吗？

## 3. 烤出来之后怎么办

- **答得上的**：写进提交说明或设计稿一行 —— 那是"为什么这么做"的证据。
- **答不上的，且属于本次范围**：先修，别交付。
- **答不上的，且超出范围**：写进 `docs/reference/known-gaps.md`（影响 + 需要的动作），交付时明说。
- **需要用户拍的**：一次问完，带默认答案。

## 4. 什么时候别烤

- 用户在等一件明确的小事（改一句话、跑一条命令）—— 烤一遍比做完还慢。
- 已经烤过一轮、答案没变 —— 重复拷问只会把预算花在同一处。
- 讨论阶段还没决定要不要做 —— 先定目标（`define-goal`），再烤方案。

## 5. 一条底线

**"我看了一眼，应该没问题" 不是答案。** 说"验过了"必须能给出：哪条命令、哪几行输出、红了会是什么样。给不出就把那句话改成"没验，因为……"—— 后者至少不会骗下一个人。

## 6. Unified review

Use this process after an implementation slice, bug fix, refactor, or before release. Choose dimensions that match the change; do not re-review unrelated systems.

| Dimension | Check |
| --- | --- |
| Requirement | Does the diff satisfy the request and acceptance criteria? |
| Architecture | Does it reuse the intended boundaries and preserve invariants? |
| Code quality | Is there a defect, unnecessary duplication, or avoidable complexity? |
| UI/UX | Does the visible behavior match the design baseline and remain accessible? |
| Compatibility | Are existing features, data, and supported workflows preserved? |
| Git diff | Are all changed files in scope, and are generated or sensitive files handled correctly? |
| Testing | Do actual command results support the claimed behavior? |
| Risk | What remains unverified, and does it block acceptance? |

1. Read the request, acceptance criteria, and complete relevant diff.
2. Trace affected call sites and data flow; check the repository constraints and authoritative docs.
3. Verify compatibility and UI behavior where applicable.
4. Match each reported test result to actual command output. Identify checks not run and Windows/Tauri-only checks.
5. Check the Git boundary for unrelated, generated, sensitive, or unauthorized changes.
6. Record remaining risks and whether they block the current acceptance criteria.

### Review status

- **PASS**: no blocking findings remain for the current scope.
- **NEEDS FIX**: one or more actionable findings must be fixed before acceptance.
- **BLOCKED**: required source, baseline, authorization, or validation evidence is unavailable.

### Finding severity

| Severity | Meaning |
| --- | --- |
| Critical | Severe security, data-loss, or authorization failure. |
| High | Core behavior is wrong or a major regression is likely. |
| Medium | Functionality, compatibility, or maintainability is materially affected. |
| Low | Limited quality or consistency issue. |
| Info | Non-blocking suggestion or residual risk. |

### Review output

Report `Status`, `Findings` with severity and affected files, `Required Fixes`, `Validation Evidence`, and `Remaining Risks`. For each finding, state the observed evidence and the behavior or acceptance criterion it affects.

### Fix and re-review

Batch findings into one fix request. After the fix, inspect the changed diff, relevant call paths, and affected tests. Re-review the full scope only if the fix changes architecture or expands the task; otherwise keep re-review local to affected code.

## 7. When not to use full review

Do not run a full review for a one-line, low-risk change with a direct mechanical check. Use only the relevant review dimensions for a narrow fix. Do not repeat a review when neither the diff nor its evidence has changed.

## 8. Inputs and completion standard

Inputs are the original task and acceptance criteria, the implementation diff or plan, and available validation evidence. Review is complete when each applicable dimension has evidence or is marked unverified, every blocking finding has a disposition, and the status is explicit.

If source or validation evidence is unavailable, mark the review `BLOCKED` and name what is missing. Do not infer a pass from a summary.
