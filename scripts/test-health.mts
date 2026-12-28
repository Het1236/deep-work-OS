// Run: node scripts/test-health.mts
process.env.TZ = 'Asia/Kolkata'
const { hold, lowHr, dayLoad, effort } = await import('../src/lib/health/heart.ts')
const { nights, look, clockText, hm } = await import('../src/lib/health/sleep.ts')
const { readNights, readDays } = await import('../src/lib/health/receive.ts')
let failed = 0
const eq = (name: string, a: unknown, e: unknown) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) failed++; console.log(`${ok ? '  ok ' : 'FAIL '} ${name}${ok ? '' : `\n  expected ${JSON.stringify(e)}\n  actual   ${JSON.stringify(a)}`}`) }
/* eslint-disable @typescript-eslint/no-explicit-any */
const fill = (n: number, v: number) => Array(n).fill(v) as number[]

// Heart
eq('a reading lasts ten minutes, not longer', hold([60, ...fill(12, 0)]).filter(Boolean).length, 10)
eq('calmest half hour, one odd reading ignored', lowHr([...fill(100, 60), 31, ...fill(60, 52), ...fill(60, 58)]), 52)
eq('ten-minute readings are enough', lowHr(fill(300, 0).map((_, i) => i % 10 ? 0 : 55)), 55)
eq('barely measured night says nothing', lowHr([...fill(20, 50), ...fill(300, 0)]), null)
const z = { max_hr: 200, resting_hr: 60 }
eq('ordinary day adds no effort', dayLoad(fill(1440, 80), z), { load: 0, covered: 1440 })
eq('steady hour lands near 12', Math.abs(effort(dayLoad([...fill(60, 158), ...fill(300, 70)], z).load!) - 12.5) < 1, true)
eq('no zones, no number', dayLoad(fill(60, 150), null).load, null)
eq('never reaches past 21', effort(99999), 21)

// Nights, in Indian time: 23:30 on the 26th to 07:00 on the 27th
const row = (start: string, end: string, o: any = {}): any => ({ start_at: new Date(`${start}+05:30`).toISOString(), end_at: new Date(`${end}+05:30`).toISOString(), stages: [], low_hr: null, avg_hr: null, spo2_avg: null, spo2_min: null, ...o })
const full = row('2026-12-26T23:30', '2026-12-27T07:00', { stages: [[0, 3600, 4], [3600, 5400, 5], [9000, 600, 1], [9600, 7200, 6], [16800, 10200, 4]], low_hr: 52 })
const [n] = nights([full])
eq('stages add up', [n.date, n.inBed, n.asleep, n.light, n.deep, n.rem, n.awake, n.wakeUps], ['2026-12-27', 450, 440, 230, 90, 120, 10, 1])
eq('a broken night is one night', nights([row('2026-12-26T23:00', '2026-12-27T02:00'), row('2026-12-27T02:40', '2026-12-27T07:00')]).map((x: any) => [x.inBed, x.asleep]), [[480, 440]])
eq('a nap is added to its day', nights([full, row('2026-12-27T14:00', '2026-12-27T14:40')]).map((x: any) => [x.date, x.asleep, x.nap]), [['2026-12-27', 440, 40]])
eq('a nap alone is not a night', nights([row('2026-12-27T14:00', '2026-12-27T15:00')]), [])
eq('clock crosses midnight', [clockText(690), clockText(720), clockText(1140), hm(65)], ['11:30 pm', '12:00 am', '7:00 am', '1h 05m'])

// Ten nights of 7 hours, 23:30 to 06:40 with 10 min awake
const day = (i: number) => `2026-12-${String(i).padStart(2, '0')}`
const many = (last = 54) => Array.from({ length: 10 }, (_, i) => row(`${day(17 + i)}T23:30`, `${day(18 + i)}T06:40`, { stages: [[0, 600, 1], [600, 25200, 4]], low_hr: i === 9 ? last : 54 + (i % 2) }))
const l = look(nights(many()), [], '2026-12-27')
eq('week adds up to 7 hours short', [l.debt, l.need, l.regular?.spread, l.regular?.wake], [420, 525, 0, '6:40 am'])
eq('bedtime moves an hour at most', l.bed, '10:30 pm')
eq('difference matches the numbers shown', (r => r!.now - r!.usual === r!.diff)(look(nights(many(55)), [], '2026-12-27').resting), true)
eq('steady heart is not flagged', [l.resting?.usual, l.resting?.high], [54, false])
eq('eight beats up is flagged', [look(nights(many(62)), [], '2026-12-27').resting?.diff, look(nights(many(62)), [], '2026-12-27').say.title], [8, 'Your heart was working harder last night'])
const two = look(nights(many().slice(8)), [], '2026-12-27')
eq('two nights claim nothing', [two.debt, two.regular, two.resting, two.bed, two.need], [null, null, null, null, 480])
eq('missing night is not zero sleep', look(nights(many().filter((_, i) => i !== 6)), [], '2026-12-27').debt, 360)
eq('no reading today is said plainly', look(nights(many()), [], '2026-12-28').last, null)
eq('effort needs three measured hours', [look([], [{ date: '2026-12-27', steps: 10, load: 100, covered: 60 }], '2026-12-27').today.effort, look([], [{ date: '2026-12-27', steps: 10, load: 200, covered: 900 }], '2026-12-27').need], [null, 500])

// What the phone sends
const now = Date.parse('2026-12-27T08:00:00+05:30'), s = Date.parse(full.start_at), e = Date.parse(full.end_at)
const [ok] = readNights([{ start: s, end: e, stages: [[0, 60, 4], [0, -5, 4], ['x', 1, 1], [99999, 60, 4]], hr: [...fill(80, 55), 999, -3, 'x'], spo2: [97, 95, 0, 400] }], now)
eq('nonsense is left out', [ok.stages, ok.hr.slice(80), ok.low_hr, ok.spo2_avg, ok.spo2_min], [[[0, 60, 4]], [0, 0, 0], 55, 96, 95])
eq('impossible nights are refused', readNights([{ start: e, end: s }, { start: s, end: s + 30 * 3600_000 }, null, 5, { start: now + 9e6, end: now + 9.9e6 }], now), [])
eq('an empty day is not saved', readDays([{ date: '2026-12-27', hr: [], steps: 0 }, { date: 'x', steps: 5 }], z), [])
eq('steps alone are saved', readDays([{ date: '2026-12-27', hr: [], steps: 4200 }], z).map((d: any) => [d.steps, d.load, d.covered]), [[4200, null, 0]])
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0)
