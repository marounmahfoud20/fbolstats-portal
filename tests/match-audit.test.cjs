const assert = require('node:assert/strict');
const { test } = require('node:test');
const { summarizeMatchAudit } = require('../lib/match-audit.ts');

const lebanon = { name: 'Lebanon Under 20 Women' };
const opponent = { name: 'Jordan Under 20 Women' };
const appearance = (team, role, personId) => ({ team, role, personId });
const event = (team, eventType) => ({ team, eventType });
const result = (ftA, ftB, scores = {}) => ({ ftA, ftB, etA: null, etB: null, pkA: null, pkB: null, ...scores });

test('the audit counts each lineup player once per role and checks assigned officials', () => {
  const audit = summarizeMatchAudit({
    teamA: lebanon.name, teamB: opponent.name, meta: result('2', '1'),
    appearances: [
      appearance(lebanon, 'Starter', 1), appearance(lebanon, 'Starter', 1),
      appearance(lebanon, 'Substitute', 2), appearance(lebanon, 'Goalkeeper', 1),
      appearance(opponent, 'Starter', 3), appearance(opponent, 'Captain', 3),
      appearance(null, 'Referee', 4), appearance(null, 'Assistant 2', 5),
      appearance(null, '4th Official', 6),
    ],
    events: [event(lebanon, 'penalty_goal'), event(opponent, 'own_goal'), event(lebanon, 'penalty_missed')],
  });
  assert.deepEqual(audit.home, { starters: 1, substitutes: 1, goals: 2, goalkeeper: true, captain: false, goalMismatch: null });
  assert.deepEqual(audit.away, { starters: 1, substitutes: 0, goals: 0, goalkeeper: false, captain: true, goalMismatch: null });
  assert.deepEqual(audit.referees, { main: true, assistant1: false, assistant2: true, fourth: true });
});

test('the audit checks the away Lebanon score through extra time and excludes the shootout score', () => {
  const audit = summarizeMatchAudit({
    teamA: opponent.name, teamB: lebanon.name,
    meta: result('1', '1', { etA: '2', etB: '2', pkA: '5', pkB: '4' }),
    appearances: [],
    events: [event(lebanon, 'goal'), event(opponent, 'goal'), event(lebanon, 'own_goal')],
  });
  assert.deepEqual(audit.fullTime, [1, 1]);
  assert.deepEqual(audit.extraTime, [2, 2]);
  assert.deepEqual(audit.penalties, [5, 4]);
  assert.equal(audit.away.goals, 1);
  assert.equal(audit.away.goalMismatch, 2);
  assert.equal(audit.home.goalMismatch, null);
});

test('the audit checks both Lebanon sides and distinguishes a zero score from a missing score', () => {
  const audit = summarizeMatchAudit({
    teamA: 'Lebanon Under 18 Women', teamB: 'Lebanon Under 18 Women B', meta: result('0', ' '),
    appearances: [], events: [event({ name: 'Lebanon Under 18 Women' }, 'goal')],
  });
  assert.deepEqual(audit.fullTime, [0, null]);
  assert.equal(audit.home.goalMismatch, 0);
  assert.equal(audit.away.goalMismatch, null);
});
