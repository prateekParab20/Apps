const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./logic.js');

test('Epley matches the previous calculator for 100 x 5', function () {
  assert.equal(Math.round(L.epley(100, 5) * 10) / 10, 116.7);
  assert.equal(L.epley(100, 1), 100);
  assert.equal(L.epley(0, 5), 0);
});

test('weight converts between kg and lbs and stores kg', function () {
  const lbs = L.toDisplayWeight(100, 'lbs');
  assert.equal(lbs, 220.5);
  assert.equal(L.toKg(lbs, 'lbs'), 100);
  assert.equal(L.toDisplayWeight(40, 'kg'), 40);
});

test('week count uses the calendar week and does not treat old sessions as this week', function () {
  const now = new Date('2026-09-24T12:00:00');
  const workouts = [
    { date: '2026-09-23T10:00:00' },
    { date: '2026-09-20T10:00:00' },
    { date: '2026-09-01T10:00:00' }
  ];
  assert.equal(L.weekCount(workouts, now), 2);
});

test('streak is current, and stops when a day is missed', function () {
  const now = new Date('2026-09-24T18:00:00');
  assert.equal(L.streak([
    { date: '2026-09-24T08:00:00' },
    { date: '2026-09-23T08:00:00' },
    { date: '2026-09-22T08:00:00' }
  ], now), 3);
  assert.equal(L.streak([
    { date: '2026-09-24T08:00:00' },
    { date: '2026-09-24T20:00:00' },
    { date: '2026-09-22T08:00:00' }
  ], now), 1);
  assert.equal(L.streak([{ date: '2026-08-01T08:00:00' }], now), 0);
  assert.equal(L.streak([{ date: '2026-09-23T08:00:00' }], now), 1);
  assert.equal(L.bestStreak([
    { date: '2026-09-10T08:00:00' },
    { date: '2026-09-11T08:00:00' },
    { date: '2026-09-12T08:00:00' },
    { date: '2026-09-13T08:00:00' },
    { date: '2026-09-23T08:00:00' }
  ], []), 4);
});

test('streak shields cover a one-day miss and buddy codes round-trip', function () {
  const now = new Date('2026-09-24T18:00:00');
  const workouts = [
    { date: '2026-09-22T08:00:00' },
    { date: '2026-09-21T08:00:00' },
    { date: '2026-09-20T08:00:00' },
    { date: '2026-09-19T08:00:00' },
    { date: '2026-09-18T08:00:00' },
    { date: '2026-09-17T08:00:00' },
    { date: '2026-09-16T08:00:00' }
  ];
  assert.equal(L.streak(workouts, now), 0);
  const meta = L.reconcileStreakMeta(workouts, { freezes: 0, earnedFromSessions: 0, protectedDays: [] }, now);
  assert.equal(meta.freezes, 0);
  assert.ok(meta.protectedDays.length === 1);
  /* 7 trained days + the shielded miss = 8. */
  assert.equal(L.streak(workouts, now, meta.protectedDays), 8);
  const sevenMore = workouts.concat([
    { date: '2026-09-15T08:00:00' },
    { date: '2026-09-14T08:00:00' },
    { date: '2026-09-13T08:00:00' },
    { date: '2026-09-12T08:00:00' },
    { date: '2026-09-11T08:00:00' },
    { date: '2026-09-10T08:00:00' },
    { date: '2026-09-09T08:00:00' }
  ]);
  const earned = L.reconcileStreakMeta(sevenMore, { freezes: 0, earnedFromSessions: 0, protectedDays: [] }, new Date('2026-09-09T18:00:00'));
  assert.equal(earned.freezes, 2);
  const code = L.encodeBuddyCard({ id: 'sl_test', name: 'Ada', streak: 5, best: 12, sessions: 20, updated: '2026-09-24T00:00:00.000Z' });
  assert.ok(code.indexOf('SL1.') === 0);
  const decoded = L.decodeBuddyCard(code);
  assert.equal(decoded.name, 'Ada');
  assert.equal(decoded.streak, 5);
  assert.equal(decoded.best, 12);
  const friends = L.upsertFriend([], decoded);
  assert.equal(friends.length, 1);
  assert.equal(friends[0].id, 'sl_test');
});

test('custom routines resolve their own exercises, not the push day', function () {
  const programs = {
    push: { exercises: [{ id: 101, name: 'Bench' }] }
  };
  const templates = [{
    id: 'custom_1',
    name: 'Arms',
    exercises: [{ id: 700, name: 'Curl' }, { id: 701, name: 'Extension' }]
  }];
  const resolved = L.resolveSessionExercises({
    dayType: 'custom_1',
    programs: programs,
    templates: templates,
    workout: {}
  });
  assert.deepEqual(resolved.map(function (ex) { return ex.id; }), [700, 701]);
});

test('resolveExerciseByName maps swap labels onto library demos', function () {
  const library = [
    { id: 705, name: 'Push-Up' },
    { id: 704, name: 'Pec Deck / Machine Fly' },
    { id: 729, name: 'Reverse Pec Deck' },
    { id: 737, name: 'Barbell Bicep Curl' },
    { id: 301, name: 'Smith Machine Bench Press' },
    { id: 866, name: 'Strict Pull-Up' },
    { id: 797, name: 'Commando Pull-Up' },
    { id: 757, name: 'Romanian Deadlift (Barbell)' },
    { id: 777, name: 'Ab Wheel Rollout' }
  ];
  assert.equal(L.resolveExerciseByName(library, 'Push-Ups').id, 705);
  assert.equal(L.resolveExerciseByName(library, 'Barbell Curl').id, 737);
  assert.equal(L.resolveExerciseByName(library, 'Pec Deck').id, 704);
  assert.equal(L.resolveExerciseByName(library, 'Smith Bench').id, 301);
  assert.equal(L.resolveExerciseByName(library, 'RDL').id, 757);
  /* Strict mode refuses fuzzy jumps onto a different movement. */
  assert.equal(L.resolveExerciseByName(library, 'Pull-Up'), null);
  assert.equal(L.resolveExerciseByName(library, 'Machine Chest Press'), null);
  assert.equal(L.resolveExerciseByName(library, 'Ab Wheel', { fuzzy: true }).id, 777);
  assert.equal(L.resolveExerciseByName(library, 'Totally Made Up Move'), null);
});

test('saved sessionExercises still receive workout overrides on resume', function () {
  const resolved = L.resolveSessionExercises({
    dayType: 'push',
    programs: { push: { exercises: [{ id: 101, name: 'Bench', muscles: ['Chest'], cue: 'Old' }] } },
    templates: [],
    sessionExercises: [{ id: 101, name: 'Bench', muscles: ['Chest'], cue: 'Old' }],
    workout: {
      overrides: {
        101: { name: 'Machine press', cue: '', muscles: [], hidePhoto: true, description: 'Replacement' }
      }
    }
  });
  assert.equal(resolved[0].name, 'Machine press');
  assert.equal(resolved[0].hidePhoto, true);
  assert.equal(resolved[0].cue, '');
  assert.deepEqual(resolved[0].muscles, []);
});

test('session overrides can hide a stale demo photo after a name-only swap', function () {
  const withHide = L.resolveSessionExercises({
    dayType: 'push',
    programs: { push: { exercises: [{ id: 101, name: 'Bench' }] } },
    templates: [],
    workout: {
      overrides: { 101: { name: 'Machine press', hidePhoto: true } }
    }
  });
  assert.equal(withHide[0].name, 'Machine press');
  assert.equal(withHide[0].hidePhoto, true);
});

