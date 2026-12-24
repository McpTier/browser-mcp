# 项目指南（McpTier/browser-mcp）

本文件由本仓自由维护，不受 `McpTier/mcptier-gov` 自动覆盖。组织级治理基线与只读边界见 [AGENTS.md](AGENTS.md)（禁止直接修改受管文件）。

## 项目定位

本仓是 McpTier 首个 MCP 产品仓和可复用发布模板。npm 包名固定为 `@mcptier/browser-mcp`；非作用域 `browser-mcp` 已被第三方占用。0.1.4 只实现协议占位能力，不进行真实浏览器自动化或联网。

## 架构与目录

- `src/index.ts`：源码可执行入口，逐行读取 stdin；stdout 只写单行 JSON-RPC，异常写 stderr 并非零退出；发布包由构建生成 `dist/index.js` 作为 bin。
- `src/server.ts`：协议常量、工具定义和纯函数消息处理器，不依赖 Node 网络或文件 API。
- `test/server.test.mjs`：Node 内置测试运行器执行的协议、参数、通知和非法输入用例。
- `scripts/smoke-test.mjs`：真实 spawn `node src/index.ts` 的 15 秒超时集成测试。
- `scripts/validate-release.mjs`：版本、lockfile、安装脚本、README/CHANGELOG、tarball 归档与 bin 权限、离线安装和包内入口冒烟门禁。
- `scripts/build-registry-entry.mjs`：从 package、manifest、npm 精确版本、git 提交和 manifest 原始字节生成扁平市场条目。
- `mcptier.json`：上架产物唯一事实来源；任何版本或权限变化必须同步文档和测试。
- `.github/workflows/`：固定 Action SHA 的 CI、发布和索引 PR 模板。
- `staging/`：Issue 临时材料，仅 `README.md` 可提交。

## 技术约定

- Node.js 24 原生 TypeScript，仅使用可擦除语法；ESM 导入使用 `.ts` 扩展名；构建为 `dist/*.js` 后打包，零运行时依赖。
- stdio JSON-RPC 每行一个 JSON，协议版本 `2025-06-18`；不得在 stdout 输出日志。
- 工具仅接受 HTTP(S) URL；占位返回必须明确“占位实现、未真实联网”。
- 0.1.4 的 manifest 权限为 `network: []`、`filesystem: []`，`requiredEnv: []`；真实联网必须另行评审并递增版本。
- 禁止 `preinstall`、`install`、`postinstall` 等安装期脚本；依赖必须锁定。

## 命令与验收

```sh
npm ci --ignore-scripts --no-audit
npm run build
npm run typecheck
npm test
npm run smoke
npm run validate:release
```

`npm start` 手动启动 stdio 服务；`npm run build:registry-entry` 仅在对应版本已发布且工作树标签核验完成后运行，会从 `--source-root`（或 `SOURCE_ROOT`，默认当前目录）读取 package、manifest 和 git/npm 元数据，默认向 stdout 输出 JSON，可用 `--output`（或 `REGISTRY_OUTPUT`/`OUTPUT`）写入文件；相对输出路径按调用目录解析。

新增功能必须先写最小失败用例，再实现并运行上述全量检查。同一验收条件连续两轮失败时停止重复修改，独立复现并处理根因。

## 发布加严规则

- 不使用长期 npm token；发布 job 仅授予 `contents: read` 和 `id-token: write`，使用 `npm-publish` environment 审批及 `--provenance`。
- 所有 Actions 固定完整 40 位 SHA。发布前验证 `v<version>` 标签指向当前提交，禁止覆盖已发布版本。
- 市场 PR 必须记录不可变 manifest URL、原始字节 SHA-256、npm SRI、完整 git commit，并使用 `Closes McpTier/browser-mcp#<issue>`。
- `MARKET_PR_TOKEN` 仅授予市场仓 `contents`/`pull_requests` 写权限；工作流不得自动合并。所有者审核必需检查后人工 Squash 合并。
- 0.1.0 至 0.1.3 已发布并创建 GitHub Release，0.1.3 已通过 Automation App 签名提交合并市场索引；0.1.4 固化自动签名发布流程，未做真实客户端联调。
