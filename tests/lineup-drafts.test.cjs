const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, modules = {}) {
  const source = fs.readFileSync(require.resolve(file), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const context = { exports: {}, console, require: name => {
    if (name in modules) return modules[name];
    if (name === 'crypto') return require(name);
    throw Error(`Unexpected import: ${name}`);
  } };
  vm.runInNewContext(compiled, context);
  return context.exports;
}
const plain = value => JSON.parse(JSON.stringify(value));

function formHarness({ fail = false, existingAppearances = [], pendingSave, initialShirts = { 1: '9', 2: '' } } = {}) {
  const states = [], saves = [], navigation = [], refs = [];
  let cursor = 0;
  let refCursor = 0;
  const jsx = (type, props) => ({ type, props });
  const { default: Form } = load('../app/admin/matches/[id]/edit-lineups/EditLineupForm.tsx', {
    react: {
      useRef: initial => refs[refCursor++] ??= { current: initial },
      useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
        return [states[index], next => { states[index] = typeof next === 'function' ? next(states[index]) : next; }];
      },
    },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'next/navigation': { useRouter: () => ({ push: path => navigation.push(path), refresh: () => navigation.push('refresh') }) },
    '@/lib/edition-shirt-numbers': load('../lib/edition-shirt-numbers.ts'),
    '@/lib/match-actions': { saveMatchLineups: async (...args) => {
      saves.push(plain(args));
      await pendingSave;
      if (fail) throw Error('offline');
    } },
    '@/lib/membership-eligibility': { isMembershipActiveOnDate: () => true },
  });
  const people = ['Alpha', 'Beta', 'Hasan Farhat'].map((commonName, i) => ({ id: i + 1, commonName, firstName: null, lastName: null, position: null }));
  const props = { matchId: 878, matchDate: '2026-11-18', teamA: { id: 10, name: 'Lebanon', memberships: people.map(person => ({ id: person.id, role: 'Player', startDate: null, endDate: null, isActive: true, person })) }, teamB: null, existingAppearances, initialShirts, suggestedShirts: { '10-1': '4', '10-2': '8', '10-3': '4' } };
  const render = () => { cursor = 0; refCursor = 0; return Form(props); };
  function walk(node) {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(n => walk(n));
    return [node, ...walk(node.props?.children)];
  }
  const nodes = () => walk(render());
  const find = label => nodes().find(n => n.props?.['aria-label'] === label);
  const saveButton = () => nodes().find(n => n.type === 'button' && n.props.children === 'Save Lineups');
  const save = () => saveButton().props.onClick();
  return { saves, navigation, nodes, find, save, saveButton };
}

test('rapid lineup clicks call the save action once and allow another attempt after failure', async () => {
  const pending = Promise.withResolvers();
  const h = formHarness({ pendingSave: pending.promise, fail: true });
  const click = h.saveButton().props.onClick;
  const first = click();
  await click();
  assert.equal(h.saves.length, 1);
  assert.equal(h.nodes().find(n => n.type === 'button' && n.props.children === 'Saving...').props.disabled, true);
  pending.resolve();
  await first;
  await h.save();
  assert.equal(h.saves.length, 2);
});

test('multiple pending selections keep candidate rows in place, remain reversible, and only save on demand', async () => {
  const h = formHarness();
  const candidateLabels = () => h.nodes().filter(n => n.type === 'input' && n.props.type === 'checkbox').map(n => n.props['aria-label']);
  const initial = candidateLabels();
  h.find('Select Alpha as starter for Lebanon').props.onChange();
  h.find('Select Beta as substitute for Lebanon').props.onChange();
  h.find('Select Hasan Farhat as starter for Lebanon').props.onChange();
  assert.deepEqual(candidateLabels(), initial);
  assert.equal(h.saves.length, 0);
  h.find('Select Beta as starter for Lebanon').props.onChange();
  assert.equal(h.find('Select Beta as substitute for Lebanon').props.checked, false);
  h.find('Select Beta as starter for Lebanon').props.onChange();
  assert.equal(h.find('Select Beta as starter for Lebanon').props.checked, false);
  await h.save();
  assert.equal(h.saves.length, 1);
  assert.deepEqual(h.saves[0][1], [{ teamId: 10, personId: 1, role: 'Starter' }, { teamId: 10, personId: 3, role: 'Starter' }]);
  assert.deepEqual(h.saves[0][2], [], 'Untouched numbers are resolved when the lineup is saved');
  assert.equal(h.find('Select Alpha as starter for Lebanon'), undefined);
  assert.ok(h.find('Select Beta as starter for Lebanon'));
  assert.ok(h.navigation.includes('refresh'));
});

