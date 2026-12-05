import fs from 'node:fs'
import vm from 'node:vm'

const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
let factory
const styleNodes = []
class Style {
  constructor() { this.textContent = ''; this.dataset = {} }
  remove() {}
}
const document = {
  documentElement: { lang: 'zh-CN' },
  head: { appendChild: node => styleNodes.push(node) },
  querySelector: () => null,
  createElement: () => new Style(),
}
const React = {
  createElement() { return {} },
  useCallback(fn) { return fn },
  useEffect() {},
  useMemo(fn) { return fn() },
  useRef(value) { return { current: value } },
  useState(value) { return [typeof value === 'function' ? value() : value, () => {}] },
}
const sandbox = {
  window: { __ModuleLoader__: { load(options) { factory = options.factory } } },
  document,
  Intl,
  URLSearchParams,
  AbortController,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  fetch: async () => { throw new Error('not used') },
  console,
}
vm.createContext(sandbox)
vm.runInContext(source, sandbox)
if (typeof factory !== 'function') throw new Error('factory not registered')
const exports = factory(specifier => {
  if (specifier === 'react') return React
  throw new Error(`unexpected require ${specifier}`)
})
const registrations = []
const dictionaries = []
const ctx = {
  locale: {
    register(ns, dicts) { dictionaries.push({ ns, dicts }); return () => {} },
    bind(ns) { return (key) => `${ns}.${key}` },
  },
  slots: {
    inject(name, callback) { callback(); return () => {} },
    register(options, component) { registrations.push({ options, component }); return () => {} },
  },
  effect(fn) { const dispose = fn(); if (typeof dispose === 'function') return dispose },
}
exports.apply(ctx)
console.log({ name: exports.name, inject: exports.inject, dictionaries: dictionaries.map(d => d.ns), registrations: registrations.map(r => ({ name: r.options.name, key: r.options.key, id: r.options.id, order: r.options.order, locale: r.options.locale })), styles: styleNodes.length })
