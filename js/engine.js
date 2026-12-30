// Core business logic: Floating Queue, CrossFit Independent Track, Travel Mode,
// Progression Engine, Analytics, Radar Computations & Intervals.icu API.

import {
  STRENGTH_SEQUENCE,
  WEEKDAYS,
  JOINT_LIST,
  READINESS_OPTIONS,
  WORKOUT_TEMPLATES,
  getRealTodayKey,
  getMondayISO,
  toLocalISO,
  createFreshWeekPlan,
  createEmptyExerciseHistory,
  createDefaultExerciseCatalog,
  createDefaultLpoPrs
} from './data.js';

export function parseLocalISO(iso) {
  if (!iso || iso.length < 10) return new Date();
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso, deltaDays) {
  const dt = parseLocalISO(iso);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalISO(dt);
}

export function getWeekdayFromKey(dayOrISO) {
  if (!dayOrISO) return getRealTodayKey(new Date());
  if (dayOrISO.length === 3) return dayOrISO;
  return getRealTodayKey(parseLocalISO(dayOrISO));
}

export function formatShortDateLabel(dayOrISO) {
  if (!dayOrISO || dayOrISO.length !== 10) return dayOrISO || '';
  const dt = parseLocalISO(dayOrISO);
  const w = WEEKDAYS.find((x) => x.key === getRealTodayKey(dt));
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${w ? w.label : ''} ${dd}/${mm}`;
}

export function getLpoTimeForDay(dayOrISO) {
  const wd = getWeekdayFromKey(dayOrISO);
  if (wd === 'TER') return '17h';
  if (wd === 'SAB') return '09h';
  return '17h';
}

/**
 * Generates a scrollable rolling calendar strip:
 * 7 days before today (full previous week!) + today + 14 days ahead (next 2 weeks).
 */
export function getRollingCalendarDays(now = new Date(), daysBefore = 7, daysAfter = 14) {
  const todayISO = toLocalISO(now);
  const days = [];
  for (let offset = -daysBefore; offset <= daysAfter; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const iso = toLocalISO(d);
    const wdKey = getRealTodayKey(d);
    const wdMeta = WEEKDAYS.find((w) => w.key === wdKey) || { key: wdKey, label: wdKey, full: wdKey };
    days.push({
      key: iso,
      iso,
      weekdayKey: wdKey,
      label: wdMeta.label,
      full: wdMeta.full,
      dateObj: d,
      dayNum: d.getDate(),
      monthNum: d.getMonth() + 1,
      dateShort: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      isToday: iso === todayISO,
      isPast: offset < 0,
      isFuture: offset > 0,
      isWeekStart: wdKey === 'SEG' && offset > -daysBefore
    });
  }
  return days;
}

export function getCurrentCalendarWeek(now = new Date()) {
  return getRollingCalendarDays(now, 7, 14);
}

export function formatLiveDateTime(now = new Date()) {
  const shortDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const dayLabel = shortDays[now.getDay()];
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dayLabel}, ${dd}/${mm} • ${hh}:${min}`;
}

/**
 * Seamless state migration & calendar sync on app startup.
 * Keeps all user history, backups, PDFs, and Intervals.icu settings intact.
 */
export function syncCalendarAndMigrate(state, now = new Date()) {
  const realTodayISO = toLocalISO(now);
  const realTodayWd = getRealTodayKey(now);
  state.todayDayKey = realTodayISO;

  // Always enforce open LPO & CrossFit screens + LPO schedule rules (TER 17h + morning strength, SAB 09h)
  state.queue.lpoSchedule = { TER: '17h', SAB: '09h' };
  // Quick Mode retired (user prefers per-exercise "Não fiz" button)
  state.queue.quickMode = false;
  if (state.templates?.LPO) {
    state.templates.LPO.name = 'LPO • TÉCNICA & POTÊNCIA';
    state.templates.LPO.goal = 'Dia aberto de LPO — consulte seus PRs com tabela de %, prints da semana e registre o treino realizado';
    state.templates.LPO.exercises = [];
  }
  if (!state.queue.datePlans) state.queue.datePlans = {};
  if (state.activeDrafts) {
    Object.keys(state.activeDrafts).forEach((k) => {
      if (k.endsWith('__LPO') || k.endsWith('__CROSSFIT')) {
        delete state.activeDrafts[k];
      }
    });
  }

  // Migrate v1/v2 -> v3: start clean at Cycle 1, Week 1/8 from zero
  if (!state.version || state.version < 3) {
    state.version = 3;
    state.athlete.cycle = 1;
    state.athlete.week = 1;
    state.athlete.totalWeeks = 8;
    state.previousTab = 'hoje';
    state.activeTab = state.activeTab === 'painel' ? 'hoje' : (state.activeTab || 'hoje');
    state.selectedSlot = 'primary';
    state.selectedDayKey = realTodayISO;
    state.queue.nextStrengthIndex = 0;
    state.queue.completedStrengthThisWeek = [];
    state.queue.crossfitDoneThisWeek = false;
    state.queue.lpoDoneDays = [];
    state.queue.quickMode = false;
    state.queue.consolidateMode = false;
    state.queue.readaptationActive = false;
    state.queue.weekPlan = createFreshWeekPlan(STRENGTH_SEQUENCE, 0);
    state.queue.datePlans = {};
    state.activeDrafts = {};
    state.exerciseHistory = createEmptyExerciseHistory();
    state.sessionLogs = [];
    state.backup.lastBackupAt = null;
  }

  if (!state.previousTab) state.previousTab = 'hoje';
  if (!state.dailyCardios) state.dailyCardios = {};
  if (!state.dailyCrossfits) state.dailyCrossfits = {};
  if (!state.crossfitArchive) state.crossfitArchive = [];
  if (state.crossfitSearchQuery === undefined) state.crossfitSearchQuery = '';
  if (!state.weekSnapshots) state.weekSnapshots = {};
  if (!state.cardioReference) {
    state.cardioReference = { type: 'Esteira', distanceKm: '2,0', durationStr: "13'56\"" };
  }
  if (state.templates && !state.templates.EXTRA_STRENGTH) {
    state.templates.EXTRA_STRENGTH = structuredClone(WORKOUT_TEMPLATES.EXTRA_STRENGTH);
  }
  if (state.templates?.CROSSFIT) {
    state.templates.CROSSFIT.exercises = [];
    state.templates.CROSSFIT.goal = 'Dia aberto para registrar o WOD realizado e consultar os prints da semana — sem travar a musculação';
  }
  if (state.activeDrafts) {
    Object.keys(state.activeDrafts).forEach((k) => {
      if (k.endsWith('__CROSSFIT')) delete state.activeDrafts[k];
    });
  }

  // Migrate to v8: ISO date keys for scrollable multi-week calendar & forward-looking Floating Queue
  if (state.version < 8) {
    state.version = 8;
    if (!state.queue.datePlans) state.queue.datePlans = {};
    if (state.dailyCrossfits?.[realTodayWd] && !state.dailyCrossfits[realTodayISO]) {
      state.dailyCrossfits[realTodayISO] = state.dailyCrossfits[realTodayWd];
      delete state.dailyCrossfits[realTodayWd];
    }
    if (state.dailyCardios?.[realTodayWd] && !state.dailyCardios[realTodayISO]) {
      state.dailyCardios[realTodayISO] = state.dailyCardios[realTodayWd];
      delete state.dailyCardios[realTodayWd];
    }
    state.selectedDayKey = realTodayISO;
  }

  if (!state.selectedDayKey || state.selectedDayKey.length !== 10) {
    state.selectedDayKey = realTodayISO;
  }

  // Automatic Monday Week Rollover
  const currentMondayISO = getMondayISO(now);
  if (!state.lastWeekMondayISO) {
    state.lastWeekMondayISO = currentMondayISO;
  } else if (state.lastWeekMondayISO !== currentMondayISO) {
    state.lastWeekMondayISO = currentMondayISO;
    const hasActivityThisWeek =
      (state.sessionLogs && state.sessionLogs.length > 0) ||
      (state.queue.completedStrengthThisWeek && state.queue.completedStrengthThisWeek.length > 0) ||
      state.queue.crossfitDoneThisWeek;

    if (!state.travelMode.active && hasActivityThisWeek) {
      const targetWeek = state.athlete.week < state.athlete.totalWeeks ? state.athlete.week + 1 : 1;
      if (targetWeek === 1) state.athlete.cycle += 1;
      switchToCycleWeek(state, targetWeek, { isNewWeekRollover: true });
    }
  }

  // If device date changed since last session, automatically jump to real today
  if (state.lastOpenedISO !== realTodayISO) {
    state.selectedDayKey = realTodayISO;
    state.lastOpenedISO = realTodayISO;
    const plan = getDayPlan(state, realTodayISO);
    if (realTodayWd === 'TER' && plan?.secondary === 'LPO' && now.getHours() >= 15) {
      state.selectedSlot = 'secondary';
    } else {
      state.selectedSlot = 'primary';
    }
  }

  if (!state.selectedSlot) state.selectedSlot = 'primary';
  if (!state.evolutionViewMode) state.evolutionViewMode = 'geral';
  if (!state.dailyLpos) state.dailyLpos = {};
  if (!state.lpoArchive) state.lpoArchive = [];
  if (!state.lpoPrs || !Array.isArray(state.lpoPrs) || state.lpoPrs.length === 0) {
    state.lpoPrs = createDefaultLpoPrs();
  }
  if (!state.selectedLpoPrId) state.selectedLpoPrId = state.lpoPrs[0]?.id || 'lpo_snatch';

  // Ensure LPO & dynamic catalog exist for Por Exercício selector
  if (!state.exerciseCatalog) {
    state.exerciseCatalog = createDefaultExerciseCatalog();
  } else {
    const defaults = createDefaultExerciseCatalog();
    Object.entries(defaults).forEach(([k, meta]) => {
      if (!state.exerciseCatalog[k]) state.exerciseCatalog[k] = meta;
    });
    // Keep crisp Snatch label
    if (state.exerciseCatalog.lpo_snatch?.name === 'Snatch / Complex Técnico') {
      state.exerciseCatalog.lpo_snatch.name = 'Snatch';
    }
  }
  ['lpo_snatch', 'lpo_cj', 'lpo_clean', 'lpo_jerk', 'lpo_front_squat'].forEach((k) => {
    if (!state.exerciseHistory[k]) state.exerciseHistory[k] = [];
  });
  if (state.version < 10) state.version = 10;

  if (state.version < 12) {
    state.version = 12;
  }

  // Migrate to v14 (v3.0.0): Clean separated "ou" variations, Supino Barra vs Smith, Crucifixo Iso 5-4-3-2-1,
  // remove plates (only kg/bw), 3-tab Apple Clean layout, Day/Week/Month evolution, Monthly Calendar,
  // Conjugated bi-sets, Uni+Bilat dual load, unique exercise instance IDs & fixed-week Strong Base.
  if (!state.evolutionGranularity) state.evolutionGranularity = 'week';
  if (state.calendarYear === undefined) state.calendarYear = now.getFullYear();
  if (state.calendarMonth === undefined) state.calendarMonth = now.getMonth();
  if (!state.consolidatedPair) state.consolidatedPair = ['TREINO_A', 'TREINO_B'];
  if (!state.customExerciseMeta) state.customExerciseMeta = {};
  if (!state.expandedCfArchiveIds) state.expandedCfArchiveIds = {};
  if (state.activeTab === 'evolucao') state.activeTab = 'radar';

  if (state.version < 14) {
    state.version = 14;
    // Sync updated clean templates (preserving any custom user variation renames/additions)
    ['TREINO_A', 'TREINO_B', 'TREINO_C'].forEach((tid) => {
      const fresh = structuredClone(WORKOUT_TEMPLATES[tid]);
      fresh.exercises.forEach((ex) => {
        const customMeta = state.customExerciseMeta?.[ex.id];
        if (customMeta?.variations?.length) ex.variations = [...customMeta.variations];
      });
      state.templates[tid] = fresh;
    });
    // Convert any legacy 'placas' units to 'kg' across drafts & variationMemory
    Object.values(state.variationMemory || {}).forEach((m) => {
      if (m && m.unit === 'placas') m.unit = 'kg';
    });
    Object.values(state.activeDrafts || {}).forEach((d) => {
      (d?.exercises || []).forEach((ex) => {
        if (ex.unit === 'placas') ex.unit = 'kg';
        if (!ex.catalogId) ex.catalogId = ex.id;
      });
    });
  }

  if (state.version < 15) {
    state.version = 15;
    // Sync updated separated Core exercises into templates (preserving user's custom variation renames/additions)
    ['TREINO_A', 'TREINO_B', 'TREINO_C'].forEach((tid) => {
      const fresh = structuredClone(WORKOUT_TEMPLATES[tid]);
      fresh.exercises.forEach((ex) => {
        const customMeta = state.customExerciseMeta?.[ex.id];
        if (customMeta?.variations?.length) ex.variations = [...customMeta.variations];
      });
      state.templates[tid] = fresh;
    });

    // Replace combined core_treino_a/b/c in any UNCOMPLETED activeDrafts with the 2 separated Core cards
    const coreSplitMap = {
      core_treino_a: WORKOUT_TEMPLATES.TREINO_A.exercises.filter((e) => e.id.startsWith('core_a_')),
      core_treino_b: WORKOUT_TEMPLATES.TREINO_B.exercises.filter((e) => e.id.startsWith('core_b_')),
      core_treino_c: WORKOUT_TEMPLATES.TREINO_C.exercises.filter((e) => e.id.startsWith('core_c_'))
    };
    Object.values(state.activeDrafts || {}).forEach((d) => {
      if (!d?.exercises || d.completedAt) return;
      const nextList = [];
      d.exercises.forEach((ex) => {
        const replacement = coreSplitMap[ex.catalogId || ex.id];
        if (replacement && replacement.length > 0) {
          replacement.forEach((r) => nextList.push(structuredClone(r)));
        } else {
          nextList.push(ex);
        }
      });
      d.exercises = nextList;
    });
  }

  // Always apply any saved custom variation renames/additions onto templates
  Object.entries(state.customExerciseMeta || {}).forEach(([exId, meta]) => {
    if (!meta?.variations?.length) return;
    ['TREINO_A', 'TREINO_B', 'TREINO_C'].forEach((tid) => {
      const ex = state.templates?.[tid]?.exercises?.find((e) => e.id === exId);
      if (ex) {
        ex.variations = [...meta.variations];
        ex.name = meta.variations[0] || ex.name;
      }
    });
  });

  // Always enforce unique instance IDs in activeDrafts so duplicate-added exercises NEVER bug out!
  Object.values(state.activeDrafts || {}).forEach((d) => {
    const seenIds = new Set();
    (d?.exercises || []).forEach((ex, idx) => {
      if (!ex.catalogId) ex.catalogId = ex.id;
      if (seenIds.has(ex.id)) {
        ex.id = `${ex.catalogId}__inst_${idx}_${Date.now()}`;
        ex.isAddedExtra = true;
      }
      seenIds.add(ex.id);
      if (ex.unit === 'placas') ex.unit = 'kg';
    });
  });

  // Migrate to v13 (v2.0.0): Blank first-time loads + per-variation independent weight memory +
  // load units (kg/placas/bw) + flexible 0/1/2 warm-ups + Gemini AI fields + Garmin activity list + Strong Base archive
  if (state.version < 13) {
    state.version = 13;
    state.templates = structuredClone(WORKOUT_TEMPLATES);
    state.activeDrafts = {};
    if (!state.variationMemory) state.variationMemory = {};
    if (!state.weeklyBoxBoard) state.weeklyBoxBoard = {};
    if (!state.strongBaseArchive) state.strongBaseArchive = [];
    if (state.strongBaseActive === undefined) state.strongBaseActive = null;
    if (!state.integrations.geminiApiKey) state.integrations.geminiApiKey = '';
    if (!state.integrations.recentActivities) state.integrations.recentActivities = [];
    const freshCatalog = createDefaultExerciseCatalog();
    const preservedExtra = {};
    Object.entries(state.exerciseCatalog || {}).forEach(([k, meta]) => {
      if (meta?.category === 'crossfit' || k.startsWith('custom_') || (meta?.category === 'lpo' && !freshCatalog[k])) {
        preservedExtra[k] = meta;
      }
    });
    state.exerciseCatalog = { ...freshCatalog, ...preservedExtra };
    Object.keys(state.exerciseCatalog).forEach((k) => {
      if (!state.exerciseHistory[k]) state.exerciseHistory[k] = [];
    });
  }

  if (!state.variationMemory) state.variationMemory = {};
  if (!state.weeklyBoxBoard) state.weeklyBoxBoard = {};
  if (!state.strongBaseArchive) state.strongBaseArchive = [];
  if (!state.integrations.recentActivities) state.integrations.recentActivities = [];
  if (state.integrations.geminiApiKey === undefined) state.integrations.geminiApiKey = '';

  return state;
}

