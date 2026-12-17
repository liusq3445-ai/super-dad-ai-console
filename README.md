# 超级奶爸AI · 运营监控台（super-dad-ai-console）

一个**直连真实系统**的企业级运营监控台 + 家长端 App 真实模拟器，不再有任何固定演示脚本或内存 Mock 数据：

- **左侧**：真实接入引导 —— 真实系统健康状态（FastAPI / PostgreSQL / LLM / 意图模型 / RAG / Checkpoint / 调度器）、真实场景一键 prompt、由数据库聚合字段对比得出的「实时数据变化」、刷新与重置控制台入口
- **中间**：运营监控台 —— 数据全部由监控台服务端（Express）直连 PostgreSQL `superdad` 库实时聚合，按 2.5s 轮询 + SSE 推送变化：总览 KPI / 趋势、告警中心（从真实业务数据派生）、数据库表行数（`data` 视图）、用户/宝宝档案、任务（日报生成 / 确认门挂起）、Agent 调用链路、日志事件流、角色权限与审计
- **右侧**：家长端 App 模拟器 —— 真正可用的「超级奶爸AI」家长端：自由 AI 对话（SSE 流式 + 节点轨迹）、记一笔/删记录、查看今日汇总、疫苗计划与接种登记（触发确认门）、生成并阅读日报/周报、宝宝档案切换/新增/删除；所有操作经监控台 `/real` 反代到真实 FastAPI 后端并落库，左侧「实时数据变化」与监控台随之刷新

技术栈：**Vue 3 + Vite + Tailwind CSS 4 + ECharts + Express 5 + pg + SSE**。

---

## 架构

```
┌───────────────────────────── 浏览器 ─────────────────────────────┐
│  左侧：真实接入引导    中间：运营监控台（Vue）    右侧：家长端 App │
└──────────┬──────────────────────┬───────────────────────┬────────┘
           │ /api/* (JSON+SSE)    │                       │ /real/* (HTTP+SSE 透传)
           ▼                      ▼                       ▼
   ┌─────────────────────────────────────────────────────────────┐
   │  super-dad-ai-console  BFF（server/index.mjs，端口 8787）    │
   │  · 直连 PostgreSQL（虚拟机/本机，库名 superdad）聚合同步监控数据    │
   │  · console_alert_states / console_audits 两张控制台覆盖表    │
   │  · RBAC 权限校验 + 写审计                                    │
   │  · /real 反向代理 → 真实 FastAPI（流式透传、写请求鉴权）      │
   └───────────────┬──────────────────────────────┬───────────────┘
                   ▼                              ▼
       PostgreSQL superdad              FastAPI super-dad-ai（127.0.0.1:8001）
       （业务表 + 控制台覆盖表）          LangGraph + DeepSeek + BERT ONNX 意图
                                         + Milvus RAG（superdad_kb）
```

> 真实后端 `E:\Show-demo\super-dad-ai\backend` 未做任何改动，监控台只是它的「真实消费者」。

---

## 快速开始

### 1. 前置：启动真实后端（依赖虚拟机上的 PostgreSQL / Milvus）

确认 PostgreSQL（地址见 `.env` 的 `REAL_DB_HOST`）已开机且 `5432`（PostgreSQL）与 `19530`（Milvus）可达。

```bat
cd /d <super-dad-ai 仓库>\backend
set PYTHONPATH=.
.venv\Scripts\python.exe run.py 8001
```

浏览器访问 `http://127.0.0.1:8001/api/health` 应返回 `db.ok=true, llm.ok=true, intent.ready=true, rag.milvus_ok=true`。

### 2. 一键启动（推荐）

虚拟机开机后，直接双击监控台目录下的 **`start-demo.bat`**（或在终端执行 `npm run demo`）：

1. 检查真实后端 `127.0.0.1:8001`：未运行则自动在新窗口执行后端 `scripts/start.py 8001 --no-browser`，并等待 `/api/health` 就绪（约 10~30 秒，自动检查 PostgreSQL / LLM / 意图模型 / RAG）；
2. 检查监控台 `127.0.0.1:8787`：未运行则自动启动（首次会补 `npm install` / `npm run build`）；
3. 自动打开浏览器 `http://127.0.0.1:8787`；当前窗口保留监控台日志，Ctrl+C 停止监控台。

