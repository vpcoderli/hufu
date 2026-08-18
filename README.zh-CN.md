# Hufu（虎符）

[English](README.md) | **简体中文**

*（原名 AxiomForge。）*

**Hufu 得名于虎符——一分为二的青铜兵符，两半严丝合缝才交出兵权。这个机器权威（machine-authoritative）的 AI-first SDLC 运行时在代码里执行同一条规则：agent 提议的哈希，必须与运行时独立重算出的那一半完全吻合，才授予任何行事权力。**

Hufu 把软件意图转化为精确、已注册、机器可校验的工件（artifact），让 AI 编码 agent 可靠执行——需求、架构、设计、测试规格、执行计划与物化任务（Task），每一份都以全文 SHA-256 精确哈希注册为 Markdown 工件，携带封闭的 Machine JSON 段。唯一的外部运行时 `artifact-graph` 掌握审批、路由、覆盖、失效传播、Plan 物化、Task 生命周期与交付终结的全部权威。**Agent 提议，运行时裁决。**

![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)
![Tests](https://img.shields.io/badge/tests-1599%2F1599-brightgreen)
![Skills](https://img.shields.io/badge/skills-13-blue)
![Runtimes](https://img.shields.io/badge/runtimes-Claude%20Code%20%7C%20Codex%20%7C%20Gemini%20CLI%20%2B%20conventions-blue)

- [为什么是 Hufu](#为什么是-hufu)
- [工作原理](#工作原理)
- [快速开始](#快速开始)
- [安装](#安装)
  - [Claude Code](#claude-code)
  - [OpenAI Codex](#openai-codex)
  - [Gemini CLI](#gemini-cli)
  - [Antigravity](#antigravity)
  - [Trae](#trae)
  - [GitHub Copilot](#github-copilot)
  - [Cursor 及其他 AGENTS.md 工具](#cursor-及其他-agentsmd-工具)
  - [任意其他 agent](#任意其他-agent)
- [使用](#使用)
- [CLI 参考](#cli-参考)
- [信任模型](#信任模型)
- [项目结构](#项目结构)
- [测试](#测试)
- [路线图](#路线图)
- [贡献](#贡献)
- [许可证](#许可证)

## 为什么是 Hufu

写给人看的过程文档对 agent 是含糊的；被放任自我认证的 agent 会漂移。Hufu 把这两个默认都反了过来：

- **工件面向 AI 书写，而非面向人。** 每个阶段产出封闭的 Machine JSON 契约——精确键名、精确 ID、fail-closed 校验——人类可读的散文只是评审面，永远不是执行权威。
- **模型绝不给自己打分。** 审批门（gate）、实现前的 RED 观测、每 Task 的评审报告、独立交付重放、每份工件的 SHA-256 注册，全部住在一个 agent 必须调用、无法绕过的外部运行时里。
- **保存的是决策，不只是结论。** 撰写类技能以 grilling 风格的 frontier 协议访谈你——找事实是 agent 的活，做决策是你的活——每个敲定的决策连同被否掉的备选与出处（`user-decided` / `recommended-accepted` / `agent-observed`）一起落入工件，下一个 session 的 agent 知道什么可以重新协商、什么不行。
- **存量项目（brownfield）是一等公民。** 已有项目走两道门的轻轨，而非完整的十级工件链，然后与完整链共用同一套执行与交付机器。

## 工作原理

一棵正典技能树、一个运行时、每工具一层薄适配器：

```
┌────────────────────────────── skills/ (13 canonical skills) ─────────────────────────────┐
│ using-ai-sdlc (router entry)                                                             │
│ profiling-project → authoring skills → planning → executing → reviewing → validating     │
└───────────────┬──────────────────────────────────────────────────────────────────────────┘
                │ every state change goes through
┌───────────────▼──────────────────────────────────────────────────────────────────────────┐
│ scripts/artifact-graph.mjs (the runtime — approval, routing, hashes, lifecycle)          │
└───────────────┬──────────────────────────────────────────────────────────────────────────┘
                │ registers exact-hash artifacts in
┌───────────────▼──────────────────────────────────────────────────────────────────────────┐
│ your product repo: PROF-*, REQ-*, ARCH-*, HLD-*, DLD-*, TEST-*, PLAN-*, TASK-*,          │
│                    INT-*, DSN-*, REPORT-*, EVID-*  (+ .ai-sdlc/ manifest)                │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

双轨制，共用一台交付机器：

```
全新项目 / 架构级变更（完整链）:
  Profile → Requirements(门) → Architecture(门) → HLD → DLD → Test Spec
          → Plan → Task → 执行 → Delivery Report → Delivery Evidence → DELIVERED

存量增量（Profile mode: existing，轻轨）:
  Profile → Increment Intent(门1) → Increment Design(门2)
          → Plan → Task → 执行 → Delivery Report → Delivery Evidence → DELIVERED
```

走哪条轨由 router 裁决。增量若被探测出属于架构级变更，会以 `REQUIRES_FULL_CHAIN` 被阻断并改道完整链。只有 router 返回 `executing-ai-plan` 后才允许写代码；每个物化 Task 携带一条精确 RED 观测，必须先逐字节复现才能动第一笔授权写入；`finalize-delivery` 会独立重跑每条绑定命令，工作流才能抵达 `complete/DELIVERED`。

## 快速开始

```bash
git clone https://github.com/<your-org>/hufu.git
cd hufu
npm install        # 仅开发依赖（ajv、commonmark）
npm test           # 完整的契约/单元/集成套件
```

要求 **Node.js >= 20**。运行时零生产依赖。

然后把它装进你的编码 agent（见下节），打开你的产品仓库，对 agent 说：

> Use Hufu to route this task.（用 Hufu 来路由这个任务。）

## 安装

正典工作流只住在 `skills/` 里。适配器只翻译各工具的发现与调用方式——从不改变契约。三个运行时为一等支持（适配器文件随仓库分发并被测试套件覆盖）；其余工具通过成文的约定接入。

| 工具 | 机制 | 状态 |
|---|---|---|
| Claude Code | `.claude-plugin/plugin.json` | ✅ 一等支持 |
| OpenAI Codex | `.codex-plugin/plugin.json`、`.agents/skills/` | ✅ 一等支持 |
| Gemini CLI | `gemini-extension.json`、`.agents/skills/` | ✅ 一等支持 |
| Antigravity | 开放 Agent Skills 约定（`SKILL.md`）、`AGENTS.md` | 🔶 约定式 |
| Trae | 项目规则 + CLI 契约 | 🔶 约定式 |
| GitHub Copilot | `.github/copilot-instructions.md`、`AGENTS.md` | 🔶 约定式 |
| Cursor / 其他 | `AGENTS.md` / 规则文件 | 🔶 约定式 |

> 🔶 **约定式**的含义：技能文件与运行时无需任何修改即可工作（技能是带 YAML frontmatter 的纯 Markdown；运行时是纯 Node CLI），但本仓库不为该工具分发经测试的适配器——你用下面的片段加上工具自身的自定义指令机制来接线。第三方工具的配置文件名会变；若下述路径与你的版本不符，请查该工具文档中的 "custom instructions"、"rules" 或 "skills"。

### Claude Code

```bash
claude --plugin-dir /absolute/path/to/hufu
```

全部 13 个技能出现在 `hufu` 插件命名空间下，请求一次路由式 SDLC 任务即会触发 `using-ai-sdlc`。要永久生效，在 Claude Code 里通过 `/plugin` 把该目录加为本地插件（或发布到你的插件市场）。

### OpenAI Codex

在包根目录打开时，Codex 通过 `.codex-plugin/plugin.json` 发现技能；也可以经由可互操作的技能目录做系统级安装（支持符号链接）：

```bash
mkdir -p ~/.agents/skills
ln -s /absolute/path/to/hufu/skills/* ~/.agents/skills/
```

按仓库安装则改为：在你的产品仓库建 `.agents/skills/` 并符号链接同样的技能目录。

### Gemini CLI

```bash
gemini extensions link /absolute/path/to/hufu
```

或使用与 Codex 相同的 `.agents/skills/` 别名。

### Antigravity

Antigravity 理解本仓库使用的同一种开放 `SKILL.md` 技能格式。通过工作区里可互操作的技能目录暴露技能：

```bash
mkdir -p .agents/skills
ln -s /absolute/path/to/hufu/skills/* .agents/skills/
```

然后把[通用 `AGENTS.md` 片段](#任意其他-agent)放到工作区根目录，让规划器知道从 `using-ai-sdlc` 入口开始。如果你的 Antigravity 版本改由自身设置界面管理技能，把它指向 `/absolute/path/to/hufu/skills/` 即可。

### Trae

Trae 通过项目规则接入。在你的产品仓库创建 `.trae/rules/project_rules.md`：

```markdown
# Hufu SDLC rules

For any feature, fix, or delivery task in this repository, follow the
Hufu workflow:

1. Read /absolute/path/to/hufu/skills/using-ai-sdlc/SKILL.md and obey it.
2. Every workflow state change must go through
   `node /absolute/path/to/hufu/scripts/artifact-graph.mjs <command>`.
   Never edit the manifest or artifact hashes by hand.
3. Only the skill named by `artifact-graph route` may act next.
```

Trae 的 agent 会按需读取各技能文件，并像执行任何终端命令一样调用运行时。

### GitHub Copilot

Copilot 的编码 agent 与 agent 模式会读取仓库自定义指令。在你的产品仓库创建 `.github/copilot-instructions.md`，写入与上面 Trae 片段相同的三条规则（调整绝对路径），并额外把[通用 `AGENTS.md`](#任意其他-agent) 放到仓库根——较新的 Copilot 编码 agent 版本会直接读取 `AGENTS.md`。IDE 里的 Copilot Chat 跟随指令文件；自治编码 agent 跟随 `AGENTS.md`。

### Cursor 及其他 AGENTS.md 工具

任何尊重 `AGENTS.md` 的工具（Cursor 及多数 2025 年后的 agent IDE）只需要把下面的通用片段放在产品仓库根。Cursor 用户也可以把同样内容放进 `.cursor/rules/hufu.mdc`。

### 任意其他 agent

只要你的 agent 能读 Markdown、能跑 shell 命令，它就能运行 Hufu。把这份 `AGENTS.md` 放到你的产品仓库根（调整路径）：

```markdown
# Hufu

This repository is developed under the Hufu machine-authoritative
SDLC. Before any feature, fix, or delivery work:

1. Read /absolute/path/to/hufu/skills/using-ai-sdlc/SKILL.md and
   follow it exactly. It routes you via:
   node /absolute/path/to/hufu/scripts/artifact-graph.mjs route <root>
2. Invoke only the skill the router names, reading its SKILL.md (and its
   references/) from the same skills directory.
3. All state changes go through the artifact-graph CLI. Never hand-edit
   .ai-sdlc/ manifests, artifact hashes, or approval records. Approvals
   are made by the human, never by you.
4. Do not write product code until the router returns executing-ai-plan.
```

## 使用

### 主循环

两条轨上的每个工作单元都是同一个循环：

1. **路由。** Agent 运行 `artifact-graph route <root>`；运行时返回恰好一个动作——调用指名技能、请求人工审批、或带诊断信息报告阻塞。
2. **grilling 式撰写。** 撰写类技能以 frontier 轮次访谈你——把当前所有可回答的问题一次问完，每问附推荐答案。事实由 agent 自己收集（子 agent 探索）；决策由你来做。敲定的决策连同出处持久化。
3. **过门。** 完整链的 Requirements 与 Architecture、轻轨的 Increment Intent 与 Increment Design，都停在人工审批门上：`artifact-graph approve <root> <artifact-id> <approved-by> <reason>`。
4. **Plan → Tasks。** Plan 注册后原子物化出 Task——每个都带边界写入集、精确源基线、一条精确 RED 观测。
5. **执行。** `executing-ai-plan` 复现 RED、只做授权写入、跑封闭验证命令、把 Task 标记为已实现——全部经由原子的公共 CLI 事务。
6. **评审 → 验证 → 终结。** 每 Task 一份 Machine Delivery Report（changes-required 授权 `rework`，伴随级联失效与有序重放）、就绪的 Delivery Evidence，随后 `finalize-delivery` 独立重跑每条绑定命令，原子产出 `complete/DELIVERED` 路由。

### 全新项目示例

```text
You:   Use Hufu to build a URL-shortener service in this empty repo.
Agent: [routes] → profiling-project → registers PROF-SYS-001
       [routes] → writing-ai-requirements → grilling rounds → REQ-SYS-001
       → requests your approval (gate 1)
You:   artifact-graph approve . REQ-SYS-001 you "scope agreed"
Agent: [routes] → designing-ai-architecture → ... (gate 2) → HLD → DLD →
       Test Spec → Plan → materialize → executes Tasks under RED/GREEN →
       per-Task reviews → evidence → finalize-delivery → DELIVERED
```

### 存量项目示例

```text
You:   Use Hufu: add CSV export to the reports page.
Agent: [routes; Profile mode=existing] → writing-ai-increment
       → blast-radius probe + grilling → INT-INC-001 (intent + acceptance)
       → your approval (gate 1)
       → designing-ai-increment → delta scope + exact RED bindings +
         decision tree → DSN-INC-001 → your approval (gate 2)
       → Plan → Tasks → execute → review → evidence → DELIVERED
```

如果意图探测发现该变更属于架构级，意图工件会以 `REQUIRES_FULL_CHAIN` 被阻断，router 引导你改走完整链。

### Agent 永远做不了的事

批准自己的门控工件；在 `executing-ai-plan` 被路由之前写产品代码；触碰 Task 授权写入集之外的文件；跳过失败的 RED 复现；编辑清单、哈希、审批记录或已记录证据；在任何公共命令失败后继续推进。以上每一条都由运行时及其测试套件强制执行——而不是靠提示词自律。

## CLI 参考

```
artifact-graph init <root> <project-id>                      initialize a project manifest
artifact-graph register <root> <artifact-file>               register/refresh an exact-hash artifact
artifact-graph validate <root>                               validate manifest + all artifact files
artifact-graph approve <root> <id> <approved-by> <reason>    human approval for a gated artifact
artifact-graph invalidate <root> <id> <reason>               invalidate an artifact + stale successors
artifact-graph ready <root>                                  list executable Tasks
artifact-graph coverage <root>                               requirement/test/task coverage counts
artifact-graph route <root>                                  the single authoritative next action
artifact-graph context <root> <expected-skill>               stable authoring context receipt
artifact-graph materialize-plan <root> <plan-id>             atomically materialize Plan Tasks
artifact-graph task <start|implement|rework|complete|block> <root> <task-id> [reason]
artifact-graph finalize-delivery <root> <evidence-id>        independent replay → DELIVERED
```

所有命令输出规范 JSON，并以非零退出码 fail closed。

## 信任模型

- **精确哈希注册。** 每份工件按全文 SHA-256 注册；编辑会传递性地令依赖者失效（陈旧传播）。
- **封闭 Machine 形状。** JSON Schema 与独立的运行时校验器必须接受/拒绝完全一致（有等价性测试钉死）。
- **实现前先 RED。** Task 在其记录的失败观测逐字节复现之前不得启动。
- **独立重放。** 交付终结自己重跑每条绑定命令，比对 exit/stdout/stderr 后才允许 `DELIVERED`。
- **证据不可变。** `test-results/` 下的已记录证据只增不改；被取代的证据以链式指针（`supersedes` + SHA-256）延续，永不改写。
- **发布封印。** 每个发布把完整表面封印起来——由独立重推导的验证器校验，且以哈希绑定的前代链一路回溯到运行时的第一个封印发布（`v48 → … → latest`）。

## 项目结构

```
hufu/
├── skills/                  13 canonical skills (SKILL.md + references/)
├── scripts/artifact-graph.mjs   the public runtime CLI
├── scripts/                 test runner, suite policy, seal + evidence tooling
├── lib/                     runtime internals (router, manifest, catalog, transactions)
├── schemas/                 JSON Schemas mirrored by the runtime validators
├── policies/                generated requirements label policies (v33…v38)
├── adapters/                per-runtime discovery notes (Claude / Codex / Gemini)
├── tests/                   contract, unit, integration, scenario suites
├── test-results/            immutable recorded evidence + release seals
└── docs/superpowers/        design specs and implementation plans (per release)
```

## 测试

```bash
npm test                 # 完整套件
npm run validate:fixture # 对内置 fixture 的运行时自检
```

套件包含：schema/运行时等价性测试、router 矩阵、两条轨的端到端 CLI 走查（含带 superseded 完整链历史的 brownfield fixture）、失败矩阵（伪造证据、源码漂移、混轨中止——每项都断言 Manifest 字节不变）、以及发布封印验证器。

## 路线图

- 两个增量技能的压力实测证据 campaign，以及改写过技能的 capture 刷新（需盲测 live-agent 运行）。
- 多增量 brownfield 工效（已交付项目上的后续增量）。
- 跨技能措辞一致性清理。

各发布的 spec、plan 与封印后续台账见 `docs/superpowers/`。

## 贡献

房规由契约套件强制执行——提 PR 前请先读：

- TDD 强制：先观测 RED 再 GREEN，证据写进任务报告。
- Machine JSON 封闭：精确键名、不允许重复键、错误消息绝不回显键或值。
- `SKILL.md` 不超过 700 词，描述以 "Use when" 开头。
- 已记录证据与历史 `writing-ai-requirements-v*` 测试不可变；退役只经 `scripts/test-suite-policy.mjs` 的 gate 机制，理由只写实测事实。
- 每个发布以干净 shell 的 `npm test` 全绿 + 新表面封印收尾。

## 许可证

尚未选定许可证（`package.json` 为 `private: true`）。公开发布本仓库前，请选择一个许可证（工具类项目常用 MIT / Apache-2.0）并添加 `LICENSE` 文件；在此之前，版权归 Hufu contributors 保留。
