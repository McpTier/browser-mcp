import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {parseArgs} from 'node:util'

const {values} = parseArgs({
  options: {
    'source-root': {type: 'string'},
    'market-root': {type: 'string'},
    'key-file': {type: 'string'}
  },
  strict: true
})
const sourceRoot = resolve(values['source-root'] ?? process.cwd())
const marketRoot = resolve(values['market-root'] ?? join(sourceRoot, '..', 'mcptier-market.git'))
const keyFile = values['key-file'] ?? process.env.MARKET_AUTOMATION_KEY_FILE
const appId = process.env.MARKET_AUTOMATION_APP_ID
const installationId = process.env.MARKET_AUTOMATION_INSTALLATION_ID
const repositoryId = process.env.MARKET_REPOSITORY_ID
const version = process.env.VERSION
const issueNumber = process.env.ISSUE_NUMBER
const runId = process.env.GITHUB_RUN_ID
const repository = 'McpTier/mcptier-market'

if (!keyFile || !appId || !installationId || !repositoryId || !version || !issueNumber || !runId) {
  throw new Error('缺少市场 Automation App、版本、Issue 或 Run 参数')
}
if (!/^[1-9][0-9]*$/.test(issueNumber)) throw new Error('ISSUE_NUMBER 无效')

const pem = readFileSync(keyFile, 'utf8')
const der = pem.replace(/-----[\w ]+-----|\s/g, '')
const algorithm = {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}
const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(der), c => c.charCodeAt(0)), algorithm, false, ['sign'])
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
const now = Math.floor(Date.now() / 1000)
const unsigned = encode({alg: 'RS256', typ: 'JWT'}) + '.' + encode({iss: appId, iat: now - 60, exp: now + 480})
const signature = await crypto.subtle.sign(algorithm, key, new TextEncoder().encode(unsigned))
const jwt = unsigned + '.' + Buffer.from(signature).toString('base64url')
const appHeaders = {
  Authorization: `Bearer ${jwt}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'McpTier-Market-Publisher',
  'Content-Type': 'application/json'
}

async function request(path, init = {}) {
  const response = await fetch(`https://api.github.com${path}`, {...init, headers: {...appHeaders, ...init.headers}})
  if (!response.ok) throw new Error(`GitHub API ${init.method ?? 'GET'} ${path} 失败: ${response.status}`)
  return response.status === 204 ? null : response.json()
}

const installation = await request(`/app/installations/${installationId}/access_tokens`, {
  method: 'POST',
  body: JSON.stringify({repository_ids: [Number(repositoryId)], permissions: {contents: 'write', pull_requests: 'write', metadata: 'read'}})
})
const token = installation.token
if (!token) throw new Error('Automation App 未返回 installation token')
const headers = {...appHeaders, Authorization: `Bearer ${token}`}
const api = (path, init = {}) => request(path, {...init, headers: {...headers, ...init.headers}})

const ref = await api(`/repos/${repository}/git/ref/heads/main`)
const baseCommit = await api(`/repos/${repository}/git/commits/${ref.object.sha}`)
const files = [
  ['registry/browser-mcp.json', readFileSync(join(marketRoot, 'registry/browser-mcp.json'))],
  ['registry/index.json', readFileSync(join(marketRoot, 'registry/index.json'))]
]
const treeEntries = []
for (const [path, content] of files) {
  const blob = await api(`/repos/${repository}/git/blobs`, {
    method: 'POST',
    body: JSON.stringify({content: content.toString('base64'), encoding: 'base64'})
  })
  treeEntries.push({path, mode: '100644', type: 'blob', sha: blob.sha})
}
const tree = await api(`/repos/${repository}/git/trees`, {
  method: 'POST',
  body: JSON.stringify({base_tree: baseCommit.tree.sha, tree: treeEntries})
})
if (tree.sha === baseCommit.tree.sha) {
  console.log('市场索引无变更，不创建 PR')
  process.exit(0)
}
const commit = await api(`/repos/${repository}/git/commits`, {
  method: 'POST',
  body: JSON.stringify({message: `chore(registry): publish browser-mcp ${version}`, tree: tree.sha, parents: [baseCommit.sha]})
})
const branch = `registry/browser-mcp-${version}-${runId}`
await api(`/repos/${repository}/git/refs`, {
  method: 'POST',
  body: JSON.stringify({ref: `refs/heads/${branch}`, sha: commit.sha})
})
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: sourceRoot, encoding: 'utf8'}).trim()
const manifestBytes = readFileSync(join(sourceRoot, 'mcptier.json'))
const entry = JSON.parse(readFileSync(join(marketRoot, 'registry/browser-mcp.json'), 'utf8'))
const body = [
  `发布 \`@mcptier/browser-mcp@${version}\` 并更新市场索引。`,
  '',
  `- Manifest: https://raw.githubusercontent.com/McpTier/browser-mcp/v${version}/mcptier.json`,
  `- Source commit: ${sourceCommit}`,
  `- Automation commit: ${commit.sha}`,
  `- npm SRI: ${entry.npmIntegrity}`,
  `- Manifest SHA-256: ${createHash('sha256').update(manifestBytes).digest('hex')}`,
  '- 冒烟、SBOM 与 provenance 证据见发布工作流。',
  '- 回滚：人工回退本索引 PR；已发布 npm 版本不得覆盖。',
  '',
  `Closes McpTier/browser-mcp#${issueNumber}`
].join('\n')
const pull = await api(`/repos/${repository}/pulls`, {
  method: 'POST',
  body: JSON.stringify({title: `chore(registry): browser-mcp ${version}`, head: branch, base: 'main', body})
})
console.log(`市场 PR 已创建: ${pull.html_url}`)