test('name-only swap overrides clear old cue muscles and category', function () {
  const resolved = L.resolveSessionExercises({
    dayType: 'push',
    programs: {
      push: {
        exercises: [{
          id: 101,
          name: 'Bench',
          muscles: ['Chest'],
          cue: 'Brace hard',
          category: 'Push',
          alternatives: ['Push-Ups'],
          description: 'Press'
        }]
      }
    },
    templates: [],
    workout: {
      overrides: {
        101: {
          name: 'Mystery Move',
          description: 'Replacement for Bench.',
          cue: '',
          muscles: [],
          category: '',
          alternatives: [],
          hidePhoto: true
        }
      }
    }
  });
  assert.equal(resolved[0].name, 'Mystery Move');
  assert.equal(resolved[0].cue, '');
  assert.deepEqual(resolved[0].muscles, []);
  assert.equal(resolved[0].category, '');
  assert.deepEqual(resolved[0].alternatives, []);
  assert.equal(resolved[0].hidePhoto, true);
});

test('saved session exercises and extras survive a resume', function () {
  const resolved = L.resolveSessionExercises({
    dayType: 'push',
    programs: { push: { exercises: [{ id: 101, name: 'Bench' }] } },
    templates: [],
    sessionExercises: [{ id: 900, name: 'Saved move' }],
    workout: { extraExercises: [{ id: 901, name: 'Ignored when session list exists' }] }
  });
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].name, 'Saved move');

  const withExtra = L.resolveSessionExercises({
    dayType: 'push',
    programs: { push: { exercises: [{ id: 101, name: 'Bench' }] } },
    templates: [],
    workout: {
      extraExercises: [{ id: 501, name: 'Cable Crunch' }],
      overrides: { 101: { name: 'Machine press' } }
    }
  });
  assert.equal(withExtra[0].name, 'Machine press');
  assert.equal(withExtra[1].name, 'Cable Crunch');
});

test('volume ignores empty set slots and personal records skip null sets', function () {
  const workout = {
    exercises: [{
      id: 101,
      name: 'Bench',
      completedSets: [null, { weight: 80, reps: 5 }, { weight: 85, reps: 3 }]
    }]
  };
  assert.equal(L.volumeOf(workout), 80 * 5 + 85 * 3);
  const history = [{
    exercises: [{ id: 101, completedSets: [{ weight: 70, reps: 5 }, null] }]
  }];
  const prs = L.personalRecords(workout, history, function (ex) { return ex.name; });
  assert.equal(prs.length, 1);
  assert.equal(prs[0].weight, 85);
  assert.equal(L.personalRecords(workout, [], function (ex) { return ex.name; }).length, 0);
});

test('progress series keeps best set and estimated 1RM in order', function () {
  const workouts = [
    { date: '2026-09-02T10:00:00', exercises: [{ id: 101, name: 'Bench', completedSets: [{ weight: 60, reps: 8 }] }] },
    { date: '2026-09-01T10:00:00', exercises: [{ id: 101, name: 'Bench', completedSets: [{ weight: 50, reps: 8 }] }] },
    { date: '2026-09-02T10:00:00', exercises: [{ id: 202, completedSets: [] }] }
  ];
  const series = L.progressSeries(workouts, 101);
  assert.equal(series.length, 2);
  assert.equal(series[0].bestWeight, 50);
  assert.equal(series[1].bestWeight, 60);
  assert.ok(series[1].est1rm > series[0].est1rm);
  const summary = L.exerciseSummaries(workouts, function (ex) { return ex.name || 'Exercise'; });
  assert.equal(summary[0].id, 101);
  assert.equal(summary[0].bestWeight, 60);
  assert.equal(summary[0].sessions, 2);
});

test('overload suggestion adds weight only at the top of the rep range', function () {
  const up = L.suggestOverload({ weight: 40, reps: 12 }, '8-12', 'kg');
  assert.equal(up.kind, 'weight');
  assert.equal(up.display, 42.5);
  assert.equal(up.reps, 8);
  assert.equal(up.label, '42.5 × 8');
  const reps = L.suggestOverload({ weight: 40, reps: 8 }, '8-12', 'kg');
  assert.equal(reps.kind, 'reps');
  assert.equal(reps.reps, 9);
  assert.equal(reps.display, 40);
  const pounds = L.suggestOverload({ weight: 40, reps: 12 }, '8-12', 'lbs');
  assert.equal(pounds.display, L.toDisplayWeight(40, 'lbs') + 5);
  assert.equal(L.formatRest(90), '1:30');
  assert.equal(L.formatRest(5), '0:05');
});

test('backup reader accepts the old export and rejects anything else', function () {
  const backup = L.buildBackup({ workouts: [{ date: '2026-01-01', exercises: [] }], templates: [{ id: 'custom_1' }], unit: 'lbs', weight: 70 });
  assert.equal(backup.app, 'StrongLean');
  const parsed = L.parseBackup(JSON.stringify({ app: 'StrongLean', workouts: backup.workouts, settings: { unit: 'kg', weight: '65' } }));
  assert.equal(parsed.workouts.length, 1);
  assert.equal(parsed.templates, null);
  assert.throws(function () { L.parseBackup('{"app":"Other","workouts":[]}'); });
});

test('chart places a larger value higher on the line', function () {
  const points = L.chartGeometry([10, 20], 100, 40, 4);
  assert.ok(points[1].y < points[0].y);
  assert.equal(L.chartGeometry([10], 100, 40, 4), null);
});

test('updating a logged set does not restart rest, and a swap does not prefill the new exercise', function () {
  assert.equal(L.shouldStartRest(null), true);
  assert.equal(L.shouldStartRest({ weight: 0, reps: 0 }), true);
  assert.equal(L.shouldStartRest({ weight: 40, reps: 8 }), false);
  assert.equal(L.prefillFromSet({ weight: 40, reps: 8, exerciseId: 101 }, 101).weight, 40);
  assert.equal(L.prefillFromSet({ weight: 40, reps: 8, exerciseId: 101 }, 700), null);
  assert.equal(L.prefillFromSet({ weight: 40, reps: 8 }, 700).weight, 40);
});

test('elapsed time and average duration stay honest', function () {
  assert.equal(L.formatElapsed(65000), '01:05');
  assert.equal(L.formatElapsed(3661000), '1:01:01');
  assert.equal(L.avgDuration([{ durationMin: 40 }, { durationMin: 50 }, { durationMin: 0 }]), 45);
  assert.equal(L.avgDuration([]), null);
});

const catalog = [
  { id: 1, name: 'Bench Press', muscles: ['Chest', 'Triceps'], reps: '8-12', sets: 3, rest: 90 },
  { id: 2, name: 'Incline Press', muscles: ['Upper Chest', 'Shoulders'], reps: '8-12', sets: 3, rest: 90 },
  { id: 3, name: 'Shoulder Press', muscles: ['Shoulders', 'Triceps'], reps: '8-12', sets: 3, rest: 90 },
  { id: 4, name: 'Lateral Raise', muscles: ['Side Delts'], reps: '12-15', sets: 3, rest: 60 },
  { id: 5, name: 'Pushdown', muscles: ['Triceps'], reps: '10-12', sets: 3, rest: 60 },
  { id: 6, name: 'Row', muscles: ['Mid Back', 'Biceps'], reps: '8-12', sets: 3, rest: 90 },
  { id: 7, name: 'Pulldown', muscles: ['Lats', 'Biceps'], reps: '8-12', sets: 3, rest: 90 },
  { id: 8, name: 'Face Pull', muscles: ['Rear Delts'], reps: '12-15', sets: 3, rest: 60 },
  { id: 9, name: 'Curl', muscles: ['Biceps'], reps: '10-12', sets: 3, rest: 60 },
  { id: 10, name: 'Squat', muscles: ['Quads', 'Glutes'], reps: '8-12', sets: 3, rest: 120 },
  { id: 11, name: 'Romanian Deadlift', muscles: ['Hamstrings', 'Glutes'], reps: '8-10', sets: 3, rest: 90 },
  { id: 12, name: 'Calf Raise', muscles: ['Calves'], reps: '12-15', sets: 3, rest: 45 },
  { id: 13, name: 'Leg Press', muscles: ['Quads'], reps: '8-12', sets: 3, rest: 90 },
  { id: 22, name: 'Goblet Squat', muscles: ['Quads', 'Glutes'], reps: '8-12', sets: 3, rest: 90 },
  { id: 23, name: 'Hip Thrust', muscles: ['Glutes'], reps: '8-12', sets: 3, rest: 90 },
  { id: 24, name: 'Step-Up', muscles: ['Quads', 'Glutes'], reps: '8-10', sets: 3, rest: 60 },
  { id: 25, name: 'Leg Curl', muscles: ['Hamstrings'], reps: '10-12', sets: 3, rest: 60 },
  { id: 14, name: 'Plank', muscles: ['Core'], reps: '30-45 sec', sets: 2, rest: 30 },
  { id: 15, name: 'Dead Bug', muscles: ['Abs'], reps: '8-12', sets: 3, rest: 45 },
  { id: 16, name: 'World\'s Greatest Stretch', muscles: ['Hips'], reps: '5 / side', sets: 2, rest: 30 },
  { id: 17, name: 'Cat-Cow', muscles: ['Spine Mobility'], reps: '8', sets: 2, rest: 20 },
  { id: 18, name: 'Couch Stretch', muscles: ['Hip Flexors'], reps: '30 sec', sets: 2, rest: 20 },
  { id: 19, name: 'Brisk Walk', muscles: ['Cardio', 'Legs'], reps: '10-20 min', sets: 1, rest: 0 },
  { id: 20, name: 'Machine Chest Press', muscles: ['Chest', 'Triceps'], reps: '8-12', sets: 3, rest: 90 },
  { id: 21, name: 'Dip', muscles: ['Chest', 'Triceps'], reps: '6-10', sets: 3, rest: 90 }
];

