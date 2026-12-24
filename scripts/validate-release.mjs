import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const sourceRoot = fileURLToPath(new URL('../', import.meta.url))
const sourcePath = path => join(sourceRoot, path)
const readJson = path => JSON.parse(readFileSync(sourcePath(path), 'utf8'))
const pkg = readJson('package.json')
const manifest = readJson('mcptier.json')
const lock = readJson('package-lock.json')
const readme = readFileSync(sourcePath('README.md'), 'utf8')
const changelog = readFileSync(sourcePath('CHANGELOG.md'), 'utf8')
const issues = []
const check = (condition, message) => { if (!condition) issues.push(message) }

check(pkg.name === '@mcptier/browser-mcp', 'package name 必须为 @mcptier/browser-mcp')
check(pkg.repository?.type === 'git' && pkg.repository?.url === 'https://github.com/McpTier/browser-mcp', 'repository 元数据必须指向 McpTier/browser-mcp')
check(pkg.version === manifest.metadata.version, 'package 与 manifest 版本不一致')
check(pkg.license === 'MIT' && manifest.metadata.license === 'MIT', '许可证必须为 MIT')
check(pkg.type === 'module' && pkg.engines?.node === '>=24', 'ESM 或 Node 引擎约束不正确')
check(pkg.bin?.['browser-mcp'] === 'dist/index.js', 'bin 入口必须为 dist/index.js')
check(manifest.apiVersion === 'mcptier/v1' && manifest.kind === 'McpServer', 'manifest 类型错误')
check(manifest.metadata.name === 'browser-mcp', 'manifest name 必须为 browser-mcp')
check(manifest.spec.transport === 'stdio' && manifest.spec.command === 'node', 'stdio 启动配置错误')
check(JSON.stringify(manifest.spec.args) === '["src/index.ts"]', 'manifest args 错误')
check(manifest.spec.entry === 'src/index.ts', 'manifest entry 错误')
check(JSON.stringify(manifest.spec.requiredEnv) === '[]', '占位实现不得要求环境变量')
check(JSON.stringify(manifest.spec.permissions) === '{"network":[],"filesystem":[]}', '权限必须为空')
check(manifest.spec.compatibility?.protocolVersion === '2025-06-18', '协议版本错误')
check(JSON.stringify(manifest.spec.compatibility?.clients) === '["minimax-code","claude-code"]', '客户端声明错误')
check(JSON.stringify(manifest.spec.tools?.map(tool => tool.name)) === '["navigate","fetch_text"]', '工具声明错误')
check(lock.name === pkg.name && lock.version === pkg.version && lock.packages?.['']?.version === pkg.version, 'lockfile 根包元数据不一致')
check(!pkg.dependencies || Object.keys(pkg.dependencies).length === 0, '不允许运行时依赖')
for (const name of ['preinstall', 'install', 'postinstall']) {
  check(!Object.hasOwn(pkg.scripts ?? {}, name), `禁止 ${name} 脚本`)
}
for (const heading of ['介绍', '使用说明', '开发进度']) {
  check(new RegExp(`^## ${heading}\\s*$`, 'm').test(readme), `README 缺少完整 ATX 章节 ## ${heading}`)
}
check(readme.includes(pkg.name), 'README 缺少包名')
check(readme.includes(`npx -y ${pkg.name}@${pkg.version}`), 'README 缺少正确版本的安装命令')
check(readme.includes(`**${pkg.version}**`), 'README 缺少当前版本说明')
const unreleased = /^## Unreleased\s*\n\s*?(?=^## )/ms.exec(changelog)?.[0] ?? ''
check(unreleased.includes('## Unreleased') && !/^### /m.test(unreleased), 'Unreleased 必须存在且为空')
const escaped = pkg.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
check(new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}\\s*$`, 'm').test(changelog), 'CHANGELOG 缺少当前版本与日期')

if (issues.length) {
  for (const issue of issues) console.error(`发布校验失败：${issue}`)
  process.exit(1)
}

const temporaryRoot = mkdtempSync(join(tmpdir(), 'mcptier-browser-mcp-release-'))
try {
  execFileSync('npm', ['run', 'build'], { cwd: sourceRoot, encoding: 'utf8', timeout: 120_000 })
  const packed = JSON.parse(execFileSync('npm', [
    'pack', '--ignore-scripts', '--json', '--pack-destination', temporaryRoot,
  ], { cwd: sourceRoot, encoding: 'utf8' }))
  assert.equal(packed.length, 1, 'npm pack 必须只生成一个 tarball')
  const tarball = join(temporaryRoot, packed[0].filename)
  const archiveNames = execFileSync('tar', ['-tf', tarball], { encoding: 'utf8' })
    .trim().split('\n').map(name => name.replace(/^package\//, ''))
  const files = new Set(archiveNames)
  for (const required of [
    'README.md', 'mcptier.json', 'package.json', 'dist/index.js', 'dist/server.js',
    'src/index.ts', 'src/server.ts',
    'CHANGELOG.md', 'LICENSE',
  ]) {
    assert.ok(files.has(required), `npm pack 产物缺少 ${required}`)
  }
  assert.ok(archiveNames.some(name => name.startsWith('src/')), 'npm pack 产物缺少 src 目录')

  const archiveListing = execFileSync('tar', ['-tvf', tarball], { encoding: 'utf8' }).trim().split('\n')
  const binListing = archiveListing.find(line => line.endsWith(' package/dist/index.js'))
  assert.ok(binListing, 'npm pack 产物缺少 bin 条目')
  const binMode = binListing.slice(0, 10)
  assert.ok(binMode[3] === 'x' && binMode[6] === 'x' && binMode[9] === 'x', `bin 条目无可执行权限：${binMode}`)

  const installRoot = join(temporaryRoot, 'install')
  mkdirSync(installRoot)
  execFileSync('npm', [
    'install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', tarball,
  ], { cwd: installRoot, encoding: 'utf8', timeout: 120_000 })

  const installedRoot = join(installRoot, 'node_modules', ...pkg.name.split('/'))
  const installedPackage = JSON.parse(readFileSync(join(installedRoot, 'package.json'), 'utf8'))
  const binEntry = installedPackage.bin?.['browser-mcp']
  assert.equal(typeof binEntry, 'string', '安装后的包缺少 browser-mcp bin')
  const installedEntry = join(installedRoot, binEntry)
  const smokeInput = [
    {
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: {
        protocolVersion: '2025-06-18', capabilities: {},
        clientInfo: { name: 'release-validation', version: pkg.version },
      },
    },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
  ].map(message => JSON.stringify(message)).join('\n') + '\n'
  const smoke = spawnSync(process.execPath, [installedEntry], {
    input: smokeInput, encoding: 'utf8', timeout: 15_000,
  })
  assert.equal(smoke.error, undefined, `包内入口启动失败：${smoke.error?.message ?? ''}`)
  assert.equal(smoke.status, 0, `包内入口冒烟失败：${smoke.stderr}`)
  const replies = smoke.stdout.trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
  assert.equal(replies.length, 2, '包内入口冒烟应只返回 initialize 与 tools/list 两个响应')
  assert.equal(replies[0].id, 1)
  assert.equal(replies[0].result.protocolVersion, '2025-06-18')
  assert.equal(replies[0].result.serverInfo.version, pkg.version)
  assert.equal(replies[1].id, 2)
  assert.deepEqual(replies[1].result.tools.map(tool => tool.name), ['navigate', 'fetch_text'])

  console.log(`发布校验通过：${pkg.name}@${pkg.version}，tarball 归档、bin 权限、离线安装与入口冒烟均通过`)
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true })
}
