#!/usr/bin/env python3
"""game-src/lapis.src.html -> public/game.html (markup and styles) + public/lapis.js (game, sounds inlined).
public/game.js (Reddit bridge) is built by esbuild from src/client/game.ts."""
import base64, json, pathlib, re
VERSION = '2.0.0-reddit'
root = pathlib.Path(__file__).parent.parent
s = (root / 'game-src/lapis.src.html').read_text()
names = ['grain_steamed', 'grain_baked', 'grain_sponge', 'pop_wet', 'pop_dry', 'tear_wet', 'tear_dry', 'tear_sponge',
         'thud', 'unstick', 'flick', 'grab', 'saron', 'bonang', 'gong']
snd = {n: base64.b64encode((root / f'game-src/audio/{n}.mp3').read_bytes()).decode() for n in names}

head_end = s.index('<style>')
head = s[:head_end]
head = re.sub(r'<meta (name="description"|name="theme-color"|property="og:[a-z]+"|name="twitter:card")[^>]*>\n', '', head)
head = re.sub(r'<link rel="canonical"[^>]*>\n', '', head)
head = head.replace('<title>Lapis Peel — a satisfying layer-cake peeling game | Altru.dev</title>', '<title>Lapis Peel</title>')
head = head.replace('content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"')
head += '<link rel="preload" href="fredoka.woff2" as="font" type="font/woff2" crossorigin>\n'

a = s.index('<script>\n') ; b = s.index('</script>', a)
js = s[a + len('<script>\n'):b]
html = head + s[head_end:a] + '<script src="lapis.js"></script>\n<script type="module" src="game.js"></script>\n' + s[b + len('</script>\n'):]
html = html.replace('__VERSION__', VERSION)
js = '/* Lapis Peel ' + VERSION + ' · © 2026 Valentyn Rukhaylo (ALTRU.dev) */\n' + js.replace('__SND__', json.dumps(snd, separators=(',', ':'))).replace('__VERSION__', VERSION)
for bad in ('altru.dev/api', 'fonts.googleapis', 'gstatic', '__SND__', '__FREDOKA__'):
    assert bad not in html + js, bad
(root / 'public/game.html').write_text(html)
(root / 'public/lapis.js').write_text(js)
print('built', VERSION, 'html', len(html), 'js', len(js))
