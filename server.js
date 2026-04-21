/**
 * DocSite Builder - Express 整合服务器
 * 同时运行: API服务 + 静态文件服务
 *
 * 用法:
 *   node server.js                        # 本地模式 (127.0.0.1)
 *   HOST=0.0.0.0 PORT=5288 node server.js  # 部署到服务器
 *   WORKDIR=/path/to/projects node server.js
 */
const express = require('express')
const cors = require('cors')
const path = require('path')
const fs = require('fs')
const http = require('http')
const { marked } = require('marked')

// ── 配置 ──────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '5288', 10)
const HOST = process.env.HOST || '127.0.0.1'
const WORKDIR = process.env.WORKDIR || path.join(__dirname, 'projects')
const RENDERER_DIR = path.join(__dirname, 'out', 'renderer')

const app = express()

app.use(cors({ origin: '*', credentials: true }))
app.use(express.json({ limit: '50mb' }))

// ── 工具 ──────────────────────────────────────────────────────
function safePath(base, userPath) {
  const resolved = path.resolve(base, userPath)
  if (!resolved.startsWith(base)) throw new Error('Path traversal detected')
  return resolved
}

function escapeHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
}

function getMdFiles(dir) {
  const results = []
  try {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(item => {
      const full = path.join(dir, item.name)
      if (item.isDirectory()) results.push(...getMdFiles(full))
      else if (item.name.endsWith('.md')) results.push(full)
    })
  } catch {}
  return results
}

function copyDir(src, dest) {
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true })
  fs.readdirSync(src, { withFileTypes: true }).forEach(item => {
    const sp = path.join(src, item.name), dp = path.join(dest, item.name)
    if (item.isDirectory()) copyDir(sp, dp)
    else fs.copyFileSync(sp, dp)
  })
}

// ── Markdown 渲染 ──────────────────────────────────────────────
function renderMd(md, config, relPath) {
  let body = md
  const fm = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (fm) body = md.slice(fm[0].length)
  const html = marked.parse(body)
  return `<!DOCTYPE html>
<html lang="zh">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(config.name || '文档')}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;line-height:1.7;color:#333;background:#f8f9fa}
    .layout{display:flex;min-height:100vh}
    .sidebar{width:260px;background:#1a1a2e;color:#fff;padding:24px 16px;position:fixed;height:100vh;overflow-y:auto}
    .sidebar h1{font-size:18px;margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid #333}
    .sidebar a{color:#a0a0c0;text-decoration:none;display:block;padding:6px 12px;border-radius:4px;font-size:14px}
    .sidebar a:hover{background:#2a2a4e;color:#fff}
    .main{flex:1;margin-left:260px;padding:40px 60px;max-width:900px}
    .content h1,.content h2,.content h3{margin:1.5em 0 0.8em;color:#1a1a2e}
    .content p{margin:1em 0}
    .content code{background:#f1f3f4;padding:2px 6px;border-radius:3px;font-family:Consolas,monospace;font-size:0.9em}
    .content pre{background:#1e1e1e;color:#d4d4d4;padding:16px;border-radius:8px;overflow-x:auto;margin:1.5em 0}
    .content pre code{background:none;padding:0;color:inherit}
    .content img{max-width:100%;border-radius:6px}
    .content ul,.content ol{padding-left:24px;margin:1em 0}
    .content li{margin:0.4em 0}
    .content blockquote{border-left:4px solid #4a90d9;padding:8px 16px;margin:1.5em 0;background:#eef4fb;border-radius:0 6px 6px 0}
    .content table{width:100%;border-collapse:collapse;margin:1.5em 0}
    .content th,.content td{border:1px solid #ddd;padding:8px 12px;text-align:left}
    .content th{background:#f1f3f4;font-weight:600}
    .content a{color:#4a90d9;text-decoration:none}
    .content a:hover{text-decoration:underline}
  </style>
</head>
<body>
  <div class="layout">
    <nav class="sidebar"><h1>${escapeHtml(config.name || '文档')}</h1><a href="index.html">首页</a></nav>
    <main class="main"><article class="content">${html}</article></main>
  </div>
</body>
</html>`
}