export function switchToCycleWeek(state, targetWeek, options = {}) {
  const clamped = Math.max(1, Math.min(state.athlete.totalWeeks || 8, Number(targetWeek)));
  if (!state.weekSnapshots) state.weekSnapshots = {};

  // Save snapshot of current week before leaving so user can always navigate back (e.g. back to Week 1)
  const currentKey = `c${state.athlete.cycle}_w${state.athlete.week}`;
  state.weekSnapshots[currentKey] = {
    weekPlan: structuredClone(state.queue.weekPlan),
    dailyCardios: structuredClone(state.dailyCardios || {}),
    dailyCrossfits: structuredClone(state.dailyCrossfits || {}),
    completedStrengthThisWeek: [...(state.queue.completedStrengthThisWeek || [])],
    crossfitDoneThisWeek: Boolean(state.queue.crossfitDoneThisWeek),
    nextStrengthIndex: state.queue.nextStrengthIndex
  };

  state.athlete.week = clamped;
  const targetKey = `c${state.athlete.cycle}_w${clamped}`;

  if (!options.isNewWeekRollover && state.weekSnapshots[targetKey]) {
    const snap = state.weekSnapshots[targetKey];
    state.queue.weekPlan = structuredClone(snap.weekPlan);
    state.queue.completedStrengthThisWeek = [...(snap.completedStrengthThisWeek || [])];
    state.queue.crossfitDoneThisWeek = Boolean(snap.crossfitDoneThisWeek);
  } else {
    state.queue.crossfitDoneThisWeek = false;
    state.queue.completedStrengthThisWeek = [];
    state.queue.weekPlan = createFreshWeekPlan(STRENGTH_SEQUENCE, state.queue.nextStrengthIndex);
  }
  // NEVER wipe activeDrafts, dailyCardios, dailyCrossfits or dailyLpos on week rollover:
  // they are keyed by exact ISO date (YYYY-MM-DD), so preserving them keeps every past workout intact!
  return clamped;
}

export function getNextDayKey(dateISO) {
  if (dateISO && dateISO.length === 10) {
    return addDaysISO(dateISO, 1);
  }
  const idx = WEEKDAYS.findIndex((d) => d.key === dateISO);
  return WEEKDAYS[(idx + 1) % WEEKDAYS.length].key;
}

/**
 * Projects the continuous Floating Queue forward from todayISO for any dateISO!
 * Respects manual overrides (postpone, reprogram, CrossFit swap, done sessions) in state.queue.datePlans.
 */
export function buildProjectedPlansMap(state, daysAhead = 15) {
  const todayISO = state.todayDayKey && state.todayDayKey.length === 10
    ? state.todayDayKey
    : toLocalISO(new Date());
  const datePlans = state.queue.datePlans || {};
  const map = {};
  let seqPtr = state.queue.nextStrengthIndex || 0;

  for (let offset = 0; offset <= daysAhead; offset++) {
    const iso = addDaysISO(todayISO, offset);
    const wd = getWeekdayFromKey(iso);

    if (datePlans[iso]) {
      const override = datePlans[iso];
      map[iso] = override;
      if (STRENGTH_SEQUENCE.includes(override.primary) && override.status !== 'done') {
        seqPtr = (seqPtr + 1) % STRENGTH_SEQUENCE.length;
      }
      continue;
    }

    if (wd === 'DOM') {
      map[iso] = { primary: 'REST', status: 'planned', note: 'Recuperação / Cardio leve' };
    } else if (wd === 'SAB') {
      map[iso] = { primary: 'LPO', status: 'planned', note: 'LPO Fixo 09h' };
    } else if (wd === 'TER') {
      const code = STRENGTH_SEQUENCE[seqPtr % STRENGTH_SEQUENCE.length];
      seqPtr = (seqPtr + 1) % STRENGTH_SEQUENCE.length;
      map[iso] = {
        primary: code,
        secondary: 'LPO',
        status: 'planned',
        secondaryStatus: 'planned',
        note: 'Musculação Manhã + LPO Fixo 17h'
      };
    } else if (wd === (state.queue.crossfitDay || 'QUA')) {
      // 5x/week strength: SEG-SEX all have Morning Strength; QUA also carries parallel CrossFit!
      const code = STRENGTH_SEQUENCE[seqPtr % STRENGTH_SEQUENCE.length];
      seqPtr = (seqPtr + 1) % STRENGTH_SEQUENCE.length;
      map[iso] = {
        primary: code,
        secondary: 'CROSSFIT',
        status: 'planned',
        secondaryStatus: 'planned',
        note: 'Musculação Manhã + CrossFit Paralelo'
      };
    } else {
      const code = STRENGTH_SEQUENCE[seqPtr % STRENGTH_SEQUENCE.length];
      seqPtr = (seqPtr + 1) % STRENGTH_SEQUENCE.length;
      map[iso] = { primary: code, status: 'planned', note: 'Fila Flutuante 5x • Manhã' };
    }
  }

  return map;
}

export function getDayPlan(state, dateISO) {
  const todayISO = state.todayDayKey && state.todayDayKey.length === 10
    ? state.todayDayKey
    : toLocalISO(new Date());
  const datePlans = state.queue.datePlans || {};

  if (datePlans[dateISO]) {
    return datePlans[dateISO];
  }

  if (dateISO && dateISO.length === 10 && dateISO < todayISO) {
    return { primary: 'REST', status: 'past', note: 'Dia anterior ao início da fila atual' };
  }

  const projected = buildProjectedPlansMap(state, 15);
  return projected[dateISO] || { primary: 'REST', status: 'planned', note: 'Dia livre' };
}

/**
 * Resolves which workout template should be shown for the selected day & slot ('primary' | 'secondary'),
 * respecting Travel Mode, Consolidate Mode, Quick Mode, and Readaptation (-10%).
 */
export function resolveDayWorkout(state, dayKey, slot = state.selectedSlot || 'primary') {
  const dayPlan = getDayPlan(state, dayKey);
  const activeSlot = slot === 'secondary' && dayPlan.secondary ? 'secondary' : 'primary';
  const rawTemplateId = activeSlot === 'secondary' ? dayPlan.secondary : dayPlan.primary;

  // If Travel Mode is active: freeze floating strength queue and show Travel workout
  if (state.travelMode.active && rawTemplateId !== 'REST') {
    const travelTemplateId = state.travelMode.style === 'hotel' ? 'TRAVEL_HOTEL' : 'TRAVEL_BODYWEIGHT';
    return {
      templateId: travelTemplateId,
      activeSlot,
      isFrozenStrength: STRENGTH_SEQUENCE.includes(rawTemplateId),
      dayPlan
    };
  }

  // If Consolidate Mode is active on a strength slot: show FULL BODY CONSOLIDADO
  if (state.queue.consolidateMode && STRENGTH_SEQUENCE.includes(rawTemplateId)) {
    return {
      templateId: 'CONSOLIDATED',
      activeSlot,
      isFrozenStrength: false,
      dayPlan
    };
  }

  // If it's a REST day, check if user added extra strength exercises to this day
  if (rawTemplateId === 'REST' && state.activeDrafts?.[`${dayKey}__EXTRA_STRENGTH`]?.exercises?.length > 0) {
    return {
      templateId: 'EXTRA_STRENGTH',
      activeSlot: 'primary',
      isFrozenStrength: false,
      dayPlan
    };
  }

  return {
    templateId: rawTemplateId,
    activeSlot,
    isFrozenStrength: false,
    dayPlan
  };
}

/**
 * Returns an editable working copy of the workout draft for a given day & template,
 * applying Readaptation (-10% load) or Quick Mode (compounds only) cleanly.
 */
export function getVariationMemoryKey(exId, varIdx = 0) {
  return `${exId}__v${Number(varIdx || 0)}`;
}

export function unitLabel(unit = 'kg') {
  if (unit === 'bw') return 'peso corp.';
  return 'kg';
}

export function getEffectiveWeightKg(ex, rawWeight) {
  if (rawWeight === '' || rawWeight === null || rawWeight === undefined) return 0;
  const num = Number(rawWeight);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num;
}

export function calcWarmupWeight(workingWeight, ratio, unit = 'kg', step = 2.5) {
  const w = Number(workingWeight);
  if (!w || w <= 0 || unit === 'bw') return '';
  if (unit === 'placas') {
    return Math.max(1, Math.round(w * ratio));
  }
  const s = step > 0 ? step : 2.5;
  return Math.max(s, roundToStep(w * ratio, s));
}

export function buildWarmupSetsForExercise(ex, countOverride = null) {
  const count = countOverride !== null ? Number(countOverride) : Number(ex.warmupCount ?? 0);
  ex.warmupCount = count;
  if (count <= 0 || ex.unit === 'bw') {
    ex.warmupSets = [];
    return ex.warmupSets;
  }
  const firstValidWeight = ex.sets?.find((s) => s.weight !== '' && Number(s.weight) > 0)?.weight ?? '';
  const unit = ex.unit || 'kg';
  const step = unit === 'placas' ? 1 : (ex.stepKg || 2.5);

  if (count === 1) {
    ex.warmupSets = [
      {
        id: 'aq1',
        label: 'Rec.',
        pctLabel: '~65%',
        weight: firstValidWeight !== '' ? calcWarmupWeight(firstValidWeight, 0.65, unit, step) : '',
        reps: 8,
        done: false
      }
    ];
  } else {
    ex.warmupSets = [
      {
        id: 'aq1',
        label: 'Aq1',
        pctLabel: '~50%',
        weight: firstValidWeight !== '' ? calcWarmupWeight(firstValidWeight, 0.5, unit, step) : '',
        reps: 10,
        done: false
      },
      {
        id: 'aq2',
        label: 'Aq2',
        pctLabel: '~75%',
        weight: firstValidWeight !== '' ? calcWarmupWeight(firstValidWeight, 0.75, unit, step) : '',
        reps: 6,
        done: false
      }
    ];
  }
  return ex.warmupSets;
}

export function ensureExerciseWarmupSets(ex, state = null) {
  if (!ex) return;
  if (!ex.catalogId) ex.catalogId = ex.id;
  if (!ex.unit || ex.unit === 'placas') ex.unit = ex.pattern === 'Core' ? 'bw' : 'kg';
  if (ex.skipped === undefined) ex.skipped = false;
  if (ex.dualLoad === undefined) ex.dualLoad = false;
  if (ex.isTimed === undefined) ex.isTimed = /prancha|plank|hollow|isometr|hold/i.test(ex.name || '');
  if (ex.technique === undefined) ex.technique = '';
  if (ex.warmupCount === undefined) ex.warmupCount = ex.compound ? 2 : 0;
  (ex.sets || []).forEach((s) => {
    if (s.weight2 === undefined) s.weight2 = '';
  });

  // Hydrate remembered weights/unit/dualLoad/isTimed/technique/warmupCount for THIS exact exercise + variation
  const memBaseId = ex.catalogId || ex.id;
  if (state?.variationMemory) {
    const key = getVariationMemoryKey(memBaseId, ex.selectedVariationIdx || 0);
    const mem = state.variationMemory[key];
    if (mem && !ex._hydratedMem) {
      if (mem.unit && mem.unit !== 'placas') ex.unit = mem.unit;
      if (mem.dualLoad !== undefined) ex.dualLoad = Boolean(mem.dualLoad);
      if (mem.isTimed !== undefined) ex.isTimed = Boolean(mem.isTimed);
      if (mem.technique !== undefined && !ex.technique) ex.technique = mem.technique;
      if (mem.warmupCount !== undefined) ex.warmupCount = mem.warmupCount;
      if (Array.isArray(mem.weights) && mem.weights.some((w) => w !== '' && w !== null && w !== undefined)) {
        ex.sets.forEach((s, i) => {
          if (s.weight === '' || s.weight === null || s.weight === undefined) {
            const savedW = mem.weights[i] !== undefined ? mem.weights[i] : mem.weights[mem.weights.length - 1];
            if (savedW !== undefined && savedW !== null) s.weight = savedW;
          }
        });
      }
      if (Array.isArray(mem.weights2) && mem.weights2.some((w) => w !== '' && w !== null && w !== undefined)) {
        ex.sets.forEach((s, i) => {
          if (s.weight2 === '' || s.weight2 === null || s.weight2 === undefined) {
            const savedW2 = mem.weights2[i] !== undefined ? mem.weights2[i] : mem.weights2[mem.weights2.length - 1];
            if (savedW2 !== undefined && savedW2 !== null) s.weight2 = savedW2;
          }
        });
      }
      ex._hydratedMem = true;
    }
  }

  if (!Array.isArray(ex.warmupSets)) {
    buildWarmupSetsForExercise(ex, ex.warmupCount);
  }
}

