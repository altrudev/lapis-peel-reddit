// Headless check of the built client (public/) against a mock of our /api server.
// Usage: npm run build && node --experimental-strip-types tests/local_check.mjs   (screenshots in tests/out/)
import {createRequire} from 'node:module'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import {boardInfo, checkScore, dailyDef, dayNumber, rankValue, fromRankValue} from '../src/shared/levels.ts'

const require = createRequire(import.meta.url)
const {chromium} = require('/home/ubuntu/claude-scratch/pw/node_modules/playwright-core')
const root = path.resolve(import.meta.dirname, '..')
const out = path.join(root, 'tests/out')
fs.mkdirSync(out, {recursive: true})
const sleep = ms => new Promise(r => setTimeout(r, ms))

const today = dayNumber()
const boards = new Map([[`d${today}`, new Map([['pandan_fan', rankValue(1880, 31000)], ['kuelover', rankValue(1420, 40500)]])]])
const submits = []
const top = id => [...(boards.get(id) ?? new Map())].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, v]) => ({name, ...fromRankValue(v)}))
const rank = (id, n) => { const t = [...(boards.get(id) ?? new Map())].sort((a, b) => b[1] - a[1]); const i = t.findIndex(r => r[0] === n); return i < 0 ? null : i + 1 }
const errs = []
let me = {name: 'Altrudev', streak: 2, best: 2, played: 2, today: null}
const types = {'.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.map': 'application/json', '.mp3': 'audio/mpeg', '.json': 'application/json', '.jpg': 'image/jpeg'}

const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x')
  const json = (s, j) => { res.writeHead(s, {'Content-Type': 'application/json'}); res.end(JSON.stringify(j)) }
  if (u.pathname === '/api/init') {
    const id = `d${today}`
    return json(200, {daily: dailyDef(today), today, me, players: boards.get(id).size, top: top(id)})
  }
  if (u.pathname === '/api/board') { const id = u.searchParams.get('id'); return json(200, {id, top: top(id), players: (boards.get(id) ?? new Map()).size, rank: rank(id, me.name)}) }
  if (u.pathname === '/api/submit') {
    let b = ''; for await (const c of req) b += c
    const r = JSON.parse(b); submits.push(r)
    const bad = checkScore(boardInfo(r.id), r); if (bad) return json(400, {error: bad, status: 400})
    if (!boards.has(r.id)) boards.set(r.id, new Map())
    const B = boards.get(r.id), first = !B.has(me.name)
    if (first) { B.set(me.name, rankValue(r.score, r.ms)); me = {...me, streak: 3} }
    return json(200, {id: r.id, ranked: first, improved: first, rank: rank(r.id, me.name), players: B.size, top: top(r.id), streak: me.streak, note: first ? '' : 'Practice run. Your first run is the one that ranks.'})
  }
  const f = path.join(root, 'public', u.pathname === '/' ? 'splash.html' : u.pathname)
  if (!f.startsWith(path.join(root, 'public')) || !fs.existsSync(f)) { if (!u.pathname.endsWith('favicon.ico')) errs.push('404 ' + u.pathname); res.writeHead(404); return res.end() }
  res.writeHead(200, {'Content-Type': types[path.extname(f)] ?? 'application/octet-stream'}); fs.createReadStream(f).pipe(res)
})
await new Promise(r => srv.listen(0, r))
const base = `http://127.0.0.1:${srv.address().port}`