function genIndex(projectPath, config) {
  const contentDir = fs.existsSync(path.join(projectPath, 'content'))
    ? path.join(projectPath, 'content') : projectPath
  let links = ''
  getMdFiles(contentDir).sort().forEach(f => {
    const rel = f.replace(projectPath, '').replace(/\\/g, '/').replace(/\.md$/, '.html')
    let title = rel
    const m = fs.readFileSync(f, 'utf-8').slice(0, 500).match(/title:\s*(.+)/)
    if (m) title = m[1].trim()
    links += `<li><a href="${rel}">${escapeHtml(title)}</a></li>`
  })
  return `<!DOCTYPE html>
<html lang="zh">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(config.name || '文档')}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;background:#f8f9fa;color:#333;line-height:1.7}
    .container{max-width:900px;margin:0 auto;padding:80px 40px}
    .header{text-align:center;margin-bottom:60px}
    .header h1{font-size:42px;color:#1a1a2e;margin-bottom:16px}
    .header p{font-size:18px;color:#666}
    .toc{background:#fff;border-radius:12px;padding:32px;box-shadow:0 2px 12px rgba(0,0,0,0.08)}
    .toc h2{font-size:22px;color:#1a1a2e;margin-bottom:20px;padding-bottom:12px;border-bottom:2px solid #4a90d9}
    .toc ul{list-style:none}
    .toc li{margin:8px 0}
    .toc a{color:#4a90d9;text-decoration:none;font-size:16px;display:block;padding:8px 12px;border-radius:6px;transition:background 0.2s}
    .toc a:hover{background:#eef4fb;text-decoration:none}
    .footer{text-align:center;margin-top:60px;color:#999;font-size:14px}
  </style>
</head>
<body>
  <div class="container">
    <div class="header"><h1>${escapeHtml(config.name || '文档')}</h1><p>${escapeHtml(config.description || '')}</p></div>
    <div class="toc"><h2>目录</h2><ul>${links || '<li>暂无内容</li>'}</ul></div>
    <div class="footer">由 DocSite Builder 生成</div>
  </div>
</body>
</html>`
}

// ── 静态文件 + API 注入 ────────────────────────────────────────
// 先检查 renderer 是否已构建
if (!fs.existsSync(RENDERER_DIR)) {
  console.warn('[DocSite] 渲染层未构建，请先运行: npm run build')
}

// 注入 API 脚本到 HTML
app.use(async (req, res, next) => {
  if (req.path === '/' || req.path === '/index.html') {
    const htmlPath = path.join(RENDERER_DIR, 'index.html')
    if (!fs.existsSync(htmlPath)) return next()
    try {
      let html = fs.readFileSync(htmlPath, 'utf-8')
      // 注入 browser-api（仅在 Electron preload 不可用时生效）
      // 如果已有 contextBridge，则 inject.js 检测到 window.api 存在就跳过
      const injectTag = '<script src="/inject.js"></script>'
      if (!html.includes('/inject.js')) {
        html = html.replace('</body>', injectTag + '</body>')
      }
      res.type('html').send(html)
    } catch { next() }
    return
  }
  next()
})

// 静态资源（inject.js 单独处理）
app.use(express.static(RENDERER_DIR, {
  index: false, // 我们自己处理 index.html
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.js')) res.setHeader('Content-Type', 'application/javascript')
    if (filePath.endsWith('.css')) res.setHeader('Content-Type', 'text/css')
  }
}))

