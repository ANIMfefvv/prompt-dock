import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import vue from '@vitejs/plugin-vue'

// @promptdock/core 直接指向 workspace 源码（TS），由 vite 打包进主进程
const coreAlias = { '@promptdock/core': resolve(__dirname, '../../packages/core/src/index.ts') }

export default defineConfig({
  main: {
    resolve: { alias: coreAlias },
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/main/index.ts')
      }
    }
  },
  preload: {
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/preload/index.ts')
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    resolve: { alias: coreAlias },
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/renderer/index.html')
      }
    },
    plugins: [vue()]
  }
})