test('a block is four weeks, then it is ready to change', function () {
  const plan = L.normalizePlan({ goal: 'strength', days: 4, blockStart: '2026-11-01', emphasis: ['push', 'pull'] }, new Date(2026, 10, 1));
  assert.equal(L.blockWeek(plan, new Date(2026, 10, 1)), 1);
  assert.equal(L.blockWeek(plan, new Date(2026, 10, 7)), 1);
  assert.equal(L.blockWeek(plan, new Date(2026, 10, 8)), 2);
  assert.equal(L.blockWeek(plan, new Date(2026, 10, 28)), 4);
  assert.equal(L.blockWeek(plan, new Date(2026, 10, 29)), 5);
});

test('strength weeks add a set, then ease off, and days do not repeat the same list', function () {
  const plan = L.normalizePlan({ goal: 'strength', days: 4, blockStart: '2026-11-01', emphasis: ['push', 'pull'], variation: 0, blockIndex: 0 }, new Date(2026, 10, 1));
  const base = L.buildSession({ library: catalog, plan: plan, week: 1, slot: 0 });
  const build = L.buildSession({ library: catalog, plan: plan, week: 2, slot: 0 });
  const ease = L.buildSession({ library: catalog, plan: plan, week: 4, slot: 0 });
  const other = L.buildSession({ library: catalog, plan: plan, week: 1, slot: 1 });
  assert.equal(base.weekName, 'Base');
  assert.ok(base.exercises.every(function (ex) { return ex.reps === '4-6' && ex.sets === 4; }));
  assert.ok(build.exercises.every(function (ex) { return ex.sets === 5; }));
  assert.ok(ease.exercises.every(function (ex) { return ex.sets < build.exercises[0].sets; }));
  assert.notDeepEqual(base.exercises.map(function (ex) { return ex.id; }), other.exercises.map(function (ex) { return ex.id; }));
  assert.equal(catalog[0].sets, 3);
  assert.equal(base.title, 'Upper body');
  assert.equal(other.title, 'Lower body');
  const push = L.buildSession({ library: catalog, plan: Object.assign({}, plan, { split: 'push-pull' }), week: 1, slot: 0 });
  const pull = L.buildSession({ library: catalog, plan: Object.assign({}, plan, { split: 'push-pull' }), week: 1, slot: 1 });
  assert.equal(push.title, 'Push');
  assert.equal(pull.title, 'Pull');
  assert.ok(push.exercises.every(function (ex) { return /bench|press|raise|pushdown|dip/i.test(ex.name); }));
});

test('upper-lower 3-day weeks are Upper → Lower → Upper with plain titles', function () {
  const plan = L.normalizePlan({ goal: 'strength', days: 3, split: 'upper-lower', blockStart: '2026-11-01', variation: 0, blockIndex: 0 }, new Date(2026, 10, 1));
  const week = [0, 1, 2].map(function (slot) {
    return L.buildSession({ library: catalog, plan: plan, week: 1, slot: slot });
  });
  assert.equal(plan.days, 3);
  assert.deepEqual(week.map(function (s) { return s.title; }), [
    'Upper body',
    'Lower body',
    'Upper body'
  ]);
  week.forEach(function (session) {
    assert.ok(!/[AB]$/.test(session.title));
    assert.ok(session.title.indexOf('This block') === -1);
  });
});

test('upper-lower weeks stay Upper → Lower → Upper → Lower with plain titles', function () {
  const plan = L.normalizePlan({ goal: 'strength', days: 4, split: 'upper-lower', blockStart: '2026-11-01', variation: 0, blockIndex: 0 }, new Date(2026, 10, 1));
  const week = [0, 1, 2, 3].map(function (slot) {
    return L.buildSession({ library: catalog, plan: plan, week: 1, slot: slot });
  });
  assert.deepEqual(week.map(function (s) { return s.title; }), [
    'Upper body',
    'Lower body',
    'Upper body',
    'Lower body'
  ]);
  week.forEach(function (session) {
    assert.ok(!/[AB]$/.test(session.title) && !/^Upper [A-Z]$/.test(session.title));
    assert.ok(session.title.indexOf('Day ') === -1);
  });
  assert.equal(week[0].dayIndex, undefined);
  assert.equal(week[0].focus, 'Chest, back, arms');
  assert.equal(week[1].focus, 'Quads, hamstrings, glutes');
  assert.equal(week[2].focus, week[0].focus);
  assert.equal(week[3].focus, week[1].focus);
  assert.notDeepEqual(week[0].exercises.map(function (ex) { return ex.id; }), week[2].exercises.map(function (ex) { return ex.id; }));
  assert.notDeepEqual(week[1].exercises.map(function (ex) { return ex.id; }), week[3].exercises.map(function (ex) { return ex.id; }));

  const fullPlan = L.normalizePlan({ goal: 'strength', days: 4, split: 'full', blockStart: '2026-11-01' }, new Date(2026, 10, 1));
  const fulls = [0, 1, 2, 3].map(function (slot) {
    return L.buildSession({ library: catalog, plan: fullPlan, week: 1, slot: slot });
  });
  assert.deepEqual(fulls.map(function (s) { return s.title; }), ['Full body', 'Full body', 'Full body', 'Full body']);
  const fullIds = fulls.map(function (s) { return s.exercises.map(function (ex) { return ex.id; }).join(','); });
  assert.notEqual(fullIds[0], fullIds[1]);
  assert.notEqual(fullIds[0], fullIds[2]);
});

test('later weeks and a finished session change which exercises are chosen', function () {
  const plan = L.normalizePlan({ goal: 'muscle', days: 3, split: 'push-pull', blockStart: '2026-11-01', variation: 0 }, new Date(2026, 10, 1));
  const first = L.buildSession({ library: catalog, plan: plan, week: 1, slot: 0 });
  const later = L.buildSession({ library: catalog, plan: plan, week: 3, slot: 0 });
  const varied = L.buildSession({ library: catalog, plan: Object.assign({}, plan, { variation: 1 }), week: 1, slot: 0 });
  const ids = function (session) { return session.exercises.map(function (ex) { return ex.id; }).join(','); };
  assert.notEqual(ids(first), ids(later));
  assert.notEqual(ids(first), ids(varied));
  const avoided = L.buildSession({ library: catalog, plan: plan, week: 1, slot: 2, avoidIds: [10, 11] });
  assert.ok(avoided.exercises.every(function (ex) { return [10, 11].indexOf(ex.id) === -1; }));
});