// inject.js - 浏览器 API 注入
// inject.js - browser API injection
const INJECT_JS = `
/**
 * 浏览器模式 API 注入脚本
 * 由 Express 服务器在 index.html 中注入 (script 标签)
 * 提供与 Electron preload 完全相同的 API 接口，内部走 HTTP
 */
(function () {
  if (window.__api_injected__) return
  window.__api_injected__ = true

  function http(method, path, body) {
    return fetch('/api' + path, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json() })
  }

  function httpFile(method, path, body) {
    return fetch('/api' + path, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json() })
  }

  // File System Access API (choose directory)
  function openDirectory() {
    return new Promise(function (resolve) {
      var el = document.createElement('input')
      el.type = 'file'
      el.webkitdirectory = 'true'
      el.multiple = false
      el.style.display = 'none'
      document.body.appendChild(el)
      el.addEventListener('change', function () {
        var file = el.files[0]
        var path = ''
        if (file && file.path) {
          path = file.path.replace(/[/\\][^/\\]+$/, '')
        } else if (file && file.webkitRelativePath) {
          path = file.webkitRelativePath.split('/')[0]
        }
        document.body.removeChild(el)
        if (path) resolve({ canceled: false, filePaths: [path] })
        else resolve({ canceled: true })
      })
      el.addEventListener('cancel', function () {
        document.body.removeChild(el)
        resolve({ canceled: true })
      })
      el.click()
    })
  }

  window.api = {
    openDirectory: openDirectory,

    readDir: function (dirPath) {
      return http('GET', '/fs/readDir?dirPath=' + encodeURIComponent(encodeURIComponent(dirPath)))
    },

    readFile: function (filePath) {
      return http('GET', '/fs/readFile?filePath=' + encodeURIComponent(encodeURIComponent(filePath)))
        .then(function (r) { return r.content })
    },

    writeFile: function (filePath, content) {
      return http('POST', '/fs/writeFile', { filePath: filePath, content: content })
        .then(function (r) { return r.success })
    },

    createDir: function (dirPath) {
      return http('POST', '/fs/createDir', { dirPath: dirPath })
        .then(function (r) { return r.success })
    },

    deleteItem: function (itemPath) {
      return http('POST', '/fs/deleteItem', { itemPath: itemPath })
        .then(function (r) { return r.success })
    },

    rename: function (oldPath, newPath) {
      return http('POST', '/fs/rename', { oldPath: oldPath, newPath: newPath })
        .then(function (r) { return r.success })
    },

    listProjects: function (workDir) {
      return http('GET', '/project/list?workDir=' + encodeURIComponent(encodeURIComponent(workDir)))
    },

    scanMdFiles: function (projectPath) {
      return http('GET', '/project/scanMdFiles?projectPath=' + encodeURIComponent(encodeURIComponent(projectPath)))
    },

    loadConfig: function (configPath) {
      return http('GET', '/config/load?configPath=' + encodeURIComponent(encodeURIComponent(configPath)))
    },

    saveConfig: function (configPath, config) {
      return http('POST', '/config/save', { configPath: configPath, config: config })
        .then(function (r) { return r.success })
    },

    buildSite: function (projectPath) {
      return http('POST', '/site/build', { projectPath: projectPath })
    },

    startPreview: function (projectPath) {
      return http('POST', '/preview/start', { projectPath: projectPath })
    },

    stopPreview: function () {
      return http('POST', '/preview/stop', {})
        .then(function (r) { return r.success })
    },

    getWorkDir: function () {
      return http('GET', '/workdir').then(function (r) { return r.workDir })
    },

    setWorkDir: function (dir) {
      return http('POST', '/workdir', { dir: dir })
        .then(function (r) { return r.success })
    }
  }
})()
`

// inject.js 路由（不依赖静态文件目录）
app.get('/inject.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript')
  res.setHeader('Cache-Control', 'no-cache')
  res.send(INJECT_JS)
})

// ── API 路由 ──────────────────────────────────────────────────

// 工作目录
app.get('/api/workdir', (req, res) => res.json({ workDir: WORKDIR }))
app.post('/api/workdir', (req, res) => {
  const { dir } = req.body
  if (dir && fs.existsSync(dir)) res.json({ success: true, workDir: dir })
  else res.json({ success: false, error: '目录不存在' })
})

