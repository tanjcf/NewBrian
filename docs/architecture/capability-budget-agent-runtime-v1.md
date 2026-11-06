# BRAIN Capability-Budget Agent Runtime v1

> Status: **P0+P1+P2 landing（Main Loop First；常驻 + tools.resolve；显式 Capability Budget）**  
> Parent: [brain-product-architecture.md](./brain-product-architecture.md)  
> Related:
> - [任务流程图与泳道图](./capability-budget-agent-flows.md)
> - [与当前架构对照](./capability-budget-agent-vs-current.md)
> - [Agent / 记忆主路径](./newbrain-memory-and-agent-flow.md)
> - [Agent 主路径图](./newbrain-agent-flow.svg)
> - [Scene Tools v1](./brain-scene-tools-v1.md)
> - [Unified capability runtime v1](./unified-capability-runtime-v1.md)
> - [Expert Marketplace v1](./brain-expert-marketplace-v1.md)

## 0. 定位（一句话）

**一条主循环默认干完；Skill 与工具按能力预算渐进展开；子代理仅用于并行 / 隔离核验 / 上下文快爆；Scene、审批、记忆绑在同一运行时上。**

本运行时是对现有 Electron `AgentLoop` **内层策略**的收敛，不是第二套编排器，也不是 OpenClaw Gateway / Claude·Codex harness 的整仓移植。

吸收来源（机制语义，非闭源拷贝）：

| 来源 | 吸收 | 不吸收 |
|------|------|--------|
| Claude Code | Main Loop First；ToolSearch（deferred + search）语义 | 闭源二进制 / 原生协议 |
| Codex | Skill 三阶段；Deferred 曝光；目录 token 预算；有界委派 | 整仓 Rust harness |
| OpenClaw（MIT） | Skill location 目录；Tool Search 分层；spawn 深度闸思路 | Gateway / 多通道 / `@openclaw/*` 依赖 |
| BRAIN | `agent` loop、`delegate`/`wait`、OC-12 闸、Scene、Expert、审批、Shadow/PM/Companion | 现状强委派 + 非 PM 整包 references |

本地对照仓（只读）：`C:\workrpase\codex`、`C:\workrpase\claude-code`（公开面）、`I:\G盘迁移备份\workrpase\openclaw`。

---

## 1. 与外壳的关系

外层主路径 **不变**：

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

实现锚点（现有）：

- `shared/apps/desktop/src/main/model-chat-service.ts`
- `shared/apps/desktop/src/main/model-chat-agent-loop-service.ts`
- `shared/apps/desktop/src/main/model-chat-prompt-policy.ts`
- `platforms/*/apps/agentd` AgentLoop

本文件约束的是 **进入 AgentLoop 之后** 如何披露 Skill/工具、何时 `agent.delegate`。

---

## 2. 目标内层架构

```mermaid
flowchart TB
  D[进入 AgentLoop] --> Bud[Capability Budget<br/>目录宽 / 记忆条 / spawn / 风险次数]
  Bud --> Cat[Skill 目录<br/>name + description]
  Cat --> Tools[常驻工具完整 schema<br/>长尾仅短目录]
  Tools --> Main[主循环执行]
  Main -->|任务命中| SK[加载 SKILL.md 正文]
  Main -->|需要细节| REF[按需读 references / scripts]
  Main -->|需要长尾工具| R[tools.resolve<br/>search → describe → call]
  Main -->|并行 / 隔离核验 / 上下文将爆| Del[有界 agent.delegate]
  Del --> Wait[agent.wait / announce]
  SK --> Main
  REF --> Main
  R --> Main
  Wait --> Main
  Main --> Policy[schema 校验 → policy → approval]
  Policy --> Main
  Main --> Out[统一中文答复 + 记忆沉淀]
```

---

## 3. 六条硬规则（产品契约）

### R1 — 一条主循环

默认由当前 Agent 使用已披露的 Skill 与工具 **自己完成** 用户任务。

禁止：Auto 对 code/research 等主任务 **强制** 先 `agent.delegate`。

### R2 — Skill 三级披露

1. **目录**：name + description（可选 location）进入上下文。  
2. **正文**：任务命中后再加载 `SKILL.md` body。  
3. **资源**：`references/`、`scripts/` 仅在当前任务需要时读入。

