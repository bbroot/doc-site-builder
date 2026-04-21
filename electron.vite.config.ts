import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/main/index.ts')
        }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/preload/index.ts')
        }
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html')
        }
      }
    },
    plugins: [vue()],
    server: {
      port: 5173,
      proxy: {
        // 开发时: 代理 /api 请求到 Express 服务器
        // 浏览器模式下 API 和 inject.js 都走 Express 服务器
        '/api': {
          target: 'http://127.0.0.1:3001',
          changeOrigin: true
        },
        '/inject.js': {
          target: 'http://127.0.0.1:3001',
          changeOrigin: true
        }
      }
    },
    define: {
      // 注入部署模式标识，渲染层通过此变量判断走 IPC 还是 HTTP
      'import.meta.env.VITE_DEPLOY_MODE': JSON.stringify(
        process.env.VITE_DEPLOY_MODE || 'desktop'
      )
    }
  }
})
