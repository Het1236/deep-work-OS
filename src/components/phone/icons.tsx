const P = {
  sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  rs: 'M7 4h11M7 8.5h11M7 4h4a4.5 4.5 0 0 1 0 9H7l8 7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', body: 'M3 12h4l2.5-6 4 12 2.5-6h5',
  rooms: 'M5 21V11a7 7 0 0 1 14 0v10M9.5 21v-8a2.5 2.5 0 0 1 5 0v8M3 21h18',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
  cam: 'M4 8h3l2-3h6l2 3h3v11H4zM15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0', key: 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM7 10h.01M11 10h.01M15 10h.01M8 14h8',
  book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14', check: 'm5 12.5 4.5 4.5L19 7.5', pen: 'm4 20 1-4L16 5l3 3L8 19z', flag: 'M6 21V4h12l-3 4 3 4H6',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', ask: 'M4 5h16v11H10l-5 4v-4H4z', phone: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2', back: 'm14 5-7 7 7 7', erase: 'M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5',
  cap: 'M2 9l10-5 10 5-10 5zM6 11.5V17c3.5 2.5 8.5 2.5 12 0v-5.5M22 9v6',
  ppl: 'M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M3 20c0-4 2.5-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M17.5 14.5c2.5.5 3.5 2.5 3.5 5.5', moon: 'M19 14.5A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.5z',
}
export type IconName = keyof typeof P

export function Icon({ n, s = 22, w = 1.8 }: { n: IconName; s?: number; w?: number }) {
  return <svg aria-hidden="true" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"><path d={P[n]} /></svg>
}
