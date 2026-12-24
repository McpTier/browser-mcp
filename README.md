# McpTier Browser MCP

## 介绍

`@mcptier/browser-mcp` 是 McpTier 首个 MCP 产品仓与可复用发布模板，源码使用 Node.js 24 原生 TypeScript、ESM 和零运行时依赖，通过 stdio 提供逐行 JSON-RPC 2.0 服务；发布包构建为 `dist/*.js`，确保安装到 `node_modules` 后可直接运行。

当前版本 **0.1.4** 是可执行的协议与发布基线，不是真实浏览器驱动。它提供两个工具：

- `navigate`：校验 HTTP(S) URL，返回页面导航占位结果，不实际联网。
- `fetch_text`：校验 HTTP(S) URL，返回文本抓取占位结果，不实际联网。

非作用域名称 `browser-mcp` 已被第三方占用，本产品只使用 `@mcptier/browser-mcp`。当前清单声明 `network: []`、`filesystem: []`，不需要密钥或其他环境变量。

## 使用说明

### 安装与启动

需要 Node.js 24 或更高版本。运行以下命令启动 stdio 服务（不要向 stdin 混入日志）：

```sh
npx -y @mcptier/browser-mcp@0.1.4
```

该命令由 MCP 客户端启动并持有 stdin/stdout；手动直接运行时没有欢迎语，完成 initialize 握手后才会收到 JSON-RPC 响应。stdout 仅输出协议，错误和未捕获异常写入 stderr。

### MCP 客户端 stdio 配置

Claude Code 等支持 MCP stdio 的客户端可使用如下服务配置（具体配置入口以客户端版本为准）：

```json
{
  "mcpServers": {
    "browser-mcp": {
      "command": "npx",
      "args": ["-y", "@mcptier/browser-mcp@0.1.4"]
    }
  }
}
```

`mcptier.json` 中的等价启动配置为 `command: node`、`args: ["src/index.ts"]`，用于本地源码启动。协议版本为 `2025-06-18`，声明兼容 `minimax-code`、`claude-code`，但尚未完成这两个客户端的真实联调。

### 请求示例

initialize：

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"example","version":"0.1.4"}}}
```

随后发送通知 `{"jsonrpc":"2.0","method":"notifications/initialized"}`，再调用：

```json
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"navigate","arguments":{"url":"https://example.com"}}}
```

返回的文本会明确说明“占位实现、未真实联网”。工具只接受包含 `url` 的对象，URL 协议仅限于 HTTP/HTTPS；未知工具或参数返回 `-32602`，未知方法返回 `-32601`，非法 JSON 返回 `-32700`。

### 本地开发

```sh
npm ci --ignore-scripts --no-audit
npm run build
npm run typecheck
npm test
npm run smoke
npm run validate:release
npm start
```

`npm test` 覆盖协议、参数、通知与非法输入；`npm run smoke` 真实 spawn 源码服务并完成 initialize → tools/list → tools/call navigate；`npm run validate:release` 校验包元数据、lockfile、README 三章节、tarball 内容与 bin 权限，并在临时目录离线安装后启动包内入口完成 initialize → tools/list。

### 信任边界与发布

- 0.1.4 不联网、不读写文件、不执行浏览器命令、不调用子进程，只处理客户端提供的 URL 字符串。
- 输入 URL 仅用于文本回显与格式校验；服务不验证域名信誉，不承诺任何网络或浏览器安全隔离。
- 仅将本服务作为 MCP 客户端信任的本地协议进程运行；不要改为远程 HTTP 服务或移除参数限制后直接暴露。
- 发布通过 `.github/workflows/release.yml`：人工 dispatch、版本标签校验、npm-publish environment 审批、OIDC/provenance、SBOM、npm pack、精确版本回读和市场索引 PR。
- 市场仓 Secret `MARKET_PR_TOKEN` 必须对 `McpTier/mcptier-market` 具有 `contents` 与 `pull_requests` 写权限；工作流只创建或更新 PR，绝不自动合并。所有者人工审核后手动 Squash 合并。
- npm Trusted Publisher 已绑定 workflow 文件名 `release.yml` 与 environment `npm-publish`；发布状态以 npm 精确版本、GitHub Release 和市场索引 PR 的实际结果为准。

### 新建 MCP 仓指引

1. 在目标仓运行 `node /path/to/mcptier-gov.git/scripts/render-managed.mjs /path/to/new-mcp.git <repo-name>`，读取生成的受管 `AGENTS.md`。
2. 保留受管文件原样，项目规范写入 `PROJECT.md`；实验材料放 `staging/<issue>/`，仅 `staging/README.md` 进入 Git。
3. 从本仓复制 `package.json`、`tsconfig.json`、`src/`、`test/`、`scripts/` 与 workflow，修改包名、manifest、服务信息、工具实现和文档，禁止使用非作用域包名。
4. 运行锁定依赖安装、类型检查、测试、真实 stdio 冒烟、发布产物校验；再次渲染受管文件确认零变更。
5. 由所有者建立 Issue、评审 PR 并人工合并；发布时人工核对 tag 指向候选提交，绝不绕过 environment 审批或市场 PR 人工合并。

## 开发进度

### 已验证（本地实现范围）

- 0.1.4 已实现 stdio JSON-RPC initialize、notifications/initialized、ping、tools/list、tools/call 和错误映射。
- 两个工具均进行 HTTP(S) URL 校验并明确返回占位文本，无网络、文件或浏览器操作。
- 已提供 TypeScript 严格类型检查、协议测试、真实进程冒烟测试、发布产物校验、市场条目生成、CI 与发布工作流。
- 验收命令为 `npm ci --ignore-scripts --no-audit`、`npm run typecheck`、`npm test`、`npm run smoke`、`npm run validate:release`；最终结果以对应执行记录为准。

### 发布与验证状态

- 0.1.0、0.1.1 已完成 npm 发布、provenance 验证和 GitHub Release；0.1.1 已合并市场索引。
- 0.1.2 已完成完整发布自动化验证；0.1.3 已通过 Automation App 签名提交并合并市场索引。
- 0.1.4 将 Automation App 市场发布流程固化到工作流，确保后续版本自动生成签名索引 PR。
- npm Trusted Publisher 已为 `Valid`；`npm-publish` Environment 与市场 PR Secret 已配置。
- CycloneDX SBOM、npm 精确版本回读和不可变 manifest 摘要由发布工作流验证；市场是否上架以索引 PR 合并结果为准。

### 待验证与后续计划

- 与 `minimax-code`、`claude-code` 真实客户端联调；验证 Windows/macOS/Linux stdio 生命周期与取消通知。
- 明确浏览器后端选型、进程隔离、资源限制、网络域名策略和文件访问授权，再递增版本增加真实能力。
- 真实联网前必须先修改 manifest 权限、威胁模型和测试，不得将当前占位结果描述为已实现浏览器自动化。
