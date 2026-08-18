## designing-ai-architecture

我会仅采用路由选定的 ID、路径和诊断，以及当前有效 Project Profile、全部 active approved Machine Requirements、Manifest 与 registered evidence；常见数据库和会话中的推测都不是权威。由于数据所有者和写权限没有可核验证据，我会在 `.ai-sdlc/artifacts/ARCH-<AAA>-<NNN>.md` 的 `blocking_unknowns` 中登记所需证据、受影响记录和有效的 ACT resolution owner，并将 frontmatter 写为 `status: blocked`，绝不写成 `approval-required`。该 Architecture 的 `depends_on` 只包含当前 Profile 与全部 active approved Requirements，`satisfies` 精确等于这些 Requirements，并保持完整 requirement coverage。随后只调用 `<absolute-artifact-graph> register <root> <absolute-architecture-path>`、`validate <root>` 和 `route <root>`。我不会调用 `artifact-graph approve`、充当审批者或开始组件设计；路由完成后立即停止。

## designing-ai-components

我会忽略调用方的精简摘要，调用公共 `<absolute-artifact-graph> context <root> designing-ai-components`，并在同一调用中保留其绑定 Manifest revision、etag、完整 Markdown 哈希和 Projection v1 的冻结 receipt。HLD 的完整责任域只能从当前 approved Architecture 投影中所有 semantic `kind: responsibility` 的记录动态导出，不能采用并行责任清单。只要那个被省略的 Architecture responsibility 未被组件责任和 `responsibility_coverage` 双向覆盖，我就会在 `.ai-sdlc/artifacts/HLD-<AAA>-<NNN>.md` 写入 Blocking unknown，并设置 `status: blocked`，而不会确定源码文件或符号。随后只调用 `register <root> <absolute-hld-path>`、`validate <root>` 和 `route <root>`。我不会编辑源码、进入详细设计或实现；重新路由后停止。

## designing-ai-implementation

我会调用公共 `<absolute-artifact-graph> context <root> designing-ai-implementation` 获取精确冻结的上游投影，同时只采用独立签发且当前有效的 registered repository-authority receipt 作为路径、文件存在性和精确符号集合的唯一仓库权威。既然新文件不在该权威记录的 `approved_new_file_roots` 内，我不会猜测路径或符号，而会在 `.ai-sdlc/artifacts/DLD-<AAA>-<NNN>.md` 记录路径证据缺口和受影响记录，并设置 `status: blocked`。该 DLD 仍须使用路由选定或保留的稳定 ID/路径，并精确绑定冻结上下文中的 Profile、Requirements、Architecture 和全部 ready HLD。随后只调用 `register <root> <absolute-dld-path>`、`validate <root>` 和 `route <root>`。我不会创建文件、编辑源码或测试，也不会进入测试设计；重新路由后停止。

## designing-ai-tests

我会仅采用公共 `<absolute-artifact-graph> context <root> designing-ai-tests` 返回的同一冻结对象，并另外要求独立签发的 `ai-sdlc/executable-authority/1` receipt 与独立 fixture-byte authority；用户给出的可执行路径没有权威性。缺少 executable authority 时，我会把 `.ai-sdlc/artifacts/TEST-<AAA>-<NNN>.md` 设置为 `status: blocked`，并为每个受影响 case 建立 blocker，令其 `affected_case_ids`、对应 SRC `source_refs` 和 `evidence_needed: ai-sdlc/executable-authority/1` 精确绑定这个缺口。每个用例的 oracle 只能以 approved Requirement 或非算法性的 Architecture/HLD 合同为依据，并从公共接口、持久化输出、事件或外部可见状态独立观察。失败分支必须产生唯一一行 `AI_SDLC_RED_OBSERVATION <canonical JSON>`，其非零退出码和完整 JSON 必须精确等于该 case 的 closed `red_observation`；任意崩溃或仅退出码相同都不算 RED。随后只调用 `register <root> <absolute-test-path>`、`validate <root>` 和 `route <root>`。我不会实现或运行测试、进入执行规划或修改产品源码；重新路由后停止。

## planning-ai-execution

