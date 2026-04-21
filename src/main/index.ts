import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import * as fs from 'fs'
import log from 'electron-log'
import { marked } from 'marked'

// 日志配置
log.transports.file.level = 'info'
log.transports.console.level = 'debug'

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    show: false,
    title: 'DocSite Builder - 文档站点生成器',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
    log.info('窗口已显示')
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  log.info('主进程启动完成')
}

// ── IPC 处理器 ──────────────────────────────────────────────

ipcMain.handle('dialog:openDirectory', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory', 'createDirectory']
  })
  return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('fs:readDir', async (_, dirPath: string) => {
  try {
    const items = fs.readdirSync(dirPath, { withFileTypes: true })
    return items.map((item) => ({
      name: item.name,
      isDirectory: item.isDirectory(),
      path: join(dirPath, item.name)
    }))
  } catch (e: any) {
    log.error('读取目录失败:', e.message)
    return []
  }
})

ipcMain.handle('fs:readFile', async (_, filePath: string) => {
  try {
    return fs.readFileSync(filePath, 'utf-8')
  } catch (e: any) {
    log.error('读取文件失败:', e.message)
    return null
  }
})

ipcMain.handle('fs:writeFile', async (_, filePath: string, content: string) => {
  try {
    const dir = join(filePath, '..')
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(filePath, content, 'utf-8')
    log.info('文件写入成功:', filePath)
    return true
  } catch (e: any) {
    log.error('写入文件失败:', e.message)
    return false
  }
})

ipcMain.handle('fs:createDir', async (_, dirPath: string) => {
  try {
    if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true })
    return true
  } catch (e: any) {
    log.error('创建目录失败:', e.message)
    return false
  }
})

ipcMain.handle('fs:deleteItem', async (_, itemPath: string) => {
  try {
    const stat = fs.statSync(itemPath)
    if (stat.isDirectory()) fs.rmSync(itemPath, { recursive: true })
    else fs.unlinkSync(itemPath)
    return true
  } catch (e: any) {
    log.error('删除失败:', e.message)
    return false
  }
})

ipcMain.handle('fs:rename', async (_, oldPath: string, newPath: string) => {
  try {
    fs.renameSync(oldPath, newPath)
    return true
  } catch (e: any) {
    log.error('重命名失败:', e.message)
    return false
  }
})

ipcMain.handle('config:load', async (_, configPath: string) => {
  try {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'))
    }
    return null
  } catch (e: any) {
    log.error('加载配置失败:', e.message)
    return null
  }
})

ipcMain.handle('config:save', async (_, configPath: string, config: object) => {
  try {
    const dir = join(configPath, '..')
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8')
    return true
  } catch (e: any) {
    log.error('保存配置失败:', e.message)
    return false
  }
})

ipcMain.handle('project:list', async (_, workDir: string) => {
  try {
    if (!fs.existsSync(workDir)) return []
    const items = fs.readdirSync(workDir, { withFileTypes: true })
    return items.filter(i => i.isDirectory()).map(i => ({
      name: i.name,
      path: join(workDir, i.name),
      hasConfig: fs.existsSync(join(workDir, i.name, '.docsite.json'))
    }))
  } catch (e: any) {
    return []
  }
})

// 递归扫描项目目录，返回所有 MD 文件
ipcMain.handle('project:scanMdFiles', async (_, projectPath: string) => {
  try {
    const results: Array<{ name: string; path: string; relativePath: string }> = []
    // 优先扫描 content/，否则扫描项目根目录
    const contentDir = fs.existsSync(join(projectPath, 'content'))
      ? join(projectPath, 'content')
      : projectPath

    function scanRecursive(dir: string) {
      const items = fs.readdirSync(dir, { withFileTypes: true })
      for (const item of items) {
        if (item.name.startsWith('.')) continue
        const fullPath = join(dir, item.name)
        if (item.isDirectory()) {
          scanRecursive(fullPath)
        } else if (item.name.endsWith('.md')) {
          results.push({
            name: item.name,
            path: fullPath,
            relativePath: fullPath.replace(contentDir + '\\', '').replace(contentDir + '/', '')
          })
        }
      }
    }

    scanRecursive(contentDir)

    return { files: results, scanDir: contentDir }
  } catch (e: any) {
    log.error('扫描 MD 文件失败:', e.message)
    return { files: [], scanDir: projectPath }
  }
})

