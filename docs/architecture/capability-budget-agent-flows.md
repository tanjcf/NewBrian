# 能力预算 Agent — 任务流程图与泳道图

> Parent: [capability-budget-agent-runtime-v1.md](./capability-budget-agent-runtime-v1.md)  
> 对照: [capability-budget-agent-vs-current.md](./capability-budget-agent-vs-current.md)  
> 外壳总图: [newbrain-agent-flow.svg](./newbrain-agent-flow.svg)

本文给出 **设计态** 任务流程与泳道；P0→P2 已落地后运行时应与此一致。

---

## 1. 任务流程图（主路径 + 分支）

从用户发消息到回合结束的完整任务流。菱形为决策；虚线为可选路径。

```mermaid
flowchart TB
  Start([用户提交请求]) --> Classify{任务类型}
  Classify -->|寒暄 / 短答| Light[Light Companion<br/>零工具 · 零委派]
  Light --> Reply([中文短答])
  Reply --> End([结束 · 视情况写记忆])

  Classify -->|实质任务| Scene[绑定 Scene / Expert / 任务类]
  Scene --> Recall[按预算召回记忆]
  Recall --> Budget[初始化 Capability Budget]
  Budget --> Disclose[披露 Skill 目录<br/>+ 常驻工具 schema<br/>+ 长尾短目录]
  Disclose --> Loop{主循环：模型回合}

  Loop --> NeedSkill{需要 Skill 正文?}
  NeedSkill -->|是| LoadSkill[加载 SKILL.md]
  LoadSkill --> NeedRef{需要 references/scripts?}
  NeedRef -->|是| LoadRef[按需读取]
  NeedRef -->|否| Act
  LoadRef --> Act
  NeedSkill -->|否| Act{下一步动作}

  Act -->|常驻工具| CallRes[调用常驻工具]
  Act -->|长尾工具| Resolve[tools.resolve<br/>search → describe → call]
  Act -->|有界委派| Gate{满足 R4?}
  Act -->|直接答复| Draft[起草最终答复]
  Act -->|需审批| Ask[等待用户审批]

  CallRes --> Policy
  Resolve --> Policy
  Policy{schema → policy → approval}
  Policy -->|allow| Exec[执行工具]
  Policy -->|ask| Ask
  Policy -->|deny| Loop
  Exec --> Loop
  Ask -->|批准/拒绝后| Loop

  Gate -->|否 · 主循环可完成| Loop
  Gate -->|是 · 并行/隔离/爆上下文| Del[agent.delegate]
  Del --> Depth{depth / 并发闸}
  Depth -->|拒绝| Loop
  Depth -->|允许| Child[子会话执行]
  Child --> Wait[agent.wait / announce]
  Wait --> Loop

  Draft --> Persist{回合结果}
  Persist -->|完成| Mem[写入 Shadow / 记忆 / 场景产物]
  Persist -->|取消/失败| Stop[停止循环]
  Mem --> End
  Stop --> End
```

---

## 2. 任务流程图（仅能力披露子流）

聚焦 Skill / 工具如何按预算展开（对应 R2 / R3 / R5）。

```mermaid
flowchart LR
  subgraph Catalog["① 目录层（首包）"]
    S1[Skill: name + description]
    T1[常驻工具: 完整 schema]
    T2[长尾工具: 名称短目录]
  end

  subgraph Body["② 正文层（命中后）"]
    S2[SKILL.md body]
  end

  subgraph Deep["③ 资源层（按需）"]
    S3[references / scripts]
    T3[tools.resolve 后的完整 schema]
  end

  Catalog -->|任务匹配| Body
  Body -->|当前步骤需要| Deep
  Catalog -->|直接调用常驻| Exec[工具执行]
  Deep --> Exec
```

---

## 3. 泳道图 — 一回合协作（新方案）

横轴为参与方，纵轴为时间。展示 Main Loop First 下各方职责。

