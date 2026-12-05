import { useCallback, useEffect, useState } from 'react'

export type ThemeMode = 'light' | 'dark'

const STORAGE_KEY = 'lyra-theme'

/** 只改根节点的 data-theme，样式全部走 CSS 变量，组件无需感知 */
export function applyTheme(mode: ThemeMode) {
  const root = document.documentElement
  if (mode === 'dark') root.dataset.theme = 'dark'
  else delete root.dataset.theme
}

function readInitial(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* localStorage 不可用时按深色处理：复刻版的原版观感是深色控制台 */
  }
  return 'dark'
}

/**
 * 模块级单一状态源。
 *
 * <p>登录页与 AppShell 各自会调用 useTheme，如果状态留在组件内部，
 * 切换后两处的图标会不一致。这里用模块级变量 + 订阅集合，
 * 让所有挂载点共享同一份 mode。</p>
 */
let current: ThemeMode = readInitial()
const listeners = new Set<(mode: ThemeMode) => void>()

/** 切换主题：写 DOM、写 localStorage、通知所有订阅者 */
export function setTheme(mode: ThemeMode) {
  current = mode
  applyTheme(mode)
  try {
    localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    /* ignore */
  }
  listeners.forEach((listener) => listener(mode))
}

export function useTheme() {
  const [mode, setModeState] = useState<ThemeMode>(current)

  useEffect(() => {
    const listener = (next: ThemeMode) => setModeState(next)
    listeners.add(listener)
    // 首屏内联脚本可能已把 data-theme 设为 dark，这里对齐一次
    applyTheme(current)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  const toggle = useCallback(() => setTheme(current === 'dark' ? 'light' : 'dark'), [])

  return { mode, setMode: setTheme, toggle }
}
