export type Spine = { c1: string; c2: string; c3?: string; ink?: string }
export type BookStatus = 'want' | 'reading' | 'read' | 'abandoned'
export type LibCategory = { id: string; slot: number; name: string; emoji: string; object_kind: string; keywords: string[] }
export type LibBook = {
  id: string; title: string; authors: string[]; primary_category_id: string; status: BookStatus
  cover_url: string | null; page_count: number | null; published_year: number | null; description: string | null
  spine: Spine; current_page: number; started_on: string | null; finished_on: string | null; rating: number | null
  google_volume_id: string | null; ol_work_key: string | null
}
export type CuratedBook = {
  id: string; category_slot: number; rank: number; title: string; author: string
  google_volume_id: string | null; ol_work_key: string | null
  cover_url: string | null; page_count: number | null; published_year: number | null; blurb: string; spine: Spine
}
export type LibraryData = { categories: LibCategory[]; books: LibBook[]; curated: CuratedBook[] }