例外：`*-project-manager` 的偏好类 references 仍走 `selectProjectManagerReferences`（产品偏好不能丢）。

禁止：非 PM Skill「选中即整包注入全部 referenceContents」。

### R3 — 两层工具表面

| 层 | 内容 | 模型可见 |
|----|------|----------|
| 常驻 | 当前 Scene 工具 + 核心原生工具 | 完整 schema 直出 |
| 长尾 | MCP / 专家偶发 / 低频工具 | 短目录；经 `tools.resolve` 再加载 schema 并调用 |

调用链不变：schema 校验 → policy → approval。

### R4 — 有界委派

仅当满足其一才 `agent.delegate`：

- 可并行的独立工作流；
- 需要隔离核验（verifier）；
- 主上下文即将爆炸，需把探索/长输出移出主会话。

保留：`agent.delegate` / `agent.wait`、depth=1、每父并发上限、失败拒绝套娃（OC-12 雏形）。

子会话默认不进侧栏线程；结果 announce 回父。

### R5 — 能力预算

每回合显式限额（P2 已落 API 与日志字段 `capability_budget`）：

- prompt / Skill 注入字节；
- 工具目录宽度；
- 记忆召回条数；
- 可 spawn 子代理数；
- 高风险操作次数。

超预算顺序：先压缩披露 → 再考虑委派 → 最后降级说明。

### R6 — 场景与记忆一等公民

切换 Scene → 切换常驻工具集与相关 Skill 目录。  
`MemoryIndex` / `UserShadow` / `NEWBRAIN.md` / Companion 按预算召回，不与全量 Skill 正文抢上下文。记忆晋升与失败退路见 [brain-care.md](./brain-care.md)，不在本文件扩写。

---

## 4. 一回合流程

| 步骤 | 做什么 | 短路 |
|------|--------|------|
| 1. 接请求 | 定 Scene、Expert、任务类；召回记忆（限条） | 寒暄/短答 → light companion，零工具零委派 |
| 2. 展开能力 | Skill 目录；常驻 schema；长尾仅目录 | 未命中 Skill 不注入正文 |
| 3. 主循环 | 读必要 SKILL/reference；resolve 长尾；policy/approval | 能本地完成则不 spawn |
| 4. 可选委派 | 并行/隔离/爆上下文时 delegate + wait | depth/并发触顶 → 父会话收束 |
| 5. 收束 | 统一中文答复；Shadow/记忆；场景产物 | 审批等待中不写回合记忆 |

---

## 5. 与当前实现的差异（摘要）

完整对照图见 [capability-budget-agent-vs-current.md](./capability-budget-agent-vs-current.md)。

| 层 | 当前（原版） | 本方案 |
|----|--------------|--------|
| 外壳主路径 | 已有 | **不变** |
| Auto | 原：`shouldAutoDelegateHeavyWork` 对 code/research 为 true + 编排约束 | **P0 已改**：恒 false；main-loop-first 提示 |
| Skill | `buildSkillInstruction` 注入 referenceContents | 非 PM 不注入正文 references；三级渐进 |
| 工具 | 全量 schema | **P1 已改**：常驻 schema + 长尾 `tools.resolve` |
| 协作文案 | 偏鼓励/强迫委派 | 有界可选 |
| 预算 | 无 | **P2 已改**：Budget API / 日志 / 超限 compress→delegate→degrade |

主要改动文件（P0）：

- `shared/apps/desktop/src/main/auto-orchestrator-policy.ts`
- `shared/apps/desktop/src/main/model-chat-prompt-policy.ts`
- `shared/apps/desktop/src/main/agent-collaboration.ts`
- 对应 `*.test.ts`

主要改动文件（P1/P2）：

- `shared/apps/agentd/src/capability-budget-tool-surface.js`
- `shared/apps/agentd/src/capability-budget.js`
- `platforms/*/apps/agentd/src/agent-loop.js`（`toolDefinitions` 过滤 + `tools.resolve`）
- `shared/apps/desktop/src/main/capability-budget-policy.ts`

---

## 6. 实施阶段

### P0 — 改默认行为（不新开运行时）

1. `shouldAutoDelegateHeavyWork` → 默认不强制委派（恒 false 或等价）。  
2. 新增 / 改用 main-loop-first 角色提示；寒暄仍 companion。  
3. `buildSkillInstruction`：非 PM 只列 reference 名 +「需要时再读」；PM 仍 `selectProjectManagerReferences`。  
4. 收紧 `buildAgentCollaborationInstruction`（删除强迫委派句）。  
5. 单测与本文档对齐。

