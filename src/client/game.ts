/* Bridge between the Lapis Peel page (public/lapis.js, a classic script) and Reddit. */
import {showShareSheet} from '@devvit/web/client'
import type {InitRsp} from '../shared/api.ts'
import {fetchBoard, fetchInit, fetchSubmit} from './fetch.ts'

type LpWindow = Window & {
  LPR?: unknown
  __lpReady?: (d: InitRsp) => void
  __lpFail?: (t: string) => void
}
const w = window as LpWindow

w.LPR = {
  board: fetchBoard,
  submit: fetchSubmit,
  share: async (text: string): Promise<void> => {
    try {
      await showShareSheet({title: 'Lapis Peel', text})
    } catch {
      try {
        await navigator.clipboard.writeText(text)
      } catch {
        /* nothing else to try */
      }
    }
  },
}

async function init(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    try {
      w.__lpReady?.(await fetchInit())
      return
    } catch (err) {
      if (i === 2)
        w.__lpFail?.(
          err instanceof Error ? err.message : "Today's cake did not load",
        )
      await new Promise(r => setTimeout(r, 600 * (i + 1)))
    }
  }
}
void init()