// 构建站点
ipcMain.handle('site:build', async (_, projectPath: string) => {
  try {
    const configPath = join(projectPath, '.docsite.json')
    const config = fs.existsSync(configPath)
      ? JSON.parse(fs.readFileSync(configPath, 'utf-8'))
      : { name: '我的文档', description: '' }

    // 智能选择内容目录
    const contentDir = fs.existsSync(join(projectPath, 'content'))
      ? join(projectPath, 'content')
      : projectPath
    const outputDir = join(projectPath, 'output')
    const staticDir = join(projectPath, 'static')

    // 清理并重建输出目录
    if (fs.existsSync(outputDir)) fs.rmSync(outputDir, { recursive: true })
    fs.mkdirSync(outputDir, { recursive: true })

    // 复制静态资源
    if (fs.existsSync(staticDir)) {
      copyDirRecursive(staticDir, join(outputDir, 'static'))
    }

    // 渲染所有 MD 文件
    const files = getAllMdFiles(contentDir, contentDir)
    for (const file of files) {
      const mdContent = fs.readFileSync(file, 'utf-8')
      const relativePath = file.replace(projectPath, '').replace(/\\/g, '/')
      const outputFileName = relativePath.replace(/\.md$/, '.html')
      const outputPath = join(outputDir, outputFileName)
      const html = renderMarkdownToHtml(mdContent, config, relativePath)
      const dir = join(outputPath, '..')
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(outputPath, html, 'utf-8')
    }

    // 生成首页
    const indexHtml = generateIndexHtml(projectPath, config)
    fs.writeFileSync(join(outputDir, 'index.html'), indexHtml, 'utf-8')

    log.info('站点构建完成:', outputDir)
    return { success: true, outputDir }
  } catch (e: any) {
    log.error('构建失败:', e.message)
    return { success: false, error: e.message }
  }
})

// 预览服务器
let previewServer: { close: () => void; address: () => { port: number } } | null = null
ipcMain.handle('preview:start', async (_, projectPath: string) => {
  try {
    const http = await import('http')
    const path = await import('path')

    if (previewServer) previewServer.close()

    const outputDir = join(projectPath, 'output')
    if (!fs.existsSync(outputDir)) {
      return { success: false, error: '输出目录不存在，请先构建' }
    }

    const server = http.createServer((req, res) => {
      let urlPath = req.url === '/' ? '/index.html' : req.url || '/index.html'
      let filePath = path.join(outputDir, urlPath)
      if (!fs.existsSync(filePath)) {
        filePath = path.join(outputDir, urlPath.split('?')[0] + '.html')
      }
      if (!fs.existsSync(filePath)) {
        filePath = path.join(outputDir, 'index.html')
      }

      try {
        const ext = path.extname(filePath)
        const ct: Record<string, string> = {
          '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
          '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
          '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
        }
        const content = fs.readFileSync(filePath)
        res.writeHead(200, { 'Content-Type': ct[ext] || 'text/plain' })
        res.end(content)
      } catch {
        res.writeHead(404)
        res.end('Not Found')
      }
    })

    return new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number }
        previewServer = server
        log.info('预览服务器启动:', addr.port)
        resolve({ success: true, port: addr.port })
      })
    })
  } catch (e: any) {
    log.error('预览服务器启动失败:', e.message)
    return { success: false, error: e.message }
  }
})

ipcMain.handle('preview:stop', async () => {
  if (previewServer) { previewServer.close(); previewServer = null }
  return { success: true }
})

// ── 辅助函数 ───────────────────────────────────────────────

function getAllMdFiles(dir: string, baseDir: string): string[] {
  const results: string[] = []
  const items = fs.readdirSync(dir, { withFileTypes: true })
  for (const item of items) {
    const fullPath = join(dir, item.name)
    if (item.isDirectory()) {
      results.push(...getAllMdFiles(fullPath, baseDir))
    } else if (item.name.endsWith('.md')) {
      results.push(fullPath)
    }
  }
  return results
}

function copyDirRecursive(src: string, dest: string): void {
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true })
  const items = fs.readdirSync(src, { withFileTypes: true })
  for (const item of items) {
    const srcPath = join(src, item.name)
    const destPath = join(dest, item.name)
    if (item.isDirectory()) copyDirRecursive(srcPath, destPath)
    else fs.copyFileSync(srcPath, destPath)
  }
}

