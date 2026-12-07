// Subreddit art from the real game: banners (desktop 1920x384, mobile 1600x480) and a 512x512 icon -> brand/
import {createRequire} from 'node:module'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const require = createRequire(import.meta.url)
const {chromium} = require('/home/ubuntu/claude-scratch/pw/node_modules/playwright-core')
const root = path.resolve(import.meta.dirname, '..')
const out = path.join(root, 'brand')
fs.mkdirSync(out, {recursive: true})
const srv = http.createServer((req, res) => {
  const f = path.join(root, 'public', new URL(req.url, 'http://x').pathname)
  if (!f.startsWith(path.join(root, 'public')) || !fs.existsSync(f)) { res.writeHead(404); return res.end() }
  res.writeHead(200); fs.createReadStream(f).pipe(res)
})
await new Promise(r => srv.listen(0, r))
const url = `http://127.0.0.1:${srv.address().port}/game.html`
const exe = fs.readdirSync('/home/ubuntu/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop()
const br = await chromium.launch({executablePath: `/home/ubuntu/.cache/ms-playwright/${exe}/chrome-linux64/chrome`, args: ['--no-sandbox']})
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function page(w, h, dpr) {
  const pg = await br.newPage({viewport: {width: w, height: h}, deviceScaleFactor: dpr, colorScheme: 'light', reducedMotion: 'reduce'})
  await pg.route('**/api/**', r => r.fulfill({status: 503, body: '{}'}))
  await pg.goto(url, {waitUntil: 'load'})
  await pg.addStyleTag({content: '.bar,.ctl,.hint,.ov{display:none!important}'})
  await sleep(300)
  return pg
}
// banners: a tall scene with the cake hidden, cropped to the horizon band
for (const [w, h, name] of [[1920, 384, 'banner-desktop-1920x384'], [1600, 480, 'banner-mobile-1600x480']]) {
  const tall = Math.round(w * 0.62)
  const pg = await page(w, tall, 1)
  await pg.evaluate(() => window.__lp.calm('Classic', 0))
  await sleep(400)
  const top = Math.round(tall * 0.4 - h * (name.includes('mobile') ? 0.7 : 0.62))
  await pg.screenshot({path: path.join(out, `${name}.png`), clip: {x: 0, y: top, width: w, height: h}})
  await pg.close()
}
// icon: a rainbow kue lapis mid-peel, square around the cake
{
  const pg = await page(640, 700, 2)
  await pg.evaluate(() => { window.__lp.calm('Rainbow', 8); window.__lp.hold(0.45) })
  await sleep(400)
  await pg.screenshot({path: path.join(out, 'icon-512.png'), clip: {x: 40, y: 100, width: 560, height: 560}})
  await pg.close()
}
await br.close(); srv.close()
console.log(fs.readdirSync(out).join('\n'))