const exe = fs.readdirSync('/home/ubuntu/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop()
const br = await chromium.launch({executablePath: `/home/ubuntu/.cache/ms-playwright/${exe}/chrome-linux64/chrome`, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required']})

const fails = []
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails.push(m) }
for (const [vw, vh, tag] of [[390, 512, 'phone'], [700, 512, 'desk']]) {
  const pg = await br.newPage({viewport: {width: vw, height: vh}, deviceScaleFactor: 2, colorScheme: 'dark'})
  pg.on('pageerror', e => errs.push(`splash ${e}`)); pg.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(`splash ${m.text()}`) })
  await pg.goto(`${base}/splash.html`, {waitUntil: 'load'}); await sleep(700)
  ok((await pg.textContent('#play')) === "Peel today's cake", `splash ${tag}: play button ready`)
  await pg.screenshot({path: `${out}/splash_${tag}.png`}); await pg.close()
}
const pg = await br.newPage({viewport: {width: 390, height: 780}, deviceScaleFactor: 2})
pg.on('pageerror', e => errs.push(`game ${e}`)); pg.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(`game ${m.text()}`) })
await pg.goto(`${base}/game.html`, {waitUntil: 'load'}); await sleep(900)
ok(!(await pg.isDisabled('#goDaily')), 'game: daily button enabled')
ok((await pg.textContent('#dWhen')).startsWith(`Daily cake #${today}`), 'game: daily header')
await pg.screenshot({path: `${out}/game_menu.png`})
await pg.click('#goDaily'); await sleep(600)
await pg.waitForFunction(() => window.__lp.audio().piece === window.__lp.audio().want, null, {timeout: 8000}).catch(() => {})
{ const a = await pg.evaluate(() => window.__lp.audio()); ok(a.ctx === 'running' && a.piece === 'pisang-ijo', `music: daily kue lapis plays pisang-ijo (${a.piece}, ${a.ctx})`) }
const st = await pg.evaluate(() => window.__lp.state())
ok(st.play === 'level' && st.lv.id === `d${today}`, `game: daily cake started (${st.name}, ${st.layers} layers)`)
await pg.screenshot({path: `${out}/game_play.png`})
await pg.evaluate(() => window.__lp.playAll(Math.max(8, window.__lp.stats(window.__lp.state().lv.id).pieces * 0.9), 0)); await sleep(2200)
ok(!(await pg.isHidden('#ovEnd')), 'game: end card shown')
await sleep(500)
ok(submits.length === 1 && submits[0].id === `d${today}`, `game: one submit (${JSON.stringify(submits[0])})`)
const msg = await pg.textContent('#eMsg')
ok(/You are #\d+ of 3 today/.test(msg), `game: rank message "${msg}"`)
ok((await pg.$$('#eBoard li')).length === 3, 'game: board shows 3 rows')
await pg.screenshot({path: `${out}/game_end.png`})
await pg.click('#eRetry'); await sleep(400)
await pg.evaluate(() => window.__lp.playAll(30, 1)); await sleep(2200)
const msg2 = await pg.textContent('#eMsg')
ok(/Practice run/.test(msg2) && submits.length === 2, `game: practice run message "${msg2}"`)
await pg.click('#eMenu'); await sleep(300)
ok((await pg.textContent('#goDaily')) === 'Practice this cake', 'game: menu shows practice after ranked run')
await pg.waitForFunction(() => window.__lp.audio().piece === 'tenang', null, {timeout: 8000}).catch(() => {})
ok((await pg.evaluate(() => window.__lp.audio().piece)) === 'tenang', 'music: menu crossfades to tenang')
await pg.click('#goLevels'); await sleep(300); await pg.click('#grid button'); await sleep(500)
await pg.evaluate(() => window.__lp.level('w2-1')); await pg.waitForFunction(() => window.__lp.audio().piece === 'legit', null, {timeout: 8000}).catch(() => {})
ok((await pg.evaluate(() => window.__lp.audio().piece)) === 'legit', 'music: lapis legit plays legit')
await pg.evaluate(() => window.__lp.level('w1-1')); await sleep(300)
await pg.evaluate(() => window.__lp.playAll(9, 0)); await sleep(2200)
ok(/Saved! You are #1/.test(await pg.textContent('#eMsg')), 'game: level result saved to its own board')
await pg.click('#eMenu'); await sleep(200); await pg.click('#goBoard'); await sleep(500)
ok((await pg.$$('#bBoard li')).length === 3 && (await pg.inputValue('#bLevel')) === `d${today}`, 'game: boards open on today\'s cake')
await pg.screenshot({path: `${out}/game_board.png`})
const audio = await pg.evaluate(() => window.__lp.audio())
ok(audio.total === 15, `game: ${audio.total} sounds embedded (${audio.decoded.length} decoded)`)
ok(errs.length === 0, `no console errors ${errs.join(' | ')}`)
await br.close(); srv.close()
console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS')
process.exit(fails.length ? 1 : 0)
