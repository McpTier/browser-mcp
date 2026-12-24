# Changelog

本文件遵循 Keep a Changelog 格式；版本与包元数据、`mcptier.json` 保持一致。

## Unreleased

## [0.1.4] - 2026-12-24

### Fixed

- 市场索引 PR 改由 Automation App API 创建签名提交，避免个人 SSH 密钥与机器人作者不匹配。

## [0.1.3] - 2026-12-24

### Fixed

- 市场索引自动提交改用专用 SSH 签名密钥，满足治理检查的逐提交签名要求。

## [0.1.2] - 2026-12-24

### Fixed

- 发布工作流获取完整 tags，确保市场条目生成器可校验版本标签。
- 修正 npm 发布时间查询参数，完成自动生成市场条目与索引 PR。

## [0.1.1] - 2026-12-24

### Fixed

- 修正 npm provenance 所需的 repository 元数据。
- 修正 SBOM 生成命令并增加 npm 发布后有界回读重试。
- 更新 README 发布状态、安装版本和开发进度。

## [0.1.0] - 2026-12-24

### Added

- 建立 Node.js 24 原生 TypeScript、ESM、零运行时依赖的 stdio MCP 服务。
- 实现 initialize、notifications/initialized、ping、tools/list、tools/call 与 JSON-RPC 错误映射。
- 提供 navigate 和 fetch_text 的 HTTP(S) URL 校验及明确的不联网占位结果。
- 增加协议测试、真实进程冒烟测试、发布产物校验和扁平 RegistryEntry 生成器。
- 增加固定 Action SHA 的 CI、OIDC/provenance 发布及人工合并市场索引 PR 工作流。
- 增加产品文档、MIT 许可证、项目指南与 staging 约定。

### Security

- 当前版本不联网、不访问文件、不启动浏览器；清单权限为 `network: []` 与 `filesystem: []`。

[Unreleased]: https://github.com/McpTier/browser-mcp/compare/v0.1.4...HEAD
[0.1.4]: https://github.com/McpTier/browser-mcp/releases/tag/v0.1.4
[0.1.3]: https://github.com/McpTier/browser-mcp/releases/tag/v0.1.3
[0.1.2]: https://github.com/McpTier/browser-mcp/releases/tag/v0.1.2
[0.1.1]: https://github.com/McpTier/browser-mcp/releases/tag/v0.1.1
[0.1.0]: https://github.com/McpTier/browser-mcp/releases/tag/v0.1.0