// 文件系统
app.get('/api/fs/readDir', (req, res) => {
  try {
    const dirPath = decodeURIComponent(decodeURIComponent(req.query.dirPath || '') || '')
    const items = fs.readdirSync(dirPath, { withFileTypes: true })
    res.json(items.map(item => ({
      name: item.name,
      path: path.join(dirPath, item.name),
      isDirectory: item.isDirectory()
    })))
  } catch (e) { res.status(400).json([]) }
})

app.get('/api/fs/readFile', (req, res) => {
  try {
    res.json({ content: fs.readFileSync(decodeURIComponent(decodeURIComponent(req.query.filePath || '') || ''), 'utf-8') })
  } catch (e) { res.json({ content: null }) }
})

app.post('/api/fs/writeFile', (req, res) => {
  try {
    const { filePath, content } = req.body
    const dir = path.dirname(filePath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(filePath, content, 'utf-8')
    res.json({ success: true })
  } catch (e) { res.status(500).json({ success: false, error: e.message }) }
})

app.post('/api/fs/createDir', (req, res) => {
  try {
    const { dirPath } = req.body
    if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true })
    res.json({ success: true })
  } catch (e) { res.status(500).json({ success: false, error: e.message }) }
})

app.post('/api/fs/deleteItem', (req, res) => {
  try {
    const { itemPath } = req.body
    const s = fs.statSync(itemPath)
    s.isDirectory() ? fs.rmSync(itemPath, { recursive: true }) : fs.unlinkSync(itemPath)
    res.json({ success: true })
  } catch (e) { res.status(500).json({ success: false, error: e.message }) }
})

app.post('/api/fs/rename', (req, res) => {
  try {
    const { oldPath, newPath } = req.body
    fs.renameSync(oldPath, newPath)
    res.json({ success: true })
  } catch (e) { res.status(500).json({ success: false, error: e.message }) }
})

// 项目
app.get('/api/project/list', (req, res) => {
  try {
    const workDir = decodeURIComponent(decodeURIComponent(req.query.workDir || '') || '')
    const dirs = fs.readdirSync(workDir, { withFileTypes: true })
      .filter(i => i.isDirectory())
      .map(i => ({
        name: i.name,
        path: path.join(workDir, i.name),
        hasConfig: fs.existsSync(path.join(workDir, i.name, '.docsite.json'))
      }))
    res.json(dirs)
  } catch (e) { res.json([]) }
})

app.get('/api/project/scanMdFiles', (req, res) => {
  try {
    const projectPath = decodeURIComponent(decodeURIComponent(req.query.projectPath || '') || '')
    const contentDir = fs.existsSync(path.join(projectPath, 'content'))
      ? path.join(projectPath, 'content') : projectPath
    const results = []
    function scan(dir) {
      fs.readdirSync(dir, { withFileTypes: true }).forEach(item => {
        if (item.name.startsWith('.')) return
        const full = path.join(dir, item.name)
        item.isDirectory() ? scan(full)
          : item.name.endsWith('.md') && results.push({
              name: item.name, path: full,
              relativePath: path.relative(contentDir, full).replace(/\\/g, '/')
            })
      })
    }
    scan(contentDir)
    res.json({ files: results, scanDir: contentDir, tree: [] })
  } catch (e) { res.json({ files: [], scanDir: decodeURIComponent(decodeURIComponent(req.query.projectPath || '') || ''), tree: [] }) }
})

// 配置
app.get('/api/config/load', (req, res) => {
  try {
    const cp = decodeURIComponent(decodeURIComponent(req.query.configPath || '') || '')
    res.json(fs.existsSync(cp) ? JSON.parse(fs.readFileSync(cp, 'utf-8')) : null)
  } catch { res.json(null) }
})

