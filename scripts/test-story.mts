// Run: node scripts/test-story.mts
import { storyText, storyWeek, weekLabel, weekStory, type WeekData } from '../src/lib/story/compute.ts'

let failed = 0
function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ok  ${name}`)
  else { failed++; console.log(`FAIL  ${name}\n      expected ${e}\n      actual   ${a}`) }
}
/* eslint-disable @typescript-eslint/no-explicit-any */
const S = '2026-12-13' // a Sunday
const base: WeekData = { start: S, today: '2026-12-20', money: { txns: [], cats: [{ id: 'f', name: 'Food' }, { id: 't', name: 'Travel' }] }, training: { trained: [], bests: [] }, focus: [], habits: [], tasks: [], pages: [], notes: { days: [], picked: '', picking: '' }, ahead: null }
const tx = (txn_date: string, amount: number, o: any = {}): any => ({ type: 'expense', txn_date, amount, category_id: 'f', note: 'Lunch', ...o })
const money = (txns: any[], o: Partial<WeekData> = {}) => weekStory({ ...base, ...o, money: { ...base.money!, txns } })
const get = (s: ReturnType<typeof weekStory>, key: string) => s.scenes.find(x => x.key === key)
const day = (date: string, minutes: number, kg = 0, km = 0) => ({ date, title: 'x', minutes, kg, km })

console.log('which week')
eq('Sunday to Tuesday tell the finished week', ['2026-12-20', '2026-12-21', '2026-12-22'].map(storyWeek), [S, S, S])
eq('Wednesday to Saturday tell this one', ['2026-12-23', '2026-12-26'].map(storyWeek), ['2026-12-20', '2026-12-20'])
eq('names', [weekLabel(S), weekLabel('2026-11-29'), weekLabel('2026-12-27')], ['13 to 19 December', '29 November to 5 December', '27 December to 2 January'])

console.log('money')
eq('nothing recorded, no story', weekStory(base).scenes, [])
let s = money([tx('2026-12-08', 500), tx('2026-12-14', 300), tx('2026-12-20', 999), tx('2026-12-05', 999), tx('2026-12-15', 50, { note: 'Balance adjustment' }), tx('2026-12-15', 70, { type: 'transfer' })])
eq('only this week and the one before', [get(s, 'money')?.title, get(s, 'money')?.sub], ['You spent ₹200 less than the week before', '₹300 in 1 payment. It was ₹500 before.'])
eq('one category needs no breakdown', get(s, 'where'), undefined)
eq('bars, one per day', get(s, 'money')?.bars?.map(b => [b.label, b.value, b.strong]), [['Sun', '', false], ['Mon', '300', true], ['Tue', '', false], ['Wed', '', false], ['Thu', '', false], ['Fri', '', false], ['Sat', '', false]])
eq('nothing before', get(money([tx(S, 40)]), 'money')?.title, 'You spent ₹40')
eq('the same', get(money([tx(S, 40), tx('2026-12-06', 40)]), 'money')?.title, 'You spent the same as the week before')
eq('spending only before is not a story', money([tx('2026-12-08', 500)]).scenes, [])
s = money([tx('2026-12-08', 500), tx('2026-12-11', 700), tx(S, 100)], { today: '2026-12-16' })
eq('half a week is compared with the same half', [s.live, get(s, 'money')?.title], [true, 'You spent ₹400 less than the same days last week'])
s = money([tx(S, 300), tx('2026-12-15', 200, { category_id: 't', note: 'Auto' })])
eq('most', [get(s, 'where')?.title, get(s, 'where')?.sub, get(s, 'where')?.rows?.map(r => r.value)], ['Most of it went on Food', 'The biggest payment was ₹300, Lunch, on Sunday.', ['₹300', '₹200']])
s = money([tx(S, 300, { category_id: null, note: 'a/c XX1234' }), tx('2026-12-15', 200)])
eq('not sorted, no raw account name', [get(s, 'where')?.title, get(s, 'where')?.sub], ['₹300 is not sorted yet', 'The biggest payment was ₹300 on Sunday.'])

s = weekStory({ ...base, money: { cats: [{ id: 'm', name: 'Misc' }, { id: 'f', name: 'Food' }], txns: [tx(S, 900, { category_id: 'm' }), tx(S, 100)] } })
eq('Misc is not an answer', get(s, 'where')?.title, '₹900 is only marked Misc')

console.log('training and focus')
s = weekStory({ ...base, training: { trained: [day('2026-12-07', 40), day('2026-12-14', 50, 4000.4), day('2026-12-14', 30, 0, 5.24), day('2026-12-16', 45, 1000)], bests: [{ title: 'Row', kg: 50, reps: 8, before: 45 }, { title: 'Curl', kg: 12, reps: 10, before: 10 }, { title: 'New lift', kg: 99, reps: 1, before: 0 }, { title: 'Press', kg: 40, reps: 5, before: 60 }] } })
eq('days, not sessions', [get(s, 'training')?.title, get(s, 'training')?.sub], ['You trained on 2 days', '5,000 kg lifted and 5.2 km run. It was 1 day the week before.'])
eq('biggest jump, never a first try', [get(s, 'best')?.title, get(s, 'best')?.sub, get(s, 'best')?.lines], ['Your heaviest Curl yet', '12 kg for 10 reps. Your best before was 10 kg.', ['Row: 45 kg to 50 kg']])
s = weekStory({ ...base, focus: [{ date: '2026-12-09', minutes: 60 }, { date: S, minutes: 30 }, { date: '2026-12-17', minutes: 90 }] })
eq('focus', [get(s, 'focus')?.title, get(s, 'focus')?.sub], ['Thursday was your clearest day', '1 h 30 min of focus, out of 2 h in all. It was 1 h the week before.'])

console.log('the rest')
s = weekStory({ ...base, habits: [{ name: 'Gym', date: S }, { name: 'Gym', date: S }, { name: 'Gym', date: '2026-12-15' }, { name: 'Read', date: S }], tasks: ['a'], pages: [{ date: S, pages: 1 }, { date: S, pages: 11 }] })
eq('a habit counts once a day', [get(s, 'habits')?.title, get(s, 'habits')?.rows?.map(r => r.value)], ['Gym, on 2 days', ['2 days', '1 day']])
eq('one of each', [get(s, 'tasks')?.title, get(s, 'reading')?.title, get(s, 'reading')?.sub], ['You finished 1 task', 'You read 12 pages', 'On 1 day.'])
eq('opens with the facts', get(s, 'open')?.lines, ['3 habits ticked', '1 task finished', '12 pages read'])
const felt = (days: any[]) => get(weekStory({ ...base, notes: { days, picked: 'Rest', picking: '' } }), 'felt')
eq('best day and its line', [felt([{ date: S, energy: 2, line: 'Slow' }, { date: '2026-12-14', energy: 4, line: 'Fast' }])].map(f => [f?.title, f?.quote]), [['Monday felt best', 'Fast']])
eq('one day', felt([{ date: S, energy: 1, line: '' }])?.title, 'Sunday felt rough')
eq('only words', [felt([{ date: S, energy: null, line: ' Hi ' }])].map(f => [f?.title, f?.quote, f?.bars]), [['In your own words', 'Hi', undefined]])
s = weekStory({ ...base, tasks: ['a <b>'], money: null, notes: { days: [], picked: 'Rest', picking: 'Run' } })
eq('says what is missing and what was wanted', [s.missing, s.scenes[0].sub, s.picking], [['Money'], 'What you wanted most: Rest', 'Run'])
eq('message', storyText(s, 'U', t => t.toUpperCase()), '📖 <b>Your week, 13 to 19 December</b>\n• YOU FINISHED 1 TASK\n\nPlay the story and pick what matters next: U')
eq('no message for an empty week', storyText(weekStory(base), 'U', t => t), null)

console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
