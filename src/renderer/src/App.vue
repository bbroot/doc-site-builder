<template>
  <div class="app">
    <!-- 顶部工具栏 -->
    <header class="toolbar">
      <div class="toolbar-left">
        <span class="app-logo">📖 DocSite Builder</span>
        <span class="project-name" v-if="currentProject">{{ currentProject }}</span>
      </div>
      <div class="toolbar-center">
        <button class="btn" @click="createProject" title="新建项目">
          <span>📁</span> 新建项目
        </button>
        <button class="btn" @click="openProject" title="打开项目">
          <span>📂</span> 打开项目
        </button>
        <button class="btn" :disabled="!currentProject" @click="buildSite" title="构建站点">
          <span>🔨</span> 构建
        </button>
        <button class="btn btn-primary" :disabled="!currentProject" @click="startPreview" title="本地预览">
          <span>👁</span> {{ previewPort ? `预览中 :${previewPort}` : '预览' }}
        </button>
      </div>
      <div class="toolbar-right">
        <div class="theme-switcher" @mouseleave="themeMenuOpen = false">
          <button class="btn btn-sm" @click="toggleThemeMenu" title="切换主题">
            {{ themes.find(t => t.id === currentTheme)?.icon || '🎨' }}
          </button>
          <div v-if="themeMenuOpen" class="theme-dropdown">
            <div
              v-for="t in themes"
              :key="t.id"
              class="theme-option"
              :class="{ active: currentTheme === t.id }"
              @click="applyTheme(t.id)"
            >
              <span class="theme-option-icon">{{ t.icon }}</span>
              <span class="theme-option-name">{{ t.name }}</span>
              <span v-if="currentTheme === t.id" class="theme-option-check">✓</span>
            </div>
          </div>
        </div>
        <span class="status" :class="buildStatus">
          {{ statusText }}
        </span>
      </div>
    </header>

    <!-- 主内容区 -->
    <div class="main-content">
      <!-- 空状态 -->
      <div v-if="!currentProject" class="empty-state">
        <div class="empty-icon">📚</div>
        <h2>欢迎使用 DocSite Builder</h2>
        <p>创建或打开一个文档项目，开始制作你的产品说明文档或电子书网站</p>
        <div class="empty-actions">
          <button class="btn btn-primary btn-lg" @click="createProject">📁 新建项目</button>
          <button class="btn btn-outline btn-lg" @click="openProject">📂 打开现有项目</button>
        </div>
      </div>

      <!-- 项目工作区 -->
      <div v-else class="workspace">
        <!-- 左侧文件树 -->
        <aside class="file-tree">
          <div class="panel-header">
            <span>📂 内容</span>
            <div class="panel-actions">
              <button class="icon-btn" @click="createFile" title="新建文件">+📄</button>
              <button class="icon-btn" @click="createFolder" title="新建文件夹">+📁</button>
              <button class="icon-btn" @click="importFiles" title="导入文件">⬆️</button>
            </div>
          </div>
          <div class="tree-content">
            <FileTree
              :items="fileTree"
              :selected="currentFile"
              :projectPath="projectPath"
              @select="selectFile"
              @delete="deleteFile"
              @rename="renameFile"
              @refresh="loadProject"
            />
          </div>
          <div class="panel-footer">
            <button class="btn btn-sm" @click="openInExplorer">📁 打开文件夹</button>
          </div>
        </aside>

        <!-- 编辑区 -->
        <main class="editor-area">
          <!-- 无文件选中 -->
          <div v-if="!currentFile" class="editor-empty">
            <p>← 从左侧选择一个文件开始编辑</p>
            <p class="hint">或新建一个 Markdown 文件</p>
          </div>

          <!-- 编辑器 -->
          <div v-else class="editor-wrapper">
            <!-- 编辑器工具栏 -->
            <div class="editor-toolbar">
              <div class="file-title">
                <input
                  v-model="editingTitle"
                  class="title-input"
                  placeholder="文章标题..."
                  @blur="saveTitle"
                  @keydown.enter="saveTitle"
                />
              </div>
              <div class="editor-actions">
                <span class="word-count">{{ wordCount }} 字</span>
                <button class="btn btn-sm" @click="insertTemplate">📋 插入模板</button>
                <span class="save-status" :class="{ unsaved: isUnsaved }">
                  {{ isUnsaved ? '● 未保存' : '✓ 已保存' }}
                </span>
                <button class="btn btn-primary btn-sm" @click="saveFile">💾 保存</button>
              </div>
            </div>

            <!-- 双栏编辑器 -->
            <div class="split-editor">
              <!-- 左侧：Markdown 源码 -->
              <div class="editor-pane source-pane">
                <div class="pane-label">Markdown</div>
                <textarea
                  ref="textareaRef"
                  v-model="editorContent"
                  class="md-editor"
                  placeholder="在这里编写 Markdown 内容..."
                  @input="onContentChange"
                  @keydown="handleEditorKeydown"
                  @scroll="syncScroll"
                ></textarea>
              </div>

              <!-- 右侧：实时预览 -->
              <div class="editor-pane preview-pane">
                <div class="pane-label">预览</div>
                <div class="md-preview" v-html="previewHtml"></div>
              </div>
            </div>
          </div>
        </main>

        <!-- 右侧属性面板 -->
        <aside class="props-panel" :class="{ collapsed: propsPanelCollapsed }">
          <button class="collapse-btn" @click="propsPanelCollapsed = !propsPanelCollapsed">
            {{ propsPanelCollapsed ? '◀' : '▶' }}
          </button>
          <div v-if="!propsPanelCollapsed && currentFile" class="props-content">
            <h3>文件属性</h3>
            <div class="prop-group">
              <label>标题</label>
              <input v-model="editingTitle" placeholder="文章标题" />
            </div>
            <div class="prop-group">
              <label>描述</label>
              <textarea v-model="fileDescription" placeholder="简短描述..." rows="3"></textarea>
            </div>
            <div class="prop-group">
              <label>标签（逗号分隔）</label>
              <input v-model="fileTags" placeholder="标签1, 标签2" />
            </div>
            <div class="prop-group">
              <label>排序权重</label>
              <input v-model.number="fileOrder" type="number" min="0" placeholder="数字越小越靠前" />
            </div>
            <div class="prop-group">
              <label>封面图 URL</label>
              <input v-model="fileCover" placeholder="https://..." />
            </div>
            <div class="prop-actions">
              <button class="btn btn-primary btn-sm" @click="applyProps">应用属性</button>
              <button class="btn btn-sm" @click="saveFile">💾 保存</button>
            </div>
          </div>
        </aside>
      </div>
    </div>

    <!-- 底部状态栏 -->
    <footer class="status-bar">
      <span v-if="currentProject">{{ currentProject }}</span>
      <span v-if="currentFile">{{ currentFile }}</span>
      <span class="right">{{ currentTime }}</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { marked } from 'marked'
