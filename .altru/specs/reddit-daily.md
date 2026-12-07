# Lapis Peel on Reddit (Devvit Web) - Game of the Day hackathon

Date: 2026-12-07 Size: Big (new platform, user data) Status: approved (Altru: "let's do it")
Deadline: Devpost submission 2026-12-08 19:00 MST

## Goal

Port Lapis Peel v2 to a Reddit interactive post with a daily cake everyone peels, a per-day leaderboard and streaks.

## What the user sees

- Feed (inline): "Lapis Peel - Daily cake #N", date, cake name, a drawn preview of today's cake, players today,
  your streak / your result, one button "Peel today's cake" -> expanded game.
- Expanded: daily cake ready to play. First finished run is ranked (u/name on the day board), later runs are practice.
  End card: stars, points, time, clean pieces, "#rank of players", streak, top 10, Share, Practice again, Levels.
- Extras: the 24 levels (best per Reddit user, own boards) and calm peel, exactly as on altru.dev.
- A new daily post appears every day at 00:01 UTC (scheduler) and from the subreddit menu.

## Constraints

- Devvit Web 0.15.6 bare template (plain node http server, esbuild). npm only for Devvit tooling - Altru accepted.
- No external network: no altru.dev calls; scores live in Devvit Redis. Font and sounds shipped inside the app.
- Reddit username is the leaderboard name (no nick form). Logged-out viewers can play, not rank.
- Server checks every score with the v2 rules (pieces, par, max piece score), same as lp_check_score.

## Acceptance checks

- [ ] npm run test (types, lint, unit, build) passes
- [ ] unit: dailyDef deterministic; checkScore accepts a real result and rejects impossible ones; level table matches the game file
- [ ] headless: game.html loads with a mocked api, daily cake plays to the end card, ranked submit sent once
- [ ] devvit upload succeeds; playtest post in Altru's subreddit opens inline and expanded on phone and desktop
- [ ] Devpost: app listing link + public demo post link

## Out of scope

- Publishing the app (hackathon asks not to). Comments posted on the user's behalf. Flair.
