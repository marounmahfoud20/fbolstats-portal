const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, modules = {}) {
  const source = fs.readFileSync(require.resolve(file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const context = { exports: {}, require: name => modules[name] };
  vm.runInNewContext(outputText, context);
  return context.exports;
}

function bookingHarness(role = 'Head Coach') {
  const writes = [];
  const matchEvent = {};
  for (const method of ['create', 'update']) {
    matchEvent[method] = async query => {
      writes.push({ method, ...JSON.parse(JSON.stringify(query)) });
      return { ...query.data, id: query.where?.id ?? 72 };
    };
  }
  const { saveMatchEventEntry } = load('../lib/match-actions.ts', {
    '@/lib/admin-activity': { withAdminActivity: async (_name, _args, run) => run() },
    '@/lib/prisma': {
      matchAppearance: { findFirst: async ({ where }) =>
        where.id === 19 && where.matchId === 20 && where.personId === 31 && where.teamId === 6
          ? { role, teamId: 6 }
          : null },
      matchEvent,
    },
    'next/cache': { revalidatePath() {} },
    'next/headers': { cookies: async () => ({}) },
    '@/lib/adminAuth': { getAdminUserFromCookies: () => 'admin' },
    '@/lib/substitutions': load('../lib/substitutions.ts'),
    '@/lib/match-bookings': load('../lib/match-bookings.ts'),
  });
  return { saveMatchEventEntry, writes };
}

const booking = {
  coachAppearanceId: 19, personId: 31, teamId: 6,
  eventType: 'yellow_card', minute: '45+3', bookingReason: 'Dissent',
};

test('coach cards retain their minute, added time and reason and can be edited using the saved ID', async () => {
  const { saveMatchEventEntry, writes } = bookingHarness();
  const saved = await saveMatchEventEntry(20, booking);
  assert.equal(saved.ok, true);
  assert.equal(saved.event.id, 72);
  assert.deepEqual(writes[0].data, {
    matchId: 20, personId: 31, teamId: 6, eventType: 'yellow_card', minute: '45', extraTime: '3',
    bookingReason: 'Dissent', assistPersonId: null, goalType: null,
  });
  for (const eventType of ['second_yellow', 'red_card']) {
    const updated = await saveMatchEventEntry(20, { ...booking, eventId: saved.event.id, eventType });
    assert.equal(updated.ok, true);
    assert.equal(updated.event.eventType, eventType);
    assert.deepEqual(writes.at(-1).where, { id: 72, matchId: 20 });
  }
});

test('coach bookings reject non-card events, invalid times, and a missing coach assignment', async () => {
  const { saveMatchEventEntry, writes } = bookingHarness();
  for (const change of [{ eventType: 'goal' }, { minute: 'HT' }, { coachAppearanceId: 20 }, { teamId: 8 }]) {
    const result = await saveMatchEventEntry(20, { ...booking, ...change });
    assert.equal(result.ok, false);
  }
  assert.equal(writes.length, 0);
});