test('mobility and cardio are separate sessions from the lifting split', function () {
  const plan = L.normalizePlan({ goal: 'strength', split: 'push-pull', days: 3, blockStart: '2026-11-01' }, new Date(2026, 10, 1));
  const mobility = L.buildSession({ library: catalog, plan: plan, mode: 'mobility', week: 1, slot: 0 });
  const cardio = L.buildSession({ library: catalog, plan: plan, mode: 'cardio', week: 1, slot: 0 });
  const lift = L.buildSession({ library: catalog, plan: plan, mode: 'strength', week: 1, slot: 0 });
  assert.equal(mobility.title, 'Hips');
  assert.ok(mobility.exercises.every(function (ex) { return /stretch|hip|couch|cat-cow|pose|pigeon|figure-4|90/i.test(ex.name); }));
  assert.ok(mobility.exercises.every(function (ex) { return ex.name !== 'Brisk Walk' && ex.name !== 'Bench Press'; }));
  assert.equal(cardio.title, 'Easy');
  assert.equal(cardio.exercises[0].name, 'Brisk Walk');
  assert.equal(cardio.exercises[0].sets, 1);
  assert.equal(lift.title, 'Push');
  assert.ok(lift.exercises.every(function (ex) { return ex.name !== 'Brisk Walk' && !/stretch/i.test(ex.name); }));
});

test('progress after four weeks moves the target muscles', function () {
  const plan = L.normalizePlan({
    goal: 'mixed',
    days: 4,
    blockStart: '2026-10-01',
    emphasis: ['push', 'pull'],
    variation: 0,
    blockIndex: 0
  }, new Date(2026, 9, 1));
  const workouts = [{
    date: '2026-10-10T12:00:00',
    exercises: [
      { id: 1, muscles: ['Chest'], completedSets: [{ weight: 80, reps: 5 }] },
      { id: 6, muscles: ['Mid Back'], completedSets: [{ weight: 60, reps: 8 }] }
    ]
  }];
  const stayed = L.advancePlan(plan, [], new Date(2026, 9, 20), catalog);
  assert.equal(stayed.changed, false);
  const moved = L.advancePlan(plan, workouts, new Date(2026, 9, 29), catalog);
  assert.equal(moved.changed, true);
  assert.equal(moved.plan.split, 'upper-lower');
  assert.equal(moved.plan.blockStart, '2026-10-29');
  assert.equal(moved.plan.variation, 1);
  assert.match(moved.message, /Upper \/ Lower/);
  const quiet = L.advancePlan(plan, [], new Date(2026, 9, 29), catalog);
  assert.equal(quiet.changed, true);
  assert.equal(quiet.plan.split, 'upper-lower');
  assert.match(quiet.message, /No sessions/);
});

test('the next session slot skips days already trained this week', function () {
  const plan = L.normalizePlan({ days: 4, blockIndex: 2, blockStart: '2026-11-16' }, new Date(2026, 10, 18));
  const now = new Date(2026, 10, 18, 15);
  const workouts = [{ date: '2026-11-18T08:00:00', plan: { blockIndex: 2, slot: 0 }, exercises: [] }];
  const next = L.nextSlot(workouts, plan, now);
  assert.equal(next.doneToday, true);
  assert.equal(next.slot, 1);
});

test('strength sessions get a short mobility warm-up ahead of main lifts', function () {
  const library = [
    { id: 1, name: 'Cat-Cow', muscles: ['Spine'], sets: 2, reps: '8' },
    { id: 2, name: 'World\'s Greatest Stretch', muscles: ['Hips'], sets: 2, reps: '5' },
    { id: 3, name: 'Open Book Stretch', muscles: ['Spine'], sets: 2, reps: '8' },
    { id: 4, name: '90/90 Hip Stretch', muscles: ['Hips'], sets: 2, reps: '30 sec' },
    { id: 7, name: 'Jumping Jacks', muscles: ['Cardio'], sets: 1, reps: '30-45 sec' },
    { id: 8, name: 'Standing Side Stretch', muscles: ['Obliques', 'Mobility'], sets: 1, reps: '20-30 sec / side' },
    { id: 9, name: 'Arm Circles', muscles: ['Shoulders', 'Mobility'], sets: 1, reps: '20-30 sec' },
    { id: 5, name: 'Bench Press', muscles: ['Chest'], sets: 3, reps: '5' },
    { id: 6, name: 'Row', muscles: ['Back'], sets: 3, reps: '8' }
  ];
  const main = [library[7], library[8]];
  const withWarm = L.withWarmup(main, library, { mode: 'strength', day: 'upper', seed: 3 });
  assert.ok(withWarm.length >= 5);
  assert.equal(withWarm[0].phase, 'warmup');
  assert.equal(withWarm[withWarm.length - 1].phase, 'main');
  assert.equal(withWarm[withWarm.length - 1].name, 'Row');
  const warmNames = withWarm.filter(function (ex) { return ex.phase === 'warmup'; }).map(function (ex) { return ex.name; });
  assert.ok(warmNames.some(function (name) {
    return /Jumping Jacks|Arm Circles|Side Stretch|Cat-Cow|Open Book|World/i.test(name);
  }));
  const mobilityOnly = L.withWarmup(main, library, { mode: 'mobility' });
  assert.equal(mobilityOnly.length, 2);
  assert.ok(mobilityOnly.every(function (ex) { return ex.phase === 'main'; }));
});

test('milestones celebrate firsts, streaks, records, and a return', function () {
  const now = new Date(2026, 10, 18, 12);
  assert.equal(L.freshMilestones([], [], now).length, 0);
  const first = [{ date: '2026-11-18T08:00:00', plan: { mode: 'strength' }, exercises: [] }];
  const opened = L.freshMilestones(first, [], now).map(function (item) { return item.id; });
  assert.deepEqual(opened, ['first', 'strength']);
  assert.equal(L.freshMilestones(first, ['first', 'strength'], now).length, 0);
  const streak = [
    { date: '2026-11-18T08:00:00', exercises: [] },
    { date: '2026-11-17T08:00:00', exercises: [] },
    { date: '2026-11-16T08:00:00', exercises: [] }
  ];
  assert.ok(L.freshMilestones(streak, [], now).some(function (item) { return item.id === 'streak3'; }));
  assert.ok(L.freshMilestones(streak, [], now).some(function (item) { return item.id === 'week'; }));
  const prs = L.freshMilestones([
    { date: '2026-11-10T08:00:00', exercises: [{ id: 1, completedSets: [{ weight: 40, reps: 5 }] }] },
    { date: '2026-11-18T08:00:00', exercises: [{ id: 1, completedSets: [{ weight: 50, reps: 5 }] }] }
  ], [], now);
  assert.ok(prs.some(function (item) { return item.id === 'pr'; }));
  assert.ok(prs.some(function (item) { return item.id === 'back'; }));
  const board = L.milestoneBoard(first, now);
  assert.equal(board.find(function (item) { return item.id === 'ten'; }).earned, false);
  assert.equal(board.find(function (item) { return item.id === 'first'; }).earned, true);
  assert.ok(board.some(function (item) { return item.id === 'streak14'; }));
  assert.ok(board.some(function (item) { return item.id === 'fifty'; }));
  assert.ok(board.some(function (item) { return item.group === 'comebacks'; }));
  const groups = L.milestoneGroups(board);
  assert.ok(groups.length >= 4);
  assert.ok(groups.every(function (group) { return group.total > 0; }));
});

