import assert from 'node:assert/strict'
import test from 'node:test'
import { handleMessage, PROTOCOL_VERSION, SERVER_INFO, TOOLS } from '../src/server.ts'

const call = (id, name, args) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } })

test('initialize 返回协议、能力和服务信息', () => {
  const reply = handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: PROTOCOL_VERSION } })
  assert.equal(reply.id, 1)
  assert.equal(reply.result.protocolVersion, '2025-06-18')
  assert.deepEqual(reply.result.serverInfo, SERVER_INFO)
  assert.deepEqual(reply.result.capabilities, { tools: { listChanged: false } })
})

test('initialize 缺少协议参数返回 -32602', () => {
  const reply = handleMessage({ jsonrpc: '2.0', id: 'init', method: 'initialize', params: {} })
  assert.equal(reply.error.code, -32602)
})

test('notifications/initialized 不响应', () => {
  assert.equal(handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }), undefined)
  assert.equal(handleMessage({ jsonrpc: '2.0', id: 9, method: 'notifications/initialized' }), undefined)
})

test('ping 返回空结果', () => {
  assert.deepEqual(handleMessage({ jsonrpc: '2.0', id: 2, method: 'ping' }), { jsonrpc: '2.0', id: 2, result: {} })
})

test('tools/list 返回两个工具及 URL schema', () => {
  const reply = handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/list' })
  assert.deepEqual(reply.result.tools, TOOLS)
  assert.deepEqual(reply.result.tools.map(tool => tool.name), ['navigate', 'fetch_text'])
  for (const tool of reply.result.tools) assert.deepEqual(tool.inputSchema.required, ['url'])
})

test('navigate 接受 HTTP(S) 并明确未联网', () => {
  for (const url of ['http://example.com/path', 'https://example.com/']) {
    const reply = handleMessage(call(4, 'navigate', { url }))
    assert.equal(reply.result.isError, false)
    assert.match(reply.result.content[0].text, /占位实现/)
    assert.match(reply.result.content[0].text, /未真实联网/)
    assert.ok(reply.result.content[0].text.includes(new URL(url).origin))
  }
})

test('fetch_text 返回独立占位结果', () => {
  const reply = handleMessage(call(5, 'fetch_text', { url: 'https://example.com/a?b=c' }))
  assert.match(reply.result.content[0].text, /文本抓取占位实现/)
  assert.match(reply.result.content[0].text, /未真实联网/)
})

test('未知工具返回 -32602', () => {
  assert.equal(handleMessage(call(6, 'unknown', { url: 'https://example.com' })).error.code, -32602)
})

test('URL 协议、格式和类型非法均返回 -32602', () => {
  for (const url of ['ftp://example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'not a url', '', null, 42]) {
    assert.equal(handleMessage(call(7, 'navigate', { url })).error.code, -32602, String(url))
  }
})

test('工具参数缺失、数组或额外字段返回 -32602', () => {
  for (const args of [undefined, null, [], 'https://example.com', {}, { url: 'https://example.com', extra: true }]) {
    assert.equal(handleMessage(call(8, 'navigate', args)).error.code, -32602)
  }
  assert.equal(handleMessage({ jsonrpc: '2.0', id: 8, method: 'tools/call', params: {} }).error.code, -32602)
})

test('未知方法返回 -32601，通知不响应', () => {
  assert.equal(handleMessage({ jsonrpc: '2.0', id: 10, method: 'unknown' }).error.code, -32601)
  assert.equal(handleMessage({ jsonrpc: '2.0', method: 'unknown' }), undefined)
})

test('结构非法 Request 返回 -32600', () => {
  for (const message of [
    null, [], 42, 'x', {}, { jsonrpc: '1.0', id: 1, method: 'ping' },
    { jsonrpc: '2.0', id: 1 }, { jsonrpc: '2.0', id: {}, method: 'ping' },
    { jsonrpc: '2.0', id: true, method: 'ping' },
  ]) {
    const reply = handleMessage(message)
    assert.equal(reply.error.code, -32600)
    assert.equal(reply.id, null)
  }
})

test('tools/call 通知即使参数非法也不响应', () => {
  for (const params of [
    undefined, null, [], {}, { name: 'navigate' }, { name: 'unknown', arguments: {} },
    { name: 'navigate', arguments: { url: 'not a url' } },
  ]) {
    const message = { jsonrpc: '2.0', method: 'tools/call', ...(params === undefined ? {} : { params }) }
    assert.equal(handleMessage(message), null)
  }
  assert.equal(handleMessage({ jsonrpc: '2.0', method: 'tools/call', params: { name: 'navigate', arguments: { url: 'https://example.com' } } }), null)
  assert.equal(handleMessage({ jsonrpc: '2.0', method: 'tools/list' }), undefined)
  assert.equal(handleMessage({ jsonrpc: '2.0', method: 'ping' }), undefined)
  assert.equal(handleMessage({ jsonrpc: '2.0', method: 'initialize', params: { protocolVersion: PROTOCOL_VERSION } }), undefined)
})
