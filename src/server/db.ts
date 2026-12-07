import {redis} from '@devvit/web/server'
import type {Me, MeToday, Row} from '../shared/api.ts'
import {fromRankValue, rankValue} from '../shared/levels.ts'

/* keys
   post:<t3>        -> day number of a daily post
   daypost:<day>    -> t3 of that day's post
   lb:<board>       -> sorted set name -> rankValue (daily: first run; levels: best run)
   run:<board>      -> hash name -> "stars,tears" of the ranked run (daily only)
   u:<name>         -> hash last, streak, best, played */

export async function dbPostDay(t3: string): Promise<number | undefined> {
  const v = await redis.get(`post:${t3}`)
  return v == null ? undefined : Number(v)
}
export async function dbDayPost(day: number): Promise<string | undefined> {
  return (await redis.get(`daypost:${day}`)) ?? undefined
}
export async function dbLinkPost(t3: string, day: number): Promise<void> {
  await redis.set(`post:${t3}`, String(day))
  await redis.set(`daypost:${day}`, t3)
}

export async function dbTop(board: string, n = 10): Promise<Row[]> {
  const rows = await redis.zRange(`lb:${board}`, 0, n - 1, {
    by: 'rank',
    reverse: true,
  })
  return rows.map(r => ({name: r.member, ...fromRankValue(r.score)}))
}
export async function dbPlayers(board: string): Promise<number> {
  return redis.zCard(`lb:${board}`)
}
/** 1-based rank, highest first */
export async function dbRank(
  board: string,
  name: string,
): Promise<number | null> {
  const [r, n] = await Promise.all([
    redis.zRank(`lb:${board}`, name),
    redis.zCard(`lb:${board}`),
  ])
  return r == null ? null : n - r
}
export async function dbEntry(
  board: string,
  name: string,
): Promise<{score: number; ms: number} | null> {
  const v = await redis.zScore(`lb:${board}`, name)
  return v == null ? null : fromRankValue(v)
}

/** Adds a result. Daily boards keep the first run, level boards the best. Returns true when the board changed. */
export async function dbAdd(
  board: string,
  name: string,
  score: number,
  ms: number,
  stars: number,
  tears: number,
  firstOnly: boolean,
): Promise<boolean> {
  const old = await redis.zScore(`lb:${board}`, name)
  const v = rankValue(score, ms)
  if (old != null && (firstOnly || old >= v)) return false
  await redis.zAdd(`lb:${board}`, {member: name, score: v})
  if (firstOnly) await redis.hSet(`run:${board}`, {[name]: `${stars},${tears}`})
  return true
}

export async function dbToday(
  board: string,
  name: string,
): Promise<MeToday | null> {
  const e = await dbEntry(board, name)
  if (!e) return null
  const run = (await redis.hGet(`run:${board}`, name)) ?? '1,0'
  return {
    ...e,
    stars: Number(run.split(',')[0]) || 1,
    rank: (await dbRank(board, name)) ?? 0,
  }
}

export async function dbUser(
  name: string,
): Promise<Omit<Me, 'name' | 'today'> & {last: number}> {
  const h = await redis.hGetAll(`u:${name}`)
  return {
    last: Number(h.last ?? -9),
    streak: Number(h.streak ?? 0),
    best: Number(h.best ?? 0),
    played: Number(h.played ?? 0),
  }
}

/** Counts a ranked daily run; the streak grows only when the run is on its own day. */
export async function dbCountDay(
  name: string,
  day: number,
  today: number,
): Promise<number> {
  const u = await dbUser(name)
  let streak = u.streak
  if (day === today) {
    if (u.last === day) return streak
    streak = u.last === day - 1 ? streak + 1 : 1
    await redis.hSet(`u:${name}`, {
      last: String(day),
      streak: String(streak),
      best: String(Math.max(u.best, streak)),
      played: String(u.played + 1),
    })
  } else {
    await redis.hSet(`u:${name}`, {played: String(u.played + 1)})
  }
  return streak
}

/** streak as it stands today (0 when the chain broke before yesterday) */
export function liveStreak(
  u: {last: number; streak: number},
  today: number,
): number {
  return u.last >= today - 1 ? u.streak : 0
}
