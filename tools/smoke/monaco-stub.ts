const handler: ProxyHandler<any> = {
  get: (_t, k) => (k === '__esModule' ? true : k === 'then' ? undefined : proxy),
  apply: () => proxy,
  construct: () => proxy
}
const proxy: any = new Proxy(function () {}, handler)
export default proxy
export const editor = proxy,
  languages = proxy,
  Uri = proxy,
  KeyMod = proxy,
  KeyCode = proxy,
  Range = proxy,
  MarkerSeverity = proxy
