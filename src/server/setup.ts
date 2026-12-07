import {context, reddit, redis} from '@devvit/web/server'
import {dayNumber} from '../shared/levels.ts'

/* Community copy for r/LapisPeel (sidebar, rules, flairs, the pinned guide). Each step runs once; re-running skips done steps. */

export const SIDEBAR = `**Lapis Peel** is a daily game about peeling a layer cake, one piece at a time.

**How it works**

- A new cake comes out every day at 00:00 UTC. Everyone here peels the same one.
- Drag a piece of the top layer to peel it. Smooth, steady pulls score more. Yank too fast and it tears.
- Follow the arrows. Hold shiny glazed pieces a moment before you pull. Tap prunes to flick them off.
- Your first finished run goes on the day's board. Practise as much as you like after that.
- Peel on consecutive days to build a streak.

**The cakes**

- **Kue lapis**: soft, chewy steamed layers. Some come warm from the steamer.
- **Lapis legit**: the thousand-layer cake. Thin, delicate, studded with prunes.
- **Lapis Surabaya**: thick sponge held together with jam.

Mondays are gentle. Sundays are the toughest.

**Also in the game:** 24 levels with their own boards, and Calm peel with no timer and no score.

Made by u/Altrudev · [ALTRU.dev](https://altru.dev)`

const RULES = [
  {
    shortName: 'Be kind',
    description:
      'Cheer other peelers on. No harassment, hate or personal attacks.',
    kind: 'all',
  },
  {
    shortName: 'Keep it about Lapis Peel',
    description:
      'Scores, tips, cake talk, feedback, bug reports and fan art are all welcome here.',
    kind: 'all',
  },
  {
    shortName: 'No faked scores',
    description:
      'No bots, scripts or edited results. Scores that break the game rules are taken off the board.',
    kind: 'all',
  },
] as const

const FLAIRS = [
  {text: 'Daily cake', backgroundColor: '#e3a21a', textColor: 'dark'},
  {text: 'Tips', backgroundColor: '#58b862', textColor: 'dark'},
  {text: 'Feedback', backgroundColor: '#4aa3df', textColor: 'dark'},
  {text: 'Bug', backgroundColor: '#e8445a', textColor: 'light'},
  {text: 'Fan art', backgroundColor: '#8e62c4', textColor: 'light'},
] as const

export const GUIDE_TITLE = 'How to play Lapis Peel (start here)'
const GUIDE = `Welcome! Lapis Peel is a daily game: every day there is one new layer cake, and everyone here peels the same one.

## Play

1. Open today's **Daily cake** post and tap **Peel today's cake**.
2. Drag a piece of the top layer to peel it off. Pull the way the arrow points.
3. Smooth, steady pulls keep pieces whole and build your combo. Pull too fast and the piece tears.
4. Clear every layer. Faster clears earn a speed bonus.

## Scoring

- **3 stars**: no tears, nearly every piece clean, and under par time.
- **2 stars**: at most one tear and most pieces clean.
- **1 star**: you cleared the cake.

Your **first finished run** each day goes on that day's board. You can keep practising afterwards, but only the first run ranks. Peel on consecutive days to grow your streak.

## The cakes

- **Kue lapis**: steamed, soft and chewy. Warm ones tear easily until they cool, and the clock is already running.
- **Lapis legit**: baked in thin layers. Delicate. Prunes pin pieces down: tap a prune to flick it off.
- **Lapis Surabaya**: thick sponge with jam between the layers. Start each pull slowly while the jam lets go.

The week sets the difficulty: Monday is gentle and Sunday is the toughest.

## More to play

- **Levels**: 24 cakes across the three kinds, each with its own board.
- **Calm peel**: no timer, no score. Just peeling.

## Share

Tap **Share result** on the end card and drop it in the day's comments. Ideas or bugs? Post with the **Feedback** or **Bug** flair.

Made by u/Altrudev · [ALTRU.dev](https://altru.dev)`

async function once(
  key: string,
  step: () => Promise<void>,
  done: string[],
  failed: string[],
  label: string,
): Promise<void> {
  if (await redis.get(`setup:${key}`)) return
  try {
    await step()
    await redis.set(`setup:${key}`, '1')
    done.push(label)
  } catch (err) {
    console.error(`setup ${key}: ${err instanceof Error ? err.message : err}`)
    failed.push(label)
  }
}

export async function setupCommunity(): Promise<{
  done: string[]
  failed: string[]
}> {
  const name = context.subredditName
  if (!name) throw Error('no subreddit')
  const sub = await reddit.getSubredditByName(name)
  const done: string[] = []
  const failed: string[] = []
  await once(
    'sidebar',
    () => sub.updateSettings({description: SIDEBAR}),
    done,
    failed,
    'sidebar',
  )
  await once(
    'rules',
    async () => {
      const have = new Set((await sub.getRules()).map(r => r.shortName))
      for (const r of RULES)
        if (!have.has(r.shortName)) await sub.createRule({...r})
    },
    done,
    failed,
    'rules',
  )
  await once(
    'flairs',
    async () => {
      for (const f of FLAIRS) {
        const t = await sub.createPostFlairTemplate({
          ...f,
          modOnly: f.text === 'Daily cake',
        })
        if (f.text === 'Daily cake') await redis.set('flair:daily', t.id)
      }
    },
    done,
    failed,
    'post flairs',
  )
  await once(
    'guide',
    async () => {
      const post = await reddit.submitPost({
        subredditName: name,
        title: GUIDE_TITLE,
        text: GUIDE,
      })
      await post.distinguish()
      await post.sticky(1)
    },
    done,
    failed,
    'pinned guide',
  )
  try {
    const t3 = await redis.get(`daypost:${dayNumber()}`)
    if (t3) {
      const p = await reddit.getPostById(t3 as `t3_${string}`)
      const flairId = await redis.get('flair:daily')
      if (flairId)
        await reddit.setPostFlair({
          subredditName: name,
          postId: p.id,
          flairTemplateId: flairId,
        })
      await p.sticky(2)
    }
  } catch (err) {
    console.error(`setup today: ${err instanceof Error ? err.message : err}`)
  }
  return {done, failed}
}