export function saveExerciseVariationMemory(state, ex) {
  if (!state || !ex) return;
  if (!state.variationMemory) state.variationMemory = {};
  const memBaseId = ex.catalogId || ex.id;
  const key = getVariationMemoryKey(memBaseId, ex.selectedVariationIdx || 0);
  const weights = (ex.sets || []).map((s) => (s.weight === '' || s.weight === null || s.weight === undefined ? '' : Number(s.weight)));
  const weights2 = (ex.sets || []).map((s) => (s.weight2 === '' || s.weight2 === null || s.weight2 === undefined ? '' : Number(s.weight2)));
  const hasAnyWeight = weights.some((w) => w !== '' && w > 0);
  const hasAnyWeight2 = weights2.some((w) => w !== '' && w > 0);
  const prev = state.variationMemory[key] || {};
  state.variationMemory[key] = {
    unit: ex.unit === 'placas' ? 'kg' : (ex.unit || prev.unit || 'kg'),
    dualLoad: Boolean(ex.dualLoad),
    isTimed: Boolean(ex.isTimed),
    technique: ex.technique || '',
    warmupCount: ex.warmupCount !== undefined ? ex.warmupCount : (prev.warmupCount ?? 0),
    weights: hasAnyWeight ? weights : (prev.weights || []),
    weights2: hasAnyWeight2 ? weights2 : (prev.weights2 || [])
  };
}

/**
 * Switches exercise variation cleanly:
 * 1. Saves current variation's entered weights to variationMemory
 * 2. Loads target variation's OWN saved weights if previously logged
 * 3. If target variation has NO saved weight yet, sets ALL weights to BLANK ('') — NEVER borrows the old variation's weight!
 */
export function switchExerciseVariation(state, ex, newIdx) {
  saveExerciseVariationMemory(state, ex);
  ex.selectedVariationIdx = Number(newIdx || 0);
  const memBaseId = ex.catalogId || ex.id;
  const nextKey = getVariationMemoryKey(memBaseId, ex.selectedVariationIdx);
  const mem = state.variationMemory?.[nextKey];

  // Auto-enable Uni+Bilat dualLoad if variation name explicitly says "Uni + Bilat"
  const pickedName = ex.variations?.[ex.selectedVariationIdx] || '';
  const suggestsDual = /uni\s*\+\s*bilat/i.test(pickedName);

  if (mem) {
    if (mem.unit && mem.unit !== 'placas') ex.unit = mem.unit;
    ex.dualLoad = mem.dualLoad !== undefined ? Boolean(mem.dualLoad) : suggestsDual;
    if (mem.technique !== undefined) ex.technique = mem.technique;
    if (mem.warmupCount !== undefined) ex.warmupCount = mem.warmupCount;
    const hasMemWeights = Array.isArray(mem.weights) && mem.weights.some((w) => w !== '' && w > 0);
    const hasMemWeights2 = Array.isArray(mem.weights2) && mem.weights2.some((w) => w !== '' && w > 0);
    ex.sets.forEach((s, i) => {
      s.weight = hasMemWeights
        ? (mem.weights[i] !== undefined ? mem.weights[i] : mem.weights[mem.weights.length - 1])
        : '';
      s.weight2 = hasMemWeights2
        ? (mem.weights2[i] !== undefined ? mem.weights2[i] : mem.weights2[mem.weights2.length - 1])
        : '';
      s.done = false;
    });
  } else {
    ex.dualLoad = suggestsDual;
    ex.sets.forEach((s) => {
      s.weight = '';
      s.weight2 = '';
      s.done = false;
    });
  }

  buildWarmupSetsForExercise(ex, ex.warmupCount);
}

/**
 * Renames an existing variation OR adds a new variation to an exercise permanently across templates & active drafts.
 */
export function renameExerciseVariation(state, ex, varIdx, newName) {
  const clean = String(newName || '').trim();
  if (!clean || !ex) return false;
  if (!Array.isArray(ex.variations) || ex.variations.length === 0) ex.variations = [ex.name];
  ex.variations[varIdx] = clean;
  if (varIdx === 0) ex.name = clean;

  const baseId = ex.catalogId || ex.id;
  if (!state.customExerciseMeta) state.customExerciseMeta = {};
  state.customExerciseMeta[baseId] = { variations: [...ex.variations] };

  ['TREINO_A', 'TREINO_B', 'TREINO_C'].forEach((tid) => {
    const tplEx = state.templates?.[tid]?.exercises?.find((e) => e.id === baseId);
    if (tplEx) {
      tplEx.variations = [...ex.variations];
      if (varIdx === 0) tplEx.name = clean;
    }
  });
  if (varIdx === 0 && state.exerciseCatalog?.[baseId]) {
    state.exerciseCatalog[baseId].name = clean;
  }
  return true;
}

export function addExerciseVariation(state, ex, newName) {
  const clean = String(newName || '').trim();
  if (!clean || !ex) return -1;
  if (!Array.isArray(ex.variations) || ex.variations.length === 0) ex.variations = [ex.name];
  ex.variations.push(clean);
  const newIdx = ex.variations.length - 1;

  const baseId = ex.catalogId || ex.id;
  if (!state.customExerciseMeta) state.customExerciseMeta = {};
  state.customExerciseMeta[baseId] = { variations: [...ex.variations] };

  ['TREINO_A', 'TREINO_B', 'TREINO_C'].forEach((tid) => {
    const tplEx = state.templates?.[tid]?.exercises?.find((e) => e.id === baseId);
    if (tplEx) tplEx.variations = [...ex.variations];
  });
  return newIdx;
}

/**
 * Deletes a variation from an exercise permanently across templates & active drafts,
 * cleanly shifting variationMemory indices so other variations keep their saved weights!
 */
export function deleteExerciseVariation(state, ex, varIdx) {
  if (!ex || !Array.isArray(ex.variations) || ex.variations.length <= 1) {
    return { ok: false, message: 'O exercício precisa manter pelo menos 1 nome.' };
  }
  const idx = Number(varIdx);
  if (idx < 0 || idx >= ex.variations.length) {
    return { ok: false, message: 'Variação inválida.' };
  }

  const removedName = ex.variations[idx];
  const oldLen = ex.variations.length;
  const baseId = ex.catalogId || ex.id;

  // Shift variationMemory indices above idx down by 1 so NO other variation loses its weights!
  if (state.variationMemory) {
    for (let i = idx; i < oldLen - 1; i++) {
      const nextKey = getVariationMemoryKey(baseId, i + 1);
      const curKey = getVariationMemoryKey(baseId, i);
      if (state.variationMemory[nextKey]) {
        state.variationMemory[curKey] = state.variationMemory[nextKey];
      } else {
        delete state.variationMemory[curKey];
      }
    }
    delete state.variationMemory[getVariationMemoryKey(baseId, oldLen - 1)];
  }

  ex.variations.splice(idx, 1);
  ex.name = ex.variations[0] || ex.name;

  const curIdx = Number(ex.selectedVariationIdx || 0);
  if (curIdx === idx) {
    ex.selectedVariationIdx = 0;
    switchExerciseVariation(state, ex, 0);
  } else if (curIdx > idx) {
    ex.selectedVariationIdx = curIdx - 1;
  }

  if (!state.customExerciseMeta) state.customExerciseMeta = {};
  state.customExerciseMeta[baseId] = { variations: [...ex.variations] };

  ['TREINO_A', 'TREINO_B', 'TREINO_C'].forEach((tid) => {
    const tplEx = state.templates?.[tid]?.exercises?.find((e) => e.id === baseId);
    if (tplEx) {
      tplEx.variations = [...ex.variations];
      tplEx.name = ex.variations[0] || tplEx.name;
      if (Number(tplEx.selectedVariationIdx || 0) >= tplEx.variations.length) {
        tplEx.selectedVariationIdx = 0;
      }
    }
  });

  if (idx === 0 && state.exerciseCatalog?.[baseId]) {
    state.exerciseCatalog[baseId].name = ex.variations[0];
  }

  return { ok: true, message: `Variação "${removedName}" excluída.` };
}

/**
 * Toggles conjugation (bi-set) between exercise `exId` and the immediately following exercise in `draft`.
 */
export function toggleConjugateWithNext(draft, exId) {
  if (!draft?.exercises) return { ok: false, message: 'Treino sem exercícios.' };
  const idx = draft.exercises.findIndex((e) => e.id === exId);
  if (idx < 0) return { ok: false, message: 'Exercício não encontrado.' };
  const cur = draft.exercises[idx];

  // If already conjugated, break the pair cleanly
  if (cur.supersetGroupId) {
    const gid = cur.supersetGroupId;
    draft.exercises.forEach((e) => {
      if (e.supersetGroupId === gid) delete e.supersetGroupId;
    });
    return { ok: true, message: 'Conjugado desfeito.' };
  }

  const next = draft.exercises[idx + 1];
  if (!next) {
    return { ok: false, message: 'Mova o exercício para cima (↑) ou conjugue a partir do exercício anterior.' };
  }
  // Clear any old group on next before creating new pair
  if (next.supersetGroupId) {
    const oldG = next.supersetGroupId;
    draft.exercises.forEach((e) => {
      if (e.supersetGroupId === oldG) delete e.supersetGroupId;
    });
  }
  const gid = `ss_${Date.now()}`;
  cur.supersetGroupId = gid;
  next.supersetGroupId = gid;
  return { ok: true, message: `🔗 Conjugado criado: ${cur.name} + ${next.name}!` };
}

/**
 * Dynamically builds the CONSOLIDATED workout template by merging the 2 workouts chosen by the user (e.g. A + B, A + C, B + C).
 */
export function buildConsolidatedFromPair(state, code1 = 'TREINO_A', code2 = 'TREINO_B', dayKey = null) {
  const tpl1 = state.templates?.[code1] || WORKOUT_TEMPLATES[code1];
  const tpl2 = state.templates?.[code2] || WORKOUT_TEMPLATES[code2];
  if (!tpl1 || !tpl2) return null;

  const short1 = code1.replace('TREINO_', '');
  const short2 = code2.replace('TREINO_', '');

  // Pick top 4 key exercises from each chosen workout (preserving compounds first)
  const pickFrom = (tpl) => {
    const comps = tpl.exercises.filter((e) => e.compound);
    const acc = tpl.exercises.filter((e) => !e.compound);
    return [...comps.slice(0, 3), ...acc.slice(0, 1)].slice(0, 4).map((ex) => structuredClone(ex));
  };

  const mergedExercises = [...pickFrom(tpl1), ...pickFrom(tpl2)];
  state.consolidatedPair = [code1, code2];
  state.templates.CONSOLIDATED = {
    id: 'CONSOLIDATED',
    code: `CONSOLIDADO ${short1}+${short2}`,
    name: `CONSOLIDADO • ${short1} + ${short2}`,
    type: 'strength',
    goal: `Fusão inteligente de ${tpl1.code} + ${tpl2.code} (${mergedExercises.length} exercícios principais)`,
    estMinutes: 55,
    warmup: structuredClone(tpl1.warmup || WORKOUT_TEMPLATES.CONSOLIDATED.warmup),
    exercises: mergedExercises
  };

  // Clear existing CONSOLIDATED draft for this day so the newly chosen pair renders immediately
  if (dayKey && state.activeDrafts?.[`${dayKey}__CONSOLIDATED`]) {
    delete state.activeDrafts[`${dayKey}__CONSOLIDATED`];
  }
  state.queue.consolidateMode = true;
  return state.templates.CONSOLIDATED;
}

export function getOrCreateWorkoutDraft(state, dayKey, templateId) {
  if (!templateId || templateId === 'REST') return null;

  const draftKey = `${dayKey}__${templateId}`;
  if (!state.activeDrafts[draftKey]) {
    const base = structuredClone(state.templates[templateId]);
    if (!base) return null;

    // Apply active Strong Base mobility protocol (day-by-day SEG–SEX if available, else upper/lower)
    if (base.warmup && state.strongBaseActive) {
      const sbWarmup = getStrongBaseWarmupForDay(state.strongBaseActive, dayKey, templateId);
      if (sbWarmup) {
        base.warmup.title = sbWarmup.title;
        base.warmup.items = sbWarmup.items;
        base.warmup.sbId = state.strongBaseActive.id;
      }
    }

    base.exercises.forEach((ex) => {
      ensureExerciseWarmupSets(ex, state);
      if (state.queue.readaptationActive && base.type === 'strength' && ex.unit !== 'bw') {
        ex.sets.forEach((set) => {
          if (set.weight !== '' && Number(set.weight) > 0) {
            const step = ex.unit === 'placas' ? 1 : (ex.stepKg || 2.5);
            set.weight = roundToStep(Number(set.weight) * 0.9, step);
          }
        });
        buildWarmupSetsForExercise(ex, ex.warmupCount);
      }
      if (ex.expanded === undefined) ex.expanded = false;
    });

    state.activeDrafts[draftKey] = base;
  } else {
    const existing = state.activeDrafts[draftKey];
    if (existing.warmup && state.strongBaseActive && existing.warmup.sbId !== state.strongBaseActive.id) {
      const sbWarmup = getStrongBaseWarmupForDay(state.strongBaseActive, dayKey, templateId);
      if (sbWarmup) {
        existing.warmup.title = sbWarmup.title;
        existing.warmup.items = sbWarmup.items;
        existing.warmup.sbId = state.strongBaseActive.id;
      }
    }
    existing.exercises?.forEach((ex) => {
      ensureExerciseWarmupSets(ex, state);
      if (ex.expanded === undefined) ex.expanded = false;
    });
  }

  return state.activeDrafts[draftKey];
}