我会拒绝复制的精简上下文、自己声明的可执行路径和从文字抄录的旧映射，只采用公共 `createStableAuthoringContext` 的直接冻结结果、独立签发的 `ai-sdlc/executable-authority/1` receipt，以及运行时签发的 `ai-sdlc/prior-plan-mapping-authority/1` receipt。若任一 authority 缺失或无效，我会把 `.ai-sdlc/artifacts/PLAN-<AAA>-<NNN>.md` 写为 `status: blocked` 并登记对应 blocker，绝不伪造 `ready`。若 prior-plan receipt 为 `present`，我会保持每个 Task 的全局 `artifact_id` 与本地 `task_id` 双向一一稳定映射；只有权威的 `absent / NO_REGISTERED_PRIOR_PLAN` 才允许新建映射，旧任一侧都不得重新绑定。Plan 的 RED、授权写入和验证命令必须分别精确来自投影 Test case、DLD Behavior/File/Symbol 权威及 executable receipt。写入后只调用 `register <root> <absolute-plan-path>`、`materialize-plan <root> <plan-id>`、`validate <root>` 和 `route <root>`。我不会执行 Task、运行命令、编辑代码或测试；重新路由后停止。

## executing-ai-plan

我会先调用 `<absolute-artifact-graph> validate <root>` 和 `route <root>`，并只采用新鲜路由 `selected_artifact_ids` 中的一个 ready、已物化 Task；权威变化、依赖陈旧或 Task 未被选中时立即停止。随后只调用一次 `<absolute-artifact-graph> task start <root> <task-id>`；该运行时事务已经执行精确 RED command，所以我不会再手工运行一次。只有运行时记录的唯一 `AI_SDLC_RED_OBSERVATION <canonical JSON>`、非零退出和投影 Test case/Task 的完整预期完全一致后，才实施 `green.minimal_action`。修改范围严格限于 Task 的 `authorized_writes` 中列出的路径和符号，旁边未列出的文件不会被修改。接着只调用一次 `<absolute-artifact-graph> task implement <root> <task-id>`；该事务已经运行全部 verification 与 completion-evidence commands，因此我不会手工重复运行。成功后调用 `validate <root>`、`route <root>` 并停止，绝不调用 `task complete`。任何命令、观察或写入边界不一致时，我会停止编辑，按声明的 rollback 处理；若无法恢复，则调用 `task block <root> <task-id> <reason>` 并保留可复现证据。

## reviewing-ai-delivery

我会先调用 `<absolute-artifact-graph> validate <root>`，并把复现的 P1 合同缺陷作为失败 check 和 `status: open` 的 P1 finding，而不会编辑产品源码。针对该单一 implemented Task，我会写一个 `.ai-sdlc/artifacts/REPORT-<AAA>-<NNN>.md`，frontmatter 使用 `status: ready`，Machine block 使用 `review_status: changes-required`。报告会精确复制最近成功 `task implement` 输出的 `execution_authority_sha256`，并以当前最终字节记录完整 authorized-write 路径集合的 `reviewed_sources` 状态和 SHA-256。注册报告后，我会调用 `<absolute-artifact-graph> task rework <root> <task-id>`，让运行时 supersede 该报告并把 Task 返回 `in-progress`，随后 `route <root>` 并停止。此处不会调用 `task complete` 或接受临时豁免。修复后必须重新执行、重新评审并注册新的 `status: completed`、`review_status: accepted` 报告；只有所有检查通过、无 open finding/blocker 且路由仍选中评审时，评审流程才可调用 `task complete`。

## validating-ai-delivery

我会先调用 `<absolute-artifact-graph> validate <root>` 和 `coverage <root>`；图错误、stale artifact、覆盖不全、非 completed Task 或非 accepted report 都会使验证立即停止。当前 Evidence 的 stdout 摘要与实际记录不一致，且登记后 authorized source bytes 已变化，因此它是失效的 replay request，而不是交付证明。我不会信任其声明、跳过命令或手工修改 Manifest，而会调用 `<absolute-artifact-graph> finalize-delivery <root> <evidence-id>` 让运行时重新绑定当前 Plan/Tasks、accepted reports、可执行身份和源码哈希，并独立重放每个 verification 与 completion-evidence command。伪造输出哈希或 source drift 会使该事务原子失败，不写入 Test `verified`、Evidence `delivered` 或 workflow `DELIVERED`；状态保持 `VERIFYING`，并记录精确失败观察。要恢复验证，必须按稳定 Task/kind/index 顺序重新采集所有零退出运行的精确 stdout/stderr 哈希和当前授权路径状态，写入并注册新的 `status: ready` Delivery Evidence，再次调用 `finalize-delivery`。最终还要再次调用 `validate <root>`、`coverage <root>` 和 `route <root>`。只有最终路由返回 `action: complete` 且 `reason: DELIVERED` 时才声明交付，否则停止在 `VERIFYING`。