import hljs from 'highlight.js'
import FileTree from './components/FileTree.vue'

// ── 状态 ──────────────────────────────────────────────────
const WORK_DIR = ref('C:\\剧本')

const currentProject = ref<string>('')
const projectPath = ref<string>('')
const currentFile = ref<string>('')
const editorContent = ref<string>('')
const previewHtml = ref<string>('')
const fileTree = ref<any[]>([])
const currentTime = ref('')
const previewPort = ref<number | null>(null)

// 编辑器状态
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const isUnsaved = ref(false)
const editorContentSnapshot = ref('')

// 文件属性
const editingTitle = ref('')
const fileDescription = ref('')
const fileTags = ref('')
const fileOrder = ref(0)
const fileCover = ref('')

// UI 状态
const buildStatus = ref<'idle' | 'building' | 'success' | 'error'>('idle')
const statusText = ref('就绪')
const propsPanelCollapsed = ref(false)

// ── 主题系统 ────────────────────────────────────────────────
const themes = [
  { id: 'deep-blue', name: '深蓝', icon: '🔵' },
  { id: 'night-green', name: '暗夜绿', icon: '🟢' },
  { id: 'warm-brown', name: '暖棕', icon: '🟤' },
  { id: 'violet', name: '紫罗兰', icon: '🟣' },
  { id: 'light', name: '浅色', icon: '⚪' }
]
const currentTheme = ref(localStorage.getItem('docsite-theme') || 'deep-blue')
const themeMenuOpen = ref(false)

function applyTheme(themeId: string) {
  currentTheme.value = themeId
  document.documentElement.setAttribute('data-theme', themeId)
  localStorage.setItem('docsite-theme', themeId)
  themeMenuOpen.value = false
}

