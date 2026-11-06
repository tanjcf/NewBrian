# 能力预算 Agent vs 当前架构对照

> Parent design: [capability-budget-agent-runtime-v1.md](./capability-budget-agent-runtime-v1.md)  
> Flows: [capability-budget-agent-flows.md](./capability-budget-agent-flows.md)  
> 外层主路径不变，见 [newbrain-agent-flow.svg](./newbrain-agent-flow.svg) 与 [newbrain-memory-and-agent-flow.md](./newbrain-memory-and-agent-flow.md) §5。  
> 本页只对比 **AgentLoop 内** 的能力披露与委派策略。

## 1. 外壳（两侧相同）

```mermaid
flowchart TB
  A[Composer 提交] --> B[model.chat IPC]
  B --> C[Prepare / 记忆召回 / Prompt 壳]
  C --> D[AgentLoop]
  D --> E{结果}
  E -->|完成| F[写入记忆]
  E -->|审批| G[等待审批]
  E -->|取消/失败| H[停止]
```

Scene Tools、Expert、审批闸、Shadow/PM/Companion、Project OS **保留**，不因新方案替换。

## 2. 原版：循环内（现状）

```mermaid
flowchart TB
  D[进入 AgentLoop] --> A{Auto?}
  A -->|code/research| B[强制 agent.delegate]
  B --> W[agent.wait 收敛]
  W --> Out[统一答复]
  A -->|chat/轻量| C[本会话执行]
  C --> S[Skill 整包注入<br/>SKILL.md + 全部 references]
  S --> T[工具全量 schema 直出]
  T --> Loop[模型 ↔ 工具]
  Loop --> Out
```

特征：

- Auto 对主任务偏 **编排器父会话**
- Skill **选中即灌 references**
- 工具 **无 deferred / resolve**
- 无显式 Capability Budget

## 3. 新方案：循环内（能力预算 Agent）

```mermaid
flowchart TB
  D[进入 AgentLoop] --> Bud[能力预算<br/>目录/记忆/spawn/风险]
  Bud --> Cat[Skill 目录 name+desc]
  Cat --> Tools[常驻工具 schema<br/>长尾仅短目录]
  Tools --> Main[主循环执行]
  Main -->|需正文| SK[加载 SKILL.md]
  Main -->|需细节| REF[按需读 references]
  Main -->|需长尾| R[tools.resolve<br/>search→describe→call]
  Main -->|并行/隔离/爆上下文| Del[有界 agent.delegate]
  Del --> Wait[agent.wait]
  SK --> Main
  REF --> Main
  R --> Main
  Wait --> Main
  Main --> Out[统一答复 + 记忆]
```

特征：

- **Main Loop First**（取消强委派）
- Skill **三级渐进**（PM 偏好仍可注入）
- 工具 **常驻直出 + 长尾 resolve**
- 委派 **有界可选**（depth/并发闸复用）
- **显式预算**（P2）

## 4. 差异表

| 层 | 原版 | 新方案 | 阶段 |
|----|------|--------|------|
| 外壳主路径 | 已有 | **不变** | — |
| Auto | 强 `delegate` | main-loop-first（**P0 已落地**） | P0 |
| Skill | 整包 references | 三级渐进（**P0：非 PM 只列名**） | P0 |
| 工具 | 全量 schema | 常驻 + `tools.resolve`（**P1 已落地**） | P1 |
| Subagent | 偏默认 | 有界可选 | P0 |
| 预算 | 无 | Capability Budget（**P2 已落地**） | P2 |
| Scene/审批 | 已有 | 保留；Scene 切换刷新常驻工具 | P1 |
| 记忆 / Companion | 已有 | 进预算召回 + 晋升可用性 | [brain-care.md](./brain-care.md)，不在本表扩写 |

## 5. 相关文档

- 最终方案画布：Cursor canvases `brain-final-agent-plan.canvas.tsx`
- 架构对比画布：`arch-old-vs-new.canvas.tsx`
- 原版 Agent 主路径图：`newbrain-agent-flow.svg`
