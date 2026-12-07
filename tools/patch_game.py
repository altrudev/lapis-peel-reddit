#!/usr/bin/env python3
"""One-time port of Lapis Peel v2 (altru.dev) to Reddit: applied to game-src/lapis.src.html, which is then the source of truth.
Each edit must match exactly once."""
import pathlib, sys
p = pathlib.Path(__file__).parent.parent / 'game-src/lapis.src.html'
s = p.read_text()

def sub(old, new, n=1):
    global s
    c = s.count(old)
    if c != n:
        sys.exit(f'expected {n} match(es), found {c}: {old[:90]!r}')
    s = s.replace(old, new)

# font shipped as a file next to the page
sub("src:url(data:font/woff2;base64,__FREDOKA__) format('woff2')", "src:url(fredoka.woff2) format('woff2')")
# header: no outbound link inside the post
sub('<h1>Lapis Peel<a href="https://altru.dev/games/lapis-peel" target="_blank" rel="noopener" title="© 2026 Altru.dev">by ALTRU.dev</a></h1>',
    '<h1>Lapis Peel<span class="by">by ALTRU.dev</span></h1>')
sub('h1 a{font-size:14px;font-weight:600;color:var(--soft);text-decoration:none;margin-left:8px;white-space:nowrap}\nh1 a:hover,h1 a:focus-visible{color:var(--ink);text-decoration:underline}',
    'h1 .by{font-size:14px;font-weight:600;color:var(--soft);margin-left:8px;white-space:nowrap}')

# menu: today's cake first
sub('''      <h2 id="mt">Peel the cake</h2>
      <p>Each layer is cut into pieces. Peel them one by one, smooth and steady, for stars and a place on the leaderboard.</p>
      <button class="pri" id="goLevels">Play levels</button>
      <button id="goCalm">Calm peel</button>
      <small>Calm peel has no timer and no score.</small>
      <button id="goBoard">Leaderboard</button>''',
'''      <span class="world" id="dWhen">Daily cake</span>
      <h2 id="mt">Today's cake</h2>
      <p id="dDesc">Everyone here peels the same cake today. Your first run goes on the board.</p>
      <div class="stats"><div><b id="dPlayers">–</b><span>peeled today</span></div><div><b id="dStreak">–</b><span>day streak</span></div><div><b id="dMine">–</b><span>your rank</span></div></div>
      <button class="pri" id="goDaily" disabled>Getting today's cake…</button>
      <div class="row"><button id="goLevels">Levels</button><button id="goCalm">Calm peel</button><button id="goBoard">Boards</button></div>
      <small>Calm peel has no timer and no score.</small>''')

# end card: no name form (Reddit username), a share button
sub('''      <form class="post" id="post"><input id="nick" maxlength="16" autocomplete="nickname" placeholder="Your name" aria-label="Name for the leaderboard"><button class="pri" id="postBtn" type="submit">Post score</button></form>
      <p class="msg" id="eMsg">Only your name, score and time are posted.</p>''',
'''      <p class="msg" id="eMsg" aria-live="polite"></p>''')
sub('<div class="row"><button class="pri" id="eNext">Next cake</button><button id="eRetry">Try again</button><button id="eLevels">Levels</button></div>',
    '<div class="row"><button class="pri" id="eShare" hidden>Share result</button><button class="pri" id="eNext">Next cake</button><button id="eRetry">Try again</button><button id="eLevels">Levels</button><button id="eMenu">Menu</button></div>')

# script: no altru.dev API, no nick/token
sub("const API='https://altru.dev/api/lapis-scores.php';\n", '')
sub("""let nick=String(ls.get('lapis-nick','')||'');let token=String(ls.get('lapis-token','')||'');
if(!/^[a-f0-9]{32}$/.test(token)){try{token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')}catch(e){token=''}ls.set('lapis-token',token)}
""", "let DI=null;/* daily data from the Reddit server: {daily,today,me,players,top} */\n")
sub('const boardId=id=>REVISED.includes(id)?id+\'b\':id;', 'const boardId=id=>id;/* Reddit boards started fresh with v2 rules */')

# daily cakes reuse a level's rules with their own seed and palette
sub("function levelDef(id){const m=",
    "function levelDef(id){if(/^d\\d+$/.test(id||'')){const D=DI&&DI.daily;if(!D||D.id!==id)return null;const[n,mm,lim,grn,st,ex]=WORLDS[D.wi].L[D.li];"
    "return{id,daily:D,wi:D.wi,li:D.li,n,m:mm,lim,gr:grn,st,warm:!!(ex&&ex.warm),prunes:ex&&ex.prunes||0,x:ex&&ex.x||0,seed:D.seed,pal:D.pal}}\n  const m=")
sub("const Wd=WORLDS[d.wi],R=rng((d.wi+1)*1000+d.li*17+7),pi=d.li%Wd.pals.length,",
    "const Wd=WORLDS[d.wi],R=rng(d.seed||((d.wi+1)*1000+d.li*17+7)),pi=d.pal!=null?d.pal%Wd.pals.length:d.li%Wd.pals.length,")
