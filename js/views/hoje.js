import { STRENGTH_SEQUENCE } from '../data.js';
import {
  resolveDayWorkout,
  getOrCreateWorkoutDraft,
  getProgressionHint,
  getRollingCalendarDays,
  getDayPlan,
  getLpoTimeForDay,
  formatShortDateLabel,
  unitLabel,
  getEffectiveWeightKg,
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

  // Quick mode filters exercises to compound lifts only
  const visibleExercises = draft
    ? (state.queue.quickMode && draft.type === 'strength'
        ? draft.exercises.filter((e) => e.compound)
        : draft.exercises)
    : [];

  const activeExercises = visibleExercises.filter((ex) => !ex.skipped);
  const skippedExercisesCount = visibleExercises.length - activeExercises.length;
  const totalSets = activeExercises.reduce((acc, ex) => acc + ex.sets.length, 0);
  const doneSets = activeExercises.reduce((acc, ex) => acc + ex.sets.filter((s) => s.done).length, 0);
  const progressPct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : (visibleExercises.length > 0 ? 100 : 0);

  const estMin = draft
    ? Math.max(20, Math.round(draft.estMinutes * (state.queue.quickMode ? 0.65 : 1)))
    : 0;

  // Quick Action Pills (top bar — "+ Exercício" moved below the last exercise of the day!)
  const canSwapStrength = !state.travelMode.active && (isStrengthDay || templateId === 'REST');
  const hasQuickActions = (isStrengthDay && !state.travelMode.active) || canSwapStrength || isCrossfitDay;
  const quickActionsHtml = hasQuickActions
    ? `
      <div class="quick-actions" role="toolbar" aria-label="Ações rápidas">
        ${canSwapStrength ? `
          <button class="action-chip" data-action="open-swap-workout">
            🔀 Trocar Treino
          </button>
        ` : ''}
        ${isStrengthDay && !state.travelMode.active ? `
          <button class="action-chip ${state.queue.quickMode ? 'active' : ''}" data-action="toggle-quick">
            ⚡ Rápido
          </button>
          <button class="action-chip" data-action="postpone-today">
            ⏭️ Adiar
          </button>
          <button class="action-chip ${state.queue.consolidateMode ? 'active' : ''}" data-action="toggle-consolidate">
            🔄 Consolidar
          </button>
        ` : ''}
        ${isCrossfitDay ? `
          <button class="action-chip accent-cf" data-action="open-swap-cf" data-day="${dayKey}">
            🔄 Trocar dia do CrossFit
          </button>
        ` : ''}
      </div>
    `
    : '';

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
          <span>🌅 ${escapeHtml(primaryLabel)} (Manhã)</span>
          ${dayPlan.status === 'done' ? '<span class="slot-check">✓</span>' : ''}
        </button>
        <button type="button" class="slot-btn ${activeSlot === 'secondary' ? 'active' : ''}" data-action="select-slot" data-slot="secondary">
          <span>${escapeHtml(secLabel)}</span>
          ${dayPlan.secondaryStatus === 'done' ? '<span class="slot-check">✓</span>' : ''}
        </button>
      </div>
    `;
  }

  // Workout Hero or Rest / Open CrossFit Block
  let workoutBlockHtml = '';
  if (!draft) {
    workoutBlockHtml = `
      <section class="workout-hero">
        <div class="hero-top-tags">
          <span class="badge badge-dark-emerald">🌿 Dia Livre / Recuperação</span>
          ${dayPlan.status === 'postponed' ? '<span class="badge badge-dark-amber">Treino Adiado</span>' : ''}
        </div>
        <h1>DESCANSO ATIVO</h1>
        <p class="workout-hero-goal">${escapeHtml(dayPlan.note || 'Sem musculação obrigatória hoje. Se fizer um cardio, CrossFit ou exercício extra, registre em ＋ Exercício.')}</p>
        <div class="row-between" style="margin-top:8px;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" data-action="open-add-exercise">＋ Registrar Treino / Print</button>
          <button class="btn btn-sm btn-soft-cobalt" data-action="goto-tab" data-tab="fila">Ver Fila →</button>
        </div>
      </section>
    `;
  } else if (isCrossfitView) {
    const dayCfCount = (state.dailyCrossfits?.[dayKey] || []).length;
    workoutBlockHtml = `
      <section class="workout-hero" style="background:linear-gradient(145deg,#1E1B4B 0%,#312E81 100%);">
        <div class="hero-top-tags">
          <span class="badge badge-cobalt">🔥 CrossFit • Faixa Paralela</span>
          ${dayCfCount > 0 ? '<span class="badge badge-dark-emerald">✓ Registrado</span>' : '<span class="badge badge-dark-amber">Aguardando WOD / Print</span>'}
        </div>
        <h1>CROSSFIT • ${selectedShort}</h1>
        <p class="workout-hero-goal">Dia aberto (sem ficha fixa). Suba o print da semana ou escreva o WOD que você fez para guardar no seu histórico permanente.</p>
        <div class="row-between" style="margin-top:8px;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" data-action="open-add-exercise" data-mode="crossfit">＋ Registrar WOD / Print</button>
          <button class="btn btn-sm" style="background:rgba(255,255,255,0.12);color:#F5F3FF;border:1px solid rgba(255,255,255,0.2);" data-action="open-swap-cf" data-day="${dayKey}">🔄 Trocar dia</button>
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
      <section class="workout-hero" style="background:linear-gradient(145deg,#0F172A 0%,#451A03 100%);">
        <div class="hero-top-tags">
          <span class="badge badge-dark-amber">🏋️ LPO Fixo • ${lpoTime}</span>
          ${dayLpoCount > 0 ? '<span class="badge badge-dark-emerald">✓ Registrado</span>' : '<span class="badge badge-cobalt">Dia Aberto • Baseado em PR</span>'}
        </div>
        <h1>LPO • ${selectedShort} (${lpoTime})</h1>
        <p class="workout-hero-goal">Use sua tabela de % abaixo durante a aula, consulte o Quadro da Semana e anote o treino de LPO realizado.</p>
        <div class="row-between" style="margin-top:8px;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" data-action="open-add-exercise" data-mode="lpo">＋ Registrar LPO / Print</button>
          <button class="btn btn-sm" style="background:rgba(255,255,255,0.12);color:#FEF3C7;border:1px solid rgba(255,255,255,0.22);" data-action="edit-lpo-pr" data-id="${activePr.id}">🏆 Editar PRs</button>
        </div>
      </section>

      <!-- Meus PRs de LPO + Calculadora Automática de Porcentagens -->
      <section class="card" style="border-color:rgba(245,158,11,0.32);">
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
              Toque em <strong>Definir PR</strong> para colocar seu recorde de <strong>${escapeHtml(activePr.name)}</strong> e calcular automaticamente as cargas de 60% a 95%.
            </div>
          `}
        </div>
      </section>

      ${cfPrints.length > 0 ? `
        <section class="card" style="padding:12px 14px;">
          <div class="row-between" style="margin-bottom:8px;">
            <div>
              <div class="section-label" style="margin-bottom:1px;color:#B45309;">Consulta • Não conta como treino</div>
              <h3 class="card-title" style="font-size:14px;">📋 Quadro da Semana (${cfPrints.length} prints)</h3>
            </div>
            <button type="button" class="mini-link-btn" data-action="goto-tab" data-tab="acervo">Acervo →</button>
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
  } else {
    const heroBadges = [];
    if (state.travelMode.active) {
      heroBadges.push(`<span class="badge badge-cobalt">✈️ Modo Viagem • ${state.travelMode.style === 'hotel' ? 'Hotel' : 'Sem Academia'}</span>`);
      if (isFrozenStrength) heroBadges.push(`<span class="badge badge-dark-amber">Fila & PRs Congelados</span>`);
    } else if (templateId === 'CONSOLIDATED') {
      heroBadges.push(`<span class="badge badge-cobalt">🔄 Modo Consolidação</span>`);
    } else if (draft.type === 'crossfit') {
      heroBadges.push(`<span class="badge badge-cobalt">🔥 CrossFit • Independente</span>`);
    } else if (draft.type === 'lpo') {
      const lpoTime = getLpoTimeForDay(dayKey);
      heroBadges.push(`<span class="badge badge-dark-amber">🏋️ LPO Fixo • ${lpoTime}</span>`);
    } else if (draft.type === 'extra') {
      heroBadges.push(`<span class="badge badge-cobalt">🏋️ Treino Extra • ${selectedShort}</span>`);
    } else {
      heroBadges.push(`<span class="badge badge-cobalt">⚡ Fila Flutuante${hasTwoSessions ? ' • Manhã' : ''}</span>`);
    }

    if (state.queue.quickMode && draft.type === 'strength') {
      heroBadges.push(`<span class="badge badge-dark-amber">⚡ Modo Rápido (Compostos)</span>`);
    }
    if (state.queue.readaptationActive && draft.type === 'strength') {
      heroBadges.push(`<span class="badge badge-dark-amber">📉 Readaptação -10%</span>`);
    }
    if (currentSlotStatus === 'done') {
      heroBadges.push(`<span class="badge badge-dark-emerald">✓ Concluído</span>`);
    }

    const displayTitle = draft.type === 'lpo'
      ? `LPO • TÉCNICA & POTÊNCIA (${getLpoTimeForDay(dayKey)})`
      : draft.name;

    workoutBlockHtml = `
      <section class="workout-hero">
        <div class="hero-top-tags">${heroBadges.join('')}</div>
        <h1>${escapeHtml(displayTitle)}</h1>
        <p class="workout-hero-goal">${escapeHtml(draft.goal)}</p>
        <div class="hero-metrics">
          <span>⏱️ ${draft.completedSummary ? `Realizado: <strong>${draft.completedSummary.durationMinutes} min</strong> • PSE ${draft.completedSummary.pse}` : `Estimativa: <strong>~${estMin} min</strong> (manual)`}</span>
          <span><strong>${doneSets}/${totalSets}</strong> séries (${progressPct}%)${skippedExercisesCount > 0 ? ` • ${skippedExercisesCount} pulado${skippedExercisesCount > 1 ? 's' : ''}` : ''}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${progressPct === 100 ? 'emerald' : ''}" style="width:${progressPct}%"></div>
        </div>
      </section>
    `;
  }

  // Collapsible Mobility & Strong Base Block (purely mobility/Strong Base — supports ✓ Done and ⏭️ Não fiz!)
  const warmupSkipped = Boolean(draft?.warmup?.skipped);
  const warmupBlockHtml = draft && draft.warmup && !isCrossfitView && !isLpoView
    ? `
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
              title="${warmupSkipped ? 'Reativar Strong Base / Mobilidade' : 'Marcar Strong Base como Não fiz'}"
            >${warmupSkipped ? '↩' : 'Não fiz'}</button>
            <button
              type="button"
              class="set-check-btn ${draft.warmup.done ? 'done' : ''}"
              style="width:30px;height:30px;font-size:14px;flex-shrink:0;"
              data-action="toggle-warmup-done"
              title="Marcar mobilidade concluída"
              aria-label="Marcar mobilidade concluída"
            >✓</button>
          </div>
        </div>
        ${draft.warmup.expanded ? `
          <ul class="warmup-list">
            ${(draft.warmup.items || []).map((it) => `<li>${escapeHtml(it)}</li>`).join('')}
          </ul>
          <div class="row-between" style="margin-top:8px;">
            <span class="muted" style="font-size:11px;">${state.strongBaseActive ? `Strong Base ativo (${state.strongBaseArchive?.length || 1} salvos)` : 'Suba o PDF da Strong Base no Acervo para atualizar'}</span>
            <button type="button" class="mini-link-btn" style="padding:2px 6px;font-size:11px;" data-action="goto-tab" data-tab="acervo">Acervo →</button>
          </div>
        ` : ''}
      </section>
    `
    : '';

  // AI-Transcribed Box WOD Board (consultation card from weekly prints — does NOT count until user clicks "Eu fiz!")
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

  // Exercise Cards List (collapsible accordion cards + ↑↓ reorder arrows + kg/placas/bw unit + 0/1/2 flexible warm-up + manual ▾ variation selector)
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

  const exercisesHtml = exercisesToolbarHtml + visibleExercises
    .map((ex, exIdx) => {
      const isSkipped = Boolean(ex.skipped);
      const validDoneCount = ex.sets.filter((s) => s.done).length;
      const validTotalCount = ex.sets.length;
      const exDone = !isSkipped && validTotalCount > 0 && validDoneCount === validTotalCount;
      const warmupSets = Array.isArray(ex.warmupSets) ? ex.warmupSets : [];
      const warmupCount = Number(ex.warmupCount ?? warmupSets.length);
      const warmupDoneCount = warmupSets.filter((w) => w.done).length;
      const isExpanded = !isSkipped && Boolean(ex.expanded);
      const hint = getProgressionHint(ex, state);
      const hasVariations = Array.isArray(ex.variations) && ex.variations.length > 1;
      const varIdx = Number(ex.selectedVariationIdx || 0);
      const activeExName = hasVariations && ex.variations[varIdx] ? ex.variations[varIdx] : ex.name;
      const unit = ex.unit || 'kg';
      const plateKg = Number(ex.plateWeightKg || 5);
      const uLabel = unitLabel(unit, plateKg);
      const firstValidW = ex.sets?.find((s) => s.weight !== '' && Number(s.weight) > 0)?.weight ?? '';
      const refReps = ex.sets?.[0]?.reps ?? ex.targetReps ?? 10;
      const weightColLabel = unit === 'placas' ? `Placas (${formatKg(plateKg)}kg)` : unit === 'bw' ? 'Extra (kg)' : 'Carga (kg)';
      const plateEquivKg = unit === 'placas' && firstValidW !== '' ? getEffectiveWeightKg(ex, firstValidW) : 0;
      const weightSummaryText = unit === 'bw' && firstValidW === ''
        ? `Peso Corp. × ${refReps}`
        : firstValidW !== ''
          ? (unit === 'placas'
              ? `${formatKg(firstValidW)} pl. (${formatKg(plateEquivKg)} kg) × ${refReps}`
              : `${formatKg(firstValidW)} kg × ${refReps}`)
          : `Definir ${unit === 'placas' ? `placas (${formatKg(plateKg)}kg)` : 'carga'} • ${refReps} reps`;

      return `
        <article class="exercise-card ${exDone ? 'all-done' : ''} ${isSkipped ? 'is-skipped' : ''} ${isExpanded ? 'is-expanded' : 'is-collapsed'}" data-exercise-id="${ex.id}">
          <div class="exercise-head" style="margin-bottom:${isExpanded ? '10px' : '0'};">
            <!-- Left Order Badge + Reorder Up/Down Arrows directly below -->
            <div class="ex-order-col">
              <span class="ex-order-badge ${exDone ? 'done' : ''} ${isSkipped ? 'skipped' : ''}">${isSkipped ? '—' : exDone ? '✓' : exIdx + 1}</span>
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
                    <button
                      type="button"
                      class="skip-chip active"
                      data-action="toggle-ex-skip"
                      data-ex="${ex.id}"
                      title="Reativar exercício neste treino"
                    >↩ Reativar</button>
                  ` : `
                    ${hasVariations ? `
                      <button
                        type="button"
                        class="variation-trigger ${varIdx > 0 ? 'is-alt' : ''}"
                        data-action="open-variation-picker"
                        data-ex="${ex.id}"
                        title="Escolher variação manualmente"
                      >${varIdx === 0 ? 'Principal' : `Var. ${varIdx}`} ▾</button>
                    ` : ''}
                    <button
                      type="button"
                      class="ex-chevron-btn ${isExpanded ? 'open' : ''}"
                      data-action="toggle-ex-expand"
                      data-ex="${ex.id}"
                      aria-label="${isExpanded ? 'Recolher séries' : 'Abrir séries'}"
                    >${isExpanded ? '▴' : '▾'}</button>
                  `}
                </div>
              </div>

              ${isSkipped ? `
                <div class="ex-collapsed-summary" style="padding-left:0;">
                  <span class="badge badge-slate" style="font-size:10.5px;padding:2px 7px;">⏭️ Não feito neste treino</span>
                  <span style="font-size:11px;color:#94A3B8;">Não entra no gráfico nem no volume</span>
                </div>
              ` : !isExpanded ? `
                <div class="ex-collapsed-summary" style="padding-left:0;" data-action="toggle-ex-expand" data-ex="${ex.id}">
                  <span>${warmupCount > 0 ? `<strong>${warmupCount} aq.</strong> + ` : '<strong>Direto</strong> • '}<strong>${validTotalCount} vál.</strong></span>
                  <span>•</span>
                  <span style="font-weight:700;color:${firstValidW !== '' || unit === 'bw' ? '#1D4ED8' : '#64748B'};">${weightSummaryText}</span>
                  <span>•</span>
                  <span style="font-weight:700;color:${exDone ? '#047857' : '#64748B'};">${validDoneCount}/${validTotalCount} ✓</span>
                </div>
              ` : `
                <div class="exercise-meta-row">
                  <button type="button" class="rest-chip" data-action="open-unit-picker" data-ex="${ex.id}" title="Configurar unidade e peso por placa (1,25 kg / 2,5 kg / 5 kg...)">
                    ⚖ ${uLabel} ▾
                  </button>
                  <button class="rest-chip" data-action="edit-rest" data-ex="${ex.id}" title="Toque para editar o descanso de referência">
                    ⏱ ${escapeHtml(ex.rest || "1'30\"")}
                  </button>
                  <span class="prog-pill ${hint.tone}">${escapeHtml(hint.text)}</span>
                  <button type="button" class="skip-chip" data-action="toggle-ex-skip" data-ex="${ex.id}" title="Marcar este exercício como Não fiz hoje">
                    ⏭️ Não fiz
                  </button>
                </div>
                ${ex.note ? `<div class="muted" style="margin-top:5px;">${escapeHtml(ex.note)}</div>` : ''}
              `}
            </div>
          </div>

          ${isExpanded ? `
            <div class="sets-table">
              <!-- Flexible Warm-up Control (0 Direct | 1 Reconh. | 2 Aq.) -->
              <div class="warmup-control-bar">
                <span style="font-size:11px;font-weight:700;color:#92400E;">
                  ${warmupCount === 0 ? '⚡ Direto (sem aq.)' : warmupCount === 1 ? `🔥 1 Reconhecimento (${warmupDoneCount}/1)` : `🔥 Aquecimento (${warmupDoneCount}/2)`}
                </span>
                <div style="display:flex;align-items:center;gap:4px;">
                  ${warmupCount > 0 && unit !== 'bw' ? `<button type="button" class="mini-link-btn" style="padding:2px 5px;font-size:10.5px;" data-action="recalc-warmups" data-ex="${ex.id}" title="Recalcular aquecimentos com base na 1ª série válida">↻ %</button>` : ''}
                  <div class="warmup-count-pills" role="group" aria-label="Quantidade de séries de aquecimento">
                    <button type="button" class="wc-pill ${warmupCount === 0 ? 'active' : ''}" data-action="set-warmup-count" data-ex="${ex.id}" data-count="0" title="Ir direto para séries válidas">0</button>
                    <button type="button" class="wc-pill ${warmupCount === 1 ? 'active' : ''}" data-action="set-warmup-count" data-ex="${ex.id}" data-count="1" title="1 série de reconhecimento">1</button>
                    <button type="button" class="wc-pill ${warmupCount === 2 ? 'active' : ''}" data-action="set-warmup-count" data-ex="${ex.id}" data-count="2" title="2 séries de aquecimento">2</button>
                  </div>
                </div>
              </div>

              ${warmupSets.length > 0 ? `
                ${warmupSets
                  .map(
                    (ws, wIdx) => `
                      <div class="set-row warmup-set-row ${ws.done ? 'done' : ''}">
                        <span class="set-index warmup-tag">${ws.label}</span>
                        <div class="set-input-wrap">
                          <input
                            class="set-input"
                            type="number"
                            inputmode="decimal"
                            step="${unit === 'placas' ? '1' : '0.5'}"
                            min="0"
                            placeholder="—"
                            value="${ws.weight}"
                            data-warmup-field="weight"
                            data-ex="${ex.id}"
                            data-wset="${wIdx}"
                            aria-label="Carga aquecimento ${wIdx + 1}"
                          />
                        </div>
                        <div class="set-input-wrap">
                          <input
                            class="set-input"
                            type="number"
                            inputmode="numeric"
                            step="1"
                            min="0"
                            value="${ws.reps}"
                            data-warmup-field="reps"
                            data-ex="${ex.id}"
                            data-wset="${wIdx}"
                            aria-label="Reps aquecimento ${wIdx + 1}"
                          />
                        </div>
                        <div style="text-align:center;">
                          <span class="badge badge-amber" style="font-size:10px;padding:3px 7px;">${ws.pctLabel || (wIdx === 0 ? '~50%' : '~75%')}</span>
                        </div>
                        <button
                          type="button"
                          class="set-check-btn ${ws.done ? 'done' : ''}"
                          data-action="toggle-warmup-set"
                          data-ex="${ex.id}"
                          data-wset="${wIdx}"
                          aria-label="Marcar aquecimento ${wIdx + 1}"
                        >✓</button>
                      </div>
                    `
                  )
                  .join('')}
              ` : ''}

              <div class="sets-sublabel" style="margin-top:4px;">
                <span>⚡ Séries Válidas (${validDoneCount}/${validTotalCount})</span>
              </div>

              <div class="sets-header">
                <span>#</span>
                <span>${weightColLabel}</span>
                <span>Reps</span>
                <span>RIR</span>
                <span>✓</span>
              </div>
              ${ex.sets
                .map((set, sIdx) => {
                  const rirs = ['1', '2', '3', 'Res'];
                  return `
                    <div class="set-row ${set.done ? 'done' : ''}">
                      <span class="set-index">${sIdx + 1}</span>
                      <div class="set-input-wrap">
                        <input
                          class="set-input"
                          type="number"
                          inputmode="decimal"
                          step="${unit === 'placas' ? '1' : '0.5'}"
                          min="0"
                          placeholder="${unit === 'bw' ? 'Livre' : unit === 'placas' ? 'Pl.' : 'kg'}"
                          value="${set.weight}"
                          data-field="weight"
                          data-ex="${ex.id}"
                          data-set="${sIdx}"
                          aria-label="Carga série ${sIdx + 1}"
                        />
                      </div>
                      <div class="set-input-wrap">
                        <input
                          class="set-input"
                          type="number"
                          inputmode="numeric"
                          step="1"
                          min="0"
                          value="${set.reps}"
                          data-field="reps"
                          data-ex="${ex.id}"
                          data-set="${sIdx}"
                          aria-label="Repetições série ${sIdx + 1}"
                        />
                      </div>
                      <div class="rir-group" role="group" aria-label="RIR série ${sIdx + 1}">
                        ${rirs
                          .map(
                            (r) => `
                              <button
                                type="button"
                                class="rir-btn ${String(set.rir) === r ? 'active' : ''}"
                                data-action="set-rir"
                                data-ex="${ex.id}"
                                data-set="${sIdx}"
                                data-rir="${r}"
                              >${r === 'Res' ? 'R+' : r}</button>
                            `
                          )
                          .join('')}
                      </div>
                      <button
                        type="button"
                        class="set-check-btn ${set.done ? 'done' : ''}"
                        data-action="toggle-set"
                        data-ex="${ex.id}"
                        data-set="${sIdx}"
                        aria-label="Marcar série ${sIdx + 1}"
                      >✓</button>
                    </div>
                  `;
                })
                .join('')}
            </div>

            <div class="exercise-footer">
              <button type="button" class="mini-link-btn" data-action="add-set" data-ex="${ex.id}">+ Adicionar série</button>
              <button type="button" class="mini-link-btn danger" data-action="remove-set" data-ex="${ex.id}">Remover última</button>
            </div>
          ` : ''}
        </article>
      `;
    })
    .join('');

  // Per-day registered LPO workouts (added via "+ Exercício -> LPO")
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
                      <button type="button" class="mini-link-btn danger" style="padding:2px 6px;" data-action="remove-daily-lpo" data-day="${dayKey}" data-id="${lp.id}" title="Remover">✕</button>
                    </div>
                  </div>
                  <div style="white-space:pre-wrap;font-size:13px;line-height:1.5;color:#334155;background:#F8FAFC;padding:10px;border-radius:10px;border:1px solid #E2E8F0;">${escapeHtml(lp.description)}</div>
                  <div class="row-between" style="margin-top:8px;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${lp.weightKg ? `<span class="badge badge-amber">🏋️ ${formatKg(lp.weightKg)} kg${lp.reps ? ` × ${lp.reps}` : ''}</span>` : ''}
                      ${lp.durationMin ? `<span class="badge badge-slate">⏱ ${escapeHtml(lp.durationMin)} min</span>` : ''}
                      ${lp.pse ? `<span class="badge badge-slate">PSE ${escapeHtml(lp.pse)}/10</span>` : ''}
                    </div>
                    <button
                      type="button"
                      class="set-check-btn ${lp.done ? 'done' : ''}"
                      style="width:30px;height:30px;font-size:14px;"
                      data-action="toggle-daily-lpo"
                      data-day="${dayKey}"
                      data-id="${lp.id}"
                      aria-label="Marcar LPO concluído"
                    >✓</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  // Per-day registered CrossFit free-text workouts (added via "+ Exercício -> CrossFit")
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
                      <button type="button" class="mini-link-btn danger" style="padding:2px 6px;" data-action="remove-daily-cf" data-day="${dayKey}" data-id="${cf.id}" title="Remover">✕</button>
                    </div>
                  </div>
                  <div style="white-space:pre-wrap;font-size:13px;line-height:1.5;color:#334155;background:#F8FAFC;padding:10px;border-radius:10px;border:1px solid #E2E8F0;">${escapeHtml(cf.description)}</div>
                  <div class="row-between" style="margin-top:8px;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${cf.score ? `<span class="badge badge-emerald">🏆 ${escapeHtml(cf.score)}</span>` : ''}
                      ${cf.durationMin ? `<span class="badge badge-violet">⏱ ${escapeHtml(cf.durationMin)} min</span>` : ''}
                      ${cf.pse ? `<span class="badge badge-slate">PSE ${escapeHtml(cf.pse)}/10</span>` : ''}
                    </div>
                    <button
                      type="button"
                      class="set-check-btn ${cf.done ? 'done' : ''}"
                      style="width:30px;height:30px;font-size:14px;"
                      data-action="toggle-daily-cf"
                      data-day="${dayKey}"
                      data-id="${cf.id}"
                      aria-label="Marcar CrossFit concluído"
                    >✓</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  // Per-day registered cardios (only rendered when user logs one via "+ Exercício")
  const dayCardios = (state.dailyCardios && state.dailyCardios[dayKey]) || [];
  const cardioEmoji = (type) => {
    if (type === 'Esteira') return '🏃';
    if (type === 'Corrida') return '🛣️';
    if (type === 'Natação') return '🏊';
    return '🚴';
  };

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
                    ${c.note ? `<div class="pdf-meta">${escapeHtml(c.note)}</div>` : `<div class="pdf-meta">Registrado em ${selectedShort}</div>`}
                  </div>
                  <div style="display:flex;gap:6px;align-items:center;">
                    <button
                      type="button"
                      class="set-check-btn ${c.done ? 'done' : ''}"
                      style="width:32px;height:32px;"
                      data-action="toggle-daily-cardio"
                      data-day="${dayKey}"
                      data-id="${c.id}"
                      aria-label="Marcar cardio concluído"
                    >✓</button>
                    <button
                      type="button"
                      class="mini-link-btn danger"
                      style="padding:4px 6px;"
                      data-action="remove-daily-cardio"
                      data-day="${dayKey}"
                      data-id="${c.id}"
                      title="Remover registro"
                    >✕</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  // "+ Exercício" card placed naturally right AFTER the last exercise of the day!
  const addAfterLastHtml = `
    <button type="button" class="add-next-exercise-btn" data-action="open-add-exercise">
      <span>＋ Adicionar Exercício, Cardio, CrossFit ou LPO em ${selectedShort}</span>
    </button>
  `;

  // Primary Complete Workout CTA (stays emerald/updatable when workout is already completed!)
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
      ${quickActionsHtml}
      ${dayStripHtml}
      ${dualSessionHtml}
      ${workoutBlockHtml}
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
