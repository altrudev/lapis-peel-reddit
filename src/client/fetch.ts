import {
  type BoardRsp,
  Endpoint,
  type ErrorRsp,
  type InitRsp,
  type SubmitReq,
  type SubmitRsp,
} from '../shared/api.ts'

/** fetch JSON from our server; throws an Error whose message is safe to show */
async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let rsp: Response
  try {
    rsp = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? {'Content-Type': 'application/json'} : {}),
      },
    })
  } catch {
    throw Error(
      'The leaderboard is out of reach right now. Check your connection.',
    )
  }
  const j = (await rsp.json().catch(() => ({}))) as T | ErrorRsp
  if (!rsp.ok)
    throw Error(
      (j as ErrorRsp).error || 'Something went wrong. Please try again.',
    )
  return j as T
}

export const fetchInit = (): Promise<InitRsp> =>
  call<InitRsp>(`/${Endpoint.Init}`)
export const fetchBoard = (id: string): Promise<BoardRsp> =>
  call<BoardRsp>(`/${Endpoint.Board}?id=${encodeURIComponent(id)}`)
export const fetchSubmit = (req: SubmitReq): Promise<SubmitRsp> =>
  call<SubmitRsp>(`/${Endpoint.Submit}`, {
    method: 'POST',
    body: JSON.stringify(req),
  })