**完成标准：** 无强制「【Auto 编排约束】」；同任务 Skill prompt 明显变短。

### P1 — 场景化工具表面（已落地）

1. 划分常驻 vs 长尾。  
2. 实现 `tools.resolve`（语义对齐 Codex Deferred / Claude ToolSearch / OpenClaw tool-search；不链外部运行时）。  
3. Scene 切换刷新常驻集。  
4. 目录检索为本地 token 重叠排序（不 vendoring OpenClaw）。

**完成标准：** 首包工具 token 下降；场景 API 命中可测。

### P2 — 显式能力预算（已落地）

1. Budget API / 日志字段 `capability_budget`。  
2. 超限策略落地（compress → delegate hint → degrade / 拒绝超额高风险与 spawn）。  
3. 度量：Skill 注入字节、工具 schema 占比、常驻/长尾数量。

**完成标准：** 可对比「整包 Skill + 全量工具 + 强委派」基线。

---

## 7. 代码复用约束（防回归）

1. **优先复用 BRAIN 现有模块**：loop、delegate/wait、OC-12 闸、Scene、审批、PM references 选择器。  
2. **小 Diff + 原有单测锁行为**；P0 不引入第二编排器。  
3. **Claude / Codex**：只对齐行为；不拷闭源/不链 harness。  
4. **OpenClaw**：仅允许 MIT 纯函数 vendoring；禁止 `@openclaw/agent-core` 进 Electron。  
5. **落点**：跨平台一致逻辑进 `shared/`（见 repository layering）。

---

## 8. 验收指标

| 指标 | 优于今日基线的方向 |
|------|-------------------|
| 无谓委派率 | code/research 首动不再强制 delegate |
| Skill 注入字节 | 非 PM references 默认 0 |
| 工具 schema 占比 | 长尾不进首包 |
| 场景工具命中 | Scene 内优先场景 API |
| 同任务 token | 低于「整包 + 全量工具 + 强委派」 |

同一用户任务同时满足：**更少 token、更少无谓子代理、更高场景命中、可审计审批与可沉淀记忆**，才视为本方案达标。

---

## 9. 明确不做

- 多通道 Gateway 大一统（OpenClaw 主场）  
- 第二套编排器 / Auto 强委派回归  
- 重写 Claude/Codex 原生 ToolSearch 协议  
- 删除 `agent.delegate`/`wait`（只改触发条件）  
- 砍掉 Scene / Expert / 审批 / 记忆

---

## 10. 剩余项拆分（P0–P2 代码已接上之后）

不要把下面两列写进同一份文档。

### 不进 brain-care（本运行时 / 发布 / 控制面）

| 项 | 说明 |
|----|------|
| 推远程 | `feature/feature_phase_v1.5` 推 `example.invalid`（上次认证失败） |
| P1/P2 真机 | `tools.resolve`、Scene 常驻刷新、Budget 日志尚未 live Electron |
| Skill 正文按需 | 非 PM 已只列 reference 名；选中后仍整段注入 `SKILL.md` |
| spring-app 中转 | 桌面登录即可、不要 Key；ChatGPT / Codex / Sub2API 上游未接 |
| 超限委派 | Budget 会 compress / 记日志；「上下文快爆才 delegate」未单独自动触发 |

### 进 brain-care（记忆 / Companion / 偏好）

见 [brain-care.md](./brain-care.md)「1.5 拆分」。只含：召回预算、写入/注入失败退路、说定才晋升、Companion 脏文件不与 1.5 混提、可沉淀记忆验收。

---

## 11. 修订记录

| 日期 | 说明 |
|------|------|
| 2026-11-01 | 剩余项拆分：记忆进 brain-care，发布/网关/工具表面留在 §10 |
| 2026-11-01 | P1/P2 落地：常驻 vs 长尾、`tools.resolve`、Scene 刷新常驻集、Capability Budget 超限策略 |
| 2026-11-01 | P0 落地：取消强制委派、非 PM 只列 reference 名、R4 协作文案、调研 Search→Fetch 挂主循环 |
| 2026-10-29 | 初稿：吸收 Claude/Codex/OpenClaw 阅读结论，定为 v1 design baseline |
