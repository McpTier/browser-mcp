export const PROTOCOL_VERSION = '2025-06-18'

export const SERVER_INFO = {
  name: 'browser-mcp',
  version: '0.1.3',
} as const

const tool = (name: string, description: string) => ({
  name,
  description,
  inputSchema: {
    type: 'object',
    properties: {
      url: { type: 'string', format: 'uri', description: '完整的 HTTP 或 HTTPS URL。' },
    },
    required: ['url'],
    additionalProperties: false,
  },
})

export const TOOLS = [
  tool('navigate', '导航到 HTTP(S) 页面。占位实现：仅校验 URL，不实际联网。'),
  tool('fetch_text', '抓取 HTTP(S) 页面文本。占位实现：仅校验 URL，不实际联网。'),
] as const

type JsonObject = Record<string, unknown>

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasId(message: JsonObject): boolean {
  return Object.hasOwn(message, 'id')
}

function validId(value: unknown): value is string | number | null {
  return value === null || typeof value === 'string' ||
    (typeof value === 'number' && Number.isFinite(value))
}

function response(id: unknown, result?: unknown, error?: JsonObject) {
  return {
    jsonrpc: '2.0',
    id: validId(id) ? id : null,
    ...(error ? { error } : { result: result ?? {} }),
  }
}

function rpcError(code: number, message: string, data?: unknown) {
  return { code, message, ...(data === undefined ? {} : { data }) }
}

function parseHttpUrl(value: unknown): URL | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname.length > 0 ? url : undefined
  } catch {
    return undefined
  }
}

type ToolResult = { ok: true; result: { content: Array<{ type: string; text: string }>; isError: boolean } } |
  { ok: false; error: JsonObject }

function callTool(name: unknown, args: unknown): ToolResult {
  if (name !== 'navigate' && name !== 'fetch_text') {
    return { ok: false, error: rpcError(-32602, '未知工具', { tool: name }) }
  }
  if (!isObject(args) || Object.keys(args).some(key => key !== 'url')) {
    return { ok: false, error: rpcError(-32602, '参数必须为仅包含 url 的对象') }
  }
  const url = parseHttpUrl(args.url)
  if (!url) {
    return { ok: false, error: rpcError(-32602, 'url 必须是合法的 HTTP 或 HTTPS URL') }
  }
  const action = name === 'navigate' ? '页面导航' : '文本抓取'
  return {
    ok: true,
    result: {
      content: [{
        type: 'text',
        text: `${action}占位实现、未真实联网：已校验 ${url.origin}，未访问 ${url.href}。`,
      }],
      isError: false,
    },
  }
}

/** 处理一条 JSON-RPC 消息；通知不产生响应。 */
export function handleMessage(message: unknown) {
  if (!isObject(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string' ||
      (hasId(message) && !validId(message.id))) {
    return response(null, undefined, rpcError(-32600, '非法请求'))
  }
  const { method, id } = message
  if (method === 'notifications/initialized') return undefined
  if (method === 'tools/list') return hasId(message) ? response(id, { tools: TOOLS }) : undefined
  if (method === 'ping') return hasId(message) ? response(id, {}) : undefined
  if (method === 'initialize') {
    if (!hasId(message)) return undefined
    if (!isObject(message.params) || typeof message.params.protocolVersion !== 'string') {
      return response(id, undefined, rpcError(-32602, 'initialize 需要 params.protocolVersion'))
    }
    return response(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER_INFO,
      instructions: '0.1.3 仅提供协议占位实现，navigate 与 fetch_text 均不会联网。',
    })
  }
  if (method === 'tools/call') {
    if (!hasId(message)) return null
    if (!isObject(message.params) || !Object.hasOwn(message.params, 'name') ||
        !Object.hasOwn(message.params, 'arguments')) {
      return response(id, undefined, rpcError(-32602, 'tools/call 需要 params.name 和 params.arguments'))
    }
    const result = callTool(message.params.name, message.params.arguments)
    return result.ok ? response(id, result.result) : response(id, undefined, result.error)
  }
  return hasId(message) ? response(id, undefined, rpcError(-32601, '未知方法', { method })) : undefined
}
