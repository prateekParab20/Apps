/* StrongLean. Static, on-device strength trainer. */
(function () {
  const Lib = window.GymLibrary;
  const L = window.GymLogic;
  const Media = window.GymMedia;
  const view = document.getElementById('view');
  const CIRC = 2 * Math.PI * 18;

  const MUSCLE_REGIONS = {
    chest: ['pecUL', 'pecUR', 'pecLL', 'pecLR'], pecs: ['pecUL', 'pecUR', 'pecLL', 'pecLR'],
    'upper chest': ['pecUL', 'pecUR', 'deltFL', 'deltFR'], 'lower chest': ['pecLL', 'pecLR'],
    shoulders: ['deltFL', 'deltFR', 'deltBL', 'deltBR'], 'front delts': ['deltFL', 'deltFR'],
    'side delts': ['deltFL', 'deltFR', 'deltBL', 'deltBR'], 'rear delts': ['deltBL', 'deltBR'],
    'rear shoulders': ['deltBL', 'deltBR'], 'rotator cuff': ['deltBL', 'deltBR'],
    traps: ['traps'], 'upper back': ['traps', 'latL', 'latR'], back: ['latL', 'latR', 'traps'],
    'mid back': ['latL', 'latR'], lats: ['latL', 'latR'], 'lower back': ['lowerBack'],
    abs: ['abs'], core: ['abs', 'oblL', 'oblR'], 'deep core': ['abs'], obliques: ['oblL', 'oblR'],
    'hip flexors': ['abs'], biceps: ['bicL', 'bicR'], triceps: ['triL', 'triR'],
    forearms: ['fArmL', 'fArmR'], grip: ['fArmL', 'fArmR'], glutes: ['glutes'], hips: ['glutes'],
    quads: ['quadL', 'quadR'], hamstrings: ['hamL', 'hamR'], adductors: ['adductors'],
    'outer thighs': ['glutes'], legs: ['quadL', 'quadR', 'hamL', 'hamR', 'glutes'],
    'posterior chain': ['glutes', 'hamL', 'hamR', 'lowerBack'],
    calves: ['calfFL', 'calfFR', 'calfBL', 'calfBR'], ankles: ['calfFL', 'calfFR'],
    'full body': ['pecUL', 'pecUR', 'pecLL', 'pecLR', 'abs', 'bicL', 'bicR', 'triL', 'triR', 'quadL', 'quadR', 'deltFL', 'deltFR', 'latL', 'latR', 'glutes', 'hamL', 'hamR']
  };

  const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'Gym', label: 'Gym' },
    { id: 'Home', label: 'Home' },
    { id: 'Pull-up Bar', label: 'Bar' },
    { id: 'Calisthenics', label: 'Calisthenics' },
    { id: 'Core', label: 'Core' }
  ];

  const state = {
    section: 'today',
    unit: 'kg',
    weight: 65,
    notifications: true,
    workouts: [],
    templates: [],
    session: null,
    dayType: null,
    sessionExercises: [],
    startTime: null,
    rest: null,
    openId: null,
    sessionPhase: 'main',
    query: '',
    filter: 'all',
    sheet: null,
    template: null,
    draft: null,
    dialog: null,
    notes: '',
    plan: null,
    schedule: null,
    calendarCursor: null,
    seen: [],
    streakMeta: { freezes: 0, earnedFromSessions: 0, protectedDays: [] },
    profile: null,
    friends: [],
    friendDraft: '',
    area: 'strength',
    menu: false,
    setup: null,
    calcW: '100',
    calcR: '5',
    canInstall: false,
    scrollToId: null,
    pulseSet: null,
    pulseTimer: null
  };

  let deferredPrompt = null;
  let restTimer = null;
  let elapsedTimer = null;
  let audioCtx = null;
  let toastTimer = null;
  let exDrag = null;
  let suppressExToggle = false;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw == null || raw === '') return fallback;
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (e) {
      return fallback;
    }
  }

  function sameId(a, b) {
    return String(a) === String(b);
  }

  function idFrom(el) {
    const raw = el.dataset.id;
    return raw && /^\d+$/.test(raw) ? Number(raw) : raw;
  }

  function exerciseName(ex) {
    if (!ex) return 'Exercise';
    if (ex.name) return ex.name;
    const found = Lib.byId[ex.id];
    return found ? found.name : 'Exercise';
  }

  function displayWeight(kg) {
    if (kg == null || kg === '') return '';
    const n = L.toDisplayWeight(kg, state.unit);
    return n === '' ? '' : String(n);
  }

  function formatWhen(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const today = new Date();
    const sameDay = date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate();
    if (sameDay) return 'Today';
    return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function routineTitle(type) {
    if (type === 'plan' && state.session && state.session.typeName) return state.session.typeName;
    if (Lib.programs[type]) return Lib.programs[type].name;
    const template = state.templates.find(function (item) { return item.id === type; });
    if (template) return template.name;
    return 'Workout';
  }

  function workoutTitle(workout) {
    if (!workout) return 'Workout';
    if (workout.typeName) return workout.typeName;
    if (Lib.programs[workout.type]) return Lib.programs[workout.type].name;
    if (String(workout.type || '').indexOf('custom_') === 0) {
      const template = state.templates.find(function (item) { return item.id === workout.type; });
      return template ? template.name : 'Custom';
    }
    return 'Workout';
  }

  function sessionExercise(id) {
    return state.sessionExercises.find(function (ex) { return sameId(ex.id, id); });
  }

  function findLog(id) {
    if (!state.session) return null;
    return (state.session.exercises || []).find(function (ex) { return sameId(ex.id, id); });
  }

  function ensureLog(id) {
    let log = findLog(id);
    const ex = sessionExercise(id);
    if (!log) {
      log = { id: ex ? ex.id : id, name: ex ? ex.name : 'Exercise', completedSets: [] };
      state.session.exercises.push(log);
    }
    if (ex && ex.name) log.name = ex.name;
    return log;
  }

  function loggedSetCount(log) {
    return ((log && log.completedSets) || []).filter(function (set) {
      return set && (Number(set.reps) > 0 || Number(set.weight) > 0);
    }).length;
  }

  function hasWarmupExercises() {
    return state.sessionExercises.some(function (ex) { return ex.phase === 'warmup'; });
  }

  function inSessionPhase(ex) {
    const phase = ex && ex.phase === 'warmup' ? 'warmup' : 'main';
    if (state.sessionPhase === 'warmup') return phase === 'warmup';
    return phase !== 'warmup';
  }

  function progressCounts() {
    let done = 0;
    let total = 0;
    state.sessionExercises.forEach(function (ex) {
      if (!inSessionPhase(ex)) return;
      const log = findLog(ex.id);
      const count = L.setCount(log, ex);
      total += count;
      done += Math.min(count, loggedSetCount(log));
    });
    return { done: done, total: total };
  }

  function nextIncompleteId(afterId) {
    const list = state.sessionExercises;
    const start = Math.max(0, list.findIndex(function (ex) { return sameId(ex.id, afterId); }));
    for (let step = 1; step <= list.length; step += 1) {
      const ex = list[(start + step) % list.length];
      if (!inSessionPhase(ex)) continue;
      const log = findLog(ex.id);
      if (loggedSetCount(log) < L.setCount(log, ex)) return ex.id;
    }
    return afterId;
  }

  function hasDemo(ex) {
    if (!ex || !Media) return false;
    const visualId = ex.hidePhoto ? null : (ex.mediaId != null ? ex.mediaId : ex.id);
    return !!Media.photoUrl(visualId, state.plan && state.plan.equipment);
  }

  function fittedExercise(ex) {
    return ex ? L.fitExerciseForGear(ex, state.plan && state.plan.equipment) : ex;
  }

  function availableLibrary() {
    return L.filterLibraryByEquipment(Lib.library, state.plan && state.plan.equipment).filter(hasDemo).map(fittedExercise);
  }

  function loadedMobilityDetail(equipment) {
    if (L.hasGear(equipment, 'dumbbells') || L.hasGear(equipment, 'kettlebell') || L.isGym(equipment)) {
      return 'Cossack, lunge, halo, and chop';
    }
    return 'Cossack, lunge, and reach';
  }

  function libraryFilterAllowed(id) {
    const equipment = state.plan && state.plan.equipment;
    if (id === 'all' || id === 'Home' || id === 'Core' || id === 'Calisthenics') return true;
    if (id === 'Gym') return L.isGym(equipment);
    if (id === 'Pull-up Bar') return L.hasGear(equipment, 'bar') || L.isGym(equipment);
    return true;
  }

  function needsEquipmentAnswer() {
    return !state.plan || !state.plan.gearChosen;
  }

  function visibleLibraryFilters() {
    return FILTERS.filter(function (filter) { return libraryFilterAllowed(filter.id); });
  }

  function exercisePlace(ex) {
    return L.placeLabel(ex, state.plan && state.plan.equipment);
  }

  function libraryMatches(ex) {
    if (!L.availableForEquipment(ex, state.plan && state.plan.equipment) || !hasDemo(ex)) return false;
    const filter = libraryFilterAllowed(state.filter) ? state.filter : 'all';
    if (filter === 'Core') {
      const muscles = (ex.muscles || []).join(' ').toLowerCase();
      const core = ex.category === 'Core' || /abs|core|oblique/.test(muscles);
      if (!core) return false;
    } else if (filter !== 'all' && ex.category !== filter && exercisePlace(ex) !== filter) {
      return false;
    }
    const q = state.query.trim().toLowerCase();
    if (!q) return true;
    const fitted = fittedExercise(ex);
    return [fitted.name, ex.name, (ex.muscles || []).join(' '), exercisePlace(ex), fitted.cue || '', ex.cue || ''].join(' ').toLowerCase().indexOf(q) !== -1;
  }

  function filteredLibrary() {
    return Lib.library.filter(libraryMatches).map(fittedExercise).sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });
  }

  function icon(name) {
    const paths = {
      today: '<rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 9h16M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      train: '<path d="M4 9h2.2v6H4a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zm14 0H20a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2v-6zM7.2 10.2h9.6v3.6H7.2z" fill="currentColor"/>',
      history: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 8v4.2l2.8 1.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      library: '<path d="M5 5.5h10.5A2.5 2.5 0 0 1 18 8v11H7.2A2.2 2.2 0 0 0 5 21.2V5.5z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H18v16" fill="none" stroke="currentColor" stroke-width="1.8"/>',
      you: '<circle cx="12" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5.5 19.5c1.2-3 3.4-4.5 6.5-4.5s5.3 1.5 6.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[name] + '</svg>';
  }

  function muscleSVG(muscles) {
    const active = new Set();
    (muscles || []).forEach(function (muscle) {
      (MUSCLE_REGIONS[String(muscle).toLowerCase()] || []).forEach(function (region) { active.add(region); });
    });
    const on = 'var(--green)';
    const off = 'var(--fill)';
    const sil = 'var(--track)';
    const skin = 'var(--tertiary)';
    const f = function (region) { return active.has(region) ? on : off; };
    return '<svg viewBox="0 0 220 200" role="img" aria-label="Muscles worked, front and back">' +
      '<g><circle cx="50" cy="14" r="9" fill="' + skin + '"/>' +
      '<rect x="22" y="24" width="56" height="15" rx="7" fill="' + sil + '"/>' +
      '<rect x="33" y="24" width="34" height="66" rx="10" fill="' + sil + '"/>' +
      '<rect x="15" y="30" width="11" height="52" rx="5" fill="' + sil + '" transform="rotate(9 20 56)"/>' +
      '<rect x="74" y="30" width="11" height="52" rx="5" fill="' + sil + '" transform="rotate(-9 80 56)"/>' +
      '<rect x="34" y="86" width="32" height="14" rx="6" fill="' + sil + '"/>' +
      '<rect x="34" y="98" width="14" height="80" rx="7" fill="' + sil + '"/>' +
      '<rect x="52" y="98" width="14" height="80" rx="7" fill="' + sil + '"/>' +
      '<ellipse cx="27" cy="33" rx="8" ry="7" fill="' + f('deltFL') + '"/>' +
      '<ellipse cx="73" cy="33" rx="8" ry="7" fill="' + f('deltFR') + '"/>' +
      '<rect x="35" y="37" width="14" height="8" rx="3" fill="' + f('pecUL') + '"/>' +
      '<rect x="51" y="37" width="14" height="8" rx="3" fill="' + f('pecUR') + '"/>' +
      '<rect x="35" y="46" width="14" height="8" rx="3" fill="' + f('pecLL') + '"/>' +
      '<rect x="51" y="46" width="14" height="8" rx="3" fill="' + f('pecLR') + '"/>' +
      '<ellipse cx="19" cy="47" rx="5" ry="10" fill="' + f('bicL') + '" transform="rotate(9 19 47)"/>' +
      '<ellipse cx="81" cy="47" rx="5" ry="10" fill="' + f('bicR') + '" transform="rotate(-9 81 47)"/>' +
      '<rect x="42" y="57" width="16" height="26" rx="3" fill="' + f('abs') + '"/>' +
      '<rect x="35" y="58" width="6" height="22" rx="3" fill="' + f('oblL') + '"/>' +
      '<rect x="59" y="58" width="6" height="22" rx="3" fill="' + f('oblR') + '"/>' +
      '<ellipse cx="41" cy="122" rx="7" ry="21" fill="' + f('quadL') + '"/>' +
      '<ellipse cx="59" cy="122" rx="7" ry="21" fill="' + f('quadR') + '"/>' +
      '<ellipse cx="41" cy="160" rx="4" ry="12" fill="' + f('calfFL') + '"/>' +
      '<ellipse cx="59" cy="160" rx="4" ry="12" fill="' + f('calfFR') + '"/>' +
      '<text x="50" y="196" text-anchor="middle" font-size="9" fill="var(--secondary)">FRONT</text></g>' +
      '<g transform="translate(120,0)"><circle cx="50" cy="14" r="9" fill="' + skin + '"/>' +
      '<rect x="22" y="24" width="56" height="15" rx="7" fill="' + sil + '"/>' +
      '<rect x="33" y="24" width="34" height="66" rx="10" fill="' + sil + '"/>' +
      '<path d="M35 34 L65 34 L58 50 L50 46 L42 50 Z" fill="' + f('traps') + '"/>' +
      '<ellipse cx="27" cy="33" rx="8" ry="7" fill="' + f('deltBL') + '"/>' +
      '<ellipse cx="73" cy="33" rx="8" ry="7" fill="' + f('deltBR') + '"/>' +
      '<path d="M36 50 L48 50 L46 68 L38 64 Z" fill="' + f('latL') + '"/>' +
      '<path d="M64 50 L52 50 L54 68 L62 64 Z" fill="' + f('latR') + '"/>' +
      '<ellipse cx="19" cy="47" rx="5" ry="10" fill="' + f('triL') + '" transform="rotate(9 19 47)"/>' +
      '<ellipse cx="81" cy="47" rx="5" ry="10" fill="' + f('triR') + '" transform="rotate(-9 81 47)"/>' +
      '<rect x="42" y="66" width="16" height="14" rx="3" fill="' + f('lowerBack') + '"/>' +
      '<rect x="36" y="84" width="28" height="16" rx="8" fill="' + f('glutes') + '"/>' +
      '<ellipse cx="41" cy="124" rx="7" ry="20" fill="' + f('hamL') + '"/>' +
      '<ellipse cx="59" cy="124" rx="7" ry="20" fill="' + f('hamR') + '"/>' +
      '<ellipse cx="41" cy="160" rx="4.5" ry="13" fill="' + f('calfBL') + '"/>' +
      '<ellipse cx="59" cy="160" rx="4.5" ry="13" fill="' + f('calfBR') + '"/>' +
      '<text x="50" y="196" text-anchor="middle" font-size="9" fill="var(--secondary)">BACK</text></g></svg>';
  }

  function trendSVG(values) {
    const geom = L.chartGeometry(values, 320, 120, 18);
    if (!geom) return '';
    const d = geom.map(function (point, index) {
      return (index === 0 ? 'M' : 'L') + point.x + ' ' + point.y;
    }).join(' ');
    const dots = geom.map(function (point) {
      return '<circle cx="' + point.x + '" cy="' + point.y + '" r="3.5"></circle>';
    }).join('');
    return '<svg class="trend" viewBox="0 0 320 120" role="img" aria-label="Progress chart"><path d="' + d + '"></path>' + dots + '</svg>';
  }

  function recentMuscles() {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const names = [];
    state.workouts.forEach(function (workout) {
      if (!workout.date || new Date(workout.date).getTime() < cutoff) return;
      (workout.exercises || []).forEach(function (ex) {
        if (!loggedSetCount(ex)) return;
        const def = Lib.byId[ex.id];
        (def && def.muscles || []).forEach(function (muscle) {
          if (names.indexOf(muscle) === -1) names.push(muscle);
        });
      });
    });
    return names;
  }

  function saveWorkouts() {
    localStorage.setItem('stronglean_workouts', JSON.stringify(state.workouts));
  }

  function saveTemplates() {
    localStorage.setItem('stronglean_templates', JSON.stringify(state.templates));
  }

  function savePlan() {
    localStorage.setItem('stronglean_plan', JSON.stringify(state.plan));
  }

  function saveSchedule() {
    state.schedule = L.normalizeSchedule(state.schedule, state.plan);
    localStorage.setItem('stronglean_schedule', JSON.stringify(state.schedule));
  }

  function saveSeen() {
    localStorage.setItem('stronglean_milestones', JSON.stringify(state.seen));
  }

  function saveStreakMeta() {
    localStorage.setItem('stronglean_streak', JSON.stringify(state.streakMeta));
  }

  function saveProfile() {
    localStorage.setItem('stronglean_profile', JSON.stringify(state.profile));
  }

  function saveFriends() {
    localStorage.setItem('stronglean_friends', JSON.stringify(state.friends));
  }

  function liveStreak() {
    const snap = L.streakSnapshot(state.workouts, state.streakMeta, new Date(), state.schedule);
    if (JSON.stringify(snap.meta) !== JSON.stringify(state.streakMeta)) {
      state.streakMeta = snap.meta;
      saveStreakMeta();
    }
    return snap;
  }

  function myBuddyCard() {
    const snap = liveStreak();
    state.profile = L.normalizeProfile(state.profile, state.plan && state.plan.name);
    return {
      id: state.profile.id,
      name: state.profile.name,
      streak: snap.current,
      best: snap.best,
      sessions: state.workouts.length,
      updated: new Date().toISOString()
    };
  }

  function syncPlan() {
    const result = L.advancePlan(state.plan, state.workouts, new Date(), Lib.library);
    state.plan = result.plan;
    if (result.changed) savePlan();
    state.schedule = L.normalizeSchedule(state.schedule, state.plan);
  }

  function sessionAt(week, slot, area, day) {
    const mode = area || state.area || 'strength';
    const current = Math.min(4, L.blockWeek(state.plan, new Date()));
    return L.buildSession({
      library: availableLibrary(),
      plan: state.plan,
      mode: mode,
      week: week,
      slot: slot,
      day: mode === 'strength' ? day : null,
      workouts: mode === 'strength' ? state.workouts : [],
      avoidIds: week === current ? L.weekIds(state.workouts, state.plan, new Date(), mode) : []
    });
  }

  function todaySuggestion() {
    if (state.area !== 'strength') return null;
    return L.suggestionForDate(state.schedule, state.plan, L.isoDay(new Date()), state.workouts, new Date());
  }

  function nextPlannedSuggestion() {
    const now = new Date();
    const grid = L.monthGrid(now.getFullYear(), now.getMonth(), state.schedule, state.plan, state.workouts, now);
    const todayIso = L.isoDay(now);
    let found = grid.cells.find(function (cell) {
      return !cell.empty && cell.type && (cell.status === 'planned' || cell.status === 'today') && cell.date >= todayIso && cell.status !== 'done';
    });
    if (found) return found;
    /* Peek into next month if this month is done. */
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const nextGrid = L.monthGrid(next.getFullYear(), next.getMonth(), state.schedule, state.plan, state.workouts, now);
    return nextGrid.cells.find(function (cell) {
      return !cell.empty && cell.type && cell.status === 'planned';
    }) || null;
  }

  function currentBuilt() {
    const week = Math.min(4, L.blockWeek(state.plan, new Date()));
    if (state.area === 'strength') {
      const tip = todaySuggestion();
      if (tip && tip.type && tip.status !== 'skip' && tip.status !== 'done') {
        return {
          slot: { slot: 0, doneToday: tip.status === 'done', used: {}, count: state.plan.days },
          week: week,
          built: sessionAt(week, 0, 'strength', tip.type),
          suggestion: tip
        };
      }
      if (tip && (tip.status === 'done' || tip.status === 'skip')) {
        const slot = L.nextSlot(state.workouts, state.plan, new Date(), state.area);
        const next = nextPlannedSuggestion();
        const day = next && next.type ? next.type : null;
        return {
          slot: Object.assign({}, slot, { doneToday: tip.status === 'done' }),
          week: week,
          built: sessionAt(week, slot.slot, state.area, day),
          suggestion: next
        };
      }
    }
    const slot = L.nextSlot(state.workouts, state.plan, new Date(), state.area);
    return { slot: slot, week: week, built: sessionAt(week, slot.slot, state.area), suggestion: null };
  }

  function areaCount() {
    return state.area === 'strength' ? state.plan.days : 3;
  }

  function saveActive() {
    if (!state.session) {
      localStorage.removeItem('gymActiveState');
      return;
    }
    localStorage.setItem('gymActiveState', JSON.stringify({
      currentWorkout: state.session,
      currentDayType: state.dayType,
      workoutStartTime: state.startTime,
      sessionExercises: state.sessionExercises,
      timerRemaining: state.rest ? state.rest.remaining : 0,
      timerPaused: state.rest ? !!state.rest.paused : false,
      restEndsAt: state.rest ? state.rest.endsAt : null,
      restName: state.rest ? state.rest.name : '',
      restTotal: state.rest ? state.rest.total : 0,
      activeSection: state.section,
      openId: state.openId,
      sessionPhase: state.sessionPhase
    }));
  }

  function load() {
    const unit = localStorage.getItem('stronglean_unit');
    state.unit = unit === 'lbs' ? 'lbs' : 'kg';
    const weight = parseFloat(localStorage.getItem('user_weight'));
    state.weight = Number.isFinite(weight) ? weight : 65;
    state.notifications = localStorage.getItem('gymNotifications') !== 'false';
    const workouts = readJSON('stronglean_workouts', []);
    state.workouts = Array.isArray(workouts) ? workouts : [];
    const templates = readJSON('stronglean_templates', []);
    state.templates = Array.isArray(templates) ? templates : [];
    const storedPlan = readJSON('stronglean_plan', null);
    state.plan = L.normalizePlan(storedPlan, new Date());
    if (!storedPlan) savePlan();
    const storedSchedule = readJSON('stronglean_schedule', null);
    state.schedule = L.normalizeSchedule(storedSchedule, state.plan);
    if (!storedSchedule) saveSchedule();
    const nowCal = new Date();
    state.calendarCursor = { year: nowCal.getFullYear(), month: nowCal.getMonth() };
    state.streakMeta = L.normalizeStreakMeta(readJSON('stronglean_streak', null));
    state.streakMeta = L.reconcileStreakMeta(state.workouts, state.streakMeta, new Date(), state.schedule);
    saveStreakMeta();
    state.profile = L.normalizeProfile(readJSON('stronglean_profile', null), state.plan && state.plan.name);
    saveProfile();
    state.friends = L.normalizeFriends(readJSON('stronglean_friends', []));
    const storedSeen = readJSON('stronglean_milestones', null);
    if (storedSeen == null) {
      state.seen = L.milestoneBoard(state.workouts, new Date(), state.streakMeta, state.schedule).filter(function (item) { return item.earned; }).map(function (item) { return item.id; });
      localStorage.setItem('stronglean_milestones', JSON.stringify(state.seen));
    } else {
      state.seen = Array.isArray(storedSeen) ? storedSeen : [];
    }
    const saved = readJSON('gymActiveState', null);
    if (saved && saved.currentWorkout) {
      state.session = saved.currentWorkout;
      state.dayType = saved.currentDayType;
      state.startTime = saved.workoutStartTime || saved.currentWorkout.startTime || Date.now();
      state.openId = saved.openId;
      state.sessionPhase = saved.sessionPhase === 'warmup' || (saved.currentWorkout && saved.currentWorkout.sessionPhase === 'warmup')
        ? 'warmup'
        : 'main';
      state.sessionExercises = L.resolveSessionExercises({
        dayType: state.dayType,
        workout: state.session,
        programs: Lib.programs,
        templates: state.templates,
        sessionExercises: saved.sessionExercises
      });
      if (!state.sessionExercises.length) {
        const overrides = state.session && state.session.overrides;
        state.sessionExercises = (state.session.exercises || []).map(function (log) {
          const known = Lib.byId[log.id];
          let copy;
          if (known) {
            copy = L.clone(known);
            copy.phase = log.phase || 'main';
            if (log.name) copy.name = log.name;
            if (log.muscles) copy.muscles = log.muscles;
          } else {
            copy = {
              id: log.id,
              name: log.name || 'Exercise',
              muscles: log.muscles || [],
              sets: log.customSets || 3,
              reps: '8-12',
              rest: 90,
              description: '',
              cue: '',
              alternatives: [],
              phase: log.phase || 'main'
            };
          }
          const override = overrides && (overrides[log.id] || overrides[String(log.id)]);
          return override ? L.applyExerciseOverride(copy, override) : copy;
        });
      } else {
        const phaseById = {};
        (state.session.exercises || []).forEach(function (log) {
          if (log && log.phase) phaseById[String(log.id)] = log.phase;
        });
        (saved.sessionExercises || []).forEach(function (ex) {
          if (ex && ex.phase) phaseById[String(ex.id)] = ex.phase;
        });
        state.sessionExercises.forEach(function (ex) {
          if (!ex.phase) ex.phase = phaseById[String(ex.id)] || 'main';
        });
      }
      if (!hasWarmupExercises()) state.sessionPhase = 'main';
      else if (state.sessionPhase === 'warmup' && warmupComplete()) state.sessionPhase = 'main';
      if (state.session) state.session.sessionPhase = state.sessionPhase;
      if (saved.restEndsAt && saved.timerRemaining > 0) {
        if (saved.timerPaused) {
          state.rest = {
            total: saved.restTotal || saved.timerRemaining,
            remaining: saved.timerRemaining,
            paused: true,
            name: saved.restName || 'Rest',
            endsAt: null
          };
        } else if (saved.restEndsAt > Date.now()) {
          state.rest = {
            total: saved.restTotal || saved.timerRemaining,
            remaining: Math.ceil((saved.restEndsAt - Date.now()) / 1000),
            paused: false,
            name: saved.restName || 'Rest',
            endsAt: saved.restEndsAt
          };
        }
      }
      const sectionMap = { dashboard: 'today', workout: 'train', tips: 'you', today: 'today', train: 'train', history: 'history', library: 'library', you: 'you' };
      state.section = sectionMap[saved.activeSection] || 'train';
    }
  }

  function syncViewportChrome() {
    const vv = window.visualViewport;
    const layoutH = window.innerHeight || document.documentElement.clientHeight || 0;
    let kb = 0;
    if (vv) {
      kb = Math.max(0, Math.round(layoutH - vv.height - vv.offsetTop));
    }
    document.documentElement.style.setProperty('--kb', kb + 'px');
    document.body.classList.toggle('kb-open', kb > 80);
  }

  function toast(message) {
    syncViewportChrome();
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }

  let lastHapticAt = 0;

  function playHapticTick() {
    try {
      unlockAudio();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 180;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch (err) {}
  }

  function haptic(pattern, opts) {
    const force = opts && opts.force;
    const now = Date.now();
    if (!force && now - lastHapticAt < 45) return;
    lastHapticAt = now;
    let vibrated = false;
    try {
      if (navigator.vibrate) {
        vibrated = !!navigator.vibrate(pattern == null ? 18 : pattern);
      }
    } catch (err) {}
    /* iOS and many desktops have no Vibration API — soft tick still signals the drag. */
    if (!vibrated || (opts && opts.tick)) playHapticTick();
  }

  function syncSessionExerciseOrder() {
    if (!state.session || !Array.isArray(state.session.exercises)) return;
    const byId = {};
    state.session.exercises.forEach(function (log) { byId[String(log.id)] = log; });
    const ordered = state.sessionExercises.map(function (ex) {
      return byId[String(ex.id)] || { id: ex.id, name: ex.name, phase: ex.phase, completedSets: [] };
    });
    state.session.exercises.forEach(function (log) {
      if (!state.sessionExercises.some(function (ex) { return sameId(ex.id, log.id); })) ordered.push(log);
    });
    state.session.exercises = ordered;
  }

  function reorderSessionExercise(from, to) {
    if (!state.sessionExercises || from === to) return false;
    if (from < 0 || to < 0 || from >= state.sessionExercises.length || to >= state.sessionExercises.length) return false;
    const moved = state.sessionExercises.splice(from, 1)[0];
    state.sessionExercises.splice(to, 0, moved);
    syncSessionExerciseOrder();
    saveActive();
    return true;
  }

  function clearExDragMarks() {
    document.querySelectorAll('.ex.dragging, .ex.drag-over-before, .ex.drag-over-after').forEach(function (node) {
      node.classList.remove('dragging', 'drag-over-before', 'drag-over-after');
      node.style.transform = '';
      node.style.zIndex = '';
      node.style.pointerEvents = '';
      node.style.transition = '';
    });
  }

  function paintExDragCard(card, dy) {
    if (!card) return;
    card.classList.add('dragging');
    card.style.zIndex = '6';
    card.style.pointerEvents = 'none';
    card.style.transition = 'none';
    card.style.transform = 'translateY(' + (dy || 0) + 'px) scale(1.02)';
  }

  function attachExDragCard(card, pointerId, clientY) {
    if (!exDrag || !card) return;
    exDrag.card = card;
    exDrag.startY = clientY;
    paintExDragCard(card, 0);
    try { card.setPointerCapture(pointerId); } catch (err) {}
  }

  /* While dragging, move the item in the list so neighbors slide into place. */
  function liveReorderTo(insertAt, clientY) {
    if (!exDrag || !exDrag.active) return;
    if (insertAt === exDrag.from) return;
    if (!reorderSessionExercise(exDrag.from, insertAt)) return;
    haptic(12, { tick: true });
    const dragId = exDrag.dragId;
    const pointerId = exDrag.pointerId;
    const startX = exDrag.startX;
    const originIndex = exDrag.originIndex;
    exDrag.reordering = true;
    render({ keepScroll: true });
    const card = document.querySelector('article.ex[data-ex-index="' + insertAt + '"]');
    exDrag = {
      from: insertAt,
      to: insertAt,
      originIndex: originIndex,
      moved: insertAt !== originIndex,
      active: true,
      pointerId: pointerId,
      startX: startX,
      startY: clientY,
      card: card,
      dragId: dragId,
      timer: null,
      reordering: false
    };
    document.body.classList.add('ex-dragging');
    attachExDragCard(card, pointerId, clientY);
  }

  function endExDrag(commit) {
    if (!exDrag) return;
    if (exDrag.timer) clearTimeout(exDrag.timer);
    const active = exDrag.active;
    const moved = !!exDrag.moved || (exDrag.originIndex != null && exDrag.from !== exDrag.originIndex);
    const card = exDrag.card;
    exDrag = null;
    document.body.classList.remove('ex-dragging');
    if (card) {
      card.style.transform = '';
      card.style.zIndex = '';
      card.style.pointerEvents = '';
      card.style.transition = '';
    }
    clearExDragMarks();
    if (active) suppressExToggle = true;
    if (commit && active && moved) {
      haptic([12, 28, 22], { force: true, tick: true });
      render({ keepScroll: true });
      toast('Order updated');
    } else if (active) {
      haptic(10, { force: true });
      if (card) card.classList.remove('dragging');
    }
  }

  function startExDrag(index, card, pointerId) {
    if (!card || !exDrag || exDrag.active) return;
    const dragId = card.id && card.id.indexOf('ex-') === 0 ? card.id.slice(3) : String(state.sessionExercises[index] && state.sessionExercises[index].id);
    exDrag.active = true;
    exDrag.pointerId = pointerId;
    exDrag.card = card;
    exDrag.dragId = dragId;
    exDrag.originIndex = index;
    exDrag.from = index;
    exDrag.to = index;
    exDrag.moved = false;
    document.body.classList.add('ex-dragging');
    paintExDragCard(card, 0);
    haptic([14, 36, 18], { force: true, tick: true });
    try { card.setPointerCapture(pointerId); } catch (err) {}
  }

  function updateExDragTarget(clientY) {
    if (!exDrag || !exDrag.active || exDrag.reordering) return;
    const cards = Array.prototype.slice.call(document.querySelectorAll('article.ex[data-ex-index]'));
    let newIndex = exDrag.from;
    cards.forEach(function (card) {
      if (card === exDrag.card) return;
      const idx = Number(card.getAttribute('data-ex-index'));
      if (!Number.isFinite(idx)) return;
      const rect = card.getBoundingClientRect();
      const mid = rect.top + rect.height / 2;
      if (idx > exDrag.from && clientY >= mid) newIndex = idx;
      if (idx < exDrag.from && clientY <= mid) newIndex = idx;
    });
    newIndex = Math.max(0, Math.min(state.sessionExercises.length - 1, newIndex));
    if (newIndex !== exDrag.from) liveReorderTo(newIndex, clientY);
  }

  function themePreference() {
    const stored = localStorage.getItem('theme');
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
    return 'light';
  }

  function isDarkTheme() {
    const pref = themePreference();
    if (pref === 'dark') return true;
    if (pref === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function paintThemeColor() {
    const meta = document.getElementById('theme-color');
    if (meta) meta.setAttribute('content', isDarkTheme() ? '#221c19' : '#fff8f3');
  }

  function syncThemeClass() {
    document.documentElement.classList.remove('light', 'dark');
    const pref = themePreference();
    if (pref === 'light') document.documentElement.classList.add('light');
    else if (pref === 'dark') document.documentElement.classList.add('dark');
  }

  function applyTheme(mode) {
    if (mode === 'system') localStorage.setItem('theme', 'system');
    else if (mode === 'light' || mode === 'dark') localStorage.setItem('theme', mode);
    syncThemeClass();
    paintThemeColor();
    if (state.section === 'you' && !state.sheet && !state.template) render({ keepScroll: true });
  }

  function unlockAudio() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) {}
  }

  function playBeep() {
    try {
      unlockAudio();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      [523.25, 659.25].forEach(function (freq, index) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = now + index * 0.18;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.2, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.5);
      });
    } catch (e) {}
  }

  let fireworkFrame = 0;

  function stopFireworks() {
    if (fireworkFrame) cancelAnimationFrame(fireworkFrame);
    fireworkFrame = 0;
    const canvas = document.getElementById('fireworks');
    if (canvas) canvas.remove();
  }

  function startFireworks() {
    stopFireworks();
    if (!state.sheet || state.sheet.type !== 'cheers') return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.createElement('canvas');
    canvas.id = 'fireworks';
    canvas.className = 'fireworks';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const colors = ['#e76f51', '#2f9e96', '#e0913a', '#f4d35e', '#ffffff'];
    const bursts = [];
    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    function burst(x, y) {
      for (let i = 0; i < 42; i += 1) {
        const angle = (Math.PI * 2 * i) / 42;
        const speed = 2.2 + Math.random() * 3.6;
        bursts.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          life: 1,
          size: 3.2 + Math.random() * 2.4,
          color: colors[i % colors.length]
        });
      }
    }
    resize();
    burst(canvas.width * 0.22, canvas.height * 0.24);
    burst(canvas.width * 0.78, canvas.height * 0.18);
    burst(canvas.width * 0.5, canvas.height * 0.14);
    setTimeout(function () {
      if (document.getElementById('fireworks')) burst(canvas.width * 0.36, canvas.height * 0.2);
    }, 420);
    setTimeout(function () {
      if (document.getElementById('fireworks')) burst(canvas.width * 0.66, canvas.height * 0.26);
    }, 780);
    const started = Date.now();
    function tick() {
      if (!document.getElementById('fireworks')) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = bursts.length - 1; i >= 0; i -= 1) {
        const p = bursts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.045;
        p.life -= 0.008;
        if (p.life <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (Date.now() - started < 3200 && bursts.length) fireworkFrame = requestAnimationFrame(tick);
      else stopFireworks();
    }
    fireworkFrame = requestAnimationFrame(tick);
  }

  function render(options) {
    syncPlan();
    const opts = options || {};
    const keep = !!opts.keepScroll;
    const y = keep ? window.scrollY : 0;
    const setup = state.section === 'setup' || !state.plan.onboarded || needsEquipmentAnswer();
    view.innerHTML = setup ? renderSetup() : (pages[state.section] ? pages[state.section]() : pages.today());
    view.classList.remove('view-enter');
    if (!keep) {
      void view.offsetWidth;
      view.classList.add('view-enter');
      window.scrollTo(0, 0);
    } else {
      window.scrollTo(0, y);
    }
    if (state.scrollToId) {
      const target = document.getElementById('ex-' + state.scrollToId);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      state.scrollToId = null;
    }
    renderChrome();
    ensureElapsed();
    document.body.classList.remove('area-strength', 'area-mobility', 'area-cardio');
    document.body.classList.add('area-' + (state.area || 'strength'));
    startFireworks();
  }

  function renderDrawer() {
    const root = document.getElementById('drawer');
    /* Side drawer: Friends lives here as a dedicated section, not buried in sheets. */
    if (!state.menu) {
      root.innerHTML = '';
      return;
    }
    const friendRows = state.friends.length
      ? state.friends.slice(0, 5).map(function (friend) {
        return '<button type="button" class="menu-row drawer-friend" data-action="open-friends">' +
          '<span class="drawer-friend-mark" aria-hidden="true">' + esc((friend.name || '?').slice(0, 1).toUpperCase()) + '</span>' +
          '<span class="choice-copy"><strong>' + esc(friend.name) + '</strong><small>' + friend.streak + '-session streak · best ' + friend.best + '</small></span>' +
          '</button>';
      }).join('')
      : '<p class="drawer-empty">Nobody on your list yet. Invite someone with a share code.</p>';
    root.innerHTML = '<div class="drawer-backdrop" data-action="close-menu"></div><aside class="drawer" role="dialog" aria-label="Menu">' +
      '<p class="brand">StrongLean</p>' +
      '<p class="drawer-section">Friends</p>' +
      '<div class="drawer-friends">' + friendRows + '</div>' +
      '<button type="button" class="menu-row drawer-friends-cta" data-action="open-friends"><strong>' +
      (state.friends.length ? 'Invite or manage' : 'Add friends') +
      '</strong><small>' + (state.friends.length ? state.friends.length + ' friend' + (state.friends.length === 1 ? '' : 's') : 'Copy your code · paste theirs') + '</small></button>' +
      '<p class="drawer-section">More</p>' +
      '<button type="button" class="menu-row" data-action="open-streak"><strong>Streak</strong><small>Shields and this week</small></button>' +
      '<button type="button" class="menu-row" data-action="open-schedule"><strong>Training days</strong><small>' + esc(weekdaySummary()) + '</small></button>' +
      '<button type="button" class="menu-row" data-action="edit-setup"><strong>Your details</strong><small>Goal, routine, and equipment</small></button>' +
      '<button type="button" class="menu-row" data-action="nav" data-section="you"><strong>Settings</strong><small>Units, theme, backup</small></button>' +
      '</aside>';
  }

  function renderChrome() {
    renderTabs();
    renderRest(false);
    renderOverlay();
    renderDrawer();
    renderDialog();
    document.body.classList.toggle('resting', !!(state.rest && state.rest.remaining > 0));
    if (state.rest && state.rest.remaining > 0) ensureRestTicker();
  }

  /* Nested plan stack tabs highlight the owning root (today or train), not a fake peer. */
  function stackTab() {
    if (state.section === 'preview') {
      const from = state.preview && state.preview.from;
      if (from === 'train') return 'train';
      return 'today';
    }
    if (state.section === 'plan' || state.section === 'week') return 'today';
    return state.section;
  }

  function renderTabs() {
    const bar = document.getElementById('tabbar');
    if (state.section === 'setup' || !state.plan.onboarded || needsEquipmentAnswer()) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }
    bar.hidden = false;
    const tabs = [
      ['today', 'Today', 'today'],
      ['train', 'Train', 'train'],
      ['history', 'History', 'history'],
      ['library', 'Library', 'library'],
      ['you', 'You', 'you']
    ];
    const shown = stackTab();
    document.getElementById('tabbar').innerHTML = tabs.map(function (tab) {
      const current = shown === tab[0] ? ' aria-current="page"' : '';
      const dot = tab[0] === 'train' && state.session ? '<i class="dot"></i>' : '';
      return '<button type="button" data-action="nav" data-section="' + tab[0] + '"' + current + '>' +
        icon(tab[2]) + dot + '<span>' + tab[1] + '</span></button>';
    }).join('');
  }

  const pages = {
    today: renderToday,
    plan: renderPlan,
    week: renderWeek,
    preview: renderPreview,
    train: renderTrain,
    history: renderHistory,
    library: renderLibrary,
    you: renderYou
  };

  function menuButton() {
    return '<button class="menu-btn" data-action="open-menu" aria-label="More">⋯</button>';
  }

  /* Plan → week → preview stack: Back alone on the left (no menu), one level at a time. */
  function backBar(label) {
    return '<div class="nav-bar"><button class="back-btn" data-action="back" aria-label="Go back"><span aria-hidden="true">←</span> ' + esc(label || 'Back') + '</button></div>';
  }

  function areaTitle() {
    if (state.area === 'mobility') return 'Mobility';
    if (state.area === 'cardio') return 'Cardio';
    return 'Lift';
  }

  /* Always-visible mode switch — Hevy/Strong pattern: don’t hide Lift/Mobility/Cardio in a drawer. */
  function areaSwitch() {
    const modes = [
      ['strength', 'Lift'],
      ['mobility', 'Mobility'],
      ['cardio', 'Cardio']
    ];
    return '<div class="area-switch" role="tablist" aria-label="Training mode">' + modes.map(function (item) {
      const on = state.area === item[0];
      return '<button type="button" role="tab" class="area-tab" data-action="set-area" data-area="' + item[0] + '" aria-selected="' + (on ? 'true' : 'false') + '">' + esc(item[1]) + '</button>';
    }).join('') + '</div>';
  }

  function pageChrome(options) {
    options = options || {};
    if (options.back) return backBar(options.backLabel);
    const more = options.more === false ? '' : menuButton();
    return '<div class="page-chrome">' +
      '<div class="page-chrome-row">' +
      '<p class="brand-inline">StrongLean</p>' +
      more +
      '</div>' +
      (options.switcher !== false ? areaSwitch() : '') +
      '</div>';
  }

  /* Single back path for UI Back + Android/browser Back. Returns true if handled in-app. */
  function goBack() {
    if (state.dialog) {
      state.dialog = null;
      renderDialog();
      return true;
    }
    if (state.menu) {
      state.menu = false;
      renderDrawer();
      return true;
    }
    if (state.sheet) {
      closeSheet();
      return true;
    }
    if (state.template) {
      if (state.template.page === 'pick') {
        state.template.page = 'edit';
        renderOverlay();
        return true;
      }
      const nameInput = document.getElementById('draft-name');
      if (nameInput && state.draft) state.draft.name = nameInput.value;
      state.template = null;
      state.draft = null;
      renderOverlay();
      return true;
    }
    if (state.session && state.section === 'train') {
      toast('Finish or discard the workout to leave.');
      return true;
    }
    if (state.section === 'preview') {
      const from = state.preview && state.preview.from;
      state.preview = null;
      state.section = (from === 'week' || from === 'train' || from === 'today') ? from : 'today';
      render();
      return true;
    }
    if (state.section === 'week') {
      state.section = 'plan';
      render();
      return true;
    }
    if (state.section === 'plan' || state.section === 'setup') {
      state.section = 'today';
      state.setup = null;
      render();
      return true;
    }
    if (state.section !== 'today') {
      state.section = 'today';
      state.preview = null;
      render();
      return true;
    }
    return false;
  }

  function armHardwareBack() {
    try {
      if (!history.state || !history.state.stronglean) {
        history.replaceState({ stronglean: 'root' }, '');
      }
      history.pushState({ stronglean: 'trap' }, '');
    } catch (err) {}
  }

  function renderSetup() {
    const draft = state.setup || {
      name: state.plan.name || '',
      goal: state.plan.goal || 'strength',
      split: state.plan.split || 'upper-lower',
      days: state.plan.days || 4,
      equipment: state.plan.gearChosen ? L.normalizeGear(state.plan.equipment, false) : []
    };
    if (!Array.isArray(draft.equipment)) draft.equipment = L.normalizeGear(draft.equipment, false);
    state.setup = draft;
    const goalBtn = function (value, label, detail) {
      return '<button class="choice" data-action="set-setup" data-field="goal" data-value="' + value + '" aria-pressed="' + (draft.goal === value ? 'true' : 'false') + '"><strong>' + label + '</strong><small>' + detail + '</small></button>';
    };
    const splitBtn = function (value, label, detail) {
      return '<button class="choice" data-action="set-setup" data-field="split" data-value="' + value + '" aria-pressed="' + (draft.split === value ? 'true' : 'false') + '"><strong>' + label + '</strong><small>' + detail + '</small></button>';
    };
    const equipBtn = function (value, label) {
      const on = draft.equipment.indexOf(value) >= 0;
      return '<button type="button" class="gear-pill" data-action="set-setup" data-field="equipment" data-value="' + value + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + label + '</button>';
    };
    const asking = !state.plan.onboarded || needsEquipmentAnswer();
    return '<section class="page setup-page">' +
      (state.plan.onboarded && state.plan.gearChosen ? backBar('You') : '<p class="brand">Train local</p>') +
      '<h1 class="brand-hero">StrongLean</h1>' +
      '<p class="lede">' + (asking ? 'What equipment do you have? Select every option you can use. Workouts only use what you select.' : 'Update your goal, routine, and equipment. Everything stays on this device.') + '</p>' +
      (state.plan.onboarded && state.plan.gearChosen ? '<h2 class="setup-sub">Your training</h2>' : '<h2 class="setup-sub">Get set</h2>') +
      '<label class="field" style="margin-top:18px;border-radius:12px"><span class="label">Name</span><input id="setup-name" value="' + esc(draft.name) + '" placeholder="Optional"></label>' +
      '<div class="section-label">Equipment</div><p class="gear-hint">Select all that apply</p><div class="gear-pills" role="group" aria-label="Equipment" aria-multiselectable="true">' +
      equipBtn('bodyweight', 'Bodyweight') +
      equipBtn('chair', 'Chair or table') +
      equipBtn('dumbbells', 'Dumbbells') +
      equipBtn('kettlebell', 'Kettlebell') +
      equipBtn('bench', 'Bench') +
      equipBtn('bar', 'Pull-up bar') +
      equipBtn('dip', 'Dip bars') +
      equipBtn('bands', 'Bands') +
      equipBtn('gym', 'Full gym') +
      '</div>' +
      '<div class="section-label">Goal</div><div class="choice-list">' +
      goalBtn('strength', 'Get stronger', 'Heavier sets, longer rest') +
      goalBtn('muscle', 'Build muscle', 'More work in the 8–12 range') +
      goalBtn('mixed', 'Stay athletic', 'A bit of both') +
      '</div>' +
      '<div class="section-label">Strength routine</div><div class="choice-list">' +
      splitBtn('upper-lower', 'Upper / Lower', 'Upper body days and lower body days') +
      splitBtn('push-pull', 'Push / Pull', 'Push, pull, and a leg day') +
      splitBtn('full', 'Full body', 'A bit of everything each day') +
      '</div>' +
      '<div class="section-label">Days each week</div><div class="segmented" style="max-width:220px">' +
      seg('set-setup', '3', '3 days', draft.days === 3) + seg('set-setup', '4', '4 days', draft.days === 4) +
      '</div>' +
      '<button class="btn btn-primary" style="margin-top:22px" data-action="save-setup">' + (state.plan.onboarded && state.plan.gearChosen ? 'Save' : 'Continue') + '</button></section>';
  }

  function greeting() {
    const hour = new Date().getHours();
    const part = hour < 12 ? 'Good morning' : (hour < 17 ? 'Good afternoon' : 'Good evening');
    return state.plan.name ? part + ', ' + state.plan.name : part;
  }

  function cheerLine(view) {
    if (state.session) return 'Pick up where you left off.';
    if (view.slot.doneToday) return 'Done for today. Next session is ready when you are.';
    if (state.area === 'mobility') return 'Slow is the point. Keep it easy.';
    if (state.area === 'cardio') return 'Easy pace. You should still be able to talk.';
    const snap = liveStreak();
    if (snap.atRisk && snap.current >= 1) return 'Train today to keep your ' + snap.current + '-session streak.';
    if (snap.restToday && snap.current >= 1) return 'Rest day. Your ' + snap.current + '-session streak stays put.';
    if (snap.current >= 3) return 'Keep it up. ' + snap.current + ' planned sessions in a row.';
    if (view.built.week === 3) return 'Heavy week. You have got this.';
    if (view.built.week === 4) return 'Lighter sets this week. You earned them.';
    if (!state.workouts.length) return 'One session is a real start.';
    return 'Show up. The numbers can follow.';
  }

  function streakRail() {
    const snap = liveStreak();
    const week = snap.week.map(function (day) {
      const cls = ['streak-day'];
      if (day.trained) cls.push('on');
      if (day.shielded) cls.push('shielded');
      if (day.rest) cls.push('rest');
      if (day.today) cls.push('today');
      if (day.future) cls.push('future');
      return '<span class="' + cls.join(' ') + '" title="' + esc(day.label) + '"><i></i><small>' + esc(day.label) + '</small></span>';
    }).join('');
    const shields = snap.freezes
      ? '<span class="streak-shields">' + snap.freezes + ' shield' + (snap.freezes === 1 ? '' : 's') + '</span>'
      : '';
    const risk = snap.atRisk ? '<span class="streak-risk">At risk</span>' : '';
    const rest = snap.restToday && !snap.atRisk ? '<span class="streak-shields">Rest day</span>' : '';
    return '<button type="button" class="streak-rail" data-action="open-streak">' +
      '<div class="streak-rail-top"><strong>' + snap.current + '</strong><span>training streak' + (snap.best > snap.current ? ' · best ' + snap.best : '') + '</span>' + risk + rest + shields + '</div>' +
      '<div class="streak-week" aria-hidden="true">' + week + '</div>' +
      '</button>';
  }

  function progressCard(force) {
    if ((!force && state.area !== 'strength') || !state.plan) return '';
    const report = L.progressReport(state.workouts, state.plan, new Date());
    const rows = report.sections.map(function (row) {
      const action = row.ready
        ? '<button type="button" class="btn btn-secondary" data-action="rotate-section" data-part="' + esc(row.id) + '">Switch ' + esc(row.title) + '</button>'
        : '';
      return '<article class="progress-section' + (row.ready ? ' ready' : '') + '"><div><strong>' + esc(row.title) + '</strong><small>' + esc(row.line) + '</small></div>' + action + '</article>';
    }).join('');
    return '<div class="section-label" style="margin-top:18px">Progress</div>' +
      '<div class="progress-card"><p class="progress-headline">' + esc(report.headline) + '</p>' + rows + '</div>';
  }

  function weekDots(week) {
    return '<div class="week-dots" aria-hidden="true">' + [1, 2, 3, 4].map(function (n) {
      const cls = n < week ? ' done' : (n === week ? ' on' : '');
      return '<i class="' + cls + '"></i>';
    }).join('') + '</div>';
  }

  function sessionMeta(built) {
    const bits = [];
    if (built.focus) bits.push(built.focus);
    bits.push(built.exercises.length + ' ' + (built.exercises.length === 1 ? 'piece' : 'exercises'));
    if (state.plan && state.plan.equipment) bits.push(L.equipmentLabel(state.plan.equipment));
    return bits.join(' · ');
  }

  function sessionRowDetail(built, status) {
    const bits = [];
    if (status) bits.push(status);
    if (built.focus) bits.push(built.focus);
    else bits.push(built.exercises.length + ' exercises');
    return bits.join(' · ');
  }

  function calendarMonthLabel(year, month) {
    return new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }

  function calendarModeDots(modes) {
    if (!modes || !modes.length) return '';
    return '<span class="cal-dots" aria-hidden="true">' + modes.map(function (mode) {
      return '<i class="cal-dot mode-' + esc(mode) + '" title="' + esc(L.modeDayLabel(mode)) + '"></i>';
    }).join('') + '</span>';
  }

  const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function modeDaysOf() {
    const ready = L.normalizeSchedule(state.schedule, state.plan);
    return ready.modeDays || { strength: ready.weekdays || [], mobility: [], cardio: [] };
  }

  function formatDayList(days) {
    if (!days || !days.length) return 'None';
    return days.map(function (d) { return WEEKDAY_NAMES[d]; }).join(' · ');
  }

  function weekdaySummary() {
    const md = modeDaysOf();
    return 'Lift ' + formatDayList(md.strength);
  }

  function modeWeekRow(mode, days) {
    return '<div class="mode-week-row" role="group" aria-label="' + esc(mode) + ' days">' +
      WEEKDAY_SHORT.map(function (label, index) {
        const on = (days || []).indexOf(index) >= 0;
        return '<button type="button" class="mode-day' + (on ? ' on mode-' + mode : '') + '" data-action="schedule-toggle-mode-day" data-mode="' + mode + '" data-day="' + index + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          '<span>' + label + '</span></button>';
      }).join('') +
      '</div>';
  }

  function modeQuickFills(mode) {
    const fills = mode === 'strength'
      ? [{ id: 'mwf', label: 'MWF' }, { id: 'mtthf', label: '4 days' }, { id: 'weekdays', label: 'Weekdays' }]
      : [{ id: 'tue_thu', label: 'Tu/Th' }, { id: 'mwf', label: 'MWF' }, { id: 'sat_sun', label: 'Weekend' }, { id: 'none', label: 'Clear' }];
    return '<div class="mode-quick">' + fills.map(function (item) {
      return '<button type="button" class="mode-quick-btn" data-action="schedule-mode-preset" data-mode="' + mode + '" data-preset="' + item.id + '">' + esc(item.label) + '</button>';
    }).join('') + '</div>';
  }

  /* Compact week strip on Today — full month lives once on History (global). */
  function renderWeekStrip() {
    const md = modeDaysOf();
    const rows = [
      ['strength', 'Lift', md.strength],
      ['mobility', 'Mobility', md.mobility],
      ['cardio', 'Cardio', md.cardio]
    ].map(function (row) {
      const dots = WEEKDAY_LETTERS.map(function (letter, index) {
        const on = (row[2] || []).indexOf(index) >= 0;
        return '<i class="week-dot' + (on ? ' on mode-' + row[0] : '') + '" title="' + letter + '"></i>';
      }).join('');
      return '<div class="week-mode-line"><span class="week-mode-label">' + esc(row[1]) + '</span><span class="week-dots">' + dots + '</span></div>';
    }).join('');
    return '<div class="section-label">This week</div>' +
      '<button type="button" class="week-strip" data-action="open-schedule">' +
      '<div class="week-mode-stack">' + rows + '</div>' +
      '<span class="chevron">›</span></button>';
  }

  function renderCalendar(options) {
    options = options || {};
    const cursor = state.calendarCursor || { year: new Date().getFullYear(), month: new Date().getMonth() };
    const grid = L.monthGrid(cursor.year, cursor.month, state.schedule, state.plan, state.workouts, new Date());
    const heads = WEEKDAY_LETTERS.map(function (d) {
      return '<span class="cal-head">' + d + '</span>';
    }).join('');
    const cells = grid.cells.map(function (cell) {
      if (cell.empty) return '<span class="cal-cell is-empty"></span>';
      const classes = ['cal-cell'];
      if (cell.isToday) classes.push('is-today');
      if (cell.status === 'done') classes.push('is-done');
      else if (cell.hasLog) classes.push('is-logged');
      if (cell.status === 'planned' || cell.status === 'today') classes.push('is-planned');
      if (cell.status === 'skip') classes.push('is-skip');
      if (cell.status === 'missed') classes.push('is-missed');
      if (cell.tweaked) classes.push('is-tweaked');
      const mark = cell.short ? '<em>' + esc(cell.short) + '</em>' : '<em class="cal-blank">&nbsp;</em>';
      const dots = calendarModeDots(cell.markModes && cell.markModes.length ? cell.markModes : cell.loggedModes);
      return '<button type="button" class="' + classes.join(' ') + '" data-action="cal-day" data-date="' + esc(cell.date) + '"><strong>' + cell.day + '</strong>' + mark + dots + '</button>';
    }).join('');
    const hint = 'Tap a day to track Lift · Mobility · Cardio';
    return (options.hideLabel ? '' : '<div class="section-label">Calendar</div>') +
      '<div class="cal-card">' +
      '<div class="cal-nav">' +
      '<button type="button" class="text-btn" data-action="cal-prev" aria-label="Previous month">‹</button>' +
      '<strong>' + esc(calendarMonthLabel(cursor.year, cursor.month)) + '</strong>' +
      '<button type="button" class="text-btn" data-action="cal-next" aria-label="Next month">›</button>' +
      '</div>' +
      '<p class="cal-hint">' + esc(hint) + '</p>' +
      '<div class="cal-grid">' + heads + cells + '</div>' +
      '<button type="button" class="btn btn-quiet cal-edit-days" data-action="open-schedule">Choose training days</button>' +
      '</div>';
  }

  function renderToday() {
    const view = currentBuilt();
    const built = view.built;
    const snap = liveStreak();
    const tip = view.suggestion;
    const doneToday = tip && tip.status === 'done';
    let start;
    if (state.session) {
      start = '<button class="btn btn-primary" data-action="nav" data-section="train">Resume</button>';
    } else if (state.area === 'strength' && tip && tip.status === 'skip') {
      start = '<button class="btn btn-primary" data-action="start" data-type="plan">Train anyway</button>';
    } else if (doneToday || view.slot.doneToday) {
      start = '<button class="btn btn-primary" data-action="start" data-type="plan">Start next</button>';
    } else {
      start = '<button class="btn btn-primary" data-action="start" data-type="plan">Start</button>';
    }
    /* This block opens the 4-week plan — keep it out of the calendar so day count matches plan.days. */
    const planEntry = state.area === 'strength'
      ? '<div class="section-label" style="margin-top:18px">Plan</div><button class="plan-entry" data-action="open-plan"><span class="choice-copy"><strong>This block</strong><small>' + esc(L.splitLabel(state.plan.split)) + ' · ' + esc(L.goalLabel(state.plan.goal)) + ' · 4 weeks · ' + esc(L.equipmentLabel(state.plan.equipment)) + '</small></span><span class="chevron">›</span></button>'
      : '';
    const kicker = state.area === 'strength'
      ? 'Week ' + built.week + ' of 4 · ' + built.weekName
      : areaTitle();
    const lede = snap.current
      ? snap.current + '-session streak' + (snap.atRisk ? ' · train today' : (snap.restToday ? ' · rest day' : ''))
      : esc(state.area === 'strength' ? L.splitLabel(state.plan.split) : areaTitle());
    return '<section class="page">' +
      pageChrome() +
      '<header class="page-head"><div><h1 class="today-greet">' + esc(greeting()) + '</h1><p class="lede">' + lede + '</p></div></header>' +
      streakRail() +
      '<div class="session-hero">' + (state.area === 'strength' ? weekDots(built.week) : '') +
      '<p class="eyebrow">' + esc(kicker) + '</p>' +
      '<h2>' + esc(built.title) + '</h2>' +
      '<p class="cheer">' + esc(cheerLine(view)) + '</p>' +
      '<p class="session-meta">' + esc(sessionMeta(built)) + '</p>' +
      start + '</div>' +
      planEntry +
      progressCard() +
      renderWeekStrip() + '</section>';
  }

  function renderPlan() {
    const week = Math.min(4, L.blockWeek(state.plan, new Date()));
    const note = state.plan.lastNote && state.plan.lastNoteBlock === state.plan.blockIndex
      ? '<div class="banner banner-ok">' + esc(state.plan.lastNote) + '</div>'
      : '';
    const rows = [1, 2, 3, 4].map(function (n) {
      const copy = L.WEEK_COPY[n];
      const badge = n < week ? ' done' : (n === week ? ' next' : '');
      const trail = n === week ? 'Now' : (n < week ? 'Done' : '›');
      return '<button class="log-row" data-action="open-week" data-week="' + n + '"><span class="set-num' + badge + '">' + n + '</span><span class="choice-copy"><strong>Week ' + n + ' · ' + esc(copy.name) + '</strong><small>' + esc(copy.text) + '</small></span><span class="chevron">' + trail + '</span></button>';
    }).join('');
    return '<section class="page">' + backBar('Today') +
      '<header class="page-head"><div><h1>This block</h1><p class="lede">' + esc(L.splitLabel(state.plan.split)) + ' · ' + esc(L.goalLabel(state.plan.goal)) + '</p></div></header>' +
      note +
      '<div class="group">' + rows + '</div>' +
      '<button class="btn btn-quiet" data-action="nav" data-section="you">Change goal</button></section>';
  }

  function renderWeek() {
    const n = state.planWeek >= 1 && state.planWeek <= 4 ? state.planWeek : 1;
    const copy = L.WEEK_COPY[n];
    const rows = [];
    for (let slot = 0; slot < state.plan.days; slot += 1) {
      const built = sessionAt(n, slot);
      const detail = built.focus
        ? built.focus + ' · ' + built.exercises.length + ' exercises'
        : built.exercises.length + ' exercises' + (built.exercises[0] ? ' · ' + built.exercises[0].sets + ' × ' + built.exercises[0].reps : '');
      rows.push('<button class="log-row" data-action="open-preview" data-week="' + n + '" data-slot="' + built.slot + '"><span class="choice-copy"><strong>' + esc(built.title) + '</strong><small>' + esc(detail) + '</small></span><span class="chevron">›</span></button>');
    }
    return '<section class="page">' + backBar('This block') +
      '<header class="page-head"><div><h1>Week ' + n + '</h1><p class="lede">' + esc(copy.name) + '. ' + esc(copy.text) + '</p></div></header>' +
      '<div class="group">' + rows.join('') + '</div></section>';
  }

  function renderPreview() {
    const preview = state.preview || { week: 1, slot: 0, from: 'today' };
    const built = sessionAt(preview.week, preview.slot);
    const rows = built.exercises.map(function (ex) {
      return '<div class="log-row static"><span class="choice-copy"><strong class="clip">' + esc(ex.name) + '</strong><small>' + esc((ex.muscles || []).slice(0, 2).join(' · ')) + '</small></span><span>' + ex.sets + ' × ' + esc(ex.reps) + '</span></div>';
    }).join('');
    const start = state.session
      ? '<button class="btn btn-primary" data-action="nav" data-section="train">Resume workout</button>'
      : '<button class="btn btn-primary" data-action="start" data-type="plan">Start</button>';
    const lede = 'Week ' + built.week + ' · ' + built.weekName + (built.focus ? ' · ' + built.focus : '');
    const backLabel = preview.from === 'train' ? 'Train' : (preview.from === 'week' ? 'Week' : 'Today');
    return '<section class="page">' + backBar(backLabel) +
      '<header class="page-head"><div><h1>' + esc(built.title) + '</h1><p class="lede">' + esc(lede) + '</p></div></header>' +
      '<div class="group">' + rows + '</div>' +
      start + '</section>';
  }

  function renderTrain() {
    if (state.session) return renderSession();
    const loaded = L.loadedMobilitySession(availableLibrary(), state.plan.equipment);
    const homeFlow = L.homeStrengthSession(availableLibrary(), state.plan.equipment);
    const featured = state.area === 'strength'
      ? '<div class="section-label">Featured</div><div class="group">' +
        '<button class="log-row" data-action="start" data-type="loaded-mobility"><span class="choice-copy"><strong>Loaded mobility</strong><small>' + esc(loadedMobilityDetail(state.plan.equipment)) + ' · ' + loaded.length + ' exercises · ' + esc(L.equipmentLabel(state.plan.equipment)) + '</small></span><span class="chevron">›</span></button>' +
        (L.isGym(state.plan.equipment) ? '' : '<button class="log-row" data-action="start" data-type="home-strength"><span class="choice-copy"><strong>Home strength</strong><small>Push, pull, legs, and core with what you have · ' + homeFlow.length + ' exercises</small></span><span class="chevron">›</span></button>') +
        '</div>'
      : '';
    const builtin = Object.keys(Lib.programs).map(function (key) {
      const program = Lib.programs[key];
      const adapted = L.adaptExercisesForEquipment(program.exercises, availableLibrary(), state.plan.equipment);
      return '<button class="log-row" data-action="start" data-type="' + esc(program.id) + '"><span class="choice-copy"><strong>' + esc(program.name) + '</strong><small>' + esc(program.detail) + ' · ' + adapted.length + ' exercises</small></span><span class="chevron">›</span></button>';
    }).join('');
    const custom = state.templates.map(function (template) {
      const adapted = L.adaptExercisesForEquipment(template.exercises, availableLibrary(), state.plan.equipment);
      return '<div class="food-row"><button class="food-main" data-action="start" data-type="' + esc(template.id) + '"><span class="choice-copy"><strong>' + esc(template.name) + '</strong><small>' + adapted.length + ' exercises</small></span></button>' +
        '<button class="icon-btn" data-action="edit-template" data-id="' + esc(template.id) + '" aria-label="Edit ' + esc(template.name) + '">Edit</button></div>';
    }).join('');
    const weekNow = Math.min(4, L.blockWeek(state.plan, new Date()));
    const areaSessions = state.area === 'strength' ? '' : (function () {
      const weekRows = [];
      for (let slot = 0; slot < areaCount(); slot += 1) {
        const built = sessionAt(weekNow, slot, state.area);
        weekRows.push('<button class="log-row" data-action="open-preview" data-week="' + weekNow + '" data-slot="' + built.slot + '"><span class="choice-copy"><strong>' + esc(built.title) + '</strong><small>' + esc(sessionRowDetail(built)) + '</small></span><span class="chevron">›</span></button>');
      }
      return '<div class="section-label">Sessions</div><div class="group">' + weekRows.join('') + '</div>';
    }());
    const routines = state.area === 'strength'
      ? '<div class="section-label">Your routines</div><div class="group"><button class="add-row" data-action="open-template">Create a routine</button>' + custom + builtin + '</div>'
      : '';
    return '<section class="page">' + pageChrome() +
      '<header class="page-head"><div><h1>Train</h1><p class="lede">' + (state.area === 'strength' ? 'Week ' + weekNow + ' · ' + esc(L.WEEK_COPY[weekNow].name) : areaTitle() + ' sessions') + '</p></div></header>' +
      featured +
      areaSessions +
      routines + '</section>';
  }

  function warmupComplete() {
    const warm = state.sessionExercises.filter(function (ex) { return ex.phase === 'warmup'; });
    if (!warm.length) return true;
    return warm.every(function (ex) {
      const log = findLog(ex.id);
      return loggedSetCount(log) >= L.setCount(log, ex);
    });
  }

  function enterMainWorkout(opts) {
    const options = opts || {};
    state.sessionPhase = 'main';
    if (state.session) state.session.sessionPhase = 'main';
    const firstMain = state.sessionExercises.find(function (ex) { return ex.phase !== 'warmup'; });
    state.openId = firstMain ? firstMain.id : null;
    state.scrollToId = state.openId;
    saveActive();
    if (!options.silent) {
      haptic([12, 28, 22], { force: true, tick: true });
      toast(options.skipped ? 'Skipped warm-up · main work' : 'Warm-up done · main work');
    }
    render();
  }

  function maybeAdvanceFromWarmup() {
    if (state.sessionPhase !== 'warmup') return false;
    if (!hasWarmupExercises() || !warmupComplete()) return false;
    enterMainWorkout();
    return true;
  }

  function renderSession() {
    const counts = progressCounts();
    const onWarmup = state.sessionPhase === 'warmup' && hasWarmupExercises();
    const visible = [];
    state.sessionExercises.forEach(function (ex, index) {
      if (inSessionPhase(ex)) visible.push({ ex: ex, index: index });
    });
    if (onWarmup && !visible.length) {
      state.sessionPhase = 'main';
      return renderSession();
    }
    const blocks = visible.map(function (item) {
      return exerciseCard(item.ex, item.index);
    });
    const title = onWarmup
      ? 'Warm-up'
      : (routineTitle(state.dayType) || (state.session && state.session.typeName) || 'Workout');
    const lede = onWarmup
      ? '<span id="elapsed">' + esc(L.formatElapsed(Date.now() - state.startTime)) + '</span> · ' + counts.done + ' of ' + counts.total + ' warm-up sets'
      : '<span id="elapsed">' + esc(L.formatElapsed(Date.now() - state.startTime)) + '</span> · ' + counts.done + ' of ' + counts.total + ' sets';
    const hint = visible.length > 1
      ? '<p class="ex-reorder-hint">Drag the grip to reorder. Tap a row to expand or collapse.</p>'
      : '';
    const intro = onWarmup
      ? '<p class="ex-reorder-hint">Easy movers first. Main lifts open when you finish.</p>'
      : (hasWarmupExercises() ? '<p class="ex-reorder-hint">Warm-up done. Dig into the main work.</p>' : '');
    let footer = '';
    if (onWarmup) {
      if (warmupComplete()) {
        footer = '<button class="btn btn-primary" data-action="start-main">Start main workout</button>' +
          '<button class="btn btn-quiet danger-text" data-action="discard">Discard workout</button>';
      } else {
        footer = '<button class="btn btn-primary" data-action="start-main" disabled>Finish warm-up sets</button>' +
          '<button class="btn btn-quiet" data-action="skip-warmup">Skip to main workout</button>' +
          '<button class="btn btn-quiet danger-text" data-action="discard">Discard workout</button>';
      }
    } else {
      footer = '<div class="group"><button class="add-row" data-action="open-add">Add an exercise</button><button class="add-row" data-action="open-abs">Add core work</button></div>' +
        '<button class="btn btn-quiet danger-text" data-action="discard">Discard workout</button>';
    }
    const brand = onWarmup ? 'Warm-up' : 'In session';
    return '<section class="page' + (onWarmup ? ' page-warmup' : '') + '">' +
      '<div class="nav-bar session-nav"><p class="brand-inline">' + brand + '</p><button class="text-btn strong" data-action="finish">Finish</button></div>' +
      '<header class="page-head"><div class="titles"><h1>' + esc(title) + '</h1><p class="lede">' + lede + '</p></div></header>' +
      intro +
      hint +
      blocks.join('') +
      footer +
      '</section>';
  }

  function exerciseCard(ex, index) {
    const log = findLog(ex.id);
    const total = L.setCount(log, ex);
    const done = loggedSetCount(log);
    const complete = done >= total && total > 0;
    /* Only the selected row stays open — collapsing the first exercise must stick. */
    const open = sameId(state.openId, ex.id);
    const nextTarget = targetForSet(ex, 0);
    const phase = ex.phase === 'warmup' ? 'warmup' : 'main';
    const lastLine = phase === 'warmup'
      ? '<small>Warm-up · ' + esc(ex.reps || 'easy') + '</small>'
      : (nextTarget
        ? '<small>Next ' + esc(nextTarget.label) + '</small>'
        : '<small>' + esc((ex.muscles || []).slice(0, 3).join(' · ')) + '</small>');
    const mainNumber = state.sessionExercises.slice(0, index + 1).filter(function (item) {
      return item.phase !== 'warmup';
    }).length;
    const badge = complete ? '✓' : (phase === 'warmup' ? 'W' : String(mainNumber));
    let nextMarked = false;
    const rows = [];
    for (let i = 0; i < total; i += 1) {
      const set = log && log.completedSets ? log.completedSets[i] : null;
      const logged = set && (Number(set.reps) > 0 || Number(set.weight) > 0);
      const isNext = !logged && !nextMarked && !complete;
      if (isNext) nextMarked = true;
      if (logged) {
        const weightText = Number(set.weight) > 0 ? esc(displayWeight(set.weight)) + ' ' + esc(state.unit) + ' × ' + esc(set.reps) : esc(set.reps) + ' reps';
        const record = isRecord(ex, set) ? '<span class="pr-badge">New best</span>' : '';
        const pulse = state.pulseSet && sameId(state.pulseSet.id, ex.id) && state.pulseSet.index === i ? ' just-done' : '';
        rows.push('<div class="set-row done-row' + pulse + '"><span class="set-num done">✓</span><span class="set-copy"><strong>' + weightText + '</strong><small>Set ' + (i + 1) + record + '</small></span><button class="set-go quiet" data-action="open-log" data-id="' + esc(ex.id) + '" data-index="' + i + '" data-slot="' + index + '">Edit</button></div>');
      } else {
        const target = phase === 'warmup' ? null : targetForSet(ex, i);
        const hint = phase === 'warmup'
          ? 'Easy effort · ' + (ex.reps || '30-45 sec')
          : (target && target.kind === 'weight' ? 'Heavier than last time' : (target && target.kind === 'reps' ? 'One more rep' : (target ? 'Match the last set' : ex.reps)));
        rows.push('<div class="set-row' + (isNext ? ' next-set' : '') + '"><span class="set-num' + (isNext ? ' next' : '') + '">' + (i + 1) + '</span><span class="set-copy"><strong>' + (target ? esc(target.label) : (phase === 'warmup' ? 'Warm-up' : 'Set ' + (i + 1))) + '</strong><small>' + esc(hint) + '</small></span>' +
          (target ? '<button class="set-go" data-action="log-target" data-id="' + esc(ex.id) + '" data-index="' + i + '" data-slot="' + index + '">Log</button>' : '') +
          '<button class="set-go quiet" data-action="open-log" data-id="' + esc(ex.id) + '" data-index="' + i + '" data-slot="' + index + '">' + (target ? 'Adjust' : 'Log') + '</button></div>');
      }
    }
    const phaseCount = state.sessionExercises.filter(inSessionPhase).length;
    const grip = phaseCount > 1
      ? '<button type="button" class="ex-grip" data-drag-handle data-index="' + index + '" aria-label="Drag to reorder"><i></i><i></i><i></i></button>'
      : '';
    return '<article class="card ex' + (phase === 'warmup' ? ' ex-warmup' : '') + '" id="ex-' + esc(ex.id) + '" data-ex-index="' + index + '" data-phase="' + phase + '">' +
      '<div class="ex-head-row">' +
      grip +
      '<button type="button" class="ex-head" data-action="toggle-ex" data-id="' + esc(ex.id) + '" data-index="' + index + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="' + (open ? 'Collapse' : 'Expand') + ' ' + esc(ex.name) + '"><span class="set-num' + (complete ? ' done' : '') + (phase === 'warmup' && !complete ? ' warm' : '') + '">' + badge + '</span><span class="choice-copy"><strong class="clip">' + esc(ex.name) + '</strong>' + lastLine + '</span><span class="chevron' + (open ? ' open' : '') + '" aria-hidden="true"></span></button>' +
      '</div>' +
      (open ? '<div class="ex-body">' + exerciseVisual(ex, 'md') +
        '<div class="ex-tools"><button data-action="open-howto" data-id="' + esc(ex.id) + '" data-slot="' + index + '">How to</button><button data-action="open-swap" data-id="' + esc(ex.id) + '" data-slot="' + index + '">Swap</button><button data-action="open-video" data-id="' + esc(ex.id) + '" data-name="' + esc(ex.name) + '">Video</button></div>' +
        rows.join('') +
        '<div class="ex-tools" style="margin-top:8px"><button data-action="add-set" data-id="' + esc(ex.id) + '">Add a set</button>' +
        (total > 1 ? '<button data-action="remove-set" data-id="' + esc(ex.id) + '">Remove set</button>' : '') +
        '</div>' +
        (phaseCount > 1 ? '<button class="btn btn-quiet danger-text" data-action="remove-ex" data-id="' + esc(ex.id) + '">Remove exercise</button>' : '') +
        '</div>' : '') +
      '</article>';
  }

  function exerciseVisual(ex, size) {
    if (!Media || !ex) return '';
    /* Name-only swaps keep the old id; hidePhoto / mediaId keep the demo from sticking to the previous move. */
    const visualId = ex.hidePhoto ? null : (ex.mediaId != null ? ex.mediaId : ex.id);
    return Media.visualHTML(visualId, {
      name: ex.name,
      muscles: ex.muscles,
      size: size || 'md',
      equipment: state.plan && state.plan.equipment
    });
  }

  function isRecord(ex, set) {
    if (!set || !(Number(set.weight) > 0)) return false;
    let best = 0;
    state.workouts.forEach(function (workout) {
      (workout.exercises || []).forEach(function (item) {
        if (!sameId(item.id, ex.id)) return;
        (item.completedSets || []).forEach(function (logged) {
          if (logged && Number(logged.weight) > best) best = Number(logged.weight);
        });
      });
    });
    return best > 0 && Number(set.weight) > best;
  }

  function targetForSet(ex, setIndex) {
    const log = findLog(ex.id);
    if (log && setIndex > 0 && log.completedSets) {
      const prior = L.prefillFromSet(log.completedSets[setIndex - 1], ex.id);
      if (prior && Number(prior.weight) > 0) {
        const reps = Number(prior.reps) || L.lowRep(ex.reps);
        return {
          kind: 'match',
          display: displayWeight(prior.weight),
          reps: reps,
          weightKg: Number(prior.weight),
          label: displayWeight(prior.weight) + ' × ' + reps,
          text: 'Same weight as the set you just logged.'
        };
      }
    }
    const last = L.lastPerformance(state.workouts, ex.id, state.dayType);
    return L.suggestOverload(last, ex.reps, state.unit);
  }

  function previousNumbers(ex, setIndex) {
    const log = findLog(ex.id);
    if (log && setIndex > 0 && log.completedSets) {
      const prior = L.prefillFromSet(log.completedSets[setIndex - 1], ex.id);
      if (prior) return prior;
    }
    const last = L.lastPerformance(state.workouts, ex.id, state.dayType);
    if (last && (Number(last.weight) > 0 || Number(last.reps) > 0)) return last;
    return null;
  }

  function shownVolume(kg) {
    const n = L.toDisplayWeight(kg, state.unit);
    return L.formatVolume(n === '' ? 0 : n);
  }

  /* The open log sheet follows the exercise currently in that workout slot. */
  function logExercise() {
    if (!state.sheet) return null;
    if (state.sheet.slot != null && state.sessionExercises[state.sheet.slot]) {
      const live = state.sessionExercises[state.sheet.slot];
      if (state.sheet.followSlot || sameId(live.id, state.sheet.id)) return live;
    }
    return sessionExercise(state.sheet.id);
  }

  function renderHistory() {
    const sessions = state.workouts.length
      ? '<div class="group">' + state.workouts.map(function (workout, index) {
        const sets = workout.completedSets || (workout.exercises || []).reduce(function (n, ex) { return n + loggedSetCount(ex); }, 0);
        return '<button class="log-row" data-action="open-history" data-index="' + index + '"><span class="choice-copy"><strong>' + esc(workoutTitle(workout)) + '</strong><small>' + esc(formatWhen(workout.date)) + ' · ' + (workout.durationMin || 0) + ' min · ' + sets + ' sets</small></span><span class="chevron">›</span></button>';
      }).join('') + '</div>'
      : '<div class="empty"><div class="empty-icon">' + icon('history') + '</div><h3>No sessions yet</h3><p>A finished workout lands here, with its sets and notes.</p></div>';
    const summaries = L.exerciseSummaries(state.workouts, exerciseName);
    const progress = summaries.length
      ? '<div class="section-head"><h2>Progress</h2></div><div class="group">' + summaries.map(function (item) {
        const best = item.bestWeight > 0 ? esc(displayWeight(item.bestWeight)) + ' ' + esc(state.unit) + ' × ' + item.bestReps : item.bestReps + ' reps';
        return '<button class="log-row" data-action="open-progress" data-id="' + esc(item.id) + '"><span class="choice-copy"><strong class="clip">' + esc(item.name) + '</strong><small>Best ' + best + ' · ' + item.sessions + ' sessions</small></span><span class="chevron">›</span></button>';
      }).join('') + '</div>'
      : '';
    const clear = state.workouts.length ? '<button class="btn btn-quiet danger-text" data-action="clear-history">Clear history</button>' : '';
    const series = L.recentVolume(state.workouts, 7);
    const muscles = recentMuscles();
    const charts = '<div class="today-grid"><div>' +
      (series.length >= 2
        ? '<div class="section-head"><h2>Volume</h2></div><div class="card" style="padding:12px 12px 8px">' + trendSVG(series.map(function (point) { return point.volume; })) + '</div>'
        : '') +
      '</div><div>' +
      (muscles.length
        ? '<div class="section-head"><h2>Last 7 days</h2></div><div class="card" style="padding:12px">' + muscleSVG(muscles) + '</div>'
        : '') +
      '</div></div>';
    return '<section class="page">' + pageChrome({ switcher: false }) +
      '<header class="page-head"><div><h1>History</h1><p class="lede">Calendar and sessions for Lift, Mobility, and Cardio.</p></div></header>' +
      renderCalendar() +
      progressCard(true) + charts + sessions + progress + clear + '</section>';
  }

  function renderLibrary() {
    return '<section class="page">' + pageChrome({ switcher: false }) +
      '<header class="page-head"><div><h1>Library</h1><p class="lede" id="library-count">' + filteredLibrary().length + ' exercises</p></div></header>' +
      '<label class="search"><span class="sr-only">Search exercises</span><input id="library-search" type="search" placeholder="Search" value="' + esc(state.query) + '" autocomplete="off"></label>' +
      '<div class="chips">' + visibleLibraryFilters().map(function (filter) {
        const pressed = (libraryFilterAllowed(state.filter) ? state.filter : 'all') === filter.id;
        return '<button type="button" data-action="filter" data-filter="' + esc(filter.id) + '" aria-pressed="' + (pressed ? 'true' : 'false') + '">' + esc(filter.label) + '</button>';
      }).join('') + '</div><div id="library-list">' + libraryListHTML() + '</div></section>';
  }

  function libraryListHTML() {
    const list = filteredLibrary();
    if (!list.length) return '<div class="empty"><h3>No matches</h3><p>Try a muscle, a name, or another filter.</p></div>';
    const groups = [];
    list.forEach(function (ex) {
      const letter = ex.name.charAt(0).toUpperCase();
      if (!groups.length || groups[groups.length - 1].letter !== letter) groups.push({ letter: letter, items: [] });
      groups[groups.length - 1].items.push(ex);
    });
    return '<div class="lib-grid">' + groups.map(function (group) {
      return '<section><div class="section-label">' + esc(group.letter) + '</div><div class="group">' + group.items.map(function (ex) {
        const meta = [exercisePlace(ex), (ex.muscles || []).slice(0, 2).join(', ')].filter(Boolean).join(' · ');
        return '<button class="log-row lib-row" data-action="open-howto" data-id="' + esc(ex.id) + '">' + exerciseVisual(ex, 'sm') + '<span class="choice-copy"><strong class="clip">' + esc(ex.name) + '</strong><small>' + esc(meta) + '</small></span><span class="chevron">›</span></button>';
      }).join('') + '</div></section>';
    }).join('') + '</div>';
  }

  function trophyCase() {
    const board = L.milestoneBoard(state.workouts, new Date(), state.streakMeta, state.schedule);
    const groups = L.milestoneGroups(board);
    const next = board.find(function (item) { return !item.earned; });
    const earnedCount = board.filter(function (item) { return item.earned; }).length;
    const sections = groups.map(function (group) {
      const cards = group.items.map(function (item) {
        return '<article class="award' + (item.earned ? ' earned' : ' locked') + '"><strong>' + esc(item.title) + '</strong><span>' + esc(item.earned ? item.line : item.need) + '</span></article>';
      }).join('');
      return '<div class="award-group"><div class="award-group-head"><strong>' + esc(group.title) + '</strong><small>' + group.earned + '/' + group.total + '</small></div><div class="award-grid">' + cards + '</div></div>';
    }).join('');
    return '<div class="section-head"><h2>Milestones</h2></div>' +
      '<p class="footnote tight">' + earnedCount + ' of ' + board.length + ' unlocked.' +
      (next ? ' Next up · ' + esc(next.title) + '.' : ' You have every milestone on this device.') + '</p>' +
      sections;
  }

  function celebrateLine(sheet, snap) {
    const marked = (sheet.items || []).some(function (item) { return item.id === 'pr'; });
    if ((sheet.prs && sheet.prs.length) || marked) return 'New best. That lift is yours now.';
    if (snap.current >= 7) return snap.current + ' planned sessions in a row. That is a real streak.';
    if (snap.current >= 3) return 'The streak is alive. Come back for the next planned day.';
    if (sheet.ready && sheet.ready.length) return sheet.ready[0].title + ' is progressing. You can switch the exercises.';
    return 'Session saved. The next one is already lined up.';
  }

  function cheersSheet() {
    const sheet = state.sheet || {};
    const items = sheet.items || [];
    const snap = liveStreak();
    const ready = sheet.ready || [];
    const stats = sheet.volume != null
      ? '<div class="celebrate-stats"><span><strong>' + esc(shownVolume(sheet.volume)) + '</strong> ' + esc(state.unit) + '</span><span><strong>' + (sheet.minutes || 1) + '</strong> min</span><span><strong>' + snap.current + '</strong> streak</span></div>'
      : '';
    const switcher = ready.map(function (row) {
      return '<button type="button" class="btn btn-secondary" style="margin-top:10px" data-action="rotate-section" data-part="' + esc(row.id) + '">Switch ' + esc(row.title) + ' exercises</button>';
    }).join('');
    return '<div class="cheer-hero"><p class="eyebrow">Workout saved</p><h2>' + snap.current + '-session streak</h2><p>' + esc(celebrateLine(sheet, snap)) + '</p></div>' +
      stats +
      items.map(function (item) {
        return '<article class="award earned"><strong>' + esc(item.title) + '</strong><span>' + esc(item.line) + '</span></article>';
      }).join('') +
      (sheet.switched ? '<p class="banner banner-ok">' + esc(sheet.switched) + '</p>' : '') +
      switcher +
      '<button class="btn btn-primary" style="margin-top:16px" data-action="close-cheers">Continue</button>';
  }

  function streakSheet() {
    const snap = liveStreak();
    const week = snap.week.map(function (day) {
      const cls = ['streak-day'];
      if (day.trained) cls.push('on');
      if (day.shielded) cls.push('shielded');
      if (day.rest) cls.push('rest');
      if (day.today) cls.push('today');
      if (day.future) cls.push('future');
      return '<span class="' + cls.join(' ') + '"><i></i><small>' + esc(day.label) + '</small></span>';
    }).join('');
    const next = [3, 7, 14, 30, 50, 100].find(function (n) { return snap.current < n; });
    const nextLine = next
      ? 'Next mark · ' + next + ' planned sessions.'
      : 'You have reached the longest streak mark.';
    return '<div class="streak-sheet-hero"><p class="eyebrow">Showing up</p><p class="streak-big">' + snap.current + '</p><p class="lede">training streak · best ' + snap.best + '</p></div>' +
      '<div class="streak-week large" aria-label="This week">' + week + '</div>' +
      '<div class="group" style="margin-top:16px">' +
      '<div class="log-row static"><span class="choice-copy"><strong>Next streak mark</strong><small>' + esc(nextLine) + '</small></span></div>' +
      '<div class="log-row static"><span class="choice-copy"><strong>Streak shields</strong><small>Earn 1 every 7 sessions. Caps at 2. Auto-covers one missed planned day.</small></span><span class="chevron">' + snap.freezes + '</span></div>' +
      (snap.atRisk ? '<p class="banner banner-ok">Train today to keep this streak alive.</p>' : '') +
      (snap.restToday ? '<p class="banner banner-ok">Today is a rest day. The streak does not need a session.</p>' : '') +
      '</div>' +
      '<p class="footnote tight">The streak counts planned training days. Rest days do not break it. Shields cover one missed planned day. Friends live in the side menu (⋯).</p>';
  }

  function friendsSheet() {
    const card = myBuddyCard();
    const code = L.encodeBuddyCard(card);
    const rows = state.friends.length
      ? state.friends.map(function (friend) {
        return '<div class="friend-row">' +
          '<span class="choice-copy"><strong>' + esc(friend.name) + '</strong><small>' + friend.streak + '-session streak · best ' + friend.best + ' · ' + friend.sessions + ' sessions</small></span>' +
          '<button type="button" class="tiny" data-action="nudge-friend" data-id="' + esc(friend.id) + '">Nudge</button>' +
          '<button type="button" class="tiny" data-action="remove-friend" data-id="' + esc(friend.id) + '" aria-label="Remove">×</button>' +
          '</div>';
      }).join('')
      : '<p class="empty">Nobody here yet. Copy your code, send it, then paste theirs below.</p>';
    return '<p class="lede">Train together with share codes. No accounts — paste a friend’s code to see their streak on this device.</p>' +
      '<div class="section-label">1 · Your invite code</div>' +
      '<div class="buddy-code">' + esc(code) + '</div>' +
      '<div class="buddy-actions"><button type="button" class="btn btn-primary" data-action="copy-buddy-code">Copy my code</button>' +
      '<button type="button" class="btn btn-quiet" data-action="refresh-buddy-card">Refresh stats</button></div>' +
      '<div class="section-label">2 · Add their code</div>' +
      '<label class="field"><span class="label">Friend code</span><input id="friend-code" value="' + esc(state.friendDraft || '') + '" placeholder="Paste SL1… code" autocomplete="off"></label>' +
      '<button type="button" class="btn btn-secondary" data-action="add-friend" style="margin-top:10px">Add friend</button>' +
      '<div class="section-label" style="margin-top:18px">Your crew</div><div class="group">' + rows + '</div>' +
      '<p class="footnote tight">After they finish a workout, ask for a fresh code so their streak updates here.</p>';
  }

  function renderYou() {
    const theme = themePreference();
    const one = calculatorValue();
    const notify = notificationsActive();
    const snap = liveStreak();
    return '<section class="page">' + pageChrome({ switcher: false }) +
      '<header class="page-head"><div><h1>You</h1><p class="lede">Streaks, plan, and backups. Friends are in the side menu.</p></div></header>' +
      streakRail() +
      '<div class="section-label">Plan</div><div class="group">' +
      '<button type="button" class="log-row" data-action="edit-setup"><span class="choice-copy"><strong>' + esc(state.plan.name || 'Your details') + '</strong><small>' + esc(L.goalLabel(state.plan.goal)) + ' · ' + esc(L.splitLabel(state.plan.split)) + ' · ' + state.plan.days + ' days · ' + esc(L.equipmentLabel(state.plan.equipment)) + '</small></span><span class="chevron">›</span></button>' +
      '<button type="button" class="log-row" data-action="open-schedule"><span class="choice-copy"><strong>Training days</strong><small>' + esc(weekdaySummary()) + '</small></span><span class="chevron">›</span></button>' +
      '<button type="button" class="log-row" data-action="open-streak"><span class="choice-copy"><strong>Streak</strong><small>' + snap.current + ' current · best ' + snap.best + ' · ' + snap.freezes + ' shield' + (snap.freezes === 1 ? '' : 's') + '</small></span><span class="chevron">›</span></button>' +
      '</div>' +
      trophyCase() +
      '<div class="group"><label class="field"><span class="label">Body weight</span><input id="body-weight" inputmode="decimal" value="' + esc(displayWeight(state.weight)) + '"><span class="suffix">' + esc(state.unit) + '</span></label>' +
      '<div class="field"><span class="label">Units</span><div class="segmented wide">' +
      seg('set-unit', 'kg', 'kg', state.unit === 'kg') + seg('set-unit', 'lbs', 'lbs', state.unit === 'lbs') + '</div></div>' +
      '<div class="field"><span class="label">Appearance</span><div class="segmented wide">' +
      seg('set-theme', 'system', 'Auto', theme === 'system') + seg('set-theme', 'light', 'Light', theme === 'light') + seg('set-theme', 'dark', 'Dark', theme === 'dark') +
      '</div></div>' +
      '<button class="log-row" data-action="toggle-notify"><span class="choice-copy"><strong>Rest notifications</strong><small>' + (notify ? 'On, including if you leave the app' : 'Off') + '</small></span><span class="chevron">' + (notify ? 'On' : 'Off') + '</span></button>' +
      (state.canInstall ? '<button class="add-row" data-action="install">Install app</button>' : '') +
      '</div>' +
      '<div class="section-head"><h2>1RM calculator</h2></div><div class="card" style="padding:16px">' +
      '<div class="field" style="border-radius:12px"><span class="label">Weight</span><input id="calc-weight" inputmode="decimal" value="' + esc(state.calcW) + '"></div>' +
      '<div class="field"><span class="label">Reps</span><input id="calc-reps" inputmode="numeric" value="' + esc(state.calcR) + '"></div>' +
      '<p class="hero-number" style="font-size:32px;margin-top:12px">' + (one ? one.toFixed(1) : '–') + '</p><p class="hero-unit">estimated 1RM · ' + esc(state.unit) + '</p>' +
      (one ? '<div class="pcts">' + [90, 80, 70, 60].map(function (pct) {
        return '<div><small>' + pct + '%</small><strong>' + (one * pct / 100).toFixed(1) + '</strong></div>';
      }).join('') + '</div>' : '') +
      '<p class="footnote tight">Epley estimate. A planning number, not a max you have to attempt.</p></div>' +
      '<div class="section-head"><h2>Data</h2></div><div class="group">' +
      '<button class="log-row" data-action="export">Export backup</button>' +
      '<button class="log-row" data-action="import">Import backup</button></div>' +
      '<p class="footnote">Backups are JSON files from StrongLean. Importing replaces workout history on this device.</p>' +
      '<div class="section-head"><h2>Training notes</h2></div><div class="card"><ul class="tips-list">' +
      '<li><strong>Add load when the top reps are easy.</strong><span>2.5 kg, or 5 lb, is enough. Otherwise add a rep.</span></li>' +
      '<li><strong>Rest 90–120 seconds</strong><span>on the big lifts. Shorter on accessories.</span></li>' +
      '<li><strong>Protein and sleep do the rebuilding.</strong><span>About 1.6–2.2 g per kg, and a real night of sleep.</span></li>' +
      '<li><strong>Warm up before the first work set.</strong><span>A few easy minutes, then the movement with less weight.</span></li>' +
      '</ul></div><p class="footnote">Training notes, not medical advice.</p></section>';
  }

  function seg(action, value, label, on) {
    return '<button type="button" data-action="' + action + '" data-value="' + value + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + label + '</button>';
  }

  function calculatorValue() {
    const w = parseFloat(state.calcW);
    const r = parseInt(state.calcR, 10);
    if (!(w > 0) || !(r > 0)) return null;
    return r === 1 ? w : w * (1 + r / 30);
  }

  function notificationsActive() {
    return state.notifications && typeof Notification !== 'undefined' && Notification.permission === 'granted';
  }

  function sheetContent() {
    const sheet = state.sheet;
    if (!sheet) return null;
    let body = '';
    let title = '';
    if (sheet.type === 'log') body = logSheet();
    else if (sheet.type === 'cheers') { title = 'Nice work'; body = cheersSheet(); }
    else if (sheet.type === 'finish') { title = 'Complete'; body = finishSheet(); }
    else if (sheet.type === 'howto') { title = 'How to'; body = howtoSheet(); }
    else if (sheet.type === 'add' || sheet.type === 'swap') { title = sheet.type === 'swap' ? 'Swap' : 'Add'; body = pickSheet(); }
    else if (sheet.type === 'abs') { title = 'Core'; body = absSheet(); }
    else if (sheet.type === 'history') { title = 'Session'; body = historySheet(); }
    else if (sheet.type === 'progress') { title = 'Progress'; body = progressSheet(); }
    else if (sheet.type === 'cal-day') { title = 'Session day'; body = calDaySheet(); }
    else if (sheet.type === 'schedule') { title = 'Training days'; body = scheduleSheet(); }
    else if (sheet.type === 'streak') { title = 'Streak'; body = streakSheet(); }
    else if (sheet.type === 'friends') { title = 'Friends'; body = friendsSheet(); }
    return {
      type: sheet.type,
      title: title,
      body: body,
      closeLabel: sheet.back ? 'Back' : 'Close'
    };
  }

  function patchSheetBody(content) {
    const root = document.getElementById('overlay');
    const existing = root && root.querySelector('.sheet');
    if (!root || !existing || !content || content.type === 'log') return false;
    if (root.getAttribute('data-sheet-type') !== content.type) return false;
    const body = existing.querySelector('.sheet-body');
    const title = existing.querySelector('.sheet-head h2');
    const closeBtn = existing.querySelector('.sheet-head [data-action="close-sheet"]');
    if (title && content.title) title.textContent = content.title;
    if (closeBtn) closeBtn.textContent = content.closeLabel;
    if (body) {
      const scroll = body.scrollTop;
      body.innerHTML = content.body;
      body.scrollTop = scroll;
    }
    return true;
  }

  /* Day/preset taps should never remount the sheet (that replays sheet-in). */
  function refreshScheduleUI() {
    syncPlan();
    if (state.sheet && state.sheet.type === 'schedule') {
      const content = sheetContent();
      if (!patchSheetBody(content)) {
        const root = document.getElementById('overlay');
        root.setAttribute('data-sheet-type', content.type);
        root.innerHTML = sheetHTML();
      }
      const y = window.scrollY;
      const setup = state.section === 'setup' || !state.plan.onboarded || needsEquipmentAnswer();
      view.innerHTML = setup ? renderSetup() : (pages[state.section] ? pages[state.section]() : pages.today());
      window.scrollTo(0, y);
      renderTabs();
      renderRest(false);
      renderDrawer();
      return;
    }
    render({ keepScroll: true });
  }

  function renderOverlay() {
    const root = document.getElementById('overlay');
    if (state.template) {
      root.innerHTML = templateModal() + (state.sheet ? sheetHTML() : '');
      root.removeAttribute('data-sheet-type');
      return;
    }
    if (!state.sheet) {
      root.innerHTML = '';
      root.removeAttribute('data-sheet-type');
      return;
    }
    const content = sheetContent();
    /* Keep the sheet mounted while tapping days/presets so sheet-in does not replay. */
    if (patchSheetBody(content)) return;
    root.setAttribute('data-sheet-type', content.type);
    root.innerHTML = sheetHTML();
  }

  function templateModal() {
    if (state.template.page === 'pick') return pickModal('Add exercise', 'template-pick');
    const rows = state.draft.exercises.length
      ? state.draft.exercises.map(function (ex, index) {
        return '<div class="draft-row"><div class="top"><span class="choice-copy"><strong class="clip">' + esc(ex.name) + '</strong><small>' + esc((ex.muscles || []).slice(0, 2).join(', ')) + '</small></span>' +
          '<button class="tiny" data-action="draft-move" data-index="' + index + '" data-dir="-1" aria-label="Move up">↑</button>' +
          '<button class="tiny" data-action="draft-move" data-index="' + index + '" data-dir="1" aria-label="Move down">↓</button>' +
          '<button class="tiny" data-action="draft-remove" data-index="' + index + '" aria-label="Remove">×</button></div>' +
          '<div class="draft-controls"><label>Sets <button class="tiny" data-action="draft-step" data-index="' + index + '" data-field="sets" data-dir="-1">−</button> ' + ex.sets + ' <button class="tiny" data-action="draft-step" data-index="' + index + '" data-field="sets" data-dir="1">+</button></label>' +
          '<label>Reps <input data-bind="draft-reps" data-index="' + index + '" value="' + esc(ex.reps) + '"></label>' +
          '<label>Rest <button class="tiny" data-action="draft-step" data-index="' + index + '" data-field="rest" data-dir="-15">−</button> ' + ex.rest + 's <button class="tiny" data-action="draft-step" data-index="' + index + '" data-field="rest" data-dir="15">+</button></label></div></div>';
      }).join('')
      : '<p class="empty">Add at least one exercise.</p>';
    return '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="template-title"><div class="modal-bar"><button class="text-btn" data-action="close-template">Cancel</button><h2 id="template-title">' + (state.draft.editing ? 'Edit routine' : 'New routine') + '</h2><button class="text-btn strong" data-action="save-template">Save</button></div>' +
      '<div class="modal-body"><div class="group"><label class="field"><span class="label">Name</span><input id="draft-name" value="' + esc(state.draft.name) + '"></label></div>' +
      '<div class="section-label">Exercises</div><div class="group">' + rows + '<button class="add-row" data-action="template-pick">Add an exercise</button></div>' +
      (state.draft.editing ? '<button class="btn btn-quiet danger-text" data-action="delete-template">Delete routine</button>' : '') +
      '</div></div>';
  }

  function pickModal(title, action) {
    const q = (state.template && state.template.query || '').toLowerCase();
    const list = availableLibrary().filter(function (ex) {
      return !q || ex.name.toLowerCase().indexOf(q) !== -1 || (ex.muscles || []).join(' ').toLowerCase().indexOf(q) !== -1;
    }).slice(0, 40);
    return '<div class="modal" role="dialog" aria-modal="true"><div class="modal-bar"><button class="text-btn" data-action="template-back">Back</button><h2>' + title + '</h2><span></span></div><div class="modal-body">' +
      '<label class="search"><span class="sr-only">Search</span><input id="pick-search" type="search" placeholder="Search" value="' + esc(state.template.query || '') + '"></label>' +
      '<div class="group" id="pick-list">' + (list.map(function (ex) {
        return '<button class="log-row" data-action="' + action + '" data-id="' + esc(ex.id) + '"><span class="choice-copy"><strong>' + esc(ex.name) + '</strong><small>' + esc((ex.muscles || []).slice(0, 3).join(', ')) + '</small></span></button>';
      }).join('') || '<p class="empty">No matches.</p>') + '</div></div></div>';
  }

  function sheetHTML() {
    const content = sheetContent();
    if (!content) return '';
    if (content.type === 'log') {
      return '<div class="overlay" data-action="close-sheet"><div class="sheet" role="dialog" aria-modal="true" data-action="stop">' + content.body + '</div></div>';
    }
    return '<div class="overlay" data-action="close-sheet"><div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(content.title) + '" data-action="stop"><div class="grabber"></div>' +
      '<div class="sheet-head"><button class="text-btn" data-action="close-sheet">' + esc(content.closeLabel) + '</button><h2>' + esc(content.title) + '</h2><span class="sheet-trail"></span></div>' +
      '<div class="sheet-body">' + content.body + '</div></div></div>';
  }

  function logSheet() {
    const ex = logExercise();
    if (!ex) return '';
    if (!sameId(state.sheet.id, ex.id) || state.sheet.name !== ex.name) {
      applyLogExercise(ex, state.sheet.index, state.sheet.slot, false);
    }
    const editing = !!state.sheet.editing;
    const suggestion = !editing && state.sheet.target
      ? '<button class="target-chip" type="button" data-action="save-target">' + esc(state.sheet.target.label) + '<small>' + esc(state.sheet.target.text) + '</small></button>'
      : '';
    return '<div class="grabber"></div><div class="sheet-head"><button class="text-btn" data-action="close-sheet">Cancel</button><h2 class="clip" id="log-title">' + esc(ex.name) + '</h2><span class="sheet-trail"></span></div>' +
      '<div class="sheet-body"><p class="eyebrow" style="text-align:center">Set ' + (state.sheet.index + 1) + ' · ' + esc(ex.reps) + (ex.muscles && ex.muscles.length ? ' · ' + esc(ex.muscles.slice(0, 2).join(', ')) : '') + '</p>' + suggestion +
      '<p class="section-label" style="text-align:center;margin-top:8px">Weight · ' + esc(state.unit) + '</p>' +
      '<div class="stepper"><button type="button" data-action="step-log" data-field="weight" data-dir="-1" aria-label="Decrease weight">−</button><input id="log-weight" inputmode="decimal" value="' + esc(state.sheet.weight) + '"><button type="button" data-action="step-log" data-field="weight" data-dir="1" aria-label="Increase weight">+</button></div>' +
      '<div class="segmented" style="margin:8px auto;max-width:200px">' + seg('sheet-unit', 'kg', 'kg', state.unit === 'kg') + seg('sheet-unit', 'lbs', 'lbs', state.unit === 'lbs') + '</div>' +
      '<p class="section-label" style="text-align:center">Reps</p>' +
      '<div class="stepper"><button type="button" data-action="step-log" data-field="reps" data-dir="-1" aria-label="Decrease reps">−</button><input id="log-reps" inputmode="numeric" value="' + esc(state.sheet.reps) + '"><button type="button" data-action="step-log" data-field="reps" data-dir="1" aria-label="Increase reps">+</button></div>' +
      '<button class="btn btn-primary" data-action="save-log" style="margin-top:12px">' + (editing ? 'Update set' : 'Save set') + '</button>' +
      '<p class="footnote" style="text-align:center">' + (editing ? 'Updating leaves the rest timer alone.' : 'Saving starts the rest timer.') + '</p></div>';
  }

  function finishSheet() {
    const volume = L.volumeOf(state.session);
    const minutes = Math.max(1, Math.round((Date.now() - state.startTime) / 60000));
    const prs = state.pendingPrs || [];
    return '<div class="card hero-card"><p class="eyebrow">Nice work</p><p class="hero-number">' + esc(shownVolume(volume)) + '</p><p class="hero-unit">' + esc(state.unit) + ' moved · ' + minutes + ' min</p></div>' +
      (prs.length ? '<div class="banner banner-ok"><strong>New bests</strong><br>' + prs.map(function (pr) {
        return esc(pr.name) + ' · ' + esc(displayWeight(pr.weight)) + ' ' + esc(state.unit);
      }).join('<br>') + '</div>' : '') +
      '<textarea id="finish-notes" class="note" placeholder="How did it feel?">' + esc(state.notes) + '</textarea>' +
      '<button class="btn btn-primary" style="margin-top:12px" data-action="save-finish">Save workout</button>';
  }

  function scheduleTypeChoices() {
    const split = state.plan.split;
    if (split === 'full') return ['full'];
    if (split === 'push-pull') return ['push', 'pull', 'legs', 'upper'];
    return ['upper', 'lower', 'full'];
  }

  function calDaySheet() {
    const iso = state.sheet.date;
    const tip = L.suggestionForDate(state.schedule, state.plan, iso, state.workouts, new Date());
    const when = new Date(iso + 'T12:00:00');
    const label = when.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    const current = tip && tip.type ? tip.type : (state.sheet.dayType || null);
    const logs = tip && tip.logs ? tip.logs : [];
    const plannedModes = (tip && tip.plannedModes) ? tip.plannedModes.slice() : [];
    let statusLine;
    if (tip && tip.status === 'skip') {
      statusLine = 'Skipped for now';
    } else if (tip && tip.status === 'done') {
      statusLine = 'Logged · ' + (tip.title || L.dayTypeLabel(current));
    } else if (current) {
      statusLine = 'Suggested · ' + L.dayTypeLabel(current);
    } else if (logs.length) {
      statusLine = 'Logged · ' + logs.map(function (entry) {
        return entry.typeName || L.modeDayLabel(entry.mode);
      }).join(' · ');
    } else {
      statusLine = 'Rest day · mark what you want to track';
    }
    const loggedBlock = logs.length
      ? '<div class="section-label">Logged</div><div class="group">' + logs.map(function (entry) {
        return '<div class="log-row static"><span class="choice-copy"><strong>' + esc(entry.typeName || L.modeDayLabel(entry.mode)) + '</strong><small>' + esc(L.modeDayLabel(entry.mode)) + '</small></span></div>';
      }).join('') + '</div>'
      : '';
    const modeButtons = ['strength', 'mobility', 'cardio'].map(function (mode) {
      const on = plannedModes.indexOf(mode) >= 0 || (logs || []).some(function (entry) { return entry.mode === mode; });
      const labelMode = mode === 'strength' ? 'Lift' : L.modeDayLabel(mode);
      return '<button type="button" class="mode-track' + (on ? ' on' : '') + '" data-action="cal-toggle-mode" data-mode="' + mode + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<i class="cal-dot mode-' + mode + '"></i><strong>' + esc(labelMode) + '</strong></button>';
    }).join('');
    const choices = scheduleTypeChoices().map(function (type) {
      const on = current === type && !(tip && tip.status === 'skip');
      return '<button class="choice" data-action="cal-set-type" data-type="' + type + '" aria-pressed="' + (on ? 'true' : 'false') + '"><strong>' + esc(L.dayTypeLabel(type)) + '</strong><small>' + (on ? 'Selected' : 'Use this day') + '</small></button>';
    }).join('');
    const isToday = iso === L.isoDay(new Date());
    const startLift = tip && tip.status === 'done'
      ? ''
      : '<button class="btn btn-primary" style="margin-top:14px" data-action="cal-start"' + (current ? '' : ' disabled') + '>Start ' + esc(current ? L.dayTypeLabel(current) : 'lift') + '</button>';
    const startMobility = '<button class="btn btn-quiet" style="margin-top:8px" data-action="cal-start-mode" data-mode="mobility">Start mobility</button>';
    const startCardio = '<button class="btn btn-quiet" style="margin-top:8px" data-action="cal-start-mode" data-mode="cardio">Start cardio</button>';
    return '<p class="eyebrow">' + esc(label) + (isToday ? ' · Today' : '') + '</p>' +
      '<p class="lede" style="margin-top:4px">' + esc(statusLine) + '</p>' +
      loggedBlock +
      '<div class="section-label">Track on this day</div><div class="mode-track-row">' + modeButtons + '</div>' +
      '<div class="section-label">Lift type</div><div class="choice-list">' + choices + '</div>' +
      '<div class="cal-day-actions">' +
      '<button class="btn btn-quiet" data-action="cal-skip">' + (tip && tip.status === 'skip' ? 'Unskip day' : 'Skip this day') + '</button>' +
      (tip && tip.tweaked ? '<button class="btn btn-quiet" data-action="cal-reset">Use default</button>' : '') +
      '</div>' + startLift + startMobility + startCardio;
  }

  function scheduleSheet() {
    const md = modeDaysOf();
    const blocks = [
      { mode: 'strength', title: 'Lift', detail: 'Strength days · types rotate here', days: md.strength },
      { mode: 'mobility', title: 'Mobility', detail: 'Separate from lifting', days: md.mobility },
      { mode: 'cardio', title: 'Cardio', detail: L.isGym(state.plan.equipment) ? 'Walks, bike, row' : 'Walks, marching, and easy cardio', days: md.cardio }
    ].map(function (block) {
      return '<div class="mode-day-block mode-' + block.mode + '">' +
        '<div class="mode-day-head"><strong>' + esc(block.title) + '</strong><small>' + esc(block.detail) + '</small></div>' +
        modeWeekRow(block.mode, block.days) +
        modeQuickFills(block.mode) +
        '<p class="mode-day-summary">' + esc(formatDayList(block.days)) + '</p>' +
        '</div>';
    }).join('');
    return '<p class="lede">Set Lift, Mobility, and Cardio on different days of the week. Overlap is fine.</p>' +
      blocks +
      '<button class="btn btn-primary" style="margin-top:12px" data-action="close-sheet">Done</button>';
  }

  function howtoSheet() {
    const ex = exerciseForHowTo(state.sheet.id);
    if (!ex) return '<p class="empty">That exercise is missing from the library.</p>';
    const series = L.progressSeries(state.workouts, ex.id);
    const best = series.length ? series.reduce(function (a, b) { return b.bestWeight > a.bestWeight ? b : a; }) : null;
    const charts = series.length >= 2
      ? '<div class="section-head"><h2>Volume</h2></div>' + trendSVG(series.map(function (point) { return point.volume; })) +
        '<div class="section-head"><h2>Est. 1RM</h2></div>' + trendSVG(series.map(function (point) { return point.est1rm; }))
      : '<p class="footnote tight">Log this exercise twice and a chart of volume and estimated 1RM shows up here.</p>';
    const alts = (ex.alternatives || []).map(function (name) {
      const match = state.session ? L.resolveExerciseByName(Lib.all, name) : null;
      if (!match || !L.availableForEquipment(match, state.plan.equipment) || !hasDemo(match)) return '';
      const fitted = fittedExercise(match);
      if (!sameId(match.id, ex.id) &&
          !(state.sessionExercises || []).some(function (item) { return sameId(item.id, match.id); })) {
        return '<button class="log-row lib-row" data-action="do-swap" data-id="' + esc(match.id) + '">' +
          exerciseVisual(fitted, 'sm') +
          '<span class="choice-copy"><strong>' + esc(fitted.name) + '</strong><small>Alternative</small></span></button>';
      }
      if (sameId(match.id, ex.id)) {
        /* Chair Dip aliases to Bench Dip. Offer the home name instead of hiding the swap. */
        if (String(name || '').toLowerCase() === String(ex.name || '').toLowerCase()) return '';
        if (!L.availableForEquipment({ name: name }, state.plan.equipment)) return '';
        return '<button class="log-row" data-action="swap-name" data-name="' + esc(name) + '"><span class="choice-copy"><strong>' + esc(name) + '</strong><small>Alternative</small></span></button>';
      }
      return '';
    }).join('');
    return '<h1 style="font-size:28px">' + esc(ex.name) + '</h1>' +
      exerciseVisual(ex, 'lg') +
      '<div class="muscle-pills" style="margin:12px 0">' + (ex.muscles || []).map(function (muscle) {
      return '<span class="pill">' + esc(muscle) + '</span>';
    }).join('') + (exercisePlace(ex) ? '<span class="pill">' + esc(exercisePlace(ex)) + '</span>' : '') + '</div>' +
      muscleSVG(ex.muscles) +
      '<div class="section-head"><h2>How to</h2></div><p>' + esc(ex.description || 'Move with control through a full range.') + '</p>' +
      (ex.cue ? '<div class="banner banner-ok"><strong>Cue. </strong>' + esc(ex.cue) + '</div>' : '') +
      (best ? '<p class="footnote tight">Best set ' + esc(displayWeight(best.bestWeight)) + ' ' + esc(state.unit) + ' × ' + best.bestReps + '</p>' : '') +
      charts +
      '<button class="btn btn-secondary" style="margin-top:12px" data-action="open-video" data-id="' + esc(ex.id) + '" data-name="' + esc(ex.name) + '">Watch a form video</button>' +
      (state.session && alts ? '<div class="section-label">Swap options</div><div class="group">' + alts + '</div>' : '') +
      '<button class="btn btn-quiet" data-action="open-progress" data-id="' + esc(ex.id) + '">Full progress</button>';
  }

  function exerciseForHowTo(id) {
    const found = sessionExercise(id) || Lib.byId[id] || Lib.all.find(function (ex) { return sameId(ex.id, id); });
    return fittedExercise(found);
  }

  function pickSheet() {
    const q = (state.sheet.query || '').toLowerCase();
    let html = '<label class="search"><span class="sr-only">Search</span><input id="sheet-search" type="search" placeholder="Search" value="' + esc(state.sheet.query || '') + '"></label>';
    if (state.sheet.type === 'swap') {
      const current = sessionExercise(state.sheet.id);
      const alts = (current && current.alternatives) || [];
      if (alts.length && !q) {
        const suggested = alts.map(function (name) {
          const match = L.resolveExerciseByName(Lib.all, name);
          if (!match || !current || !L.availableForEquipment(match, state.plan.equipment) || !hasDemo(match)) return '';
          const fitted = fittedExercise(match);
          if (!sameId(match.id, current.id) &&
              !state.sessionExercises.some(function (item) { return sameId(item.id, match.id); })) {
            return '<button class="log-row lib-row" data-action="do-swap" data-id="' + esc(match.id) + '">' +
              exerciseVisual(fitted, 'sm') +
              '<span class="choice-copy"><strong>' + esc(fitted.name) + '</strong><small>Alternative</small></span></button>';
          }
          if (sameId(match.id, current.id) && String(name || '').toLowerCase() !== String(current.name || '').toLowerCase() &&
              L.availableForEquipment({ name: name }, state.plan.equipment)) {
            return '<button class="log-row" data-action="swap-name" data-name="' + esc(name) + '"><span class="choice-copy"><strong>' + esc(name) + '</strong></span></button>';
          }
          return '';
        }).join('');
        if (suggested) html += '<div class="section-label">Suggested</div><div class="group">' + suggested + '</div>';
      }
    }
    const list = availableLibrary().filter(function (ex) {
      if (!q) return true;
      return ex.name.toLowerCase().indexOf(q) !== -1 || (ex.muscles || []).join(' ').toLowerCase().indexOf(q) !== -1;
    }).slice(0, 30);
    const rows = list.map(function (ex) {
      const action = state.sheet.type === 'swap' ? 'do-swap' : 'do-add';
      return '<button class="log-row lib-row" data-action="' + action + '" data-id="' + esc(ex.id) + '">' + exerciseVisual(ex, 'sm') + '<span class="choice-copy"><strong>' + esc(ex.name) + '</strong><small>' + esc((ex.muscles || []).slice(0, 3).join(', ')) + '</small></span></button>';
    }).join('');
    html += '<div class="section-label">Library</div>' + (rows ? '<div class="group">' + rows + '</div>' : '<p class="empty">No matches.</p>');
    return html;
  }

  function absSheet() {
    const abs = Lib.abs.filter(function (ex) { return L.availableForEquipment(ex, state.plan.equipment) && hasDemo(ex); });
    const rows = abs.length ? abs.map(function (ex) {
      const added = state.sessionExercises.some(function (item) { return sameId(item.id, ex.id); });
      return '<button class="log-row" data-action="do-add" data-id="' + esc(ex.id) + '"' + (added ? ' disabled' : '') + '><span class="choice-copy"><strong>' + esc(ex.name) + '</strong><small>' + (added ? 'Added' : esc(ex.sets + ' × ' + ex.reps)) + '</small></span></button>';
    }).join('') : '<p class="empty">No core finishers match this equipment. Add one from the library.</p>';
    return '<div class="group">' + rows + '</div>' + (abs.length ? '<button class="btn btn-primary" style="margin-top:12px" data-action="add-all-abs">Add all core exercises</button>' : '');
  }

  function historySheet() {
    const workout = state.workouts[state.sheet.index];
    if (!workout) return '<p class="empty">That session is gone.</p>';
    const blocks = (workout.exercises || []).map(function (ex) {
      const sets = (ex.completedSets || []).filter(function (set) { return set && (set.reps || set.weight); });
      if (!sets.length) return '';
      return '<div class="section-label">' + esc(exerciseName(ex)) + '</div><div class="group">' + sets.map(function (set, index) {
        const text = Number(set.weight) > 0 ? esc(displayWeight(set.weight)) + ' ' + esc(state.unit) + ' × ' + esc(set.reps) : esc(set.reps) + ' reps';
        return '<div class="log-row static"><span class="choice-copy"><strong>Set ' + (index + 1) + '</strong></span><span>' + text + '</span></div>';
      }).join('') + '<button class="add-row" data-action="open-progress" data-id="' + esc(ex.id) + '">Progress</button></div>';
    }).join('');
    return '<p class="lede">' + esc(formatWhen(workout.date)) + ' · ' + (workout.durationMin || 0) + ' min · ' + esc(shownVolume(workout.totalVolume || L.volumeOf(workout))) + ' ' + esc(state.unit) + '</p>' +
      (workout.notes ? '<div class="banner banner-ok">' + esc(workout.notes) + '</div>' : '') +
      blocks +
      '<button class="btn btn-quiet danger-text" data-action="delete-workout" data-index="' + state.sheet.index + '">Delete session</button>';
  }

  function progressSheet() {
    const series = L.progressSeries(state.workouts, state.sheet.id);
    const name = (series[0] && series[0].name) || exerciseName({ id: state.sheet.id });
    if (!series.length) return '<h1 style="font-size:28px">' + esc(name) + '</h1><p class="lede">No sets logged for this exercise yet.</p>';
    const best = series.reduce(function (a, b) { return (b.bestWeight > a.bestWeight || (b.bestWeight === a.bestWeight && b.bestReps > a.bestReps)) ? b : a; });
    return '<h1 style="font-size:28px">' + esc(name) + '</h1><div class="card hero-card" style="margin-top:12px"><p class="eyebrow">Best set</p><p class="hero-number" style="font-size:32px">' + esc(displayWeight(best.bestWeight) || best.bestReps) + '</p><p class="hero-unit">' + (best.bestWeight > 0 ? esc(state.unit) + ' × ' + best.bestReps : 'reps') + '</p></div>' +
      (series.length >= 2
        ? '<div class="section-head"><h2>Volume</h2></div>' + trendSVG(series.map(function (point) { return point.volume; })) + '<p class="footnote tight">Sum of weight × reps each session.</p><div class="section-head"><h2>Est. 1RM</h2></div>' + trendSVG(series.map(function (point) { return point.est1rm; }))
        : '<p class="footnote">One more session and this becomes a chart.</p>') +
      '<div class="section-label">Sessions</div><div class="group">' + series.slice().reverse().map(function (point) {
        return '<div class="log-row"><span class="choice-copy"><strong>' + esc(formatWhen(point.date)) + '</strong><small>' + esc(shownVolume(point.volume)) + ' ' + esc(state.unit) + ' volume</small></span><span>' + esc(displayWeight(point.bestWeight)) + ' × ' + point.bestReps + '</span></div>';
      }).join('') + '</div>';
  }

  function renderDialog() {
    const root = document.getElementById('dialog');
    if (!state.dialog) {
      root.innerHTML = '';
      return;
    }
    root.innerHTML = '<div class="confirm-overlay"><div class="dialog" role="alertdialog" aria-modal="true"><h2>' + esc(state.dialog.title) + '</h2><p>' + esc(state.dialog.message) + '</p><div class="dialog-actions"><button type="button" data-action="confirm-no">Cancel</button><button type="button" class="' + (state.dialog.danger ? 'danger' : '') + '" data-action="confirm-yes">' + esc(state.dialog.confirm || 'Confirm') + '</button></div></div></div>';
  }

  function ask(options) {
    state.dialog = options;
    renderDialog();
  }

  function closeSheet() {
    if (state.sheet && state.sheet.back && state.sheet.back !== 'closed') {
      state.sheet = state.sheet.back;
    } else state.sheet = null;
    renderChrome();
  }

  function openLog(id, index, slot) {
    const resolvedSlot = slot == null ? state.sessionExercises.findIndex(function (ex) { return sameId(ex.id, id); }) : slot;
    const ex = resolvedSlot >= 0 ? state.sessionExercises[resolvedSlot] : sessionExercise(id);
    if (!ex) return;
    state.sheet = { type: 'log', id: ex.id, index: index, slot: resolvedSlot, followSlot: true, weight: '', reps: '', suggestion: '', editing: false, name: '' };
    applyLogExercise(ex, index, resolvedSlot, true);
    renderChrome();
    const input = document.getElementById('log-weight');
    if (input) input.focus();
  }

  function applyLogExercise(ex, index, slot, preferLogged) {
    const log = findLog(ex.id);
    const existing = log && log.completedSets ? log.completedSets[index] : null;
    let weight = '';
    let reps = '';
    let editing = false;
    if (preferLogged && L.isLoggedSet(existing)) {
      weight = displayWeight(existing.weight);
      reps = String(existing.reps || '');
      editing = true;
    } else if (!preferLogged && state.sheet && state.sheet.editing && sameId(state.sheet.id, ex.id)) {
      weight = state.sheet.weight;
      reps = state.sheet.reps;
      editing = true;
    } else {
      const target = targetForSet(ex, index);
      if (target) {
        weight = String(target.display);
        reps = String(target.reps);
      } else {
        reps = String(L.lowRep(ex.reps));
      }
      state.sheet.target = target;
    }
    const target = state.sheet.target || targetForSet(ex, index);
    state.sheet.type = 'log';
    state.sheet.id = ex.id;
    state.sheet.name = ex.name;
    state.sheet.index = index;
    state.sheet.slot = slot;
    state.sheet.followSlot = true;
    state.sheet.weight = weight;
    state.sheet.reps = reps;
    state.sheet.editing = editing;
    state.sheet.target = editing ? null : (state.sheet.target || target);
    state.sheet.suggestion = state.sheet.target ? state.sheet.target.text : '';
  }

  function readLogFields() {
    const weight = document.getElementById('log-weight');
    const reps = document.getElementById('log-reps');
    if (weight && state.sheet) state.sheet.weight = weight.value;
    if (reps && state.sheet) state.sheet.reps = reps.value;
  }

  function commitSet(id, index, weightKg, reps) {
    const ex = (state.sheet && state.sheet.slot != null && state.sessionExercises[state.sheet.slot]) || sessionExercise(id);
    const exerciseId = ex ? ex.id : id;
    const log = ensureLog(exerciseId);
    while (log.completedSets.length <= index) log.completedSets.push(null);
    const editing = !L.shouldStartRest(log.completedSets[index]);
    log.completedSets[index] = {
      weight: weightKg,
      reps: reps,
      timestamp: Date.now(),
      exerciseId: exerciseId,
      name: ex ? ex.name : log.name
    };
    if (ex) log.name = ex.name;
    const finished = loggedSetCount(log) >= L.setCount(log, ex);
    if (!editing && finished) {
      state.openId = nextIncompleteId(exerciseId);
      state.scrollToId = state.openId;
    } else state.openId = exerciseId;
    saveActive();
    unlockAudio();
    state.sheet = null;
    if (editing) {
      render({ keepScroll: true });
      toast('Set updated');
      return;
    }
    state.pulseSet = { id: exerciseId, index: index };
    clearTimeout(state.pulseTimer);
    state.pulseTimer = setTimeout(function () {
      state.pulseSet = null;
    }, 900);
    if (maybeAdvanceFromWarmup()) return;
    const restFor = ex && ex.rest != null ? Number(ex.rest) : 90;
    const cue = upcomingCue(exerciseId);
    if (restFor > 0) startRest(Math.max(10, restFor), ex ? ex.name : 'Rest', cue);
    else if (cue) {
      state.openId = cue.id;
      state.scrollToId = cue.id;
    }
    render({ keepScroll: true });
  }

  function upcomingCue(currentId) {
    const list = state.sessionExercises;
    if (!list.length) return null;
    const start = Math.max(0, list.findIndex(function (ex) { return sameId(ex.id, currentId); }));
    for (let step = 0; step < list.length; step += 1) {
      const ex = list[(start + step) % list.length];
      if (!inSessionPhase(ex)) continue;
      const log = findLog(ex.id);
      const total = L.setCount(log, ex);
      const sets = (log && log.completedSets) || [];
      for (let i = 0; i < total; i += 1) {
        if (!L.isLoggedSet(sets[i])) return { id: ex.id, label: ex.name + ' · Set ' + (i + 1) };
      }
    }
    return null;
  }

  function beginSession(type, exercises, extra) {
    const meta = extra || {};
    if (state.rest) stopRest();
    const mode = (meta.plan && meta.plan.mode) || meta.mode || (type === 'plan' ? state.area : 'strength');
    const prepared = L.withWarmup(exercises, availableLibrary(), {
      mode: mode,
      day: meta.plan && meta.plan.day,
      seed: (meta.plan && (meta.plan.week * 17 + meta.plan.slot * 5 + (meta.plan.blockIndex || 0))) || Date.now() % 997,
      skipWarmup: !!meta.skipWarmup
    });
    const warmCount = prepared.filter(function (ex) { return ex.phase === 'warmup'; }).length;
    state.dayType = type;
    state.sessionExercises = prepared;
    state.startTime = Date.now();
    state.sessionPhase = warmCount ? 'warmup' : 'main';
    state.openId = prepared[0] && prepared[0].id;
    state.session = {
      date: new Date().toISOString(),
      type: type,
      typeName: meta.typeName || routineTitle(type),
      exercises: prepared.map(function (ex) {
        return { id: ex.id, name: ex.name, muscles: ex.muscles || [], phase: ex.phase || 'main', completedSets: [] };
      }),
      startTime: state.startTime,
      durationMin: 0,
      totalVolume: 0,
      notes: '',
      extraExercises: [],
      hasWarmup: warmCount > 0,
      sessionPhase: state.sessionPhase
    };
    if (meta.plan) state.session.plan = meta.plan;
    state.section = 'train';
    saveActive();
    render();
    toast(warmCount ? 'Warm-up first · ' + state.session.typeName : state.session.typeName + ' started');
  }

  function startWorkout(type) {
    const exercises = L.adaptExercisesForEquipment(L.resolveSessionExercises({
      dayType: type,
      workout: {},
      programs: Lib.programs,
      templates: state.templates
    }), availableLibrary(), state.plan.equipment);
    if (!exercises.length) {
      toast('That routine has no exercises for this equipment.');
      return;
    }
    beginSession(type, exercises, { mode: 'strength' });
  }

  function startFeatured(type) {
    const exercises = type === 'home-strength'
      ? L.homeStrengthSession(availableLibrary(), state.plan.equipment)
      : L.loadedMobilitySession(availableLibrary(), state.plan.equipment);
    if (!exercises.length) {
      toast('That routine has no exercises for this equipment.');
      return;
    }
    beginSession(type, exercises, {
      mode: 'strength',
      typeName: type === 'home-strength' ? 'Home strength' : 'Loaded mobility'
    });
  }

  function startPlan() {
    syncPlan();
    const chosen = state.section === 'preview' ? state.preview : null;
    let view;
    if (chosen) {
      view = { built: sessionAt(chosen.week, chosen.slot, state.area, chosen.day || null) };
    } else if (state.area === 'strength' && state.sheet && state.sheet.type === 'cal-day' && state.sheet.dayType) {
      const week = Math.min(4, L.blockWeek(state.plan, new Date()));
      view = { built: sessionAt(week, 0, 'strength', state.sheet.dayType) };
    } else {
      view = currentBuilt();
    }
    if (!view.built.exercises.length) {
      toast('That plan has no exercises yet.');
      return;
    }
    state.preview = null;
    state.sheet = null;
    beginSession('plan', view.built.exercises, {
      typeName: view.built.title,
      plan: {
        blockIndex: state.plan.blockIndex,
        week: view.built.week,
        slot: view.built.slot,
        day: view.built.day || null,
        goal: state.plan.goal,
        split: state.plan.split,
        mode: state.area,
        emphasis: state.plan.emphasis.slice()
      }
    });
  }

  function addExerciseToSession(ex) {
    if (!L.availableForEquipment(ex, state.plan.equipment)) {
      toast('That move needs equipment you did not pick.');
      return;
    }
    if (state.sessionExercises.some(function (item) { return sameId(item.id, ex.id); })) {
      toast('Already in this workout.');
      return;
    }
    const copy = L.clone(ex);
    state.sessionExercises.push(copy);
    state.session.exercises.push({ id: copy.id, name: copy.name, completedSets: [], customSets: copy.sets });
    if (!state.session.extraExercises) state.session.extraExercises = [];
    state.session.extraExercises.push(copy);
    state.openId = copy.id;
    state.scrollToId = copy.id;
    state.sheet = null;
    saveActive();
    render({ keepScroll: true });
    toast('Added ' + copy.name);
  }

  function stampSets(log, exerciseId) {
    (log && log.completedSets || []).forEach(function (set) {
      if (set && set.exerciseId == null) set.exerciseId = exerciseId;
    });
  }

  /* Keep rest "next" cues pointing at a live exercise after a swap changes ids/names. */
  function refreshRestAfterSwap(oldId, nextEx) {
    if (!state.rest || !nextEx) return;
    if (state.rest.next && sameId(state.rest.next.id, oldId)) {
      const setMatch = String(state.rest.next.label || '').match(/·\s*Set\s+(\d+)/i);
      state.rest.next = {
        id: nextEx.id,
        label: nextEx.name + (setMatch ? ' · Set ' + setMatch[1] : '')
      };
    } else if (state.rest.next) {
      const live = sessionExercise(state.rest.next.id);
      if (!live) state.rest.next = upcomingCue(nextEx.id);
      else {
        const setMatch = String(state.rest.next.label || '').match(/·\s*Set\s+(\d+)/i);
        state.rest.next = {
          id: live.id,
          label: live.name + (setMatch ? ' · Set ' + setMatch[1] : '')
        };
      }
    }
    renderRest(false);
  }

  function swapTo(ex) {
    const oldId = state.sheet && (state.sheet.swapId != null ? state.sheet.swapId : state.sheet.id);
    if (oldId == null) return;
    if (!L.availableForEquipment(ex, state.plan.equipment)) {
      toast('That move needs equipment you did not pick.');
      return;
    }
    ex = fittedExercise(ex);
    if (sameId(ex.id, oldId)) {
      closeSheet();
      return;
    }
    if (state.sessionExercises.some(function (item) { return sameId(item.id, ex.id); })) {
      toast('That exercise is already in this workout.');
      return;
    }
    const index = state.sessionExercises.findIndex(function (item) { return sameId(item.id, oldId); });
    if (index < 0) return;
    const previous = state.sessionExercises[index];
    const previousName = previous.name;
    const log = findLog(oldId);
    stampSets(log, oldId);
    const next = L.clone(ex);
    /* Keep warm-up vs main placement and any per-slot set count the user already chose. */
    next.phase = previous.phase === 'warmup' ? 'warmup' : 'main';
    delete next.hidePhoto;
    delete next.mediaId;
    state.sessionExercises[index] = next;
    if (state.rest && state.rest.name === previousName) state.rest.name = next.name;
    if (log) {
      log.id = next.id;
      log.name = next.name;
      log.phase = next.phase;
      log.muscles = next.muscles || [];
    }
    if (state.session.extraExercises && state.session.extraExercises.length) {
      const extraIndex = state.session.extraExercises.findIndex(function (item) { return sameId(item.id, oldId); });
      if (extraIndex >= 0) state.session.extraExercises[extraIndex] = L.clone(next);
    }
    if (state.pulseSet && sameId(state.pulseSet.id, oldId)) state.pulseSet.id = next.id;
    if (sameId(state.openId, oldId)) {
      state.openId = next.id;
      state.scrollToId = next.id;
    }
    if (sameId(state.scrollToId, oldId)) state.scrollToId = next.id;
    if (state.session.overrides) delete state.session.overrides[oldId];
    refreshRestAfterSwap(oldId, next);
    const reopen = state.sheet && state.sheet.type === 'log' && state.sheet.slot === index;
    const setIndex = reopen ? state.sheet.index : null;
    state.sheet = null;
    saveActive();
    render({ keepScroll: true });
    if (reopen) openLog(next.id, setIndex, index);
    toast('Swapped to ' + next.name);
  }

  function swapToName(name) {
    const sourceId = state.sheet && (state.sheet.swapId != null ? state.sheet.swapId : state.sheet.id);
    const known = L.resolveExerciseByName(Lib.all, name) ||
      Lib.library.find(function (ex) { return ex.name.toLowerCase() === name.toLowerCase(); });
    if (known && !L.availableForEquipment(known, state.plan.equipment)) {
      toast('That move needs equipment you did not pick.');
      return;
    }
    if (!known && !L.availableForEquipment({ name: name }, state.plan.equipment)) {
      toast('That move needs equipment you did not pick.');
      return;
    }
    if (known && sourceId != null && !sameId(known.id, sourceId)) {
      if (state.sessionExercises.some(function (item) { return sameId(item.id, known.id); })) {
        toast('That exercise is already in this workout.');
        return;
      }
      swapTo(known);
      return;
    }
    if (known && sourceId != null && sameId(known.id, sourceId)) {
      const current = sessionExercise(sourceId);
      if (!current || current.name.toLowerCase() === String(name || '').toLowerCase()) {
        closeSheet();
        return;
      }
      /* Alias labels such as Chair Dip are the same move. Keep the demo and coaching. */
      const previousAlias = current.name;
      current.name = name;
      if (state.rest && state.rest.name === previousAlias) state.rest.name = name;
      const aliasLog = findLog(current.id);
      if (aliasLog) aliasLog.name = name;
      if (!state.session.overrides) state.session.overrides = {};
      state.session.overrides[current.id] = { name: name };
      saveActive();
      state.sheet = null;
      render({ keepScroll: true });
      toast('Swapped to ' + name);
      return;
    }
    if (sourceId == null) return;
    const ex = sessionExercise(sourceId);
    if (!ex) return;
    const previous = ex.name;
    const slot = state.sessionExercises.findIndex(function (item) { return sameId(item.id, ex.id); });
    ex.name = name;
    /* Drop previous demo + coaching copy so How to / Video / muscles do not describe the old move. */
    ex.hidePhoto = true;
    delete ex.mediaId;
    ex.muscles = [];
    ex.cue = '';
    ex.category = '';
    ex.alternatives = [];
    if (state.rest && state.rest.name === previous) state.rest.name = name;
    ex.description = 'Replacement for ' + previous + '. Keep the same sets and rest.';
    const log = findLog(ex.id);
    stampSets(log, ex.id);
    if (log) {
      log.name = name;
      log.muscles = [];
    }
    if (!state.session.overrides) state.session.overrides = {};
    state.session.overrides[ex.id] = {
      name: name,
      description: ex.description,
      cue: '',
      muscles: [],
      hidePhoto: true
    };
    refreshRestAfterSwap(ex.id, ex);
    const reopen = state.sheet && state.sheet.type === 'log' && state.sheet.slot === slot;
    const setIndex = reopen ? state.sheet.index : null;
    state.sheet = null;
    saveActive();
    render({ keepScroll: true });
    if (reopen) openLog(ex.id, setIndex, slot);
    toast('Swapped to ' + name);
  }

  function discardSession() {
    stopRest();
    state.session = null;
    state.sessionExercises = [];
    state.dayType = null;
    state.startTime = null;
    state.openId = null;
    state.sessionPhase = 'main';
    state.sheet = null;
    localStorage.removeItem('gymActiveState');
    if (elapsedTimer) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }
    state.section = 'train';
    render();
    toast('Workout discarded');
  }

  function openTemplate(existing) {
    const source = existing
      ? { id: existing.id, name: existing.name, exercises: existing.exercises.map(L.clone), editing: true }
      : { id: null, name: '', exercises: [], editing: false };
    state.draft = source;
    state.draftSnapshot = JSON.stringify(source);
    state.template = { page: 'edit', query: '' };
    renderOverlay();
  }

  function saveTemplate() {
    const nameInput = document.getElementById('draft-name');
    if (nameInput) state.draft.name = nameInput.value;
    const name = state.draft.name.trim() || 'Custom workout';
    if (!state.draft.exercises.length) {
      toast('Add an exercise first.');
      return;
    }
    if (state.draft.editing) {
      const template = state.templates.find(function (item) { return item.id === state.draft.id; });
      if (template) {
        template.name = name;
        template.exercises = state.draft.exercises;
      }
    } else {
      state.templates.unshift({ id: 'custom_' + Date.now(), name: name, exercises: state.draft.exercises });
    }
    saveTemplates();
    state.template = null;
    state.draft = null;
    render();
    toast('Routine saved');
  }

  function startRest(seconds, name, cue) {
    const total = Math.max(10, seconds || 90);
    state.rest = {
      total: total,
      remaining: total,
      paused: false,
      name: name || 'Rest',
      next: cue || null,
      endsAt: Date.now() + total * 1000
    };
    ensureRestTicker();
    saveActive();
    renderRest(true);
    document.body.classList.add('resting');
  }

  function ensureRestTicker() {
    if (restTimer) return;
    restTimer = setInterval(tickRest, 250);
  }

  function tickRest() {
    if (!state.rest || state.rest.paused) return;
    state.rest.remaining = Math.max(0, Math.ceil((state.rest.endsAt - Date.now()) / 1000));
    paintRest();
    if (state.rest.remaining <= 0) completeRest();
  }

  function renderRest(rebuild) {
    const bar = document.getElementById('restbar');
    if (!state.rest || state.rest.remaining <= 0) {
      bar.hidden = true;
      document.body.classList.remove('resting');
      return;
    }
    bar.hidden = false;
    document.body.classList.add('resting');
    if (rebuild || !document.getElementById('rest-count')) {
      bar.innerHTML = '<div class="rest-main"><div class="rest-ring"><svg viewBox="0 0 44 44"><circle class="track" cx="22" cy="22" r="18"></circle><circle id="rest-ring" class="val" cx="22" cy="22" r="18" stroke-dasharray="' + CIRC + '"></circle></svg></div>' +
        '<div class="rest-copy"><strong id="rest-count" class="rest-time"></strong><small id="rest-next">Rest</small></div></div>' +
        '<div class="rest-actions"><button type="button" data-action="adjust-rest" data-dir="-15">−15</button><button type="button" data-action="pause-rest" id="rest-pause">Pause</button><button type="button" data-action="adjust-rest" data-dir="15">+15</button><button type="button" class="go" data-action="skip-rest">Skip</button></div>';
    }
    paintRest();
  }

  function paintRest() {
    const count = document.getElementById('rest-count');
    const ring = document.getElementById('rest-ring');
    const label = document.getElementById('rest-next');
    const pause = document.getElementById('rest-pause');
    if (!count || !state.rest) return;
    count.textContent = L.formatRest(state.rest.remaining);
    count.classList.toggle('soon', state.rest.remaining <= 10);
    if (label) label.textContent = state.rest.next ? 'Next · ' + state.rest.next.label : (state.rest.name || 'Rest');
    if (pause) pause.textContent = state.rest.paused ? 'Resume' : 'Pause';
    if (ring) {
      const pct = state.rest.total ? state.rest.remaining / state.rest.total : 0;
      ring.setAttribute('stroke-dashoffset', String(CIRC * (1 - Math.max(0, Math.min(1, pct)))));
      ring.style.stroke = state.rest.remaining <= 10 ? 'var(--orange)' : 'var(--green)';
    }
  }

  function completeRest() {
    const next = state.rest && state.rest.next;
    stopRest();
    playBeep();
    if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    if (notificationsActive()) {
      try {
        const note = new Notification('Rest complete', { body: next ? next.label : 'Time for the next set.', icon: 'icon-192.png' });
        note.onclick = function () { window.focus(); };
      } catch (e) {}
    }
    if (next) {
      state.openId = next.id;
      state.scrollToId = next.id;
    }
    toast(next ? next.label : 'Rest complete');
    render();
  }

  function stopRest() {
    state.rest = null;
    if (restTimer) {
      clearInterval(restTimer);
      restTimer = null;
    }
    const bar = document.getElementById('restbar');
    if (bar) bar.hidden = true;
    document.body.classList.remove('resting');
    saveActive();
  }

  function ensureElapsed() {
    if (!state.session) {
      if (elapsedTimer) {
        clearInterval(elapsedTimer);
        elapsedTimer = null;
      }
      return;
    }
    if (elapsedTimer) return;
    elapsedTimer = setInterval(function () {
      const el = document.getElementById('elapsed');
      if (el && state.startTime) el.textContent = L.formatElapsed(Date.now() - state.startTime);
    }, 1000);
  }

  function refreshLibraryList() {
    const list = document.getElementById('library-list');
    const count = document.getElementById('library-count');
    if (list) list.innerHTML = libraryListHTML();
    if (count) count.textContent = filteredLibrary().length + ' exercises';
    document.querySelectorAll('[data-action="filter"]').forEach(function (button) {
      button.setAttribute('aria-pressed', button.dataset.filter === state.filter ? 'true' : 'false');
    });
  }

  function refreshPickList() {
    if (!state.template || state.template.page !== 'pick') return;
    const list = document.getElementById('pick-list');
    if (!list) return;
    const q = (state.template.query || '').toLowerCase();
    const matches = availableLibrary().filter(function (ex) {
      return !q || ex.name.toLowerCase().indexOf(q) !== -1;
    }).slice(0, 40);
    list.innerHTML = matches.map(function (ex) {
      return '<button class="log-row" data-action="template-add" data-id="' + esc(ex.id) + '"><span class="choice-copy"><strong>' + esc(ex.name) + '</strong><small>' + esc((ex.muscles || []).slice(0, 3).join(', ')) + '</small></span></button>';
    }).join('') || '<p class="empty">No matches.</p>';
  }

  function exportBackup() {
    const backup = L.buildBackup({
      workouts: state.workouts,
      templates: state.templates,
      unit: state.unit,
      weight: state.weight,
      plan: state.plan,
      schedule: state.schedule,
      seen: state.seen,
      streakMeta: state.streakMeta,
      profile: state.profile,
      friends: state.friends
    });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'stronglean_backup_' + Date.now() + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('Backup downloaded');
  }

  function importBackup(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = L.parseBackup(String(reader.result));
        ask({
          title: 'Replace history?',
          message: 'This imports ' + parsed.workouts.length + ' workouts and replaces the history on this device.',
          confirm: 'Import',
          danger: true,
          onYes: function () {
            state.workouts = parsed.workouts;
            saveWorkouts();
            if (parsed.templates) {
              state.templates = parsed.templates;
              saveTemplates();
            }
            if (parsed.settings.unit === 'kg' || parsed.settings.unit === 'lbs') {
              state.unit = parsed.settings.unit;
              localStorage.setItem('stronglean_unit', state.unit);
            }
            if (parsed.settings.weight) {
              const weight = parseFloat(parsed.settings.weight);
              if (Number.isFinite(weight)) {
                state.weight = weight;
                localStorage.setItem('user_weight', String(weight));
              }
            }
            if (parsed.settings.plan && typeof parsed.settings.plan === 'object') {
              state.plan = L.normalizePlan(parsed.settings.plan, new Date());
              savePlan();
            }
            if (parsed.settings.schedule && typeof parsed.settings.schedule === 'object') {
              state.schedule = L.normalizeSchedule(parsed.settings.schedule, state.plan);
              saveSchedule();
            } else {
              state.schedule = L.normalizeSchedule(state.schedule, state.plan);
              saveSchedule();
            }
            if (parsed.seen) {
              state.seen = parsed.seen;
              saveSeen();
            }
            if (parsed.streakMeta) {
              state.streakMeta = L.reconcileStreakMeta(state.workouts, parsed.streakMeta, new Date(), state.schedule);
              saveStreakMeta();
            }
            if (parsed.profile) {
              state.profile = L.normalizeProfile(parsed.profile, state.plan && state.plan.name);
              saveProfile();
            }
            if (parsed.friends) {
              state.friends = L.normalizeFriends(parsed.friends);
              saveFriends();
            }
            render();
            toast('Backup imported');
          }
        });
      } catch (error) {
        toast(error.message || 'Could not read that file.');
      }
    };
    reader.readAsText(file);
  }

  const actions = {
    stop: function () {},
    nav: function (el) {
      const section = el.dataset.section;
      if (!section) return;
      if (state.session && section !== 'train') {
        toast('Finish or discard the workout first.');
        state.section = 'train';
        state.sheet = null;
        state.menu = false;
        render();
        armHardwareBack();
        return;
      }
      state.section = section;
      state.sheet = null;
      state.menu = false;
      state.preview = null;
      render();
      saveActive();
      armHardwareBack();
    },
    start: function (el) {
      if (state.session) {
        toast('Finish or discard the workout in progress.');
        state.section = 'train';
        render();
        return;
      }
      if (el.dataset.type === 'plan') startPlan();
      else if (el.dataset.type === 'loaded-mobility' || el.dataset.type === 'home-strength') startFeatured(el.dataset.type);
      else startWorkout(el.dataset.type);
      armHardwareBack();
    },
    'open-menu': function () {
      state.menu = true;
      renderDrawer();
      armHardwareBack();
    },
    'close-menu': function () {
      state.menu = false;
      renderDrawer();
    },
    'set-area': function (el) {
      const area = el.dataset.area;
      if (area !== 'strength' && area !== 'mobility' && area !== 'cardio') return;
      state.area = area;
      state.menu = false;
      state.preview = null;
      /* Stay on Train if already training; otherwise land on Today. */
      if (state.section !== 'train' && state.section !== 'today') state.section = 'today';
      if (state.session) state.section = 'train';
      render();
      armHardwareBack();
    },
    'edit-setup': function () {
      state.setup = {
        name: state.plan.name || '',
        goal: state.plan.goal,
        split: state.plan.split,
        days: state.plan.days,
        equipment: L.normalizeGear(state.plan.equipment, false)
      };
      state.menu = false;
      state.section = 'setup';
      render();
    },
    'set-setup': function (el) {
      if (!state.setup) state.setup = { name: '', goal: 'strength', split: 'upper-lower', days: 4, equipment: [] };
      const field = el.dataset.field;
      if (field === 'goal' || field === 'split') state.setup[field] = el.dataset.value;
      else if (field === 'equipment') {
        const picked = Array.isArray(state.setup.equipment) ? state.setup.equipment.slice() : [];
        const value = el.dataset.value;
        const index = picked.indexOf(value);
        if (index >= 0) state.setup.equipment = picked.filter(function (item) { return item !== value; });
        else state.setup.equipment = picked.concat([value]);
      } else if (el.dataset.value === '3' || el.dataset.value === '4') state.setup.days = Number(el.dataset.value);
      const name = document.getElementById('setup-name');
      if (name) state.setup.name = name.value;
      render({ keepScroll: true });
    },
    'save-setup': function () {
      const name = document.getElementById('setup-name');
      const draft = state.setup || { name: '', goal: 'strength', split: 'upper-lower', days: 4, equipment: [] };
      if (name) draft.name = name.value;
      const equipment = L.normalizeGear(draft.equipment, false);
      if (!equipment.length) {
        toast('Pick the equipment you can use.');
        return;
      }
      const days = draft.days === 3 ? 3 : 4;
      const splitChanged = (draft.split || 'upper-lower') !== state.plan.split;
      const daysChanged = days !== state.plan.days;
      state.plan.name = String(draft.name || '').trim();
      state.plan.goal = draft.goal || 'strength';
      state.plan.split = draft.split || 'upper-lower';
      state.plan.days = days;
      state.plan.equipment = equipment;
      state.plan.gear = equipment.slice();
      state.plan.gearChosen = true;
      state.plan.onboarded = true;
      state.plan = L.normalizePlan(state.plan, new Date());
      state.plan.onboarded = true;
      state.plan.gearChosen = true;
      state.plan.name = String(draft.name || '').trim();
      state.plan.equipment = equipment;
      state.plan.gear = equipment.slice();
      if (state.session && (state.sessionExercises || []).some(function (ex) { return !L.availableForEquipment(ex, equipment); })) {
        state.session = null;
        state.sessionExercises = [];
        state.dayType = null;
        state.startTime = null;
        state.openId = null;
        localStorage.removeItem('gymActiveState');
      }
      if (!libraryFilterAllowed(state.filter)) state.filter = 'all';
      state.query = '';
      savePlan();
      state.profile = L.normalizeProfile(Object.assign({}, state.profile || {}, { name: state.plan.name || (state.profile && state.profile.name) }), state.plan.name);
      saveProfile();
      if (daysChanged || !state.schedule) {
        state.schedule = L.normalizeSchedule({
          weekdays: L.defaultWeekdays(state.plan.days),
          overrides: state.schedule && state.schedule.overrides || {},
          nextIndex: state.schedule && state.schedule.nextIndex || 0
        }, state.plan);
      } else {
        state.schedule = L.normalizeSchedule(state.schedule, state.plan);
      }
      if (splitChanged) state.schedule.nextIndex = 0;
      saveSchedule();
      state.section = 'today';
      state.area = 'strength';
      state.setup = null;
      render();
      toast('Saved');
    },
    'cal-prev': function () {
      const cursor = state.calendarCursor || { year: new Date().getFullYear(), month: new Date().getMonth() };
      cursor.month -= 1;
      if (cursor.month < 0) {
        cursor.month = 11;
        cursor.year -= 1;
      }
      state.calendarCursor = cursor;
      render({ keepScroll: true });
    },
    'cal-next': function () {
      const cursor = state.calendarCursor || { year: new Date().getFullYear(), month: new Date().getMonth() };
      cursor.month += 1;
      if (cursor.month > 11) {
        cursor.month = 0;
        cursor.year += 1;
      }
      state.calendarCursor = cursor;
      render({ keepScroll: true });
    },
    'cal-day': function (el) {
      const iso = el.dataset.date;
      if (!iso) return;
      const tip = L.suggestionForDate(state.schedule, state.plan, iso, state.workouts, new Date());
      state.sheet = {
        type: 'cal-day',
        date: iso,
        dayType: tip && tip.type ? tip.type : null
      };
      renderChrome();
    },
    'cal-set-type': function (el) {
      const type = el.dataset.type;
      if (!state.sheet || state.sheet.type !== 'cal-day' || !L.DAY_LABEL[type]) return;
      state.schedule = L.setScheduleDay(state.schedule, state.plan, state.sheet.date, { type: type });
      saveSchedule();
      state.sheet.dayType = type;
      render();
      renderChrome();
      toast(L.dayTypeLabel(type) + ' set');
    },
    'cal-skip': function () {
      if (!state.sheet || state.sheet.type !== 'cal-day') return;
      const tip = L.suggestionForDate(state.schedule, state.plan, state.sheet.date, state.workouts, new Date());
      if (tip && tip.status === 'skip') {
        state.schedule = L.setScheduleDay(state.schedule, state.plan, state.sheet.date, { clear: true });
      } else {
        state.schedule = L.setScheduleDay(state.schedule, state.plan, state.sheet.date, { skip: true });
      }
      saveSchedule();
      state.sheet = null;
      render();
      toast('Schedule updated');
    },
    'cal-reset': function () {
      if (!state.sheet || state.sheet.type !== 'cal-day') return;
      state.schedule = L.setScheduleDay(state.schedule, state.plan, state.sheet.date, { clear: true });
      saveSchedule();
      const tip = L.suggestionForDate(state.schedule, state.plan, state.sheet.date, state.workouts, new Date());
      state.sheet.dayType = tip && tip.type ? tip.type : null;
      render();
      renderChrome();
      toast('Back to default');
    },
    'cal-start': function () {
      if (!state.sheet || state.sheet.type !== 'cal-day') return;
      if (state.session) {
        toast('Finish or discard the workout in progress.');
        state.section = 'train';
        state.sheet = null;
        render();
        return;
      }
      if (!state.sheet.dayType) {
        toast('Pick a day type first.');
        return;
      }
      startPlan();
    },
    'cal-toggle-mode': function (el) {
      if (!state.sheet || state.sheet.type !== 'cal-day') return;
      const mode = el.dataset.mode;
      state.schedule = L.toggleScheduleMode(state.schedule, state.plan, state.sheet.date, mode);
      saveSchedule();
      const tip = L.suggestionForDate(state.schedule, state.plan, state.sheet.date, state.workouts, new Date());
      state.sheet.dayType = tip && tip.type ? tip.type : state.sheet.dayType;
      render();
      renderChrome();
      toast(L.modeDayLabel(mode === 'strength' ? 'strength' : mode) + (tip && tip.plannedModes && tip.plannedModes.indexOf(mode) >= 0 ? ' on' : ' off'));
    },
    'cal-start-mode': function (el) {
      const mode = el.dataset.mode;
      if (mode !== 'mobility' && mode !== 'cardio') return;
      if (state.session) {
        toast('Finish or discard the workout in progress.');
        state.section = 'train';
        state.sheet = null;
        render();
        return;
      }
      if (state.sheet && state.sheet.date) {
        const tip = L.suggestionForDate(state.schedule, state.plan, state.sheet.date, state.workouts, new Date());
        const modes = ((tip && tip.plannedModes) || []).slice();
        if (modes.indexOf(mode) < 0) modes.push(mode);
        state.schedule = L.setScheduleDay(state.schedule, state.plan, state.sheet.date, {
          type: tip && tip.type ? tip.type : undefined,
          modes: modes
        });
        saveSchedule();
      }
      state.area = mode;
      state.sheet = null;
      state.menu = false;
      document.body.classList.remove('area-strength', 'area-mobility', 'area-cardio');
      document.body.classList.add('area-' + mode);
      startPlan();
    },
    'open-schedule': function () {
      state.menu = false;
      state.sheet = { type: 'schedule' };
      renderChrome();
      armHardwareBack();
    },
    'open-streak': function () {
      state.menu = false;
      state.sheet = { type: 'streak' };
      renderChrome();
      armHardwareBack();
    },
    'open-friends': function () {
      state.menu = false;
      state.friendDraft = '';
      state.sheet = { type: 'friends' };
      renderChrome();
      armHardwareBack();
    },
    'copy-buddy-code': async function () {
      const code = L.encodeBuddyCard(myBuddyCard());
      if (!code) {
        toast('Could not build a code.');
        return;
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(code);
        else {
          const area = document.createElement('textarea');
          area.value = code;
          document.body.appendChild(area);
          area.select();
          document.execCommand('copy');
          area.remove();
        }
        toast('Code copied');
      } catch (err) {
        toast('Copy failed — select the code manually.');
      }
    },
    'refresh-buddy-card': function () {
      if (state.plan && state.plan.name) {
        state.profile = L.normalizeProfile(Object.assign({}, state.profile, { name: state.plan.name }), state.plan.name);
        saveProfile();
      }
      liveStreak();
      renderChrome();
      toast('Stats refreshed');
    },
    'add-friend': function () {
      const input = document.getElementById('friend-code');
      const raw = input ? input.value : state.friendDraft;
      const card = L.decodeBuddyCard(raw);
      if (!card) {
        toast('That code does not look right.');
        return;
      }
      if (state.profile && card.id === state.profile.id) {
        toast('That is your own code.');
        return;
      }
      state.friends = L.upsertFriend(state.friends, card);
      saveFriends();
      state.friendDraft = '';
      renderChrome();
      toast('Added ' + card.name);
    },
    'remove-friend': function (el) {
      const id = el.dataset.id;
      state.friends = state.friends.filter(function (friend) { return friend.id !== id; });
      saveFriends();
      renderChrome();
      toast('Removed');
    },
    'nudge-friend': async function (el) {
      const id = el.dataset.id;
      const friend = state.friends.find(function (item) { return item.id === id; });
      if (!friend) return;
      const me = myBuddyCard();
      const note = 'Hey ' + friend.name + ' — I am on a ' + me.streak + '-day StrongLean streak. Train with me today?';
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(note);
        else {
          const area = document.createElement('textarea');
          area.value = note;
          document.body.appendChild(area);
          area.select();
          document.execCommand('copy');
          area.remove();
        }
        friend.nudgedAt = new Date().toISOString();
        saveFriends();
        toast('Nudge copied');
      } catch (err) {
        toast('Could not copy nudge.');
      }
    },
    'schedule-preset': function (el) {
      const preset = el.dataset.preset;
      state.schedule = L.applyModeWeekdayPreset(state.schedule, state.plan, 'strength', preset);
      saveSchedule();
      refreshScheduleUI();
      toast('Lift days updated');
    },
    'schedule-mode-preset': function (el) {
      const mode = el.dataset.mode;
      const preset = el.dataset.preset;
      if (['strength', 'mobility', 'cardio'].indexOf(mode) < 0) return;
      state.schedule = L.applyModeWeekdayPreset(state.schedule, state.plan, mode, preset);
      saveSchedule();
      refreshScheduleUI();
    },
    'schedule-toggle-mode-day': function (el) {
      const mode = el.dataset.mode;
      const day = Number(el.dataset.day);
      if (['strength', 'mobility', 'cardio'].indexOf(mode) < 0) return;
      if (!Number.isFinite(day) || day < 0 || day > 6) return;
      const before = L.normalizeSchedule(state.schedule, state.plan);
      const next = L.toggleModeWeekday(state.schedule, state.plan, mode, day);
      if (mode === 'strength' && before.modeDays.strength.length === 1 && next.modeDays.strength.length === 1 && before.modeDays.strength[0] === next.modeDays.strength[0]) {
        toast('Keep at least one lift day.');
        return;
      }
      state.schedule = next;
      saveSchedule();
      refreshScheduleUI();
    },
    'schedule-toggle-day': function (el) {
      el.dataset.mode = 'strength';
      actions['schedule-toggle-mode-day'](el);
    },
    'open-plan': function () {
      state.preview = null;
      state.menu = false;
      state.section = 'plan';
      render();
      armHardwareBack();
    },
    'open-week': function (el) {
      state.preview = null;
      state.menu = false;
      state.planWeek = Number(el.dataset.week) || 1;
      state.section = 'week';
      render();
      armHardwareBack();
    },
    'open-preview': function (el) {
      const from = state.section === 'week' || state.section === 'train' || state.section === 'today'
        ? state.section
        : 'today';
      state.menu = false;
      state.preview = {
        week: Number(el.dataset.week) || 1,
        slot: Number(el.dataset.slot) || 0,
        from: from
      };
      state.section = 'preview';
      render();
      armHardwareBack();
    },
    back: function () {
      goBack();
      armHardwareBack();
    },
    'set-goal': function (el) {
      const goal = el.dataset.value;
      if (['strength', 'muscle', 'mobility', 'mixed'].indexOf(goal) < 0 || !state.plan) return;
      state.plan.goal = goal;
      savePlan();
      render({ keepScroll: true });
    },
    'set-days': function (el) {
      if (!state.plan) return;
      state.plan.days = el.dataset.value === '3' ? 3 : 4;
      savePlan();
      state.schedule = L.normalizeSchedule({
        weekdays: L.defaultWeekdays(state.plan.days),
        overrides: state.schedule && state.schedule.overrides || {},
        nextIndex: state.schedule && state.schedule.nextIndex || 0
      }, state.plan);
      saveSchedule();
      render({ keepScroll: true });
    },
    'open-template': function () { openTemplate(null); },
    'edit-template': function (el) {
      const template = state.templates.find(function (item) { return item.id === el.dataset.id; });
      if (template) openTemplate(template);
    },
    'close-template': function () {
      const nameInput = document.getElementById('draft-name');
      if (nameInput && state.draft) state.draft.name = nameInput.value;
      const dirty = state.draft && JSON.stringify(state.draft) !== state.draftSnapshot;
      if (dirty) {
        ask({
          title: 'Discard edits?',
          message: 'This routine has unsaved changes.',
          confirm: 'Discard',
          danger: true,
          onYes: function () {
            state.template = null;
            state.draft = null;
            render();
          }
        });
        return;
      }
      state.template = null;
      state.draft = null;
      renderChrome();
    },
    'save-template': saveTemplate,
    'template-pick': function () {
      const nameInput = document.getElementById('draft-name');
      if (nameInput) state.draft.name = nameInput.value;
      state.template.page = 'pick';
      state.template.query = '';
      renderOverlay();
      const search = document.getElementById('pick-search');
      if (search) search.focus();
    },
    'template-back': function () {
      state.template.page = 'edit';
      renderOverlay();
    },
    'template-add': function (el) {
      const ex = Lib.byId[idFrom(el)];
      if (!ex) return;
      if (!L.availableForEquipment(ex, state.plan.equipment)) {
        toast('That move needs equipment you did not pick.');
        return;
      }
      if (state.draft.exercises.some(function (item) { return sameId(item.id, ex.id); })) {
        toast('Already in this routine.');
        return;
      }
      state.draft.exercises.push(L.clone(ex));
      state.template.page = 'edit';
      renderOverlay();
    },
    'draft-remove': function (el) {
      state.draft.exercises.splice(Number(el.dataset.index), 1);
      renderOverlay();
    },
    'draft-move': function (el) {
      const index = Number(el.dataset.index);
      const dir = Number(el.dataset.dir);
      const next = index + dir;
      if (next < 0 || next >= state.draft.exercises.length) return;
      const item = state.draft.exercises.splice(index, 1)[0];
      state.draft.exercises.splice(next, 0, item);
      renderOverlay();
    },
    'draft-step': function (el) {
      const ex = state.draft.exercises[Number(el.dataset.index)];
      const dir = Number(el.dataset.dir);
      if (el.dataset.field === 'sets') ex.sets = Math.max(1, (ex.sets || 3) + dir);
      if (el.dataset.field === 'rest') ex.rest = Math.max(15, (ex.rest || 60) + dir);
      renderOverlay();
    },
    'delete-template': function () {
      ask({
        title: 'Delete routine?',
        message: 'Saved workouts stay. Only the routine is removed.',
        confirm: 'Delete',
        danger: true,
        onYes: function () {
          state.templates = state.templates.filter(function (item) { return item.id !== state.draft.id; });
          saveTemplates();
          state.template = null;
          state.draft = null;
          render();
        }
      });
    },
    'toggle-ex': function (el) {
      if (suppressExToggle) {
        suppressExToggle = false;
        return;
      }
      const id = idFrom(el);
      state.openId = sameId(state.openId, id) ? null : id;
      render({ keepScroll: true });
    },
    'start-main': function () {
      if (state.sessionPhase !== 'warmup') return;
      if (!warmupComplete()) return;
      enterMainWorkout();
    },
    'skip-warmup': function () {
      if (state.sessionPhase !== 'warmup') return;
      enterMainWorkout({ skipped: true });
    },
    'open-log': function (el) { openLog(idFrom(el), Number(el.dataset.index), el.dataset.slot == null ? null : Number(el.dataset.slot)); },
    'save-log': function () {
      readLogFields();
      const reps = parseInt(state.sheet.reps, 10);
      if (!(reps > 0)) {
        toast('Enter the reps you completed.');
        return;
      }
      const weight = state.sheet.weight === '' ? 0 : L.toKg(state.sheet.weight, state.unit);
      commitSet(state.sheet.id, state.sheet.index, weight, reps);
    },
    'log-target': function (el) {
      const id = idFrom(el);
      const index = Number(el.dataset.index);
      const slot = el.dataset.slot == null ? null : Number(el.dataset.slot);
      const ex = slot != null && state.sessionExercises[slot] ? state.sessionExercises[slot] : sessionExercise(id);
      const target = ex && targetForSet(ex, index);
      if (!ex || !target) {
        openLog(id, index, slot);
        return;
      }
      state.sheet = { type: 'log', id: ex.id, slot: slot, index: index };
      commitSet(ex.id, index, Number(target.weightKg) || 0, Number(target.reps) || 0);
    },
    'save-target': function () {
      const target = state.sheet && state.sheet.target;
      if (!target) {
        actions['save-log']();
        return;
      }
      commitSet(state.sheet.id, state.sheet.index, Number(target.weightKg) || 0, Number(target.reps) || 0);
    },
    'log-same': function (el) {
      const id = idFrom(el);
      const index = Number(el.dataset.index);
      const slot = el.dataset.slot == null ? null : Number(el.dataset.slot);
      const ex = slot != null && state.sessionExercises[slot] ? state.sessionExercises[slot] : sessionExercise(id);
      const prev = ex && previousNumbers(ex, index);
      if (!ex || !prev) {
        openLog(id, index, slot);
        return;
      }
      state.sheet = { type: 'log', id: ex.id, slot: slot, index: index };
      commitSet(ex.id, index, Number(prev.weight) || 0, Number(prev.reps) || 0);
    },
    'step-log': function (el) {
      readLogFields();
      const field = el.dataset.field === 'weight' ? 'weight' : 'reps';
      const input = document.getElementById(field === 'weight' ? 'log-weight' : 'log-reps');
      const dir = Number(el.dataset.dir);
      const step = field === 'weight' ? (state.unit === 'lbs' ? 5 : 2.5) : 1;
      const current = parseFloat(input.value) || 0;
      const next = Math.max(0, Math.round((current + dir * step) * 10) / 10);
      input.value = String(next);
      state.sheet[field] = input.value;
    },
    'sheet-unit': function (el) {
      readLogFields();
      const next = el.dataset.value;
      if (next === state.unit) return;
      const current = parseFloat(state.sheet.weight);
      if (Number.isFinite(current)) {
        const kg = L.toKg(current, state.unit);
        state.unit = next;
        state.sheet.weight = String(L.toDisplayWeight(kg, next));
      } else state.unit = next;
      localStorage.setItem('stronglean_unit', state.unit);
      renderChrome();
    },
    'add-set': function (el) {
      const id = idFrom(el);
      const ex = sessionExercise(id);
      const log = ensureLog(id);
      log.customSets = L.setCount(log, ex) + 1;
      saveActive();
      render({ keepScroll: true });
    },
    'remove-set': function (el) {
      const id = idFrom(el);
      const ex = sessionExercise(id);
      const log = ensureLog(id);
      const count = L.setCount(log, ex);
      if (count <= 1) return;
      log.customSets = count - 1;
      if (log.completedSets && log.completedSets.length > log.customSets) log.completedSets = log.completedSets.slice(0, log.customSets);
      saveActive();
      render({ keepScroll: true });
    },
    'remove-ex': function (el) {
      const id = idFrom(el);
      const log = findLog(id);
      const go = function () {
        state.sessionExercises = state.sessionExercises.filter(function (ex) { return !sameId(ex.id, id); });
        state.session.exercises = state.session.exercises.filter(function (ex) { return !sameId(ex.id, id); });
        if (state.session.extraExercises) {
          state.session.extraExercises = state.session.extraExercises.filter(function (ex) { return !sameId(ex.id, id); });
        }
        if (state.session.overrides) delete state.session.overrides[id];
        if (state.rest && state.rest.next && sameId(state.rest.next.id, id)) {
          state.rest.next = upcomingCue(state.openId);
          renderRest(false);
        }
        if (sameId(state.openId, id) || !sessionExercise(state.openId)) {
          const fallback = state.sessionExercises.find(inSessionPhase) || state.sessionExercises[0];
          state.openId = fallback ? fallback.id : null;
          state.scrollToId = state.openId;
        }
        if (sameId(state.scrollToId, id)) state.scrollToId = state.openId;
        if (!hasWarmupExercises() && state.sessionPhase === 'warmup') {
          state.sessionPhase = 'main';
          if (state.session) state.session.sessionPhase = 'main';
        }
        saveActive();
        render({ keepScroll: true });
      };
      if (log && loggedSetCount(log)) {
        ask({ title: 'Remove exercise?', message: 'Sets logged for it in this workout will be dropped.', confirm: 'Remove', danger: true, onYes: go });
      } else go();
    },
    'open-add': function () { state.sheet = { type: 'add', query: '' }; renderChrome(); },
    'open-abs': function () { state.sheet = { type: 'abs' }; renderChrome(); },
    'open-swap': function (el) {
      const id = idFrom(el);
      const slot = el.dataset.slot == null ? state.sessionExercises.findIndex(function (ex) { return sameId(ex.id, id); }) : Number(el.dataset.slot);
      state.sheet = { type: 'swap', id: id, swapId: id, slot: slot, query: '' };
      renderChrome();
    },
    'do-add': function (el) {
      const ex = Lib.byId[idFrom(el)] || Lib.abs.find(function (item) { return sameId(item.id, idFrom(el)); });
      if (ex) addExerciseToSession(ex);
    },
    'add-all-abs': function () {
      let added = 0;
      Lib.abs.forEach(function (ex) {
        if (!L.availableForEquipment(ex, state.plan.equipment)) return;
        if (state.sessionExercises.some(function (item) { return sameId(item.id, ex.id); })) return;
        const copy = L.clone(ex);
        state.sessionExercises.push(copy);
        state.session.exercises.push({ id: copy.id, name: copy.name, completedSets: [], customSets: copy.sets });
        if (!state.session.extraExercises) state.session.extraExercises = [];
        state.session.extraExercises.push(copy);
        added += 1;
      });
      if (!added) {
        toast('Core work is already in this workout.');
        return;
      }
      state.openId = state.sessionExercises[state.sessionExercises.length - 1].id;
      state.sheet = null;
      saveActive();
      render({ keepScroll: true });
      toast('Added ' + added + ' core exercises');
    },
    'do-swap': function (el) {
      const ex = Lib.byId[idFrom(el)];
      if (ex) swapTo(ex);
    },
    'swap-name': function (el) {
      if (!state.session) {
        toast('Start a workout to swap.');
        return;
      }
      if (!state.sheet || state.sheet.type === 'howto') {
        const id = state.sheet && state.sheet.id != null ? state.sheet.id : state.openId;
        const slot = state.sessionExercises.findIndex(function (ex) { return sameId(ex.id, id); });
        state.sheet = { type: 'swap', id: id, swapId: id, slot: slot, query: '' };
      } else if (state.sheet.swapId == null) {
        state.sheet.swapId = state.sheet.id;
      }
      swapToName(el.dataset.name);
    },
    'open-howto': function (el) {
      const back = state.sheet && state.sheet.type === 'history' ? state.sheet : null;
      state.sheet = { type: 'howto', id: idFrom(el), back: back };
      renderChrome();
    },
    'open-video': function (el) {
      const ex = exerciseForHowTo(idFrom(el));
      const name = el.dataset.name || (ex && ex.name);
      if (!name) return;
      window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(name + ' proper form'), '_blank', 'noopener');
    },
    'open-history': function (el) {
      state.sheet = { type: 'history', index: Number(el.dataset.index) };
      renderChrome();
    },
    'open-progress': function (el) {
      const back = state.sheet ? state.sheet : null;
      state.sheet = { type: 'progress', id: idFrom(el), back: back };
      renderChrome();
    },
    'close-sheet': function () { closeSheet(); },
    finish: function () {
      const counts = progressCounts();
      const open = function () {
        state.pendingPrs = L.personalRecords(state.session, state.workouts, exerciseName);
        state.notes = '';
        state.sheet = { type: 'finish' };
        renderChrome();
      };
      if (counts.done === 0) {
        ask({ title: 'Finish with no sets?', message: 'You can keep going and log a set first.', confirm: 'Finish', onYes: open });
      } else open();
    },
    'save-finish': function () {
      const notes = document.getElementById('finish-notes');
      if (notes) state.notes = notes.value;
      const workout = state.session;
      const ms = Date.now() - state.startTime;
      workout.durationMin = Math.max(1, Math.round(ms / 60000));
      workout.durationSec = Math.round(ms / 1000);
      workout.totalVolume = L.volumeOf(workout);
      workout.completedSets = (workout.exercises || []).reduce(function (sum, ex) { return sum + loggedSetCount(ex); }, 0);
      workout.notes = state.notes.trim();
      workout.typeName = workout.typeName || routineTitle(state.dayType);
      state.workouts.unshift(workout);
      saveWorkouts();
      const loggedType = L.strengthLoggedType(workout);
      if (loggedType && (!workout.plan || workout.plan.mode === 'strength' || !workout.plan.mode)) {
        state.schedule = L.advanceSchedule(state.schedule, state.plan, loggedType);
        const dayIso = L.isoDay(workout.date || new Date());
        if (state.schedule.overrides[dayIso]) {
          state.schedule = L.setScheduleDay(state.schedule, state.plan, dayIso, { clear: true });
        }
        saveSchedule();
      }
      state.session = null;
      state.sessionExercises = [];
      state.dayType = null;
      state.startTime = null;
      state.sessionPhase = 'main';
      state.sheet = null;
      stopRest();
      localStorage.removeItem('gymActiveState');
      if (elapsedTimer) {
        clearInterval(elapsedTimer);
        elapsedTimer = null;
      }
      state.streakMeta = L.reconcileStreakMeta(state.workouts, state.streakMeta, new Date(), state.schedule);
      saveStreakMeta();
      const fresh = L.freshMilestones(state.workouts, state.seen, new Date(), state.streakMeta, state.schedule);
      state.seen = state.seen.concat(fresh.map(function (item) { return item.id; }));
      saveSeen();
      const finishedDay = L.strengthLoggedType(workout);
      const report = L.progressReport(state.workouts, state.plan, new Date());
      const ready = report.ready.filter(function (row) { return !finishedDay || row.id === finishedDay; });
      state.section = 'today';
      state.sheet = {
        type: 'cheers',
        items: fresh,
        volume: workout.totalVolume,
        minutes: workout.durationMin,
        prs: state.pendingPrs || [],
        ready: ready
      };
      state.pendingPrs = [];
      const toastEl = document.getElementById('toast');
      if (toastEl) toastEl.classList.remove('show');
      render();
    },
    'rotate-section': function (el) {
      const section = el.dataset.part;
      const before = L.buildSession({
        library: availableLibrary(),
        plan: state.plan,
        mode: 'strength',
        week: Math.min(4, L.blockWeek(state.plan, new Date())),
        slot: 0,
        day: section
      }).exercises.map(function (ex) { return ex.name; }).join(', ');
      state.plan = L.rotateSection(state.plan, section, new Date());
      savePlan();
      const after = L.buildSession({
        library: availableLibrary(),
        plan: state.plan,
        mode: 'strength',
        week: Math.min(4, L.blockWeek(state.plan, new Date())),
        slot: 0,
        day: section,
        avoidIds: L.recentSectionIds(state.workouts, section, new Date(), 14)
      }).exercises.map(function (ex) { return ex.name; }).join(', ');
      if (state.sheet && state.sheet.type === 'cheers') {
        state.sheet.ready = (state.sheet.ready || []).filter(function (row) { return row.id !== section; });
        state.sheet.switched = (L.DAY_LABEL[section] || section) + ' exercises are switched for the next sessions.';
      }
      render();
      if (!state.sheet || state.sheet.type !== 'cheers') {
        toast(before === after ? 'Exercise list updated' : 'Switched ' + (L.DAY_LABEL[section] || section));
      }
    },
    'close-cheers': function () {
      state.sheet = null;
      render();
    },
    discard: function () {
      ask({
        title: 'Discard workout?',
        message: 'Sets in this session will not be saved.',
        confirm: 'Discard',
        danger: true,
        onYes: discardSession
      });
    },
    'delete-workout': function (el) {
      const index = Number(el.dataset.index);
      ask({
        title: 'Delete session?',
        message: 'This removes it from history on this device.',
        confirm: 'Delete',
        danger: true,
        onYes: function () {
          state.workouts.splice(index, 1);
          saveWorkouts();
          state.sheet = null;
          render();
        }
      });
    },
    'clear-history': function () {
      ask({
        title: 'Clear all history?',
        message: 'Routines stay. Logged workouts are removed.',
        confirm: 'Clear',
        danger: true,
        onYes: function () {
          state.workouts = [];
          localStorage.removeItem('stronglean_workouts');
          state.sheet = null;
          render();
        }
      });
    },
    'confirm-yes': function () {
      const action = state.dialog && state.dialog.onYes;
      state.dialog = null;
      renderDialog();
      if (action) action();
    },
    'confirm-no': function () {
      state.dialog = null;
      renderDialog();
    },
    'set-unit': function (el) {
      const next = el.dataset.value;
      if (next !== 'kg' && next !== 'lbs') return;
      state.unit = next;
      localStorage.setItem('stronglean_unit', next);
      render({ keepScroll: true });
    },
    'set-theme': function (el) { applyTheme(el.dataset.value); },
    'toggle-notify': function () {
      if (typeof Notification === 'undefined') {
        toast('This browser does not show notifications.');
        return;
      }
      if (Notification.permission !== 'granted') {
        Notification.requestPermission().then(function (permission) {
          state.notifications = permission === 'granted';
          localStorage.setItem('gymNotifications', state.notifications ? 'true' : 'false');
          render({ keepScroll: true });
        });
        return;
      }
      state.notifications = !state.notifications;
      localStorage.setItem('gymNotifications', state.notifications ? 'true' : 'false');
      render({ keepScroll: true });
    },
    export: exportBackup,
    import: function () {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.onchange = function () {
        if (input.files && input.files[0]) importBackup(input.files[0]);
      };
      input.click();
    },
    install: async function () {
      if (!deferredPrompt) {
        toast('Open the browser menu and choose Add to Home Screen.');
        return;
      }
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      state.canInstall = false;
      render({ keepScroll: true });
    },
    filter: function (el) {
      state.filter = el.dataset.filter;
      refreshLibraryList();
    },
    'skip-rest': function () {
      stopRest();
      toast('Rest skipped');
      renderChrome();
    },
    'pause-rest': function () {
      if (!state.rest) return;
      if (state.rest.paused) {
        state.rest.paused = false;
        state.rest.endsAt = Date.now() + state.rest.remaining * 1000;
      } else {
        state.rest.remaining = Math.max(0, Math.ceil((state.rest.endsAt - Date.now()) / 1000));
        state.rest.paused = true;
      }
      paintRest();
      saveActive();
    },
    'adjust-rest': function (el) {
      if (!state.rest) return;
      if (!state.rest.paused) state.rest.remaining = Math.max(0, Math.ceil((state.rest.endsAt - Date.now()) / 1000));
      state.rest.remaining = Math.max(10, state.rest.remaining + Number(el.dataset.dir));
      state.rest.total = Math.max(state.rest.total, state.rest.remaining);
      if (!state.rest.paused) state.rest.endsAt = Date.now() + state.rest.remaining * 1000;
      paintRest();
      saveActive();
    }
  };

  document.addEventListener('click', function (event) {
    if (suppressExToggle && event.target.closest('.ex-head')) {
      event.preventDefault();
      event.stopPropagation();
      suppressExToggle = false;
      return;
    }
    const el = event.target.closest('[data-action]');
    if (!el || el.disabled) return;
    if (el.dataset.action === 'stop') {
      event.stopPropagation();
      return;
    }
    const action = actions[el.dataset.action];
    if (!action) return;
    unlockAudio();
    action(el, event);
  });

  document.addEventListener('pointerdown', function (event) {
    if (event.button != null && event.button !== 0) return;
    if (!state.session || state.sessionExercises.length < 2) return;
    /* Drag only from the hamburger grip — the row chevron expands/collapses. */
    const grip = event.target.closest('[data-drag-handle]');
    if (!grip) return;
    const card = grip.closest('article.ex');
    if (!card) return;
    const index = Number(card.getAttribute('data-ex-index'));
    if (!Number.isFinite(index)) return;
    event.preventDefault();
    unlockAudio();
    if (exDrag && exDrag.timer) clearTimeout(exDrag.timer);
    exDrag = {
      from: index,
      to: index,
      originIndex: index,
      moved: false,
      active: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      card: card,
      timer: setTimeout(function () {
        if (!exDrag || exDrag.pointerId !== event.pointerId || exDrag.active) return;
        startExDrag(index, card, event.pointerId);
      }, 120)
    };
    try { grip.setPointerCapture(event.pointerId); } catch (err) {}
  });

  document.addEventListener('pointermove', function (event) {
    if (!exDrag) return;
    if (exDrag.pointerId != null && event.pointerId !== exDrag.pointerId) return;
    const dx = event.clientX - exDrag.startX;
    const dy = event.clientY - exDrag.startY;
    if (!exDrag.active) {
      /* Vertical drag from the grip starts immediately — no long-press required. */
      if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx) * 0.85) {
        if (exDrag.timer) clearTimeout(exDrag.timer);
        startExDrag(exDrag.from, exDrag.card, event.pointerId);
      } else if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (exDrag.timer) clearTimeout(exDrag.timer);
        exDrag = null;
        return;
      } else {
        return;
      }
    }
    event.preventDefault();
    if (exDrag.card) {
      exDrag.card.style.transform = 'translateY(' + dy + 'px) scale(1.02)';
    }
    updateExDragTarget(event.clientY);
  }, { passive: false });

  document.addEventListener('pointerup', function (event) {
    if (!exDrag) return;
    if (exDrag.pointerId != null && event.pointerId !== exDrag.pointerId) return;
    endExDrag(true);
  });

  document.addEventListener('pointercancel', function (event) {
    if (!exDrag) return;
    if (exDrag.pointerId != null && event.pointerId !== exDrag.pointerId) return;
    endExDrag(false);
  });

  document.addEventListener('focusin', function (event) {
    if (event.target && (event.target.id === 'sheet-search' || event.target.id === 'log-weight' || event.target.id === 'log-reps' || event.target.id === 'finish-notes')) {
      syncViewportChrome();
      const sheet = event.target.closest('.sheet');
      if (sheet) {
        requestAnimationFrame(function () {
          syncViewportChrome();
          const body = sheet.querySelector('.sheet-body');
          if (body && event.target.id === 'sheet-search') body.scrollTop = 0;
        });
      }
    }
  });

  document.addEventListener('focusout', function () {
    setTimeout(syncViewportChrome, 80);
  });

  document.addEventListener('input', function (event) {
    const target = event.target;
    if (target.id === 'library-search') {
      state.query = target.value;
      refreshLibraryList();
    } else if (target.id === 'pick-search' && state.template) {
      state.template.query = target.value;
      refreshPickList();
    } else if (target.id === 'sheet-search' && state.sheet) {
      state.sheet.query = target.value;
      const body = target.closest('.sheet-body');
      if (body) {
        body.innerHTML = pickSheet();
        const again = document.getElementById('sheet-search');
        if (again) {
          again.focus();
          const len = again.value.length;
          again.setSelectionRange(len, len);
        }
        /* Keep search sticky at top so results stay visible above the keyboard. */
        body.scrollTop = 0;
        syncViewportChrome();
      }
    } else if (target.id === 'draft-name' && state.draft) {
      state.draft.name = target.value;
    } else if (target.dataset.bind === 'draft-reps' && state.draft) {
      state.draft.exercises[Number(target.dataset.index)].reps = target.value;
    } else if (target.id === 'body-weight') {
      const kg = L.toKg(target.value, state.unit);
      if (target.value === '') return;
      if (Number.isFinite(kg) && kg > 0 && kg < 500) {
        state.weight = kg;
        localStorage.setItem('user_weight', String(Math.round(kg * 10) / 10));
      }
    } else if (target.id === 'calc-weight') {
      state.calcW = target.value;
      render({ keepScroll: true });
      const input = document.getElementById('calc-weight');
      if (input) {
        input.focus();
        const len = input.value.length;
        input.setSelectionRange(len, len);
      }
    } else if (target.id === 'calc-reps') {
      state.calcR = target.value;
      render({ keepScroll: true });
      const input = document.getElementById('calc-reps');
      if (input) {
        input.focus();
        const len = input.value.length;
        input.setSelectionRange(len, len);
      }
    } else if (target.id === 'friend-code' && state.sheet && state.sheet.type === 'friends') {
      state.friendDraft = target.value;
    } else if (target.id === 'finish-notes') {
      state.notes = target.value;
    } else if (target.id === 'log-weight' && state.sheet) {
      state.sheet.weight = target.value;
    } else if (target.id === 'log-reps' && state.sheet) {
      state.sheet.reps = target.value;
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      if (goBack()) {
        event.preventDefault();
        armHardwareBack();
      }
    }
    if (event.key === 'Enter' && state.sheet && state.sheet.type === 'log' && event.target.tagName !== 'TEXTAREA') {
      event.preventDefault();
      actions['save-log']();
    }
    if (event.key === '/' && state.section === 'library' && document.activeElement && document.activeElement.tagName === 'BODY') {
      event.preventDefault();
      const search = document.getElementById('library-search');
      if (search) search.focus();
    }
  });

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
    state.canInstall = true;
    if (state.section === 'today' || state.section === 'you') render({ keepScroll: true });
  });

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintThemeColor);

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncViewportChrome);
    window.visualViewport.addEventListener('scroll', syncViewportChrome);
  }
  window.addEventListener('resize', syncViewportChrome);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }

  window.addEventListener('popstate', function () {
    if (goBack()) {
      armHardwareBack();
      return;
    }
    /* At Today with nothing open — allow leaving the PWA/tab. */
  });

  load();
  syncThemeClass();
  paintThemeColor();
  syncViewportChrome();
  render();
  armHardwareBack();
})();