test('suggested numbers are editable drafts and current match numbers, including cleared values, take precedence', async () => {
  const h = formHarness();
  assert.equal(h.find('Shirt number for Alpha (10)').props.value, '9');
  assert.equal(h.find('Shirt number for Beta (10)').props.value, '');
  assert.equal(h.find('Shirt number for Hasan Farhat (10)').props.value, '4');
  h.find('Shirt number for Hasan Farhat (10)').props.onChange({ target: { value: '17' } });
  assert.equal(h.saves.length, 0);
  h.find('Select Hasan Farhat as substitute for Lebanon').props.onChange();
  await h.save();
  assert.deepEqual(h.saves[0][2], [{ personId: 3, number: '17' }]);
});

test('eligible players sort by saved or suggested number and then by name, with blank numbers last', () => {
  const shirtLabels = form => form.nodes().map(node => node.props?.['aria-label']).filter(label => label?.startsWith('Shirt number for '));
  const alpha = 'Shirt number for Alpha (10)';
  const beta = 'Shirt number for Beta (10)';
  const hasan = 'Shirt number for Hasan Farhat (10)';
  const form = formHarness({ initialShirts: { 1: '12', 2: '' } });
  assert.deepEqual(shirtLabels(form), [hasan, alpha, beta]);
  form.find(hasan).props.onChange({ target: { value: '22' } });
  assert.deepEqual(shirtLabels(form), [hasan, alpha, beta]);

  const tied = formHarness({ initialShirts: { 1: '04', 2: '' } });
  assert.deepEqual(shirtLabels(tied), [alpha, hasan, beta]);
  const blank = formHarness({ initialShirts: { 1: '', 2: '', 3: '' } });
  assert.deepEqual(shirtLabels(blank), [alpha, beta, hasan]);
});

test('failed save keeps selections and edited numbers available to retry', async () => {
  const h = formHarness({ fail: true });
  h.find('Select Hasan Farhat as starter for Lebanon').props.onChange();
  h.find('Shirt number for Hasan Farhat (10)').props.onChange({ target: { value: '' } });
  await h.save();
  assert.equal(h.find('Select Hasan Farhat as starter for Lebanon').props.checked, true);
  assert.equal(h.find('Shirt number for Hasan Farhat (10)').props.value, '');
  assert.ok(h.nodes().some(n => n.props?.role === 'alert'));
  assert.equal(h.navigation.length, 0);
});

test('duplicate shirt numbers highlight both selected teammates and clear as the draft changes', () => {
  const h = formHarness({ existingAppearances: [{ personId: 1, teamId: 10, role: 'Starter' }] });
  const alpha = () => h.find('Shirt number for Alpha (10)');
  const hasan = () => h.find('Shirt number for Hasan Farhat (10)');
  const isHighlighted = input => input.props.className.includes('bg-orange-100');
  hasan().props.onChange({ target: { value: '09' } });
  assert.ok(!isHighlighted(alpha()) && !isHighlighted(hasan()));
  h.find('Select Hasan Farhat as substitute for Lebanon').props.onChange();
  assert.ok(isHighlighted(alpha()) && isHighlighted(hasan()));
  assert.equal(alpha().props['aria-description'], 'Duplicate shirt number for this team');
  hasan().props.onChange({ target: { value: '15' } });
  assert.ok(!isHighlighted(alpha()) && !isHighlighted(hasan()));
  hasan().props.onChange({ target: { value: '9' } });
  assert.ok(isHighlighted(alpha()) && isHighlighted(hasan()));
  h.find('Select Hasan Farhat as substitute for Lebanon').props.onChange();
  assert.ok(!isHighlighted(alpha()) && !isHighlighted(hasan()));
});

test('duplicate shirt matching ignores blanks and the opposing team and marks every teammate sharing a number', () => {
  const { getDuplicateLineupShirts } = load('../lib/edition-shirt-numbers.ts');
  const players = [
    { teamId: 10, personId: 1, number: '1' },
    { teamId: 10, personId: 2, number: '01' },
    { teamId: 10, personId: 3, number: '1' },
    { teamId: 10, personId: 4, number: '' },
    { teamId: 10, personId: 5, number: ' ' },
    { teamId: 20, personId: 6, number: '1' },
  ];
  assert.deepEqual([...getDuplicateLineupShirts(players)], ['10-1', '10-2', '10-3']);
});

test('saved starter/substitute sections do not move players until saving a role change', async () => {
  const h = formHarness({ existingAppearances: [{ personId: 1, teamId: 10, role: 'Starter' }] });
  const role = () => h.find('Lineup role for Alpha (Lebanon)');
  role().props.onChange({ target: { value: 'Substitute' } });
  assert.equal(role().props.value, 'Substitute');
  assert.ok(h.nodes().some(n => n.type === 'h3' && JSON.stringify(n.props.children).includes('Starters') && n.props.children.at(-2) === 1));
  assert.equal(h.saves.length, 0);
  await h.save();
  assert.equal(h.saves[0][1][0].role, 'Substitute');
});