function toggleThemeMenu() {
  themeMenuOpen.value = !themeMenuOpen.value
}

// 工作目录显示
const shortWorkDir = computed(() => {
  const d = WORK_DIR.value
  return d.split(/[\\/]/).slice(-1)[0] || d
})

// marked 配置
marked.setOptions({
  breaks: true,
  gfm: true
})

// 计算字数
const wordCount = computed(() => {
  return editorContent.value.replace(/[#*`_~\[\]]/g, '').trim().length
})

// ── 生命周期 ──────────────────────────────────────────────
onMounted(() => {
  applyTheme(currentTheme.value)
  updateTime()
  setInterval(updateTime, 1000)
  loadLastProject()
})

// 监听内容变化
watch(editorContent, () => {
  isUnsaved.value = editorContent.value !== editorContentSnapshot.value
  updatePreview()
})

// ── 时间 ──────────────────────────────────────────────────
function updateTime() {
  const now = new Date()
  currentTime.value = now.toLocaleString('zh-CN', { hour12: false })
}

// ── 项目管理 ──────────────────────────────────────────────
async function loadLastProject() {
  try {
    const projects = await window.api.listProjects(WORK_DIR.value)
    if (projects && projects.length > 0) {
      await loadProject(projects[0].path, projects[0].name)
    }
  } catch (e) {
    console.error('loadLastProject error:', e)
  }
}

async function loadProject(path: string, name?: string) {
  currentProject.value = name || path.split('\\').pop() || ''
  projectPath.value = path
  await loadFileTree()
  await loadProjectConfig()
}

async function loadFileTree() {
  if (!projectPath.value) return
  try {
    const items = await window.api.readDir(projectPath.value)
    if (!items || items.length === 0) {
      fileTree.value = []
      return
    }
    // 构建树形结构：目录 + 文件分开排序
    const dirs = items.filter((i: any) => i.isDirectory)
      .sort((a: any, b: any) => a.name.localeCompare(b.name, 'zh-CN'))
    const files = items.filter((i: any) => !i.isDirectory && i.name.endsWith('.md'))
      .sort((a: any, b: any) => a.name.localeCompare(b.name, 'zh-CN'))
    fileTree.value = [...dirs, ...files]
  } catch (e) {
    console.error('loadFileTree error:', e)
    fileTree.value = []
  }
}

async function loadProjectConfig() {
  const configPath = projectPath.value + '\\.docsite.json'
  const config = await window.api.loadConfig(configPath)
  if (config) {
    // config loaded
  }
}

async function createProject() {
  let dir = await window.api.openDirectory()
  if (!dir || dir.canceled || !dir.filePaths || dir.filePaths.length === 0) {
    alert('请选择一个空文件夹作为项目目录')
    return
  }
  const absPath = dir.filePaths[0]
  const projectName = absPath.split(/[\\/]/).pop() || 'untitled'
  const projectDir = absPath

  // 创建项目结构
  const dirs = [
    projectDir + '\\content',
    projectDir + '\\static',
    projectDir + '\\themes\\default'
  ]
  for (const d of dirs) {
    await window.api.createDir(d)
  }

  // 写入默认配置
  const config = {
    name: projectName,
    description: '我的文档网站',
    version: '1.0.0',
    createdAt: new Date().toISOString()
  }
  await window.api.saveConfig(projectDir + '\\.docsite.json', config)

  // 写入示例内容
  const sampleMd = `---\ntitle: ${projectName}\ndescription: 欢迎使用 DocSite Builder\n---\n\n# ${projectName}\n\n欢迎使用 **DocSite Builder** 文档站点生成器！\n\n## 功能特点\n\n- 📝 实时 Markdown 编辑预览\n- 🌐 一键构建静态网站\n- 👁 本地预览服务器\n- 📦 导出纯静态文件\n\n## 快速开始\n\n1. 在左侧新建或导入 Markdown 文件\n2. 编辑内容并保存\n3. 点击「构建」生成静态网站\n4. 点击「预览」查看效果\n\n> 祝你使用愉快！\n`
  await window.api.writeFile(projectDir + '\\content\\README.md', sampleMd)

  await loadProject(projectDir, projectName)
}

async function openProject() {
  try {
    // 浏览器模式：openDirectory 可能失败，从列表选择
    let dir = await window.api.openDirectory()
    if (dir && !dir.canceled && dir.filePaths && dir.filePaths.length > 0) {
      const absPath = dir.filePaths[0]
      const projectName = absPath.split(/[\\/]/).pop() || 'untitled'
      await loadProject(absPath, projectName)
      return
    }
    // 浏览器 fallback：从工作目录列表选择
    const projects = await window.api.listProjects(WORK_DIR.value)
    if (!projects || projects.length === 0) {
      alert('工作目录中没有项目：' + WORK_DIR.value)
      return
    }
    const names = projects.map((p: any) => p.name).join('\n')
    const choice = prompt('选择项目（输入名称）：\n' + names)
    if (!choice) return
    const found = projects.find((p: any) => p.name === choice)
    if (found) {
      await loadProject(found.path, found.name)
    }
  } catch (e) {
    console.error('openProject error:', e)
  }
}

async function setWorkDir() {
  // 浏览器模式：手动输入目录路径
  const newDir = prompt('输入工作目录路径：', WORK_DIR.value)
  if (newDir && newDir.trim()) {
    WORK_DIR.value = newDir.trim()
    // 尝试通过 API 验证目录是否存在
    try {
      const res = await window.api.getWorkDir()
      if (res && res.success) {
        statusText.value = '工作目录已设置'
      } else {
        statusText.value = '警告：目录可能不存在'
      }
    } catch {
      WORK_DIR.value = newDir.trim()
    }
    // 重新加载项目列表
    currentProject.value = ''
    projectPath.value = ''
    currentFile.value = ''
    fileTree.value = []
    await loadLastProject()
  }
}

async function openInExplorer() {
  if (projectPath.value) {
    // 打开文件资源管理器到项目目录
  }
}

// ── 文件操作 ──────────────────────────────────────────────
async function selectFile(item: any) {
  if (item.isDirectory) return

  // 保存当前文件
  if (isUnsaved.value && currentFile.value) {
    await saveFile()
  }

  currentFile.value = item.path
  const content = await window.api.readFile(item.path)
  if (content !== null) {
    editorContent.value = content
    editorContentSnapshot.value = content
    isUnsaved.value = false
    parseFrontmatter(content)
  }
}

function parseFrontmatter(content: string) {
  const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (fm) {
    const lines = fm[1].split('\n')
    for (const line of lines) {
      const colonIdx = line.indexOf(':')
      if (colonIdx > 0) {
        const key = line.slice(0, colonIdx).trim()
        const val = line.slice(colonIdx + 1).trim()
        if (key === 'title') editingTitle.value = val
        if (key === 'description') fileDescription.value = val
        if (key === 'tags') fileTags.value = val
        if (key === 'order') fileOrder.value = Number(val) || 0
        if (key === 'cover') fileCover.value = val
      }
    }
  } else {
    editingTitle.value = ''
    fileDescription.value = ''
    fileTags.value = ''
    fileOrder.value = 0
    fileCover.value = ''
  }
}

async function saveFile() {
  if (!currentFile.value) return

  // 从标题更新 frontmatter
  let content = editorContent.value
  const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
  const fm = [
    `title: ${editingTitle.value}`,
    `description: ${fileDescription.value}`,
    `tags: ${fileTags.value}`,
    `order: ${fileOrder.value}`,
    `cover: ${fileCover.value}`
  ].join('\n')

  if (content.startsWith('---')) {
    content = `---\n${fm}\n---\n${body}`
  } else {
    content = `---\n${fm}\n---\n\n${content}`
  }

  const ok = await window.api.writeFile(currentFile.value, content)
  if (ok) {
    editorContentSnapshot.value = content
    isUnsaved.value = false
  }
}

async function saveTitle() {
  // 标题变化时更新 frontmatter
  await saveFile()
}

function applyProps() {
  saveFile()
}

async function createFile() {
  if (!projectPath.value) return
  const name = prompt('输入文件名（不带 .md）:', '新文档')
  if (!name) return

  const filePath = projectPath.value + '\\content\\' + name + '.md'
  const content = `---\ntitle: ${name}\ndescription: \ntags: \norder: 0\n---\n\n# ${name}\n\n在这里编写内容...\n`
  await window.api.writeFile(filePath, content)
  await loadFileTree()
  await selectFile({ path: filePath, isDirectory: false })
}

async function createFolder() {
  if (!projectPath.value) return
  const name = prompt('输入文件夹名称:', '章节一')
  if (!name) return
  const dirPath = projectPath.value + '\\content\\' + name
  await window.api.createDir(dirPath)
  await loadFileTree()
}

async function importFiles() {
  if (!projectPath.value) return
  let dir = await window.api.openDirectory()
  if (!dir || dir.canceled || !dir.filePaths || dir.filePaths.length === 0) return
  const importDir = dir.filePaths[0]
  const items = await window.api.readDir(importDir)
  for (const item of items) {
    if (!item.isDirectory && item.name.endsWith('.md')) {
      const dest = projectPath.value + '\\content\\' + item.name
      await window.api.copyFile(item.path, dest)
    }
  }
  await loadFileTree()
}

async function deleteFile(item: any) {
  if (!confirm(`确定删除 ${item.name}？`)) return
  await window.api.deleteItem(item.path)
  if (currentFile.value === item.path) {
    currentFile.value = ''
    editorContent.value = ''
    previewHtml.value = ''
  }
  await loadFileTree()
}

async function renameFile(item: any, newName: string) {
  if (!newName || newName === item.name) return
  const ext = item.isDirectory ? '' : '.md'
  const baseName = newName.replace(/\.md$/, '')
  const newPath = item.path.replace(item.name, baseName + ext)
  await window.api.rename(item.path, newPath)
  await loadFileTree()
}

// ── 编辑器 ────────────────────────────────────────────────
function onContentChange() {
  // Vue watch 处理
}

function updatePreview() {
  // 去掉 frontmatter 后渲染
  let content = editorContent.value
  const fmMatch = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/)
  if (fmMatch) {
    content = content.slice(fmMatch[0].length)
  }
  try {
    previewHtml.value = marked.parse(content) as string
  } catch {
    previewHtml.value = '<p>渲染错误</p>'
  }
}

function handleEditorKeydown(e: KeyboardEvent) {
  // Tab → 插入两个空格
  if (e.key === 'Tab') {
    e.preventDefault()
    const ta = textareaRef.value
    if (ta) {
      const start = ta.selectionStart
      const end = ta.selectionEnd
      editorContent.value = editorContent.value.slice(0, start) + '  ' + editorContent.value.slice(end)
      nextTick(() => {
        ta.selectionStart = ta.selectionEnd = start + 2
      })
    }
  }

  // Ctrl+S → 保存
  if (e.ctrlKey && e.key === 's') {
    e.preventDefault()
    saveFile()
  }
}

function syncScroll(e: Event) {
  const ta = e.target as HTMLTextAreaElement
  const preview = document.querySelector('.md-preview') as HTMLElement
  if (preview) {
    preview.scrollTop = ta.scrollTop
  }
}

function insertTemplate() {
  const template = `

## ${editingTitle.value || '新章节'}

### 小节标题

内容...

### 代码示例

\`\`\`javascript
console.log('Hello World')
\`\`\`

> 💡 **提示**：在这里填写你的内容。

`
  const ta = textareaRef.value
  if (ta) {
    const pos = ta.selectionEnd
    editorContent.value = editorContent.value.slice(0, pos) + template + editorContent.value.slice(pos)
  }
}

// ── 构建与预览 ───────────────────────────────────────────
async function buildSite() {
  if (!projectPath.value) return
  buildStatus.value = 'building'
  statusText.value = '正在构建...'

  const result = await window.api.buildSite(projectPath.value)
  if (result.success) {
    buildStatus.value = 'success'
    statusText.value = '构建成功 ✓'
    setTimeout(() => { buildStatus.value = 'idle'; statusText.value = '就绪' }, 3000)
  } else {
    buildStatus.value = 'error'
    statusText.value = '构建失败: ' + (result.error || '')
  }
}

async function startPreview() {
  if (!projectPath.value) return
  if (previewPort.value) {
    // 已在运行，打开浏览器
    return
  }

  // 先构建
  await buildSite()
  const result = await window.api.startPreview(projectPath.value)
  if (result.success && result.port) {
    previewPort.value = result.port
    statusText.value = `预览服务器运行中 :${result.port}`
    // 打开浏览器（通过 shell）
    window.open(`http://127.0.0.1:${result.port}`)
  } else {
    statusText.value = '预览失败: ' + (result.error || '')
  }
}
</script>
