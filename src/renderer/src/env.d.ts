/// <reference types="vite/client" />

// Set by electron.vite.config, as in the main process
declare const __APP_VERSION__: string

// A drawing of the app as one text (tools/native-scripts.ts)
declare module 'virtual:native-script/*' {
  const code: string
  export default code
}
