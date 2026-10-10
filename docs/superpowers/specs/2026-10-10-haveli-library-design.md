# The Haveli Library — Design

**Date:** 2026-10-10
**Status:** Draft, awaiting user review
**Sub-project:** 2 of 2 (sub-project 1 = bank SMS auto-logging, shipped)
**Approved prototype:** `docs/superpowers/specs/assets/library-prototype/index.html` (open directly in a browser).
It is the visual and motion reference for everything below. Where this spec and the prototype disagree, this spec wins.

## Goal

Build a personal book library at `/library` that feels like walking through a real vintage Rajasthani haveli.
It does three jobs:

1. **Keeps every book Het owns, is reading, or wants to read.** Each book is filed automatically into a genre, and every author is recorded.
2. **Shows the best books in each genre that Het hasn't read**, from curated, verified lists, plus personal suggestions based on his reading pattern.
3. **Tracks reading sessions**, from the app or from Telegram, and turns them into reading-pattern insights.

## Non-goals (v1)

- Real-time 3D (Three.js). The house is photographic 2.5D: photos plus layered light, parallax and camera moves.
- More than 8 genres. Each genre is tied to a photographed niche; see *Genres* below.
- Social features, Goodreads sync, e-book reading, notes beyond a free-text field.
- Touching the AI Report or Group features.

## Experience

### The hall (two wings)
- Two photographic wings, both 2752×1536:
  - **Surya Mahal** (east wing, morning light) — `hallA.jpg`.
  - **Sandhya Mahal** (west wing, dusk) — `hallB.jpg`.
- The 4 nearest bookcase niches in each wing are the 8 genres. They are clickable hotspots defined in photo-pixel coordinates and carried by the same transform as the photo, so they stay aligned under every camera move and resize.
- **Living light:** flickering lantern glows (screen blend), sun rays in Surya Mahal, floating dust (canvas, paused when hidden), and mouse depth-parallax.
- **Walking:** ← → keys, the dock, or tapping a niche moves the camera toward it (deeper push-in for farther niches).
- **Door travel between the wings.** Each hall has a door at the centre of the far end of the corridor, measured on the photos:
  - Surya Mahal: an open doorway, x 1295–1430, y 696–918
  - Sandhya Mahal: a carved door under the arch, x 1700–1830, y 680–895
  
  Hovering a door gives it a gold frame and a warm light spill, and a label says "Walk to <other wing>". Clicking it runs the transition (about 3.2 s):
  1. The camera walks down the corridor into the doorway (1.5 s).
  2. From 0.85 s, warm light floods through the door until it fills the screen.
  3. Behind the light, the wings swap and you appear just inside the other wing's door; the camera eases back while the light fades and the wing's name fades in.
  
  You land on that wing's first genre. Crossing wings from the dock or the ← → keys always uses this same door walk. Niches, doors and the dock are disabled while travelling, and genre labels are suppressed until you arrive. Under reduced motion this becomes a plain cross-fade through the light colour.
- **Hover:** a gold rim and warm light on the arch, plus a label (genre, counts) placed in screen space so it stays readable. Labels never appear while a shelf is open.
- The generator watermark in each photo's bottom-right corner is excluded by the camera's crop bounds.

### The long bookcase (inside a genre)
- Clicking a niche: the camera dives into the arch (about 650 ms), the hall blurs and darkens, and the **five-bay carved teak wall** (`longshelf.jpg`) fades in.
- Each bay has 4 compartments: the arched top plus 3 shelves. Their positions are measured in photo pixels and stored in config.
- Bay roles: `[house · genre object] [best-sellers] [YOUR BOOKS — centre lantern] [best-sellers] [house · plant]`.
- Your books fill the **lit arch compartment of the centre bay first**, spilling down a shelf once a compartment is about 75% full.
- Best-sellers you don't own are desaturated (full colour on hover). Old volumes from "the house" fill every gap. They are decorative, not interactive, and always look the same for a given genre.
- Book spines use real proportions (about 0.26 cm per photo pixel, so a 300-page book is about 30 px thick). Spines are colour-graded into the photo with a multiply layer.
- The wall is wider than the screen. It opens centred on your bay; you drag, scroll or swipe to walk along it.
- **Book card:** click to open, and it stays open until you click outside or press Esc (a ✕ button on phones). Hover only lifts the spine 10 px. Moving the mouse never swaps books.

