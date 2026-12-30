import { STRENGTH_SEQUENCE } from '../data.js';
import {
  resolveDayWorkout,
  getOrCreateWorkoutDraft,
  getProgressionHint,
  getRollingCalendarDays,
  getDayPlan,
  getWeekdayFromKey,
  getPendingStrongBaseDays,
  getRecordedDayWorkoutSummary,
  getLpoTimeForDay,
  formatShortDateLabel,
  unitLabel,
  formatKg
} from '../engine.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderHojeTab(state, userItems = [], printThumbUrls = {}) {
  const dayKey = state.selectedDayKey;
  const wdKey = getWeekdayFromKey(dayKey);
  const isWeekend = wdKey === 'SAB' || wdKey === 'DOM';
  const resolved = resolveDayWorkout(state, dayKey, state.selectedSlot);
  const { templateId, activeSlot, dayPlan, isFrozenStrength } = resolved;
  const draft = getOrCreateWorkoutDraft(state, dayKey, templateId);

  const isStrengthDay = STRENGTH_SEQUENCE.includes(templateId) || templateId === 'CONSOLIDATED';
  const isCrossfitDay = dayPlan.primary === 'CROSSFIT' || dayPlan.secondary === 'CROSSFIT';
  const isCrossfitView = templateId === 'CROSSFIT';
  const isLpoView = templateId === 'LPO';
  const hasTwoSessions = Boolean(dayPlan.primary && dayPlan.primary !== 'REST' && dayPlan.secondary);
  const currentSlotStatus = activeSlot === 'secondary' ? dayPlan.secondaryStatus : dayPlan.status;
  const cfPrints = userItems.filter((it) => it.kind === 'cf_print');

  const visibleExercises = draft ? draft.exercises : [];
  const activeExercises = visibleExercises.filter((ex) => !ex.skipped);
  const skippedExercisesCount = visibleExercises.length - activeExercises.length;
  const totalSets = activeExercises.reduce((acc, ex) => acc + ex.sets.length, 0);
  const doneSets = activeExercises.reduce((acc, ex) => acc + ex.sets.filter((s) => s.done).length, 0);
  const progressPct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : (visibleExercises.length > 0 ? 100 : 0);
  const estMin = draft ? Math.max(20, Math.round(draft.estMinutes)) : 0;

  // Weekly progress counts for Photo 3 summary pill
  const strDoneWk = (state.queue.completedStrengthThisWeek || []).length;
  const cfDoneWk = state.queue.crossfitDoneThisWeek ? 1 : 0;
  const lpoDoneWk = (state.queue.lpoDoneDays || []).length;

  // Top Status Strip (Photo 3 Apple Clean Light pills: Sono | Weekly Counter | Fila | Garmin)
  const topStatusStripHtml = `
    <div class="status-strip">
      <button type="button" class="status-chip" data-action="edit-sleep">
        😴 Sono: ${escapeHtml(state.athlete.sleepText)}
      </button>
      <span class="status-chip">
        Musc ${strDoneWk}/5 • CF ${cfDoneWk} • LPO ${lpoDoneWk}/2
      </span>
      <button type="button" class="status-chip cobalt" data-action="open-fila-view">
        📋 Fila
      </button>
      <button type="button" class="status-chip ${state.integrations.garminViaIntervals ? 'emerald' : ''}" data-action="open-garmin-modal">
        ⌚ Garmin ${state.integrations.garminViaIntervals ? 'On' : 'Conectar'}
      </button>
    </div>
  `;

  // Quick Actions Row (Reversed arrow ⏪ for Anticipate; Quick Mode removed; Consolidate opens 2-workout picker!)
  const canSwapOrAnticipate = !state.travelMode.active;
  const quickActionsHtml = `
    <div class="quick-actions" role="toolbar" aria-label="Ações rápidas">
      ${canSwapOrAnticipate ? `
        <button class="action-chip" data-action="open-swap-workout">
          ${isStrengthDay ? '🔀 Trocar / ⏪ Antecipar' : '⏪ Antecipar Treino'}
        </button>
      ` : ''}
      ${isStrengthDay && !state.travelMode.active ? `
        <button class="action-chip" data-action="postpone-today">
          ⏭️ Adiar
        </button>
        <button class="action-chip ${state.queue.consolidateMode ? 'active' : ''}" data-action="open-consolidate-picker">
          🔄 Consolidar
        </button>
      ` : ''}
      ${isCrossfitDay ? `
        <button class="action-chip accent-cf" data-action="open-swap-cf" data-day="${dayKey}">
          🔄 Trocar dia CF
        </button>
      ` : ''}
    </div>
  `;

  // Horizontal Scrollable Multi-Week Calendar Strip (-7 past days to +14 upcoming days)
  const rollingDays = getRollingCalendarDays(new Date(), 7, 14);
  const selectedShort = formatShortDateLabel(dayKey);
  const isViewingToday = dayKey === state.todayDayKey;

  const dayStripHtml = `
    <div class="day-strip-shell">
      <div class="row-between" style="padding:0 4px 6px;">
        <span style="font-size:10.5px;font-weight:700;color:#64748B;">← Sem. passada • Arraste • Próximas →</span>
        ${!isViewingToday ? `<button type="button" class="mini-link-btn" style="padding:2px 6px;font-size:11.5px;" data-action="select-day" data-day="${state.todayDayKey}">↩ Voltar p/ Hoje</button>` : `<span style="font-size:11px;font-weight:700;color:#1D4ED8;">Hoje • ${selectedShort}</span>`}
      </div>
      <div class="day-strip" id="day-strip-scroll" role="tablist" aria-label="Calendário de treinos">
        ${rollingDays.map((d) => {
          const plan = getDayPlan(state, d.iso);
          const isToday = d.iso === state.todayDayKey;
          const isSelected = d.iso === state.selectedDayKey;
          const dots = [];
          if (plan.status === 'done') {
            dots.push('<span class="day-dot done"></span>');
          } else {
            if (state.travelMode.active && plan.primary !== 'REST') {
              dots.push('<span class="day-dot travel"></span>');
            } else if (STRENGTH_SEQUENCE.includes(plan.primary)) {
              dots.push('<span class="day-dot strength"></span>');
            } else if (plan.primary === 'CROSSFIT') {
              dots.push('<span class="day-dot crossfit"></span>');
            } else if (plan.primary === 'LPO') {
              dots.push('<span class="day-dot lpo"></span>');
            }
          }
          if (plan.secondary === 'LPO') {
            dots.push(`<span class="day-dot ${plan.secondaryStatus === 'done' ? 'done' : 'lpo'}"></span>`);
          }
          if (plan.secondary === 'CROSSFIT') {
            dots.push(`<span class="day-dot ${plan.secondaryStatus === 'done' ? 'done' : 'crossfit'}"></span>`);
          }
          if ((state.dailyCrossfits?.[d.iso] || []).length > 0 && plan.primary !== 'CROSSFIT' && plan.secondary !== 'CROSSFIT') {
            dots.push('<span class="day-dot crossfit"></span>');
          }
          return `
            ${d.isWeekStart ? '<div class="day-week-divider" aria-hidden="true"></div>' : ''}
            <button class="day-btn ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${d.isPast ? 'is-past' : ''}" data-action="select-day" data-day="${d.iso}" role="tab" aria-selected="${isSelected}">
              <span class="day-name">${d.label}</span>
              <span class="day-num">${d.dayNum}</span>
              <span class="day-dot-row">${dots.join('') || '<span class="day-dot"></span>'}</span>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;

  // Dual-session switcher when day has Morning Strength + Afternoon LPO or Parallel CrossFit
  let dualSessionHtml = '';
  if (hasTwoSessions) {
    const primaryLabel = dayPlan.primary.replace('_', ' ');
    const secLabel = dayPlan.secondary === 'LPO'
      ? `🏋️ LPO • ${getLpoTimeForDay(dayKey)}`
      : dayPlan.secondary === 'CROSSFIT'
        ? '🔥 CrossFit (Paralelo)'
        : dayPlan.secondary;
    dualSessionHtml = `
      <div class="slot-switcher" role="tablist" aria-label="Sessões do dia">
        <button type="button" class="slot-btn ${activeSlot === 'primary' ? 'active' : ''}" data-action="select-slot" data-slot="primary">
          <span>🌅 ${escapeHtml(primaryLabel)}</span>
          ${dayPlan.status === 'done' ? '<span class="slot-check">✓</span>' : ''}
        </button>
        <button type="button" class="slot-btn ${activeSlot === 'secondary' ? 'active' : ''}" data-action="select-slot" data-slot="secondary">
          <span>${escapeHtml(secLabel)}</span>
          ${dayPlan.secondaryStatus === 'done' ? '<span class="slot-check">✓</span>' : ''}
        </button>
      </div>
    `;
  }

  // Synced Garmin Activity Cards for this exact date (Photo 3!)
  const dayGarminActs = (state.integrations?.recentActivities || []).filter((a) => a.date === dayKey);
  const garminDayCardsHtml = dayGarminActs.length > 0
    ? dayGarminActs
        .map(
          (act, idx) => `
            <section class="garmin-activity-card">
              <div class="row-between" style="gap:8px;">
                <div style="font-size:14.5px;font-weight:800;color:#0F172A;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                  ${idx + 1}. ${escapeHtml(String(act.name || act.type).toUpperCase())}
                </div>
                <span class="garmin-synced-pill">⌚ Garmin • Sincronizado</span>
              </div>
              <div class="garmin-metric-grid">
                ${act.distanceLabel ? `
                  <div class="garmin-metric-box">
                    <div class="garmin-metric-label">Distância</div>
                    <div class="garmin-metric-val">${escapeHtml(act.distanceLabel)}</div>
                  </div>
                ` : ''}
                <div class="garmin-metric-box">
                  <div class="garmin-metric-label">Duração</div>
                  <div class="garmin-metric-val">${escapeHtml(act.durationFormatted || `${act.durationMinutes} min`)}</div>
                </div>
                ${act.paceStr ? `
                  <div class="garmin-metric-box">
                    <div class="garmin-metric-label">Pace</div>
                    <div class="garmin-metric-val">${escapeHtml(act.paceStr)}</div>
                  </div>
                ` : ''}
                ${act.avgHr ? `
                  <div class="garmin-metric-box">
                    <div class="garmin-metric-label">FC Média${act.trainingLoad ? ' / Carga' : ''}</div>
                    <div class="garmin-metric-val">${act.avgHr} bpm${act.trainingLoad ? ` • ${act.trainingLoad}` : ''}</div>
                  </div>
                ` : ''}
                ${!act.avgHr && act.calories ? `
                  <div class="garmin-metric-box">
                    <div class="garmin-metric-label">Calorias</div>
                    <div class="garmin-metric-val">${act.calories} kcal</div>
                  </div>
                ` : ''}
              </div>
            </section>
          `
        )
        .join('')
    : '';

  // Clean White Workout Hero Card (Apple Clean Light — Photo 3!)
  // If draft is empty (e.g. past ad-hoc Sunday workout), reconstruct directly from permanent sessionLogs + exerciseHistory!
  const recordedPast = (!draft || (draft.exercises?.length === 0 && !isCrossfitView && !isLpoView))
    ? getRecordedDayWorkoutSummary(state, dayKey)
    : null;

  let workoutBlockHtml = '';
  if (!draft && recordedPast) {
    const mainLog = recordedPast.logs[recordedPast.logs.length - 1];
    workoutBlockHtml = `
      <section class="workout-hero" style="border-left:4px solid #10B981;">
        <div class="hero-top-tags">
          <span class="badge badge-emerald">✓ Treino Concluído • ${selectedShort}</span>
          ${mainLog?.pse ? `<span class="badge badge-slate">PSE ${mainLog.pse}/10</span>` : ''}
        </div>
        <h1>${escapeHtml(mainLog?.workoutName || 'TREINO REALIZADO')}</h1>
        <p class="workout-hero-goal">
          ${mainLog ? `⏱️ ${mainLog.durationMinutes} min • ${mainLog.setsCompleted || recordedPast.exercises.length} séries concluídas` : `${recordedPast.exercises.length} exercícios registrados neste dia`}
        </p>
        <div class="progress-track">
          <div class="progress-fill emerald" style="width:100%"></div>
        </div>
      </section>

      ${recordedPast.exercises.length > 0 ? `
        <section class="card">
          <div class="row-between" style="margin-bottom:8px;">
            <div>
              <div class="section-label" style="margin-bottom:1px;color:#047857;">Histórico Salvo • ${selectedShort}</div>
              <h3 class="card-title" style="font-size:15px;">✓ Exercícios Realizados (${recordedPast.exercises.length})</h3>
            </div>
            <button type="button" class="mini-link-btn" data-action="open-add-exercise" data-mode="strength">＋ Adicionar</button>
          </div>
          <div class="stack-sm">
            ${recordedPast.exercises
              .map(
                (ex) => `
                  <div class="pdf-item" style="background:#F7FEFB;border-color:rgba(16,185,129,0.35);">
                    <div class="ex-order-badge done" style="width:26px;height:26px;font-size:12px;">✓</div>
                    <div class="pdf-info">
                      <div class="pdf-title">${escapeHtml(ex.name)}</div>
                      <div class="pdf-meta">
                        ${ex.weight > 0 ? `<strong>${formatKg(ex.weight)} kg</strong> × ${ex.reps} reps` : `${ex.reps} reps`} • RIR ${escapeHtml(ex.rir)}${ex.note ? ` • ${escapeHtml(ex.note)}` : ''}
                      </div>
                    </div>
                  </div>
                `
              )
              .join('')}
          </div>
        </section>
      ` : ''}
    `;
  } else if (!draft) {
    workoutBlockHtml = `
      <section class="workout-hero">
        <div class="hero-top-tags">
          <span class="badge badge-emerald">🌿 Dia Livre / Recuperação</span>
          ${dayPlan.status === 'postponed' ? '<span class="badge badge-amber">Treino Adiado</span>' : ''}
        </div>
        <h1>DESCANSO ATIVO</h1>
        <p class="workout-hero-goal">${escapeHtml(dayPlan.note || 'Sem musculação obrigatória hoje. Você pode antecipar um treino (⏪ Antecipar) ou registrar cardio/extra abaixo.')}</p>
        <div class="row-between" style="margin-top:6px;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" data-action="open-add-exercise">＋ Registrar Atividade</button>
          <button class="btn btn-sm btn-soft-cobalt" data-action="open-fila-view">Ver Fila →</button>
        </div>
      </section>
    `;
  } else if (isCrossfitView) {
    const dayCfCount = (state.dailyCrossfits?.[dayKey] || []).length;
    workoutBlockHtml = `
      <section class="workout-hero" style="border-left:4px solid #7C3AED;">
        <div class="hero-top-tags">
          <span class="badge badge-violet">🔥 CrossFit • Fixo da Semana</span>
          ${dayCfCount > 0 ? '<span class="badge badge-emerald">✓ Registrado</span>' : '<span class="badge badge-amber">Aguardando WOD / Print</span>'}
        </div>
        <h1>CROSSFIT • ${selectedShort}</h1>
        <p class="workout-hero-goal">Dia fixo da semana (não segue fila flutuante). Consulte os prints ou registre o WOD realizado.</p>
        <div class="row-between" style="margin-top:6px;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" data-action="open-add-exercise" data-mode="crossfit">＋ Registrar WOD / Print</button>
          <button class="btn btn-sm btn-secondary" data-action="open-swap-cf" data-day="${dayKey}">🔄 Trocar dia</button>
        </div>
      </section>

      ${cfPrints.length > 0 ? `
        <section class="card" style="padding:12px 14px;">
          <div class="row-between" style="margin-bottom:8px;">
            <div>
              <div class="section-label" style="margin-bottom:1px;color:#6D28D9;">Consulta • Não conta como treino</div>
              <h3 class="card-title" style="font-size:14px;">📋 Quadro da Semana (${cfPrints.length} prints)</h3>
            </div>
            <button type="button" class="mini-link-btn" style="color:#6D28D9;" data-action="goto-tab" data-tab="acervo">Acervo →</button>
          </div>
          <div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:2px;">
            ${cfPrints
              .map(
                (p) => `
                  <button type="button" data-action="view-cf-print" data-id="${p.id}" style="flex:0 0 88px;height:108px;border-radius:10px;overflow:hidden;border:1px solid #CBD5E1;padding:0;background:#0F172A;cursor:pointer;">
                    ${printThumbUrls[p.id] ? `<img src="${printThumbUrls[p.id]}" alt="${escapeHtml(p.name)}" style="width:100%;height:100%;object-fit:cover;display:block;" />` : ''}
                  </button>
                `
              )
              .join('')}
          </div>
        </section>
      ` : ''}
    `;
  } else if (isLpoView) {
    const lpoTime = getLpoTimeForDay(dayKey);
    const dayLpoCount = (state.dailyLpos?.[dayKey] || []).length;
    const prs = state.lpoPrs || [];
    const activePr = prs.find((p) => p.id === state.selectedLpoPrId) || prs[0] || { id: 'lpo_snatch', name: 'Snatch', prKg: 0 };
    const pctSteps = [60, 70, 75, 80, 85, 90, 95];

    workoutBlockHtml = `
      <section class="workout-hero" style="border-left:4px solid #D97706;">
        <div class="hero-top-tags">
          <span class="badge badge-amber">🏋️ LPO Fixo • ${lpoTime}</span>
          ${dayLpoCount > 0 ? '<span class="badge badge-emerald">✓ Registrado</span>' : '<span class="badge badge-cobalt">Baseado em PR</span>'}
        </div>
        <h1>LPO • ${selectedShort} (${lpoTime})</h1>
        <p class="workout-hero-goal">Sessão fixa (não entra na fila flutuante). Use sua tabela de % abaixo e registre o treino realizado.</p>
        <div class="row-between" style="margin-top:6px;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" data-action="open-add-exercise" data-mode="lpo">＋ Registrar LPO / Print</button>
          <button class="btn btn-sm btn-secondary" data-action="edit-lpo-pr" data-id="${activePr.id}">🏆 Editar PRs</button>
        </div>
      </section>

      <section class="card">
        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <div class="section-label" style="margin-bottom:1px;color:#B45309;">Cargas por Porcentagem</div>
            <h3 class="card-title" style="font-size:15px;">🏆 Meus PRs de LPO</h3>
          </div>
          <button type="button" class="mini-link-btn" data-action="add-lpo-pr">＋ Movimento</button>
        </div>
        <div class="quick-actions" style="margin-bottom:10px;">
          ${prs
            .map(
              (p) => `
                <button type="button" class="action-chip ${p.id === activePr.id ? 'active' : ''}" style="padding:7px 11px;font-size:11.5px;" data-action="select-lpo-pr" data-id="${p.id}">
                  ${escapeHtml(p.name)}${p.prKg > 0 ? ` (${formatKg(p.prKg)}kg)` : ''}
                </button>
              `
            )
            .join('')}
        </div>
        <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:12px;padding:11px;">
          <div class="row-between" style="margin-bottom:8px;">
            <div>
              <span style="font-size:13.5px;font-weight:800;color:#0F172A;">${escapeHtml(activePr.name)}</span>
              <span class="badge ${activePr.prKg > 0 ? 'badge-amber' : 'badge-slate'}" style="margin-left:6px;">
                ${activePr.prKg > 0 ? `PR: ${formatKg(activePr.prKg)} kg` : 'PR não definido'}
              </span>
            </div>
            <button type="button" class="btn btn-sm btn-soft-cobalt" style="padding:5px 10px;font-size:11.5px;" data-action="edit-lpo-pr" data-id="${activePr.id}">
              ✏️ ${activePr.prKg > 0 ? 'Alterar PR' : 'Definir PR'}
            </button>
          </div>
          ${activePr.prKg > 0 ? `
            <div class="pct-grid">
              ${pctSteps
                .map((pct) => {
                  const val = Math.round((activePr.prKg * (pct / 100)) * 2) / 2;
                  return `
                    <div class="pct-pill">
                      <span class="pct-label">${pct}%</span>
                      <span class="pct-kg">${formatKg(val)}</span>
                    </div>
                  `;
                })
                .join('')}
            </div>
          ` : `
            <div class="muted" style="font-size:12px;line-height:1.4;">
              Toque em <strong>Definir PR</strong> para calcular automaticamente as cargas de 60% a 95%.
            </div>
          `}
        </div>
      </section>
    `;
  } else {
    const heroBadges = [];
    if (state.travelMode.active) {
      heroBadges.push(`<span class="badge badge-cobalt">✈️ Modo Viagem • ${state.travelMode.style === 'hotel' ? 'Hotel' : 'Sem Academia'}</span>`);
      if (isFrozenStrength) heroBadges.push(`<span class="badge badge-amber">Fila & PRs Congelados</span>`);
    } else if (templateId === 'CONSOLIDATED') {
      heroBadges.push(`<span class="badge badge-cobalt">🔄 ${escapeHtml(draft.code || 'Consolidado')}</span>`);
    } else if (draft.type === 'extra') {
      heroBadges.push(`<span class="badge badge-cobalt">🏋️ Treino Extra • ${selectedShort}</span>`);
    } else {
      heroBadges.push(`<span class="badge badge-cobalt">⚡ Fila Flutuante${hasTwoSessions ? ' • Manhã' : ''}</span>`);
    }

    if (state.queue.readaptationActive && draft.type === 'strength') {
      heroBadges.push(`<span class="badge badge-amber">📉 Readaptação -10%</span>`);
    }
    if (currentSlotStatus === 'done') {
      heroBadges.push(`<span class="badge badge-emerald">✓ Concluído</span>`);
    }

    workoutBlockHtml = `
      <section class="workout-hero">
        <div class="hero-top-tags">${heroBadges.join('')}</div>
        <h1>${escapeHtml(draft.name)}</h1>
        <p class="workout-hero-goal">${escapeHtml(draft.goal)}</p>
        <div class="hero-metrics">
          <span>⏱️ ${draft.completedSummary ? `Realizado: <strong>${draft.completedSummary.durationMinutes} min</strong> • PSE ${draft.completedSummary.pse}` : `Estimativa: <strong>~${estMin} min</strong>`}</span>
          <span><strong>${doneSets}/${totalSets}</strong> séries (${progressPct}%)${skippedExercisesCount > 0 ? ` • ${skippedExercisesCount} pulado${skippedExercisesCount > 1 ? 's' : ''}` : ''}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${progressPct === 100 ? 'emerald' : ''}" style="width:${progressPct}%"></div>
        </div>
      </section>
    `;
  }

  // Strong Base / Mobility Block:
  // - SEG–SEX: shows this week's Strong Base for that exact weekday (with ✓ and "Não fiz")
  // - SÁB / DOM: no default Strong Base — lets user pick any PENDING SEG–SEX Strong Base not yet completed!
  let warmupBlockHtml = '';
  if (isWeekend && !isCrossfitView && !isLpoView) {
    const pendingSb = getPendingStrongBaseDays(state, dayKey);
    const chosenWeekendSb = draft?.warmup?.weekendPickedWd ? draft.warmup : null;
    if (pendingSb.length > 0 || chosenWeekendSb) {
      warmupBlockHtml = `
        <section class="warmup-card ${chosenWeekendSb?.done ? 'done' : ''}">
          <div class="row-between" style="margin-bottom:6px;">
            <div>
              <div class="section-label" style="margin-bottom:1px;color:#B45309;">Fim de Semana • Repor Pendente</div>
              <div style="font-size:13.5px;font-weight:800;color:#0F172A;">
                🧘 ${chosenWeekendSb ? escapeHtml(chosenWeekendSb.title) : 'Strong Base Pendente (SEG–SEX)'}
              </div>
            </div>
            ${chosenWeekendSb ? `
              <button
                type="button"
                class="set-check-btn ${chosenWeekendSb.done ? 'done' : ''}"
                style="width:30px;height:30px;font-size:14px;flex-shrink:0;"
                data-action="toggle-warmup-done"
              >✓</button>
            ` : ''}
          </div>
          ${pendingSb.length > 0 ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:${chosenWeekendSb ? '8px' : '0'};">
              ${pendingSb
                .map(
                  (p) => `
                    <button
                      type="button"
                      class="action-chip ${chosenWeekendSb?.weekendPickedWd === p.weekday ? 'active' : ''}"
                      style="padding:5px 10px;font-size:11.5px;"
                      data-action="pick-weekend-strongbase"
                      data-wd="${p.weekday}"
                    >🧘 ${p.weekday}</button>
                  `
                )
                .join('')}
            </div>
          ` : ''}
          ${chosenWeekendSb ? `
            <ul class="warmup-list">
              ${(chosenWeekendSb.items || []).map((it) => `<li>${escapeHtml(it)}</li>`).join('')}
            </ul>
          ` : `<div class="muted" style="font-size:11.5px;margin-top:4px;">Sáb/Dom não têm Strong Base fixo. Toque em um dia pendente acima para fazê-lo hoje!</div>`}
        </section>
      `;
    }
  } else if (draft && draft.warmup && !isCrossfitView && !isLpoView) {
    const warmupSkipped = Boolean(draft.warmup.skipped);
    warmupBlockHtml = `
      <section class="warmup-card ${draft.warmup.done ? 'done' : ''} ${warmupSkipped ? 'skipped' : ''}">
        <div class="row-between" style="gap:6px;">
          <button type="button" class="warmup-toggle-btn" data-action="toggle-warmup-expand" aria-expanded="${draft.warmup.expanded ? 'true' : 'false'}">
            <span style="${warmupSkipped ? 'text-decoration:line-through;color:#64748B;' : ''}">🧘 ${escapeHtml(draft.warmup.title || 'Mobilidade & Strong Base')}${warmupSkipped ? ' • Não feito' : ''}</span>
            <span class="warmup-chevron">${draft.warmup.expanded ? '▴' : '▾'}</span>
          </button>
          <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
            <button
              type="button"
              class="skip-warmup-btn ${warmupSkipped ? 'active' : ''}"
              data-action="toggle-warmup-skip"
            >${warmupSkipped ? '↩' : 'Não fiz'}</button>
            <button
              type="button"
              class="set-check-btn ${draft.warmup.done ? 'done' : ''}"
              style="width:30px;height:30px;font-size:14px;flex-shrink:0;"
              data-action="toggle-warmup-done"
              aria-label="Marcar mobilidade concluída"
            >✓</button>
          </div>
        </div>
        ${draft.warmup.expanded ? `
          <ul class="warmup-list">
            ${(draft.warmup.items || []).map((it) => `<li>${escapeHtml(it)}</li>`).join('')}
          </ul>
          <div class="row-between" style="margin-top:8px;">
            <span class="muted" style="font-size:11px;">${state.strongBaseActive ? `Strong Base fixo da semana (${state.strongBaseArchive?.length || 1} salvos)` : 'Suba o PDF da Strong Base no Acervo'}</span>
            <button type="button" class="mini-link-btn" style="padding:2px 6px;font-size:11px;" data-action="goto-tab" data-tab="acervo">Acervo →</button>
          </div>
        ` : ''}
      </section>
    `;
  }

  // AI-Transcribed Box WOD Board (strictly keyed to exact dateISO!)
  const boxBoardItems = (state.weeklyBoxBoard && state.weeklyBoxBoard[dayKey]) || [];
  const boxBoardHtml = boxBoardItems.length > 0
    ? `
      <section class="card" style="background:linear-gradient(135deg,#FFFFFF 0%,#EFF6FF 100%);border-color:rgba(29,78,216,0.28);">
        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <div class="section-label" style="margin-bottom:1px;color:#1D4ED8;">✨ Transcrito dos Prints (Consulta)</div>
            <h3 class="card-title" style="font-size:14.5px;">📋 Programação do Box • ${selectedShort}</h3>
          </div>
          <span class="badge badge-slate">Não conta até registrar</span>
        </div>
        <div class="stack-sm">
          ${boxBoardItems
            .map(
              (b) => `
                <div style="background:#FFFFFF;border:1px solid var(--border);border-radius:12px;padding:11px;">
                  <div class="row-between" style="margin-bottom:5px;">
                    <span style="font-weight:800;font-size:13.5px;color:#0F172A;">${b.modality === 'lpo' ? '🏋️ ' : '🔥 '}${escapeHtml(b.title)}</span>
                    <button type="button" class="mini-link-btn danger" style="padding:2px 5px;" data-action="remove-board-wod" data-day="${dayKey}" data-id="${b.id}" title="Remover transcrição">✕</button>
                  </div>
                  <div style="white-space:pre-wrap;font-size:12.5px;line-height:1.45;color:#334155;background:#F8FAFC;padding:9px;border-radius:9px;border:1px solid #E2E8F0;">${escapeHtml(b.description)}</div>
                  <div style="margin-top:8px;display:flex;justify-content:flex-end;">
                    <button type="button" class="btn btn-sm btn-soft-cobalt" data-action="log-board-wod" data-day="${dayKey}" data-id="${b.id}">
                      ✓ Registrar que eu FIZ este treino
                    </button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  // Helper to render one Exercise Card (supports kg/bw, RIR 0-1-2-3-R+, Uni+Bilat dual slots, Technique, Conjugar, Não fiz & Delete Added!)
  const renderExerciseCard = (ex, exIdx, inSuperset = false) => {
    const isSkipped = Boolean(ex.skipped);
    const validDoneCount = ex.sets.filter((s) => s.done).length;
    const validTotalCount = ex.sets.length;
    const exDone = !isSkipped && validTotalCount > 0 && validDoneCount === validTotalCount;
    const warmupSets = Array.isArray(ex.warmupSets) ? ex.warmupSets : [];
    const warmupCount = Number(ex.warmupCount ?? warmupSets.length);
    const warmupDoneCount = warmupSets.filter((w) => w.done).length;
    const isExpanded = !isSkipped && Boolean(ex.expanded);
    const hint = getProgressionHint(ex, state);
    const hasVariations = Array.isArray(ex.variations) && ex.variations.length > 0;
    const varIdx = Number(ex.selectedVariationIdx || 0);
    const activeExName = hasVariations && ex.variations[varIdx] ? ex.variations[varIdx] : ex.name;
    const unit = ex.unit === 'bw' ? 'bw' : 'kg';
    const isDual = Boolean(ex.dualLoad);
    const isTimed = Boolean(ex.isTimed);
    const firstValidSet = ex.sets?.find((s) => (s.weight !== '' && Number(s.weight) > 0) || (isDual && s.weight2 !== '' && Number(s.weight2) > 0));
    const firstValidW = firstValidSet?.weight ?? '';
    const firstValidW2 = firstValidSet?.weight2 ?? '';
    const refReps = ex.sets?.[0]?.reps ?? ex.targetReps ?? (isTimed ? 45 : 10);
    const isDeletable = Boolean(ex.isAddedExtra || String(ex.id).startsWith('custom_') || String(ex.id).includes('__inst_'));

    const repsText = isTimed ? `${refReps}s` : `× ${refReps}`;
    const weightSummaryText = unit === 'bw' && firstValidW === ''
      ? `Peso Corp. ${repsText}`
      : isDual && (firstValidW !== '' || firstValidW2 !== '')
        ? `Uni ${firstValidW !== '' ? formatKg(firstValidW) : '—'} + Bilat ${firstValidW2 !== '' ? formatKg(firstValidW2) : '—'} kg`
        : firstValidW !== ''
          ? `${formatKg(firstValidW)} kg ${repsText}`
          : isTimed
            ? `Por tempo • ${refReps}s`
            : `Definir carga (kg) • ${refReps} reps`;

    return `
      <article class="exercise-card ${exDone ? 'all-done' : ''} ${isSkipped ? 'is-skipped' : ''} ${isExpanded ? 'is-expanded' : 'is-collapsed'}" data-exercise-id="${ex.id}">
        <div class="exercise-head" style="margin-bottom:${isExpanded ? '10px' : '0'};">
          <div class="ex-order-col">
            <div class="ex-drag-handle" data-drag-handle="${ex.id}" title="Segure e arraste para reordenar">
              <span class="ex-order-badge ${exDone ? 'done' : ''} ${isSkipped ? 'skipped' : ''}">${isSkipped ? '—' : exDone ? '✓' : exIdx + 1}</span>
              <span class="drag-grip-dots" aria-hidden="true">⋮⋮</span>
            </div>
            <div class="ex-reorder-pair">
              <button type="button" class="ex-move-btn" data-action="move-ex-up" data-ex="${ex.id}" ${exIdx === 0 ? 'disabled' : ''} aria-label="Subir exercício">↑</button>
              <button type="button" class="ex-move-btn" data-action="move-ex-down" data-ex="${ex.id}" ${exIdx === visibleExercises.length - 1 ? 'disabled' : ''} aria-label="Descer exercício">↓</button>
            </div>
          </div>

          <div style="min-width:0;flex:1;">
            <div class="row-between" style="align-items:flex-start;gap:6px;">
              <button type="button" class="ex-title-toggle" data-action="toggle-ex-expand" data-ex="${ex.id}" aria-expanded="${isExpanded ? 'true' : 'false'}">
                <span class="exercise-name" style="${isSkipped ? 'text-decoration:line-through;color:#64748B;' : ''}">${escapeHtml(activeExName)}</span>
              </button>
              <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                ${isSkipped ? `
                  <button type="button" class="skip-chip active" data-action="toggle-ex-skip" data-ex="${ex.id}">↩ Reativar</button>
                ` : `
                  <button
                    type="button"
                    class="variation-trigger ${varIdx > 0 ? 'is-alt' : ''}"
                    data-action="open-variation-picker"
                    data-ex="${ex.id}"
                    title="Escolher, renomear ou adicionar variação"
                  >${varIdx === 0 ? 'Principal' : `Var. ${varIdx}`} ▾</button>
                  <button
                    type="button"
                    class="ex-chevron-btn ${isExpanded ? 'open' : ''}"
                    data-action="toggle-ex-expand"
                    data-ex="${ex.id}"
                  >${isExpanded ? '▴' : '▾'}</button>
                `}
              </div>
            </div>

            ${isSkipped ? `
              <div class="ex-collapsed-summary" style="padding-left:0;">
                <span class="badge badge-slate" style="font-size:10.5px;padding:2px 7px;">⏭️ Não feito neste treino</span>
              </div>
            ` : !isExpanded ? `
              <div class="ex-collapsed-summary" style="padding-left:0;" data-action="toggle-ex-expand" data-ex="${ex.id}">
                <span>${warmupCount > 0 ? `<strong>${warmupCount} aq.</strong> + ` : '<strong>Direto</strong> • '}<strong>${validTotalCount} vál.</strong></span>
                <span>•</span>
                <span style="font-weight:700;color:${firstValidW !== '' || unit === 'bw' ? '#1D4ED8' : '#64748B'};">${weightSummaryText}</span>
                ${ex.technique ? `<span>•</span><span style="color:#6D28D9;font-weight:700;">⏱ ${escapeHtml(ex.technique)}</span>` : ''}
                <span>•</span>
                <span style="font-weight:700;color:${exDone ? '#047857' : '#64748B'};">${validDoneCount}/${validTotalCount} ✓</span>
              </div>
            ` : `
              <div class="exercise-meta-row">
                <button type="button" class="rest-chip" data-action="toggle-ex-unit" data-ex="${ex.id}" title="Alternar entre kg e Peso Corporal">
                  ⚖ ${unitLabel(unit)}
                </button>
                <button type="button" class="rest-chip" style="${isTimed ? 'background:#EFF6FF;color:#1D4ED8;border-color:rgba(29,78,216,0.35);' : ''}" data-action="toggle-ex-timed" data-ex="${ex.id}" title="Alternar entre Repetições (RIR) e Tempo em segundos (Reserva em seg.)">
                  ⏳ ${isTimed ? 'Por Tempo (s)' : 'Reps'}
                </button>
                <button type="button" class="rest-chip ${isDual ? 'active' : ''}" style="${isDual ? 'background:#EFF6FF;color:#1D4ED8;border-color:rgba(29,78,216,0.35);' : ''}" data-action="toggle-ex-dual" data-ex="${ex.id}" title="2 campos de peso na mesma série (Unilateral + Bilateral)">
                  ⚡ Uni+Bilat${isDual ? ' ✓' : ''}
                </button>
                <button type="button" class="tech-pill" data-action="open-technique-picker" data-ex="${ex.id}" title="Definir técnica especial (ex.: Iso 5-4-3-2-1)">
                  🎯 ${ex.technique ? escapeHtml(ex.technique) : 'Técnica'}
                </button>
                <button type="button" class="rest-chip" data-action="edit-rest" data-ex="${ex.id}">
                  ⏱ ${escapeHtml(ex.rest || "1'30\"")}
                </button>
                <button type="button" class="rest-chip" style="${inSuperset ? 'background:#EFF6FF;color:#1D4ED8;border-color:rgba(29,78,216,0.35);' : ''}" data-action="toggle-conjugate" data-ex="${ex.id}" title="Conjugar (Bi-set) com o próximo exercício">
                  🔗 ${inSuperset ? 'Desconjugar' : 'Conjugar'}
                </button>
                <button type="button" class="skip-chip" data-action="toggle-ex-skip" data-ex="${ex.id}">
                  ⏭️ Não fiz
                </button>
                <span class="prog-pill ${hint.tone}">${escapeHtml(hint.text)}</span>
              </div>
              ${ex.note ? `<div class="muted" style="margin-top:5px;">${escapeHtml(ex.note)}</div>` : ''}
            `}
          </div>
        </div>

        ${isExpanded ? `
          <div class="sets-table">
            <div class="warmup-control-bar">
              <span style="font-size:11px;font-weight:700;color:#92400E;">
                ${warmupCount === 0 ? '⚡ Direto (sem aq.)' : warmupCount === 1 ? `🔥 1 Reconhecimento (${warmupDoneCount}/1)` : `🔥 Aquecimento (${warmupDoneCount}/2)`}
              </span>
              <div style="display:flex;align-items:center;gap:4px;">
                ${warmupCount > 0 && unit !== 'bw' ? `<button type="button" class="mini-link-btn" style="padding:2px 5px;font-size:10.5px;" data-action="recalc-warmups" data-ex="${ex.id}">↻ %</button>` : ''}
                <div class="warmup-count-pills">
                  <button type="button" class="wc-pill ${warmupCount === 0 ? 'active' : ''}" data-action="set-warmup-count" data-ex="${ex.id}" data-count="0">0</button>
                  <button type="button" class="wc-pill ${warmupCount === 1 ? 'active' : ''}" data-action="set-warmup-count" data-ex="${ex.id}" data-count="1">1</button>
                  <button type="button" class="wc-pill ${warmupCount === 2 ? 'active' : ''}" data-action="set-warmup-count" data-ex="${ex.id}" data-count="2">2</button>
                </div>
              </div>
            </div>

            ${warmupSets.length > 0 ? warmupSets.map((ws, wIdx) => `
              <div class="set-row warmup-set-row ${ws.done ? 'done' : ''}">
                <span class="set-index warmup-tag">${ws.label}</span>
                <div class="set-input-wrap">
                  <input class="set-input" type="number" inputmode="decimal" step="0.5" min="0" placeholder="—" value="${ws.weight}" data-warmup-field="weight" data-ex="${ex.id}" data-wset="${wIdx}" />
                </div>
                <div class="set-input-wrap">
                  <input class="set-input" type="number" inputmode="numeric" step="1" min="0" value="${ws.reps}" data-warmup-field="reps" data-ex="${ex.id}" data-wset="${wIdx}" />
                </div>
                <div style="text-align:center;">
                  <span class="badge badge-amber" style="font-size:10px;padding:3px 7px;">${ws.pctLabel || (wIdx === 0 ? '~50%' : '~75%')}</span>
                </div>
                <button type="button" class="set-check-btn ${ws.done ? 'done' : ''}" data-action="toggle-warmup-set" data-ex="${ex.id}" data-wset="${wIdx}">✓</button>
              </div>
            `).join('') : ''}

            <div class="sets-sublabel" style="margin-top:4px;">
              <span>⚡ Séries Válidas (${validDoneCount}/${validTotalCount})${ex.technique ? ` • ${escapeHtml(ex.technique)}` : ''}</span>
            </div>

            <div class="sets-header ${isDual ? 'is-dual' : ''}">
              <span>#</span>
              <span>${isDual ? 'Uni / Bilat (kg)' : unit === 'bw' ? 'Extra (kg)' : 'Carga (kg)'}</span>
              <span>${isTimed ? 'Seg (s)' : 'Reps'}</span>
              <span>${isTimed ? 'Reserva' : 'RIR'}</span>
              <span>✓</span>
            </div>
            ${ex.sets
              .map((set, sIdx) => {
                const rirs = isTimed ? ['0s', '5s', '10s', '15s', 'F+'] : ['0', '1', '2', '3', 'Res'];
                return `
                  <div class="set-row ${isDual ? 'is-dual' : ''} ${set.done ? 'done' : ''}">
                    <span class="set-index">${sIdx + 1}</span>
                    ${isDual ? `
                      <div class="dual-weight-wrap">
                        <input class="set-input" type="number" inputmode="decimal" step="0.5" min="0" placeholder="Uni" value="${set.weight}" data-field="weight" data-ex="${ex.id}" data-set="${sIdx}" aria-label="Carga unilateral série ${sIdx + 1}" />
                        <input class="set-input" type="number" inputmode="decimal" step="0.5" min="0" placeholder="Bilat" value="${set.weight2 ?? ''}" data-field="weight2" data-ex="${ex.id}" data-set="${sIdx}" aria-label="Carga bilateral série ${sIdx + 1}" />
                      </div>
                    ` : `
                      <div class="set-input-wrap">
                        <input class="set-input" type="number" inputmode="decimal" step="0.5" min="0" placeholder="${unit === 'bw' ? 'Livre' : 'kg'}" value="${set.weight}" data-field="weight" data-ex="${ex.id}" data-set="${sIdx}" aria-label="Carga série ${sIdx + 1}" />
                      </div>
                    `}
                    <div class="set-input-wrap">
                      <input class="set-input" type="number" inputmode="numeric" step="1" min="0" value="${set.reps}" data-field="reps" data-ex="${ex.id}" data-set="${sIdx}" aria-label="${isTimed ? 'Segundos' : 'Reps'} série ${sIdx + 1}" />
                    </div>
                    <div class="rir-group" role="group" aria-label="${isTimed ? 'Segundos em reserva' : 'RIR'} série ${sIdx + 1}">
                      ${rirs
                        .map(
                          (r) => `
                            <button type="button" class="rir-btn ${String(set.rir) === r ? 'active' : ''}" data-action="set-rir" data-ex="${ex.id}" data-set="${sIdx}" data-rir="${r}">${r === 'Res' ? 'R+' : r}</button>
                          `
                        )
                        .join('')}
                    </div>
                    <button type="button" class="set-check-btn ${set.done ? 'done' : ''}" data-action="toggle-set" data-ex="${ex.id}" data-set="${sIdx}" aria-label="Marcar série ${sIdx + 1}">✓</button>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="exercise-footer">
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" class="mini-link-btn" data-action="add-set" data-ex="${ex.id}">+ Série</button>
              <button type="button" class="mini-link-btn danger" data-action="remove-set" data-ex="${ex.id}">- Última</button>
            </div>
            ${isDeletable ? `
              <button type="button" class="mini-link-btn danger" data-action="delete-added-exercise" data-ex="${ex.id}">🗑️ Excluir exercício</button>
            ` : ''}
          </div>
        ` : ''}
      </article>
    `;
  };

  // Build Exercises List with Conjugated (Bi-set) grouping!
  const anyExpanded = visibleExercises.some((ex) => ex.expanded);
  const exercisesToolbarHtml = visibleExercises.length > 0
    ? `
      <div class="row-between" style="padding:2px 4px 0;">
        <span class="section-label" style="margin:0;">Exercícios (${visibleExercises.length}) • Toque para abrir</span>
        <button type="button" class="mini-link-btn" style="padding:2px 6px;font-size:11.5px;" data-action="toggle-all-ex-expand">
          ${anyExpanded ? 'Recolher todos ▴' : 'Expandir todos ▾'}
        </button>
      </div>
    `
    : '';

  const exerciseBlocks = [];
  for (let i = 0; i < visibleExercises.length; i++) {
    const ex = visibleExercises[i];
    const next = visibleExercises[i + 1];
    if (ex.supersetGroupId && next && next.supersetGroupId === ex.supersetGroupId) {
      exerciseBlocks.push(`
        <div class="superset-group">
          <div class="superset-banner">
            <span>🔗 EXERCÍCIOS CONJUGADOS (BI-SET)</span>
            <button type="button" class="mini-link-btn" style="padding:2px 6px;font-size:11px;" data-action="toggle-conjugate" data-ex="${ex.id}">Desfazer</button>
          </div>
          ${renderExerciseCard(ex, i, true)}
          ${renderExerciseCard(next, i + 1, true)}
        </div>
      `);
      i++; // Skip next since we rendered the pair together
    } else {
      exerciseBlocks.push(renderExerciseCard(ex, i, Boolean(ex.supersetGroupId)));
    }
  }
  const exercisesHtml = exercisesToolbarHtml + exerciseBlocks.join('');

  // Per-day registered LPO workouts
  const dayLpos = (state.dailyLpos && state.dailyLpos[dayKey]) || [];
  const lpoLogHtml = dayLpos.length > 0
    ? `
      <section class="card" style="background:linear-gradient(135deg,#FFFFFF 0%,#FFFBEB 100%);border-color:rgba(245,158,11,0.32);">
        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;color:#B45309;">🏋️ LPO Registrado • ${selectedShort}</div>
            <h3 class="card-title" style="font-size:15px;">Sessão Realizada</h3>
          </div>
          <button type="button" class="mini-link-btn" style="color:#B45309;" data-action="open-add-exercise" data-mode="lpo">＋ Outro</button>
        </div>
        <div class="stack-sm">
          ${dayLpos
            .map(
              (lp) => `
                <div style="background:#FFFFFF;border:1px solid ${lp.done ? 'rgba(16,185,129,0.4)' : 'rgba(245,158,11,0.28)'};border-radius:12px;padding:12px;">
                  <div class="row-between" style="margin-bottom:6px;">
                    <div style="font-weight:800;font-size:14px;color:#0F172A;">${escapeHtml(lp.title || 'Treino LPO')}</div>
                    <div style="display:flex;gap:6px;align-items:center;">
                      <button type="button" class="mini-link-btn" style="color:#B45309;padding:2px 6px;" data-action="edit-daily-lpo" data-day="${dayKey}" data-id="${lp.id}">Editar</button>
                      <button type="button" class="mini-link-btn danger" style="padding:2px 6px;" data-action="remove-daily-lpo" data-day="${dayKey}" data-id="${lp.id}">✕</button>
                    </div>
                  </div>
                  <div style="white-space:pre-wrap;font-size:13px;line-height:1.5;color:#334155;background:#F8FAFC;padding:10px;border-radius:10px;border:1px solid #E2E8F0;">${escapeHtml(lp.description)}</div>
                  <div class="row-between" style="margin-top:8px;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${lp.weightKg ? `<span class="badge badge-amber">🏋️ ${formatKg(lp.weightKg)} kg${lp.reps ? ` × ${lp.reps}` : ''}</span>` : ''}
                      ${lp.durationMin ? `<span class="badge badge-slate">⏱ ${escapeHtml(lp.durationMin)} min</span>` : ''}
                      ${lp.pse ? `<span class="badge badge-slate">PSE ${escapeHtml(lp.pse)}/10</span>` : ''}
                    </div>
                    <button type="button" class="set-check-btn ${lp.done ? 'done' : ''}" style="width:30px;height:30px;font-size:14px;" data-action="toggle-daily-lpo" data-day="${dayKey}" data-id="${lp.id}">✓</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  // Per-day registered CrossFit workouts
  const dayCrossfits = (state.dailyCrossfits && state.dailyCrossfits[dayKey]) || [];
  const crossfitLogHtml = dayCrossfits.length > 0
    ? `
      <section class="card" style="background:linear-gradient(135deg,#FFFFFF 0%,#F5F3FF 100%);border-color:rgba(124,58,237,0.28);">
        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;color:#6D28D9;">🔥 CrossFit Registrado • ${selectedShort}</div>
            <h3 class="card-title" style="font-size:15px;">Treino Realizado</h3>
          </div>
          <button type="button" class="mini-link-btn" style="color:#6D28D9;" data-action="open-add-exercise" data-mode="crossfit">＋ Outro</button>
        </div>
        <div class="stack-sm">
          ${dayCrossfits
            .map(
              (cf) => `
                <div style="background:#FFFFFF;border:1px solid ${cf.done ? 'rgba(16,185,129,0.4)' : 'rgba(124,58,237,0.2)'};border-radius:12px;padding:12px;">
                  <div class="row-between" style="margin-bottom:6px;">
                    <div style="font-weight:800;font-size:14px;color:#0F172A;">${escapeHtml(cf.title || 'WOD / Treino de CrossFit')}</div>
                    <div style="display:flex;gap:6px;align-items:center;">
                      <button type="button" class="mini-link-btn" style="color:#6D28D9;padding:2px 6px;" data-action="edit-daily-cf" data-day="${dayKey}" data-id="${cf.id}">Editar</button>
                      <button type="button" class="mini-link-btn danger" style="padding:2px 6px;" data-action="remove-daily-cf" data-day="${dayKey}" data-id="${cf.id}">✕</button>
                    </div>
                  </div>
                  <div style="white-space:pre-wrap;font-size:13px;line-height:1.5;color:#334155;background:#F8FAFC;padding:10px;border-radius:10px;border:1px solid #E2E8F0;">${escapeHtml(cf.description)}</div>
                  <div class="row-between" style="margin-top:8px;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${cf.score ? `<span class="badge badge-emerald">🏆 ${escapeHtml(cf.score)}</span>` : ''}
                      ${cf.durationMin ? `<span class="badge badge-violet">⏱ ${escapeHtml(cf.durationMin)} min</span>` : ''}
                      ${cf.pse ? `<span class="badge badge-slate">PSE ${escapeHtml(cf.pse)}/10</span>` : ''}
                    </div>
                    <button type="button" class="set-check-btn ${cf.done ? 'done' : ''}" style="width:30px;height:30px;font-size:14px;" data-action="toggle-daily-cf" data-day="${dayKey}" data-id="${cf.id}">✓</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  // Per-day registered cardios
  const dayCardios = (state.dailyCardios && state.dailyCardios[dayKey]) || [];
  const cardioEmoji = (type) => (type === 'Esteira' ? '🏃' : type === 'Corrida' ? '🛣️' : type === 'Natação' ? '🏊' : '🚴');
  const cardioHtml = dayCardios.length > 0
    ? `
      <section class="cardio-card">
        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;color:#1D4ED8;">Cardio Registrado • ${selectedShort}</div>
            <h3 class="card-title" style="font-size:15px;">Atividades do Dia</h3>
          </div>
          <button type="button" class="mini-link-btn" data-action="open-add-exercise" data-mode="cardio">＋ Outro</button>
        </div>
        <div class="stack-sm">
          ${dayCardios
            .map(
              (c) => `
                <div class="pdf-item" style="background:#FFFFFF;border-color:${c.done ? 'rgba(16,185,129,0.4)' : 'var(--border)'};">
                  <div class="pdf-icon" style="font-size:18px;background:var(--cobalt-soft);">${cardioEmoji(c.type)}</div>
                  <div class="pdf-info">
                    <div class="pdf-title">${escapeHtml(c.type)}${c.distanceKm ? ` • ${formatKg(c.distanceKm)} km` : ''}${c.durationStr ? ` em ${escapeHtml(c.durationStr)}` : ''}</div>
                    <div class="pdf-meta">${c.note ? escapeHtml(c.note) : `Registrado em ${selectedShort}`}</div>
                  </div>
                  <div style="display:flex;gap:6px;align-items:center;">
                    <button type="button" class="set-check-btn ${c.done ? 'done' : ''}" style="width:32px;height:32px;" data-action="toggle-daily-cardio" data-day="${dayKey}" data-id="${c.id}">✓</button>
                    <button type="button" class="mini-link-btn danger" style="padding:4px 6px;" data-action="remove-daily-cardio" data-day="${dayKey}" data-id="${c.id}">✕</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  const addAfterLastHtml = `
    <button type="button" class="add-next-exercise-btn" data-action="open-add-exercise">
      <span>＋ Adicionar Exercício, Cardio, CrossFit ou LPO em ${selectedShort}</span>
    </button>
  `;

  const isWorkoutDone = currentSlotStatus === 'done';
  const completeCtaHtml = draft && visibleExercises.length > 0
    ? `
      <button type="button" class="btn ${isWorkoutDone ? 'btn-emerald-done' : 'btn-primary'} btn-full" data-action="open-checkout" style="padding:15px 18px;font-size:15.5px;">
        ${isWorkoutDone ? '✓ Treino Concluído • Atualizar Check-out' : '✓ Concluir Treino & Check-out'}
      </button>
    `
    : '';

  return `
    <div class="tab-view">
      ${topStatusStripHtml}
      ${quickActionsHtml}
      ${dayStripHtml}
      ${dualSessionHtml}
      ${workoutBlockHtml}
      ${garminDayCardsHtml}
      ${warmupBlockHtml}
      ${boxBoardHtml}
      ${exercisesHtml}
      ${lpoLogHtml}
      ${crossfitLogHtml}
      ${cardioHtml}
      ${addAfterLastHtml}
      ${completeCtaHtml}
    </div>
  `;
}