function renderMarkdownToHtml(markdown: string, config: any, relativePath: string): string {
  let body = markdown
  let frontmatter: Record<string, string> = {}
  const fmMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (fmMatch) {
    frontmatter = parseFrontmatter(fmMatch[1])
    body = markdown.slice(fmMatch[0].length)
  }
  const title = frontmatter.title || config.name || '文档'
  const bodyHtml = marked.parse(body) as string

  return `<!DOCTYPE html>
<html lang="zh">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)} - ${escapeHtml(config.name || '文档')}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; line-height: 1.7; color: #333; background: #f8f9fa; }
    .layout { display: flex; min-height: 100vh; }
    .sidebar { width: 260px; background: #1a1a2e; color: #fff; padding: 24px 16px; position: fixed; height: 100vh; overflow-y: auto; }
    .sidebar h1 { font-size: 18px; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid #333; }
    .sidebar a { color: #a0a0c0; text-decoration: none; display: block; padding: 6px 12px; border-radius: 4px; font-size: 14px; }
    .sidebar a:hover { background: #2a2a4e; color: #fff; }
    .main { flex: 1; margin-left: 260px; padding: 40px 60px; max-width: 900px; }
    .content h1, .content h2, .content h3 { margin: 1.5em 0 0.8em; color: #1a1a2e; }
    .content p { margin: 1em 0; }
    .content code { background: #f1f3f4; padding: 2px 6px; border-radius: 3px; font-family: Consolas, monospace; font-size: 0.9em; }
    .content pre { background: #1e1e1e; color: #d4d4d4; padding: 16px; border-radius: 8px; overflow-x: auto; margin: 1.5em 0; }
    .content pre code { background: none; padding: 0; color: inherit; }
    .content img { max-width: 100%; border-radius: 6px; }
    .content ul, .content ol { padding-left: 24px; margin: 1em 0; }
    .content li { margin: 0.4em 0; }
    .content blockquote { border-left: 4px solid #4a90d9; padding: 8px 16px; margin: 1.5em 0; background: #eef4fb; border-radius: 0 6px 6px 0; }
    .content table { width: 100%; border-collapse: collapse; margin: 1.5em 0; }
    .content th, .content td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; }
    .content th { background: #f1f3f4; font-weight: 600; }
    .content a { color: #4a90d9; text-decoration: none; }
    .content a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="layout">
    <nav class="sidebar">
      <h1>${escapeHtml(config.name || '文档')}</h1>
      <a href="index.html">首页</a>
    </nav>
    <main class="main">
      <article class="content">
        ${bodyHtml}
      </article>
    </main>
  </div>
</body>
</html>`
}

function parseFrontmatter(text: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const idx = line.indexOf(':')
    if (idx > 0 && line.length > idx + 1) {
      result[line.slice(0, idx).trim()] = line.slice(idx + 1).trim()
    }
  }
  return result
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function generateIndexHtml(projectPath: string, config: any): string {
  // 智能选择内容目录
  const contentDir = fs.existsSync(join(projectPath, 'content'))
    ? join(projectPath, 'content')
    : projectPath

  let tocLinks = ''
  const files = getAllMdFiles(contentDir, contentDir)
  files.sort()
  for (const file of files) {
    const relative = file.replace(projectPath, '').replace(/\\/g, '/').replace(/\.md$/, '.html')
    let title = relative
    try {
      const fm = parseFrontmatter(fs.readFileSync(file, 'utf-8').slice(0, 500))
      title = fm.title || title
    } catch {}
    tocLinks += `<li><a href="${relative}">${escapeHtml(title)}</a></li>`
  }

  return `<!DOCTYPE html>
<html lang="zh">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(config.name || '文档')}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; background: #f8f9fa; color: #333; line-height: 1.7; }
    .container { max-width: 900px; margin: 0 auto; padding: 80px 40px; }
    .header { text-align: center; margin-bottom: 60px; }
    .header h1 { font-size: 42px; color: #1a1a2e; margin-bottom: 16px; }
    .header p { font-size: 18px; color: #666; }
    .toc { background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 12px rgba(0,0,0,0.08); }
    .toc h2 { font-size: 22px; color: #1a1a2e; margin-bottom: 20px; padding-bottom: 12px; border-bottom: 2px solid #4a90d9; }
    .toc ul { list-style: none; }
    .toc li { margin: 8px 0; }
    .toc a { color: #4a90d9; text-decoration: none; font-size: 16px; display: block; padding: 8px 12px; border-radius: 6px; transition: background 0.2s; }
    .toc a:hover { background: #eef4fb; text-decoration: none; }
    .footer { text-align: center; margin-top: 60px; color: #999; font-size: 14px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${escapeHtml(config.name || '文档')}</h1>
      <p>${escapeHtml(config.description || '')}</p>
    </div>
    <div class="toc">
      <h2>目录</h2>
      <ul>${tocLinks || '<li>暂无内容</li>'}</ul>
    </div>
    <div class="footer">由 DocSite Builder 生成 &middot; ${new Date().toLocaleDateString('zh-CN')}</div>
  </div>
</body>
</html>`
}

// ── 启动 ───────────────────────────────────────────────────

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.docsite.builder')
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