### Add a book
1. **＋ Add book** opens a glass sheet with a brass edge. Search runs as you type; results show cover, author · year · pages, and the genre chip.
2. Picking a result: the cover swings in, the subjects appear one by one ("reading the book's subjects…"), then the matched genre and its wing and niche. A ✦ marks a new author. Tapping the genre chip lets you change it before saving.
3. Status: *Want to read*, *Reading* or *Finished*. **Place it on the shelf** closes the sheet, walks the camera to the genre's niche (crossing wings if needed) and opens the wall. The neighbouring books slide apart (650 ms), the new book drops in with a spring bounce (1150 ms), dust rises and the centre lantern flares. A toast confirms and the header count bumps.

### Finish a book
From the card of a book being read, **✓ Mark as finished**:
1. The 3D book makes a full turn (1400 ms).
2. At 700 ms a red double-ruled **"FINISHED · पूर्ण · date" seal** stamps the cover, and the card shakes (desktop only).
3. At 760 ms about 160 **marigold petals** tumble down a full-screen canvas.
4. At 1300 ms the status becomes *Finished · date* with 5 pop-in stars; tapping one saves the rating.
5. On closing the card, the spine's ribbon turns gold and a light glint runs along it 3 times.

### Reduced motion
Under `prefers-reduced-motion`: no camera dives or walks (cross-fade instead), no petals, no dust, no spin. The seal appears without scaling; books appear in place.

### Phones
- The hall chrome compacts and the action buttons move above the dock.
- The long bookcase fits height and shows about one bay; you swipe to walk.
- The book card becomes a full-screen scroll view with a ✕ button.
- The add sheet stacks: cover above the details.

## Genres

Eight genres, each tied to a niche (wing, slot):

| # | Genre | Wing · slot | Shelf object |
|---|---|---|---|
| 0 | 🕉️ Spirituality & Hindu Thought | Surya · 1 | diya |
| 1 | 🔥 Mental Toughness | Surya · 2 | hourglass |
| 2 | 🏃 Endurance & Sport Science | Surya · 3 | 42K medal |
| 3 | 🏆 Athlete Memoirs | Surya · 4 | basketball |
| 4 | 🧠 Focus & Productivity | Sandhya · 1 | plant |
| 5 | ♟️ Power, Strategy & Psychology | Sandhya · 2 | chess king |
| 6 | 📖 Indian Fiction & Mythology | Sandhya · 3 | lamp |
| 7 | 🔬 Science & Health | Sandhya · 4 | plant |

- Genres can be **renamed and re-emoji'd**, but there are always exactly 8 in v1.
- A book belongs to **one primary genre** (which shelf it stands on) and may carry **secondary genres** (e.g. Hidden Hindu: Indian Fiction primary, Spirituality secondary). Secondary genres count only in insights and
  suggestion scoring. The book appears on one wall only, because a faded spine already means "best-seller you don't own".

## Data model (Supabase, all with owner-only RLS like the rest of Life OS)

