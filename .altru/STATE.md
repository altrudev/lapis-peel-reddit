# STATE - lapis-reddit (Lapis Peel on Reddit)
Updated: 2026-12-07 (VPS)

## Now
Devvit app `lapis-peel` v0.1.4 uploaded (not published) and installed in r/LapisPeel and r/lapis_peel_dev (playtest).
Repo: https://github.com/altrudev/lapis-peel-reddit (public). Hackathon deadline 2026-12-08 19:00 MST (Devpost).

## Done
- Daily cake (seeded per UTC day, world rotates, difficulty by weekday), day boards (first run ranks), streaks,
  24 level boards, calm peel; server score checks (src/shared/levels.ts, same rules as altru.dev lp_check_score)
- Feed card with pictures rendered from the game (public/preview, tools/render_previews.mjs, 21-day cycle)
- Bali backdrop in game-src (baliScene), peeled strip drawn as a solid slab
- Scheduler posts each day 00:01 UTC, flairs + pins it; mod menu: post today's cake, set up community
- Community setup ran: rules, flairs, pinned guide OK; sidebar refused by Reddit (Altru pastes description by hand)

## Next
1. Altru plays the live post on his phone: confirm ranked submit and rank on board (not yet seen live)
2. Devpost submission: app listing https://developers.reddit.com/apps/lapis-peel + demo post link, mark as port
3. Subreddit art: brand/ (banner, icon) uploaded by Altru in Mod Tools

## Gotchas
- game-src/lapis.src.html is the source of truth now (tools/patch_game.py was a one-time port; do not re-run)
- biome formats only src/ and json (it once reformatted the game file; includes were narrowed)
- Re-render previews after any visual change: npm run build && node --experimental-strip-types tools/render_previews.mjs
- `devvit upload --bump patch` then `devvit install LapisPeel lapis-peel@latest`
- Do not publish the app during the hackathon