> 默认监听 `0.0.0.0`，启动日志会列出所有网卡地址。**局域网内其他设备直接访问 `http://<本机局域网IP>:8787` 即可**；前端接口与真实代理全部是同源相对路径 `/api`、`/real`，无需额外配置。若其他设备打不开，请在 Windows 防火墙放行入站 TCP 8787（或允许 `node.exe`），并确认对方与本机在同一网段；只想本机访问时加 `--host=127.0.0.1`。

```bat
start-demo.bat                 :: 一键启动（后端 + 监控台 + 浏览器）
start-demo.bat --no-browser    :: 不自动打开浏览器
start-demo.bat --port=8788 --backend-port=8002   :: 换端口
stop-demo.bat                  :: 一键停止 8787 与 8001 的监听进程
```

脚本内部实现为 `scripts/start-demo.mjs` / `scripts/stop-demo.mjs`（也可以 `npm run demo` / `npm run stop`）。若真实后端不在默认路径 `..\super-dad-ai\backend`，在 `.env` 中设置 `BACKEND_DIR`（或启动前设置同名环境变量）。

> 真实后端仓库根目录的 `start.bat` 也已调整为优先委托给本脚本：双击它同样会拉起后端（8001）+ 监控台（8787）+ 浏览器；若 Node.js 或监控台目录不存在，则自动回退为只启动后端。默认按同级目录 `..\super-dad-ai-console` 查找监控台，可用环境变量 `SUPER_DAD_CONSOLE` 覆盖（或在本机 `start.local.bat` 中设置，该文件已被 git 忽略）。

### 3. 手动启动（可选）

环境要求：Node.js 20.19+（本项目在 Node 22 上验证），npm。

```bash
cd super-dad-ai-console
npm install        # 首次

# 开发模式：同时启动 BFF（8787）与 Vite（5173，/api 与 /real 代理到 8787）
npm run dev
# 打开 http://localhost:5173

# 生产模式：构建前端 + 单端口托管（静态资源、/api、/real 同一端口 8787）
npm run build
npm run serve
# 打开 http://127.0.0.1:8787

# 或者一步到位
npm start
```

### 环境变量

> 复制 `.env.example` 为项目根目录 `.env` 并填写真实值（`.env` 已被 `.gitignore` 忽略）。
> `server/config.mjs` 与 `scripts/start-demo.mjs` 启动时会自动读取 `.env`；Vite 会自动读取其中的 `VITE_*` 变量。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` / `API_PORT` | `8787` | 监控台 BFF 端口 |
| `HOST` | `0.0.0.0` | 监听地址；默认允许局域网访问（如 `http://<局域网IP>:8787`），`HOST=127.0.0.1` 或 `start-demo.bat --host=127.0.0.1` 可限制仅本机 |
| `REAL_API` | `http://127.0.0.1:8001` | 真实 FastAPI 后端地址 |
| `REAL_DB_HOST` / `REAL_DB_PORT` / `REAL_DB_NAME` / `REAL_DB_USER` / `REAL_DB_PASSWORD` | `127.0.0.1` / `5432` / `superdad` / `insurance` / **必填（无默认）** | 监控台直连的 PostgreSQL |
| `DEMO_USER` / `DEMO_PASS` | `demo` / `demo123` | 监控台代家长端/运营动作登录真实后端的 seed 账号 |
| `VITE_REAL_USER` / `VITE_REAL_PASS` | `demo` / `demo123` | 前端直登家长端使用的账号密码（构建时注入） |
| `BACKEND_DIR` | `..\super-dad-ai\backend` | 一键启动脚本查找真实后端的目录 |

---

## 家长端能做什么（全部真实落库）

右侧手机模拟器没有固定剧本，底部 5 个 Tab：

| Tab | 能力 | 对应真实接口 |
| --- | --- | --- |
| 首页 | 宝宝主卡（今日奶量/睡眠/最高体温/记录数，来自 `GET /api/records/today`）、下一针疫苗、今日照护时间线、最近报告 | `GET /api/babies`、`/api/records/today`、`/api/babies/{id}/vaccines`、`/api/reports` |
| 对话 | 自由对话，SSE 流式展示 LangGraph 节点轨迹（意图分类→预检→规划→工具执行→反思→回复/确认）；确认门挂起时出现「确认执行 / 取消」；支持清空当前宝宝对话与 LangGraph 记忆 | `POST /api/chat/stream`、`GET /api/chat/state`、`GET /api/chat/history`、`DELETE /api/chat/history` |
| 记录 | 今日汇总；「记一笔」表单（喂养/睡眠/体温/生长/尿布/其他，字段随类型切换）；按天分组列表；删除记录 | `GET /api/records`、`POST /api/records`、`DELETE /api/records/{id}` |
| 疫苗 | 待接种/已逾期/已接种统计；点「去登记」自动发「XXX第N剂已经打了」触发确认门，确认后才写 `vaccine_plan` | `GET /api/babies/{id}/vaccines` + 对话确认门 |
| 报告 | 一键生成今日日报 / 本周周报（真实 LLM 叙述 + SQL 聚合指标）；查看报告指标格、规则 flags 与正文 | `POST /api/reports/generate`、`GET /api/reports` |