app.post('/api/config/save', (req, res) => {
  try {
    const { configPath, config } = req.body
    const dir = path.dirname(configPath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8')
    res.json({ success: true })
  } catch (e) { res.status(500).json({ success: false, error: e.message }) }
})

// 站点构建
app.post('/api/site/build', (req, res) => {
  try {
    const { projectPath } = req.body
    const configPath = path.join(projectPath, '.docsite.json')
    const config = fs.existsSync(configPath)
      ? JSON.parse(fs.readFileSync(configPath, 'utf-8'))
      : { name: '我的文档', description: '' }
    const contentDir = fs.existsSync(path.join(projectPath, 'content'))
      ? path.join(projectPath, 'content') : projectPath
    const outputDir = path.join(projectPath, 'output')
    if (fs.existsSync(outputDir)) fs.rmSync(outputDir, { recursive: true })
    fs.mkdirSync(outputDir, { recursive: true })
    if (fs.existsSync(path.join(projectPath, 'static')))
      copyDir(path.join(projectPath, 'static'), path.join(outputDir, 'static'))
    getMdFiles(contentDir).forEach(f => {
      const rel = path.relative(projectPath, f).replace(/\\/g, '/').replace(/\.md$/, '.html')
      const out = path.join(outputDir, rel)
      const dir = path.dirname(out)
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(out, renderMd(fs.readFileSync(f, 'utf-8'), config, rel), 'utf-8')
    })
    fs.writeFileSync(path.join(outputDir, 'index.html'), genIndex(projectPath, config), 'utf-8')
    res.json({ success: true, outputDir })
  } catch (e) { res.status(500).json({ success: false, error: e.message }) }
})

// 预览服务器
let previewSrv = null
app.post('/api/preview/start', (req, res) => {
  try {
    const { projectPath } = req.body
    const outputDir = path.join(projectPath, 'output')
    if (!fs.existsSync(outputDir))
      return res.status(400).json({ success: false, error: '请先构建站点' })
    if (previewSrv) previewSrv.close()
    const ct = { '.html':'text/html','.css':'text/css','.js':'application/javascript',
      '.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml' }
    const srv = http.createServer((rq, rs) => {
      let fp = path.join(outputDir, rq.url === '/' || !rq.url ? 'index.html' : rq.url.split('?')[0])
      if (!fs.existsSync(fp)) fp = path.join(outputDir, rq.url.split('?')[0] + '.html')
      if (!fs.existsSync(fp)) fp = path.join(outputDir, 'index.html')
      const ext = path.extname(fp)
      try {
        const c = fs.readFileSync(fp)
        rs.writeHead(200, { 'Content-Type': ct[ext] || 'text/plain' })
        rs.end(c)
      } catch { rs.writeHead(404); rs.end('Not Found') }
    })
    srv.listen(0, '127.0.0.1', () => {
      previewSrv = srv
      res.json({ success: true, port: srv.address().port })
    })
  } catch (e) { res.status(500).json({ success: false, error: e.message }) }
})

app.post('/api/preview/stop', (req, res) => {
  if (previewSrv) { previewSrv.close(); previewSrv = null }
  res.json({ success: true })
})

// ── 启动 ──────────────────────────────────────────────────────
const srv = app.listen(PORT, HOST, () => {
  console.log(`\n  DocSite Builder`)
  console.log(`  ${'─'.repeat(40)}`)
  if (HOST === '127.0.0.1') {
    console.log(`  桌面应用:   浏览器访问 http://localhost:${PORT}`)
  } else {
    console.log(`  服务器模式: http://${HOST}:${PORT}`)
    console.log(`  局域网:     http://<本机IP>:${PORT}`)
  }
  console.log(`  工作目录:   ${WORKDIR}`)
  console.log(`  API 服务:   http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/api\n`)
})

process.on('SIGTERM', () => { srv.close(); process.exit(0) })
process.on('SIGINT', () => { srv.close(); process.exit(0) })