sub("function levelStats(d){", "const lvName=d=>d.daily?`Daily cake #${d.daily.day}`:`${WORLDS[d.wi].name} ${d.li+1}`;\nfunction levelStats(d){")
sub("$('pal').textContent=`${WORLDS[lv.def.wi].name} ${lv.def.li+1}`+", "$('pal').textContent=lvName(lv.def)+")
sub("settle();showOv(null);setCtl();hud();hint(TIPS[id]||'');",
    "settle();showOv(null);setCtl();hud();hint(TIPS[id]||(d.daily?DTIPS[d.wi]:''));")
sub("const CAP={", "const DTIPS=['Pull each piece the way its arrow points. Smooth, steady pulls score more.','Thin, delicate layers: slow and steady. Tap a prune to flick it off.','Start each pull slowly while the jam lets go.'];\nconst CAP={")

# finish: daily runs do not touch level progress
sub("const old=prog[lv.id]||{},first=!old.sc,best=!first&&lv.score>old.sc,fast=!first&&t<old.t;\n  prog[lv.id]={s:Math.max(old.s||0,stars),sc:Math.max(old.sc||0,lv.score),t:Math.min(old.t||1e9,t)};ls.set('lapis-progress',prog);",
    "const daily=!!d.daily,old=daily?{}:prog[lv.id]||{},first=!daily&&!old.sc,best=!daily&&!first&&lv.score>old.sc,fast=!daily&&!first&&t<old.t;\n  if(!daily){prog[lv.id]={s:Math.max(old.s||0,stars),sc:Math.max(old.sc||0,lv.score),t:Math.min(old.t||1e9,t)};ls.set('lapis-progress',prog)}")
sub("bonus,best,fast,first,posted:false};", "bonus,best,fast,first,daily,practice:daily&&!!(DI&&DI.me&&DI.me.today),posted:false};")

# end card
sub("$('eWorld').textContent=`${WORLDS[d.wi].name} ${d.li+1}`;", "$('eWorld').textContent=lvName(d);")
sub("""  const nextId=nextOf(e.id);
  $('eNext').hidden=!nextId;""", """  if(e.daily&&e.practice)$('eNote').textContent='Practice run';
  const nextId=e.daily?null:nextOf(e.id);$('eShare').hidden=!e.daily;$('eRetry').textContent=e.daily?'Practice again':'Try again';
  $('eNext').hidden=!nextId;""")
sub("""  $('nick').value=nick;$('postBtn').disabled=false;$('eMsg').textContent='Only your name, score and time are posted.';
  loadBoard(e.id,$('eBoard'),$('eMsg'),true);
  setTimeout(()=>{(nick?$('postBtn'):$('nick')).focus({preventScroll:true})},50);""",
"""  $('eBoard').textContent='';submitRun(e);
  setTimeout(()=>{(e.daily?$('eShare'):nextId?$('eNext'):$('eRetry')).focus({preventScroll:true})},50);""")
sub("$('eLevels').onclick=()=>openSelect(levelDef(endInfo.id).wi);",
    "$('eLevels').onclick=()=>{const d=levelDef(endInfo.id);openSelect(d&&!d.daily?d.wi:null)};\n$('eMenu').onclick=()=>$('men').click();\n"
    "$('eShare').onclick=()=>{const e=endInfo,A=window.LPR;if(!e||!A)return;A.share(`Lapis Peel · Daily cake #${DI.daily.day}\\n${'★'.repeat(e.stars)}${'☆'.repeat(3-e.stars)} ${num(e.score)} points in ${fmt(e.t)}`+(e.rank&&!e.practice?` · #${e.rank} today`:'')+'\\nCan you peel it cleaner?')};")

# leaderboard through the Reddit server
sub("""  rows.forEach((r,i)=>{const li=document.createElement('li');if(me&&r.nick.toLowerCase()===me.toLowerCase())li.className='me';
    [[String(i+1),'r'],[r.nick,'n'],[num(r.score),'s'],[fmt(r.time_ms/1000),'t']]""",
"""  rows.forEach((r,i)=>{const li=document.createElement('li');if(me&&r.name.toLowerCase()===me.toLowerCase())li.className='me';
    [[String(i+1),'r'],['u/'+r.name,'n'],[num(r.score),'s'],[fmt(r.ms/1000),'t']]""")
