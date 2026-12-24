// Calendar days in India for code on the server, whose own clock is five and a half hours behind.
// In the browser use localYmd from nutrition.ts.
const ZONE = 'Asia/Kolkata'
export const indiaDate = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: ZONE })
// A Date whose year, month, day and hour read as India's. Only for calendar arithmetic, never as a moment in time.
export const indiaClock = (d = new Date()) => new Date(d.toLocaleString('en-US', { timeZone: ZONE }))