test('saved starters are ordered by shirt number, with blank shirts last and drafts kept in place', () => {
  const h = formHarness({ existingAppearances: [1, 2, 3].map(personId => ({ personId, teamId: 10, role: 'Starter' })) });
  const roles = () => h.nodes().flatMap(n => {
    const label = n.props?.['aria-label'];
    return label?.startsWith('Lineup role for ') ? [label] : [];
  });
  const order = ['Lineup role for Hasan Farhat (Lebanon)', 'Lineup role for Alpha (Lebanon)', 'Lineup role for Beta (Lebanon)'];
  assert.deepEqual(roles(), order);
  h.find('Shirt number for Hasan Farhat (10)').props.onChange({ target: { value: '99' } });
  assert.deepEqual(roles(), order);
});

test('shirt lookup prefers the current edition and applies competition defaults only to unsaved lineup players', async () => {
  const { getLineupShirtNumbers } = load('../lib/edition-shirt-numbers.ts');
  let query;
  const shirt = (personId, teamId, number, seasonId, date, matchId = 700, lineupPersonId = personId) => ({
    personId, number, matchId, match: { date, group: { seasonId }, appearances: [{ personId: lineupPersonId, teamId }] },
  });
  const db = { matchShirtNumber: { findMany: async args => {
    query = plain(args);
    return [
      shirt(3, 10, '9', 56, '2027-01-02'),
      shirt(4, 10, '23', 56, '2027-01-02'),
      shirt(5, 10, '8', 56, '2027-01-02'),
      shirt(3, 10, '8', 55, '2026-11-16'),
      shirt(3, 10, '4', 55, '2026-11-15'),
      shirt(5, 10, '11', 54, '2025-11-10'),
      shirt(3, 20, '18', 54, '2025-11-10'),
      shirt(9, 10, '2', 54, '2025-11-10', 700, 7),
      shirt(6, 10, '17', 54, '2025-11-10'),
    ];
  } } };
  const numbers = plain(await getLineupShirtNumbers(db, {
    matchId: 878, seasonId: 55, leagueId: 25, date: '2026-11-18', teamIds: [10, 20],
    appearances: [{ personId: 6, teamId: 10, role: 'Starter' }, { personId: 4, teamId: 10, role: 'Captain' }],
  }));
  assert.deepEqual(numbers, { '10-3': '8', '10-4': '23', '10-5': '11', '20-3': '18' });
  assert.deepEqual(query.where.match.group, { season: { leagueId: 25 } });
  assert.deepEqual(query.where.match.appearances.some.teamId, { in: [10, 20] });
  assert.deepEqual(query.where.match.OR, [
    { group: { seasonId: 55 }, OR: [{ date: { lt: '2026-11-18' } }, { date: '2026-11-18', id: { lt: 878 } }] },
    { group: { seasonId: { not: 55 } } },
  ]);
  assert.deepEqual(query.where.matchId, { not: 878 });
  assert.deepEqual(query.orderBy[0], { match: { date: { sort: 'desc', nulls: 'last' } } });
});

test('the displayed lineup inherits numbers for saved starters and substitutes without match-specific shirt rows', () => {
  const { getMatchShirtNumbers } = load('../lib/edition-shirt-numbers.ts');
  const numbers = getMatchShirtNumbers([
    { personId: 1419, teamId: 13, role: 'Starter' },
    { personId: 140, teamId: 13, role: 'Substitute' },
    { personId: 5, teamId: 20, role: 'Starter' },
    { personId: 7, teamId: null, role: 'Main Referee' },
    { personId: 8, teamId: 13, role: 'Coach' },
  ], [], { '13-1419': '4', '13-140': '1', '13-5': '9', '13-7': '10', '13-8': '11' });
  assert.deepEqual(plain(numbers), { 1419: '4', 140: '1' });
});

test('displayed inherited numbers never replace a match-specific edit or an explicitly cleared number', () => {
  const { getMatchShirtNumbers } = load('../lib/edition-shirt-numbers.ts');
  const numbers = getMatchShirtNumbers([
    { personId: 1, teamId: 13, role: 'Starter' },
    { personId: 2, teamId: 13, role: 'Substitute' },
  ], [{ personId: 1, number: '17' }, { personId: 2, number: '' }], { '13-1': '4', '13-2': '5' });
  assert.deepEqual(plain(numbers), { 1: '17', 2: '' });
});

