/// <reference types="vite/client" />

interface AppInfo {
  name: string
  version: string
  phase: string
  phaseLabel: string
  electron: string
  chromium: string
  node: string
  platform: string
  arch: string
}

interface PromptDockApi {
  getAppInfo(): Promise<AppInfo>
}

interface Window {
  promptdock: PromptDockApi
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}