import { contextBridge, ipcRenderer } from 'electron'

// ── 检测运行环境 ────────────────────────────────────────────
// preload 直接导入 ipcRenderer，所以 ipcRenderer 存在 = Electron 模式
// 浏览器模式下此文件不会被加载（inject.js 提供 API）
const isElectron = typeof ipcRenderer !== 'undefined' && ipcRenderer !== null

let apiBase = '/api' // 浏览器模式默认访问同源后端

// Electron 环境：从 URL 参数读取服务器端口（服务器模式时）
// 格式: ?serverPort=3001
function getServerPort(): string | null {
  const params = new URLSearchParams(window.location.search)
  return params.get('serverPort')
}

function http<T = any>(method: string, path: string, body?: object): Promise<T> {
  const url = apiBase + path
  const opts: RequestInit = {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include'
  }
  if (body) opts.body = JSON.stringify(body)
  return fetch(url, opts).then(r => r.json())
}

// ── 统一 API 接口 ───────────────────────────────────────────
const api = {
  // 对话框
  openDirectory: (): Promise<{ canceled: boolean; filePaths?: string[]; filePath?: string }> => {
    if (isElectron) {
      return ipcRenderer.invoke('dialog:openDirectory')
    }
    // 浏览器模式: File System Access API
    return new Promise((resolve) => {
      const el = document.createElement('input')
      el.type = 'file'
      el.webkitdirectory = 'true'
      el.multiple = false
      el.style.display = 'none'
      document.body.appendChild(el)
      el.addEventListener('change', () => {
        const dir = el.files?.[0]?.webkitRelativePath?.split('/')[0] || ''
        const path = el.files?.[0]?.path?.replace(/[/\\][^/\\]+$/, '') || ''
        document.body.removeChild(el)
        if (path) resolve({ canceled: false, filePaths: [path] })
        else resolve({ canceled: true })
      })
      el.addEventListener('cancel', () => {
        document.body.removeChild(el)
        resolve({ canceled: true })
      })
      el.click()
    })
  },

  // 文件系统
  readDir: (dirPath: string): Promise<Array<{ name: string; isDirectory: boolean; path: string }>> => {
    if (isElectron) return ipcRenderer.invoke('fs:readDir', dirPath)
    return http('GET', `/fs/readDir?dirPath=${encodeURIComponent(dirPath)}`)
  },

  readFile: (filePath: string): Promise<string | null> => {
    if (isElectron) return ipcRenderer.invoke('fs:readFile', filePath)
    return http<{ content: string | null }>('GET', `/fs/readFile?filePath=${encodeURIComponent(filePath)}`)
      .then(r => r.content)
  },

  writeFile: (filePath: string, content: string): Promise<boolean> => {
    if (isElectron) return ipcRenderer.invoke('fs:writeFile', filePath, content)
    return http<{ success: boolean }>('POST', '/fs/writeFile', { filePath, content })
      .then(r => r.success)
  },

  createDir: (dirPath: string): Promise<boolean> => {
    if (isElectron) return ipcRenderer.invoke('fs:createDir', dirPath)
    return http<{ success: boolean }>('POST', '/fs/createDir', { dirPath })
      .then(r => r.success)
  },

  deleteItem: (itemPath: string): Promise<boolean> => {
    if (isElectron) return ipcRenderer.invoke('fs:deleteItem', itemPath)
    return http<{ success: boolean }>('POST', '/fs/deleteItem', { itemPath })
      .then(r => r.success)
  },

  rename: (oldPath: string, newPath: string): Promise<boolean> => {
    if (isElectron) return ipcRenderer.invoke('fs:rename', oldPath, newPath)
    return http<{ success: boolean }>('POST', '/fs/rename', { oldPath, newPath })
      .then(r => r.success)
  },

  // 项目
  listProjects: (workDir: string): Promise<Array<{ name: string; path: string; hasConfig: boolean }>> => {
    if (isElectron) return ipcRenderer.invoke('project:list', workDir)
    return http('GET', `/project/list?workDir=${encodeURIComponent(workDir)}`)
  },

  scanMdFiles: (projectPath: string): Promise<{
    files: Array<{ name: string; path: string; relativePath: string }>
    tree: any[]
    scanDir: string
  }> => {
    if (isElectron) return ipcRenderer.invoke('project:scanMdFiles', projectPath)
    return http('GET', `/project/scanMdFiles?projectPath=${encodeURIComponent(projectPath)}`)
  },

  // 配置
  loadConfig: (configPath: string): Promise<object | null> => {
    if (isElectron) return ipcRenderer.invoke('config:load', configPath)
    return http('GET', `/config/load?configPath=${encodeURIComponent(configPath)}`)
  },

  saveConfig: (configPath: string, config: object): Promise<boolean> => {
    if (isElectron) return ipcRenderer.invoke('config:save', configPath, config)
    return http<{ success: boolean }>('POST', '/config/save', { configPath, config })
      .then(r => r.success)
  },

  // 站点构建
  buildSite: (projectPath: string): Promise<{ success: boolean; outputDir?: string; error?: string }> => {
    if (isElectron) return ipcRenderer.invoke('site:build', projectPath)
    return http('POST', '/site/build', { projectPath })
  },

  // 预览
  startPreview: (projectPath: string): Promise<{ success: boolean; port?: number; error?: string }> => {
    if (isElectron) return ipcRenderer.invoke('preview:start', projectPath)
    return http('POST', '/preview/start', { projectPath })
  },

  stopPreview: (): Promise<{ success: boolean }> => {
    if (isElectron) return ipcRenderer.invoke('preview:stop')
    return http('POST', '/preview/stop', {})
  },

  // 服务器模式: 获取当前服务器配置的工作目录
  getWorkDir: (): Promise<string> => {
    if (isElectron) return Promise.resolve('')
    return http<{ workDir: string }>('GET', '/workdir').then(r => r.workDir)
  },

  // 服务器模式: 设置工作目录
  setWorkDir: (dir: string): Promise<boolean> => {
    if (isElectron) return Promise.resolve(false)
    return http<{ success: boolean }>('POST', '/workdir', { dir }).then(r => r.success)
  }
}

contextBridge.exposeInMainWorld('api', api)

// 标记：Electron 模式已注入 API，inject.js 看到此标记会跳过
;(window as any).__api__ = true

export type ElectronAPI = typeof api