sub("""  fetch(API+'?level='+encodeURIComponent(boardId(id)),{headers:{Accept:'application/json'}}).then(r=>r.ok?r.json():Promise.reject()).then(j=>{
    if(q!==boardReq)return;const rows=Array.isArray(j.top)?j.top:[];renderBoard(ol,rows,nick);
    if(!keepMsg)msg.textContent=rows.length?`${num(j.players||rows.length)} ${j.players===1?'player':'players'} on this cake`:'No scores yet. Be the first!';
    else if(!rows.length&&!endInfo.posted)msg.textContent='No scores yet. Post yours and be the first!';
  }).catch(()=>{if(q===boardReq)msg.textContent='The leaderboard is out of reach right now. Your best is saved on this device.'});""",
"""  const A=window.LPR;if(!A){msg.textContent='The leaderboard is out of reach right now.';return}
  A.board(boardId(id)).then(j=>{
    if(q!==boardReq)return;const rows=Array.isArray(j.top)?j.top:[];renderBoard(ol,rows,myName());
    if(!keepMsg)msg.textContent=rows.length?`${num(j.players||rows.length)} ${j.players===1?'player':'players'} on this cake`+(j.rank?` · you are #${j.rank}`:''):'No scores yet. Be the first!';
  }).catch(()=>{if(q===boardReq&&!keepMsg)msg.textContent='The leaderboard is out of reach right now. Your best is saved on this device.'});""")
sub("""$('post').addEventListener('submit',ev=>{""", """const myName=()=>DI&&DI.me&&DI.me.name||'';
function submitRun(e){
  const A=window.LPR,msg=$('eMsg');if(!A){msg.textContent='The leaderboard is out of reach right now.';return}
  msg.textContent=e.daily?(e.practice?'':'Adding your run to today\\'s board…'):'Saving your result…';
  A.submit({id:boardId(e.id),score:e.score,ms:e.ms,stars:e.stars,tears:e.tears}).then(j=>{
    if(endInfo!==e)return;e.posted=true;e.rank=j.rank;
    if(e.daily){
      if(j.ranked){DI.me.today={score:e.score,ms:e.ms,stars:e.stars,rank:j.rank};DI.me.streak=j.streak;paintDaily()}
      DI.players=j.players;
      msg.textContent=j.ranked?`You are #${j.rank} of ${num(j.players)} today`+(j.streak>1?` · ${j.streak}-day streak!`:j.streak===1?' · streak started':'')+(j.note?'. '+j.note:''):
        (DI.me.today?`Practice run. Your ranked run: #${DI.me.today.rank}, ${num(DI.me.today.score)} points.`:j.note);
    }else msg.textContent=j.improved?`Saved! You are #${j.rank} on this cake.`:`Your best here is still higher. You are #${j.rank}.`;
    renderBoard($('eBoard'),Array.isArray(j.top)?j.top:[],myName());
  }).catch(err=>{if(endInfo!==e)return;msg.textContent=(err&&err.message)||'The leaderboard is out of reach right now.';loadBoard(e.id,$('eBoard'),msg,true)});
}
/* Reddit bridge (game.js) calls this with the post's daily cake */
function paintDaily(){
  if(!DI)return;const D=DI.daily,me=DI.me,b=$('goDaily');
  $('dWhen').textContent=`Daily cake #${D.day} · ${new Date(D.date+'T12:00:00Z').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'})}`;
  $('mt').textContent=D.day===DI.today?"Today's cake":`Cake #${D.day}`;
  $('dDesc').textContent=`${D.name}, ${D.layers} layers. Everyone peels the same cake. Your first run goes on the board${D.day===DI.today?'':' (streaks count on the day itself)'}.`;
  $('dPlayers').textContent=num(DI.players);$('dStreak').textContent=me.name?String(me.streak):'–';$('dMine').textContent=me.today?'#'+me.today.rank:'–';
  b.disabled=false;b.textContent=me.today?'Practice this cake':(D.day===DI.today?"Peel today's cake":'Peel this cake');
}
window.__lpReady=data=>{DI=data;paintDaily()};
window.__lpFail=t=>{const b=$('goDaily');b.disabled=true;b.textContent=t||'Daily cake unavailable';$('dDesc').textContent='Levels and calm peel still work. Try reopening the post in a moment.'};
$('goDaily').onclick=()=>{if(!DI)return;audio();startLevel(DI.daily.id)};
""")
# drop the old name-form handler
m="$('goDaily').onclick=()=>{if(!DI)return;audio();startLevel(DI.daily.id)};\n";a=s.index(m)+len(m);b=s.index('function openBoard(id){')
assert 'e.posted' in s[a:b] and s[a:b].rstrip().endswith('});'), s[a:b][:200]
s=s[:a]+s[b:]
sub("""function openBoard(id){
  const sel=$('bLevel');if(!sel.options.length)""", """function openBoard(id){
  const sel=$('bLevel');
  if(DI&&!sel.options.length){const o=document.createElement('option');o.value=DI.daily.id;o.textContent=`Daily cake #${DI.daily.day}`;sel.append(o)}
  if(!sel.options.length||sel.options.length===1&&DI)""")
sub("sel.value=id||(lv?lv.id:'w1-1');", "sel.value=id||(lv?lv.id:DI?DI.daily.id:'w1-1');")
p.write_text(s)
print('patched', len(s))