test('calendar ULU suggests Upper then Lower across scheduled days', function () {
  const plan = L.normalizePlan({ goal: 'strength', days: 4, split: 'upper-lower', blockStart: '2026-11-01' }, new Date(2026, 10, 1));
  assert.deepEqual(L.rotationFor(plan), ['upper', 'lower']);
  const schedule = L.normalizeSchedule({ nextIndex: 0 }, plan);
  assert.deepEqual(schedule.weekdays, [1, 2, 4, 5]);
  const now = new Date(2026, 10, 2); /* Monday */
  const grid = L.monthGrid(2026, 10, schedule, plan, [], now);
  const planned = grid.cells.filter(function (cell) { return !cell.empty && (cell.status === 'planned' || cell.status === 'today'); });
  assert.ok(planned.length >= 4);
  assert.equal(planned[0].type, 'upper');
  assert.equal(planned[1].type, 'lower');
  assert.equal(planned[2].type, 'upper');
  assert.equal(planned[3].type, 'lower');
  assert.equal(planned[0].title, 'Upper body');
  assert.equal(planned[1].title, 'Lower body');

  const afterUpper = L.advanceSchedule(schedule, plan, 'upper');
  assert.equal(afterUpper.nextIndex, 1);
  const nextGrid = L.monthGrid(2026, 10, afterUpper, plan, [
    { date: '2026-11-02T08:00:00', typeName: 'Upper body', plan: { mode: 'strength', day: 'upper' }, exercises: [] }
  ], now);
  const upcoming = nextGrid.cells.filter(function (cell) {
    return !cell.empty && cell.date > '2026-11-02' && (cell.status === 'planned' || cell.status === 'today');
  });
  assert.equal(upcoming[0].type, 'lower');
  assert.equal(upcoming[1].type, 'upper');
});

test('full-body calendar defaults every session day to Full body', function () {
  const plan = L.normalizePlan({ goal: 'strength', days: 3, split: 'full', blockStart: '2026-11-01' }, new Date(2026, 10, 1));
  assert.deepEqual(L.rotationFor(plan), ['full']);
  const schedule = L.normalizeSchedule({}, plan);
  assert.deepEqual(schedule.weekdays, [1, 3, 5]);
  const now = new Date(2026, 10, 2);
  const grid = L.monthGrid(2026, 10, schedule, plan, [], now);
  const planned = grid.cells.filter(function (cell) { return !cell.empty && cell.type; });
  assert.ok(planned.length >= 3);
  planned.forEach(function (cell) {
    assert.equal(cell.type, 'full');
    assert.equal(cell.title, 'Full body');
  });
  const advanced = L.advanceSchedule(schedule, plan, 'full');
  assert.equal(advanced.nextIndex, 0);
  const still = L.monthGrid(2026, 10, advanced, plan, [], now).cells.filter(function (cell) {
    return !cell.empty && (cell.status === 'planned' || cell.status === 'today');
  });
  still.forEach(function (cell) { assert.equal(cell.type, 'full'); });
});

test('calendar day tweaks persist and skips leave the rotation alone', function () {
  const plan = L.normalizePlan({ days: 4, split: 'upper-lower', blockStart: '2026-11-01' }, new Date(2026, 10, 1));
  let schedule = L.normalizeSchedule({ nextIndex: 0 }, plan);
  schedule = L.setScheduleDay(schedule, plan, '2026-11-03', { type: 'upper' });
  schedule = L.setScheduleDay(schedule, plan, '2026-11-02', { skip: true });
  const now = new Date(2026, 10, 2);
  const grid = L.monthGrid(2026, 10, schedule, plan, [], now);
  const tue = grid.cells.find(function (cell) { return cell.date === '2026-11-03'; });
  const mon = grid.cells.find(function (cell) { return cell.date === '2026-11-02'; });
  assert.equal(mon.status, 'skip');
  assert.equal(tue.type, 'upper');
  assert.equal(tue.tweaked, true);
  const built = L.buildSession({ library: catalog, plan: plan, week: 1, day: 'lower' });
  assert.equal(built.title, 'Lower body');
  assert.equal(built.day, 'lower');
});

test('monthGrid shows mobility and cardio logs alongside strength plans', function () {
  const plan = L.normalizePlan({ days: 4, split: 'upper-lower', blockStart: '2026-11-01' }, new Date(2026, 10, 1));
  const schedule = L.normalizeSchedule({ nextIndex: 0 }, plan);
  const now = new Date(2026, 10, 5); /* Thursday */
  const workouts = [
    { date: '2026-11-02T08:00:00', typeName: 'Upper body', plan: { mode: 'strength', day: 'upper' }, exercises: [] },
    { date: '2026-11-03T09:00:00', typeName: 'Hips', plan: { mode: 'mobility' }, exercises: [] },
    { date: '2026-11-04T07:30:00', typeName: 'Easy', plan: { mode: 'cardio' }, exercises: [] },
    { date: '2026-11-05T18:00:00', typeName: 'Hips', plan: { mode: 'mobility' }, exercises: [] }
  ];
  const grid = L.monthGrid(2026, 10, schedule, plan, workouts, now);
  const mon = grid.cells.find(function (cell) { return cell.date === '2026-11-02'; });
  const tue = grid.cells.find(function (cell) { return cell.date === '2026-11-03'; });
  const wed = grid.cells.find(function (cell) { return cell.date === '2026-11-04'; });
  const thu = grid.cells.find(function (cell) { return cell.date === '2026-11-05'; });

  assert.equal(mon.status, 'done');
  assert.equal(mon.type, 'upper');
  assert.equal(mon.hasLog, true);
  assert.deepEqual(mon.loggedModes, ['strength']);

  assert.equal(tue.hasLog, true);
  assert.ok(tue.loggedModes.indexOf('mobility') >= 0);
  assert.equal(tue.short, 'M');
  assert.notEqual(tue.status, 'done');

  assert.equal(wed.hasLog, true);
  assert.ok(wed.loggedModes.indexOf('cardio') >= 0);
  assert.equal(wed.short, 'C');

  /* Mobility on a planned strength day keeps the strength suggestion and marks the log. */
  assert.equal(thu.hasLog, true);
  assert.ok(thu.loggedModes.indexOf('mobility') >= 0);
  assert.ok(thu.type === 'upper' || thu.type === 'lower');
  assert.ok(thu.status === 'today' || thu.status === 'planned');
  assert.ok(thu.short === 'U' || thu.short === 'L');
});

test('weekday presets and custom days drive the calendar', function () {
  const plan = L.normalizePlan({ days: 4, split: 'upper-lower', blockStart: '2026-11-01' }, new Date(2026, 10, 1));
  let schedule = L.applyWeekdayPreset({}, plan, 'weekdays');
  assert.deepEqual(schedule.weekdays, [1, 2, 3, 4, 5]);
  assert.deepEqual(schedule.modeDays.strength, [1, 2, 3, 4, 5]);
  assert.equal(schedule.preset, 'weekdays');
  schedule = L.applyWeekdayPreset(schedule, plan, 'mwf');
  assert.deepEqual(schedule.weekdays, [1, 3, 5]);
  assert.equal(schedule.preset, 'mwf');
  schedule = L.setScheduleWeekdays(schedule, plan, [2, 4, 6]);
  assert.deepEqual(schedule.weekdays, [2, 4, 6]);
  assert.equal(schedule.preset, 'custom');
  const now = new Date(2026, 10, 2);
  const grid = L.monthGrid(2026, 10, schedule, plan, [], now);
  const planned = grid.cells.filter(function (cell) {
    return !cell.empty && cell.type && (cell.status === 'planned' || cell.status === 'today');
  });
  planned.forEach(function (cell) {
    assert.ok([2, 4, 6].indexOf(cell.weekday) >= 0);
  });
});

test('day mode tracking marks mobility and cardio on the grid', function () {
  const plan = L.normalizePlan({ days: 4, split: 'upper-lower', blockStart: '2026-11-01' }, new Date(2026, 10, 1));
  let schedule = L.normalizeSchedule({ nextIndex: 0 }, plan);
  schedule = L.setScheduleDay(schedule, plan, '2026-11-03', { modes: ['mobility', 'cardio'] });
  const now = new Date(2026, 10, 2);
  const grid = L.monthGrid(2026, 10, schedule, plan, [], now);
  const tue = grid.cells.find(function (cell) { return cell.date === '2026-11-03'; });
  assert.ok(tue.plannedModes.indexOf('mobility') >= 0);
  assert.ok(tue.plannedModes.indexOf('cardio') >= 0);
  assert.ok(tue.markModes.indexOf('mobility') >= 0);
  assert.ok(tue.markModes.indexOf('cardio') >= 0);
});

