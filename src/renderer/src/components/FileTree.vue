<template>
  <div class="file-tree-root">
    <!-- 空状态 -->
    <div v-if="!items || items.length === 0" class="tree-empty">
      <span class="tree-empty-icon">📂</span>
      <span>暂无内容</span>
    </div>

    <div v-for="(item, index) in sortedItems" :key="item.path || index" class="tree-node">
      <!-- 节点行 -->
      <div
        class="tree-row"
        :class="{
          'is-selected': selected === item.path,
          'is-folder': item.isDirectory,
          'is-file': !item.isDirectory
        }"
        :style="{ paddingLeft: indent + 'px' }"
        @click="onSelect(item)"
        @dblclick="onToggle(item)"
        @contextmenu.prevent="onContextMenu(item, $event)"
      >
        <!-- 展开/折叠箭头 -->
        <span
          v-if="item.isDirectory"
          class="tree-arrow"
          :class="{ 'is-expanded': isExpanded(item) }"
        >▶</span>
        <span v-else class="tree-arrow-placeholder"></span>

        <!-- 图标 -->
        <span class="tree-icon">
          <template v-if="item.isDirectory">
            {{ isExpanded(item) ? '📂' : '📁' }}
          </template>
          <template v-else>
            {{ fileIcon(item.name) }}
          </template>
        </span>

        <!-- 名称 -->
        <span
          v-if="renaming !== item.path"
          class="tree-label"
          :title="item.name"
        >{{ displayName(item) }}</span>

        <!-- 重命名输入框 -->
        <input
          v-else
          v-model="renameValue"
          class="tree-rename-input"
          placeholder="新名称…"
          @blur="finishRename(item)"
          @keydown.enter="finishRename(item)"
          @keydown.esc="cancelRename"
          @click.stop
        />
      </div>

      <!-- 子节点 -->
      <transition name="tree-slide">
        <div v-if="item.isDirectory && isExpanded(item)" class="tree-children">
          <FileTree
            :items="childrenMap[item.path] || []"
            :selected="selected"
            :projectPath="projectPath"
            :depth="depth + 1"
            @select="$emit('select', $event)"
            @delete="$emit('delete', $event)"
            @rename="$emit('rename', $event)"
            @refresh="$emit('refresh')"
          />
          <!-- 子目录为空 -->
          <div
            v-if="!childrenMap[item.path] || childrenMap[item.path].length === 0"
            class="tree-children-empty"
            :style="{ paddingLeft: (indent + 28) + 'px' }"
          >
            空文件夹
          </div>
        </div>
      </transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'

const props = withDefaults(defineProps<{
  items: any[]
  selected: string
  projectPath: string
  depth?: number
}>(), {
  depth: 0
})

const emit = defineEmits(['select', 'delete', 'rename', 'refresh'])

const expanded = ref<Record<string, boolean>>({})
const childrenMap = ref<Record<string, any[]>>({})
const renaming = ref('')
const renameValue = ref('')

const indent = computed(() => 8 + props.depth * 20)

const sortedItems = computed(() => {
  if (!props.items) return []
  const dirs = props.items.filter(i => i.isDirectory).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  const files = props.items.filter(i => !i.isDirectory).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  return [...dirs, ...files]
})

function isExpanded(item: any) {
  return !!expanded.value[item.path]
}

function onSelect(item: any) {
  if (item.isDirectory) {
    toggle(item)
  } else {
    emit('select', item)
  }
}

function onToggle(item: any) {
  if (!item.isDirectory) return
  toggle(item)
}

async function toggle(item: any) {
  if (!item.isDirectory) return
  const wasExpanded = expanded.value[item.path]
  expanded.value[item.path] = !wasExpanded

  if (!wasExpanded && !childrenMap.value[item.path]) {
    try {
      const children = await window.api.readDir(item.path)
      childrenMap.value[item.path] = children || []
    } catch (e) {
      console.error('readDir error:', e)
      childrenMap.value[item.path] = []
    }
  }
}

