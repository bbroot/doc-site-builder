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
