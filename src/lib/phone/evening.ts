// The evening message. Pure, tested in scripts/test-training.mts.
export function eveningText(o: { payments: number[]; trained: string[]; habitsDone: number; habits: number; url: string }): string {
  const total = Math.round(o.payments.reduce((s, n) => s + n, 0)).toLocaleString('en-IN')
  const held = [
    o.payments.length ? `💸 ${o.payments.length} ${o.payments.length === 1 ? 'payment' : 'payments'}, ₹${total}` : '',
    ...o.trained.map(t => `💪 ${t}`),
    o.habits ? `✅ ${o.habitsDone} of ${o.habits} habits` : '',
  ].filter(Boolean)
  return ['🌙 <b>Close the day</b>', ...held, '', 'Tick your habits, write one line and pick tomorrow’s first thing.', '', `👉 ${o.url}`].join('\n')
}