function displayName(item: any) {
  // 去掉 .md 后缀，不显示路径
  if (!item.isDirectory && item.name.endsWith('.md')) {
    return item.name.replace(/\.md$/, '')
  }
  return item.name
}

function fileIcon(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  const icons: Record<string, string> = {
    md: '📝',
    txt: '📃',
    json: '📋',
    html: '🌐',
    css: '🎨',
    js: '⚡',
    ts: '💠',
    vue: '💚',
    png: '🖼',
    jpg: '🖼',
    svg: '🖼',
    gif: '🎞'
  }
  return icons[ext] || '📄'
}

function onContextMenu(item: any, e: MouseEvent) {
  e.preventDefault()
  const action = confirm(`操作「${item.name}」：\n\n确定 = 删除\n取消 = 重命名`)
  if (action) {
    emit('delete', item)
  } else {
    renaming.value = item.path
    renameValue.value = item.name.replace(/\.[^.]+$/, '')
    nextTick(() => {
      const input = document.querySelector('.tree-rename-input') as HTMLInputElement
      input?.focus()
      input?.select()
    })
  }
}

function finishRename(item: any) {
  if (renaming.value === item.path && renameValue.value.trim()) {
    emit('rename', item, renameValue.value.trim())
  }
  renaming.value = ''
}

function cancelRename() {
  renaming.value = ''
}

// 当 items 变化时重置已加载的子节点
watch(() => props.items, () => {
  // 保留展开状态，但刷新子节点内容
})
</script>

<style scoped>
/* ── 根容器 ── */
.file-tree-root {
  font-size: 13px;
  line-height: 1;
  user-select: none;
  padding: 4px 0;
}

/* ── 空状态 ── */
.tree-empty {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px 12px;
  color: var(--text-dim);
  font-size: 12px;
}
.tree-empty-icon {
  font-size: 20px;
  opacity: 0.5;
}

/* ── 节点行 ── */
.tree-row {
  display: flex;
  align-items: center;
  height: 30px;
  padding-right: 8px;
  cursor: pointer;
  border-radius: 6px;
  color: var(--text-dim);
  transition: all 0.12s ease;
  gap: 4px;
}

.tree-row:hover {
  background: color-mix(in srgb, var(--accent) 8%, transparent);
  color: var(--text);
}

.tree-row.is-selected {
  background: color-mix(in srgb, var(--accent) 15%, transparent);
  color: var(--accent);
  font-weight: 500;
  box-shadow: inset 3px 0 0 var(--accent);
}

.tree-row.is-folder:hover {
  color: var(--warning);
}

/* ── 展开箭头 ── */
.tree-arrow {
  font-size: 8px;
  width: 16px;
  text-align: center;
  flex-shrink: 0;
  color: var(--text-dim);
  transition: transform 0.2s ease;
}
.tree-arrow.is-expanded {
  transform: rotate(90deg);
}
.tree-arrow-placeholder {
  width: 16px;
  flex-shrink: 0;
}

/* ── 图标 ── */
.tree-icon {
  font-size: 14px;
  flex-shrink: 0;
  width: 18px;
  text-align: center;
}

/* ── 名称 ── */
.tree-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  font-size: 13px;
  letter-spacing: 0.01em;
}

/* ── 重命名 ── */
.tree-rename-input {
  flex: 1;
  background: var(--bg);
  border: 1px solid var(--accent);
  color: var(--text);
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 13px;
  outline: none;
  min-width: 0;
}
.tree-rename-input:focus {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent);
}

/* ── 子节点容器 ── */
.tree-children {
  position: relative;
}

.tree-children-empty {
  padding: 6px 0 6px 0;
  font-size: 12px;
  color: var(--text-dim);
  font-style: italic;
  opacity: 0.6;
}

/* ── 展开/折叠动画 ── */
.tree-slide-enter-active,
.tree-slide-leave-active {
  transition: all 0.2s ease;
  overflow: hidden;
}
.tree-slide-enter-from,
.tree-slide-leave-to {
  opacity: 0;
  max-height: 0;
}
.tree-slide-enter-to,
.tree-slide-leave-from {
  opacity: 1;
  max-height: 2000px;
}
</style>