手机头部可打开「宝宝档案」sheet：切换宝宝、查看年龄/胎龄、删除宝宝（级联），以及「添加宝宝」（自动生成疫苗计划并切换）。

### 可以直接对 AI 说的真实示例

- `今天上午十点喂了 150ml 奶` —— 写入 `care_records`，左侧「今日照护记录 / 今日奶量」变化
- `刚量了身高 67.5 厘米，体重 7.8 公斤，发育怎么样` —— 调用 `compute_growth_percentile`（WHO 参考表），数值不走 LLM
- `六个月宝宝能吃什么辅食` —— Milvus 混合检索 + 月龄过滤的 RAG 问答
- `宝宝刚才量了体温 38.9℃，有点烫` —— 写入体温并派生高热告警 `FEV-<记录id>`
- `乙脑减毒活疫苗第1剂已经打了` —— 写操作挂起在 Postgres checkpoint（`awaiting_confirm`），在手机点「确认执行」或回复「确认」后才落库；「取消」则不写
- `帮我生成今天的日报` —— SQL 聚合 + 规则判定 + LLM 生成，幂等写入 `daily_reports`

左侧「真实场景」卡片也提供上述 6 个场景的一键发送。

---

## 监控台视图

| 视图 | 内容 |
| --- | --- |
| 总览 `overview` | 6 个真实 KPI（今日活跃宝宝/今日照护记录/今日 AI 对话/疫苗完成率/待确认动作/待处理告警）、24h·7d·30d 趋势、真实意图分布、最新风险告警、真实服务健康、最近写入事件 |
| 告警 `alerts` | 由真实业务规则派生的告警：`FEV-<记录id>` 体温异常（≥37.5 WARN / ≥38.5 critical）、`VAX-B<宝宝id>` 疫苗逾期、`PND-<消息id>` 确认门挂起、`CLR-<消息id>` 意图 fallback 待澄清、`SYS-*` 依赖异常；支持确认处理 / 关闭告警（处置状态存 `console_alert_states`） |
| 数据 `db` | PostgreSQL 库大小与 13 张表实时行数（业务表 + `checkpoints` 等 + 控制台覆盖表）、真实服务接入信息、`kb_docs` 知识库文档、重建知识库索引（`POST /api/kb/reindex` → 真实 `/api/admin/reindex`） |
| 用户 `users` | 从 `users + babies + care_records + chat_messages + vaccine_plan` 聚合的宝宝/家庭档案：活跃/沉默/风险状态、今日记录/对话、疫苗完成与逾期、近 7 天发热；无 `user.contact` 权限时账号脱敏为 `d***o` |
| 任务 `tasks` | `daily_reports` → `RPT-<id>`（日报/周报生成）；`chat_messages` 中挂起的确认门 → `CFM-<消息id>`（仅当前等待中的最新消息为「等待确认」）；报告任务可「重新生成」（真实调用 `/api/reports/generate`） |
| Agent `agent` | 真实对话轮次、BERT 意图占比、工具调用（`meta.tools`）、确认门累计拦截与挂起、知识库文档数、Checkpoint 线程数、编排节点调用次数（`meta.trace`）、最近真实调用链路 |
| 日志 `logs` | 由 `care_records / chat_messages / daily_reports / vaccine_plan.completed_at` + 控制台日志拼装的统一事件流，SSE 实时追加 |
| 权限 `access` | 4 角色 × 7 权限矩阵、角色切换、操作审计日志（`console_audits`，含越权尝试 `denied`） |

### 角色与权限

| 权限点 | 说明 | admin | ops | support | viewer |
| --- | --- | :-: | :-: | :-: | :-: |
| `alert.ack` | 确认告警 | ✓ | ✓ | ✓ | |
| `alert.resolve` | 关闭告警 | ✓ | ✓ | | |
| `task.retry` | 重新生成报告 | ✓ | ✓ | | |
| `kb.reindex` | 重建知识库索引 | ✓ | ✓ | | |
| `phone.operate` | 操作家长端（`/real` 写请求） | ✓ | ✓ | ✓ | |
| `user.contact` | 查看完整账号 | ✓ | ✓ | ✓ | |
| `audit.view` | 查看审计日志 | ✓ | ✓ | | |

