// Lapis Peel for Reddit, promo video capture: real game (public/), virtual clock, scripted peels, captions.
// Writes promo-src/out/sceneN.mp4 (1920x1080, 30 fps) and events.json (for audio.py). Flags: --stills (key frames only).
const {chromium} = require('/home/ubuntu/claude-scratch/pw/node_modules/playwright-core')
const {spawn} = require('child_process')
const fs = require('fs'), path = require('path'), http = require('http')
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true})
const exe = fs.readdirSync('/home/ubuntu/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop()
const FPS = 30, stills = process.argv.includes('--stills')
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean) // e.g. --only=s7: re-render those scenes, keep events.json
const DAILY = JSON.parse(fs.readFileSync(path.join(OUT, 'daily.json'), 'utf8')) // dailyDef(1..3), written by audio.py prep
const me = {name: 'Altrudev', streak: 1, best: 1, played: 1, today: null}
const init = d => ({daily: DAILY[d], today: 1, me, players: 0, top: []})

const CLOCK = `(()=>{let T=0;const raf=[];const tms=[];let tid=1;performance.now=()=>T;
window.requestAnimationFrame=cb=>{raf.push(cb);return raf.length};
window.setTimeout=(cb,ms)=>{const id=tid++;tms.push({id,at:T+(+ms||0),cb});return id};
window.clearTimeout=id=>{const i=tms.findIndex(t=>t.id===id);if(i>=0)tms.splice(i,1)};
window.__tick=dt=>{T+=dt;tms.sort((a,b)=>a.at-b.at);while(tms.length&&tms[0].at<=T){const t=tms.shift();try{t.cb()}catch(e){console.error(e)}}raf.splice(0).forEach(cb=>{try{cb(T)}catch(e){console.error(e)}})};
try{localStorage.clear()}catch(e){}})();`
const CSS = `
.bar,.ctl,.hint{display:none!important}
.ov:not(#ovEnd){display:none!important}
#pv{position:fixed;inset:0;pointer-events:none;z-index:9;font-family:Fredoka,system-ui,sans-serif}
#c1,#c2{position:absolute;left:0;right:0;text-align:center;color:#12322a;text-shadow:0 0 10px #e4f4f6,0 0 22px #e4f4f6,0 0 34px #e4f4f6}
#c1{top:44px;font-size:52px;font-weight:700;letter-spacing:-.5px;line-height:1.05}
#c2{top:108px;font-size:27px;font-weight:600;color:#1f4a3d}
#fg{position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.6);border:3px solid rgba(18,50,42,.55);box-shadow:0 4px 14px rgba(0,0,0,.18);opacity:0}
#cta{position:absolute;inset:0;opacity:0}
#cta .t{position:absolute;left:0;right:0;top:40px;text-align:center;font-size:84px;font-weight:700;color:#12322a;letter-spacing:-1px;text-shadow:0 0 14px #e4f4f6,0 0 30px #e4f4f6}
#cta .s{position:absolute;left:0;right:0;top:138px;text-align:center;font-size:30px;font-weight:600;color:#1f4a3d;text-shadow:0 0 10px #e4f4f6,0 0 22px #e4f4f6}
#cta .links{position:absolute;left:0;right:0;bottom:62px;display:flex;justify-content:center;gap:22px}
#cta .u{background:#12322a;color:#fff;border-radius:22px;padding:10px 28px 12px;text-align:center;white-space:nowrap;box-shadow:0 6px 18px rgba(40,20,5,.3)}
#cta .u small{display:block;font-size:17px;font-weight:600;opacity:.8;letter-spacing:.02em}
#cta .u b{display:block;font-size:32px;font-weight:700;line-height:1.1}
#cta .m{position:absolute;left:0;right:0;bottom:26px;text-align:center;font-size:18px;font-weight:600;color:#fff;text-shadow:0 1px 6px rgba(40,20,5,.7)}
#brand{position:absolute;right:24px;bottom:18px;font-size:17px;font-weight:600;color:#fff;text-shadow:0 1px 6px rgba(40,20,5,.7)}
#fade{position:absolute;inset:0;background:#8fd0ea;opacity:0}`
const HTML = `<div id="pv"><div id="c1"></div><div id="c2"></div><div id="fg"></div>
<div id="cta"><div class="t">Lapis Peel</div><div class="s">A new Balinese layer cake every day. Same cake for everyone.</div><div class="links"><div class="u"><small>Play on Reddit</small><b>r/LapisPeel</b></div><div class="u"><small>Play in your browser</small><b>altru.dev/games/lapis-peel</b></div></div><div class="m">Made by ALTRU.dev</div></div>
<div id="brand">r/LapisPeel</div><div id="fade"></div></div>`

