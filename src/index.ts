#!/usr/bin/env node
import { createInterface } from 'node:readline'
import { handleMessage } from './server.ts'

function writeMessage(message: unknown): void {
  if (message === undefined || message === null) return
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

function parseError(): void {
  writeMessage({ jsonrpc: '2.0', id: null, error: { code: -32700, message: '解析错误' } })
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity })

input.on('line', (line: string) => {
  let message: unknown
  try {
    message = JSON.parse(line)
  } catch {
    parseError()
    return
  }
  try {
    writeMessage(handleMessage(message))
  } catch (error) {
    process.stderr.write(`处理消息失败：${error instanceof Error ? error.stack ?? error.message : String(error)}\n`)
    process.exitCode = 1
  }
})

input.on('error', (error: Error) => {
  process.stderr.write(`stdin 读取失败：${error.message}\n`)
  process.exitCode = 1
})

process.stdout.on('error', (error: Error) => {
  process.stderr.write(`stdout 写入失败：${error.message}\n`)
  process.exitCode = 1
})

process.on('uncaughtException', (error: Error) => {
  process.stderr.write(`未捕获异常：${error.stack ?? error.message}\n`)
  process.exitCode = 1
})

process.on('unhandledRejection', (reason: unknown) => {
  process.stderr.write(`未处理的 Promise 拒绝：${reason instanceof Error ? reason.stack ?? reason.message : String(reason)}\n`)
  process.exitCode = 1
})
