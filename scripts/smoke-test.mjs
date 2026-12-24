import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const entry = fileURLToPath(new URL('../src/index.ts', import.meta.url))
const child = spawn(process.execPath, [entry], { stdio: ['pipe', 'pipe', 'pipe'] })
const lines = createInterface({ input: child.stdout })
const pending = []
const buffered = []
let stderr = ''
let failure

child.stderr.setEncoding('utf8')
child.stderr.on('data', chunk => { stderr += chunk })
lines.on('line', line => {
  const waiter = pending.shift()
  if (waiter) waiter.resolve(line)
  else buffered.push(line)
})
child.on('error', error => { failure ??= error })
child.on('exit', (code, signal) => {
  failure ??= new Error(`服务提前退出：code=${code} signal=${signal} stderr=${stderr}`)
  for (const waiter of pending.splice(0)) waiter.reject?.(failure)
})

function nextLine() {
  if (buffered.length) return Promise.resolve(buffered.shift())
  if (failure) return Promise.reject(failure)
  return new Promise((resolve, reject) => pending.push({ resolve, reject }))
}

function send(message) {
  child.stdin.write(`${JSON.stringify(message)}\n`)
}

async function request(id, method, params) {
  send({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) })
  const message = JSON.parse(await nextLine())
  assert.equal(message.jsonrpc, '2.0')
  assert.equal(message.id, id)
  assert.equal(message.error, undefined)
  return message.result
}

const timeout = setTimeout(() => {
  child.kill('SIGKILL')
  failure = new Error('冒烟测试超过 15 秒')
  for (const waiter of pending.splice(0)) waiter.reject?.(failure)
}, 15_000)

try {
  const initialized = await request(1, 'initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '0.1.1' },
  })
  assert.equal(initialized.protocolVersion, '2025-06-18')
  assert.equal(initialized.serverInfo.name, 'browser-mcp')
  assert.equal(initialized.serverInfo.version, '0.1.1')
  assert.ok(initialized.capabilities.tools)

  send({ jsonrpc: '2.0', method: 'notifications/initialized' })
  const listed = await request(2, 'tools/list')
  assert.deepEqual(listed.tools.map(tool => tool.name), ['navigate', 'fetch_text'])
  assert.deepEqual(listed.tools[0].inputSchema.required, ['url'])

  const called = await request(3, 'tools/call', {
    name: 'navigate', arguments: { url: 'https://example.com/' },
  })
  assert.equal(called.isError, false)
  assert.equal(called.content[0].type, 'text')
  assert.match(called.content[0].text, /占位实现/)
  assert.match(called.content[0].text, /未真实联网/)
  assert.match(called.content[0].text, /example\.com/)
  child.stdin.end()
  console.log('冒烟测试通过')
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  clearTimeout(timeout)
  lines.close()
  child.stdin.destroy()
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM')
    const killTimer = setTimeout(() => child.kill('SIGKILL'), 1_000)
    killTimer.unref()
    await once(child, 'exit')
  }
}
