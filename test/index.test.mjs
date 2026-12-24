import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const entry = fileURLToPath(new URL('../src/index.ts', import.meta.url))
const input = [
  '{"jsonrpc":',
  'null',
  '{"jsonrpc":"2.0","method":"tools/call","params":null}',
  '{"jsonrpc":"2.0","id":7,"method":"ping"}',
].join('\n') + '\n'

const result = spawnSync(process.execPath, [entry], { input, encoding: 'utf8', timeout: 15_000 })
assert.equal(result.error, undefined)
assert.equal(result.status, 0, result.stderr)
assert.equal(result.stderr, '')

const replies = result.stdout.trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
assert.equal(replies.length, 3)
assert.equal(replies[0].error.code, -32700)
assert.equal(replies[1].error.code, -32600)
assert.deepEqual(replies[2], { jsonrpc: '2.0', id: 7, result: {} })
