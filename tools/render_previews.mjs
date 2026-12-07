// Renders the feed preview pictures from the real game: public/preview/d1.jpg .. d21.jpg.
// Days repeat every 21 (3 cakes x 7 weekday tiers), so day N uses ((N-1) % 21) + 1.
// Usage: npm run build && node --experimental-strip-types tools/render_previews.mjs
import {createRequire} from 'node:module'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import {dailyDef} from '../src/shared/levels.ts'

const require = createRequire(import.meta.url)
const {chromium} = require('/home/ubuntu/claude-scratch/pw/node_modules/playwright-core')
const root = path.resolve(import.meta.dirname, '..')
const outDir = path.join(root, 'public/preview')
fs.mkdirSync(outDir, {recursive: true})
const srv = http.createServer((req, res) => {
  const f = path.join(root, 'public', new URL(req.url, 'http://x').pathname)
  if (!f.startsWith(path.join(root, 'public')) || !fs.existsSync(f)) { res.writeHead(404); return res.end() }
  res.writeHead(200); fs.createReadStream(f).pipe(res)
})
await new Promise(r => srv.listen(0, r))
const exe = fs.readdirSync('/home/ubuntu/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop()
const br = await chromium.launch({executablePath: `/home/ubuntu/.cache/ms-playwright/${exe}/chrome-linux64/chrome`, args: ['--no-sandbox']})
const pg = await br.newPage({viewport: {width: 700, height: 700}, deviceScaleFactor: 1.5, colorScheme: 'light', reducedMotion: 'reduce'})
await pg.route('**/api/**', r => r.fulfill({status: 503, body: '{}'}))
await pg.goto(`http://127.0.0.1:${srv.address().port}/game.html`, {waitUntil: 'load'})
await pg.addStyleTag({content: '.bar,.ctl,.hint,.ov{display:none!important}'})
await new Promise(r => setTimeout(r, 400))
for (let day = 1; day <= 21; day++) {
  const d = dailyDef(day)
  await pg.evaluate(D => {
    window.__lpReady({daily: D, today: D.day, me: {name: null, streak: 0, best: 0, played: 0, today: null}, players: 0, top: []})
    window.__lp.level(D.id)
    window.__lp.hold(0.42)
  }, d)
  await new Promise(r => setTimeout(r, 350))
  await pg.screenshot({path: path.join(outDir, `d${day}.jpg`), type: 'jpeg', quality: 74})
}
await br.close(); srv.close()
const sizes = fs.readdirSync(outDir).map(f => fs.statSync(path.join(outDir, f)).size)
console.log('rendered', sizes.length, 'previews,', Math.round(sizes.reduce((a, b) => a + b, 0) / 1024), 'KB total')