const ease = x => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x))
const ramp = (f, a, b) => ease((f - a) / (b - a))
const cap = (f, a, z = 1e9) => Math.min(ramp(f, a, a + 10), 1 - ramp(f, z - 8, z))
const peel = (a, b, kind = 'pop') => ({a, b, kind})
// piece: which music plays under the scene (audio.py); setup runs in the page before the scene's first frame
const scenes = [
  {name: 's1', frames: 150, piece: 'pisang-ijo', setup: `__lpReady(INIT[1]);__lp.level('d1',undefined);__lp.hint('')`,
    peels: [peel(58, 138)], stills: [100],
    ui: f => ({c1: 'Lapis Peel', o1: cap(f, 6), c2: 'A new Balinese layer cake every day, on Reddit.', o2: cap(f, 30), fade: 1 - ramp(f, 0, 10)})},
  {name: 's2', frames: 165, piece: 'pisang-ijo', setup: `__lp.hint('')`,
    peels: [peel(4, 40), peel(52, 86), peel(98, 130), peel(138, 162)], stills: [70],
    ui: f => ({c1: 'Drag each piece off.', o1: cap(f, 2), c2: 'Smooth, steady pulls keep it whole and build a combo.', o2: cap(f, 24)})},
  {name: 's3', frames: 120, piece: 'pisang-ijo', setup: `__lp.level('d1',3);__lp.hint('')`,
    peels: [peel(8, 15, 'tear'), peel(52, 92)], stills: [13],
    ui: f => ({c1: 'Yank too fast and it tears.', o1: cap(f, 2), c2: 'Glazed pieces, arrows and warm cakes keep you careful.', o2: cap(f, 30)})},
  {name: 's4', frames: 165, piece: 'legit', setup: `__lpReady(INIT[2]);__lp.level('d2',undefined);__lp.hint('')`,
    flick: 14, peels: [peel(34, 72), peel(84, 120), peel(130, 162)], stills: [10, 100],
    ui: f => ({c1: 'Lapis legit', o1: cap(f, 2), c2: 'Thin, delicate layers. Flick the prunes off first.', o2: cap(f, 22)})},
  {name: 's5', frames: 150, piece: 'surabaya', setup: `__lpReady(INIT[3]);__lp.level('d3',undefined);__lp.hint('')`,
    peels: [peel(6, 50), peel(62, 104), peel(114, 146)], stills: [80],
    ui: f => ({c1: 'Lapis Surabaya', o1: cap(f, 2), c2: 'Thick sponge held together with jam.', o2: cap(f, 22)})},
  {name: 's6', frames: 150, piece: 'pisang-ijo', setup: `__lpReady(INIT[1]);__lp.level('d1',undefined);__lp.playAll(9,0)`,
    peels: [], done: 0, starsAt: 33, stills: [120],
    ui: f => ({c1: 'One ranked run a day.', o1: cap(f, 40), c2: 'Climb the daily board and keep your streak.', o2: cap(f, 60), brand: 0})},
  {name: 's7', frames: 165, piece: 'pisang-ijo', setup: `__lpReady(INIT[1]);__lp.level('d1',undefined);__lp.hint('')`,
    peels: [peel(30, 120, 'hold')], stills: [100],
    ui: f => ({cta: ramp(f, 4, 16), brand: 0, fade: ramp(f, 148, 165)})},
]

