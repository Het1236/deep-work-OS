'use client'
// Reads and writes for the Goals, Projects and Second Brain pages. A failed read throws, so a page never shows "nothing" when it could not look.
import { createClient } from '@/lib/supabase/client'
import { createTask, updateTaskStatus } from '@/lib/data'
import type { Goal, Note, Project } from '@/lib/types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rows = async <T>(q: PromiseLike<{ data: any; error: any }>) => { const r = await q; if (r.error) throw r.error; return (r.data ?? []) as T[] }
/** The Goals page keeps values and traps in this note as JSON, so Second Brain leaves it out. */
export const PROFILE_NOTE = 'Higher-Self Profile'
export type Self = { identity: string; values: string; traps: string }
export type GoalPatch = Partial<Pick<Goal, 'title' | 'problem' | 'solution' | 'status' | 'progress_pct' | 'target_date' | 'life_area'>>
export type ProjectPatch = Partial<Pick<Project, 'title' | 'description' | 'status' | 'target_date' | 'goal_id' | 'purpose' | 'vision' | 'principles' | 'ice_impact' | 'ice_confidence' | 'ice_ease' | 'ice_score'>>

export function plansApi(me: string) {
  const db = createClient()
  const projects = () => rows<Project>(db.from('projects').select('*, tasks(*)').eq('user_id', me).order('created_at', { ascending: false }))
  const goals = () => rows<Goal>(db.from('goals').select('*').eq('user_id', me).order('created_at'))
  const profileNote = async () => (await rows<Note>(db.from('notes').select('*').eq('user_id', me).eq('title', PROFILE_NOTE).order('updated_at', { ascending: false }).limit(1)))[0]
  const stamp = () => ({ updated_at: new Date().toISOString() })
  return {
    goals: async () => {
      const [g, p, note, profile] = await Promise.all([goals(), projects(), profileNote(), rows<{ identity_statement: string | null }>(db.from('profiles').select('identity_statement').eq('id', me))])
      let kept: { coreValues?: string; antiVisionTraps?: string } = {}
      try { kept = JSON.parse(note?.content || '{}') } catch { /* not ours to read */ }
      return { goals: g, projects: p, self: { identity: profile[0]?.identity_statement ?? '', values: kept.coreValues ?? '', traps: kept.antiVisionTraps ?? '' } as Self }
    },
    saveGoal: async (id: string | null, patch: GoalPatch, main?: boolean) => {
      const out = id ? await rows<Goal>(db.from('goals').update({ ...patch, ...stamp() }).eq('id', id).eq('user_id', me).select()) : await rows<Goal>(db.from('goals').insert({ user_id: me, ...patch }).select())
      if (main === undefined || !out[0]) return
      // Only one goal is the main one.
      if (main) await rows(db.from('goals').update({ is_domino_goal: false }).eq('user_id', me).neq('id', out[0].id).eq('is_domino_goal', true).select('id'))
      await rows(db.from('goals').update({ is_domino_goal: main }).eq('id', out[0].id).select('id'))
    },
    deleteGoal: (id: string) => rows(db.from('goals').delete().eq('id', id).eq('user_id', me).select('id')),
    saveSelf: async (s: Self) => {
      await rows(db.from('profiles').update({ identity_statement: s.identity.trim(), ...stamp() }).eq('id', me).select('id'))
      const note = await profileNote(), content = JSON.stringify({ coreValues: s.values.trim(), antiVisionTraps: s.traps.trim() })
      await rows(note ? db.from('notes').update({ content, ...stamp() }).eq('id', note.id).select('id') : db.from('notes').insert({ user_id: me, title: PROFILE_NOTE, content, note_type: 'blueprint' }).select('id'))
    },

    projects: async () => { const [p, g] = await Promise.all([projects(), goals()]); return { projects: p, goals: g } },
    saveProject: (id: string | null, patch: ProjectPatch) => id ? rows<Project>(db.from('projects').update({ ...patch, ...stamp() }).eq('id', id).eq('user_id', me).select()) : rows<Project>(db.from('projects').insert({ user_id: me, ...patch }).select()),
    addTask: (project: string, title: string) => createTask({ user_id: me, project_id: project, title, status: 'todo', priority: 1, gtd_bucket: 'next_action' }),
    tickTask: (id: string, done: boolean) => updateTaskStatus(id, done ? 'done' : 'todo'),

    notes: async () => (await rows<Note>(db.from('notes').select('*').eq('user_id', me).order('updated_at', { ascending: false }))).filter(n => n.title !== PROFILE_NOTE),
    saveNote: (id: string, patch: { title?: string; content?: string }) => rows(db.from('notes').update({ ...patch, ...stamp() }).eq('id', id).eq('user_id', me).select('id')),
    addNote: async (n: { title: string; content: string; note_type: Note['note_type'] }) => (await rows<Note>(db.from('notes').insert({ user_id: me, ...n }).select()))[0],
    deleteNote: (id: string) => rows(db.from('notes').delete().eq('id', id).eq('user_id', me).select('id')),
  }
}
export type PlansApi = ReturnType<typeof plansApi>
