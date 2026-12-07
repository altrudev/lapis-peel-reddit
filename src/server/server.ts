import {once} from 'node:events'
import type {IncomingMessage, ServerResponse} from 'node:http'
import {context, reddit, redis} from '@devvit/web/server'
import type {
  PartialJsonValue,
  TriggerResponse,
  UiResponse,
} from '@devvit/web/shared'
import {
  type BoardRsp,
  Endpoint,
  EndpointMethod,
  type ErrorRsp,
  type InitRsp,
  type SubmitReq,
  type SubmitRsp,
} from '../shared/api.ts'
import {boardInfo, checkScore, dailyDef, dayNumber} from '../shared/levels.ts'
import {
  dbAdd,
  dbCountDay,
  dbDayPost,
  dbLinkPost,
  dbPlayers,
  dbPostDay,
  dbRank,
  dbToday,
  dbTop,
  dbUser,
  liveStreak,
} from './db.ts'
import {setupCommunity} from './setup.ts'

type AnyRsp =
  | InitRsp
  | BoardRsp
  | SubmitRsp
  | UiResponse
  | TriggerResponse
  | ErrorRsp

class HttpError extends Error {
  readonly status: number
  constructor(msg: string, status = 400) {
    super(msg)
    this.status = status
  }
}

export async function onReq(
  reqMsg: IncomingMessage,
  rspMsg: ServerResponse,
): Promise<void> {
  try {
    await route(reqMsg, rspMsg)
  } catch (err) {
    if (err instanceof HttpError) {
      writeJson<ErrorRsp>(
        err.status,
        {error: err.message, status: err.status},
        rspMsg,
      )
      return
    }
    console.error(`server error; ${err instanceof Error ? err.stack : err}`)
    writeJson<ErrorRsp>(
      500,
      {error: 'Something went wrong. Please try again.', status: 500},
      rspMsg,
    )
  }
}

async function route(
  reqMsg: IncomingMessage,
  rspMsg: ServerResponse,
): Promise<void> {
  const url = new URL(reqMsg.url ?? '/', 'http://x')
  const endpoint = url.pathname.slice(1) as Endpoint
  const method = EndpointMethod[endpoint]

  let rsp: AnyRsp
  if (method !== reqMsg.method) {
    rsp = {error: 'not found', status: 404}
  } else {
    switch (endpoint) {
      case Endpoint.Init:
        rsp = await routeInit()
        break
      case Endpoint.Board:
        rsp = await routeBoard(url.searchParams.get('id') ?? '')
        break
      case Endpoint.Submit:
        rsp = await routeSubmit(await readJson<SubmitReq>(reqMsg))
        break
      case Endpoint.OnMenuNewPost:
        rsp = await routeMenuNewPost()
        break
      case Endpoint.OnMenuSetup: {
        const r = await setupCommunity()
        rsp = {
          showToast: {
            text: r.failed.length
              ? `Could not set: ${r.failed.join(', ')}. Done: ${r.done.join(', ') || 'nothing new'}.`
              : r.done.length
                ? `Set up: ${r.done.join(', ')}.`
                : 'Community is already set up.',
            appearance: r.failed.length ? 'neutral' : 'success',
          },
        }
        break
      }
      case Endpoint.OnAppInstall:
      case Endpoint.OnDaily:
        await ensureDailyPost(dayNumber())
        rsp = {}
        break
      default:
        endpoint satisfies never
        rsp = {error: 'not found', status: 404}
        break
    }
  }
  writeJson<PartialJsonValue>('status' in rsp ? rsp.status : 200, rsp, rspMsg)
}

async function username(): Promise<string | null> {
  try {
    return (await reddit.getCurrentUsername()) ?? null
  } catch {
    return null
  }
}

/** the day this post belongs to (today for posts that are not daily posts) */
async function postDay(): Promise<number> {
  const t3 = context.postId
  const d = t3 ? await dbPostDay(t3) : undefined
  return d ?? dayNumber()
}

async function routeInit(): Promise<InitRsp> {
  const today = dayNumber()
  const day = await postDay()
  const daily = dailyDef(day)
  const name = await username()
  const [top, players, u, mine] = await Promise.all([
    dbTop(daily.id),
    dbPlayers(daily.id),
    name ? dbUser(name) : null,
    name ? dbToday(daily.id, name) : null,
  ])
  return {
    daily,
    today,
    players,
    top,
    me: {
      name,
      streak: u ? liveStreak(u, today) : 0,
      best: u?.best ?? 0,
      played: u?.played ?? 0,
      today: mine,
    },
  }
}

