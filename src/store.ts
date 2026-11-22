import { create } from 'zustand'

export type ToastKind = 'success' | 'error' | 'info'
export interface Toast { id: number; kind: ToastKind; text: string }

interface ToastState {
  toasts: Toast[]
  push: (kind: ToastKind, text: string) => void
  dismiss: (id: number) => void
}

let counter = 0
export const useToasts = create<ToastState>(set => ({
  toasts: [],
  push: (kind, text) => {
    const id = ++counter
    set(s => ({ toasts: [...s.toasts, { id, kind, text }] }))
    window.setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), 4500)
  },
  dismiss: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
}))