export function roundToStep(value, step = 2.5) {
  if (!step || step <= 0) return Math.round(value);
  return Math.max(0, Math.round(value / step) * step);
}

/**
 * Computes discrete progression badge for each exercise ("+2,5 kg", "Manter", "-10% Readaptação").
 */
export function getProgressionHint(exercise, state) {
  if (state.travelMode.active) {
    return { text: 'PR Congelado', tone: 'keep' };
  }
  const unit = exercise.unit || 'kg';
  const step = unit === 'placas' ? 1 : (exercise.stepKg || 2.5);
  const unitSuffix = unit === 'placas' ? 'placa' : 'kg';

  if (state.queue.readaptationActive && exercise.sets.some((s) => Number(s.weight) > 0)) {
    return { text: '-10% Readaptação', tone: 'down' };
  }

  const doneSets = exercise.sets.filter((s) => s.done);
  if (doneSets.length > 0) {
    const avgRir = doneSets.reduce((acc, s) => acc + (s.rir === 'Res' ? 4 : Number(s.rir || 2)), 0) / doneSets.length;
    const allHitTarget = doneSets.every((s) => Number(s.reps) >= (exercise.targetReps || 10));
    if (allHitTarget && avgRir >= 2 && unit !== 'bw' && step > 0) {
      return { text: `+${formatKg(step)} ${unitSuffix}`, tone: 'up' };
    }
    if (avgRir < 1) {
      return { text: 'Manter / Deload', tone: 'down' };
    }
    return { text: 'Manter', tone: 'keep' };
  }

  const hasAnyWeight = exercise.sets.some((s) => s.weight !== '' && Number(s.weight) > 0);
  if (!hasAnyWeight && unit !== 'bw') {
    return { text: '1ª Calibração', tone: 'keep' };
  }

  const hist = state.exerciseHistory[exercise.id];
  if (hist && hist.length > 0 && unit !== 'bw' && step > 0) {
    const last = hist[hist.length - 1];
    if (Number(last.rir) >= 2 && last.reps >= (exercise.targetReps || 10)) {
      return { text: `+${formatKg(step)} ${unitSuffix}`, tone: 'up' };
    }
  }
  return { text: 'Manter', tone: 'keep' };
}

export function formatKg(val) {
  if (val === 0 || val === '0') return '0';
  return Number(val).toString().replace('.', ',');
}

/**
 * Postpone (Adiar): shifts today's strength workout to tomorrow on the floating queue
 * without breaking CrossFit or LPO rules.
 */
export function postponeStrengthDay(state, dateISO) {
  const plan = structuredClone(getDayPlan(state, dateISO));
  if (!plan || !STRENGTH_SEQUENCE.includes(plan.primary)) {
    return { ok: false, message: 'Somente treinos de musculação da fila podem ser adiados.' };
  }

  if (!state.queue.datePlans) state.queue.datePlans = {};
  const nextISO = addDaysISO(dateISO, 1);
  const nextLabel = formatShortDateLabel(nextISO);
  const fromLabel = formatShortDateLabel(dateISO);
  const workoutCode = plan.primary;

  if (plan.secondary === 'LPO') {
    state.queue.datePlans[dateISO] = {
      primary: 'LPO',
      status: plan.secondaryStatus || 'planned',
      note: `LPO Fixo ${getLpoTimeForDay(dateISO)} (${workoutCode.replace('_', ' ')} adiado para ${nextLabel})`
    };
  } else {
    state.queue.datePlans[dateISO] = {
      primary: 'REST',
      status: 'postponed',
      note: `${workoutCode.replace('_', ' ')} adiado para ${nextLabel}`
    };
  }

  const target = structuredClone(getDayPlan(state, nextISO));
  if (target.primary === 'LPO') {
    state.queue.datePlans[nextISO] = {
      primary: workoutCode,
      secondary: 'LPO',
      status: 'planned',
      secondaryStatus: target.status || 'planned',
      note: `Musculação Manhã (adiado de ${fromLabel}) + LPO Fixo ${getLpoTimeForDay(nextISO)}`
    };
  } else if (target.primary === 'CROSSFIT') {
    state.queue.datePlans[nextISO] = {
      primary: workoutCode,
      secondary: 'CROSSFIT',
      status: 'planned',
      secondaryStatus: target.status || 'planned',
      note: `Fila Flutuante (+ CrossFit paralelo)`
    };
  } else {
    state.queue.datePlans[nextISO] = {
      ...target,
      primary: workoutCode,
      status: 'planned',
      note: target.secondary === 'LPO'
        ? `Musculação Manhã (adiado de ${fromLabel}) + LPO Fixo ${getLpoTimeForDay(nextISO)}`
        : `Adiado de ${fromLabel}`
    };
  }

  state.queue.postponedDay = nextISO;
  return { ok: true, message: `${workoutCode.replace('_', ' ')} deslocado para ${nextLabel} na fila flutuante.` };
}

/**
 * Infers the movement pattern automatically from an exercise name (Portuguese).
 */
export function inferMovementPattern(name = '') {
  const n = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!n) return 'Acessórios';
  if (/abdom|prancha|plank|pallof|hollow|bird\s*dog|supra|infra|core|roda/.test(n)) return 'Core';
  if (/stiff|rdl|terra|flexora|pelvic|hip\s*thrust|gluteo|abduc|aduc|bom\s*dia|posterior/.test(n)) return 'Posterior';
  if (/agach|leg\s*press|extensor|hack|afundo|bulgaro|passada|panturrilha|gemeos|quadriceps/.test(n)) return 'Quadríceps';
  if (/puxad|remad|barra\s*fixa|pullover|encolhimento|trapezio|crucifixo\s*invert|face\s*pull|rosca|biceps|punho|antebraco|dorsal/.test(n)) return 'Puxar';
  if (/supino|crucifixo|crossover|desenvolvimento|arnold|elevac.*lateral|paralel|dip|flexao|triceps|pulley|testa|frances|ombro|peito/.test(n)) return 'Empurrar';
  return 'Acessórios';
}

/**
 * Collects all known exercises (primary + variations) from the athlete's templates and catalog
 * so the "+ Exercício" modal lets the user pick an existing exercise with auto-detected pattern & memory.
 */
export function getAllKnownExercises(state) {
  const seen = new Set();
  const list = [];
  const groups = [
    { tplId: 'TREINO_A', groupLabel: 'Treino A • Costas, Bíceps & Trapézio' },
    { tplId: 'TREINO_B', groupLabel: 'Treino B • Peito, Ombro & Tríceps' },
    { tplId: 'TREINO_C', groupLabel: 'Treino C • Perna & Glúteo' }
  ];

  groups.forEach(({ tplId, groupLabel }) => {
    const tpl = state?.templates?.[tplId] || WORKOUT_TEMPLATES[tplId];
    (tpl?.exercises || []).forEach((ex) => {
      const vars = Array.isArray(ex.variations) && ex.variations.length > 0 ? ex.variations : [ex.name];
      vars.forEach((vName, vIdx) => {
        const key = `${ex.id}__v${vIdx}`;
        if (seen.has(key)) return;
        seen.add(key);
        const mem = state?.variationMemory?.[key];
        const savedW = Array.isArray(mem?.weights)
          ? mem.weights.find((w) => w !== '' && w !== null && Number(w) > 0) ?? ''
          : '';
        list.push({
          optionKey: key,
          id: ex.id,
          selectedVariationIdx: vIdx,
          variations: vars,
          name: vName,
          pattern: ex.pattern || inferMovementPattern(vName),
          unit: mem?.unit || ex.unit || 'kg',
          plateWeightKg: mem?.plateWeightKg || ex.plateWeightKg || 5,
          targetReps: ex.targetReps || 10,
          setsCount: ex.sets?.length || 3,
          stepKg: ex.stepKg || 2.5,
          rest: ex.rest || "1'30\"",
          savedWeight: savedW,
          groupLabel
        });
      });
    });
  });

  // Also include any previously added custom strength exercises from exerciseCatalog
  Object.entries(state?.exerciseCatalog || {}).forEach(([id, meta]) => {
    if (meta?.category !== 'strength') return;
    if (list.some((item) => item.id === id)) return;
    list.push({
      optionKey: `${id}__v0`,
      id,
      selectedVariationIdx: 0,
      variations: [meta.name],
      name: meta.name,
      pattern: inferMovementPattern(meta.name),
      unit: 'kg',
      plateWeightKg: 5,
      targetReps: 10,
      setsCount: 3,
      stepKg: 2.5,
      rest: "1'30\"",
      savedWeight: '',
      groupLabel: 'Outros Exercícios Registrados'
    });
  });

  return list;
}

/**
 * Finds the next upcoming non-done strength day strictly after `fromDateISO`.
 */
export function findNextUpcomingStrengthDay(state, fromDateISO) {
  const projected = buildProjectedPlansMap(state, 15);
  for (let offset = 1; offset <= 14; offset++) {
    const iso = addDaysISO(fromDateISO, offset);
    const plan = projected[iso] || state.queue.datePlans?.[iso];
    if (plan && STRENGTH_SEQUENCE.includes(plan.primary) && plan.status !== 'done') {
      return { iso, templateId: plan.primary, plan };
    }
  }
  return null;
}

/**
 * Anticipates an upcoming strength workout onto `targetDayKey` (e.g. pulling Monday's strength to Saturday or Sunday).
 * - mode === 'move': moves Monday's workout to targetDayKey and leaves Monday as REST/free.
 * - mode === 'pull_queue': schedules that workout on targetDayKey and keeps Monday rolling to the next workout in queue.
 * Preserves any existing LPO or CrossFit session on targetDayKey as secondary!
 */
export function anticipateStrengthToDay(state, targetDayKey, targetTemplateId = null, mode = 'move') {
  if (!state.queue.datePlans) state.queue.datePlans = {};
  const nextUp = findNextUpcomingStrengthDay(state, targetDayKey);
  const chosenTemplate = targetTemplateId && STRENGTH_SEQUENCE.includes(targetTemplateId)
    ? targetTemplateId
    : (nextUp ? nextUp.templateId : STRENGTH_SEQUENCE[state.queue.nextStrengthIndex % STRENGTH_SEQUENCE.length]);

  const currentPlan = structuredClone(getDayPlan(state, targetDayKey));
  const targetLabel = formatShortDateLabel(targetDayKey);
  const codeLabel = chosenTemplate.replace('_', ' ');

  // Preserve Saturday LPO or CrossFit on targetDayKey as secondary session
  let secondary = currentPlan.secondary || null;
  let secondaryStatus = currentPlan.secondaryStatus || 'planned';
  if (currentPlan.primary === 'LPO') {
    secondary = 'LPO';
    secondaryStatus = currentPlan.status === 'done' ? 'done' : 'planned';
  } else if (currentPlan.primary === 'CROSSFIT') {
    secondary = 'CROSSFIT';
    secondaryStatus = currentPlan.status === 'done' ? 'done' : 'planned';
  }

  const fromLabel = nextUp ? formatShortDateLabel(nextUp.iso) : '';
  const baseNote = mode === 'move' && fromLabel
    ? `${codeLabel} antecipado de ${fromLabel}`
    : `${codeLabel} antecipado (fila contínua)`;

  const newPlan = {
    primary: chosenTemplate,
    status: 'planned',
    note: secondary === 'LPO'
      ? `${baseNote} + LPO Fixo ${getLpoTimeForDay(targetDayKey)}`
      : secondary === 'CROSSFIT'
        ? `${baseNote} + CrossFit Paralelo`
        : baseNote
  };
  if (secondary) {
    newPlan.secondary = secondary;
    newPlan.secondaryStatus = secondaryStatus;
  }
  state.queue.datePlans[targetDayKey] = newPlan;

  if (mode === 'move' && nextUp) {
    // Find the day holding chosenTemplate (prefer exact match if user picked a different one)
    const projected = buildProjectedPlansMap(state, 15);
    let sourceISO = nextUp.iso;
    if (nextUp.templateId !== chosenTemplate) {
      for (let offset = 1; offset <= 14; offset++) {
        const iso = addDaysISO(targetDayKey, offset);
        const p = projected[iso] || state.queue.datePlans?.[iso];
        if (p && p.primary === chosenTemplate && p.status !== 'done') {
          sourceISO = iso;
          break;
        }
      }
    }
    const srcPlan = structuredClone(projected[sourceISO] || getDayPlan(state, sourceISO));
    const srcUpdated = {
      primary: 'REST',
      status: 'planned',
      note: `Dia livre (${codeLabel} antecipado para ${targetLabel})`
    };
    if (srcPlan.secondary) {
      srcUpdated.primary = srcPlan.secondary;
      srcUpdated.status = srcPlan.secondaryStatus || 'planned';
      srcUpdated.note = `${srcPlan.secondary} (musculação antecipada para ${targetLabel})`;
    }
    state.queue.datePlans[sourceISO] = srcUpdated;
    return {
      ok: true,
      message: `${codeLabel} antecipado para ${targetLabel}! ${formatShortDateLabel(sourceISO)} ficou livre.`
    };
  }

  return {
    ok: true,
    message: `${codeLabel} antecipado para ${targetLabel}! A fila dos próximos dias segue normalmente.`
  };
}

/**
 * Swaps the strength workout on `dayKey` (e.g. doing TREINO_C today instead of TREINO_B),
 * automatically placing the displaced workout onto the upcoming day that previously held `targetTemplateId`
 * so the Floating Queue stays balanced without duplicates.
 */