test('lift, mobility, and cardio use separate weekly days', function () {
  const plan = L.normalizePlan({ days: 3, split: 'upper-lower', blockStart: '2026-11-01' }, new Date(2026, 10, 1));
  let schedule = L.applyModeWeekdayPreset({}, plan, 'strength', 'mwf');
  schedule = L.applyModeWeekdayPreset(schedule, plan, 'mobility', 'tue_thu');
  schedule = L.setModeWeekdays(schedule, plan, 'cardio', [6]);
  assert.deepEqual(schedule.modeDays.strength, [1, 3, 5]);
  assert.deepEqual(schedule.modeDays.mobility, [2, 4]);
  assert.deepEqual(schedule.modeDays.cardio, [6]);
  const now = new Date(2026, 10, 2); /* Monday */
  const grid = L.monthGrid(2026, 10, schedule, plan, [], now);
  const mon = grid.cells.find(function (cell) { return cell.date === '2026-11-02'; });
  const tue = grid.cells.find(function (cell) { return cell.date === '2026-11-03'; });
  const sat = grid.cells.find(function (cell) { return cell.date === '2026-11-07'; });
  assert.ok(mon.plannedModes.indexOf('strength') >= 0);
  assert.ok(mon.type === 'upper' || mon.type === 'lower');
  assert.ok(tue.plannedModes.indexOf('mobility') >= 0);
  assert.ok(!tue.type);
  assert.ok(tue.plannedModes.indexOf('strength') < 0);
  assert.ok(sat.plannedModes.indexOf('cardio') >= 0);
  assert.ok(sat.plannedModes.indexOf('strength') < 0);
});

require('./library.js');
const Lib = global.GymLibrary;

test('plan equipment defaults to gym and keeps a saved choice', function () {
  assert.deepEqual(L.normalizePlan({}, new Date()).equipment, ['gym']);
  assert.deepEqual(L.normalizePlan({ equipment: 'home' }, new Date()).equipment, ['bodyweight']);
  assert.deepEqual(L.normalizePlan({ equipment: 'spaceship' }, new Date()).equipment, ['gym']);
  assert.equal(L.normalizePlan({ equipment: 'home' }, new Date()).gearChosen, false);
  assert.equal(L.equipmentLabel('home'), 'Home');
  assert.equal(L.equipmentLabel(['dumbbells', 'chair']), 'Dumbbells, Chair');
  assert.equal(L.equipmentLabel(['bodyweight', 'dumbbells', 'bench', 'gym']), 'Dumbbells, Bench, Full gym');
  assert.equal(L.equipmentLabel('calisthenics'), 'Pull-up bar');
  assert.equal(L.requiredGear({ name: 'Chair Dip' }), 'bodyweight');
  assert.equal(L.availableForEquipment({ name: 'Chair Dip' }, 'home'), false);
  assert.equal(L.availableForEquipment({ name: 'Bench Dip' }, ['chair']), false);
  assert.equal(L.availableForEquipment({ name: 'Bench Dip' }, ['bench']), true);
  assert.equal(L.placeLabel({ name: 'Bench Dip' }, ['bench']), 'Bench');
});

test('dumbbells without a bench do not program bench presses', function () {
  const bells = ['dumbbells'];
  assert.equal(L.availableForEquipment({ name: 'Incline Dumbbell Press', description: 'Set bench to 30-45 degrees.' }, bells), false);
  assert.equal(L.availableForEquipment({ name: 'Dumbbell Bench Press', description: 'Lie on bench.' }, bells), false);
  assert.equal(L.availableForEquipment({ name: 'Floor Press', description: 'Lie on floor, press dumbbells.' }, bells), true);
  assert.equal(L.availableForEquipment({ name: 'Incline Dumbbell Press' }, ['dumbbells', 'bench']), true);
  assert.equal(L.availableForEquipment({ name: 'Dumbbell Bench' }, ['dumbbells']), false);
  assert.equal(L.availableForEquipment({ name: 'Incline Push-Up' }, ['dumbbells', 'chair']), false);
  assert.equal(L.availableForEquipment({ name: 'Dumbbell Bench' }, ['dumbbells', 'bench']), true);
  assert.equal(L.availableForEquipment({ name: 'Seated Dumbbell Shoulder Press' }, ['dumbbells']), true);
  const standingPress = L.fitExerciseForGear({ name: 'Seated Dumbbell Shoulder Press', description: 'Sit with back supported.' }, ['dumbbells']);
  assert.equal(standingPress.name, 'Standing Dumbbell Shoulder Press');
  assert.ok(!/bench|sit /i.test(standingPress.description));
  const floorRow = L.fitExerciseForGear({ name: 'Single Arm Dumbbell Row', description: 'Support on bench or knee.' }, ['dumbbells']);
  assert.ok(!/bench/i.test(floorRow.description));
  const chairCopenhagen = L.fitExerciseForGear({ name: 'Copenhagen Plank (modified)', description: 'Top leg supported on bench.' }, ['chair']);
  assert.ok(/chair/i.test(chairCopenhagen.description));
  assert.ok(!/bench/i.test(chairCopenhagen.description));
  const adapted = L.adaptExercisesForEquipment(Lib.programs.push.exercises, Lib.library, bells);
  assert.ok(adapted.length >= 4);
  adapted.forEach(function (ex) {
    assert.equal(L.availableForEquipment(ex, bells), true, ex.name);
    assert.ok(!/bench|incline/i.test(ex.name), ex.name);
  });
  const withChair = L.adaptExercisesForEquipment(Lib.programs.push.exercises, Lib.library, ['chair']);
  assert.ok(!withChair.some(function (ex) { return /dip|bench|incline/i.test(ex.name); }));
  const withBench = L.adaptExercisesForEquipment(Lib.programs.push.exercises, Lib.library, ['bench']);
  assert.ok(withBench.some(function (ex) { return /bench dip/i.test(ex.name); }));
});

test('home and calisthenics libraries drop gym-only machines', function () {
  const home = L.filterLibraryByEquipment(Lib.library, 'home');
  const gym = L.filterLibraryByEquipment(Lib.library, 'gym');
  const bells = L.filterLibraryByEquipment(Lib.library, 'home-weights');
  const bars = L.filterLibraryByEquipment(Lib.library, 'calisthenics');
  assert.equal(gym.length, Lib.library.length);
  assert.ok(home.length < gym.length);
  assert.ok(home.every(function (ex) { return L.availableForEquipment(ex, 'home'); }));
  assert.ok(!home.some(function (ex) { return /barbell back squat|leg press|cable chest fly/i.test(ex.name); }));
  assert.ok(home.some(function (ex) { return ex.name === 'Push-Up'; }));
  assert.ok(home.some(function (ex) { return ex.name === 'Bodyweight Cossack Reach'; }));
  assert.ok(!home.some(function (ex) { return ex.name === 'Cossack Squat Halo'; }));
  assert.ok(bells.some(function (ex) { return ex.name === 'Cossack Squat Halo'; }));
  assert.ok(!bells.some(function (ex) { return ex.name === 'Barbell Back Squat'; }));
  assert.ok(bars.some(function (ex) { return /pull-up/i.test(ex.name); }));
  assert.ok(!bars.some(function (ex) { return ex.name === 'Kettlebell Swing'; }));
  assert.ok(!home.some(function (ex) { return /band|pallof|cable|machine|barbell/i.test(ex.name); }));
  assert.ok(!bars.some(function (ex) { return /band|dumbbell|kettlebell|barbell/i.test(ex.name); }));
  assert.ok(!bells.some(function (ex) { return /bench|incline/i.test(ex.name); }));
  const bands = L.filterLibraryByEquipment(Lib.library, ['bands']);
  assert.ok(bands.some(function (ex) { return ex.name === 'Resistance Band Chest Press'; }));
  assert.ok(bands.some(function (ex) { return ex.name === 'Band Good Morning'; }));
  assert.ok(!home.some(function (ex) { return /box jump|foam roller/i.test(ex.name); }));
  assert.ok(!bars.some(function (ex) { return /box jump|foam roller/i.test(ex.name); }));
  assert.equal(L.placeLabel(Lib.library.find(function (ex) { return ex.name === 'Walking Lunge'; }), 'home'), 'Home');
});

