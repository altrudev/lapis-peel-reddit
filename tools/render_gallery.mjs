// Devpost gallery (3:2, 1800x1200) rendered from the real build -> media/
// Usage: npm run build && node --experimental-strip-types tools/render_gallery.mjs
import {createRequire} from 'node:module'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import {dailyDef} from '../src/shared/levels.ts'

const require = createRequire(import.meta.url)
const {chromium} = require('/home/ubuntu/claude-scratch/pw/node_modules/playwright-core')
const root = path.resolve(import.meta.dirname, '..')
const out = path.join(root, 'media')
fs.mkdirSync(out, {recursive: true})
const me = {name: 'Altrudev', streak: 1, best: 1, played: 1, today: null}
const init = day => ({daily: dailyDef(day), today: day, me, players: 0, top: []})
let curDay = 1
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x')
  const json = j => { res.writeHead(200, {'Content-Type': 'application/json'}); res.end(JSON.stringify(j)) }
  if (u.pathname === '/api/init') return json(init(curDay))
  if (u.pathname === '/api/board') return json({id: u.searchParams.get('id'), top: [], players: 0, rank: null})
  if (u.pathname === '/api/submit') { let b = ''; for await (const c of req) b += c; b = JSON.parse(b); return json({id: b.id, ranked: true, improved: true, rank: 1, players: 1, top: [{name: me.name, score: b.score, ms: b.ms}], streak: 1, note: ''}) }
  const f = path.join(root, 'public', u.pathname)
  if (!f.startsWith(path.join(root, 'public')) || !fs.existsSync(f)) { res.writeHead(404); return res.end() }
  res.writeHead(200, {'Content-Type': {'.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2', '.jpg': 'image/jpeg'}[path.extname(f)] ?? 'application/octet-stream'}); fs.createReadStream(f).pipe(res)
})
await new Promise(r => srv.listen(0, r))
const base = `http://127.0.0.1:${srv.address().port}`
const exe = fs.readdirSync('/home/ubuntu/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop()
const br = await chromium.launch({executablePath: `/home/ubuntu/.cache/ms-playwright/${exe}/chrome-linux64/chrome`, args: ['--no-sandbox']})
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function game(day, w = 1200, h = 800) {
  const pg = await br.newPage({viewport: {width: w, height: h}, deviceScaleFactor: 1.5, colorScheme: 'light', reducedMotion: 'reduce'})
  pg.on('console', m => { if (m.type() === 'error') console.log('console:', m.text()) }); pg.on('pageerror', e => console.log('pageerror:', e.message))
  curDay = day
  await pg.goto(`${base}/game.html`, {waitUntil: 'load'})
  await sleep(700)
  return pg
}
const shot = (pg, name) => pg.screenshot({path: path.join(out, name), type: 'jpeg', quality: 86})

// 1-3: each cake mid-peel
for (const [day, p, name] of [[1, 0.45, '1-kue-lapis-peel.jpg'], [2, 0.38, '2-lapis-legit-prunes.jpg'], [3, 0.5, '3-lapis-surabaya-jam.jpg']]) {
  const pg = await game(day)
  await pg.evaluate(([id, p]) => { window.__lp.level(id); window.__lp.hint(''); window.__lp.hold(p) }, [`d${day}`, p])
  await sleep(500); await shot(pg, name); await pg.close()
}
// 4: daily menu
{ const pg = await game(1); await shot(pg, '4-daily-menu.jpg'); await pg.close() }
// 5: end card after a clean run
{
  const pg = await game(1)
  await pg.click('#goDaily'); await sleep(500)
  await pg.evaluate(() => window.__lp.playAll(9, 0)); await sleep(2400)
  await shot(pg, '5-end-card.jpg'); await pg.close()
}
// 6: levels
{ const pg = await game(1); await pg.click('#goLevels'); await sleep(400); await shot(pg, '6-levels.jpg'); await pg.close() }
// 7: feed card
{
  const pg = await br.newPage({viewport: {width: 900, height: 600}, deviceScaleFactor: 2, colorScheme: 'light'})
  curDay = 1
  await pg.goto(`${base}/splash.html`, {waitUntil: 'load'}); await sleep(700)
  await shot(pg, '7-feed-card.jpg'); await pg.close()
}
await br.close(); srv.close()
for (const f of fs.readdirSync(out)) console.log(f, Math.round(fs.statSync(path.join(out, f)).size / 1024) + 'KB')