- 角色视角通过 `x-role` 请求头传给 BFF；无权限时返回 403 并写入一条 `denied` 审计。
- 若绕过前端直接对 `/real` 发写请求，BFF 代理层同样按 `phone.operate` 拦截，记入审计并推送到「权限」视图。
- 只读分析（viewer）下手机端仍可浏览真实数据，但对话与写入按钮禁用并显示只读提示。

左侧底部「重置控制台」只清空 `console_alert_states` 与 `console_audits`（控制台自身状态），**不会**改动真实业务数据。

---

## 接口清单（监控台 BFF `:8787`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | `{ok, db, realApi, checkedAt}` |
| GET | `/api/bootstrap` | 首屏快照：kpis / series / intents / agent / alerts / tasks / logs / system / activities / meta |
| GET | `/api/stream?role=` | SSE：`hello / kpis / series / intents / agent / system / alerts_sync / tasks_sync / alert / task / log / activity / audit / reset` |
| GET | `/api/users` | 宝宝/家庭档案（按 `user.contact` 脱敏），`?role=` 或 `x-role` |
| GET | `/api/db` | 数据库概览（表行数、库大小、kb_docs） |
| GET | `/api/audits` | 审计日志（需 `audit.view`） |
| POST | `/api/alerts/:id/ack` | 确认告警（需 `alert.ack`） |
| POST | `/api/alerts/:id/resolve` | 关闭告警（需 `alert.resolve`） |
| POST | `/api/tasks/:id/regenerate` | 重新生成报告（需 `task.retry`，仅 `report` 任务） |
| POST | `/api/kb/reindex` | 重建知识库索引（需 `kb.reindex`） |
| POST | `/api/roles/switch` | 角色切换审计 |
| POST | `/api/admin/reset` | 清空控制台覆盖表与内存日志 |
| ANY | `/real/*` | 反向代理到真实 FastAPI（登录、宝宝、记录、对话 SSE、疫苗、报告、知识库等） |

---

## 自动化验证

两个脚本均通过无头 Chrome / 真实 HTTP 直测，需要真实后端（8001）与监控台（8787）在运行：

```bash
# 真实链路直测（21 项断言：登录、对话、确认门挂起/确认、记录增删、报告生成、RBAC 越权、审计、任务重生成）
node shots/real-test.mjs

# UI 走查（CDP 驱动真实页面：家长端 5 个 Tab、宝宝 sheet、只读角色、8 个监控视图、告警处置；输出 shots/real-*.png）
node shots/real-ui.mjs
# 只重拍界面不发送对话：SKIP_CHAT=1 node shots/real-ui.mjs
```

`shots/real-*.png` 为真实数据渲染的界面截图。

---

## 目录结构

```
super-dad-ai-console/
├─ server/
│  ├─ index.mjs     # BFF：Express 5、SSE、轮询调度、RBAC、审计、/real 反代
│  ├─ realdb.mjs    # 直连 PostgreSQL：快照聚合、告警/任务/日志派生、覆盖表读写
│  ├─ perms.mjs     # 角色与权限定义
│  └─ config.mjs    # 真实后端/数据库连接配置（可 env 覆盖）
├─ src/
│  ├─ App.vue       # 三栏布局（引导 / 监控台 / 家长端）
│  ├─ lib/
│  │  ├─ store.js       # 监控台状态 + SSE 订阅
│  │  ├─ realStore.js   # 家长端真实 App 状态（/real 接口 + 手动解析 SSE）
│  │  ├─ roles.js       # 前端角色/权限展示
│  │  ├─ api.js / format.js
│  ├─ components/
│  │  ├─ layout/    # DemoGuide / ConsoleRail / ConsoleToolbar / AppHeader
│  │  ├─ views/     # Overview / Alerts / Database / Users / Tasks / Agent / Logs / Access
│  │  └─ phone/     # PhoneStage + PhoneRealHome / Chat / Records / Vaccines / Reports
├─ start-demo.bat / stop-demo.bat   # 一键启动 / 停止
├─ scripts/         # start-demo.mjs（后端+监控台+浏览器）、stop-demo.mjs
├─ shots/           # 真实链路测试、UI 走查脚本与截图
└─ vite.config.js
```
