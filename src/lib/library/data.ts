import { createClient } from '@/lib/supabase/client'
import type { LibraryData, LibBook, LibCategory, CuratedBook } from './types'
import { spineFallback } from './shelf'

const supabase = createClient()

type BookRow = Record<string, unknown> & { book_authors?: { position: number; authors: { name: string } | null }[] }

export async function getLibrary(userId: string): Promise<LibraryData> {
  const [cats, books, cur] = await Promise.all([
    supabase.from('lib_categories').select('id,slot,name,emoji,object_kind,keywords').eq('user_id', userId).order('slot'),
    supabase.from('books').select('*, book_authors(position, authors(name))').eq('user_id', userId),
    supabase.from('curated_books').select('*').order('category_slot').order('rank'),
  ])
  if (cats.error) throw cats.error
  if (books.error) throw books.error
  if (cur.error) throw cur.error

  const mapped: LibBook[] = ((books.data || []) as BookRow[]).map(b => {
    const spine = b.spine as LibBook['spine'] | undefined
    return {
      id: b.id as string, title: b.title as string, primary_category_id: b.primary_category_id as string,
      status: b.status as LibBook['status'], cover_url: (b.cover_url as string) ?? null,
      page_count: (b.page_count as number) ?? null, published_year: (b.published_year as number) ?? null,
      description: (b.description as string) ?? null, current_page: (b.current_page as number) ?? 0,
      started_on: (b.started_on as string) ?? null, finished_on: (b.finished_on as string) ?? null,
      rating: (b.rating as number) ?? null, google_volume_id: (b.google_volume_id as string) ?? null,
      ol_work_key: (b.ol_work_key as string) ?? null,
      authors: [...(b.book_authors || [])].sort((x, y) => x.position - y.position).map(x => x.authors?.name).filter((n): n is string => !!n),
      spine: spine?.c1 ? spine : spineFallback(b.title as string),
    }
  })
  const curated = ((cur.data || []) as CuratedBook[]).map(c => ({ ...c, spine: c.spine?.c1 ? c.spine : spineFallback(c.title) }))
  return { categories: (cats.data || []) as LibCategory[], books: mapped, curated }
}

// Mark finished: status read, finished today, progress at the last page.
export async function finishBook(bookId: string, finishedOn: string) {
  const { data: b, error: e1 } = await supabase.from('books').select('page_count,current_page').eq('id', bookId).single()
  if (e1) throw e1
  const { error } = await supabase.from('books').update({
    status: 'read', finished_on: finishedOn, current_page: b?.page_count ?? b?.current_page ?? 0, updated_at: new Date().toISOString(),
  }).eq('id', bookId)
  if (error) throw error
}

export async function rateBook(bookId: string, rating: number) {
  const { error } = await supabase.from('books').update({ rating, updated_at: new Date().toISOString() }).eq('id', bookId)
  if (error) throw error
}