async function routeBoard(id: string): Promise<BoardRsp> {
  if (!boardInfo(id)) throw new HttpError('Unknown cake.')
  const name = await username()
  const [top, players, rank] = await Promise.all([
    dbTop(id),
    dbPlayers(id),
    name ? dbRank(id, name) : null,
  ])
  return {id, top, players, rank}
}

async function routeSubmit(req: SubmitReq): Promise<SubmitRsp> {
  const id = String(req?.id ?? '')
  const L = boardInfo(id)
  if (!L) throw new HttpError('Unknown cake.')
  const r = {
    score: Number(req.score),
    ms: Number(req.ms),
    stars: Number(req.stars),
    tears: Number(req.tears),
  }
  const bad = checkScore(L, r)
  if (bad) throw new HttpError(bad)
  const name = await username()
  if (!name)
    throw new HttpError('Log in to Reddit to join the leaderboard.', 401)

  const today = dayNumber()
  const daily = id.startsWith('d')
  let streak = 0
  let note = ''
  if (daily) {
    const day = Number(id.slice(1))
    if (day > today) throw new HttpError('That cake is not out yet.')
    const added = await dbAdd(id, name, r.score, r.ms, r.stars, r.tears, true)
    streak = added
      ? await dbCountDay(name, day, today)
      : liveStreak(await dbUser(name), today)
    note = added
      ? day === today
        ? ''
        : 'Late runs rank on that day but do not extend your streak.'
      : 'Practice run. Your first run is the one that ranks.'
    const [top, players, rank] = await Promise.all([
      dbTop(id),
      dbPlayers(id),
      dbRank(id, name),
    ])
    return {
      id,
      ranked: added,
      improved: added,
      rank,
      players,
      top,
      streak,
      note,
    }
  }
  const improved = await dbAdd(id, name, r.score, r.ms, r.stars, r.tears, false)
  const [top, players, rank] = await Promise.all([
    dbTop(id),
    dbPlayers(id),
    dbRank(id, name),
  ])
  return {id, ranked: true, improved, rank, players, top, streak, note}
}

function postTitle(day: number): string {
  const d = dailyDef(day)
  const date = new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  return `Daily cake #${day}: ${d.name}, ${d.layers} layers (${date})`
}

async function ensureDailyPost(
  day: number,
): Promise<{id: string; url: string; fresh: boolean}> {
  const have = await dbDayPost(day)
  if (have) {
    try {
      const p = await reddit.getPostById(have as `t3_${string}`)
      if (!p.removed) return {id: p.id, url: p.url, fresh: false}
    } catch {
      /* post gone; make a new one */
    }
  }
  const flairId = (await redis.get('flair:daily')) ?? undefined
  const post = await reddit.submitCustomPost({
    title: postTitle(day),
    ...(flairId ? {flairId} : {}),
    postData: {day},
    textFallback: {
      text: `Lapis Peel daily cake #${day}. Open this post in the Reddit app or on reddit.com to play.`,
    },
  })
  await dbLinkPost(post.id, day)
  try {
    await post.sticky(2) // today's cake sits under the pinned guide
  } catch (err) {
    console.error(`sticky: ${err instanceof Error ? err.message : err}`)
  }
  return {id: post.id, url: post.url, fresh: true}
}

async function routeMenuNewPost(): Promise<UiResponse> {
  const p = await ensureDailyPost(dayNumber())
  return {
    showToast: {
      text: p.fresh ? "Today's cake is posted." : "Today's cake is already up.",
      appearance: 'success',
    },
    navigateTo: p.url,
  }
}

async function readJson<T>(reqMsg: IncomingMessage): Promise<T> {
  const chunks: Uint8Array[] = []
  reqMsg.on('data', chunk => chunks.push(chunk))
  await once(reqMsg, 'end')
  try {
    return JSON.parse(`${Buffer.concat(chunks)}`)
  } catch {
    throw new HttpError('Bad request.')
  }
}

function writeJson<T extends PartialJsonValue>(
  status: number,
  json: Readonly<T>,
  rsp: ServerResponse,
): void {
  const body = JSON.stringify(json)
  rsp.writeHead(status, {
    'Content-Length': Buffer.byteLength(body),
    'Content-Type': 'application/json',
  })
  rsp.end(body)
}