test('strength sessions stay inside the chosen equipment', function () {
  ['home', 'calisthenics', 'home-weights'].forEach(function (equipment) {
    const plan = L.normalizePlan({
      goal: 'strength', days: 4, split: 'upper-lower', equipment: equipment, blockStart: '2026-11-01'
    }, new Date(2026, 10, 1));
    const session = L.buildSession({ library: Lib.library, plan: plan, week: 1, slot: 0 });
    assert.ok(session.exercises.length >= 4);
    session.exercises.forEach(function (ex) {
      assert.equal(L.availableForEquipment(ex, equipment), true, equipment + ' leaked ' + ex.name);
      if (equipment === 'home') {
        assert.ok(!/band|cable|barbell|machine|dumbbell|kettlebell/i.test(ex.name), ex.name);
      }
    });
  });
});

test('loaded mobility uses weights when you have them and bodyweight at home', function () {
  const loaded = L.loadedMobilitySession(Lib.library, 'home-weights');
  const plain = L.loadedMobilitySession(Lib.library, 'home');
  assert.deepEqual(loaded.map(function (ex) { return ex.name; }), [
    'Cossack Squat Halo',
    'Cossack Twist + Lunge Chop',
    'ISO Lunge Hold Chop',
    'Lunge Twist Halo'
  ]);
  assert.deepEqual(plain.map(function (ex) { return ex.name; }), [
    'Bodyweight Cossack Reach',
    'Bodyweight Cossack Twist to Lunge',
    'Iso Split Squat Reach',
    'Bodyweight Lunge Twist'
  ]);
  assert.ok(loaded.every(function (ex) { return ex.sets === 4; }));
  const homeFlow = L.homeStrengthSession(Lib.library, 'home');
  assert.ok(homeFlow.length >= 4);
  homeFlow.forEach(function (ex) {
    assert.equal(L.availableForEquipment(ex, 'home'), true, ex.name);
  });
});

test('a home lower routine does not repeat the same split squat', function () {
  const adapted = L.adaptExercisesForEquipment(Lib.programs.lower.exercises, Lib.library, ['chair']);
  const keys = adapted.map(function (ex) { return L.movementKey(ex.name); });
  assert.equal(keys.filter(function (key) { return key === 'bulgarian split squat'; }).length, 1);
  assert.equal(new Set(keys).size, keys.length);
  const bare = L.adaptExercisesForEquipment(Lib.programs.lower.exercises, Lib.library, 'home');
  assert.ok(!bare.some(function (ex) { return /bulgarian|bench/i.test(ex.name); }));
});

test('a gym push routine swaps to home moves when equipment is home', function () {
  const adapted = L.adaptExercisesForEquipment(Lib.programs.push.exercises, Lib.library, 'home');
  assert.ok(adapted.length >= 4);
  adapted.forEach(function (ex) {
    assert.equal(L.availableForEquipment(ex, 'home'), true, ex.name);
  });
  assert.ok(!adapted.some(function (ex) { return /cable|dumbbell bench|band/i.test(ex.name); }));
});

test('a gym pull routine stays a pull when equipment is home', function () {
  const adapted = L.adaptExercisesForEquipment(Lib.programs.pull.exercises, Lib.library, 'home');
  assert.ok(adapted.length >= 3);
  adapted.forEach(function (ex) {
    assert.equal(L.availableForEquipment(ex, 'home'), true, ex.name);
  });
  assert.ok(!adapted.some(function (ex) { return /pike|push-up|band|cable|dumbbell/i.test(ex.name); }));
  assert.ok(adapted.some(function (ex) { return /row|curl|superman|inverted/i.test(ex.name); }));
});

require('./media.js');
const Media = global.GymMedia;

test('home library demos stay off commercial-gym photo frames', function () {
  const gymFrame = /Barbell|Dumbbell|Cable|Machine|Smith|Kettlebell|Band_|Leg_Press|Pulldown|Air_Bike|Side_Bridge|Bear_Crawl_Sled|Handstand_Push|Step-up_with_Knee|Flat_Bench|Glute_Kickback|Stability_Ball|Russian_Twist|Mountain_Climbers|Flutter_Kicks|Jackknife|Single_Leg_Glute|Plyo_Push|Scissor_Kick|Isometric_Wipers|Push_Up_to_Side|Single-Arm_Push|Push-Ups_With_Feet|cdn\.jsdelivr\.net/i;
  const blockedLocal = /brisk-walk|chin-tuck|thoracic-stretch|l-sit|march-place|box-jump|bike\.jpg|elliptical|rower|assisted-pull-up|svend-press|trap-bar|landmine|smith-|battling|med-ball/i;
  [['bodyweight'], ['bodyweight', 'chair'], ['dumbbells'], ['bar']].forEach(function (equipment) {
    L.filterLibraryByEquipment(Lib.library, equipment).forEach(function (ex) {
      const url = Media.photoUrl(ex.id, equipment) || '';
      assert.ok(!blockedLocal.test(url), equipment.join('+') + ' ' + ex.name + ' still uses a blocked local photo: ' + url);
      if (equipment.indexOf('dumbbells') < 0 && equipment.indexOf('bar') < 0) {
        assert.ok(!gymFrame.test(url), equipment.join('+') + ' ' + ex.name + ' still uses a gym frame: ' + url);
        assert.ok(!url || url.indexOf('media/photos/') === 0, ex.name + ' should use a local home demo or the fallback icon');
      }
    });
  });
  assert.ok(/cdn\.jsdelivr\.net/.test(Media.photoUrl(401, 'gym') || ''), 'gym leg press should keep its gym demo');
  assert.ok(/Dumbbell_Bicep_Curl/.test(Media.photoUrl(206, ['dumbbells']) || ''), 'dumbbell curl should keep its demo when dumbbells are selected');
  assert.ok(/media\/photos\/push-up/.test(Media.photoUrl(705, ['bodyweight']) || ''), 'push-up should keep its home demo');
  assert.equal(Media.photoUrl(102, ['dumbbells']), null);
  assert.ok(/Bent_Over_Two-Dumbbell_Row/.test(Media.photoUrl(204, ['dumbbells']) || ''), 'row without a bench should not use the bench demo');
  assert.ok(/One-Arm_Dumbbell_Row/.test(Media.photoUrl(204, ['dumbbells', 'bench']) || ''), 'row keeps the bench demo when a bench is selected');
  assert.ok(/Standing_Dumbbell_Press/.test(Media.photoUrl(103, ['dumbbells', 'chair']) || ''), 'shoulder press without a bench should stand');
  assert.ok(/Seated_Dumbbell_Press/.test(Media.photoUrl(103, ['dumbbells', 'bench']) || ''), 'shoulder press keeps the bench demo when a bench is selected');
  assert.equal(Media.photoUrl(728, ['dumbbells']), null);
  assert.ok(/Standing_Bent-Over_One-Arm_Dumbbell_Triceps_Extension/.test(Media.photoUrl(746, ['dumbbells']) || ''));
  assert.equal(Media.photoUrl(843, ['bands']), null);
});

