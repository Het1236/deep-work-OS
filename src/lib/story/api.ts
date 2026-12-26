'use client'
import { createClient } from '@/lib/supabase/client'
import { weekStory, type Story } from './compute'
import { loadWeek } from './load'

export interface StoryApi {
  load(start: string, today: string): Promise<Story>
  // What matters most in the week after this one.
  pick(start: string, text: string): Promise<void>
}

export function storyApi(userId: string): StoryApi {
  const db = createClient()
  return {
    load: async (start, today) => weekStory(await loadWeek(db, userId, start, today)),
    pick: async (start, text) => {
      const { error } = await db.from('journal_entries').upsert({ user_id: userId, entry_type: 'weekly', entry_date: start, next_period_priorities: text }, { onConflict: 'user_id,entry_type,entry_date' })
      if (error) throw error
    },
  }
}