```
lib_categories   id, user_id, slot smallint (0-7, unique per user), name, emoji, object_kind,
                 keywords text[]   -- subject keywords used for auto-filing
authors          id, user_id, name, name_key (lowercased, unaccented; unique per user), created_at
books            id, user_id, title, subtitle, primary_category_id → lib_categories,
                 status ('want'|'reading'|'read'|'abandoned'),
                 isbn13, google_volume_id, ol_work_key, cover_url, page_count, published_year,
                 description, subjects text[], spine jsonb {c1,c2,c3?,ink?},
                 current_page int default 0, started_on date, finished_on date,
                 rating smallint 1-5, notes text, created_at, updated_at
                 unique (user_id, google_volume_id) where google_volume_id is not null
book_authors     book_id, author_id, position  (pk book_id+author_id)
book_categories  book_id, category_id          (secondary genres)
reading_sessions id, user_id, book_id, read_on date (IST), from_page int null, to_page int null,
                 pages int generated (to_page - from_page, null for minutes-only sessions), minutes int null,
                 check (to_page is not null or minutes is not null),
                 source ('app'|'telegram'), created_at
curated_books    id, category_slot smallint, rank smallint, title, author, isbn13,
                 google_volume_id, cover_url, page_count, published_year, blurb,
                 verified_at   -- global (no user_id): select-all, write via service role only
```

- Adding a curated best-seller to your library creates a `books` row. The curated row stays, and the wall hides it once you own it (matched by `google_volume_id`, falling back to normalised title + author).
- `current_page` always equals the latest page-based session's `to_page`, so a session update is a single insert plus one update.
  Minutes-only sessions count toward streaks and time, not pages.

## Book data, covers and spine colours

- **Search:** `GET /api/library/search?q=` calls Google Books `volumes?q=` (optional `GOOGLE_BOOKS_API_KEY`), falling back to the Open Library `search.json`. It returns normalised results: title, authors, year, pages, cover, subjects/categories, volume id and ISBN-13.
- **Covers are never derived from guessed ISBNs.** In the prototype, a typed-in ISBN for Hidden Hindu returned the wrong book's cover. Covers come only from the search result the user picked. With no cover, the designed typographic fallback cover is used.
- **Spine colours:** on save, the server fetches the cover once and uses `sharp` to extract a dark/light pair (`c1`, `c2`) and a text colour with enough contrast. The pair is stored in `books.spine`. With no cover, colours come from a deterministic hash of the title into a curated leather palette.

## Auto-filing into a genre

1. **Keyword pass (pure function, tested):** match the book's subjects, categories and description against each category's `keywords`. The highest score wins if it clears a threshold and beats the runner-up by a margin.
2. **AI pass:** if the keyword pass is unsure, Groq (`openai/gpt-oss-120b`, JSON mode) is given the 8 genre names plus the book metadata. It returns `{primary, secondary[], confidence}`.
3. The sheet shows the result. The user can tap the genre chip to change it, and that choice is saved. If the AI fails, the sheet asks the user to pick from the 8 genres, so a book is never blocked from being added.

## Best-seller lists (curated)

- 15–25 books per genre, researched once by a **Sonnet research subagent** from long-running best-seller and canon lists that fit the genre.
- Every entry is **verified against Google Books**: the title and author must match and the cover must load. Unverifiable entries are dropped.
- The result is stored in `curated_books` with `verified_at`. A refresh is a manual script, never a live API call at page load.

## Personal suggestions

- **Score** each unowned curated book by:
  - genre weight (from read and reading books, rating-weighted, recent books count more),
  - author affinity (you rated another book by the same author 4★ or more),
  - subject overlap with your top-rated books.
- The top 6 are shown as "For you" on each wall: the first best-seller slots of the side bays carry a subtle ✦ marker.
- Each suggestion has a one-line reason ("because you finished Endure and rated it 5★"). The reason is generated by Groq in a batch and cached for 7 days per book.

## Reading sessions and insights

- **Logging:**
  - In the app: the book card of a book you're reading has *Log reading* (to-page or minutes).
  - On Telegram, through a new capture-engine module, `reading`. Examples:
    - `read mindset to 142` → session from current_page to 142
    - `read 30 min endure` → minutes-only session
    - `finished mindset` → status read, finished today; the bot asks for a 1–5 rating with inline buttons
    - `started do hard things` → status reading, started today
  - Book matching is fuzzy over your own books, with books being read ranked first. If two books are equally likely, the bot asks with buttons.
  - The Telegram reply shows progress, % complete and the predicted finish date, with the standard undo (`u:rsession:<id>`).