function serve() {
  const types = {'.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.json': 'application/json', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg'}
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), json = j => { res.writeHead(200, {'Content-Type': 'application/json'}); res.end(JSON.stringify(j)) }
    if (u.pathname === '/api/init') return json(init(1))
    if (u.pathname === '/api/board') return json({id: u.searchParams.get('id'), top: [], players: 0, rank: null})
    if (u.pathname === '/api/submit') { let b = ''; for await (const c of req) b += c; b = JSON.parse(b)
      return json({id: b.id, ranked: true, improved: true, rank: 1, players: 1, top: [{name: me.name, score: b.score, ms: b.ms}], streak: 1, note: ''}) }
    const f = path.join(ROOT, 'public', u.pathname)
    if (!f.startsWith(path.join(ROOT, 'public')) || !fs.existsSync(f)) { res.writeHead(404); return res.end() }
    res.writeHead(200, {'Content-Type': types[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(res)
  })
  return new Promise(r => srv.listen(0, () => r(srv)))
}

;(async () => {
  const srv = await serve()
  const br = await chromium.launch({executablePath: `/home/ubuntu/.cache/ms-playwright/${exe}/chrome-linux64/chrome`, args: ['--no-sandbox']})
  const ctx = await br.newContext({viewport: {width: 1280, height: 720}, deviceScaleFactor: 1.5, colorScheme: 'light'})
  await ctx.addInitScript(CLOCK)
  const pg = await ctx.newPage(); const errs = []
  pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()) })
  await pg.goto(`http://127.0.0.1:${srv.address().port}/game.html`)
  await pg.waitForFunction(() => !document.getElementById('goDaily').disabled, null, {timeout: 15000})
  await pg.evaluate(([css, html, inits]) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); document.body.insertAdjacentHTML('beforeend', html); window.INIT = inits }, [CSS, HTML, Object.fromEntries([1, 2, 3].map(d => [d, init(d)]))])
  await pg.evaluate(() => document.fonts.ready); await pg.evaluate(() => { for (let i = 0; i < 10; i++) __tick(1000 / 30) })
  const events = []; let t0 = 0
  for (let si = 0; si < scenes.length; si++) {
    const S = scenes[si]
    if (only.length && !only.includes(S.name)) { t0 += S.frames / FPS; continue }
    events.push({t: t0, k: 'scene', name: S.name, piece: S.piece})
    await pg.evaluate(code => { eval(code) }, S.setup)
    await pg.evaluate(() => { for (let i = 0; i < 3; i++) __tick(1000 / 30) })
    if (S.done != null) events.push({t: t0 + S.done / FPS, k: 'done'})
    const tmp = path.join(OUT, `scene${si + 1}.tmp.mp4`), fin = path.join(OUT, `scene${si + 1}.mp4`)
    const ff = stills ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-vf', 'scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', String(FPS), tmp], {stdio: ['pipe', 'inherit', 'inherit']})
    let pops = 0
    for (let f = 0; f < S.frames; f++) {
      const t = t0 + f / FPS
      if (S.flick === f) { await pg.evaluate(() => __lp.flickAll()); events.push({t, k: 'flick'}) }
      if (S.starsAt != null && f >= S.starsAt && f < S.starsAt + 3 * 7 && (f - S.starsAt) % 7 === 0) events.push({t, k: 'star', i: (f - S.starsAt) / 7})
      for (const p of S.peels) {
        if (f === p.a) events.push({t, k: 'grab'})
        if (f >= p.a && f < p.b) {
          const x = ease((f - p.a) / (p.b - p.a)) * (p.kind === 'hold' ? 0.6 : 0.999) + 0.001
          await pg.evaluate(x => __lp.hold(x), x)
          events.push({t, k: 'stretch', p: (f - p.a) / (p.b - p.a), fast: p.kind === 'tear'})
          if (p.kind === 'tear' && f === p.b - 1) { await pg.evaluate(() => __lp.tear()); events.push({t, k: 'tear'}) }
        }
        if (f === p.b && p.kind === 'pop') {
          const st = await pg.evaluate(() => { __lp.pop(true); return __lp.state() })
          events.push({t, k: 'pop', n: pops++, mat: st.mat}); if (st.lv && st.lv.done) events.push({t, k: 'done'})
        }
      }
      const ui = S.ui(f)
      await pg.evaluate(ui => {
        const $ = id => document.getElementById(id)
        $('c1').textContent = ui.c1 || ''; $('c1').style.opacity = ui.o1 || 0; $('c1').style.transform = `translateY(${(1 - (ui.o1 || 0)) * 14}px)`
        $('c2').textContent = ui.c2 || ''; $('c2').style.opacity = ui.o2 || 0; $('c2').style.transform = `translateY(${(1 - (ui.o2 || 0)) * 10}px)`
        $('cta').style.opacity = ui.cta || 0; $('fade').style.opacity = ui.fade || 0; $('brand').style.opacity = ui.brand === 0 ? 0 : 1
        const fp = __lp.finger(), c = document.getElementById('c').getBoundingClientRect()
        if (fp) { $('fg').style.left = (c.left + fp.x) + 'px'; $('fg').style.top = (c.top + fp.y) + 'px'; $('fg').style.opacity = 1 } else $('fg').style.opacity = 0
        __tick(1000 / 30)
      }, ui)
      if (stills) { if ((S.stills || []).includes(f)) fs.writeFileSync(path.join(OUT, `still_${S.name}_${f}.jpg`), await pg.screenshot({type: 'jpeg', quality: 90})); continue }
      const buf = await pg.screenshot({type: 'jpeg', quality: 92})
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r))
    }
    if (ff) { ff.stdin.end(); const code = await new Promise(r => ff.on('close', r)); if (code !== 0) throw new Error('ffmpeg failed ' + S.name); fs.renameSync(tmp, fin) }
    t0 += S.frames / FPS
    console.log('scene', S.name, 'done', t0.toFixed(2))
  }
  events.push({t: t0, k: 'end'})
  if (!stills && !only.length) fs.writeFileSync(path.join(OUT, 'events.json'), JSON.stringify(events))
  console.log('errors', JSON.stringify(errs.slice(0, 5)), 'events', events.length, 'dur', t0)
  await br.close(); srv.close()
})()
