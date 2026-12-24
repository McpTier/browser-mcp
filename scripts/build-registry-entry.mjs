import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const { values } = parseArgs({
  options: {
    'source-root': { type: 'string' },
    output: { type: 'string' },
  },
  strict: true,
})
const sourceRoot = resolve(values['source-root'] ?? process.env.SOURCE_ROOT ?? process.cwd())
const readSource = path => readFileSync(join(sourceRoot, path))
const pkg = JSON.parse(readSource('package.json').toString('utf8'))
const manifestBytes = readSource('mcptier.json')
const manifest = JSON.parse(manifestBytes.toString('utf8'))
const version = pkg.version
if (pkg.name !== `@mcptier/${manifest.metadata.name}` || version !== manifest.metadata.version) {
  throw new Error('package 与 manifest 名称/版本不一致')
}

const gitCommand = (...args) => execFileSync('git', args, {
  cwd: sourceRoot, encoding: 'utf8',
}).trim()
const gitCommit = gitCommand('rev-parse', 'HEAD')
const tagCommit = gitCommand('rev-list', '-n', '1', `v${version}`)
if (tagCommit !== gitCommit) throw new Error(`v${version} 未指向当前提交 ${gitCommit}`)
const gitTag = `v${version}`
const npmPackage = pkg.name
const npmJson = (...specifier) => JSON.parse(execFileSync('npm', ['view', ...specifier, '--json'], {
  cwd: sourceRoot, encoding: 'utf8', timeout: 30_000,
}))
const published = npmJson(`${npmPackage}@${version}`)
if (published.version !== version || !published.dist?.integrity?.startsWith('sha512-')) {
  throw new Error('npm 精确版本或 SRI 完整性元数据无效')
}
if (published.gitHead && published.gitHead !== gitCommit) throw new Error('npm gitHead 与当前提交不一致')
const times = npmJson(npmPackage, 'time')
const publishedAt = times?.[version]
if (typeof publishedAt !== 'string' || !Number.isFinite(Date.parse(publishedAt))) {
  throw new Error('npm 未返回有效的精确版本发布时间')
}

const entry = {
  apiVersion: 'mcptier/v1',
  name: manifest.metadata.name,
  version,
  status: 'published',
  summary: manifest.metadata.description,
  repository: 'McpTier/browser-mcp',
  manifestUrl: `https://raw.githubusercontent.com/McpTier/browser-mcp/${gitTag}/mcptier.json`,
  publishedAt,
  npmPackage,
  npmIntegrity: published.dist.integrity,
  gitTag,
  gitCommit,
  manifestSha256: createHash('sha256').update(manifestBytes).digest('hex'),
  install: { command: 'npx', args: ['-y', `${npmPackage}@${version}`] },
}
const output = `${JSON.stringify(entry, null, 2)}\n`
const destination = values.output ?? process.env.REGISTRY_OUTPUT ?? process.env.OUTPUT
if (destination) writeFileSync(resolve(destination), output)
else process.stdout.write(output)
