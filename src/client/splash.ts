import {requestExpandedMode} from '@devvit/web/client'
import type {InitRsp} from '../shared/api.ts'
import {dayNumber} from '../shared/levels.ts'
import {fetchInit} from './fetch.ts'

const $ = (id: string): HTMLElement =>
  document.getElementById(id) as HTMLElement
const play = $('play') as HTMLButtonElement
const art = $('art') as HTMLImageElement
let data: InitRsp | undefined

/* pictures rendered from the real game (tools/render_previews.mjs); cakes repeat every 21 days */
function showArt(day: number): void {
  const src = `preview/d${((((day - 1) % 21) + 21) % 21) + 1}.jpg`
  if (!art.src.endsWith(src)) art.src = src
}

function fmt(ms: number): string {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function paint(): void {
  if (!data) return
  const D = data.daily
  const me = data.me
  showArt(D.day)
  const date = new Date(`${D.date}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  $('when').textContent = `Daily cake #${D.day} · ${date}`
  $('name').textContent = `${D.name} · ${D.layers} layers`
  play.disabled = false
  play.textContent = me.today
    ? 'See the board'
    : D.day === data.today
      ? "Peel today's cake"
      : 'Peel this cake'
  const bits: string[] = []
  if (me.today) bits.push(`You: <b>#${me.today.rank}</b>, ${fmt(me.today.ms)}`)
  else bits.push(`<b>${data.players.toLocaleString()}</b> peeled today`)
  if (me.name && me.streak > 0) bits.push(`<b>${me.streak}</b>-day streak`)
  $('stats').innerHTML = bits.join(' · ')
}

async function load(): Promise<void> {
  try {
    data = await fetchInit()
    paint()
  } catch {
    play.disabled = false
    play.textContent = 'Play Lapis Peel'
    $('stats').textContent = 'Board unavailable right now'
  }
}

showArt(dayNumber())
play.addEventListener('click', ev => requestExpandedMode(ev, 'game'))
addEventListener('focus', () => void load()) // back from the game: fresh rank and streak
void load()