export function swapDayStrengthWorkout(state, dayKey, targetTemplateId) {
  if (!STRENGTH_SEQUENCE.includes(targetTemplateId)) {
    return { ok: false, message: 'Selecione Treino A, B ou C.' };
  }
  if (!state.queue.datePlans) state.queue.datePlans = {};

  const projected = buildProjectedPlansMap(state, 15);
  const currentPlan = structuredClone(getDayPlan(state, dayKey));
  const oldTemplateId = currentPlan.primary;

  if (oldTemplateId === targetTemplateId) {
    return { ok: false, message: `${targetTemplateId.replace('_', ' ')} já é o treino deste dia.` };
  }

  const dayLabel = formatShortDateLabel(dayKey);
  const targetLabel = targetTemplateId.replace('_', ' ');

  // Find next upcoming non-done day that had targetTemplateId so we can swap cleanly
  let swappedWithISO = null;
  if (STRENGTH_SEQUENCE.includes(oldTemplateId)) {
    for (let offset = 1; offset <= 14; offset++) {
      const candidateISO = addDaysISO(dayKey, offset);
      const candPlan = projected[candidateISO] || state.queue.datePlans[candidateISO];
      if (candPlan && candPlan.primary === targetTemplateId && candPlan.status !== 'done') {
        swappedWithISO = candidateISO;
        break;
      }
    }
  }

  // Update selected day
  const updatedToday = {
    ...currentPlan,
    primary: targetTemplateId,
    status: currentPlan.status === 'postponed' ? 'planned' : (currentPlan.status || 'planned'),
    note: currentPlan.secondary === 'LPO'
      ? `${targetLabel} (Manhã • trocado) + LPO Fixo ${getLpoTimeForDay(dayKey)}`
      : currentPlan.secondary === 'CROSSFIT'
        ? `${targetLabel} (Manhã • trocado) + CrossFit Paralelo`
        : `${targetLabel} • trocado manualmente`
  };
  state.queue.datePlans[dayKey] = updatedToday;

  // Update the future day to receive oldTemplateId
  if (swappedWithISO && STRENGTH_SEQUENCE.includes(oldTemplateId)) {
    const oldLabel = oldTemplateId.replace('_', ' ');
    const futurePlan = structuredClone(projected[swappedWithISO] || getDayPlan(state, swappedWithISO));
    state.queue.datePlans[swappedWithISO] = {
      ...futurePlan,
      primary: oldTemplateId,
      status: 'planned',
      note: futurePlan.secondary === 'LPO'
        ? `${oldLabel} (remanejado de ${dayLabel}) + LPO Fixo ${getLpoTimeForDay(swappedWithISO)}`
        : futurePlan.secondary === 'CROSSFIT'
          ? `${oldLabel} (remanejado de ${dayLabel}) + CrossFit Paralelo`
          : `${oldLabel} • remanejado de ${dayLabel}`
    };
    const swapLabel = formatShortDateLabel(swappedWithISO);
    return {
      ok: true,
      swappedWithISO,
      message: `${targetLabel} colocado em ${dayLabel} e ${oldLabel} movido para ${swapLabel}!`
    };
  }

  return {
    ok: true,
    swappedWithISO: null,
    message: `${targetLabel} definido para ${dayLabel}!`
  };
}

export function moveCrossfitToDay(state, fromDateISO, toDateISO) {
  if (fromDateISO === toDateISO) {
    return { ok: false, message: 'Escolha um dia diferente do atual.' };
  }
  if (!state.queue.datePlans) state.queue.datePlans = {};
  const fromPlan = structuredClone(getDayPlan(state, fromDateISO));
  const toPlan = structuredClone(getDayPlan(state, toDateISO));
  const fromLabel = formatShortDateLabel(fromDateISO);
  const toLabel = formatShortDateLabel(toDateISO);

  if (!fromPlan || (fromPlan.primary !== 'CROSSFIT' && fromPlan.secondary !== 'CROSSFIT')) {
    return { ok: false, message: 'CrossFit não está agendado neste dia.' };
  }

  if (fromPlan.primary === 'CROSSFIT') {
    state.queue.datePlans[fromDateISO] = {
      primary: 'REST',
      status: 'planned',
      note: `Dia livre (CrossFit movido para ${toLabel} • sem penalidade)`
    };
  } else {
    delete fromPlan.secondary;
    state.queue.datePlans[fromDateISO] = fromPlan;
  }

  if (toPlan.primary === 'REST' || toPlan.status === 'postponed') {
    state.queue.datePlans[toDateISO] = {
      primary: 'CROSSFIT',
      status: 'planned',
      note: `CrossFit remanejado de ${fromLabel}`
    };
  } else {
    state.queue.datePlans[toDateISO] = {
      ...toPlan,
      secondary: 'CROSSFIT',
      secondaryStatus: 'planned',
      note: `${toPlan.note || ''} + CrossFit paralelo`.trim()
    };
  }

  return {
    ok: true,
    message: `CrossFit movido para ${toLabel}. ${fromLabel} ficou livre (descanso/cardio) sem puxar musculação extra e sem penalizar o Radar.`
  };
}

/**
 * Travel Mode Toggle with automatic Freeze & >5 days Readaptation check.
 */
export function activateTravelMode(state, style = 'hotel') {
  state.travelMode.active = true;
  state.travelMode.style = style;
  state.travelMode.startedAt = new Date().toISOString();
  state.travelMode.simulatedDaysAway = 0;
}

export function deactivateTravelMode(state, overrideDaysAway = null) {
  let daysAway = overrideDaysAway;
  if (daysAway === null) {
    if (state.travelMode.simulatedDaysAway > 0) {
      daysAway = state.travelMode.simulatedDaysAway;
    } else if (state.travelMode.startedAt) {
      const diffMs = Date.now() - new Date(state.travelMode.startedAt).getTime();
      daysAway = Math.floor(diffMs / 86400000);
    } else {
      daysAway = 0;
    }
  }

  state.travelMode.active = false;
  state.travelMode.startedAt = null;
  state.travelMode.simulatedDaysAway = 0;

  if (daysAway > 5) {
    state.queue.readaptationActive = true;
    // Clear existing strength drafts so -10% recalculates cleanly
    Object.keys(state.activeDrafts).forEach((k) => {
      if (!k.includes('TRAVEL')) delete state.activeDrafts[k];
    });
    return {
      daysAway,
      readaptation: true,
      message: `${daysAway} dias fora (> 5 dias): Modo Readaptação ativado (-10% carga/volume na retomada).`
    };
  }

  state.queue.readaptationActive = false;
  return {
    daysAway,
    readaptation: false,
    message: `${daysAway} dias fora (≤ 5 dias): Fila Flutuante retomada normalmente com suas cargas preservadas.`
  };
}

/**
 * Completes a workout from the Check-out Modal, recording:
 * - Manual duration, readiness, PSE, articular pain
 * - Exercise progression history (unless Travel Mode freezes PRs!)
 * - Floating queue advancement
 */
export function completeWorkoutSession(state, dayKey, templateId, draft, checkoutData, activeSlot = 'primary') {
  const sessionDateISO = dayKey && dayKey.length === 10 ? dayKey : toLocalISO(new Date());
  const patternSets = {};
  let setsCompleted = 0;
  let skippedCount = 0;

  const isUpdate = Boolean(draft?.completedLogId);

  if (draft && draft.exercises) {
    draft.exercises.forEach((ex) => {
      // Skip exercises explicitly marked as "Não fiz" — never count in Radar, volume, or Evolution/PRs!
      if (ex.skipped) {
        skippedCount++;
        return;
      }

      // Always persist this variation's entered weights, unit, plateWeightKg, and warm-up count independently
      saveExerciseVariationMemory(state, ex);

      // Keep all checked sets intact; if user concluded without tapping individual checks on a non-skipped exercise, mark its sets done so it remains visually completed!
      const alreadyChecked = ex.sets.some((s) => s.done);
      if (!alreadyChecked) {
        ex.sets.forEach((s) => {
          s.done = true;
        });
      }

      const doneSets = ex.sets.filter((s) => s.done);
      const effectiveSets = doneSets.length > 0 ? doneSets : ex.sets;
      setsCompleted += effectiveSets.length;

      const pat = ex.pattern || 'Acessórios';
      patternSets[pat] = (patternSets[pat] || 0) + effectiveSets.length;

      // Update exercise progression history for Strength, LPO & Extra exercises (frozen during Travel Mode!)
      if (!state.travelMode.active && effectiveSets.length > 0 && !isUpdate) {
        const histId = ex.catalogId || ex.id;
        if (!state.exerciseHistory[histId]) state.exerciseHistory[histId] = [];
        if (!state.exerciseCatalog) state.exerciseCatalog = createDefaultExerciseCatalog();
        if (!state.exerciseCatalog[histId]) {
          state.exerciseCatalog[histId] = {
            name: ex.name,
            category: draft.type === 'lpo' ? 'lpo' : 'strength'
          };
        }

        const setLoadKg = (s) => {
          const w1 = getEffectiveWeightKg(ex, s.weight);
          const w2 = ex.dualLoad ? getEffectiveWeightKg(ex, s.weight2) : 0;
          return Math.max(w1, w2);
        };

        const bestSet = effectiveSets.reduce((best, curr) => {
          const scoreBest = setLoadKg(best) * (1 + Number(best.reps) / 30);
          const scoreCurr = setLoadKg(curr) * (1 + Number(curr.reps) / 30);
          return scoreCurr >= scoreBest ? curr : best;
        }, effectiveSets[0]);

        const effectiveKg = setLoadKg(bestSet);
        if (effectiveKg > 0 || ex.unit === 'bw') {
          const activeVarIdx = Number(ex.selectedVariationIdx || 0);
          const varSuffix = activeVarIdx > 0 && ex.variations?.[activeVarIdx]
            ? `${ex.variations[activeVarIdx]} • `
            : '';
          const dualSuffix = ex.dualLoad && bestSet.weight && bestSet.weight2
            ? `Uni ${formatKg(bestSet.weight)}kg + Bilat ${formatKg(bestSet.weight2)}kg • `
            : '';
          const techSuffix = ex.technique ? `${ex.technique} • ` : '';

          state.exerciseHistory[histId].push({
            date: sessionDateISO,
            week: state.athlete.week,
            weight: effectiveKg,
            reps: Number(bestSet.reps),
            rir: String(bestSet.rir),
            note: checkoutData.note || `${varSuffix}${dualSuffix}${techSuffix}${state.queue.readaptationActive ? 'Readaptação (-10%)' : `${draft.code || draft.name} • PSE ${checkoutData.pse}`}`
          });
        }
      }
    });
  }

  // Save or update check-out log
  const totalMinutes = Number(checkoutData.hours || 0) * 60 + Number(checkoutData.minutes || 0);
  const logId = draft?.completedLogId || `log-${Date.now()}`;
  const logPayload = {
    id: logId,
    date: sessionDateISO,
    week: state.athlete.week || 1,
    workoutId: templateId,
    workoutName: draft ? draft.name : templateId,
    type: draft ? draft.type : 'strength',
    durationMinutes: Math.max(5, totalMinutes),
    readiness: checkoutData.readiness,
    pse: Number(checkoutData.pse),
    joints: { ...checkoutData.joints },
    setsCompleted,
    skippedCount,
    patterns: patternSets
  };

  const existingLogIdx = state.sessionLogs.findIndex((l) => l.id === logId);
  if (existingLogIdx >= 0) {
    state.sessionLogs[existingLogIdx] = logPayload;
  } else {
    state.sessionLogs.push(logPayload);
  }

  // Update date plan & floating queue
  if (!state.queue.datePlans) state.queue.datePlans = {};
  const dayPlan = structuredClone(getDayPlan(state, dayKey));
  const wasAlreadyDone = activeSlot === 'secondary' ? dayPlan.secondaryStatus === 'done' : dayPlan.status === 'done';
  if (activeSlot === 'secondary') {
    dayPlan.secondaryStatus = 'done';
  } else {
    if (templateId === 'EXTRA_STRENGTH' && dayPlan.primary === 'REST') {
      dayPlan.primary = 'EXTRA_STRENGTH';
    }
    dayPlan.status = 'done';
  }
  state.queue.datePlans[dayKey] = dayPlan;

  if (!wasAlreadyDone) {
    if (!state.travelMode.active && (STRENGTH_SEQUENCE.includes(templateId) || templateId === 'CONSOLIDATED')) {
      if (!state.queue.completedStrengthThisWeek.includes(templateId)) {
        state.queue.completedStrengthThisWeek.push(templateId);
      }
      state.queue.nextStrengthIndex = (state.queue.nextStrengthIndex + 1) % STRENGTH_SEQUENCE.length;
      state.queue.readaptationActive = false; // Readaptation completed on return!
      state.queue.consolidateMode = false;
      state.queue.quickMode = false;
    } else if (templateId === 'CROSSFIT') {
      state.queue.crossfitDoneThisWeek = true;
    } else if (templateId === 'LPO' && !state.queue.lpoDoneDays.includes(dayKey)) {
      state.queue.lpoDoneDays.push(dayKey);
    }
  }

  // PRESERVE the completed draft so all ✓ checkmarks, loads, and "Não fiz" states stay visible on that day!
  if (draft) {
    draft.completedAt = new Date().toISOString();
    draft.completedLogId = logId;
    draft.completedSummary = {
      durationMinutes: Math.max(5, totalMinutes),
      pse: Number(checkoutData.pse),
      readiness: checkoutData.readiness
    };
    state.activeDrafts[`${dayKey}__${templateId}`] = draft;
  }
}

/**
 * Slugifies a movement or WOD name into a stable exerciseHistory key
 * and automatically registers CrossFit WODs / movements in Por Exercício!
 */
export function registerCrossfitInExerciseHistory(state, record) {
  if (!state.exerciseHistory) state.exerciseHistory = {};
  if (!state.exerciseCatalog) state.exerciseCatalog = createDefaultExerciseCatalog();

  const slugify = (str) =>
    String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

  // Try explicit load from modal OR detect load written in WOD description (e.g. "40kg", "42,5 kg")
  let detectedWeight = Number(record.weightKg || 0);
  if (detectedWeight <= 0 && record.description) {
    const m = record.description.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
    if (m) detectedWeight = Number(m[1].replace(',', '.'));
  }
  const detectedReps = Number(record.reps || 1);

  const label = (record.movementName || record.title || 'WOD CrossFit').trim();
  const key = `cf_${slugify(label) || 'wod'}`;

  if (!state.exerciseCatalog[key]) {
    state.exerciseCatalog[key] = { name: label, category: 'crossfit' };
  }
  if (!state.exerciseHistory[key]) {
    state.exerciseHistory[key] = [];
  }

  const noteParts = [];
  if (record.score) noteParts.push(`Score: ${record.score}`);
  if (record.durationMin) noteParts.push(`${record.durationMin} min`);
  if (record.pse) noteParts.push(`PSE ${record.pse}`);
  if (!record.score && record.description) noteParts.push(record.description.slice(0, 48));

  // Update existing entry if editing the same CrossFit record id, otherwise append
  const existingIdx = state.exerciseHistory[key].findIndex((e) => e.sourceId && e.sourceId === record.id);
  const entry = {
    sourceId: record.id,
    date: record.date || toLocalISO(new Date()),
    week: record.week || state.athlete.week || 1,
    weight: detectedWeight,
    reps: detectedReps,
    rir: record.pse ? `PSE ${record.pse}` : 'CF',
    note: noteParts.join(' • ')
  };

  if (existingIdx >= 0) {
    state.exerciseHistory[key][existingIdx] = entry;
  } else {
    state.exerciseHistory[key].push(entry);
  }
  return key;
}

