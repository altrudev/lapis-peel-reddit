import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {
  boardInfo,
  checkScore,
  dailyDef,
  dayDate,
  dayNumber,
  fromRankValue,
  LEVELS,
  PALS,
  rankValue,
} from './levels.ts'

test('day 1 is 2026-12-07 UTC and days roll at midnight UTC', () => {
  assert.equal(dayNumber(Date.UTC(2026, 11, 7, 0, 0, 1)), 1)
  assert.equal(dayNumber(Date.UTC(2026, 11, 7, 23, 59)), 1)
  assert.equal(dayNumber(Date.UTC(2026, 11, 8)), 2)
  assert.equal(dayDate(1), '2026-12-07')
})

test('daily cakes are deterministic and valid', () => {
  for (let day = 1; day < 400; day++) {
    const a = dailyDef(day)
    assert.deepEqual(a, dailyDef(day))
    assert.ok(a.wi >= 0 && a.wi < 3 && a.li >= 0 && a.li < 8)
    assert.ok(a.pal >= 0 && a.pal < PALS[a.wi]!.length)
    assert.ok(boardInfo(a.id))
  }
  assert.equal(dailyDef(1).name, 'Kue lapis')
  assert.equal(dailyDef(2).name, 'Lapis legit')
})

test('score checks match the altru.dev rules', () => {
  const L = boardInfo('w1-1')!
  assert.equal(L.pieces, 6)
  assert.equal(L.par, 6 * 1.4 + 2)
  assert.equal(
    checkScore(L, {score: 1500, ms: 9000, stars: 3, tears: 0}),
    undefined,
  )
  assert.ok(
    checkScore(L, {score: 1500, ms: 500, stars: 3, tears: 0}),
    'too fast',
  )
  assert.ok(
    checkScore(L, {score: 999999, ms: 9000, stars: 3, tears: 0}),
    'too high',
  )
  assert.ok(
    checkScore(L, {score: 1500, ms: 9000, stars: 3, tears: 1}),
    '3 stars with a tear',
  )
  assert.ok(
    checkScore(L, {score: 1500.5, ms: 9000, stars: 2, tears: 0}),
    'not an integer',
  )
  assert.equal(boardInfo('w4-1'), undefined)
  assert.equal(boardInfo('d0'), undefined)
  assert.equal(boardInfo('w1-6b'), undefined)
})

test('rank value orders by points, then time', () => {
  assert.ok(rankValue(1000, 9000) > rankValue(999, 1000))
  assert.ok(rankValue(1000, 9000) > rankValue(1000, 9001))
  assert.deepEqual(fromRankValue(rankValue(1234, 56789)), {
    score: 1234,
    ms: 56789,
  })
})

test('level table matches the game file', () => {
  const src = readFileSync(
    new URL('../../game-src/lapis.src.html', import.meta.url),
    'utf8',
  )
  const worlds = [...src.matchAll(/ {2}L:(\[\[.*\]\])\}/g)].map(m => m[1]!)
  assert.equal(worlds.length, 3)
  worlds.forEach((txt, wi) => {
    const rows = JSON.parse(
      txt
        .replace(/\{warm:1,x:(\d+)\}/g, '{"x":$1}')
        .replace(/\{prunes:\d+,x:(\d+)\}/g, '{"x":$1}')
        .replace(/\{x:(\d+)\}/g, '{"x":$1}')
        .replace(/([,[])\./g, '$10.'),
    )
    rows.forEach(
      (
        r: [number, number, number, number, number, {x?: number}?],
        li: number,
      ) => {
        assert.deepEqual(
          [r[0], r[1], r[5]?.x ?? 0],
          [...LEVELS[wi]![li]!],
          `w${wi + 1}-${li + 1}`,
        )
      },
    )
  })
})
