import { create } from 'zustand'
import { alignToastTitle } from '@/lib/vendor-messages'

export type ToastKind = 'success' | 'error' | 'info' | 'warn'
export type ToastPosition = 'top-right' | 'center'

export interface ToastItem {
  id: number
  kind: ToastKind
  title: string
  description?: string
  position?: ToastPosition
}

interface ToastState {
  items: ToastItem[]
  push: (toast: Omit<ToastItem, 'id'>) => void
  dismiss: (id: number) => void
}

let seq = 0

export const useToastStore = create<ToastState>((set, get) => ({
  items: [],
  push: (toast) => {
    const id = ++seq
    const item = { ...toast, id, title: alignToastTitle(toast.kind, toast.title) }
    set({ items: [...get().items, item].slice(-4) })
    // 厂商 antd notification 默认 4.5s
    window.setTimeout(() => {
      set({ items: get().items.filter((entry) => entry.id !== id) })
    }, 4500)
  },
  dismiss: (id) => set({ items: get().items.filter((item) => item.id !== id) }),
}))

export const toast = {
  success: (title: string, description?: string) =>
    useToastStore.getState().push({ kind: 'success', title, description }),
  error: (title: string, description?: string, position?: ToastPosition) =>
    useToastStore.getState().push({ kind: 'error', title, description, position }),
  info: (title: string, description?: string) =>
    useToastStore.getState().push({ kind: 'info', title, description }),
  warn: (title: string, description?: string) =>
    useToastStore.getState().push({ kind: 'warn', title, description }),
}