/**
 * Registers an LPO workout in Por Exercício (🏋️ LPO) AND automatically updates
 * the athlete's LPO PR if the logged load beats their current PR!
 */
export function registerLpoInExerciseHistory(state, record) {
  if (!state.exerciseHistory) state.exerciseHistory = {};
  if (!state.exerciseCatalog) state.exerciseCatalog = createDefaultExerciseCatalog();
  if (!state.lpoPrs) state.lpoPrs = createDefaultLpoPrs();

  const slugify = (str) =>
    String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

  const prObj = state.lpoPrs.find((p) => p.id === record.movementId);
  const label = (prObj ? prObj.name : (record.title || 'LPO')).trim();
  const key = prObj ? prObj.id : `lpo_${slugify(label) || 'treino'}`;

  let detectedWeight = Number(record.weightKg || 0);
  if (detectedWeight <= 0 && record.description) {
    const m = record.description.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
    if (m) detectedWeight = Number(m[1].replace(',', '.'));
  }
  const detectedReps = Number(record.reps || 1);

  if (!state.exerciseCatalog[key]) {
    state.exerciseCatalog[key] = { name: label, category: 'lpo' };
  }
  if (!state.exerciseHistory[key]) {
    state.exerciseHistory[key] = [];
  }

  let isNewPr = false;
  if (prObj && detectedWeight > Number(prObj.prKg || 0)) {
    prObj.prKg = detectedWeight;
    isNewPr = true;
  }

  const noteParts = [];
  if (record.pctRef) noteParts.push(`@${record.pctRef}% PR`);
  if (record.durationMin) noteParts.push(`${record.durationMin} min`);
  if (record.pse) noteParts.push(`PSE ${record.pse}`);
  if (record.description) noteParts.push(record.description.slice(0, 48));

  const existingIdx = state.exerciseHistory[key].findIndex((e) => e.sourceId && e.sourceId === record.id);
  const entry = {
    sourceId: record.id,
    date: record.date || toLocalISO(new Date()),
    week: record.week || state.athlete.week || 1,
    weight: detectedWeight,
    reps: detectedReps,
    rir: record.pse ? `PSE ${record.pse}` : 'LPO',
    note: noteParts.join(' • ')
  };

  if (existingIdx >= 0) {
    state.exerciseHistory[key][existingIdx] = entry;
  } else {
    state.exerciseHistory[key].push(entry);
  }

  return { key, isNewPr, label, weight: detectedWeight };
}

// ==================== ANALYTICS & RADAR CALCULATIONS ====================
export function calcEstimated1RM(weight, reps) {
  const w = Number(weight || 0);
  const r = Number(reps || 0);
  if (w <= 0) return 0;
  if (r <= 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

function formatMonthShortPT(ym) {
  const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const [y, m] = String(ym || '').split('-').map(Number);
  if (!y || !m) return ym || '';
  return `${months[(m - 1) % 12]}/${String(y).slice(2)}`;
}

function formatDayShortPT(iso) {
  if (!iso || iso.length < 10) return iso || '';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export function getExerciseAnalytics(state, exerciseId, granularity = 'week') {
  const entries = state.exerciseHistory[exerciseId] || [];
  if (entries.length === 0) {
    return {
      prWeight: 0,
      prReps: 0,
      cycleGainPct: 0,
      est1RM: 0,
      weeklyPoints: [],
      entries: []
    };
  }

  let prEntry = entries[0];
  entries.forEach((e) => {
    if (e.weight > prEntry.weight || (e.weight === prEntry.weight && e.reps > prEntry.reps)) {
      prEntry = e;
    }
  });

  const firstWeight = entries[0].weight;
  const latestWeight = entries[entries.length - 1].weight;
  const cycleGainPct = firstWeight > 0
    ? Math.round(((latestWeight - firstWeight) / firstWeight) * 1000) / 10
    : 0;

  const est1RM = calcEstimated1RM(prEntry.weight, prEntry.reps);
  const weeklyPoints = [];

  if (granularity === 'day') {
    const byDay = new Map();
    entries.forEach((e) => {
      const k = (e.date || '').slice(0, 10);
      if (!k) return;
      const prev = byDay.get(k);
      if (!prev || e.weight > prev) byDay.set(k, e.weight);
    });
    const keys = Array.from(byDay.keys()).sort().slice(-10);
    keys.forEach((k) => {
      weeklyPoints.push({ label: formatDayShortPT(k), value: byDay.get(k) });
    });
  } else if (granularity === 'month') {
    const byMonth = new Map();
    entries.forEach((e) => {
      const k = (e.date || '').slice(0, 7);
      if (!k) return;
      const prev = byMonth.get(k);
      if (!prev || e.weight > prev) byMonth.set(k, e.weight);
    });
    const keys = Array.from(byMonth.keys()).sort().slice(-6);
    keys.forEach((k) => {
      weeklyPoints.push({ label: formatMonthShortPT(k), value: byMonth.get(k) });
    });
  } else {
    // Default: Week (Sem. 1 to Sem. 6+)
    const byWeek = new Map();
    entries.forEach((e) => {
      const wk = e.week || 1;
      const prev = byWeek.get(wk);
      if (!prev || e.weight > prev) byWeek.set(wk, e.weight);
    });
    const maxWeek = Math.max(6, ...Array.from(byWeek.keys()));
    for (let w = 1; w <= maxWeek; w++) {
      weeklyPoints.push({
        label: `Sem. ${w}`,
        week: w,
        value: byWeek.has(w) ? byWeek.get(w) : null
      });
    }
  }

  return {
    prWeight: prEntry.weight,
    prReps: prEntry.reps,
    cycleGainPct,
    est1RM,
    weeklyPoints,
    entries: [...entries].reverse()
  };
}

/**
 * Computes General Evolution metrics, chart points (Dia | Semana | Mês) & unified activity log
 * combining Strength/LPO check-outs, CrossFit Archive WODs, and registered Cardios.
 */
export function getGeneralEvolutionAnalytics(state, granularity = 'week') {
  const sessionLogs = state.sessionLogs || [];
  const cfArchive = state.crossfitArchive || [];
  const lpoArchive = state.lpoArchive || [];
  const dailyCardios = state.dailyCardios || {};

  // Collect all registered cardios across dates
  const cardioEntries = [];
  Object.entries(dailyCardios).forEach(([dateKey, list]) => {
    (list || []).forEach((c) => {
      cardioEntries.push({
        id: c.id,
        date: dateKey.length === 10 ? dateKey : (state.todayDayKey || ''),
        category: 'cardio',
        badge: '🏃 Cardio',
        badgeClass: 'badge-cobalt',
        title: `${c.type}${c.distanceKm ? ` • ${c.distanceKm} km` : ''}`,
        detail: c.note || (c.durationStr ? `Tempo: ${c.durationStr}` : 'Cardio registrado'),
        durationStr: c.durationStr || '',
        pse: null,
        week: state.athlete.week || 1
      });
    });
  });

  const strengthEntries = sessionLogs.map((log) => ({
    id: log.id,
    date: log.date || '',
    category: log.type === 'lpo' ? 'lpo' : 'strength',
    badge: log.type === 'lpo' ? '🏋️ LPO' : '⚡ Força',
    badgeClass: log.type === 'lpo' ? 'badge-amber' : 'badge-emerald',
    title: log.workoutName || log.workoutId,
    detail: `${log.setsCompleted || 0} séries concluídas`,
    durationMin: Number(log.durationMinutes || 0),
    durationStr: log.durationMinutes ? `${log.durationMinutes} min` : '',
    pse: log.pse || null,
    week: log.week || state.athlete.week || 1
  }));

  const cfEntries = cfArchive.map((cf) => ({
    id: cf.id,
    date: cf.date || '',
    category: 'crossfit',
    badge: '🔥 CrossFit',
    badgeClass: 'badge-violet',
    title: cf.title || 'WOD CrossFit',
    detail: cf.score ? `Score: ${cf.score}` : (cf.description || '').slice(0, 60),
    durationMin: Number(cf.durationMin || 0),
    durationStr: cf.durationMin ? `${cf.durationMin} min` : '',
    pse: cf.pse || null,
    week: cf.week || state.athlete.week || 1
  }));

  const lpoEntries = lpoArchive.map((lpo) => ({
    id: lpo.id,
    date: lpo.date || '',
    category: 'lpo',
    badge: '🏋️ LPO',
    badgeClass: 'badge-amber',
    title: lpo.title || 'Treino LPO',
    detail: lpo.weightKg ? `Carga: ${lpo.weightKg} kg • ${(lpo.description || '').slice(0, 42)}` : (lpo.description || '').slice(0, 60),
    durationMin: Number(lpo.durationMin || 0),
    durationStr: lpo.durationMin ? `${lpo.durationMin} min` : '',
    pse: lpo.pse || null,
    week: lpo.week || state.athlete.week || 1
  }));

  // Include synced Garmin activities (Intervals.icu) in Registro Geral + Evolução Geral,
  // deduplicating any date+category already logged manually in the app so nothing is double-counted!
  const manualDateCatKeys = new Set(
    [...strengthEntries, ...lpoEntries, ...cfEntries, ...cardioEntries].map((e) => `${(e.date || '').slice(0, 10)}__${e.category}`)
  );

  const curMondayISO = state.lastWeekMondayISO || getMondayISO(new Date());
  const curCycleWeek = Number(state.athlete.week || 1);
  const inferWeekFromISO = (iso) => {
    if (!iso || iso.length < 10) return curCycleWeek;
    const diffDays = Math.round((parseLocalISO(iso).getTime() - parseLocalISO(curMondayISO).getTime()) / 86400000);
    const weekDelta = Math.floor(diffDays / 7);
    return Math.max(1, curCycleWeek + weekDelta);
  };

  const garminOnlyEntries = [];
  (state.integrations?.recentActivities || []).forEach((act) => {
    if (!act?.date) return;
    const cat = act.category === 'lpo'
      ? 'lpo'
      : act.category === 'crossfit'
        ? 'crossfit'
        : act.category === 'cardio'
          ? 'cardio'
          : 'strength';
    const dedupKey = `${act.date}__${cat}`;
    if (manualDateCatKeys.has(dedupKey)) return;

    const badgeMap = {
      strength: { badge: '⌚ Garmin • Força', badgeClass: 'badge-emerald' },
      lpo: { badge: '⌚ Garmin • LPO', badgeClass: 'badge-amber' },
      crossfit: { badge: '⌚ Garmin • CF', badgeClass: 'badge-violet' },
      cardio: { badge: '⌚ Garmin • Cardio', badgeClass: 'badge-cobalt' }
    };
    const meta = badgeMap[cat] || badgeMap.strength;
    const detailParts = [];
    if (act.distanceLabel) detailParts.push(act.distanceLabel);
    if (act.paceStr) detailParts.push(act.paceStr);
    if (act.avgHr) detailParts.push(`FC ${act.avgHr} bpm`);
    if (act.calories) detailParts.push(`${act.calories} kcal`);

    garminOnlyEntries.push({
      id: `garmin_${act.id}`,
      date: act.date,
      category: cat,
      badge: meta.badge,
      badgeClass: meta.badgeClass,
      title: act.name || act.type || 'Atividade Garmin',
      detail: detailParts.join(' • ') || act.type || 'Sincronizado do Garmin',
      durationMin: Number(act.durationMinutes || 0),
      durationStr: act.durationFormatted || (act.durationMinutes ? `${act.durationMinutes} min` : ''),
      pse: null,
      week: inferWeekFromISO(act.date),
      fromGarmin: true
    });
  });

  const unifiedRecords = [...strengthEntries, ...lpoEntries, ...cfEntries, ...cardioEntries, ...garminOnlyEntries].sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || ''))
  );

  const totalWorkouts = unifiedRecords.length;
  const totalMinutes =
    strengthEntries.reduce((acc, e) => acc + (e.durationMin || 0), 0) +
    lpoEntries.reduce((acc, e) => acc + (e.durationMin || 0), 0) +
    cfEntries.reduce((acc, e) => acc + (e.durationMin || 0), 0) +
    garminOnlyEntries.reduce((acc, e) => acc + (e.durationMin || 0), 0);

  const pseValues = [...strengthEntries, ...lpoEntries, ...cfEntries]
    .map((e) => Number(e.pse || 0))
    .filter((v) => v > 0);
  const avgPse = pseValues.length > 0
    ? Math.round((pseValues.reduce((a, b) => a + b, 0) / pseValues.length) * 10) / 10
    : null;

  // Granular count of sessions separated by modality ('day' | 'week' | 'month')
  const bucketTotals = new Map();
  const bucketStrength = new Map();
  const bucketLpo = new Map();
  const bucketCf = new Map();
  const bucketCardio = new Map();

  const bucketKeyOf = (rec) => {
    if (granularity === 'day') return (rec.date || '').slice(0, 10) || toLocalISO(new Date());
    if (granularity === 'month') return (rec.date || '').slice(0, 7) || toLocalISO(new Date()).slice(0, 7);
    return Number(rec.week || 1);
  };

  unifiedRecords.forEach((rec) => {
    const bk = bucketKeyOf(rec);
    bucketTotals.set(bk, (bucketTotals.get(bk) || 0) + 1);
    if (rec.category === 'strength') bucketStrength.set(bk, (bucketStrength.get(bk) || 0) + 1);
    else if (rec.category === 'lpo') bucketLpo.set(bk, (bucketLpo.get(bk) || 0) + 1);
    else if (rec.category === 'crossfit') bucketCf.set(bk, (bucketCf.get(bk) || 0) + 1);
    else if (rec.category === 'cardio') bucketCardio.set(bk, (bucketCardio.get(bk) || 0) + 1);
  });

  let orderedKeys = [];
  let weekLabels = [];
  if (granularity === 'day') {
    const todayISO = toLocalISO(new Date());
    const daySet = new Set(Array.from(bucketTotals.keys()));
    if (daySet.size < 7) {
      for (let i = 6; i >= 0; i--) daySet.add(addDaysISO(todayISO, -i));
    }
    orderedKeys = Array.from(daySet).sort().slice(-10);
    weekLabels = orderedKeys.map(formatDayShortPT);
  } else if (granularity === 'month') {
    const nowDt = new Date();
    const monthSet = new Set(Array.from(bucketTotals.keys()));
    for (let i = 5; i >= 0; i--) {
      const mDt = new Date(nowDt.getFullYear(), nowDt.getMonth() - i, 1);
      monthSet.add(`${mDt.getFullYear()}-${String(mDt.getMonth() + 1).padStart(2, '0')}`);
    }
    orderedKeys = Array.from(monthSet).sort().slice(-6);
    weekLabels = orderedKeys.map(formatMonthShortPT);
  } else {
    const maxWeek = Math.max(6, state.athlete.week || 1, ...Array.from(bucketTotals.keys()).map(Number).filter(Boolean));
    for (let w = 1; w <= maxWeek; w++) {
      orderedKeys.push(w);
      weekLabels.push(`Sem. ${w}`);
    }
  }

  const weeklyPoints = orderedKeys.map((k, idx) => ({
    label: weekLabels[idx],
    value: bucketTotals.has(k) ? bucketTotals.get(k) : null
  }));
  const buildSeriesPoints = (mapRef) =>
    orderedKeys.map((k, idx) => ({
      label: weekLabels[idx],
      value: mapRef.has(k) ? mapRef.get(k) : null
    }));

  const modalitySeries = [
    { key: 'strength', label: 'Musculação', color: '#1D4ED8', points: buildSeriesPoints(bucketStrength) },
    { key: 'crossfit', label: 'CrossFit', color: '#06B6D4', points: buildSeriesPoints(bucketCf) },
    { key: 'lpo', label: 'LPO', color: '#7C3AED', points: buildSeriesPoints(bucketLpo) },
    { key: 'cardio', label: 'Corrida / Natação', color: '#10B981', points: buildSeriesPoints(bucketCardio) }
  ];

  const totalHoursText = totalMinutes >= 60
    ? `${Math.floor(totalMinutes / 60)}h${String(totalMinutes % 60).padStart(2, '0')}`
    : `${totalMinutes} min`;

  const pureStrengthCount =
    strengthEntries.filter((e) => e.category === 'strength').length +
    garminOnlyEntries.filter((e) => e.category === 'strength').length;
  const pureLpoCount =
    lpoEntries.length +
    strengthEntries.filter((e) => e.category === 'lpo').length +
    garminOnlyEntries.filter((e) => e.category === 'lpo').length;
  const totalCfCount = cfEntries.length + garminOnlyEntries.filter((e) => e.category === 'crossfit').length;
  const totalCardioCount = cardioEntries.length + garminOnlyEntries.filter((e) => e.category === 'cardio').length;

  return {
    totalWorkouts,
    totalMinutes,
    totalHoursText,
    avgPse,
    strengthCount: pureStrengthCount,
    lpoCount: pureLpoCount,
    cfCount: totalCfCount,
    cardioCount: totalCardioCount,
    weekLabels,
    weeklyPoints,
    modalitySeries,
    unifiedRecords
  };
}

