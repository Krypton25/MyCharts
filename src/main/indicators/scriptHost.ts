import dgram from 'node:dgram'
import dns from 'node:dns'
import { readFileSync } from 'node:fs'
import Module, { stripTypeScriptTypes } from 'node:module'
import net from 'node:net'
import vm from 'node:vm'
import { MessageChannel, moveMessagePortToContext } from 'node:worker_threads'
import { languageOf } from '../../shared/scriptLanguage'

// First file of the isolated process that runs the scripts (started by sandbox.ts with Node's permission model: no
// file written, none read but the engine, no child process, no thread, no native module; an empty environment; no
// code made from strings). Node's permission model does not cover the network: two more barriers here.
//  1. The engine and the scripts live in a JavaScript context of their own, which has the language (Math, Map,
//     Promise...) and nothing of Node: no process, require, fetch, setTimeout. Only messages go in and out, and
//     what comes in is built inside that context, so no object of this side is ever in the hands of a script.
//  2. Before the first script, this side loses what a script could use if it got out: sockets, module loading,
//     process functions.

type Compile = (source: string) => unknown

const engineFile = process.argv[2]
const context = vm.createContext(vm.constants.DONT_CONTEXTIFY, {
  codeGeneration: { strings: false, wasm: false }
})
const inContext = (source: string, filename: string): unknown =>
  new vm.Script(source, { filename }).runInContext(context as vm.Context)

// The functions given to the engine carry no prototype: nothing leads from them to this side's Function or Object
const bare = <T extends object>(fn: T): T => Object.setPrototypeOf(fn, null) as T

// `Function` is the engine's own way to compile what it translated (new Function('', body)): the context forbids code
// made from strings, so this stand-in asks this side to compile, inside the same context. The scripts do not see it.
const BOOT = `(function (port, compile, now, wait, engine) {
  'use strict'
  const Real = Function
  function Compiler() {
    const body = arguments[arguments.length - 1]
    if (/\\bimport\\s*\\(/.test(body)) throw new Error('import() is not available in scripts')
    let error = null
    let fn = null
    try { fn = compile(body) } catch (e) { error = String(e && e.message) }
    if (error !== null) throw new SyntaxError(error)
    return fn
  }
  Compiler.prototype = Real.prototype
  engine(port, Compiler, { now: () => now() }, (fn, ms) => { wait(() => fn(), +ms || 0); return 0 }, () => undefined)
})`

const { port1, port2 } = new MessageChannel()
const scriptPort = moveMessagePortToContext(port2, context as vm.Context)
const engine = inContext(
  `(function (scriptPort, Function, performance, setTimeout, clearTimeout) {${readFileSync(engineFile, 'utf8')}\n})`,
  'engine.js'
)
const compile = bare(((body) =>
  inContext(`(function () {${body}\n})`, 'script.js')) satisfies Compile)
const now = bare(() => performance.now())
const wait = bare((fn: () => void, ms: number) => void setTimeout(fn, ms))
;(inContext(BOOT, 'boot.js') as (...args: unknown[]) => void)(
  scriptPort,
  compile,
  now,
  wait,
  engine
)
;(scriptPort as unknown as { start: () => void }).start()

// The scripts of a process share their context: one that changes the language itself (Array.prototype.map = ...) would
// break or falsify the next ones. Looked at from this side, where a script cannot interfere, after each run: the app
// then replaces the process by a clean one (runner.ts).
const SHARED = [
  'Object',
  'Function',
  'Array',
  'String',
  'Number',
  'Boolean',
  'Symbol',
  'Promise',
  'RegExp',
  'Error'
]
  .concat([
    'Map',
    'Set',
    'WeakMap',
    'Date',
    'Math',
    'JSON',
    'Reflect',
    'Intl',
    'Float64Array',
    'globalThis'
  ])
  .flatMap((name) => {
    const value = Reflect.get(context, name) as object
    const proto = Reflect.getOwnPropertyDescriptor(value, 'prototype')?.value as object | undefined
    return proto ? [value, proto] : [value]
  })
