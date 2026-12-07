import type {DailyDef} from './levels.ts'

/** Generic error detail for all responses. */
export type ErrorRsp = {error: string; status: number}

export type Row = {name: string; score: number; ms: number}

export type MeToday = {score: number; ms: number; stars: number; rank: number}

export type Me = {
  name: string | null
  streak: number
  best: number
  played: number
  today: MeToday | null
}

/** Everything the splash and the game need for this post. */
export type InitRsp = {
  daily: DailyDef
  today: number
  me: Me
  players: number
  top: Row[]
}

export type BoardRsp = {
  id: string
  players: number
  top: Row[]
  rank: number | null
}

export type SubmitReq = {
  id: string
  score: number
  ms: number
  stars: number
  tears: number
}
export type SubmitRsp = {
  id: string
  ranked: boolean
  improved: boolean
  rank: number | null
  players: number
  top: Row[]
  streak: number
  note: string
}

export type Endpoint = (typeof Endpoint)[keyof typeof Endpoint]
export const Endpoint = {
  Init: 'api/init',
  Board: 'api/board',
  Submit: 'api/submit',
  OnAppInstall: 'internal/on/app/install',
  OnMenuNewPost: 'internal/on/menu/new-post',
  OnDaily: 'internal/scheduler/daily',
  OnMenuSetup: 'internal/on/menu/setup',
} as const

export const EndpointMethod = {
  [Endpoint.Init]: 'GET',
  [Endpoint.Board]: 'GET',
  [Endpoint.Submit]: 'POST',
  [Endpoint.OnAppInstall]: 'POST',
  [Endpoint.OnMenuNewPost]: 'POST',
  [Endpoint.OnDaily]: 'POST',
  [Endpoint.OnMenuSetup]: 'POST',
} as const satisfies {[endpoint: string]: 'GET' | 'POST'}
