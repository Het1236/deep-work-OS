import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// What the running focus session is for. Kept on this device so moving between pages does not lose it.
type FocusPlan = { length: number; taskId: string; label: string; slips: string[]; set: (p: Partial<Omit<FocusPlan, 'set' | 'clear'>>) => void; clear: () => void }
export const useFocusPlan = create<FocusPlan>()(persist(set => ({
  length: 50, taskId: '', label: '', slips: [],
  set: p => set(p),
  clear: () => set({ taskId: '', label: '', slips: [] }),
}), { name: 'lifeos.focus.plan' }))
