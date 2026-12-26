'use client'
import { createClient } from '@/lib/supabase/client'
import { clarifyTask, createProject, createTask, createPlannerBlock, deletePlannerBlock, deleteTask, ensureSeedContexts, updatePlannerBlock, updateTaskStatus } from '@/lib/data'
import { getDayPlan } from '@/lib/fitness/data'
import type { DayPlan, GtdContext, PlannerBlock, Project, Task, TimeBlock } from '@/lib/types'
import { oldBlock, type OldBlock } from './compute'

export type PlanData = { from: string; to: string; tasks: Task[]; blocks: PlannerBlock[]; old: OldBlock[]; projects: Project[]; contexts: GtdContext[] }
export type TaskPatch = Partial<Task> & Pick<Task, 'gtd_bucket' | 'title'>
export type BlockDraft = Pick<PlannerBlock, 'block_date' | 'start_slot' | 'end_slot' | 'title' | 'task_id' | 'project_id' | 'block_type'>
export interface PlanApi {
  load(from: string, to: string): Promise<PlanData>
  routine(day: string): Promise<DayPlan>
  addTask(title: string, date: string | null): Promise<Task>
  saveTask(id: string, patch: TaskPatch): Promise<void>
  done(id: string, done: boolean): Promise<void>
  removeTask(id: string): Promise<void>
  addProject(title: string): Promise<string>
  addBlock(b: BlockDraft): Promise<void>
  saveBlock(id: string, b: Partial<BlockDraft>): Promise<void>
  removeBlock(id: string): Promise<void>
}

export function planApi(userId: string): PlanApi {
  const db = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = <T>(q: PromiseLike<{ data: any; error: any }>) => Promise.resolve(q).then(r => { if (r.error) throw r.error; return (r.data ?? []) as T })
  return {
    async load(from, to) {
      const [tasks, blocks, old, projects, contexts] = await Promise.all([
        rows<Task[]>(db.from('tasks').select('*').eq('user_id', userId).or(`status.neq.done,and(scheduled_date.gte.${from},scheduled_date.lte.${to})`)),
        rows<PlannerBlock[]>(db.from('planner_blocks').select('*').eq('user_id', userId).gte('block_date', from).lte('block_date', to).order('start_slot')),
        rows<TimeBlock[]>(db.from('time_blocks').select('*').eq('user_id', userId).gte('start_time', `${from}T00:00:00Z`).lte('start_time', `${to}T23:59:59Z`)),
        rows<Project[]>(db.from('projects').select('*').eq('user_id', userId).order('created_at', { ascending: false })),
        ensureSeedContexts(userId).catch(e => { console.error('plan: places did not load', e); return [] as GtdContext[] }),
      ])
      return { from, to, tasks, blocks, old: old.map(oldBlock), projects, contexts }
    },
    routine: day => getDayPlan(userId, day),
    addTask: async (title, date) => await createTask({ user_id: userId, title, status: 'todo', priority: 0, ...(date ? { scheduled_date: date, gtd_bucket: 'calendar' } : { gtd_bucket: 'inbox' }) }) as Task,
    saveTask: async (id, patch) => { await clarifyTask(id, patch) },
    done: (id, done) => updateTaskStatus(id, done ? 'done' : 'todo'),
    removeTask: deleteTask,
    addProject: async title => (await createProject({ user_id: userId, title, status: 'active' }) as Project).id,
    addBlock: async b => { await createPlannerBlock({ user_id: userId, ...b }) },
    saveBlock: async (id, b) => { await updatePlannerBlock(id, b) },
    removeBlock: deletePlannerBlock,
  }
}