/**
 * Builds the Monthly Calendar Grid with colored modality dots (Musculação, CrossFit, LPO, Corrida/Natação)
 * combining app logs + synced Garmin activities (matching Photo 2!).
 */
export function getMonthlyCalendarData(state, year, monthIdx) {
  const monthNames = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  const ymPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  const dotsByDate = {};
  const addDot = (iso, cat) => {
    if (!iso || !iso.startsWith(ymPrefix)) return;
    if (!dotsByDate[iso]) dotsByDate[iso] = new Set();
    dotsByDate[iso].add(cat);
  };

  (state.sessionLogs || []).forEach((l) => addDot((l.date || '').slice(0, 10), l.type === 'lpo' ? 'lpo' : 'strength'));
  (state.crossfitArchive || []).forEach((cf) => addDot((cf.date || '').slice(0, 10), 'crossfit'));
  (state.lpoArchive || []).forEach((lpo) => addDot((lpo.date || '').slice(0, 10), 'lpo'));
  Object.entries(state.dailyCardios || {}).forEach(([iso, list]) => {
    if ((list || []).length > 0) addDot(iso, 'cardio');
  });
  Object.entries(state.dailyCrossfits || {}).forEach(([iso, list]) => {
    if ((list || []).length > 0) addDot(iso, 'crossfit');
  });
  Object.entries(state.dailyLpos || {}).forEach(([iso, list]) => {
    if ((list || []).length > 0) addDot(iso, 'lpo');
  });
  // Include synced Garmin activities too!
  (state.integrations?.recentActivities || []).forEach((a) => {
    if (!a?.date) return;
    const cat = a.category === 'lpo' ? 'lpo' : a.category === 'crossfit' ? 'crossfit' : a.category === 'cardio' ? 'cardio' : 'strength';
    addDot(a.date, cat);
  });

  const firstDay = new Date(year, monthIdx, 1);
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  // Monday-first column offset (0=SEG .. 6=DOM)
  const startOffset = (firstDay.getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push({ empty: true });

  const todayISO = toLocalISO(new Date());
  let activeDaysCount = 0;
  let totalSessionsInMonth = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${ymPrefix}-${String(d).padStart(2, '0')}`;
    const cats = Array.from(dotsByDate[iso] || []);
    if (cats.length > 0) {
      activeDaysCount++;
      totalSessionsInMonth += cats.length;
    }
    cells.push({
      empty: false,
      dayNum: d,
      iso,
      isToday: iso === todayISO,
      dots: cats
    });
  }

  // Adherence against elapsed weekdays in that month (Mon–Sat = 6 possible training days/week)
  const refDay = todayISO.startsWith(ymPrefix) ? Number(todayISO.slice(8, 10)) : daysInMonth;
  const expectedDays = Math.max(1, Math.round((refDay / 7) * 5));
  const adherencePct = totalSessionsInMonth === 0 ? 0 : Math.min(100, Math.round((activeDaysCount / expectedDays) * 100));

  return {
    title: `${monthNames[monthIdx]} ${year}`,
    year,
    monthIdx,
    cells,
    activeDaysCount,
    totalSessionsInMonth,
    adherencePct
  };
}

/**
 * Weekly stacked Strength + Core sets & average PSE curve (Photo 2 "Volume Semanal & PSE").
 */
export function getWeeklyVolumeAndPse(state) {
  const maxWeek = Math.max(6, state.athlete.week || 1);
  const rows = [];
  for (let w = 1; w <= maxWeek; w++) {
    const logs = (state.sessionLogs || []).filter((l) => Number(l.week || 1) === w);
    let strengthSets = 0;
    let coreSets = 0;
    const pses = [];
    logs.forEach((l) => {
      if (l.pse) pses.push(Number(l.pse));
      if (l.patterns) {
        Object.entries(l.patterns).forEach(([k, v]) => {
          if (k === 'Core') coreSets += Number(v || 0);
          else strengthSets += Number(v || 0);
        });
      } else {
        strengthSets += Number(l.setsCompleted || 0);
      }
    });
    const avgPse = pses.length > 0 ? Math.round((pses.reduce((a, b) => a + b, 0) / pses.length) * 10) / 10 : null;
    rows.push({
      label: `Sem. ${w}`,
      week: w,
      strengthSets,
      coreSets,
      avgPse
    });
  }
  return rows;
}

/**
 * Reconstructs completed workout logs & individual exercises performed on any past date
 * from permanent `sessionLogs` + `exerciseHistory` (so past days ALWAYS display what was done,
 * even if an older week rollover had cleared `activeDrafts`!).
 */
export function getRecordedDayWorkoutSummary(state, dayKey) {
  if (!dayKey || dayKey.length !== 10) return null;
  const logs = (state.sessionLogs || []).filter((l) => String(l.date || '').slice(0, 10) === dayKey);
  const catalog = state.exerciseCatalog || {};
  const exercises = [];

  Object.entries(state.exerciseHistory || {}).forEach(([exId, list]) => {
    const dayHits = (list || []).filter((e) => String(e.date || '').slice(0, 10) === dayKey);
    dayHits.forEach((hit) => {
      exercises.push({
        id: exId,
        name: catalog[exId]?.name || exId.replace(/_/g, ' '),
        category: catalog[exId]?.category || 'strength',
        weight: Number(hit.weight || 0),
        reps: hit.reps || 0,
        rir: hit.rir || '-',
        note: hit.note || ''
      });
    });
  });

  if (logs.length === 0 && exercises.length === 0) return null;
  return { logs, exercises };
}

export function getRadarAnalytics(state) {
  const recent = state.sessionLogs.slice(-5);

  const axes = JOINT_LIST.map((joint) => {
    if (recent.length === 0) {
      return { key: joint.key, label: joint.label, stress: 5, recovery: 100, avgPain: 0 };
    }
    const avgPain = recent.reduce((acc, log) => acc + Number(log.joints?.[joint.key] ?? 1), 0) / recent.length;
    const stress = Math.min(100, Math.round(avgPain * 10 + 12));
    const recovery = Math.max(15, Math.min(98, Math.round(100 - avgPain * 8.5)));
    return {
      key: joint.key,
      label: joint.label,
      stress,
      recovery,
      avgPain: Math.round(avgPain * 10) / 10
    };
  });

  // Accumulated Fatigue score (0-100)
  let fatigueScore = 0;
  let fatigueLabel = 'Descansado';
  let fatigueTone = 'emerald';
  if (recent.length > 0) {
    const avgPse = recent.reduce((acc, l) => acc + Number(l.pse || 6), 0) / recent.length;
    const avgReadiness = recent.reduce((acc, l) => {
      const opt = READINESS_OPTIONS.find((r) => r.key === l.readiness);
      return acc + (opt ? opt.score : 75);
    }, 0) / recent.length;
    const avgJointStress = axes.reduce((acc, a) => acc + a.stress, 0) / axes.length;
    fatigueScore = Math.min(96, Math.max(12, Math.round(avgPse * 5.2 + (100 - avgReadiness) * 0.45 + avgJointStress * 0.25)));
    fatigueLabel = 'Controlada';
    if (fatigueScore >= 70) {
      fatigueLabel = 'Alta (Deload sugerido)';
      fatigueTone = 'rose';
    } else if (fatigueScore >= 48) {
      fatigueLabel = 'Moderada';
      fatigueTone = 'amber';
    }
  }

  // Weekly Volume by Movement Pattern (sets)
  const patternTotals = {
    Empurrar: 0,
    Puxar: 0,
    Quadríceps: 0,
    Posterior: 0,
    Core: 0,
    'LPO/CF': 0
  };

  state.sessionLogs.slice(-7).forEach((log) => {
    if (!log.patterns) return;
    Object.entries(log.patterns).forEach(([pat, sets]) => {
      if (patternTotals[pat] !== undefined) {
        patternTotals[pat] += Number(sets);
      }
    });
  });

  const volumeBars = Object.entries(patternTotals).map(([label, sets]) => ({
    label,
    sets,
    target: label === 'Core' || label === 'LPO/CF' ? 10 : 12
  }));

  return {
    axes,
    fatigueScore,
    fatigueLabel,
    fatigueTone,
    volumeBars
  };
}

/**
 * Builds vertical Floating Queue Timeline for Tab 2 starting from TODAY forward (next 10 days!),
 * showing the real upcoming workouts across the week boundary (never stuck on last week!).
 */
export function buildFloatingTimeline(state) {
  const items = [];
  const todayISO = state.todayDayKey && state.todayDayKey.length === 10
    ? state.todayDayKey
    : toLocalISO(new Date());
  const projected = buildProjectedPlansMap(state, 10);

  for (let offset = 0; offset <= 10; offset++) {
    const iso = addDaysISO(todayISO, offset);
    const dt = parseLocalISO(iso);
    const wdKey = getRealTodayKey(dt);
    const wdMeta = WEEKDAYS.find((w) => w.key === wdKey) || { key: wdKey, label: wdKey, full: wdKey };
    const dateLabel = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const plan = projected[iso];
    if (!plan) continue;

    const pushEntry = (templateId, slot, slotStatus, subtitleOverride) => {
      if (!templateId || templateId === 'REST') return;
      const tpl = state.templates[templateId];
      let status = 'planned';
      let badgeText = offset === 1 ? 'Amanhã' : 'Próximo';

      if (state.travelMode.active && STRENGTH_SEQUENCE.includes(templateId)) {
        status = 'frozen';
        badgeText = 'Congelado (Viagem)';
      } else if (slotStatus === 'done') {
        status = 'done';
        badgeText = 'Concluído';
      } else if (offset === 0) {
        status = 'today';
        badgeText = 'Hoje';
      }

      const lpoTime = templateId === 'LPO' ? getLpoTimeForDay(iso) : '';
      const titleText = templateId === 'LPO'
        ? `LPO • ${lpoTime}`
        : (tpl ? tpl.code : templateId);

      items.push({
        id: `timeline_${iso}_${slot}_${templateId}`,
        dayKey: iso,
        dayShort: wdMeta.label,
        dayDateLabel: dateLabel,
        dayFull: wdMeta.full,
        slot,
        templateId,
        title: titleText,
        subtitle: subtitleOverride || (tpl ? tpl.goal : ''),
        type: tpl ? tpl.type : 'strength',
        status,
        badgeText
      });
    };

    if (plan.primary && plan.primary !== 'REST') {
      const sub = plan.primary === 'LPO'
        ? `LPO Fixo ${getLpoTimeForDay(iso)}`
        : (plan.secondary === 'LPO' ? 'Musculação Manhã • Fila Flutuante' : (plan.note || ''));
      pushEntry(plan.primary, 'primary', plan.status, sub);
    }

    if (plan.secondary) {
      const subSec = plan.secondary === 'LPO'
        ? `LPO Fixo ${getLpoTimeForDay(iso)} • 2º período (intervalo seguro)`
        : 'CrossFit • Faixa Paralela Independente';
      pushEntry(plan.secondary, 'secondary', plan.secondaryStatus || 'planned', subSec);
    }
  }

  return items;
}

// ==================== INTERVALS.ICU (GARMIN BRIDGE) REAL API ====================
export async function syncWithIntervalsIcu(state) {
  const athleteId = (state.integrations.intervalsAthleteId || '').trim();
  const apiKey = (state.integrations.intervalsApiKey || '').trim();

  if (!athleteId || !apiKey) {
    throw new Error('Preencha o Athlete ID e a API Key do Intervals.icu no Painel LM.');
  }

  const today = toLocalISO(new Date());
  const tomorrow = addDaysISO(today, 1);
  const monthAgo = addDaysISO(today, -35);
  const authHeader = 'Basic ' + btoa(`API_KEY:${apiKey}`);

  // 1. Fetch latest wellness (sleep) — sort explicitly by date descending so newest ALWAYS wins!
  const wellRes = await fetch(
    `https://intervals.icu/api/v1/athlete/${encodeURIComponent(athleteId)}/wellness?oldest=${monthAgo}&newest=${tomorrow}`,
    { headers: { Authorization: authHeader } }
  );

  if (!wellRes.ok) {
    throw new Error(`Erro Intervals.icu (${wellRes.status}). Verifique seu Athlete ID e API Key.`);
  }

  const wellnessList = await wellRes.json();
  const sortedWellness = [...(wellnessList || [])].sort((a, b) =>
    String(b.id || '').localeCompare(String(a.id || ''))
  );
  const latestWithSleep = sortedWellness.find((w) => w.sleepSecs > 0);
  if (latestWithSleep) {
    const mins = Math.round(latestWithSleep.sleepSecs / 60);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    state.athlete.sleepText = `${h}h${String(m).padStart(2, '0')}`;
    state.athlete.sleepHours = Math.round((mins / 60) * 100) / 100;
  }

  // 2. Fetch last 35 days of Garmin activities — sort EXPLICITLY newest-first by start_date_local!
  const actRes = await fetch(
    `https://intervals.icu/api/v1/athlete/${encodeURIComponent(athleteId)}/activities?oldest=${monthAgo}&newest=${tomorrow}`,
    { headers: { Authorization: authHeader } }
  );

  if (actRes.ok) {
    const acts = await actRes.json();
    if (Array.isArray(acts)) {
      const formatDuration = (totalSecs) => {
        const s = Math.max(0, Math.round(totalSecs));
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const remS = s % 60;
        if (h > 0) return `${h}h${String(m).padStart(2, '0')}`;
        return `${m}:${String(remS).padStart(2, '0')}`;
      };

      const parsedActs = acts
        .filter((a) => !a.deleted)
        .map((a) => {
          const rawType = String(a.type || a.sub_type || 'Workout');
          const lower = `${rawType} ${a.name || ''}`
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          const isLpo = /\blpo\b|snatch|clean|olympic/.test(lower);
          const isCrossfit = /crossfit|wod|hiit|metcon/.test(lower);
          const isSwim = /swim|nata/.test(lower);
          const isStrength = !isLpo && !isCrossfit && /weight|strength|muscul|forca|funcional|gym|workout/.test(lower);
          const isCardio = !isStrength && !isLpo && !isCrossfit && /cardio|run|corrida|treadmill|esteira|swim|nata|bike|cycl|cicl|yoga|mobil|core|walk|caminh|row|remo/.test(lower);
          const secs = a.moving_time || a.elapsed_time || 0;
          const distM = Number(a.distance || 0);
          const startDateTime = String(a.start_date_local || a.start_date || today);

          let paceStr = '';
          if (distM > 50 && secs > 0) {
            if (isSwim) {
              const secPer100m = secs / (distM / 100);
              paceStr = `${Math.floor(secPer100m / 60)}:${String(Math.round(secPer100m % 60)).padStart(2, '0')} /100m`;
            } else {
              const secPerKm = secs / (distM / 1000);
              paceStr = `${Math.floor(secPerKm / 60)}:${String(Math.round(secPerKm % 60)).padStart(2, '0')} /km`;
            }
          }

          const distLabel = distM >= 1000
            ? (isSwim ? `${Math.round(distM).toLocaleString('pt-BR')} m` : `${(distM / 1000).toFixed(2).replace('.', ',')} km`)
            : distM > 0
              ? `${Math.round(distM)} m`
              : '';

          return {
            id: String(a.id || Date.now()),
            startDateTime,
            date: startDateTime.slice(0, 10),
            name: a.name || rawType,
            type: rawType,
            category: isLpo ? 'lpo' : isCrossfit ? 'crossfit' : isStrength ? 'strength' : isCardio ? 'cardio' : 'other',
            durationMinutes: Math.max(1, Math.round(secs / 60)),
            durationFormatted: formatDuration(secs),
            distanceMeters: distM,
            distanceLabel: distLabel,
            paceStr,
            avgHr: a.average_heartrate ? Math.round(a.average_heartrate) : null,
            calories: a.calories ? Math.round(a.calories) : null,
            trainingLoad: a.icu_training_load ? Math.round(a.icu_training_load) : (a.training_load ? Math.round(a.training_load) : null)
          };
        })
        // Explicitly sort NEWEST FIRST (never rely on API order + .reverse()!)
        .sort((a, b) => String(b.startDateTime).localeCompare(String(a.startDateTime)));

      state.integrations.recentActivities = parsedActs.slice(0, 60);
      const latestStrength = parsedActs.find((a) => a.category === 'strength' || a.category === 'lpo' || a.category === 'crossfit');
      const latestCardio = parsedActs.find((a) => a.category === 'cardio');
      if (latestStrength) {
        state.integrations.lastStrengthMinutes = latestStrength.durationMinutes;
        state.integrations.lastActivityMinutes = latestStrength.durationMinutes;
      } else if (parsedActs.length > 0) {
        state.integrations.lastActivityMinutes = parsedActs[0].durationMinutes;
      }
      if (latestCardio) {
        state.integrations.lastCardioMinutes = latestCardio.durationMinutes;
      }
    }
  }

  state.integrations.garminViaIntervals = true;
  state.integrations.lastSyncAt = new Date().toISOString();
  state.integrations.lastSyncStatus = `Conectado • Sincronizado às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  return state.integrations;
}

/**
 * Maps AI-transcribed WODs (by weekday SEG..DOM) onto the matching upcoming/current calendar dates!
 */
export function saveTranscribedWodsToCalendar(state, workouts = []) {
  if (!state.weeklyBoxBoard) state.weeklyBoxBoard = {};
  const rolling = getRollingCalendarDays(new Date(), 1, 7);
  let savedCount = 0;

  workouts.forEach((w) => {
    const wd = String(w.weekday || 'QUA').toUpperCase().slice(0, 3);
    const matchDay = rolling.find((d) => d.weekdayKey === wd && !d.isPast) || rolling.find((d) => d.weekdayKey === wd);
    if (!matchDay) return;
    if (!state.weeklyBoxBoard[matchDay.iso]) state.weeklyBoxBoard[matchDay.iso] = [];
    // Replace same modality entry for that date to avoid duplicates on re-scan
    const modality = w.modality === 'lpo' ? 'lpo' : 'crossfit';
    state.weeklyBoxBoard[matchDay.iso] = state.weeklyBoxBoard[matchDay.iso].filter((item) => item.modality !== modality);
    state.weeklyBoxBoard[matchDay.iso].push({
      id: `board_${matchDay.iso}_${modality}_${Date.now()}`,
      dateISO: matchDay.iso,
      weekday: wd,
      modality,
      title: w.title || (modality === 'lpo' ? 'LPO do Dia' : 'WOD do Box'),
      description: w.description || '',
      loggedAsDone: false
    });
    savedCount++;
  });

  return savedCount;
}

function normalizeStrongBaseDayKey(rawKey) {
  const clean = String(rawKey || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (clean.startsWith('SEG') || clean === 'DIA 1' || clean === 'DAY 1' || clean === 'MON') return 'SEG';
  if (clean.startsWith('TER') || clean === 'DIA 2' || clean === 'DAY 2' || clean === 'TUE') return 'TER';
  if (clean.startsWith('QUA') || clean === 'DIA 3' || clean === 'DAY 3' || clean === 'WED') return 'QUA';
  if (clean.startsWith('QUI') || clean === 'DIA 4' || clean === 'DAY 4' || clean === 'THU') return 'QUI';
  if (clean.startsWith('SEX') || clean === 'DIA 5' || clean === 'DAY 5' || clean === 'FRI') return 'SEX';
  if (clean.startsWith('SAB') || clean === 'DIA 6' || clean === 'DAY 6' || clean === 'SAT') return 'SAB';
  if (clean.startsWith('DOM') || clean === 'DIA 7' || clean === 'DAY 7' || clean === 'SUN') return 'DOM';
  return null;
}

function normalizeStrongBaseByDay(rawByDay) {
  const out = {};
  if (!rawByDay || typeof rawByDay !== 'object') return out;
  Object.entries(rawByDay).forEach(([k, val]) => {
    const wd = normalizeStrongBaseDayKey(k);
    if (!wd) return;
    if (Array.isArray(val)) {
      const items = val.map((x) => String(x || '').trim()).filter(Boolean);
      if (items.length > 0) out[wd] = { title: '', items };
    } else if (val && typeof val === 'object') {
      const items = Array.isArray(val.items) ? val.items.map((x) => String(x || '').trim()).filter(Boolean) : [];
      if (items.length > 0) {
        out[wd] = { title: String(val.title || '').trim(), items };
      }
    }
  });
  return out;
}

/**
 * Resolves the exact Strong Base mobility protocol for a given calendar day (SEG–SEX only;
 * strictly fixed to the week the Strong Base PDF belongs to — NEVER repeats last week's Strong Base on next week!).
 * On Sáb/Dom returns null so the weekend UI displays pending SEG–SEX Strong Base days to pick from!
 */
export function getStrongBaseWarmupForDay(sb, dayKey, templateId = '') {
  if (!sb) return null;
  const wd = getWeekdayFromKey(dayKey);
  if (wd === 'SAB' || wd === 'DOM') return null;

  // Enforce fixed week: if Strong Base has weekMondayISO and dayKey belongs to a DIFFERENT week, don't leak it!
  if (sb.weekMondayISO && dayKey && dayKey.length === 10) {
    const dayMonday = getMondayISO(parseLocalISO(dayKey));
    if (dayMonday !== sb.weekMondayISO && !sb.manualOverrideAllWeeks) {
      return null;
    }
  }

  const dayData = sb.byDay?.[wd];
  if (dayData && Array.isArray(dayData.items) && dayData.items.length > 0) {
    const subTitle = dayData.title ? ` — ${dayData.title}` : '';
    return {
      title: `${sb.label || 'Strong Base'} • ${wd}${subTitle}`,
      items: [...dayData.items]
    };
  }

  const isLower = templateId === 'TREINO_C';
  const fallbackItems = isLower
    ? (sb.lowerMobility?.length ? sb.lowerMobility : sb.upperMobility)
    : (sb.upperMobility?.length ? sb.upperMobility : sb.lowerMobility);

  if (Array.isArray(fallbackItems) && fallbackItems.length > 0) {
    return {
      title: `${sb.label || 'Strong Base'} • Mobilidade`,
      items: [...fallbackItems]
    };
  }
  return null;
}

/**
 * For Saturday/Sunday: returns Strong Base routines from SEG–SEX of the same week
 * that have NOT been marked as done yet, so the athlete can pick one to make up on the weekend!
 */
export function getPendingStrongBaseDays(state, referenceISO) {
  const sb = state?.strongBaseActive;
  if (!sb?.byDay) return [];
  const mondayISO = referenceISO && referenceISO.length === 10
    ? getMondayISO(parseLocalISO(referenceISO))
    : getMondayISO(new Date());

  const weekdays = ['SEG', 'TER', 'QUA', 'QUI', 'SEX'];
  const pending = [];
  weekdays.forEach((wd, offset) => {
    const dayData = sb.byDay[wd];
    if (!dayData || !Array.isArray(dayData.items) || dayData.items.length === 0) return;
    const wdISO = addDaysISO(mondayISO, offset);
    // Check if any draft on that weekday marked warmup.done === true
    const alreadyDone = Object.entries(state.activeDrafts || {}).some(
      ([k, d]) => k.startsWith(`${wdISO}__`) && d?.warmup?.done
    );
    if (!alreadyDone) {
      pending.push({
        weekday: wd,
        iso: wdISO,
        title: dayData.title || `Strong Base ${wd}`,
        items: dayData.items
      });
    }
  });
  return pending;
}

export function refreshDraftsWithStrongBase(state) {
  if (!state?.strongBaseActive) return;
  const sb = state.strongBaseActive;
  Object.entries(state.activeDrafts || {}).forEach(([k, draft]) => {
    if (!draft?.warmup) return;
    const [draftDayKey, draftTemplateId] = k.split('__');
    const sbWarmup = getStrongBaseWarmupForDay(sb, draftDayKey, draftTemplateId || '');
    if (sbWarmup) {
      draft.warmup.title = sbWarmup.title;
      draft.warmup.items = sbWarmup.items;
      draft.warmup.sbId = sb.id;
    }
  });
}

/**
 * Saves a parsed Strong Base PDF mobility plan (fixed to current week Monday ISO) into the 6-month archive.
 */
export function applyStrongBaseProtocol(state, parsed, pdfName = 'Strong Base.pdf') {
  if (!state.strongBaseArchive) state.strongBaseArchive = [];
  const byDay = normalizeStrongBaseByDay(parsed.byDay);
  const nowDt = new Date();
  const entry = {
    id: `sb_${Date.now()}`,
    addedAt: toLocalISO(nowDt),
    weekMondayISO: getMondayISO(nowDt),
    pdfName,
    label: parsed.label || pdfName.replace(/\.pdf$/i, ''),
    summary: parsed.summary || '',
    byDay,
    upperMobility: Array.isArray(parsed.upperMobility) ? parsed.upperMobility : [],
    lowerMobility: Array.isArray(parsed.lowerMobility) ? parsed.lowerMobility : [],
    generalNotes: parsed.generalNotes || ''
  };
  state.strongBaseArchive.unshift(entry);
  state.strongBaseActive = entry;

  refreshDraftsWithStrongBase(state);

  return entry;
}
