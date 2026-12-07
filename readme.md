# Lapis Peel for Reddit

A daily layer-cake peeling game on Reddit, built with Devvit Web. Play it on [r/LapisPeel](https://www.reddit.com/r/LapisPeel).

![Lapis Peel banner](brand/banner-desktop-1920x384.jpg)

Every day at 00:00 UTC a new Balinese layer cake comes out, and everyone peels the same one. Drag each piece of the
top layer off, smooth and steady: pull too fast and it tears. Your first finished run goes on the day's leaderboard,
and peeling on consecutive days builds a streak. Mondays are gentle, Sundays are the toughest.

Ported from the original game on [ALTRU.dev](https://altru.dev/games/lapis-peel), which I made and own.

## What's in it

- **Daily cake**: same seeded cake for everyone (kue lapis, lapis legit or lapis Surabaya), first run ranks, streaks.
- **Leaderboards** in Devvit Redis, keyed by Reddit username; the server checks every score against the cake's rules.
- **24 levels** with their own boards, and **Calm peel** with no timer and no score.
- **Feed card** with a picture rendered from the game itself, today's players and your streak.
- **Daily posts** made by a scheduler at 00:01 UTC, pinned and flaired; a moderator action sets up rules, flairs and a guide.
- Fully offline assets: font and sounds ship inside the app, no outside requests.

## Layout

- `game-src/lapis.src.html`: the game (vanilla JS, canvas, Web Audio). `tools/build_game.py` turns it into `public/game.html` + `public/lapis.js`.
- `src/client/`: the feed card (`splash.ts`) and the bridge between the game and the server (`game.ts`).
- `src/server/`: endpoints (`/api/init`, `/api/board`, `/api/submit`), daily posts, community setup.
- `src/shared/levels.ts`: daily cake generator and score rules, shared by client and server.
- `tools/render_previews.mjs`, `tools/render_brand.mjs`: feed pictures and subreddit art rendered from the real game.

## Commands

```sh
npm install
npm run test          # types, lint, unit tests, build
node --experimental-strip-types tests/local_check.mjs   # headless play-through against a mock server
npx devvit upload     # upload a new version (do not publish during the hackathon)
```

© 2026 Valentyn Rukhaylo (ALTRU.dev). See LICENSE.
