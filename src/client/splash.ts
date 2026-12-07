import {requestExpandedMode} from '@devvit/web/client'
import type {InitRsp} from '../shared/api.ts'
import {JAM, PALS} from '../shared/levels.ts'
import {fetchInit} from './fetch.ts'

const $ = (id: string): HTMLElement =>
  document.getElementById(id) as HTMLElement
const cv = $('cv') as HTMLCanvasElement
const play = $('play') as HTMLButtonElement
let data: InitRsp | undefined

function shade(hex: string, f: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map(v =>
    Math.max(
      0,
      Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f)),
    ),
  )
  return `rgb(${ch.join(',')})`
}

/* a slice of today's cake on a plate, its top layer half peeled */
function draw(): void {
  const r = cv.getBoundingClientRect()
  const dpr = Math.min(devicePixelRatio || 1, 2)
  cv.width = Math.round(r.width * dpr)
  cv.height = Math.round(r.height * dpr)
  const g = cv.getContext('2d')
  if (!g || !data) return
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  const W = r.width
  const H = r.height - 22
  const D = data.daily
  const pal = PALS[D.wi]![D.pal]!
  const n = Math.min(D.layers, 14)
  const w = Math.min(W * 0.62, 340)
  const d = w * 0.12
  const dy = d * 0.55
  const th = Math.max(5, Math.min(D.wi === 2 ? 30 : 20, (H * 0.62) / n))
  const x0 = (W - w - d) / 2
  const base = H * 0.86
  // plate
  g.fillStyle = 'rgba(0,0,0,.12)'
  g.beginPath()
  g.ellipse(W / 2, base + 4, w * 0.72, w * 0.13, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#fbfbf7'
  g.beginPath()
  g.ellipse(W / 2, base - 2, w * 0.7, w * 0.12, 0, 0, Math.PI * 2)
  g.fill()
  const jam = D.wi === 2 ? JAM[D.pal] : undefined
  for (let i = 0; i < n; i++) {
    const c = pal[i % pal.length]!
    const y = base - (i + 1) * th
    const top = i === n - 1
    const peelTo = top ? 0.42 : 0 // the lifted part of the top layer
    const xa = x0 + w * peelTo
    g.fillStyle = c
    g.fillRect(xa, y, x0 + w - xa, th + 0.5)
    g.fillStyle = shade(c, 0.78)
    g.beginPath()
    g.moveTo(x0 + w, y)
    g.lineTo(x0 + w + d, y - dy)
    g.lineTo(x0 + w + d, y - dy + th + 0.5)
    g.lineTo(x0 + w, y + th + 0.5)
    g.closePath()
    g.fill()
    if (jam && i > 0) {
      g.fillStyle = jam
      g.fillRect(xa, y + th - 2, x0 + w - xa, 2.5)
    }
    if (top) {
      g.fillStyle = shade(c, 1.12)
      g.beginPath()
      g.moveTo(xa, y)
      g.lineTo(xa + d, y - dy)
      g.lineTo(x0 + w + d, y - dy)
      g.lineTo(x0 + w, y)
      g.closePath()
      g.fill()
      // the peeled ribbon curling up and back
      const len = w * peelTo
      g.save()
      g.translate(xa, y + th / 2)
      g.strokeStyle = shade(c, 0.92)
      g.lineWidth = th
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(0, 0)
      const curl = Math.max(th * 1.2, Math.min(th * 3.2, y - th - 6))
      g.bezierCurveTo(
        -len * 0.45,
        -th * 0.4,
        -len * 0.8,
        -curl * 0.72,
        -len * 0.45,
        -curl,
      )
      g.stroke()
      g.strokeStyle = 'rgba(255,255,255,.28)'
      g.lineWidth = Math.max(2, th * 0.25)
      g.stroke()
      g.restore()
      // the next layer shows through where it was peeled
      const below = pal[(i - 1 + pal.length) % pal.length]!
      g.fillStyle = shade(below, 1.12)
      g.beginPath()
      g.moveTo(x0, y + th)
      g.lineTo(x0 + d, y + th - dy)
      g.lineTo(xa + d, y + th - dy)
      g.lineTo(xa, y + th)
      g.closePath()
      g.fill()
    }
  }
  // soft light across the front
  const lg = g.createLinearGradient(x0, 0, x0 + w, 0)
  lg.addColorStop(0, 'rgba(255,255,255,.14)')
  lg.addColorStop(0.35, 'rgba(255,255,255,0)')
  lg.addColorStop(1, 'rgba(40,10,0,.12)')
  g.fillStyle = lg
  g.fillRect(x0, base - (n - 1) * th, w, (n - 1) * th)
  g.fillRect(x0 + w * 0.42, base - n * th, w * 0.58, th)
}

function paint(): void {
  if (!data) return
  const D = data.daily
  const me = data.me
  const date = new Date(`${D.date}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  $('when').textContent = `Daily cake #${D.day} · ${date}`
  $('name').textContent = `${D.name} · ${D.layers} layers`
  $('players').textContent = data.players.toLocaleString()
  $('streak').textContent = me.name ? String(me.streak) : '–'
  $('mine').textContent = me.today ? `#${me.today.rank}` : '–'
  const isToday = D.day === data.today
  play.disabled = false
  play.textContent = me.today
    ? 'See the board'
    : isToday
      ? "Peel today's cake"
      : 'Peel this cake'
  const lead = data.top[0]
  $('msg').textContent = me.today
    ? `Your run: ${me.today.score.toLocaleString()} points in ${fmt(me.today.ms)}`
    : lead
      ? `Top today: u/${lead.name}, ${lead.score.toLocaleString()} points`
      : 'Be the first to peel it.'
  draw()
}

function fmt(ms: number): string {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

async function load(): Promise<void> {
  try {
    data = await fetchInit()
    paint()
  } catch {
    play.disabled = false
    play.textContent = 'Play Lapis Peel'
    $('msg').textContent = "Today's board did not load. You can still play."
  }
}

play.addEventListener('click', ev => requestExpandedMode(ev, 'game'))
new ResizeObserver(() => draw()).observe(cv)
addEventListener('focus', () => void load()) // back from the game: fresh rank and streak
void load()