test('sessions without a bench never show a bench move or bench demo', function () {
  [['dumbbells'], ['dumbbells', 'chair'], ['bodyweight'], ['bands']].forEach(function (equipment) {
    const plan = L.normalizePlan({
      goal: 'strength', days: 4, split: 'upper-lower', equipment: equipment, gearChosen: true, blockStart: '2026-12-15'
    }, new Date('2026-12-19'));
    for (let slot = 0; slot < 4; slot += 1) {
      const session = L.buildSession({ library: Lib.library, plan: plan, week: 1, slot: slot, now: new Date('2026-12-19') });
      session.exercises.forEach(function (ex) {
        const fitted = L.fitExerciseForGear(ex, equipment);
        const text = [fitted.name, fitted.description, fitted.cue].join(' ');
        assert.ok(!/\bbench\b/i.test(text), equipment.join('+') + ' programmed ' + fitted.name + ': ' + text);
        const url = Media.photoUrl(fitted.id, equipment) || '';
        assert.ok(!/bench|incline|One-Arm_Dumbbell_Row|Seated_Dumbbell_Press|Seated_Bent-Over_Rear_Delt|Tricep_Dumbbell_Kickback|Seated_Band_Hamstring/i.test(url), fitted.name + ' ' + url);
      });
    }
  });
});

test('some home bodyweight moves are labeled Home outside the Home category', function () {
  const hidden = ['Walking Lunge', 'Lateral Lunge', 'Bulgarian Split Squat', 'Plank (or Dead Bug)', 'Copenhagen Plank (modified)'];
  hidden.forEach(function (name) {
    const ex = Lib.library.find(function (item) { return item.name === name; });
    assert.ok(ex, name);
    const gear = /bulgarian|copenhagen/i.test(name) ? ['chair'] : 'home';
    assert.equal(L.availableForEquipment(ex, gear), true, name);
    assert.equal(L.placeLabel(ex, gear), 'Home', name);
    assert.notEqual(ex.category, 'Home', name + ' is stored outside the Home category');
  });
  const bulgarian = Lib.library.find(function (item) { return item.name === 'Bulgarian Split Squat'; });
  assert.equal(L.availableForEquipment(bulgarian, 'home'), false);
});

test('gym library rows keep a place label even when category is missing', function () {
  const unlabeled = Lib.library.filter(function (ex) { return !ex.category; });
  assert.ok(unlabeled.length > 0);
  unlabeled.forEach(function (ex) {
    assert.ok(L.placeLabel(ex, 'gym'), ex.name + ' has no gym place label');
  });
  const legPress = Lib.library.find(function (ex) { return ex.name === 'Leg Press'; });
  assert.equal(L.placeLabel(legPress, 'gym'), 'Gym');
  assert.equal(L.placeLabel(legPress, 'home'), 'Gym');
});

test('a rest day does not break the training streak', function () {
  /* 2026-09-24 is a Thursday. Planned Mon/Tue/Thu/Fri. Wednesday is rest. */
  const schedule = { modeDays: { strength: [1, 2, 4, 5], mobility: [], cardio: [] } };
  const now = new Date('2026-09-24T18:00:00');
  const workouts = [
    { date: '2026-09-24T08:00:00' },
    { date: '2026-09-22T08:00:00' },
    { date: '2026-09-21T08:00:00' }
  ];
  const snap = L.streakSnapshot(workouts, { freezes: 0, earnedFromSessions: 0, protectedDays: [] }, now, schedule);
  assert.equal(snap.current, 3);
  assert.equal(snap.atRisk, false);
  const missed = L.streakSnapshot([
    { date: '2026-09-22T08:00:00' },
    { date: '2026-09-21T08:00:00' }
  ], { freezes: 0, earnedFromSessions: 0, protectedDays: [] }, new Date('2026-09-25T18:00:00'), schedule);
  assert.equal(missed.current, 0);
});

test('a shield covers one missed planned day', function () {
  const schedule = { modeDays: { strength: [1, 2, 4, 5], mobility: [], cardio: [] } };
  /* Friday 2026-09-25. Thursday was planned and missed. Tuesday and Monday were trained. Wednesday is rest. */
  const workouts = [
    { date: '2026-09-22T08:00:00' },
    { date: '2026-09-21T08:00:00' }
  ];
  const meta = L.reconcileStreakMeta(workouts, { freezes: 1, earnedFromSessions: 7, protectedDays: [] }, new Date('2026-09-25T18:00:00'), schedule);
  assert.equal(meta.freezes, 0);
  assert.equal(meta.protectedDays.length, 1);
  const snap = L.streakSnapshot(workouts, meta, new Date('2026-09-25T18:00:00'), schedule);
  assert.equal(snap.current, 3);
  assert.equal(snap.atRisk, true);
});

test('good section progress offers a switch and rotation changes that section', function () {
  const plan = L.normalizePlan({
    goal: 'strength', days: 4, split: 'upper-lower', equipment: ['gym'], gearChosen: true,
    blockStart: '2026-12-01', variation: 0, blockIndex: 0
  }, new Date('2026-12-01'));
  const workouts = [
    {
      date: '2026-12-02T08:00:00',
      plan: { day: 'upper', mode: 'strength' },
      exercises: [{ id: 301, muscles: ['Chest'], completedSets: [{ weight: 40, reps: 6 }] }]
    },
    {
      date: '2026-12-04T08:00:00',
      plan: { day: 'lower', mode: 'strength' },
      exercises: [{ id: 1, muscles: ['Quads'], completedSets: [{ weight: 60, reps: 6 }] }]
    },
    {
      date: '2026-12-09T08:00:00',
      plan: { day: 'upper', mode: 'strength' },
      exercises: [{ id: 301, muscles: ['Chest'], completedSets: [{ weight: 45, reps: 6 }] }]
    },
    {
      date: '2026-12-11T08:00:00',
      plan: { day: 'lower', mode: 'strength' },
      exercises: [{ id: 1, muscles: ['Quads'], completedSets: [{ weight: 62, reps: 6 }] }]
    }
  ];
  const report = L.progressReport(workouts, plan, new Date('2026-12-12T12:00:00'));
  const upper = report.sections.find(function (row) { return row.id === 'upper'; });
  const lower = report.sections.find(function (row) { return row.id === 'lower'; });
  assert.equal(upper.ready, true);
  assert.equal(lower.ready, true);
  const beforeUpper = L.buildSession({ library: Lib.library, plan: plan, week: 2, slot: 0, day: 'upper' });
  const beforeLower = L.buildSession({ library: Lib.library, plan: plan, week: 2, slot: 1, day: 'lower' });
  const rotated = L.rotateSection(plan, 'upper', new Date('2026-12-12T12:00:00'));
  assert.equal(rotated.sectionRotation.upper, 1);
  assert.equal(rotated.sectionRotation.lower, 0);
  const afterUpper = L.buildSession({
    library: Lib.library, plan: rotated, week: 2, slot: 0, day: 'upper',
    workouts: workouts
  });
  const afterLower = L.buildSession({ library: Lib.library, plan: rotated, week: 2, slot: 1, day: 'lower' });
  const ids = function (session) { return session.exercises.map(function (ex) { return ex.id; }).join(','); };
  assert.notEqual(ids(beforeUpper), ids(afterUpper));
  assert.equal(ids(beforeLower), ids(afterLower));
  const again = L.progressReport(workouts, rotated, new Date('2026-12-12T18:00:00'));
  assert.equal(again.sections.find(function (row) { return row.id === 'upper'; }).ready, false);
  assert.equal(L.normalizePlan(rotated).sectionRotation.upper, 1);
});

test('full body progress is tracked as its own section', function () {
  const plan = L.normalizePlan({ goal: 'muscle', days: 3, split: 'full', blockStart: '2026-12-01' }, new Date('2026-12-01'));
  assert.deepEqual(L.planSections(plan), ['full']);
  const workouts = [
    { date: '2026-12-02T08:00:00', plan: { day: 'full', mode: 'strength' }, exercises: [{ id: 2, completedSets: [{ weight: 20, reps: 10 }] }] },
    { date: '2026-12-05T08:00:00', plan: { day: 'full', mode: 'strength' }, exercises: [{ id: 2, completedSets: [{ weight: 22, reps: 10 }] }] }
  ];
  const report = L.progressReport(workouts, plan, new Date('2026-12-06T12:00:00'));
  assert.equal(report.sections.length, 1);
  assert.equal(report.sections[0].id, 'full');
  assert.equal(report.sections[0].ready, true);
});
