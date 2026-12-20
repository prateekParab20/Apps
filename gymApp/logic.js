/* Pure workout math and history helpers. Safe to run in the browser or in Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.GymLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LB = 2.20462;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function epley(weight, reps) {
    const w = Number(weight) || 0;
    const r = Number(reps) || 0;
    if (w <= 0 || r <= 0) return 0;
    if (r === 1) return w;
    return w * (1 + r / 30);
  }

  function toDisplayWeight(kg, unit) {
    if (kg == null || kg === '') return '';
    const n = Number(kg);
    if (!Number.isFinite(n)) return '';
    if (unit === 'lbs') return Math.round(n * LB * 2) / 2;
    return Math.round(n * 10) / 10;
  }

  function toKg(display, unit) {
    const n = Number(display);
    if (!Number.isFinite(n)) return 0;
    if (unit === 'lbs') return Math.round((n / LB) * 10) / 10;
    return n;
  }

  function topRep(reps) {
    const parts = String(reps || '').split('-');
    const chunk = parts[1] || parts[0] || '';
    const n = parseInt(String(chunk).replace(/[^0-9]/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : 12;
  }

  function lowRep(reps) {
    const n = parseInt(String(reps || '').split('-')[0].replace(/[^0-9]/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : 10;
  }

  function startOfWeek(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - d.getDay());
    return d;
  }

  function dayKey(date) {
    const d = new Date(date);
    return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  }

  function weekCount(workouts, now) {
    const start = startOfWeek(now || new Date());
    return (workouts || []).filter(function (w) {
      return w && w.date && new Date(w.date) >= start;
    }).length;
  }

  function trainingDaySet(workouts, protectedDays) {
    const days = new Set();
    (protectedDays || []).forEach(function (key) {
      if (key) days.add(String(key));
    });
    (workouts || []).forEach(function (w) {
      if (w && w.date) days.add(dayKey(w.date));
    });
    return days;
  }

  function streakFromDays(days, now) {
    const cursor = new Date(now || new Date());
    cursor.setHours(0, 0, 0, 0);
    const today = dayKey(cursor);
    const yesterdayDate = new Date(cursor);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = dayKey(yesterdayDate);
    if (!days.has(today) && !days.has(yesterday)) return 0;
    if (!days.has(today)) cursor.setDate(cursor.getDate() - 1);
    let count = 0;
    while (days.has(dayKey(cursor))) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }

  function streak(workouts, now, protectedDays) {
    return streakFromDays(trainingDaySet(workouts, protectedDays), now);
  }

  function bestStreak(workouts, protectedDays) {
    const days = trainingDaySet(workouts, protectedDays);
    if (!days.size) return 0;
    const sorted = Array.from(days).map(function (key) {
      const parts = String(key).split('-').map(Number);
      return new Date(parts[0], parts[1], parts[2]);
    }).filter(function (d) { return !isNaN(d.getTime()); }).sort(function (a, b) { return a - b; });
    let best = 1;
    let run = 1;
    for (let i = 1; i < sorted.length; i += 1) {
      const gap = Math.round((sorted[i] - sorted[i - 1]) / 86400000);
      if (gap === 0) continue;
      if (gap === 1) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 1;
      }
    }
    return best;
  }

  /* Null means every calendar day counts. A set means only those weekdays are planned. */
  function plannedWeekdaySet(schedule) {
    if (!schedule || !schedule.modeDays || typeof schedule.modeDays !== 'object') return null;
    const set = {};
    let any = false;
    ['strength', 'mobility', 'cardio'].forEach(function (mode) {
      (schedule.modeDays[mode] || []).forEach(function (day) {
        const n = Number(day);
        if (n >= 0 && n <= 6) {
          set[n] = true;
          any = true;
        }
      });
    });
    return any ? set : null;
  }

  function isPlannedDate(schedule, date) {
    const set = plannedWeekdaySet(schedule);
    if (!set) return true;
    return !!set[date.getDay()];
  }

  function weekStreakStrip(workouts, now, protectedDays, schedule) {
    const days = trainingDaySet(workouts, protectedDays);
    const protectedSet = {};
    (protectedDays || []).forEach(function (key) { if (key) protectedSet[String(key)] = true; });
    const cursor = new Date(now || new Date());
    cursor.setHours(0, 0, 0, 0);
    const start = startOfWeek(cursor);
    const labels = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    const todayKey = dayKey(cursor);
    const items = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = dayKey(d);
      items.push({
        label: labels[i],
        key: key,
        trained: days.has(key),
        shielded: !!protectedSet[key],
        rest: !isPlannedDate(schedule, d),
        today: key === todayKey,
        future: d > cursor
      });
    }
    return items;
  }

  function trainingStreakFromDays(days, now, schedule) {
    if (!plannedWeekdaySet(schedule)) return streakFromDays(days, now);
    const cursor = new Date(now || new Date());
    cursor.setHours(0, 0, 0, 0);
    if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    let count = 0;
    for (let i = 0; i < 400; i += 1) {
      if (days.has(dayKey(cursor))) count += 1;
      else if (isPlannedDate(schedule, cursor)) break;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }

  function bestTrainingStreak(workouts, protectedDays, schedule) {
    if (!plannedWeekdaySet(schedule)) return bestStreak(workouts, protectedDays);
    const days = trainingDaySet(workouts, protectedDays);
    if (!days.size) return 0;
    const sorted = Array.from(days).map(function (key) {
      const parts = String(key).split('-').map(Number);
      return new Date(parts[0], parts[1], parts[2]);
    }).filter(function (d) { return !isNaN(d.getTime()); }).sort(function (a, b) { return a - b; });
    let best = 0;
    let run = 0;
    const cursor = new Date(sorted[0]);
    const end = sorted[sorted.length - 1];
    while (cursor <= end) {
      if (days.has(dayKey(cursor))) {
        run += 1;
        if (run > best) best = run;
      } else if (isPlannedDate(schedule, cursor)) {
        run = 0;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return best;
  }

  /* One missed planned day can spend a shield. Rest days between sessions do not count as a miss. */
  function shieldDayForMiss(days, schedule, todayDate) {
    if (!plannedWeekdaySet(schedule)) {
      const y = new Date(todayDate);
      y.setDate(y.getDate() - 1);
      const y2 = new Date(todayDate);
      y2.setDate(y2.getDate() - 2);
      if (!days.has(dayKey(y)) && days.has(dayKey(y2))) return dayKey(y);
      return null;
    }
    const cursor = new Date(todayDate);
    cursor.setDate(cursor.getDate() - 1);
    let guard = 0;
    while (guard < 8 && !days.has(dayKey(cursor)) && !isPlannedDate(schedule, cursor)) {
      cursor.setDate(cursor.getDate() - 1);
      guard += 1;
    }
    if (guard >= 8 || days.has(dayKey(cursor)) || !isPlannedDate(schedule, cursor)) return null;
    const missed = dayKey(cursor);
    const back = new Date(cursor);
    back.setDate(back.getDate() - 1);
    guard = 0;
    while (guard < 8) {
      if (days.has(dayKey(back))) return missed;
      if (isPlannedDate(schedule, back)) return null;
      back.setDate(back.getDate() - 1);
      guard += 1;
    }
    return null;
  }

  function normalizeStreakMeta(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const protectedDays = Array.isArray(source.protectedDays)
      ? source.protectedDays.map(String).filter(Boolean)
      : [];
    let freezes = Number(source.freezes);
    if (!Number.isFinite(freezes) || freezes < 0) freezes = 0;
    freezes = Math.min(2, Math.floor(freezes));
    let earnedFrom = Number(source.earnedFromSessions);
    if (!Number.isFinite(earnedFrom) || earnedFrom < 0) earnedFrom = 0;
    return {
      freezes: freezes,
      earnedFromSessions: Math.floor(earnedFrom),
      protectedDays: protectedDays
    };
  }

  /* Earn a streak shield every 7 finished sessions (cap 2). Auto-spend one if a single planned day was missed. */
  function reconcileStreakMeta(workouts, meta, now, schedule) {
    const next = normalizeStreakMeta(meta);
    const sessions = (workouts || []).filter(function (w) { return w && w.date; }).length;
    while (sessions >= next.earnedFromSessions + 7 && next.freezes < 2) {
      next.freezes += 1;
      next.earnedFromSessions += 7;
    }
    const days = trainingDaySet(workouts, next.protectedDays);
    const cursor = new Date(now || new Date());
    cursor.setHours(0, 0, 0, 0);
    const today = dayKey(cursor);
    const current = trainingStreakFromDays(days, cursor, schedule);
    if (current === 0 && next.freezes > 0 && !days.has(today)) {
      const missed = shieldDayForMiss(days, schedule, cursor);
      if (missed && next.protectedDays.indexOf(missed) < 0) {
        next.protectedDays.push(missed);
        next.freezes -= 1;
      }
    }
    return next;
  }

  function streakSnapshot(workouts, meta, now, schedule) {
    const ready = reconcileStreakMeta(workouts, meta, now, schedule);
    const days = trainingDaySet(workouts, ready.protectedDays);
    const current = trainingStreakFromDays(days, now, schedule);
    const best = Math.max(current, bestTrainingStreak(workouts, ready.protectedDays, schedule));
    const cursor = new Date(now || new Date());
    cursor.setHours(0, 0, 0, 0);
    const trainedToday = days.has(dayKey(cursor));
    const plannedToday = isPlannedDate(schedule, cursor);
    return {
      current: current,
      best: best,
      freezes: ready.freezes,
      atRisk: current > 0 && !trainedToday && plannedToday,
      trainedToday: trainedToday,
      restToday: !plannedToday,
      kind: plannedWeekdaySet(schedule) ? 'training' : 'day',
      week: weekStreakStrip(workouts, now, ready.protectedDays, schedule),
      meta: ready
    };
  }

  function newBuddyId() {
    return 'sl_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }

  function normalizeProfile(raw, planName) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const id = typeof source.id === 'string' && source.id ? source.id : newBuddyId();
    const name = String(source.name || planName || 'Athlete').trim().slice(0, 24) || 'Athlete';
    return { id: id, name: name };
  }

  function bytesToBase64(str) {
    if (typeof btoa === 'function') return btoa(unescape(encodeURIComponent(str)));
    if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf8').toString('base64');
    return '';
  }

  function base64ToBytes(b64) {
    if (typeof atob === 'function') return decodeURIComponent(escape(atob(b64)));
    if (typeof Buffer !== 'undefined') return Buffer.from(b64, 'base64').toString('utf8');
    return '';
  }

  function encodeBuddyCard(card) {
    const payload = {
      v: 1,
      id: card.id,
      name: String(card.name || 'Athlete').slice(0, 24),
      streak: Number(card.streak) || 0,
      best: Number(card.best) || 0,
      sessions: Number(card.sessions) || 0,
      updated: card.updated || new Date().toISOString()
    };
    try {
      const encoded = bytesToBase64(JSON.stringify(payload));
      return encoded ? 'SL1.' + encoded : '';
    } catch (err) {
      return '';
    }
  }

  function decodeBuddyCard(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    let json = raw;
    if (raw.indexOf('SL1.') === 0) {
      try {
        json = base64ToBytes(raw.slice(4));
        if (!json) return null;
      } catch (err) {
        return null;
      }
    }
    try {
      const data = JSON.parse(json);
      if (!data || data.v !== 1 || !data.id || !data.name) return null;
      return {
        id: String(data.id).slice(0, 40),
        name: String(data.name).slice(0, 24),
        streak: Math.max(0, Number(data.streak) || 0),
        best: Math.max(0, Number(data.best) || 0),
        sessions: Math.max(0, Number(data.sessions) || 0),
        updated: data.updated || new Date().toISOString()
      };
    } catch (err) {
      return null;
    }
  }

  function normalizeFriends(list) {
    const out = [];
    const seen = {};
    (Array.isArray(list) ? list : []).forEach(function (item) {
      if (!item || !item.id || seen[item.id]) return;
      seen[item.id] = true;
      out.push({
        id: String(item.id).slice(0, 40),
        name: String(item.name || 'Friend').slice(0, 24),
        streak: Math.max(0, Number(item.streak) || 0),
        best: Math.max(0, Number(item.best) || 0),
        sessions: Math.max(0, Number(item.sessions) || 0),
        updated: item.updated || null,
        nudgedAt: item.nudgedAt || null
      });
    });
    return out;
  }

  function upsertFriend(list, card) {
    const friends = normalizeFriends(list);
    if (!card || !card.id) return friends;
    const next = friends.filter(function (item) { return item.id !== card.id; });
    next.unshift({
      id: card.id,
      name: card.name,
      streak: card.streak,
      best: card.best,
      sessions: card.sessions,
      updated: card.updated || new Date().toISOString(),
      nudgedAt: null
    });
    return next.slice(0, 20);
  }

  function avgDuration(workouts) {
    const vals = (workouts || [])
      .map(function (w) { return w && w.durationMin; })
      .filter(function (n) { return typeof n === 'number' && n > 0; });
    if (!vals.length) return null;
    return Math.round(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length);
  }

  function setsOf(ex) {
    return (ex && ex.completedSets ? ex.completedSets : []).filter(function (set) {
      return set && (Number(set.reps) > 0 || Number(set.weight) > 0);
    });
  }

  function volumeOf(workout) {
    let total = 0;
    (workout && workout.exercises ? workout.exercises : []).forEach(function (ex) {
      setsOf(ex).forEach(function (set) {
        const weight = Number(set.weight) || 0;
        const reps = Number(set.reps) || 0;
        if (weight > 0 && reps > 0) total += weight * reps;
      });
    });
    return Math.round(total);
  }

  function formatVolume(kg) {
    return Math.round(Number(kg) || 0).toLocaleString('en-US');
  }

  function formatElapsed(ms) {
    const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  function bestSet(sets) {
    const list = (sets || []).filter(function (set) { return set && (Number(set.reps) > 0 || Number(set.weight) > 0); });
    if (!list.length) return null;
    return list.reduce(function (best, set) {
      const w = Number(set.weight) || 0;
      const r = Number(set.reps) || 0;
      const bw = Number(best.weight) || 0;
      const br = Number(best.reps) || 0;
      if (w > bw || (w === bw && r > br)) return set;
      return best;
    });
  }

  function lastPerformance(workouts, exerciseId, dayType) {
    let fallback = null;
    for (const workout of workouts || []) {
      const ex = (workout.exercises || []).find(function (item) { return item.id === exerciseId; });
      const best = bestSet(ex && ex.completedSets);
      if (!best) continue;
      if (dayType && workout.type === dayType) return best;
      if (!fallback) fallback = best;
    }
    return fallback;
  }

  function suggestOverload(last, repsTarget, unit) {
    if (!last || !(Number(last.weight) > 0)) return null;
    const display = toDisplayWeight(last.weight, unit);
    const top = topRep(repsTarget);
    const low = lowRep(repsTarget);
    const reps = Number(last.reps) || low;
    if (reps >= top - 1) {
      const inc = unit === 'lbs' ? 5 : 2.5;
      const suggested = Math.round((Number(display) + inc) * 10) / 10;
      return {
        kind: 'weight',
        display: suggested,
        reps: low,
        weightKg: toKg(suggested, unit),
        label: suggested + ' × ' + low,
        text: 'Add ' + inc + ' ' + unit + '. Last time was ' + display + ' × ' + reps + ', so the next set starts back at ' + low + ' reps.'
      };
    }
    const nextReps = Math.min(top, reps + 1);
    return {
      kind: 'reps',
      display: display,
      reps: nextReps,
      weightKg: Number(last.weight),
      label: display + ' × ' + nextReps,
      text: 'Add a rep at the same weight. Last time was ' + display + ' × ' + reps + '.'
    };
  }

  function formatRest(seconds) {
    const total = Math.max(0, Math.ceil(Number(seconds) || 0));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  const MILESTONE_GROUPS = [
    { id: 'sessions', title: 'Sessions' },
    { id: 'streaks', title: 'Streaks' },
    { id: 'modes', title: 'Modes' },
    { id: 'strength', title: 'Strength marks' },
    { id: 'comebacks', title: 'Comebacks' }
  ];

  const MILESTONES = [
    { id: 'first', group: 'sessions', title: 'First session', line: 'You showed up. That is the habit.', need: 'Finish 1 workout' },
    { id: 'five', group: 'sessions', title: '5 sessions', line: 'Keep it up. Five times you chose this.', need: 'Finish 5 workouts' },
    { id: 'ten', group: 'sessions', title: '10 sessions', line: 'Double digits. This is part of the week now.', need: 'Finish 10 workouts' },
    { id: 'twentyfive', group: 'sessions', title: '25 sessions', line: 'A real body of work. Be proud of the count.', need: 'Finish 25 workouts' },
    { id: 'fifty', group: 'sessions', title: '50 sessions', line: 'Half a hundred. The habit is you now.', need: 'Finish 50 workouts' },
    { id: 'hundred', group: 'sessions', title: '100 sessions', line: 'A hundred finishes. That is a chapter.', need: 'Finish 100 workouts' },
    { id: 'streak3', group: 'streaks', title: '3-session streak', line: 'Three planned sessions in a row. Keep it up.', need: 'Finish 3 planned sessions in a row' },
    { id: 'streak7', group: 'streaks', title: '7-session streak', line: 'A full week of planned sessions.', need: 'Finish 7 planned sessions in a row' },
    { id: 'streak14', group: 'streaks', title: '14-session streak', line: 'Two weeks of planned sessions. That is rare.', need: 'Finish 14 planned sessions in a row' },
    { id: 'streak30', group: 'streaks', title: '30-session streak', line: 'Thirty planned sessions kept alive.', need: 'Finish 30 planned sessions in a row' },
    { id: 'streak50', group: 'streaks', title: '50-session streak', line: 'Fifty planned sessions. The streak is a lifestyle.', need: 'Finish 50 planned sessions in a row' },
    { id: 'streak100', group: 'streaks', title: '100-session streak', line: 'One hundred planned sessions. Legendary showing up.', need: 'Finish 100 planned sessions in a row' },
    { id: 'week', group: 'streaks', title: 'Busy week', line: 'Three sessions in one week. That is a trophy.', need: '3 sessions in one week' },
    { id: 'weekFive', group: 'streaks', title: 'Packed week', line: 'Five sessions in seven days. Serious pace.', need: '5 sessions in one week' },
    { id: 'strength', group: 'modes', title: 'Strength', line: 'The heavy work has a first day.', need: 'Finish a strength session' },
    { id: 'mobility', group: 'modes', title: 'Mobility', line: 'You gave the slow work its own session.', need: 'Finish a mobility session' },
    { id: 'cardio', group: 'modes', title: 'Cardio', line: 'Heart and lungs got a turn of their own.', need: 'Finish a cardio session' },
    { id: 'allmodes', group: 'modes', title: 'Full stack', line: 'Lift, mobility, and cardio — all on the board.', need: 'Finish all three modes' },
    { id: 'trioWeek', group: 'modes', title: 'Trio week', line: 'All three modes in the same week.', need: 'Lift + mobility + cardio in one week' },
    { id: 'pr', group: 'strength', title: 'New best', line: 'You lifted more than you ever have on that movement.', need: 'Beat an old weight' },
    { id: 'volume10k', group: 'strength', title: '10k volume', line: 'Ten thousand kilos moved across sessions.', need: 'Reach 10,000 kg total volume' },
    { id: 'volume50k', group: 'strength', title: '50k volume', line: 'Fifty thousand kilos. Quiet power.', need: 'Reach 50,000 kg total volume' },
    { id: 'longSession', group: 'strength', title: 'Hour mark', line: 'A full hour in. Patience pays.', need: 'Finish a 60+ minute session' },
    { id: 'back', group: 'comebacks', title: 'You came back', line: 'A quiet week, then you returned. That counts.', need: 'Train again after 7 days off' },
    { id: 'back30', group: 'comebacks', title: 'Long return', line: 'A month away, then you walked back in.', need: 'Train again after 30 days off' }
  ];

  function modeOfWorkout(workout) {
    if (workout && workout.plan && workout.plan.mode) return workout.plan.mode;
    return 'strength';
  }

  function totalLoggedVolume(workouts) {
    return (workouts || []).reduce(function (sum, workout) {
      if (!workout) return sum;
      if (typeof workout.totalVolume === 'number' && workout.totalVolume > 0) return sum + workout.totalVolume;
      return sum + volumeOf(workout);
    }, 0);
  }

  function earnedMilestoneIds(workouts, now, streakMeta, schedule) {
    const list = (workouts || []).filter(function (workout) { return workout && workout.date; });
    const ids = [];
    if (list.length >= 1) ids.push('first');
    if (list.length >= 5) ids.push('five');
    if (list.length >= 10) ids.push('ten');
    if (list.length >= 25) ids.push('twentyfive');
    if (list.length >= 50) ids.push('fifty');
    if (list.length >= 100) ids.push('hundred');
    const protectedDays = streakMeta && streakMeta.protectedDays ? streakMeta.protectedDays : [];
    const run = Math.max(
      trainingStreakFromDays(trainingDaySet(list, protectedDays), now, schedule),
      bestTrainingStreak(list, protectedDays, schedule)
    );
    if (run >= 3) ids.push('streak3');
    if (run >= 7) ids.push('streak7');
    if (run >= 14) ids.push('streak14');
    if (run >= 30) ids.push('streak30');
    if (run >= 50) ids.push('streak50');
    if (run >= 100) ids.push('streak100');
    const modes = {};
    list.forEach(function (workout) { modes[modeOfWorkout(workout)] = true; });
    if (modes.strength) ids.push('strength');
    if (modes.mobility) ids.push('mobility');
    if (modes.cardio) ids.push('cardio');
    if (modes.strength && modes.mobility && modes.cardio) ids.push('allmodes');
    const weeks = {};
    const weekModes = {};
    list.forEach(function (workout) {
      const key = startOfWeek(workout.date).getTime();
      weeks[key] = (weeks[key] || 0) + 1;
      if (!weekModes[key]) weekModes[key] = {};
      weekModes[key][modeOfWorkout(workout)] = true;
    });
    const busiest = Object.keys(weeks).reduce(function (max, key) { return Math.max(max, weeks[key]); }, 0);
    if (busiest >= 3) ids.push('week');
    if (busiest >= 5) ids.push('weekFive');
    const trio = Object.keys(weekModes).some(function (key) {
      const m = weekModes[key];
      return m.strength && m.mobility && m.cardio;
    });
    if (trio) ids.push('trioWeek');
    const times = list.map(function (workout) { return new Date(workout.date).getTime(); }).filter(function (t) { return t; }).sort(function (a, b) { return a - b; });
    for (let i = 1; i < times.length; i += 1) {
      const gap = times[i] - times[i - 1];
      if (gap >= 7 * 86400000) ids.push('back');
      if (gap >= 30 * 86400000) ids.push('back30');
    }
    const chrono = list.slice().sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
    for (let i = 1; i < chrono.length; i += 1) {
      if (personalRecords(chrono[i], chrono.slice(0, i)).length) {
        ids.push('pr');
        break;
      }
    }
    const volume = totalLoggedVolume(list);
    if (volume >= 10000) ids.push('volume10k');
    if (volume >= 50000) ids.push('volume50k');
    if (list.some(function (workout) { return Number(workout.durationMin) >= 60; })) ids.push('longSession');
    return Array.from(new Set(ids));
  }

  function freshMilestones(workouts, seen, now, streakMeta, schedule) {
    const have = {};
    (seen || []).forEach(function (id) { have[id] = true; });
    const earned = {};
    earnedMilestoneIds(workouts, now, streakMeta, schedule).forEach(function (id) { earned[id] = true; });
    return MILESTONES.filter(function (item) { return earned[item.id] && !have[item.id]; });
  }

  function milestoneBoard(workouts, now, streakMeta, schedule) {
    const earned = {};
    earnedMilestoneIds(workouts, now, streakMeta, schedule).forEach(function (id) { earned[id] = true; });
    return MILESTONES.map(function (item) {
      return {
        id: item.id,
        group: item.group,
        title: item.title,
        line: item.line,
        need: item.need,
        earned: !!earned[item.id]
      };
    });
  }

  function milestoneGroups(board) {
    return MILESTONE_GROUPS.map(function (group) {
      const items = (board || []).filter(function (item) { return item.group === group.id; });
      return {
        id: group.id,
        title: group.title,
        items: items,
        earned: items.filter(function (item) { return item.earned; }).length,
        total: items.length
      };
    }).filter(function (group) { return group.total > 0; });
  }

  function personalRecords(workout, history, nameOf) {
    const records = [];
    (workout.exercises || []).forEach(function (ex) {
      let current = 0;
      setsOf(ex).forEach(function (set) {
        const weight = Number(set.weight) || 0;
        if (weight > current) current = weight;
      });
      if (current <= 0) return;
      let historical = 0;
      (history || []).forEach(function (past) {
        (past.exercises || []).forEach(function (prev) {
          if (prev.id !== ex.id) return;
          setsOf(prev).forEach(function (set) {
            const weight = Number(set.weight) || 0;
            if (weight > historical) historical = weight;
          });
        });
      });
      if (historical > 0 && current > historical) {
        records.push({
          id: ex.id,
          name: nameOf ? nameOf(ex) : (ex.name || 'Exercise'),
          weight: current,
          previous: historical
        });
      }
    });
    return records;
  }

  function progressSeries(workouts, exerciseId) {
    const chrono = (workouts || []).filter(function (w) { return w && w.date; }).slice().sort(function (a, b) {
      return new Date(a.date) - new Date(b.date);
    });
    const points = [];
    chrono.forEach(function (workout) {
      const ex = (workout.exercises || []).find(function (item) { return item.id === exerciseId; });
      const sets = setsOf(ex);
      if (!sets.length) return;
      let volume = 0;
      let bestRm = 0;
      let best = sets[0];
      sets.forEach(function (set) {
        const weight = Number(set.weight) || 0;
        const reps = Number(set.reps) || 0;
        if (weight > 0 && reps > 0) volume += weight * reps;
        const rm = epley(weight, reps);
        if (rm > bestRm) bestRm = rm;
        const bw = Number(best.weight) || 0;
        const br = Number(best.reps) || 0;
        if (weight > bw || (weight === bw && reps > br)) best = set;
      });
      points.push({
        date: workout.date,
        volume: Math.round(volume),
        bestWeight: Number(best.weight) || 0,
        bestReps: Number(best.reps) || 0,
        est1rm: Math.round(bestRm * 10) / 10,
        name: ex.name || ''
      });
    });
    return points;
  }

  function exerciseSummaries(workouts, nameOf) {
    const map = new Map();
    const chrono = (workouts || []).filter(function (w) { return w && w.date; }).slice().sort(function (a, b) {
      return new Date(a.date) - new Date(b.date);
    });
    chrono.forEach(function (workout) {
      (workout.exercises || []).forEach(function (ex) {
        const sets = setsOf(ex);
        if (!sets.length || ex.id == null) return;
        let rec = map.get(ex.id);
        if (!rec) {
          rec = {
            id: ex.id,
            name: nameOf ? nameOf(ex) : (ex.name || 'Exercise'),
            sessions: 0,
            bestWeight: 0,
            bestReps: 0,
            lastDate: workout.date
          };
        }
        rec.sessions += 1;
        rec.lastDate = workout.date;
        if (ex.name) rec.name = ex.name;
        else if (nameOf) rec.name = nameOf(ex);
        sets.forEach(function (set) {
          const weight = Number(set.weight) || 0;
          const reps = Number(set.reps) || 0;
          if (weight > rec.bestWeight || (weight === rec.bestWeight && reps > rec.bestReps)) {
            rec.bestWeight = weight;
            rec.bestReps = reps;
          }
        });
        map.set(ex.id, rec);
      });
    });
    return Array.from(map.values()).sort(function (a, b) {
      return new Date(b.lastDate) - new Date(a.lastDate);
    });
  }

  function recentVolume(workouts, limit) {
    return (workouts || [])
      .filter(function (w) { return w && w.date && (w.totalVolume || volumeOf(w)); })
      .slice()
      .sort(function (a, b) { return new Date(a.date) - new Date(b.date); })
      .slice(-(limit || 7))
      .map(function (w) { return { date: w.date, volume: w.totalVolume || volumeOf(w) }; });
  }

  function applyExerciseOverride(ex, override) {
    if (!ex || !override) return ex;
    const next = Object.assign({}, ex, {
      name: override.name || ex.name,
      description: Object.prototype.hasOwnProperty.call(override, 'description')
        ? override.description
        : ex.description,
      cue: Object.prototype.hasOwnProperty.call(override, 'cue') ? override.cue : ex.cue
    });
    if (Object.prototype.hasOwnProperty.call(override, 'muscles')) {
      next.muscles = Array.isArray(override.muscles) ? override.muscles.slice() : [];
    }
    if (Object.prototype.hasOwnProperty.call(override, 'category')) next.category = override.category;
    if (Object.prototype.hasOwnProperty.call(override, 'alternatives')) {
      next.alternatives = Array.isArray(override.alternatives) ? override.alternatives.slice() : [];
    }
    if (override.hidePhoto) next.hidePhoto = true;
    if (Object.prototype.hasOwnProperty.call(override, 'mediaId')) next.mediaId = override.mediaId;
    return next;
  }

  function applyExerciseOverrides(list, overrides) {
    if (!overrides || !list || !list.length) return list || [];
    return list.map(function (ex) {
      if (!ex) return ex;
      const override = overrides[ex.id] || overrides[String(ex.id)];
      return override ? applyExerciseOverride(ex, override) : ex;
    });
  }

  function resolveSessionExercises(options) {
    const dayType = options.dayType;
    const workout = options.workout || {};
    const programs = options.programs || {};
    const templates = options.templates || [];
    if (Array.isArray(options.sessionExercises) && options.sessionExercises.length) {
      return applyExerciseOverrides(options.sessionExercises.map(clone), workout.overrides);
    }
    let base = [];
    if (programs[dayType] && programs[dayType].exercises) {
      base = programs[dayType].exercises.map(clone);
    } else if (String(dayType || '').indexOf('custom_') === 0) {
      const template = templates.find(function (item) { return item.id === dayType; });
      base = template && template.exercises ? template.exercises.map(clone) : [];
    }
    const seen = new Set(base.map(function (ex) { return ex.id; }));
    (workout.extraExercises || []).forEach(function (ex) {
      if (!ex || seen.has(ex.id)) return;
      base.push(clone(ex));
      seen.add(ex.id);
    });
    return applyExerciseOverrides(base, workout.overrides);
  }

  /* Optional words that often appear in library titles but not in short swap labels. */
  const NAME_FILLERS = {
    bicep: true, biceps: true, tricep: true, triceps: true, seated: true, standing: true,
    lying: true, single: true, arm: true, arms: true, the: true, a: true, an: true, or: true,
    and: true, with: true, using: true, machine: true, resistance: true, band: true
  };

  /* Leading modifiers that mean a different movement when the query did not ask for them. */
  const NAME_MODIFIERS = {
    reverse: true, incline: true, decline: true, assisted: true, wide: true, close: true,
    grip: true, archer: true, pseudo: true, elevated: true, plyo: true, diamond: true,
    pike: true, commando: true, strict: true, hanging: true, knee: true, single: true,
    one: true, tow: true, toe: true, deficit: true, sumo: true, pause: true
  };

  /* Only safe renames — never map a label onto a clearly different movement. */
  const NAME_ALIASES = {
    'rdl': 'romanian deadlift barbell',
    'db rdl': 'romanian deadlift db',
    'dumbbell rdl': 'romanian deadlift db',
    'barbell curl': 'barbell bicep curl',
    'cable curl': 'cable bicep curl',
    'dumbbell curl': 'dumbbell bicep curl',
    'smith bench': 'smith machine bench press',
    'pec deck': 'pec deck machine fly',
    'cable fly': 'cable chest fly',
    'overhead extension': 'overhead tricep extension',
    'cable pushdown': 'tricep pushdown',
    'chair dip': 'bench dip',
    'band pull apart': 'face pulls'
  };

  function normalizeExerciseName(value) {
    let s = String(value || '').toLowerCase();
    s = s.replace(/&/g, ' and ');
    s = s.replace(/[^a-z0-9]+/g, ' ');
    s = s.replace(/\bups\b/g, 'up');
    s = s.replace(/\bpresses\b/g, 'press');
    s = s.replace(/\braises\b/g, 'raise');
    s = s.replace(/\brows\b/g, 'row');
    s = s.replace(/\b(flies|flyes)\b/g, 'fly');
    s = s.replace(/\bpulldowns\b/g, 'pulldown');
    s = s.replace(/\s+/g, ' ').trim();
    if (NAME_ALIASES[s]) return NAME_ALIASES[s];
    const expanded = s
      .replace(/\bdb\b/g, 'dumbbell')
      .replace(/\bbb\b/g, 'barbell')
      .replace(/\s+/g, ' ')
      .trim();
    if (NAME_ALIASES[expanded]) return NAME_ALIASES[expanded];
    return expanded;
  }

  function exerciseNameTokens(value) {
    return normalizeExerciseName(value).split(' ').filter(Boolean);
  }

  /* Map a free-text swap label onto a library exercise.
   * Default is strict (exact / normalized / alias only) so Suggested swaps never jump to a different movement.
   * Pass { fuzzy: true } only for soft UI suggestions that can tolerate near-matches. */
  function resolveExerciseByName(list, name, options) {
    const query = String(name || '').trim();
    if (!query || !list || !list.length) return null;
    const allowFuzzy = !!(options && options.fuzzy);
    const qNorm = normalizeExerciseName(query);
    if (!qNorm) return null;

    let exact = null;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || item.name == null) continue;
      if (String(item.name).toLowerCase() === query.toLowerCase()) return item;
      if (!exact && normalizeExerciseName(item.name) === qNorm) exact = item;
    }
    if (exact) return exact;
    if (!allowFuzzy) return null;

    const qTokens = qNorm.split(' ').filter(Boolean);
    const qCore = qTokens.filter(function (tok) { return !NAME_FILLERS[tok]; });
    if (!qCore.length) return null;

    let best = null;
    let bestScore = -1;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || item.name == null) continue;
      const cNorm = normalizeExerciseName(item.name);
      const cTokens = cNorm.split(' ').filter(Boolean);
      if (!cTokens.length) continue;

      let missing = 0;
      for (let t = 0; t < qCore.length; t++) {
        if (cTokens.indexOf(qCore[t]) === -1) missing++;
      }
      if (missing > 0) continue;

      const cCore = cTokens.filter(function (tok) { return !NAME_FILLERS[tok]; });
      let extraMods = 0;
      for (let t = 0; t < cCore.length; t++) {
        const tok = cCore[t];
        if (qCore.indexOf(tok) === -1 && NAME_MODIFIERS[tok]) extraMods++;
      }
      const extra = Math.max(0, cCore.length - qCore.length);
      /* Prefer tight matches: all query tokens present, few extras, no surprise modifiers. */
      const score = 200 - missing * 80 - extraMods * 35 - extra * 8 - Math.abs(cNorm.length - qNorm.length);
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
    return bestScore >= 160 ? best : null;
  }

  function chartGeometry(values, width, height, pad) {
    if (!values || values.length < 2) return null;
    const nums = values.map(function (v) { return Number(v) || 0; });
    const max = Math.max.apply(null, nums);
    const min = Math.min.apply(null, nums);
    const lo = min === max ? min * 0.8 : min;
    const range = Math.max(max - lo, 1e-6);
    const dx = (width - pad * 2) / (nums.length - 1);
    return nums.map(function (v, i) {
      return {
        x: Math.round((pad + i * dx) * 10) / 10,
        y: Math.round((height - pad - ((v - lo) / range) * (height - pad * 2)) * 10) / 10,
        v: v
      };
    });
  }

  function parseBackup(text) {
    const data = JSON.parse(text);
    if (!data || data.app !== 'StrongLean' || !Array.isArray(data.workouts)) {
      const error = new Error('This file is not a StrongLean backup.');
      error.code = 'invalid-backup';
      throw error;
    }
    return {
      workouts: data.workouts,
      settings: data.settings || {},
      templates: Array.isArray(data.templates) ? data.templates : null,
      seen: Array.isArray(data.seen) ? data.seen : null,
      streakMeta: data.streakMeta || null,
      profile: data.profile || null,
      friends: Array.isArray(data.friends) ? data.friends : null
    };
  }

  function buildBackup(payload) {
    return {
      app: 'StrongLean',
      version: '2.1',
      date: new Date().toISOString(),
      workouts: payload.workouts || [],
      templates: payload.templates || [],
      seen: payload.seen || [],
      streakMeta: payload.streakMeta || null,
      profile: payload.profile || null,
      friends: payload.friends || [],
      settings: {
        unit: payload.unit || 'kg',
        weight: payload.weight != null ? String(payload.weight) : '65',
        plan: payload.plan || null,
        schedule: payload.schedule || null
      }
    };
  }

  const PLAN_GOALS = ['strength', 'muscle', 'mobility', 'mixed'];
  const PLAN_EQUIPMENT = ['gym', 'home-weights', 'calisthenics', 'home'];
  const PLAN_GEAR = ['bodyweight', 'chair', 'dumbbells', 'kettlebell', 'bench', 'bar', 'dip', 'bands', 'gym'];
  const LEGACY_GEAR = {
    gym: ['gym'],
    home: ['bodyweight'],
    'home-weights': ['dumbbells', 'kettlebell'],
    calisthenics: ['bodyweight', 'bar']
  };
  const GEAR_LABEL = {
    bodyweight: 'Bodyweight',
    chair: 'Chair',
    dumbbells: 'Dumbbells',
    kettlebell: 'Kettlebell',
    bench: 'Bench',
    bar: 'Pull-up bar',
    dip: 'Dip bars',
    bands: 'Bands',
    gym: 'Gym'
  };
  const PLAN_GROUPS = ['push', 'pull', 'legs', 'core'];
  const EMPHASIS_CYCLE = [
    ['push', 'pull'],
    ['legs', 'core'],
    ['pull', 'legs'],
    ['push', 'core']
  ];
  const GROUP_KEYS = {
    push: ['chest', 'pec', 'delt', 'shoulder', 'tricep'],
    pull: ['back', 'lat', 'bicep', 'trap', 'rear'],
    legs: ['quad', 'hamstring', 'glute', 'calv', 'adduct'],
    core: ['abs', 'core', 'oblique']
  };
  const GROUP_LABEL = {
    push: 'Chest and shoulders',
    pull: 'Back and arms',
    legs: 'Legs',
    core: 'Core'
  };
  const WEEK_COPY = {
    1: { name: 'Base', text: 'Manageable sets on this block’s muscles. Own the reps before you add weight.' },
    2: { name: 'Build', text: 'One more set than the base week. Add a rep when the weight still moves cleanly.' },
    3: { name: 'Push', text: 'Top of the range. This is the week a small weight jump belongs.' },
    4: { name: 'Ease', text: 'Fewer sets. Keep the groove, then the next block can move to different muscles.' }
  };

  function isoDay(date) {
    const d = new Date(date || Date.now());
    const m = String(d.getMonth() + 1);
    const day = String(d.getDate());
    return d.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (day.length < 2 ? '0' + day : day);
  }

  function parseDay(iso) {
    const parts = String(iso || '').split('-');
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    if (!y || !m || !d) return new Date(NaN);
    return new Date(y, m - 1, d);
  }

  function daysBetween(startIso, date) {
    const ms = parseDay(isoDay(date)) - parseDay(startIso);
    return Math.round(ms / 86400000);
  }

  function normalizePlan(plan, now) {
    const source = plan || {};
    const goal = PLAN_GOALS.indexOf(source.goal) >= 0 ? source.goal : 'strength';
    const days = source.days === 3 ? 3 : 4;
    let emphasis = ['push', 'pull'];
    if (Array.isArray(source.emphasis) && source.emphasis.length === 2 &&
      PLAN_GROUPS.indexOf(source.emphasis[0]) >= 0 && PLAN_GROUPS.indexOf(source.emphasis[1]) >= 0 &&
      source.emphasis[0] !== source.emphasis[1]) {
      emphasis = source.emphasis.slice();
    }
    const blockStart = /^\d{4}-\d{2}-\d{2}$/.test(source.blockStart) ? source.blockStart : isoDay(now || new Date());
    const split = source.split === 'push-pull' || source.split === 'full' || source.split === 'upper-lower'
      ? source.split : 'upper-lower';
    const equipment = normalizeGear(source.gear || source.equipment, true);
    const sectionRotation = {};
    const rotatedAt = {};
    ['upper', 'lower', 'full', 'push', 'pull', 'legs'].forEach(function (section) {
      const n = Number(source.sectionRotation && source.sectionRotation[section]);
      sectionRotation[section] = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
      const when = source.rotatedAt && source.rotatedAt[section];
      if (/^\d{4}-\d{2}-\d{2}$/.test(when)) rotatedAt[section] = when;
    });
    return {
      goal: goal,
      days: days,
      split: split,
      equipment: equipment,
      gear: equipment.slice(),
      gearChosen: source.gearChosen === true,
      name: String(source.name || '').trim(),
      onboarded: source.onboarded === true,
      emphasis: emphasis,
      blockStart: blockStart,
      blockIndex: Number.isFinite(Number(source.blockIndex)) ? Number(source.blockIndex) : 0,
      variation: Number.isFinite(Number(source.variation)) ? Number(source.variation) : 0,
      lastNote: source.lastNote || '',
      lastNoteBlock: source.lastNoteBlock == null ? -1 : source.lastNoteBlock,
      sectionRotation: sectionRotation,
      rotatedAt: rotatedAt
    };
  }

  function blockWeek(plan, now) {
    const ready = normalizePlan(plan, now);
    const days = daysBetween(ready.blockStart, now || new Date());
    if (days < 0) return 1;
    return Math.floor(days / 7) + 1;
  }

  function goalLabel(goal) {
    if (goal === 'strength') return 'Get stronger';
    if (goal === 'muscle') return 'Build muscle';
    if (goal === 'mobility') return 'Mobility';
    return 'Stay athletic';
  }

  function splitLabel(split) {
    if (split === 'push-pull') return 'Push / Pull';
    if (split === 'full') return 'Full body';
    return 'Upper / Lower';
  }

  function normalizeGear(value, fallbackGym) {
    const out = [];
    function add(item) {
      if (PLAN_GEAR.indexOf(item) >= 0 && out.indexOf(item) < 0) out.push(item);
    }
    if (Array.isArray(value)) {
      value.forEach(add);
      return out;
    }
    if (typeof value === 'string' && LEGACY_GEAR[value]) return LEGACY_GEAR[value].slice();
    if (typeof value === 'string' && PLAN_GEAR.indexOf(value) >= 0) return [value];
    return fallbackGym ? ['gym'] : [];
  }

  function normalizeEquipment(value) {
    return normalizeGear(value, true);
  }

  function gearSet(equipment) {
    const list = normalizeGear(equipment, false);
    const set = {};
    list.forEach(function (item) { set[item] = true; });
    if (set.gym) PLAN_GEAR.forEach(function (item) { set[item] = true; });
    if (list.length) set.bodyweight = true;
    return set;
  }

  function hasGear(equipment, item) {
    return !!gearSet(equipment)[item];
  }

  function isGym(equipment) {
    return normalizeGear(equipment, false).indexOf('gym') >= 0;
  }

  function equipmentLabel(equipment) {
    const list = normalizeGear(equipment, false);
    if (!list.length) return '';
    const picked = list.filter(function (item) { return item !== 'bodyweight'; });
    if (!picked.length) return 'Home';
    return picked.map(function (item) { return item === 'gym' ? 'Full gym' : (GEAR_LABEL[item] || item); }).join(', ');
  }

  function uniqueNeeds(list) {
    const out = [];
    (list || []).forEach(function (item) {
      if (item && out.indexOf(item) < 0) out.push(item);
    });
    return out;
  }

  /* Concrete gear a move needs. A bench is never implied by dumbbells or floor space. */
  function requiredNeeds(ex) {
    if (!ex) return ['gym'];
    if (Array.isArray(ex.needs) && ex.needs.length) return uniqueNeeds(ex.needs);
    const name = String(ex.name || '').toLowerCase();
    const cat = String(ex.category || '');
    const text = (name + ' ' + String(ex.description || '') + ' ' + String(ex.cue || '')).toLowerCase();
    if (/smith|machine|cable|pec deck|leg press|hack squat|landmine|trap bar|assisted (pull-up|dip)|captain'?s chair|preacher|reverse pec|elliptical|rowing machine|bike \(stationary\)|battle rope|medicine ball|stability ball|foam roller|box jump|box squat/.test(name)) return ['gym'];
    if (/barbell|pendlay|meadows|t-bar|front squat|sumo deadlift|conventional deadlift|good morning|close-grip bench|skull crusher|hip thrust|seal row|helms row|spider curl|jm press/.test(name) && name.indexOf('dumbbell') < 0 && name.indexOf('band') < 0) return ['gym'];
    const needs = [];
    if (/\bbands?\b/.test(name) || /resistance band/.test(name)) needs.push('bands');
    if (/kettlebell/.test(name)) needs.push('kettlebell');
    else if (/dumbbell/.test(name)) needs.push('dumbbells');
    else if (/goblet|farmer|\bhalo\b|floor press|windmill|thruster|kettlebell swing/.test(name) && needs.indexOf('bands') < 0) needs.push('weights');
    if (cat === 'Pull-up Bar' || /pull-up|chin-up|muscle-up|toes-to-bar|dead hang|active hang|scapular depression|hanging (knee|leg|scapular)/.test(name)) needs.push('bar');
    if (/chest dip|parallel bar/.test(name)) needs.push('dip');
    if (/bench dip|chair dip/.test(name)) needs.push('bench');
    else if (/decline push-up|bulgarian|rear foot|copenhagen|sit-to-stand|chair squat|standing hip extension|countertop push-up/.test(name)) needs.push('support');
    if (/inverted row/.test(name)) needs.push('row-support');
    if (/bench press|incline dumbbell|incline curl|incline push-up|incline push up|dumbbell pullover|flat dumbbell|single-arm dumbbell press/.test(name)) needs.push('bench');
    if (/\bbench\b/.test(name) && !/chair dip/.test(name) && needs.indexOf('bench') < 0) needs.push('bench');
    if (/seated dumbbell curl|seated dumbbell wrist/.test(name)) needs.push('support');
    if (/\bbench\b/.test(text) && !/bench dip|chair dip|or knee|bench or/.test(text) && needs.indexOf('support') < 0 && needs.indexOf('bench') < 0 && /press|curl|pullover|thrust|row/.test(name)) needs.push('bench');
    if (/pallof/.test(name) && /cable/.test(text)) return ['gym'];
    if (needs.length) return uniqueNeeds(needs);
    if (ex.gear === 'gym') return ['gym'];
    if (ex.gear === 'band') return ['bands'];
    if (ex.gear === 'bar') return ['bar'];
    if (ex.gear === 'weights') return ['weights'];
    if (/walking lunge|lateral lunge|reverse lunge|split squat|step-up|push-up|cossack|glute bridge|plank|crunch|stretch/.test(name) && !/barbell|smith|machine|cable|dumbbell|kettlebell/.test(name)) return [];
    if (cat === 'Home' || cat === 'Core' || cat === 'Calisthenics') return [];
    if (cat === 'Gym') return ['gym'];
    if (/push-up|\bsquat\b|plank|dead bug/.test(name)) return [];
    return ['gym'];
  }

  /* What the move needs: bodyweight, a band, a bar, free weights, or a full gym. */
  function requiredGear(ex) {
    const needs = requiredNeeds(ex);
    if (needs.indexOf('gym') >= 0) return 'gym';
    if (needs.indexOf('bar') >= 0 || needs.indexOf('dip') >= 0) return 'bar';
    if (needs.indexOf('bands') >= 0) return 'band';
    if (needs.indexOf('weights') >= 0 || needs.indexOf('dumbbells') >= 0 || needs.indexOf('kettlebell') >= 0) return 'weights';
    return 'bodyweight';
  }

  function needsMet(need, have) {
    if (need === 'weights') return !!(have.dumbbells || have.kettlebell || have.gym);
    if (need === 'support') return !!(have.chair || have.bench || have.gym);
    if (need === 'row-support') return !!(have.bar || have.chair || have.bench || have.gym);
    if (need === 'bodyweight') return true;
    return !!have[need];
  }

  function fitExerciseForGear(ex, equipment) {
    if (!ex) return ex;
    const copy = clone(ex);
    const name = String(copy.name || '');
    if (/^bench dip$/i.test(name) && !hasGear(equipment, 'bench') && hasGear(equipment, 'chair')) {
      copy.name = 'Chair Dip';
      if (copy.description) copy.description = String(copy.description).replace(/bench/ig, 'chair');
      if (copy.cue) copy.cue = String(copy.cue).replace(/bench/ig, 'chair');
    }
    if (/bulgarian|rear foot|copenhagen/i.test(name) && !hasGear(equipment, 'bench') && hasGear(equipment, 'chair')) {
      if (copy.description) copy.description = String(copy.description).replace(/bench/ig, 'chair');
      if (copy.cue) copy.cue = String(copy.cue).replace(/bench/ig, 'chair');
    }
    if (!hasGear(equipment, 'bench')) {
      if (/single arm dumbbell row|one-arm dumbbell row/i.test(name)) {
        copy.description = 'Hinge forward and row the dumbbell to your hip. Keep your torso still.';
        copy.cue = 'Pull your elbow back. Do not twist.';
      }
      if (/seated dumbbell shoulder press/i.test(name)) {
        copy.name = 'Standing Dumbbell Shoulder Press';
        copy.description = 'Stand tall and press the dumbbells overhead. Lower to ear level.';
        copy.cue = 'Brace your core. Do not lean back.';
      }
      if (/kickback/i.test(name) && /dumbbell/i.test(name)) {
        copy.description = 'Hinge forward, keep your upper arm still, and extend your forearm back.';
      }
    }
    return copy;
  }

  /* Same movement under two titles, such as Bulgarian Split Squat and the rear-foot label. */
  function movementKey(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/\(.*?\)/g, ' ')
      .replace(/\bbodyweight\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function availableForEquipment(ex, equipment) {
    const have = gearSet(equipment);
    if (!normalizeGear(equipment, false).length) return false;
    if (have.gym) return true;
    return requiredNeeds(ex).every(function (need) { return needsMet(need, have); });
  }

  function placeLabel(ex, equipment) {
    if (!ex) return '';
    if (isGym(equipment)) {
      if (ex.category) return ex.category;
      const need = requiredGear(ex);
      if (need === 'bar') return 'Pull-up Bar';
      if (need === 'bodyweight') return 'Home';
      return 'Gym';
    }
    const needs = requiredNeeds(ex);
    if (needs.indexOf('bar') >= 0 || needs.indexOf('dip') >= 0) return 'Bar';
    if (needs.indexOf('dumbbells') >= 0 || needs.indexOf('kettlebell') >= 0 || needs.indexOf('weights') >= 0) return 'Weights';
    if (needs.indexOf('bands') >= 0) return 'Band';
    if (needs.indexOf('gym') >= 0) return 'Gym';
    if (needs.indexOf('bench') >= 0) return 'Bench';
    if (ex.category && ex.category !== 'Gym') return ex.category;
    return 'Home';
  }

  function filterLibraryByEquipment(library, equipment) {
    return (library || []).filter(function (ex) { return availableForEquipment(ex, equipment); });
  }

  function muscleTokens(list) {
    return (list || []).map(function (item) {
      return String(item || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    }).filter(Boolean);
  }

  function muscleOverlap(a, b) {
    const left = muscleTokens(a);
    return muscleTokens(b).some(function (key) {
      return left.some(function (have) {
        if (have === key) return true;
        const haveParts = have.split(' ');
        const keyParts = key.split(' ');
        return haveParts.some(function (token) {
          return token.length > 3 && keyParts.indexOf(token) !== -1;
        });
      });
    });
  }

  function exerciseGroup(ex) {
    const name = String(ex && ex.name || '').toLowerCase();
    const muscles = String((ex && ex.muscles || []).join(' ')).toLowerCase();
    if (isMobility(ex) || /stretch|pose|foam roller/.test(name)) return 'mobility';
    if (/crunch|plank|dead bug|pallof|knee raise|leg raise|hollow|woodchop|wood chop|russian twist|mountain climber/.test(name) ||
        (/abs|core|oblique/.test(muscles) && !/back|lat|chest|quad/.test(muscles))) return 'core';
    if (/squat|lunge|leg press|leg extension|step-up|step up|calf|abduct|adduct|deadlift|hinge|thrust|bridge|hack squat/.test(name) ||
        /quad|glute|hamstring|calv|adduct/.test(muscles)) return 'legs';
    if (/row|pull-up|pulldown|chin-up|face pull|pullover|curl|superman/.test(name) || /lat|back|bicep|trap|rear delt/.test(muscles)) return 'pull';
    if (/press|push-up|fly|dip|raise|pushdown|skull|extension/.test(name) || /chest|tricep|shoulder|delt|pec/.test(muscles)) return 'push';
    return '';
  }

  function alternativeMatch(itemName, want) {
    const name = String(itemName || '').toLowerCase();
    const alt = String(want || '').toLowerCase().trim();
    if (!name || !alt) return false;
    if (name === alt) return true;
    if (alt.length < 5) return false;
    return name.indexOf(alt) !== -1 || alt.indexOf(name) !== -1;
  }

  function bestReplacement(source, avail, used, usedName) {
    const group = exerciseGroup(source);
    let best = null;
    let bestScore = -Infinity;
    (avail || []).forEach(function (item) {
      if (!item || used[String(item.id)] || (usedName && usedName[movementKey(item.name)])) return;
      const itemGroup = exerciseGroup(item);
      if (group && itemGroup && itemGroup !== group) return;
      if (group && !itemGroup && !muscleOverlap(source.muscles, item.muscles)) return;
      if (!group && !muscleOverlap(source.muscles, item.muscles)) return;
      const score = scoreExercise(item, group || 'push', 'main') + (muscleOverlap(source.muscles, item.muscles) ? 5 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    });
    return best;
  }

  function adaptExercisesForEquipment(exercises, library, equipment) {
    const avail = filterLibraryByEquipment(library, equipment);
    const used = {};
    const usedName = {};
    const out = [];
    function taken(item) {
      return !item || used[String(item.id)] || usedName[movementKey(item.name)];
    }
    function remember(item) {
      used[String(item.id)] = true;
      usedName[movementKey(item.name)] = true;
    }
    (exercises || []).forEach(function (ex) {
      if (!ex) return;
      if (availableForEquipment(ex, equipment) && !taken(ex)) {
        remember(ex);
        out.push(fitExerciseForGear(ex, equipment));
        return;
      }
      let found = null;
      (ex.alternatives || []).some(function (name) {
        const match = avail.find(function (item) {
          return !taken(item) && alternativeMatch(item.name, name);
        });
        if (match) { found = match; return true; }
        return false;
      });
      if (!found) found = bestReplacement(ex, avail, used, usedName);
      if (!found) return;
      remember(found);
      const copy = fitExerciseForGear(found, equipment);
      if (ex.sets) copy.sets = ex.sets;
      if (ex.reps) copy.reps = ex.reps;
      if (ex.rest != null) copy.rest = ex.rest;
      out.push(copy);
    });
    return out;
  }

  function isCardio(ex) {
    return /min/i.test(String(ex && ex.reps)) && /walk|bike|elliptical|row|jack|march/i.test(ex.name || '');
  }

  function isMobility(ex) {
    return /stretch|pose|mobility|cat-cow|child|couch|chin tuck|open book|90\/90|pigeon|figure-4|ankle mobility|world's greatest|side stretch|hip circle|inchworm|arm circle|shoulder roll|torso twist|hip switch|thoracic|foam roller/i.test(ex && ex.name || '');
  }

  function isDynamicWarmup(ex) {
    return /jumping jack|high knee|arm circle|shoulder roll|torso twist|bodyweight squat|hip circle|inchworm|march in place|side stretch/i.test(ex && ex.name || '');
  }

  function isWarmupMove(ex) {
    if (!ex) return false;
    /* Skip long cardio blocks (e.g. 10–20 min jacks/march) — warm-up stays short. */
    if (/min/i.test(String(ex.reps || ''))) return false;
    return isMobility(ex) || isDynamicWarmup(ex);
  }

  function warmupBiasForDay(day) {
    if (day === 'lower' || day === 'legs') return /hip|quad|pigeon|figure-4|couch|ankle|calf|world|bodyweight squat|high knee|jumping jack|inchworm/i;
    if (day === 'pull' || day === 'upper') return /chest|thoracic|open book|chin tuck|neck|child|cat-cow|doorway|arm circle|shoulder roll|side stretch|torso twist|jumping jack/i;
    if (day === 'push') return /chest|doorway|thoracic|open book|shoulder|chin tuck|cat-cow|arm circle|shoulder roll|jumping jack|side stretch/i;
    return /stretch|pose|mobility|cat-cow|child|world|hip|open book|jumping jack|arm circle|side stretch|torso twist/i;
  }

  /* Easy dynamic + mobility pieces before strength work. Tagged phase:'warmup'. */
  function buildWarmup(library, options) {
    const opts = options || {};
    const count = Math.min(5, Math.max(3, Number(opts.count) || 4));
    const seed = Number(opts.seed) || 1;
    const avoid = {};
    (opts.avoidIds || []).forEach(function (id) { avoid[String(id)] = true; });
    const bias = warmupBiasForDay(opts.day);
    const pool = (library || []).filter(function (ex) {
      return ex && isWarmupMove(ex) && !avoid[String(ex.id)];
    });
    if (!pool.length) return [];
    const dynamic = pool.filter(function (ex) { return isDynamicWarmup(ex); });
    const mobility = pool.filter(function (ex) { return isMobility(ex) && !isDynamicWarmup(ex); });
    const preferredDynamic = dynamic.filter(function (ex) { return bias.test(ex.name || ''); });
    const preferredMobility = mobility.filter(function (ex) { return bias.test(ex.name || ''); });
    const dynSource = preferredDynamic.length ? preferredDynamic : dynamic;
    const mobSource = preferredMobility.length ? preferredMobility : (mobility.length ? mobility : pool);
    const dynCount = Math.min(dynSource.length, Math.max(1, Math.round(count / 2)));
    const dynPicks = dynSource.length
      ? pickExercises(dynSource, dynCount, seed, Object.keys(avoid), 'core', 'mobility')
      : [];
    const used = dynPicks.map(function (ex) { return String(ex.id); });
    const mobPicks = pickExercises(
      mobSource.filter(function (ex) { return used.indexOf(String(ex.id)) < 0; }),
      Math.max(0, count - dynPicks.length),
      seed + 11,
      used.concat(Object.keys(avoid)),
      'core',
      'mobility'
    );
    let picks = dynPicks.concat(mobPicks);
    if (picks.length < count) {
      const more = pickExercises(
        pool.filter(function (ex) {
          return picks.every(function (picked) { return String(picked.id) !== String(ex.id); });
        }),
        count - picks.length,
        seed + 29,
        picks.map(function (ex) { return String(ex.id); }).concat(Object.keys(avoid)),
        'core',
        'mobility'
      );
      picks = picks.concat(more);
    }
    return picks.map(function (ex) {
      const copy = schemeFor(ex, 'mobility', 1, 'mobility');
      copy.phase = 'warmup';
      copy.sets = 1;
      copy.rest = 20;
      if (!/sec|min|\/\s*side|each way|\/\s*way/i.test(String(copy.reps))) {
        copy.reps = isDynamicWarmup(ex) ? '30-45 sec' : '30-45 sec';
      }
      return copy;
    });
  }

  function withWarmup(exercises, library, options) {
    const opts = options || {};
    if (opts.skipWarmup || opts.mode === 'mobility' || opts.mode === 'cardio') {
      return (exercises || []).map(function (ex) {
        const copy = clone(ex);
        if (!copy.phase) copy.phase = 'main';
        return copy;
      });
    }
    const main = (exercises || []).map(function (ex) {
      const copy = clone(ex);
      copy.phase = copy.phase || 'main';
      return copy;
    });
    const warm = buildWarmup(library, {
      day: opts.day,
      seed: opts.seed,
      count: opts.count,
      avoidIds: main.map(function (ex) { return ex.id; })
    });
    return warm.concat(main);
  }

  function inGroup(ex, group) {
    const keys = GROUP_KEYS[group] || [];
    const muscles = (ex && ex.muscles ? ex.muscles : []).join(' ').toLowerCase();
    if (group === 'push' && /rear/.test(muscles) && !/chest|pec|tricep/.test(muscles)) return false;
    return keys.some(function (key) { return muscles.indexOf(key) !== -1; });
  }

  function exerciseMuscles(ex, libraryById) {
    if (ex && ex.muscles && ex.muscles.length) return ex.muscles;
    const known = libraryById && ex ? libraryById[ex.id] : null;
    return known && known.muscles ? known.muscles : [];
  }

  function groupOfMuscles(muscles) {
    const fake = { muscles: muscles || [] };
    return PLAN_GROUPS.filter(function (group) { return inGroup(fake, group); });
  }

  function windowStats(workouts, library, fromIso, untilIso) {
    const byId = {};
    (library || []).forEach(function (ex) { if (ex) byId[ex.id] = ex; });
    const stats = {};
    PLAN_GROUPS.forEach(function (group) { stats[group] = { volume: 0, best: 0, sessions: 0 }; });
    const from = parseDay(fromIso).getTime();
    const until = untilIso ? parseDay(untilIso).getTime() : Infinity;
    (workouts || []).forEach(function (workout) {
      if (!workout || !workout.date) return;
      const when = new Date(workout.date).getTime();
      if (when < from || when >= until) return;
      const seen = {};
      (workout.exercises || []).forEach(function (ex) {
        const groups = groupOfMuscles(exerciseMuscles(ex, byId));
        if (!groups.length) return;
        setsOf(ex).forEach(function (set) {
          const weight = Number(set.weight) || 0;
          const reps = Number(set.reps) || 0;
          const volume = weight > 0 && reps > 0 ? weight * reps : 0;
          const best = epley(weight, reps);
          groups.forEach(function (group) {
            stats[group].volume += volume;
            if (best > stats[group].best) stats[group].best = best;
            if (!seen[group]) {
              stats[group].sessions += 1;
              seen[group] = true;
            }
          });
        });
      });
    });
    return stats;
  }

  function emphasisKey(pair) {
    return (pair || []).join('-');
  }

  function nextEmphasis(current) {
    const key = emphasisKey(current);
    const index = EMPHASIS_CYCLE.findIndex(function (pair) { return emphasisKey(pair) === key; });
    return EMPHASIS_CYCLE[(index < 0 ? 0 : index + 1) % EMPHASIS_CYCLE.length].slice();
  }

  function shiftIso(iso, days) {
    const d = parseDay(iso);
    d.setDate(d.getDate() + days);
    return isoDay(d);
  }

  function advancedBecause(stats, emphasis) {
    const current = emphasis.reduce(function (sum, group) {
      const row = stats.current[group] || { volume: 0, best: 0, sessions: 0 };
      return {
        volume: sum.volume + row.volume,
        best: Math.max(sum.best, row.best),
        sessions: sum.sessions + row.sessions
      };
    }, { volume: 0, best: 0, sessions: 0 });
    const previous = emphasis.reduce(function (sum, group) {
      const row = stats.previous[group] || { volume: 0, best: 0, sessions: 0 };
      return {
        volume: sum.volume + row.volume,
        best: Math.max(sum.best, row.best),
        sessions: sum.sessions + row.sessions
      };
    }, { volume: 0, best: 0, sessions: 0 });
    if (current.sessions === 0 && current.volume === 0) return false;
    if (previous.volume === 0 && previous.best === 0) return current.volume > 0 || current.sessions > 0;
    if (previous.volume > 0 && current.volume >= previous.volume * 1.05) return true;
    if (previous.best > 0 && current.best >= previous.best * 1.02) return true;
    if (current.sessions >= 6 && current.volume >= previous.volume) return true;
    return false;
  }

  function advancePlan(plan, workouts, now, library) {
    const ready = normalizePlan(plan, now);
    const today = isoDay(now || new Date());
    if (blockWeek(ready, now || new Date()) < 5) {
      return { plan: ready, changed: !plan, message: '' };
    }
    const previousStart = shiftIso(ready.blockStart, -28);
    const stats = {
      current: windowStats(workouts, library, ready.blockStart, today),
      previous: windowStats(workouts, library, previousStart, ready.blockStart)
    };
    const progressed = advancedBecause(stats, ready.emphasis);
    const next = normalizePlan(ready, now);
    next.blockStart = today;
    next.blockIndex = ready.blockIndex + 1;
    next.sectionRotation = { upper: 0, lower: 0, full: 0, push: 0, pull: 0, legs: 0 };
    next.rotatedAt = {};
    if (progressed) {
      next.variation = ready.variation + 1;
      next.lastNote = 'You got stronger. The routine stays ' + splitLabel(ready.split) + ', with different exercises this block.';
    } else if ((stats.current[ready.emphasis[0]] || {}).sessions || (stats.current[ready.emphasis[1]] || {}).sessions) {
      next.variation = ready.variation + 1;
      next.lastNote = 'Those lifts stayed about the same, so the muscles stay. The exercise list changes so the sessions are not copies.';
    } else {
      next.lastNote = 'No sessions landed in that block, so the focus stays and the four weeks start again today.';
    }
    next.lastNoteBlock = next.blockIndex;
    return { plan: next, changed: true, message: next.lastNote };
  }

  function planSections(plan) {
    const ready = normalizePlan(plan);
    const pattern = SPLIT_DAYS[ready.split] || SPLIT_DAYS['upper-lower'];
    const days = pattern[ready.days] || pattern[4];
    const seen = {};
    const sections = [];
    days.forEach(function (day) {
      if (!seen[day]) {
        seen[day] = true;
        sections.push(day);
      }
    });
    return sections;
  }

  function workoutEffort(workout) {
    let volume = 0;
    let best = 0;
    let reps = 0;
    (workout && workout.exercises || []).forEach(function (ex) {
      if (ex && ex.phase === 'warmup') return;
      setsOf(ex).forEach(function (set) {
        const weight = Number(set.weight) || 0;
        const setReps = Number(set.reps) || 0;
        if (setReps > 0) reps += setReps;
        if (weight > 0 && setReps > 0) volume += weight * setReps;
        const estimate = epley(weight, setReps);
        if (estimate > best) best = estimate;
        if (weight <= 0 && setReps > best) best = setReps;
      });
    });
    return { volume: volume > 0 ? volume : reps, best: best, reps: reps };
  }

  function sectionWindow(workouts, section, fromIso, untilIso) {
    const from = parseDay(fromIso).getTime();
    const until = untilIso ? parseDay(untilIso).getTime() : Infinity;
    const stats = { sessions: 0, volume: 0, best: 0 };
    (workouts || []).forEach(function (workout) {
      if (!workout || !workout.date) return;
      if (strengthLoggedType(workout) !== section) return;
      const when = new Date(workout.date).getTime();
      if (when < from || when >= until) return;
      const effort = workoutEffort(workout);
      if (!effort.reps && !effort.volume) return;
      stats.sessions += 1;
      stats.volume += effort.volume;
      if (effort.best > stats.best) stats.best = effort.best;
    });
    return stats;
  }

  function sectionProgressed(recent, previous) {
    if (recent.sessions < 2) return false;
    if (previous.sessions === 0) return recent.sessions >= 2 && recent.volume > 0;
    if (previous.volume > 0 && recent.volume >= previous.volume * 1.05) return true;
    if (previous.best > 0 && recent.best >= previous.best * 1.02) return true;
    if (recent.sessions >= 3 && recent.volume >= previous.volume) return true;
    return false;
  }

  function sessionsSince(workouts, section, fromIso) {
    if (!fromIso) return Infinity;
    const from = parseDay(fromIso).getTime();
    let count = 0;
    (workouts || []).forEach(function (workout) {
      if (!workout || !workout.date || strengthLoggedType(workout) !== section) return;
      if (new Date(workout.date).getTime() >= from) count += 1;
    });
    return count;
  }

  function progressReport(workouts, plan, now) {
    const ready = normalizePlan(plan, now);
    const today = isoDay(now || new Date());
    const recentFrom = shiftIso(today, -13);
    const previousFrom = shiftIso(today, -27);
    const previousUntil = recentFrom;
    const sections = planSections(ready).map(function (section) {
      const recent = sectionWindow(workouts, section, recentFrom, shiftIso(today, 1));
      const previous = sectionWindow(workouts, section, previousFrom, previousUntil);
      const good = sectionProgressed(recent, previous);
      const rotated = ready.rotatedAt[section] || '';
      const sinceSwitch = sessionsSince(workouts, section, rotated);
      const cooling = rotated && sinceSwitch < 2;
      let status = 'building';
      let line = 'Finish a couple of ' + (DAY_LABEL[section] || section) + ' sessions and the numbers will show up here.';
      if (recent.sessions >= 1 && !good) {
        status = recent.sessions >= 2 ? 'holding' : 'building';
        line = recent.sessions >= 2
          ? (DAY_LABEL[section] || section) + ' is holding steady. Keep the same lifts and add a rep when they feel clean.'
          : 'One ' + (DAY_LABEL[section] || section) + ' session is in. Another one will show whether the lifts are moving.';
      }
      if (good && cooling) {
        status = 'switched';
        line = (DAY_LABEL[section] || section) + ' already has a fresh exercise list. Train it twice before switching again.';
      } else if (good) {
        status = 'ready';
        line = (DAY_LABEL[section] || section) + ' is progressing. Switch to different exercises so the next sessions are not copies.';
      }
      return {
        id: section,
        title: DAY_LABEL[section] || section,
        sessions: recent.sessions,
        previousSessions: previous.sessions,
        volume: recent.volume,
        previousVolume: previous.volume,
        best: recent.best,
        previousBest: previous.best,
        status: status,
        ready: status === 'ready',
        line: line
      };
    });
    const readySections = sections.filter(function (row) { return row.ready; });
    let headline = 'Progress shows up after a couple of sessions in each section.';
    if (readySections.length) {
      headline = readySections.map(function (row) { return row.title; }).join(' and ') + ' can switch to different exercises.';
    } else if (sections.some(function (row) { return row.status === 'holding'; })) {
      headline = 'Keep logging. A section switches exercises once the lifts are moving.';
    } else if (sections.some(function (row) { return row.sessions > 0; })) {
      headline = 'The first sessions are in. Keep showing up and the trend will be clear.';
    }
    return { sections: sections, headline: headline, ready: readySections };
  }

  function rotateSection(plan, section, now) {
    const ready = normalizePlan(plan, now);
    if (!DAY_LABEL[section]) return ready;
    ready.sectionRotation[section] = (ready.sectionRotation[section] || 0) + 1;
    ready.rotatedAt[section] = isoDay(now || new Date());
    ready.lastNote = DAY_LABEL[section] + ' is progressing. The next ' + DAY_LABEL[section] + ' sessions use different exercises.';
    ready.lastNoteBlock = ready.blockIndex;
    return ready;
  }

  function recentSectionIds(workouts, section, now, days) {
    const lookback = Number(days) > 0 ? Number(days) : 14;
    const end = new Date(now || new Date());
    end.setHours(23, 59, 59, 999);
    const start = new Date(end);
    start.setDate(start.getDate() - lookback);
    const ids = [];
    (workouts || []).forEach(function (workout) {
      if (!workout || !workout.date || strengthLoggedType(workout) !== section) return;
      const when = new Date(workout.date);
      if (when < start || when > end) return;
      (workout.exercises || []).forEach(function (ex) {
        if (ex && ex.phase === 'warmup') return;
        if (ex && ex.id != null) ids.push(ex.id);
      });
    });
    return ids;
  }

  function modeCount(plan, mode) {
    return mode === 'mobility' || mode === 'cardio' ? 3 : plan.days;
  }

  function nextSlot(workouts, plan, now, mode) {
    const ready = normalizePlan(plan, now);
    const area = mode || 'strength';
    const count = modeCount(ready, area);
    const weekStart = startOfWeek(now || new Date());
    const today = isoDay(now || new Date());
    const done = (workouts || []).filter(function (workout) {
      const workoutMode = workout && workout.plan && workout.plan.mode ? workout.plan.mode : 'strength';
      return workout && workout.plan && workout.date && new Date(workout.date) >= weekStart &&
        workout.plan.blockIndex === ready.blockIndex && workoutMode === area;
    });
    const doneToday = done.some(function (workout) { return isoDay(workout.date) === today; });
    const used = {};
    done.forEach(function (workout) {
      if (workout.plan.slot != null) used[workout.plan.slot] = true;
    });
    for (let i = 0; i < count; i += 1) {
      if (!used[i]) return { slot: i, doneToday: doneToday, used: used, count: count };
    }
    return { slot: done.length % count, doneToday: doneToday, used: used, count: count };
  }

  function weekIds(workouts, plan, now, mode) {
    const ready = normalizePlan(plan, now);
    const area = mode || 'strength';
    const weekStart = startOfWeek(now || new Date());
    const ids = [];
    (workouts || []).forEach(function (workout) {
      const workoutMode = workout && workout.plan && workout.plan.mode ? workout.plan.mode : 'strength';
      if (!workout || !workout.plan || !workout.date || new Date(workout.date) < weekStart) return;
      if (workout.plan.blockIndex !== ready.blockIndex || workoutMode !== area) return;
      (workout.exercises || []).forEach(function (ex) {
        if (ex && ex.id != null) ids.push(ex.id);
      });
    });
    return ids;
  }

  function otherGroups(emphasis) {
    return PLAN_GROUPS.filter(function (group) { return emphasis.indexOf(group) === -1; });
  }

  const SPLIT_DAYS = {
    /* Upper/Lower calendars use ULU (Upper → Lower → Upper …), including 3-day weeks. */
    'upper-lower': { 3: ['upper', 'lower', 'upper'], 4: ['upper', 'lower', 'upper', 'lower'] },
    'push-pull': { 3: ['push', 'pull', 'legs'], 4: ['push', 'pull', 'legs', 'upper'] },
    full: { 3: ['full', 'full', 'full'], 4: ['full', 'full', 'full', 'full'] }
  };
  /* Titles stay plain only: Upper body / Lower body / Push / Pull / Full body (plus mobility/cardio).
   * Never A/B, Day 1/3, or "chest focus" marketing names. User hard rule. */
  const DAY_LABEL = {
    upper: 'Upper body',
    lower: 'Lower body',
    push: 'Push',
    pull: 'Pull',
    legs: 'Legs',
    full: 'Full body'
  };
  const DAY_FOCUS = {
    upper: 'Chest, back, arms',
    lower: 'Quads, hamstrings, glutes',
    push: 'Chest, shoulders, triceps',
    pull: 'Back, rear delts, biceps',
    legs: 'Quads, hamstrings, glutes',
    full: 'Push, pull, and legs'
  };

  /* Same day type twice in a week keeps a plain title, but picks a different lift bias. */
  function dayParts(day, goal, variant) {
    const count = goal === 'strength' ? 4 : 5;
    const v = variant || 0;
    if (day === 'upper') {
      if (v % 2 === 1) {
        return [
          { group: 'pull', count: 3, kind: 'main', bias: 'pull' },
          { group: 'push', count: 2, kind: 'main', bias: 'press' }
        ];
      }
      return [
        { group: 'push', count: 3, kind: 'main', bias: 'press' },
        { group: 'pull', count: 2, kind: 'main', bias: 'pull' }
      ];
    }
    if (day === 'lower') {
      return [
        { group: 'legs', count: count, kind: 'main', bias: v % 2 === 1 ? 'hinge' : 'squat' },
        { group: 'core', count: 1, kind: 'accessory' }
      ];
    }
    if (day === 'full') {
      if (v % 4 === 1) {
        return [
          { group: 'pull', count: 3, kind: 'main', bias: 'pull' },
          { group: 'push', count: 2, kind: 'main', bias: 'press' },
          { group: 'legs', count: 2, kind: 'main', bias: 'hinge' }
        ];
      }
      if (v % 4 === 2) {
        return [
          { group: 'legs', count: 3, kind: 'main', bias: 'squat' },
          { group: 'push', count: 2, kind: 'main', bias: 'press' },
          { group: 'pull', count: 2, kind: 'main', bias: 'pull' }
        ];
      }
      if (v % 4 === 3) {
        return [
          { group: 'push', count: 2, kind: 'main', bias: 'press' },
          { group: 'pull', count: 2, kind: 'main', bias: 'pull' },
          { group: 'legs', count: 2, kind: 'main', bias: 'hinge' }
        ];
      }
      return [
        { group: 'push', count: 3, kind: 'main', bias: 'press' },
        { group: 'pull', count: 2, kind: 'main', bias: 'pull' },
        { group: 'legs', count: 2, kind: 'main', bias: 'squat' }
      ];
    }
    return [{ group: day, count: count, kind: 'main' }];
  }

  function sessionParts(plan, slot) {
    const pattern = SPLIT_DAYS[plan.split] || SPLIT_DAYS['upper-lower'];
    const days = pattern[plan.days] || pattern[4];
    const index = ((slot % days.length) + days.length) % days.length;
    const day = days[index];
    const variant = days.slice(0, index + 1).filter(function (item) { return item === day; }).length - 1;
    return layoutForDay(plan, day, variant);
  }

  function layoutForDay(plan, day, variant) {
    const key = DAY_LABEL[day] ? day : 'full';
    const v = Number.isFinite(Number(variant)) ? Number(variant) : 0;
    return {
      day: key,
      title: DAY_LABEL[key] || 'Session',
      focus: DAY_FOCUS[key] || '',
      variant: v,
      parts: dayParts(key, plan.goal, v)
    };
  }

  /* Calendar rotation: ULU for upper/lower, plan days for push-pull, always Full for full. */
  function rotationFor(plan) {
    const ready = normalizePlan(plan);
    if (ready.split === 'full') return ['full'];
    if (ready.split === 'upper-lower') return ['upper', 'lower'];
    const pattern = SPLIT_DAYS['push-pull'];
    return (pattern[ready.days] || pattern[4]).slice();
  }

  function defaultWeekdays(days) {
    return days === 3 ? [1, 3, 5] : [1, 2, 4, 5];
  }

  /* Quick fills for one mode’s week row (Streaks / Routinery pattern). */
  const WEEKDAY_PRESETS = {
    weekdays: [1, 2, 3, 4, 5],
    mwf: [1, 3, 5],
    mtthf: [1, 2, 4, 5],
    tue_thu: [2, 4],
    sat_sun: [0, 6],
    everyday: [0, 1, 2, 3, 4, 5, 6],
    none: []
  };

  function cleanWeekdays(list, fallback) {
    const next = (Array.isArray(list) ? list : [])
      .map(Number)
      .filter(function (d) { return d >= 0 && d <= 6; });
    const unique = next.filter(function (d, i, arr) { return arr.indexOf(d) === i; }).sort(function (a, b) { return a - b; });
    if (unique.length) return unique;
    return Array.isArray(fallback) ? fallback.slice() : [];
  }

  function weekdayPresetOf(weekdays) {
    const sorted = cleanWeekdays(weekdays, []);
    if (!sorted.length) return 'none';
    const keys = Object.keys(WEEKDAY_PRESETS);
    for (let i = 0; i < keys.length; i += 1) {
      const preset = WEEKDAY_PRESETS[keys[i]];
      if (preset.length === sorted.length && preset.every(function (d, idx) { return d === sorted[idx]; })) {
        return keys[i];
      }
    }
    return 'custom';
  }

  function weekdaysForPreset(preset, planDays) {
    if (preset === 'custom') return null;
    if (preset === 'none') return [];
    if (WEEKDAY_PRESETS[preset]) return WEEKDAY_PRESETS[preset].slice();
    return defaultWeekdays(planDays);
  }

  function normalizeModes(list) {
    const allowed = ['strength', 'mobility', 'cardio'];
    const out = [];
    (Array.isArray(list) ? list : []).forEach(function (mode) {
      if (allowed.indexOf(mode) >= 0 && out.indexOf(mode) < 0) out.push(mode);
    });
    return out;
  }

  /* Separate weekly days per mode: Lift Mon/Wed/Fri, Mobility Tue/Thu, etc. */
  function normalizeModeDays(source, plan) {
    const ready = normalizePlan(plan);
    const raw = source && typeof source === 'object' ? source : {};
    const nested = raw.modeDays && typeof raw.modeDays === 'object' ? raw.modeDays : {};
    const legacy = Array.isArray(raw.weekdays) ? raw.weekdays : null;
    const strengthFallback = defaultWeekdays(ready.days);
    const strength = cleanWeekdays(
      nested.strength != null ? nested.strength : legacy,
      strengthFallback
    );
    const mobility = cleanWeekdays(nested.mobility, []);
    const cardio = cleanWeekdays(nested.cardio, []);
    return {
      strength: strength.length ? strength : strengthFallback,
      mobility: mobility,
      cardio: cardio
    };
  }

  function modesForWeekday(modeDays, weekday) {
    const out = [];
    if ((modeDays.strength || []).indexOf(weekday) >= 0) out.push('strength');
    if ((modeDays.mobility || []).indexOf(weekday) >= 0) out.push('mobility');
    if ((modeDays.cardio || []).indexOf(weekday) >= 0) out.push('cardio');
    return out;
  }

  function normalizeSchedule(schedule, plan) {
    const ready = normalizePlan(plan);
    const source = schedule && typeof schedule === 'object' ? schedule : {};
    const modeDays = normalizeModeDays(source, ready);
    const weekdays = modeDays.strength.slice();
    const overrides = {};
    const raw = source.overrides && typeof source.overrides === 'object' ? source.overrides : {};
    Object.keys(raw).forEach(function (key) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
      const item = raw[key];
      if (!item || typeof item !== 'object') return;
      const modes = normalizeModes(item.modes);
      if (item.skip === true) {
        overrides[key] = { skip: true };
        if (modes.length) overrides[key].modes = modes;
        return;
      }
      const entry = {};
      if (item.type && DAY_LABEL[item.type]) entry.type = item.type;
      if (modes.length) entry.modes = modes;
      if (entry.type || entry.modes) overrides[key] = entry;
    });
    const rotation = rotationFor(ready);
    let nextIndex = Number(source.nextIndex);
    if (!Number.isFinite(nextIndex) || nextIndex < 0) nextIndex = 0;
    nextIndex = nextIndex % Math.max(1, rotation.length);
    return {
      weekdays: weekdays,
      modeDays: modeDays,
      preset: weekdayPresetOf(weekdays),
      overrides: overrides,
      nextIndex: nextIndex
    };
  }

  function setScheduleWeekdays(schedule, plan, weekdays) {
    return setModeWeekdays(schedule, plan, 'strength', weekdays);
  }

  function setModeWeekdays(schedule, plan, mode, weekdays) {
    const ready = normalizeSchedule(schedule, plan);
    if (['strength', 'mobility', 'cardio'].indexOf(mode) < 0) return ready;
    const fallback = mode === 'strength' ? defaultWeekdays(normalizePlan(plan).days) : [];
    const next = cleanWeekdays(weekdays, fallback);
    if (mode === 'strength' && !next.length) {
      ready.modeDays.strength = defaultWeekdays(normalizePlan(plan).days);
    } else {
      ready.modeDays[mode] = next;
    }
    ready.weekdays = ready.modeDays.strength.slice();
    ready.preset = weekdayPresetOf(ready.weekdays);
    return ready;
  }

  function applyWeekdayPreset(schedule, plan, preset) {
    return applyModeWeekdayPreset(schedule, plan, 'strength', preset);
  }

  function applyModeWeekdayPreset(schedule, plan, mode, preset) {
    if (preset === 'custom') return normalizeSchedule(schedule, plan);
    const days = weekdaysForPreset(preset, normalizePlan(plan).days);
    if (days == null) return normalizeSchedule(schedule, plan);
    return setModeWeekdays(schedule, plan, mode, days);
  }

  function toggleModeWeekday(schedule, plan, mode, day) {
    const ready = normalizeSchedule(schedule, plan);
    if (['strength', 'mobility', 'cardio'].indexOf(mode) < 0) return ready;
    const d = Number(day);
    if (!Number.isFinite(d) || d < 0 || d > 6) return ready;
    const list = (ready.modeDays[mode] || []).slice();
    const idx = list.indexOf(d);
    if (idx >= 0) {
      if (mode === 'strength' && list.length === 1) return ready;
      list.splice(idx, 1);
    } else {
      list.push(d);
    }
    return setModeWeekdays(ready, plan, mode, list);
  }

  function dayTypeLabel(type) {
    return DAY_LABEL[type] || 'Session';
  }

  function isTrainingWeekday(schedule, plan, date, mode) {
    const ready = normalizeSchedule(schedule, plan);
    const d = new Date(date).getDay();
    const key = mode === 'mobility' || mode === 'cardio' ? mode : 'strength';
    return (ready.modeDays[key] || []).indexOf(d) >= 0;
  }

  function overrideFor(schedule, plan, iso) {
    const ready = normalizeSchedule(schedule, plan);
    return ready.overrides[iso] || null;
  }

  function advanceSchedule(schedule, plan, loggedType) {
    const ready = normalizeSchedule(schedule, plan);
    const rotation = rotationFor(plan);
    const i = rotation.indexOf(loggedType);
    if (i >= 0) ready.nextIndex = (i + 1) % rotation.length;
    else ready.nextIndex = (ready.nextIndex + 1) % rotation.length;
    return ready;
  }

  function setScheduleDay(schedule, plan, iso, patch) {
    const ready = normalizeSchedule(schedule, plan);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ready;
    if (!patch || patch.clear) {
      delete ready.overrides[iso];
      return ready;
    }
    const prev = ready.overrides[iso] || {};
    if (patch.skip === true) {
      const entry = { skip: true };
      const keepModes = patch.modes != null ? normalizeModes(patch.modes) : normalizeModes(prev.modes);
      if (keepModes.length) entry.modes = keepModes;
      ready.overrides[iso] = entry;
      return ready;
    }
    const entry = {};
    if (patch.type && DAY_LABEL[patch.type]) entry.type = patch.type;
    else if (!patch.clearType && prev.type && DAY_LABEL[prev.type]) entry.type = prev.type;
    const modes = patch.modes != null ? normalizeModes(patch.modes) : normalizeModes(prev.modes);
    if (modes.length) entry.modes = modes;
    if (entry.type || entry.modes) ready.overrides[iso] = entry;
    else delete ready.overrides[iso];
    return ready;
  }

  function toggleScheduleMode(schedule, plan, iso, mode) {
    const ready = normalizeSchedule(schedule, plan);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ready;
    if (['strength', 'mobility', 'cardio'].indexOf(mode) < 0) return ready;
    const tip = suggestionForDate(ready, plan, iso, [], new Date(iso + 'T12:00:00'));
    const prev = ready.overrides[iso] || {};
    let modes = normalizeModes(prev.modes);
    /* Seed strength when this is already a training day and nothing was marked yet. */
    if (!modes.length && tip && tip.type && tip.status !== 'skip') modes = ['strength'];
    const idx = modes.indexOf(mode);
    if (idx >= 0) modes.splice(idx, 1);
    else modes.push(mode);
    const patch = { modes: modes };
    if (prev.type) patch.type = prev.type;
    else if (tip && tip.type && modes.indexOf('strength') >= 0) patch.type = tip.type;
    if (prev.skip) patch.skip = true;
    return setScheduleDay(ready, plan, iso, patch);
  }

  function strengthLoggedType(workout) {
    if (!workout) return null;
    const mode = modeOfWorkout(workout);
    if (mode !== 'strength') return null;
    if (workout.plan && workout.plan.day && DAY_LABEL[workout.plan.day]) return workout.plan.day;
    const name = String(workout.typeName || '').toLowerCase();
    if (name.indexOf('upper') === 0) return 'upper';
    if (name.indexOf('lower') === 0) return 'lower';
    if (name === 'push') return 'push';
    if (name === 'pull') return 'pull';
    if (name === 'legs') return 'legs';
    if (name.indexOf('full') === 0) return 'full';
    return null;
  }

  function modeDayLabel(mode) {
    if (mode === 'mobility') return 'Mobility';
    if (mode === 'cardio') return 'Cardio';
    return 'Strength';
  }

  function monthGrid(year, month, schedule, plan, workouts, now) {
    const ready = normalizeSchedule(schedule, plan);
    const rotation = rotationFor(plan);
    const todayIso = isoDay(now || new Date());
    const first = new Date(year, month, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startPad; i += 1) cells.push({ empty: true });

    /* All modes land on the grid; only strength logs consume a planned strength slot. */
    const logsByDay = {};
    const strengthByDay = {};
    (workouts || []).forEach(function (workout) {
      if (!workout || !workout.date) return;
      const iso = isoDay(workout.date);
      const mode = modeOfWorkout(workout);
      if (!logsByDay[iso]) logsByDay[iso] = [];
      logsByDay[iso].push({
        mode: mode,
        type: mode === 'strength' ? strengthLoggedType(workout) : null,
        typeName: workout.typeName || modeDayLabel(mode)
      });
      if (mode === 'strength' && !strengthByDay[iso]) strengthByDay[iso] = workout;
    });

    const futureDates = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(year, month, day);
      const iso = isoDay(date);
      const override = ready.overrides[iso] || null;
      const strengthHit = (ready.modeDays.strength || []).indexOf(date.getDay()) >= 0;
      const skipped = !!(override && override.skip);
      const forced = override && override.type ? override.type : null;
      const isSession = !skipped && (strengthHit || !!forced);
      if (isSession && iso >= todayIso && !strengthByDay[iso]) futureDates.push(iso);
    }

    const assigned = {};
    let cursor = ready.nextIndex % rotation.length;
    futureDates.forEach(function (iso) {
      const override = ready.overrides[iso];
      const suggested = rotation[cursor % rotation.length];
      cursor += 1;
      assigned[iso] = override && override.type ? override.type : suggested;
    });

    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(year, month, day);
      const iso = isoDay(date);
      const override = ready.overrides[iso] || null;
      const weekday = date.getDay();
      const strengthHit = (ready.modeDays.strength || []).indexOf(weekday) >= 0;
      const weeklyModes = modesForWeekday(ready.modeDays, weekday);
      const skipped = !!(override && override.skip);
      const logged = strengthByDay[iso] || null;
      const loggedType = strengthLoggedType(logged);
      const logs = logsByDay[iso] || [];
      const loggedModes = [];
      logs.forEach(function (entry) {
        if (loggedModes.indexOf(entry.mode) < 0) loggedModes.push(entry.mode);
      });
      let status = 'rest';
      let type = null;
      let tweaked = false;
      if (skipped) {
        status = 'skip';
      } else if (loggedType) {
        status = 'done';
        type = loggedType;
      } else if (assigned[iso]) {
        status = iso === todayIso ? 'today' : 'planned';
        type = assigned[iso];
        tweaked = !!(override && override.type);
      } else if (strengthHit || (override && override.type)) {
        status = iso < todayIso ? 'missed' : 'planned';
        type = override && override.type ? override.type : null;
        tweaked = !!(override && override.type);
      } else if (weeklyModes.length) {
        status = iso < todayIso ? 'missed' : (iso === todayIso ? 'today' : 'planned');
      }
      const plannedModes = normalizeModes(override && override.modes);
      weeklyModes.forEach(function (mode) {
        if (plannedModes.indexOf(mode) < 0) plannedModes.push(mode);
      });
      /* Strength training days imply strength mode for tracking chips/dots. */
      if (type && plannedModes.indexOf('strength') < 0 && (status === 'planned' || status === 'today' || status === 'done' || status === 'missed')) {
        plannedModes.unshift('strength');
      }
      const markModes = [];
      plannedModes.forEach(function (mode) {
        if (markModes.indexOf(mode) < 0) markModes.push(mode);
      });
      loggedModes.forEach(function (mode) {
        if (markModes.indexOf(mode) < 0) markModes.push(mode);
      });
      let title = type ? dayTypeLabel(type) : (status === 'skip' ? 'Skip' : '');
      /* Quiet calendar cells: day letter only when strength is planned; mode names when only mobility/cardio. */
      let short = '';
      if (status === 'skip') short = 'Skip';
      else if (type) short = dayTypeLabel(type).charAt(0);
      else if (!skipped && logs.length) {
        const primary = logs[0];
        title = primary.typeName || modeDayLabel(primary.mode);
        short = modeDayLabel(primary.mode).charAt(0);
      } else if (plannedModes.length && !type) {
        title = plannedModes.map(modeDayLabel).join(' · ');
        short = modeDayLabel(plannedModes[0]).charAt(0);
      }
      cells.push({
        empty: false,
        date: iso,
        day: day,
        weekday: date.getDay(),
        status: status,
        type: type,
        title: title,
        short: short,
        tweaked: tweaked,
        isToday: iso === todayIso,
        logs: logs.slice(),
        loggedModes: loggedModes.slice(),
        plannedModes: plannedModes.slice(),
        markModes: markModes.slice(),
        hasLog: logs.length > 0
      });
    }
    while (cells.length % 7) cells.push({ empty: true });
    return {
      year: year,
      month: month,
      label: first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      weekdays: ready.weekdays.slice(),
      modeDays: {
        strength: ready.modeDays.strength.slice(),
        mobility: ready.modeDays.mobility.slice(),
        cardio: ready.modeDays.cardio.slice()
      },
      rotation: rotation.slice(),
      nextIndex: ready.nextIndex,
      cells: cells
    };
  }

  function suggestionForDate(schedule, plan, iso, workouts, now) {
    const when = parseDay(iso);
    if (Number.isNaN(when.getTime())) return null;
    const grid = monthGrid(when.getFullYear(), when.getMonth(), schedule, plan, workouts, now || when);
    return grid.cells.find(function (cell) { return !cell.empty && cell.date === iso; }) || null;
  }

  function poolFor(library, group, kind) {
    return (library || []).filter(function (ex) {
      if (!ex || ex.id == null) return false;
      if (kind === 'cardio') return isCardio(ex);
      if (isCardio(ex)) return false;
      if (kind === 'mobility') return isMobility(ex);
      if (isMobility(ex)) return false;
      return inGroup(ex, group);
    });
  }

  function scoreExercise(ex, group, kind, bias) {
    const first = String((ex.muscles && ex.muscles[0]) || '').toLowerCase();
    const muscles = (ex.muscles || []).join(' ').toLowerCase();
    const keys = GROUP_KEYS[group] || [];
    let score = keys.some(function (key) { return first.indexOf(key) !== -1; }) ? 4 : 0;
    const name = String(ex.name || '').toLowerCase();
    if (/behind-the-neck|careful/.test(name)) score -= 5;
    if (/press|squat|deadlift|row|pull-up|pulldown|lunge|thrust|dip/.test(name)) score += kind === 'main' ? 3 : 1;
    if (Number(ex.id) > 0 && Number(ex.id) < 700) score += 2;
    if (requiredGear(ex) === 'gym' && kind === 'main') score += 1;
    if (bias === 'press') {
      if (/bench|chest press|incline|dip|overhead|shoulder press|fly/.test(name) || /chest|pec|tricep/.test(muscles)) score += 3;
      if (/row|pulldown|pull-up|face pull|curl/.test(name)) score -= 1;
    } else if (bias === 'pull') {
      if (/row|pulldown|pull-up|chin|face pull|lat /.test(name) || /lat|back|bicep/.test(muscles)) score += 3;
      if (/bench|chest press|incline|lateral raise/.test(name)) score -= 1;
    } else if (bias === 'squat') {
      if (/squat|leg press|lunge|leg extension|step-up|hack/.test(name) || /quad/.test(muscles)) score += 3;
      if (/rdl|deadlift|leg curl|hip thrust|good morning|pull-through/.test(name) || /hamstring/.test(muscles)) score -= 1;
    } else if (bias === 'hinge') {
      if (/rdl|deadlift|leg curl|hip thrust|good morning|pull-through/.test(name) || /hamstring|glute/.test(muscles)) score += 3;
      if (/leg extension|hack squat/.test(name) || (/quad/.test(muscles) && !/glute|hamstring/.test(muscles))) score -= 1;
    }
    return score;
  }

  function takeFrom(list, count, seed, out, seen, seenKeys) {
    if (!list.length || out.length >= count) return;
    const start = Math.abs(seed) % list.length;
    for (let i = 0; i < list.length && out.length < count; i += 1) {
      const ex = list[(start + i) % list.length];
      const key = movementKey(ex.name);
      if (seen[String(ex.id)] || (key && seenKeys[key])) continue;
      seen[String(ex.id)] = true;
      if (key) seenKeys[key] = true;
      out.push(ex);
    }
  }

  function pickExercises(pool, count, seed, avoid, group, kind, bias) {
    const avoidSet = {};
    (avoid || []).forEach(function (id) { avoidSet[String(id)] = true; });
    const ranked = pool.slice().sort(function (a, b) {
      const score = scoreExercise(b, group, kind, bias) - scoreExercise(a, group, kind, bias);
      if (score) return score;
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });
    const window = ranked.slice(0, Math.min(ranked.length, Math.max(count + 6, count)));
    const fresh = window.filter(function (ex) { return !avoidSet[String(ex.id)]; });
    const freshAll = ranked.filter(function (ex) { return !avoidSet[String(ex.id)]; });
    const spare = ranked.filter(function (ex) { return avoidSet[String(ex.id)]; });
    const out = [];
    const seen = {};
    const seenKeys = {};
    (pool || []).forEach(function (ex) {
      if (ex && avoidSet[String(ex.id)]) {
        const key = movementKey(ex.name);
        if (key) seenKeys[key] = true;
      }
    });
    takeFrom(fresh, count, seed, out, seen, seenKeys);
    takeFrom(freshAll, count, seed + 1, out, seen, seenKeys);
    takeFrom(spare, count, seed, out, seen, seenKeys);
    out.sort(function (a, b) { return scoreExercise(b, group, kind, bias) - scoreExercise(a, group, kind, bias); });
    return out;
  }

  function schemeFor(ex, goal, week, kind) {
    const copy = clone(ex);
    const phase = WEEK_COPY[week] ? week : 1;
    if (kind === 'mobility') {
      copy.sets = 2;
      copy.rest = 30;
      if (!/sec|min/i.test(String(copy.reps))) copy.reps = '30-45 sec';
      return copy;
    }
    if (kind === 'cardio') {
      copy.sets = 1;
      copy.rest = 0;
      return copy;
    }
    let sets = 3;
    let reps = '8-12';
    let rest = 75;
    if (goal === 'strength' || (goal === 'mixed' && kind === 'main')) {
      sets = goal === 'strength' ? 4 : 3;
      reps = phase === 3 ? '3-5' : (goal === 'strength' ? '4-6' : '5-8');
      rest = goal === 'strength' ? 150 : 120;
    } else if (goal === 'mobility' || kind === 'light') {
      sets = 3;
      reps = '8-10';
      rest = 60;
    }
    if (phase === 2) sets += 1;
    if (phase === 4) sets = Math.max(2, sets - 1);
    copy.sets = sets;
    copy.reps = reps;
    copy.rest = rest;
    return copy;
  }

  const MOBILITY_FLOWS = [
    { title: 'Hips', test: /hip|pigeon|couch|90\/90|figure-4|quad stretch/i },
    { title: 'Spine', test: /cat-cow|thoracic|open book|child|spine|neck/i },
    { title: 'Full flow', test: /stretch|pose|mobility/i }
  ];
  const CARDIO_NAMES = ['Easy', 'Steady', 'Long'];

  function fillSection(library, predicate, count, seed, kind, goal, week) {
    const pool = (library || []).filter(predicate);
    return pickExercises(pool, count, seed, [], 'core', kind).map(function (ex) {
      return schemeFor(ex, goal, week, kind);
    });
  }

  function buildSession(options) {
    const plan = normalizePlan(options.plan, options.now);
    const library = filterLibraryByEquipment(options.library, plan.equipment);
    const mode = options.mode === 'mobility' || options.mode === 'cardio' ? options.mode : 'strength';
    const week = Math.min(4, Math.max(1, options.week || blockWeek(plan, options.now)));
    const slot = Number.isFinite(Number(options.slot)) ? Number(options.slot) : 0;
    const phase = WEEK_COPY[week];
    if (mode === 'mobility') {
      const flow = MOBILITY_FLOWS[((slot % 3) + 3) % 3];
      let exercises = fillSection(library, function (ex) {
        return ex && isMobility(ex) && flow.test.test(ex.name || '');
      }, 5, plan.variation * 40 + week * 5 + slot, 'mobility', plan.goal, week);
      if (exercises.length < 3) {
        exercises = fillSection(library, function (ex) { return ex && isMobility(ex); }, 5, slot + week, 'mobility', plan.goal, week);
      }
      return {
        title: flow.title,
        summary: 'Slow ranges and holds. Strength stays in its own section.',
        week: week,
        weekName: phase.name,
        slot: ((slot % 3) + 3) % 3,
        mode: 'mobility',
        exercises: exercises
      };
    }
    if (mode === 'cardio') {
      const index = ((slot % 3) + 3) % 3;
      const exercises = fillSection(library, function (ex) { return ex && isCardio(ex); }, 1, plan.variation + week + index, 'cardio', plan.goal, week);
      return {
        title: CARDIO_NAMES[index],
        summary: 'A separate cardio session. It does not replace the lifting.',
        week: week,
        weekName: phase.name,
        slot: index,
        mode: 'cardio',
        exercises: exercises
      };
    }
    const forcedDay = options.day && DAY_LABEL[options.day] ? options.day : null;
    const layout = forcedDay
      ? layoutForDay(plan, forcedDay, options.variant || 0)
      : sessionParts(plan, slot);
    const avoid = (options.avoidIds || []).slice();
    if (options.workouts && layout.day) {
      const rotated = plan.rotatedAt && plan.rotatedAt[layout.day];
      recentSectionIds(options.workouts, layout.day, options.now || new Date(), rotated ? 14 : 5).forEach(function (id) {
        avoid.push(id);
      });
    }
    const chosen = [];
    const sectionSpin = (plan.sectionRotation && plan.sectionRotation[layout.day]) || 0;
    layout.parts.forEach(function (part, partIndex) {
      const pool = poolFor(library, part.group, part.kind);
      const seed = plan.variation * 100 + week * 17 + slot * 5 + partIndex * 3 + plan.blockIndex + (layout.variant || 0) * 11 + sectionSpin * 53;
      pickExercises(pool, part.count, seed, avoid.concat(chosen.map(function (ex) { return ex.id; })), part.group, part.kind, part.bias).forEach(function (ex) {
        chosen.push(schemeFor(fitExerciseForGear(ex, plan.equipment), plan.goal, week, part.kind));
      });
    });
    const slotOut = forcedDay
      ? Math.max(0, (SPLIT_DAYS[plan.split] || SPLIT_DAYS['upper-lower'])[plan.days].indexOf(forcedDay))
      : ((slot % plan.days) + plan.days) % plan.days;
    return {
      title: layout.title,
      focus: layout.focus,
      day: layout.day,
      summary: phase.text,
      week: week,
      weekName: phase.name,
      slot: slotOut,
      mode: 'strength',
      split: plan.split,
      exercises: chosen
    };
  }

  const LOADED_MOBILITY = [
    { loaded: 900, plain: 904, sets: 4, reps: '10-12 total', rest: 60 },
    { loaded: 901, plain: 905, sets: 4, reps: '6-8 / side', rest: 60 },
    { loaded: 902, plain: 906, sets: 4, reps: '8-10 / side', rest: 60 },
    { loaded: 903, plain: 907, sets: 4, reps: '10-12 total', rest: 60 }
  ];

  function loadedMobilitySession(library, equipment) {
    const useLoad = hasGear(equipment, 'dumbbells') || hasGear(equipment, 'kettlebell') || isGym(equipment);
    const byId = {};
    (library || []).forEach(function (ex) { if (ex && ex.id != null) byId[String(ex.id)] = ex; });
    return LOADED_MOBILITY.map(function (row) {
      const src = byId[String(useLoad ? row.loaded : row.plain)];
      if (!src) return null;
      const copy = clone(src);
      copy.sets = row.sets;
      copy.reps = row.reps;
      copy.rest = row.rest;
      return copy;
    }).filter(Boolean);
  }

  function homeStrengthSession(library, equipment) {
    const avail = filterLibraryByEquipment(library, equipment).filter(function (ex) {
      return ex && !isCardio(ex) && !isMobility(ex);
    });
    const groups = ['push', 'pull', 'legs', 'core'];
    const used = [];
    const out = [];
    groups.forEach(function (group, index) {
      const count = group === 'legs' ? 2 : 1;
      const pool = poolFor(avail, group, 'main');
      pickExercises(pool, count, 21 + index * 3, used, group, 'main').forEach(function (ex) {
        used.push(ex.id);
        const copy = fitExerciseForGear(ex, equipment);
        copy.sets = copy.sets || 3;
        out.push(copy);
      });
    });
    return out;
  }

  function setCount(log, exercise) {
    if (log && log.customSets) return log.customSets;
    return (exercise && exercise.sets) || 3;
  }

  function isLoggedSet(set) {
    return !!(set && (Number(set.reps) > 0 || Number(set.weight) > 0));
  }

  /* Editing weight or reps is not a new set, so the rest clock stays where it is. */
  function shouldStartRest(previousSet) {
    return !isLoggedSet(previousSet);
  }

  /* A set logged before a swap belongs to the old exercise and must not prefill the new one. */
  function prefillFromSet(set, exerciseId) {
    if (!isLoggedSet(set)) return null;
    if (set.exerciseId != null && String(set.exerciseId) !== String(exerciseId)) return null;
    return set;
  }

  return {
    clone: clone,
    epley: epley,
    toDisplayWeight: toDisplayWeight,
    toKg: toKg,
    topRep: topRep,
    lowRep: lowRep,
    startOfWeek: startOfWeek,
    weekCount: weekCount,
    streak: streak,
    bestStreak: bestStreak,
    weekStreakStrip: weekStreakStrip,
    normalizeStreakMeta: normalizeStreakMeta,
    reconcileStreakMeta: reconcileStreakMeta,
    streakSnapshot: streakSnapshot,
    plannedWeekdaySet: plannedWeekdaySet,
    normalizeProfile: normalizeProfile,
    encodeBuddyCard: encodeBuddyCard,
    decodeBuddyCard: decodeBuddyCard,
    normalizeFriends: normalizeFriends,
    upsertFriend: upsertFriend,
    milestoneGroups: milestoneGroups,
    avgDuration: avgDuration,
    volumeOf: volumeOf,
    formatVolume: formatVolume,
    formatElapsed: formatElapsed,
    bestSet: bestSet,
    lastPerformance: lastPerformance,
    suggestOverload: suggestOverload,
    formatRest: formatRest,
    freshMilestones: freshMilestones,
    milestoneBoard: milestoneBoard,
    personalRecords: personalRecords,
    progressSeries: progressSeries,
    exerciseSummaries: exerciseSummaries,
    recentVolume: recentVolume,
    resolveSessionExercises: resolveSessionExercises,
    applyExerciseOverride: applyExerciseOverride,
    applyExerciseOverrides: applyExerciseOverrides,
    normalizeExerciseName: normalizeExerciseName,
    resolveExerciseByName: resolveExerciseByName,
    chartGeometry: chartGeometry,
    parseBackup: parseBackup,
    buildBackup: buildBackup,
    setCount: setCount,
    isLoggedSet: isLoggedSet,
    shouldStartRest: shouldStartRest,
    prefillFromSet: prefillFromSet,
    isoDay: isoDay,
    normalizePlan: normalizePlan,
    blockWeek: blockWeek,
    advancePlan: advancePlan,
    planSections: planSections,
    progressReport: progressReport,
    rotateSection: rotateSection,
    recentSectionIds: recentSectionIds,
    nextSlot: nextSlot,
    weekIds: weekIds,
    buildSession: buildSession,
    buildWarmup: buildWarmup,
    withWarmup: withWarmup,
    isMobility: isMobility,
    isDynamicWarmup: isDynamicWarmup,
    isWarmupMove: isWarmupMove,
    goalLabel: goalLabel,
    splitLabel: splitLabel,
    equipmentLabel: equipmentLabel,
    normalizeEquipment: normalizeEquipment,
    normalizeGear: normalizeGear,
    hasGear: hasGear,
    isGym: isGym,
    requiredGear: requiredGear,
    requiredNeeds: requiredNeeds,
    fitExerciseForGear: fitExerciseForGear,
    availableForEquipment: availableForEquipment,
    PLAN_GEAR: PLAN_GEAR,
    placeLabel: placeLabel,
    movementKey: movementKey,
    filterLibraryByEquipment: filterLibraryByEquipment,
    adaptExercisesForEquipment: adaptExercisesForEquipment,
    loadedMobilitySession: loadedMobilitySession,
    homeStrengthSession: homeStrengthSession,
    PLAN_EQUIPMENT: PLAN_EQUIPMENT,
    dayTypeLabel: dayTypeLabel,
    rotationFor: rotationFor,
    defaultWeekdays: defaultWeekdays,
    normalizeSchedule: normalizeSchedule,
    isTrainingWeekday: isTrainingWeekday,
    overrideFor: overrideFor,
    advanceSchedule: advanceSchedule,
    setScheduleDay: setScheduleDay,
    setScheduleWeekdays: setScheduleWeekdays,
    setModeWeekdays: setModeWeekdays,
    applyWeekdayPreset: applyWeekdayPreset,
    applyModeWeekdayPreset: applyModeWeekdayPreset,
    toggleModeWeekday: toggleModeWeekday,
    toggleScheduleMode: toggleScheduleMode,
    weekdayPresetOf: weekdayPresetOf,
    weekdaysForPreset: weekdaysForPreset,
    modesForWeekday: modesForWeekday,
    WEEKDAY_PRESETS: WEEKDAY_PRESETS,
    monthGrid: monthGrid,
    suggestionForDate: suggestionForDate,
    strengthLoggedType: strengthLoggedType,
    modeDayLabel: modeDayLabel,
    GROUP_LABEL: GROUP_LABEL,
    WEEK_COPY: WEEK_COPY,
    DAY_LABEL: DAY_LABEL
  };
});
