// Life Score. Counts only the parts of life with something recorded; null means nothing to judge.
export type LifeParts = { focus: number | null; habits: number | null; money: number | null; goals: number | null }

const WEIGHT: Record<keyof LifeParts, number> = { focus: 30, habits: 30, money: 25, goals: 15 }

// One part alone is not a picture of a life, so it takes two to give a score.
export function lifeScore(parts: LifeParts): number | null {
  const seen = (Object.keys(WEIGHT) as (keyof LifeParts)[]).filter(k => parts[k] !== null)
  if (seen.length < 2) return null
  return Math.round(seen.reduce((s, k) => s + parts[k]! * WEIGHT[k], 0) / seen.reduce((s, k) => s + WEIGHT[k], 0))
}
