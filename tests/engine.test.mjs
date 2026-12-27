// Spielregeln: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { replay, change, checkout, parse, label, average, CRICKET } from '../engine.js';

const cfg = (o = {}) => ({ game: 'x01', start: 501, out: 'double', in: 'single', legs: 1, sets: 1, players: ['A', 'B'], ...o });
const solo = (start, o = {}) => cfg({ start, players: ['A'], ...o });
const T180 = ['T20', 'T20', 'T20'], MISS = ['0', '0', '0'];

test('Darts lesen und beschriften', () => {
  assert.deepEqual(['T20', 'D25', 'S25', 'D8', '0'].map(d => parse(d).p), [60, 50, 25, 16, 0]);
  assert.deepEqual(['T20', 'D25', 'S25', 'S7', '0'].map(label), ['T20', '50', '25', '7', 'Daneben']);
});

test('180 zählt, danach ist der Nächste dran', () => {
  const s = replay(cfg(), T180), p = s.P[0];
  assert.equal(p.left, 321); assert.equal(p.c180, 1); assert.equal(p.c140, 0); assert.equal(p.best, 180); assert.equal(average(p), 180);
  assert.equal(s.turn, 1); assert.deepEqual(s.cur, []); assert.equal(s.visit.sum, 180);
});

test('Angefangene Aufnahme bleibt beim Werfer', () => {
  const s = replay(cfg(), ['T20', 'S5']);
  assert.equal(s.turn, 0); assert.equal(s.sum, 65); assert.equal(s.P[0].left, 436); assert.equal(s.visits, 0);
});

for (const [why, start, log] of [
  ['zu viel', 32, ['S20', 'S20']], ['Rest 1', 32, ['S20', 'S11']], ['auf 0 ohne Doppel', 20, ['S20']], ['auf 0 mit Triple', 60, ['T20']]
]) test(`Überworfen: ${why}`, () => {
  const s = replay(cfg({ start }), log);
  assert.equal(s.P[0].left, start); assert.equal(s.visit.bust, true); assert.equal(s.visit.sum, 0); assert.equal(s.P[0].points, 0);
  assert.equal(s.turn, 1); assert.equal(s.winner, null);
});

test('Überwerfen setzt nur die laufende Aufnahme zurück', () => {
  const s = replay(solo(101), ['T20', '0', '0', 'S20', 'T20']);
  assert.equal(s.P[0].left, 41); assert.equal(s.P[0].last.bust, true);
});

test('Finish mit Doppel und mit Bullseye', () => {
  for (const [start, log] of [[40, ['D20']], [50, ['D25']], [170, ['T20', 'T20', 'D25']]]) {
    const s = replay(cfg({ start }), log);
    assert.equal(s.winner, 0); assert.equal(s.P[0].bestOut, start); assert.equal(s.P[0].on[log.at(-1)], 1);
  }
});

test('Master Out erlaubt Triple, Single Out alles', () => {
  assert.equal(replay(solo(60, { out: 'master' }), ['T20']).winner, 0);
  assert.equal(replay(solo(20, { out: 'master' }), ['S20']).winner, null);
  assert.equal(replay(solo(20, { out: 'single' }), ['S20']).winner, 0);
  assert.equal(replay(solo(20, { out: 'single' }), ['S19', 'S1']).winner, 0);
});

test('Double In: erst ab dem Doppel zählen Punkte, Überwerfen schließt wieder', () => {
  assert.equal(replay(solo(301, { in: 'double' }), T180).P[0].left, 301);
  assert.equal(replay(solo(301, { in: 'double' }), ['T20', 'D20', 'S5']).P[0].left, 256);
  const s = replay(solo(41, { in: 'double' }), ['D20']);
  assert.equal(s.P[0].left, 41); assert.equal(s.P[0].open, false);
});

test('Legs und Sätze, Anwurf wechselt', () => {
  const c = cfg({ start: 40, legs: 2, sets: 2 });
  const one = replay(c, ['D20']);
  assert.equal(one.P[0].legs, 1); assert.equal(one.winner, null); assert.equal(one.turn, 1); assert.equal(one.P[0].left, 40);
  const set = [...['D20'], ...MISS, 'D20'], s = replay(c, set);
  assert.equal(s.P[0].sets, 1); assert.equal(s.P[0].legs, 0); assert.equal(s.visit.set, true); assert.equal(s.turn, 1);
  assert.equal(replay(c, [...set, ...MISS, 'D20', 'D20']).winner, 0);
});

test('Zurücknehmen: letzten Dart aus der Liste streichen', () => {
  const log = ['T20', 'T20', 'D25'], c = cfg({ start: 170 });
  assert.equal(replay(c, log).winner, 0);
  const s = replay(c, log.slice(0, -1));
  assert.equal(s.winner, null); assert.equal(s.turn, 0); assert.equal(s.P[0].left, 50); assert.equal(s.cur.length, 2);
  assert.deepEqual(log, ['T20', 'T20', 'D25']);
  assert.equal(replay(cfg(), T180.slice(0, 2)).turn, 0);
});

test('Cricket: Treffer, Punkte und Sieg', () => {
  const c = cfg({ game: 'cricket' });
  assert.equal(replay(c, ['T20', 'S20', 'S5']).P[0].score, 20);
  assert.equal(replay(c, ['T20', '0', '0', 'T20', '0', '0', 'S20']).P[0].score, 0);
  const s = replay({ ...c, players: ['A'] }, CRICKET.flatMap(v => v === 25 ? ['D25', 'S25'] : ['T' + v]));
  assert.equal(s.winner, 0);
});

test('Checkout-Vorschläge gehen auf und enden erlaubt', () => {
  for (const out of ['double', 'master', 'single']) for (let left = 1; left <= 180; left++) for (let n = 1; n <= 3; n++) {
    const way = checkout(left, n, out); if (!way) continue;
    assert.ok(way.length <= n); assert.equal(replay(solo(left, { out }), way).winner, 0, `${left}, ${n} Darts, ${out}: ${way}`);
  }
  for (const no of [169, 168, 166, 165, 163, 162, 159]) assert.equal(checkout(no, 3, 'double'), null);
  for (let left = 2; left <= 158; left++) assert.ok(checkout(left, 3, 'double'), String(left));
  assert.deepEqual(checkout(170, 3, 'double'), ['T20', 'T20', 'D25']);
});

test('Dart korrigieren: übrige Darts zählen nie für den Nächsten', () => {
  const c = cfg({ start: 40, legs: 2 });
  assert.deepEqual(change(c, ['S10', 'S10'], 0, 'T20'), ['T20']);   // überworfen
  const s = replay(c, change(c, ['S10', 'S10'], 0, 'T20')); assert.equal(s.turn, 1); assert.equal(s.P[1].left, 40);
  assert.deepEqual(change(c, ['S10', 'S10'], 0, 'D20'), ['D20']);   // Leg gewonnen
  assert.deepEqual(change(cfg({ start: 40, legs: 1 }), ['S10', 'S10'], 0, 'D20'), ['D20']);   // Spiel gewonnen
  assert.deepEqual(change(c, ['S10', 'S10'], 0, 'S5'), ['S5', 'S10']);
  assert.deepEqual(change(c, ['S10', 'S10'], 1, 'S5'), ['S10', 'S5']);
  assert.deepEqual(change(c, ['S1', 'S1', 'S1', 'S10', 'S10'], 3, 'T20'), ['S1', 'S1', 'S1', 'T20']);
});