```mermaid
sequenceDiagram
  autonumber
  actor U as 用户
  participant R as Renderer<br/>Composer
  participant M as Electron Main<br/>ModelChat / Prompt
  participant L as AgentLoop
  participant G as 模型网关
  participant T as 工具 / Scene Tools
  participant C as 子 Agent<br/>delegate
  participant Mem as 记忆 / Shadow

  U->>R: 提交请求
  R->>M: model.chat IPC
  M->>Mem: 召回记忆（限条）
  Mem-->>M: memories[]
  M->>M: 装配预算 + Skill 目录<br/>+ 常驻 schema + 长尾目录
  M->>L: run AgentLoop

  loop 主循环（默认不委派）
    L->>G: 请求模型（当前披露面）
    G-->>L: 文本 / tool_calls

    alt 需要 Skill 正文或 references
      L->>M: 按需加载 SKILL.md / references
      M-->>L: 注入后再进下一轮
    else 常驻工具
      L->>T: 校验 → policy → approval → 执行
      T-->>L: tool result
    else 长尾工具
      L->>T: tools.resolve → describe → call
      T-->>L: tool result
    else 有界委派 R4
      L->>C: agent.delegate
      C-->>L: announce / agent.wait 结果
    else 直接答复
      L-->>M: completed
    end
  end

  alt 工具需审批
    L-->>R: 等待审批
    U->>R: 批准 / 拒绝
    R->>L: resume
  end

  M->>Mem: 成功则写入记忆 / Shadow
  M-->>R: 最终快照
  R-->>U: 中文答复
```

---

## 4. 泳道图 — 原版 Auto 强委派（对照）

便于和 §3 对比：原版 code/research 首动走子 Agent。**P0 落地后不应再走此路径**（无 `【Auto 编排约束】` / 无强制 `agent.delegate`）。

```mermaid
sequenceDiagram
  autonumber
  actor U as 用户
  participant M as Electron Main<br/>Auto 策略
  participant L as 父 AgentLoop
  participant C as 子 Agent
  participant T as 工具

  U->>M: 实质任务 code/research
  M->>M: shouldAutoDelegateHeavyWork = true<br/>注入【Auto 编排约束】
  M->>L: 父会话启动
  L->>C: 强制 agent.delegate
  C->>T: 子会话内工具循环<br/>（常含整包 Skill references）
  T-->>C: results
  C-->>L: agent.wait 收敛
  L-->>U: 父会话统一答复
```

---

## 5. 泳道图 — Skill / 工具披露责任（横切）

按「谁负责披露、谁消费」划分泳道。

```mermaid
flowchart TB
  subgraph UserLane["用户"]
    U1[发请求 / 审批]
  end

  subgraph PromptLane["Prompt 装配 Main"]
    P1[Budget 计数]
    P2[Skill 目录]
    P3[常驻工具 schema]
    P4[长尾短目录]
    P5[按需挂载 SKILL.md / references]
  end

  subgraph LoopLane["AgentLoop"]
    L1[调用模型]
    L2[解析 tool_calls]
    L3[决定 resolve / delegate / 直出答复]
  end

  subgraph ToolLane["工具执行"]
    T1[Scene 常驻工具]
    T2[tools.resolve 长尾]
    T3[policy / approval]
  end

  subgraph ChildLane["子 Agent 可选"]
    C1[隔离会话执行]
    C2[announce 回父]
  end

  U1 --> P1 --> P2 --> P3 --> P4 --> L1
  L1 --> L2 --> L3
  L3 -->|常驻| T1 --> T3
  L3 -->|长尾| T2 --> T3
  L3 -->|R4| C1 --> C2 --> L1
  L3 -->|需正文| P5 --> L1
  T3 -->|ask| U1
  T3 -->|allow| L1
```

---

## 6. 读图说明

| 图 | 用途 |
|----|------|
| §1 任务流程图 | 实现与测试的主路径清单；每个菱形应对应策略分支或单测 |
| §2 披露子流 | P0 Skill / P1 工具改造的验收口径 |
| §3 新方案泳道 | 联调时各方职责；默认无子 Agent |
| §4 原版泳道 | 回归对照：P0 后不应再走强制 delegate |
| §5 横切泳道 | 模块归属：Prompt 装配 vs Loop vs Tools vs Child |

---

## 7. 修订记录

| 日期 | 说明 |
|------|------|
| 2026-11-01 | 标注 §4 为 P0 后不应再走的对照路径 |
| 2026-10-29 | 初稿：任务流 + 新/旧泳道 + 披露横切 |
