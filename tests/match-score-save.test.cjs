const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function scoreSaveHarness({ authenticated = true, fail = false } = {}) {
  const writes = [];
  const refreshed = [];
  const modules = {
    '@/lib/admin-activity': { withAdminActivity: async (_name, _args, run) => run() },
    '@/lib/prisma': { match: { update: async args => {
      writes.push(JSON.parse(JSON.stringify(args)));
      if (fail) throw Error('score write failed');
    } } },
    'next/cache': { revalidatePath: path => refreshed.push(path) },
    'next/headers': { cookies: async () => ({}) },
    '@/lib/adminAuth': { getAdminUserFromCookies: () => authenticated ? 'admin' : null },
    '@/lib/substitutions': {},
    '@/lib/edition-shirt-numbers': {},
    crypto: require('node:crypto'),
  };
  const source = fs.readFileSync(require.resolve('../lib/match-actions.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const context = { exports: {}, require: name => modules[name] };
  vm.runInNewContext(outputText, context);
  return { save: context.exports.saveMatchMeta, writes, refreshed };
}

test('scores and status save in one nested match update', async () => {
  const h = scoreSaveHarness();
  await h.save(20, { status: 'Played', ftA: '2', ftB: '0', etA: '' });
  const scores = { ftA: '2', ftB: '0', etA: '' };
  assert.deepEqual(h.writes, [{
    where: { id: 20 },
    data: { status: 'Played', meta: { upsert: { create: scores, update: scores } } },
  }]);
  assert.deepEqual(h.refreshed, ['/admin/matches/20', '/admin/errors']);
});

test('status-only saves leave score metadata alone, and score-only saves omit status', async () => {
  const h = scoreSaveHarness();
  await h.save(20, { status: 'Postponed' });
  await h.save(21, { htA: '1' });
  assert.deepEqual(h.writes, [
    { where: { id: 20 }, data: { status: 'Postponed' } },
    { where: { id: 21 }, data: { meta: { upsert: { create: { htA: '1' }, update: { htA: '1' } } } } },
  ]);
});

test('failed or unauthorized score saves do not refresh pages', async () => {
  const failed = scoreSaveHarness({ fail: true });
  await assert.rejects(failed.save(20, { status: 'Played', ftA: '3' }), /score write failed/);
  assert.equal(failed.writes.length, 1);
  assert.deepEqual(failed.refreshed, []);
  const unauthorized = scoreSaveHarness({ authenticated: false });
  await assert.rejects(unauthorized.save(20, { status: 'Played' }), /Unauthorized/);
  assert.deepEqual(unauthorized.writes, []);
});