function actionHarness({ fail = false, authenticated = true } = {}) {
  let state = { appearances: [{ personId: 90, teamId: null, role: 'Main Referee' }, { personId: 1, teamId: 10, role: 'Starter' }], shirts: [{ personId: 1, number: '9' }, { personId: 2, number: '' }] };
  const calls = [];
  const db = { $transaction: async run => {
    calls.push('transaction');
    const draft = structuredClone(state);
    const tx = {
      match: { findUnique: async () => ({ id: 878, teamA: 'Lebanon', teamB: 'Iraq', date: '2026-11-18', group: { seasonId: 55, season: { leagueId: 25 } }, shirts: draft.shirts.slice(), appearances: draft.appearances.slice() }) },
      team: { findMany: async () => [{ id: 10 }, { id: 20 }] },
      matchAppearance: {
        deleteMany: async () => { draft.appearances = draft.appearances.filter(a => a.teamId === null); },
        createMany: async ({ data }) => { draft.appearances.push(...data); },
      },
      matchShirtNumber: {
        findMany: async () => [
          { personId: 1, matchId: 800, number: '4', match: { date: '2026-11-10', group: { seasonId: 55 }, appearances: [{ personId: 1, teamId: 10 }] } },
          { personId: 2, matchId: 800, number: '8', match: { date: '2026-11-10', group: { seasonId: 55 }, appearances: [{ personId: 2, teamId: 10 }] } },
          { personId: 3, matchId: 650, number: '4', match: { date: '2025-11-18', group: { seasonId: 54 }, appearances: [{ personId: 3, teamId: 10 }] } },
          { personId: 4, matchId: 650, number: '17', match: { date: '2025-11-18', group: { seasonId: 54 }, appearances: [{ personId: 4, teamId: 10 }] } },
        ],
        deleteMany: async ({ where }) => { draft.shirts = draft.shirts.filter(s => !where.personId.in.includes(s.personId)); },
        createMany: async ({ data }) => { if (fail) throw Error('write failed'); draft.shirts.push(...data); },
      },
    };
    const result = await run(tx);
    state = draft;
    return result;
  } };
  const { saveMatchLineups } = load('../lib/match-actions.ts', {
    '@/lib/admin-activity': { withAdminActivity: async (_name, _args, run) => run() },
    '@/lib/prisma': db,
    'next/cache': { revalidatePath: path => calls.push(path) },
    'next/headers': { cookies: async () => ({}) },
    '@/lib/adminAuth': { getAdminUserFromCookies: () => authenticated ? 'admin' : null },
    '@/lib/substitutions': {},
    '@/lib/edition-shirt-numbers': load('../lib/edition-shirt-numbers.ts'),
    '@/lib/match-bookings': load('../lib/match-bookings.ts'),
  });
  return { saveMatchLineups, state: () => plain(state), calls };
}

test('lineup save saves the other-edition default for new players and preserves existing numbers', async () => {
  const h = actionHarness();
  await h.saveMatchLineups(878, [1, 2, 3].map(personId => ({ personId, teamId: 10, role: 'Starter' })));
  assert.equal(h.state().appearances[0].role, 'Main Referee');
  assert.equal(h.state().shirts.find(s => s.personId === 1).number, '9');
  assert.equal(h.state().shirts.find(s => s.personId === 2).number, '');
  assert.equal(h.state().shirts.find(s => s.personId === 3).number, '4');
  await h.saveMatchLineups(878, [{personId: 4, teamId: 10, role: 'Starter'}], [{personId: 4, number: ''}]);
  await h.saveMatchLineups(878, [{personId: 4, teamId: 10, role: 'Substitute'}]);
  assert.equal(h.state().shirts.find(s => s.personId === 4).number, '');
  assert.equal(h.calls.filter(c => c === 'transaction').length, 3);
});

test('explicit number edits and clearing override edition defaults', async () => {
  const h = actionHarness();
  await h.saveMatchLineups(878, [{ personId: 3, teamId: 10, role: 'Substitute' }], [{ personId: 3, number: '' }]);
  assert.equal(h.state().shirts.find(s => s.personId === 3).number, '');
});

test('a shirt write failure rolls back the entire lineup and does not refresh pages', async () => {
  const h = actionHarness({ fail: true });
  const before = h.state();
  await assert.rejects(h.saveMatchLineups(878, [{ personId: 3, teamId: 10, role: 'Starter' }]), /write failed/);
  assert.deepEqual(h.state(), before);
  assert.equal(h.calls.some(c => c.startsWith('/admin/')), false);
});

test('lineup writes require authentication and reject numbers for players outside the lineup', async () => {
  const h = actionHarness({ authenticated: false });
  await assert.rejects(h.saveMatchLineups(878, []), /Unauthorized/);
  assert.equal(h.calls.length, 0);
  const valid = actionHarness();
  const before = valid.state();
  await assert.rejects(valid.saveMatchLineups(878, [], [{ personId: 3, number: '4' }]), /Only lineup players/);
  assert.deepEqual(valid.state(), before);
});