- **Insights** (an "Insights" panel over the hall):
  - pages per week (12-week bars)
  - reading streak
  - a GitHub-style heatmap of reading days
  - genre mix over time
  - average days per book and pages per day
  - completion rate
  - favourite authors
  - per-book predicted finish date = remaining pages ÷ 14-day average pages per day
- The morning Telegram agenda gains one line when a book is being read: "📖 Mindset · p.198/320 · on pace for Oct 19".

## Architecture

- Route: `src/app/(dashboard)/library/`, added to the Sidebar and the CommandPalette after Budget.
- Components:
  - `Hall` (wings, camera, hotspots, dust)
  - `Bookcase` (wall, compartments, packing)
  - `BookSpine`
  - `BookCard` (3D card, finish sequence)
  - `AddBookSheet`
  - `Petals`
  - `InsightsPanel`
- Pure modules (no React, tested with `node scripts/test-library.mts`) in `src/lib/library/`:
  - `layout.ts` — niche and compartment geometry, the camera maths, `packBay`
  - `classify.ts` — keyword genre scoring
  - `match.ts` — fuzzy title matching for Telegram
  - `stats.ts` — streaks, pace, predicted finish, genre mix
  - `spine.ts` — palette fallback
- Data access: `src/lib/library/data.ts` (client) and API routes under `src/app/api/library/` (search, classify, spine palette, suggestions).
- Assets in `public/library/`: each photo as AVIF + WebP at 2752 and 1600 widths (~250 KB each). The current wing loads eagerly; the other wing and the wall preload after first paint.
- Motion is CSS transitions and keyframes as in the prototype. `framer-motion` (already installed) is used only for the sheet and card mount/unmount.

## Performance rules (learned while prototyping)

- Never leave a full-screen `backdrop-filter` mounted while hidden. The blur layer exists only while a card or sheet is open, and fades with opacity.
- Pause infinite animations (book float, dust, petals) when hidden. Stop the dust loop entirely inside a shelf.
- Once the hall is fully covered by the bookcase, set it to `visibility:hidden`.
- Open overlays with a short timer, not `requestAnimationFrame`, because rAF is paused in background tabs.
- Target: 60 fps camera moves on a mid-range Android phone, and the hall readable within 1.5 s on 4G.

## Error handling

- Search failure: an inline message in the sheet plus manual entry (title, author, pages).
- Cover or spine extraction failure: fallback cover and palette, and the save still succeeds.
- Classification failure: pick a genre manually.
- Telegram parse ambiguity: buttons, never a guess.
- Undoing a session removes the row and recomputes `current_page` from the remaining sessions.

## Testing

- `node scripts/test-library.mts` fixtures:
  - `packBay` spill rules
  - camera crop clamping
  - keyword classification on the 10 seed books and the curated set
  - fuzzy matching ("mindset", "do hard", "science of running")
  - streak and pace edge cases (IST date boundaries)
- `npx tsc --noEmit` and `npm run build`.
- Browser verification on desktop and phone widths:
  - niche alignment over both photos
  - add flow end to end
  - finish flow
  - reduced-motion mode
- Telegram: live tests of the `reading` module on prod, then cleanup.

## Seed data

Het's existing books are seeded at launch:
- **Finished:** The Hidden Hindu 1–3, Deep Work
- **Reading:** Mindset
- **Want to read:** The 48 Laws of Power, The Art of Seduction, Do Hard Things, Endure, The Science of Running

Each goes through the real search, so it gets correct covers and volume ids.

## Rollout

1. Schema, assets (converted photos), curated lists (research subagent + verification), and seeding Het's books.
2. Hall and bookcase read-only, rendering real data.
3. Book card and finish flow.
4. Add-book flow (search, classify, spine palette, arrival animation).
5. Reading sessions in the app, plus the Telegram `reading` module and the agenda line.
6. Suggestions and the Insights panel.
