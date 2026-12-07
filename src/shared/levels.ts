/* Lapis Peel rules shared by server and client.
   [layers, max pieces per layer, extra par seconds] per world (v2 numbers). Must match WORLDS in game-src/lapis.src.js
   (src/shared/levels.test.ts checks it). */
export const LEVELS: readonly (readonly [number, number, number])[][] = [
  [
    [5, 2, 0],
    [6, 3, 0],
    [6, 3, 0],
    [7, 4, 0],
    [7, 4, 0],
    [8, 5, 6],
    [8, 5, 6],
    [9, 6, 6],
  ],
  [
    [10, 3, 0],
    [11, 3, 0],
    [12, 4, 2],
    [12, 4, 3],
    [13, 5, 4],
    [14, 5, 4],
    [15, 6, 5],
    [16, 7, 6],
  ],
  [
    [3, 2, 2],
    [4, 2, 2],
    [4, 3, 3],
    [5, 3, 3],
    [5, 4, 4],
    [6, 4, 4],
    [6, 5, 5],
    [7, 6, 6],
  ],
]

export const WORLD_NAMES = [
  'Kue lapis',
  'Lapis legit',
  'Lapis Surabaya',
] as const
/* palettes per world, same order as the game */
export const PALS: readonly (readonly string[])[][] = [
  [
    ['#f27ba3', '#fff1e2'],
    ['#58b862', '#fbf5df'],
    ['#e8445a', '#f6c945', '#58b862', '#fff1e2', '#4aa3df'],
    ['#8e62c4', '#fff1e2', '#f27ba3'],
  ],
  [
    ['#d29a3c', '#6b3d1f'],
    ['#e2b45a', '#5a3119', '#f0d9a8'],
    ['#d29a3c', '#3f7d3a'],
  ],
  [
    ['#f2c14e', '#6b3e26'],
    ['#f2c14e', '#f6d98c'],
    ['#86c46e', '#f2c14e'],
    ['#6b3e26', '#f2c14e', '#c98a4b'],
  ],
]
export const JAM = ['#b4233c', '#d9781c', '#b4233c', '#7a1f3d']

/* Day 1 is 2026-12-07 (UTC). A new cake every day at 00:00 UTC. */
const DAY0 = Date.UTC(2026, 11, 6)
export function dayNumber(ms: number = Date.now()): number {
  return Math.floor((ms - DAY0) / 86400000)
}
export function dayDate(day: number): string {
  return new Date(DAY0 + day * 86400000).toISOString().slice(0, 10)
}

export type DailyDef = {
  id: string
  day: number
  date: string
  wi: number
  li: number
  pal: number
  seed: number
  name: string
  layers: number
}

/* difficulty follows the week: gentle Monday, toughest Sunday (index into the world's 8 levels) */
const TIER = [6, 2, 3, 3, 4, 4, 5] // by UTC weekday, Sunday first

function mix(n: number): number {
  let t = (n + 0x6d2b79f5) | 0
  t = Math.imul(t ^ (t >>> 15), 1 | t)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return (t ^ (t >>> 14)) >>> 0
}

export function dailyDef(day: number): DailyDef {
  const wi = (((day - 1) % 3) + 3) % 3
  const wd = new Date(DAY0 + day * 86400000).getUTCDay()
  const li = TIER[wd] ?? 3
  const pals = PALS[wi]!
  const pal = mix(day * 31 + 7) % pals.length
  return {
    id: `d${day}`,
    day,
    date: dayDate(day),
    wi,
    li,
    pal,
    seed: (mix(day * 7919 + 101) % 1000000) + 1,
    name: WORLD_NAMES[wi]!,
    layers: LEVELS[wi]![li]![0],
  }
}

export type BoardInfo = {pieces: number; par: number; maxPieces: number}

function info(n: number, m: number, x: number): BoardInfo {
  const bases: number[] = []
  for (let r = 0; r < n; r++) {
    const c = 1 + Math.floor((r * (m - 1)) / Math.max(1, n - 1))
    for (let k = 0; k < c; k++) bases.push(100 * (1 + 0.15 * r))
  }
  let max = 0
  bases.forEach((b, i) => {
    max += Math.round(b * 1.5 * (1 + 0.1 * Math.min(i, 20)))
  })
  return {pieces: bases.length, par: bases.length * 1.4 + 2 + x, maxPieces: max}
}

/* board ids: "w1-3" (levels, best per user) or "d12" (daily cake 12) */
export function boardInfo(id: string): BoardInfo | undefined {
  let m = /^w([1-3])-([1-8])$/.exec(id)
  if (m) {
    const [n, mm, x] = LEVELS[+m[1]! - 1]![+m[2]! - 1]!
    return info(n, mm, x)
  }
  m = /^d([1-9][0-9]{0,4})$/.exec(id)
  if (m) {
    const d = dailyDef(+m[1]!)
    const [n, mm, x] = LEVELS[d.wi]![d.li]!
    return info(n, mm, x)
  }
  return undefined
}

export type Result = {score: number; ms: number; stars: number; tears: number}

/* undefined when the result is possible on this board, otherwise the reason (same rules as lp_check_score) */
export function checkScore(L: BoardInfo, r: Result): string | undefined {
  const ints = [r.score, r.ms, r.stars, r.tears].every(
    v => Number.isInteger(v) && v >= 0,
  )
  if (!ints) return 'That score does not look right.'
  const bonusMax = Math.round(Math.max(0, L.par - r.ms / 1000) * 25)
  if (r.ms < L.pieces * 150 || r.ms > 3600000)
    return 'That time does not look right.'
  if (r.stars < 1 || r.stars > 3 || r.tears > L.pieces)
    return 'That score does not look right.'
  if (r.score < L.pieces * 25 || r.score > L.maxPieces + bonusMax + L.pieces)
    return 'That score does not look right.'
  if (r.stars === 3 && (r.tears > 0 || r.ms > Math.ceil(L.par * 1000)))
    return 'That score does not look right.'
  if (r.stars >= 2 && r.tears > 1) return 'That score does not look right.'
  return undefined
}

/* sorted-set score: higher points first, then faster time */
export function rankValue(score: number, ms: number): number {
  return score * 1e7 + (1e7 - 1 - Math.min(ms, 1e7 - 1))
}
export function fromRankValue(v: number): {score: number; ms: number} {
  const score = Math.floor(v / 1e7)
  return {score, ms: 1e7 - 1 - (v - score * 1e7)}
}