const read = (target: object): Map<PropertyKey, unknown> =>
  new Map(
    Reflect.ownKeys(target).map((key) => {
      const d = Reflect.getOwnPropertyDescriptor(target, key)
      return [key, d?.get ?? d?.value]
    })
  )
const clean = SHARED.map((target) => ({ target, props: read(target) }))
const untouched = (): boolean =>
  clean.every(({ target, props }) => {
    const current = read(target)
    return (
      current.size === props.size &&
      [...props].every(([key, value]) => Object.is(current.get(key), value))
    )
  })

port1.on('message', (answer) => process.send?.({ ...answer, spoiled: !untouched() }))
// TypeScript: the types are replaced by spaces, so every line and column stays the one of the source. Nothing is
// checked, and what is more than types (enum, namespace, constructor parameter properties) is refused. Done here, last:
// the app trusts, shows and compares the source as it was saved.
interface Request {
  id: number
  req?: { code: string }
  strategyReq?: { code: string }
}
const KEPT = 32
const erased = new Map<string, string>()
function withoutTypes(code: string): string {
  if (languageOf(code) !== 'typescript') return code
  const known = erased.get(code)
  if (known !== undefined) return known
  const plain = stripTypeScriptTypes(code)
  if (erased.size >= KEPT) erased.delete(erased.keys().next().value as string)
  erased.set(code, plain)
  return plain
}
// The stack of the parser's error starts with « :line », in the source
const typeError = (e: unknown): string => {
  const { message, stack } = e as Error
  const line = /^[^\n]*:(\d+)\n/.exec(stack ?? '')?.[1]
  return `${line ? `Line ${line}: ` : ''}${message.replace(/ in (?:strip-only|type strip) mode/, ' in scripts')}`
}
process.on('message', (request: Request) => {
  const job = request.strategyReq ?? request.req
  try {
    if (job) job.code = withoutTypes(job.code)
    port1.postMessage(request)
  } catch (e) {
    process.send?.({ id: request.id, res: { ok: false, error: typeError(e) } })
  }
})
process.on('disconnect', () => process.exit(0)) // the app is gone
process.on('unhandledRejection', () => undefined) // a promise a script left behind

process.emitWarning = () => undefined // « experimental » notices, which would write on the frozen errors below

const refused = (): never => {
  throw new Error('Not available to scripts')
}
const strip = (target: object, names: string[]): void =>
  names.forEach((name) => void Reflect.deleteProperty(target, name))
net.Socket.prototype.connect = refused
net.Server.prototype.listen = refused
dgram.Socket.prototype.send = refused
dgram.Socket.prototype.bind = refused
Object.assign(dns, { lookup: refused, resolve: refused, resolve4: refused, resolve6: refused })
;(Module as unknown as { _load: unknown })._load = refused
strip(process, [
  'getBuiltinModule',
  'binding',
  '_linkedBinding',
  'dlopen',
  'kill',
  '_kill',
  'execve',
  'chdir',
  'mainModule'
])
// Windows adds its own variables (user name, folders) to the empty environment. Read by name: the build replaces a
// written `process.env` by `{}`. Deleting TZ would move the scripts to another time zone.
const env = Reflect.get(process, 'env') as NodeJS.ProcessEnv
strip(
  env,
  Object.keys(env).filter((name) => !['TZ', 'LANG', 'LC_ALL'].includes(name))
)
// An error thrown by this side could lead a script to these: nothing to change there. (Node's --frozen-intrinsics
// freezes everything, arrays included, and made every script 1.5 times slower.)
for (const type of [Object, Function, Error, TypeError, RangeError, SyntaxError, Promise])
  Object.freeze(type.prototype)
// (WebAssembly stays on this side: stripTypeScriptTypes is made of it)
strip(globalThis, ['fetch', 'WebSocket', 'EventSource', 'Request', 'Response'])
