import {
  createInitialState,
  WEEKDAYS,
  JOINT_LIST,
  READINESS_OPTIONS,
  BUILTIN_DOCS,
  TECHNIQUE_PRESETS,
  STRENGTH_SEQUENCE,
  createFreshWeekPlan,
  createEmptyExerciseHistory,
  createDefaultExerciseCatalog
} from './data.js';
import {
  loadAppState,
  saveAppState,
  listUserPdfs,
  saveUserPdf,
  saveCrossfitPrint,
  purgeExpiredWeeklyPrints,
  saveGeneratedPdfBuffer,
  clearWeeklyCrossfitPrints,
  deleteUserPdf,
  downloadBackupFile,
  parseBackupFile
} from './db.js';
import { generateCrossfitArchivePdf } from './pdfgen.js';
import {
  resolveDayWorkout,
  getOrCreateWorkoutDraft,
  getDayPlan,
  buildProjectedPlansMap,
  getRollingCalendarDays,
  formatShortDateLabel,
  postponeStrengthDay,
  swapDayStrengthWorkout,
  findNextUpcomingStrengthDay,
  anticipateStrengthToDay,
  getAllKnownExercises,
  inferMovementPattern,
  moveCrossfitToDay,
  activateTravelMode,
  deactivateTravelMode,
  completeWorkoutSession,
  registerCrossfitInExerciseHistory,
  registerLpoInExerciseHistory,
  switchExerciseVariation,
  renameExerciseVariation,
  addExerciseVariation,
  deleteExerciseVariation,
  toggleConjugateWithNext,
  buildConsolidatedFromPair,
  getPendingStrongBaseDays,
  saveExerciseVariationMemory,
  buildWarmupSetsForExercise,
  getEffectiveWeightKg,
  formatKg,
  saveTranscribedWodsToCalendar,
  applyStrongBaseProtocol,
  refreshDraftsWithStrongBase,
  syncWithIntervalsIcu,
  syncCalendarAndMigrate,
  switchToCycleWeek,
  formatLiveDateTime
} from './engine.js';
import { transcribeWodPrintsWithGemini, parseStrongBasePdfWithGemini, testGeminiApiKey } from './ai.js';
import { renderHojeTab } from './views/hoje.js';
import { renderFilaTab } from './views/fila.js';
import { renderEvolucaoTab, renderRadarTab } from './views/analytics.js';
import { renderAcervoTab, renderPainelTab } from './views/painel.js';

let state = null;
let userPdfs = [];
let printThumbUrls = {};

function rebuildPrintThumbUrls() {
  Object.values(printThumbUrls).forEach((u) => URL.revokeObjectURL(u));
  printThumbUrls = {};
  userPdfs
    .filter((it) => it.kind === 'cf_print' && it.buffer)
    .forEach((it) => {
      const blob = new Blob([it.buffer], { type: it.mimeType || 'image/jpeg' });
      printThumbUrls[it.id] = URL.createObjectURL(blob);
    });
}

const headerEl = document.getElementById('app-header');
const mainEl = document.getElementById('app-main');
const tabbarEl = document.getElementById('app-tabbar');
const modalRootEl = document.getElementById('modal-root');
const toastRootEl = document.getElementById('toast-root');

function showToast(msg, duration = 3200) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastRootEl.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, duration);
}

async function persist() {
  await saveAppState(state);
}

function renderHeader() {
  const { athlete, travelMode, activeTab } = state;
  const liveClock = formatLiveDateTime(new Date());
  const isPainelOpen = activeTab === 'painel';

  const headerTitleHtml = activeTab === 'radar'
    ? 'Radar & Performance'
    : activeTab === 'acervo'
      ? 'Acervo & Autonomia'
      : activeTab === 'fila'
        ? 'Fila Flutuante'
        : activeTab === 'painel'
          ? 'Painel LM'
          : 'Hybrid Lab <span class="dot">•</span> 4x';

  headerEl.innerHTML = `
    <div class="header-row">
      <div class="brand-group">
        <button type="button" class="avatar-lm ${isPainelOpen ? 'active' : ''}" data-action="toggle-painel-lm" title="Abrir Painel LM & Configurações" aria-label="Abrir Painel LM e Configurações">
          <span>LM</span>
          <span class="avatar-cog" aria-hidden="true">⚙</span>
        </button>
        <div class="brand-meta">
          <div class="brand-title">${headerTitleHtml}</div>
          <div class="brand-subtitle">
            <span class="cycle-pill-badge">Ciclo ${athlete.cycle} • Sem. ${athlete.week}/${athlete.totalWeeks}</span>
            <span id="live-clock-text">${liveClock}</span>
          </div>
        </div>
      </div>
      <div class="header-pills">
        ${activeTab === 'fila' ? `
          <button type="button" class="sleep-pill" data-action="goto-tab" data-tab="hoje">← Hoje</button>
        ` : `
          <button type="button" class="sleep-pill" data-action="open-app-guide" title="Abrir Guia Completo do App">
            ℹ️
          </button>
        `}
      </div>
    </div>
    ${travelMode.active ? `
      <div class="travel-banner">
        <strong>✈️ Modo Viagem Ativo</strong>
        <span class="banner-tag">${travelMode.style === 'hotel' ? 'Hotel' : 'Sem Academia'} • Fila Congelada</span>
      </div>
    ` : ''}
  `;
}

function renderTabBar() {
  const tabs = [
    {
      id: 'hoje',
      label: 'Hoje',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/></svg>'
    },
    {
      id: 'radar',
      label: 'Radar',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>'
    },
    {
      id: 'acervo',
      label: 'Acervo',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>'
    }
  ];

  const visualActive = state.activeTab === 'fila' ? 'hoje' : state.activeTab === 'evolucao' ? 'radar' : state.activeTab;
  tabbarEl.innerHTML = tabs
    .map(
      (t) => `
        <button type="button" class="tab-btn ${visualActive === t.id ? 'active' : ''}" data-action="goto-tab" data-tab="${t.id}" aria-current="${visualActive === t.id ? 'page' : 'false'}">
          ${t.icon}
          <span>${t.label}</span>
        </button>
      `
    )
    .join('');
}

function scrollSelectedDayIntoView() {
  const strip = document.getElementById('day-strip-scroll');
  if (!strip) return;
  const activeBtn = strip.querySelector('.day-btn.selected');
  if (activeBtn) {
    const targetLeft = activeBtn.offsetLeft - strip.clientWidth / 2 + activeBtn.clientWidth / 2;
    strip.scrollLeft = Math.max(0, targetLeft);
  }
}

function renderMain() {
  switch (state.activeTab) {
    case 'hoje':
      mainEl.innerHTML = renderHojeTab(state, userPdfs, printThumbUrls);
      requestAnimationFrame(scrollSelectedDayIntoView);
      break;
    case 'fila':
      mainEl.innerHTML = renderFilaTab(state);
      break;
    case 'evolucao':
      mainEl.innerHTML = renderEvolucaoTab(state);
      break;
    case 'radar':
      mainEl.innerHTML = renderRadarTab(state);
      break;
    case 'acervo':
      mainEl.innerHTML = renderAcervoTab(state, userPdfs, printThumbUrls);
      break;
    case 'painel':
      mainEl.innerHTML = renderPainelTab(state);
      break;
    default:
      mainEl.innerHTML = renderHojeTab(state);
  }
}

function renderAll() {
  renderHeader();
  renderMain();
  renderTabBar();
}

// ==================== MODAL / BOTTOM SHEET HELPERS ====================
function openSheet(title, bodyHtml) {
  modalRootEl.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="sheet-handle"></div>
      <div class="sheet-header">
        <h2 class="sheet-title">${title}</h2>
        <button type="button" class="sheet-close" data-action="close-modal" aria-label="Fechar">✕</button>
      </div>
      <div class="sheet-body">${bodyHtml}</div>
    </div>
  `;
  modalRootEl.classList.add('open');
  modalRootEl.setAttribute('aria-hidden', 'false');
}

function closeSheet() {
  modalRootEl.classList.remove('open');
  modalRootEl.setAttribute('aria-hidden', 'true');
  modalRootEl.innerHTML = '';
}

// ==================== CHECK-OUT MODAL (100% MANUAL TIME) ====================
function openCheckoutModal() {
  const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
  const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
  const defaultMin = draft ? draft.estMinutes : 50;

  let totalMinutes = defaultMin;
  let readiness = 'bom';
  let pse = 7;
  const joints = { lombar: 2, joelhoD: 1, cotoveloD: 1, tricepsE: 1, ombroD: 1 };

  const renderCheckoutBody = () => {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `
      <div class="stack-md">
        <!-- Duração Total Manual -->
        <div class="time-stepper-box">
          <div class="row-between">
            <span class="section-label" style="margin:0;">Duração Total (100% Manual)</span>
            <button type="button" class="mini-link-btn" id="checkout-garmin-fill">⌚ Puxar Garmin (${state.integrations.lastActivityMinutes || 55}m)</button>
          </div>
          <div class="time-inputs-grid">
            <div class="time-input-col">
              <input type="number" id="co-hours" class="time-big-input" min="0" max="6" value="${h}" inputmode="numeric" />
              <span class="muted">Horas</span>
            </div>
            <span style="font-size:24px;font-weight:800;color:#64748B;">:</span>
            <div class="time-input-col">
              <input type="number" id="co-mins" class="time-big-input" min="0" max="59" value="${String(m).padStart(2, '0')}" inputmode="numeric" />
              <span class="muted">Minutos</span>
            </div>
          </div>
          <div class="time-quick-row">
            <button type="button" class="btn btn-sm btn-secondary" style="flex:1;" id="co-minus-5">-5 min</button>
            <button type="button" class="btn btn-sm btn-secondary" style="flex:1;" id="co-plus-5">+5 min</button>
          </div>
        </div>

        <!-- Termômetro de Prontidão Fisiológica -->
        <div class="card">
          <div class="section-label">Termômetro de Prontidão Fisiológica</div>
          <div class="readiness-grid">
            ${READINESS_OPTIONS.map(
              (opt) => `
                <button type="button" class="readiness-btn ${readiness === opt.key ? 'active' : ''}" data-co-readiness="${opt.key}">
                  <span style="font-size:17px;">${opt.emoji}</span>
                  <span>${opt.label}</span>
                </button>
              `
            ).join('')}
          </div>
        </div>

        <!-- Escala PSE (1 a 10) -->
        <div class="card">
          <div class="row-between" style="margin-bottom:8px;">
            <span class="section-label" style="margin:0;">Escala PSE (Esforço Percebido)</span>
            <span class="badge badge-cobalt" style="background:#EFF6FF;color:#1D4ED8;">PSE ${pse}/10</span>
          </div>
          <div class="pse-grid">
            ${Array.from({ length: 10 }, (_, i) => i + 1)
              .map((n) => `<button type="button" class="pse-btn ${pse === n ? 'active' : ''}" data-co-pse="${n}">${n}</button>`)
              .join('')}
          </div>
        </div>

        <!-- Check-out Articular -->
        <div class="card">
          <div class="section-label">Check-out Articular (Dor 0 a 10)</div>
          ${JOINT_LIST.map(
            (j) => `
              <div class="joint-slider-row">
                <div class="joint-slider-head">
                  <span>${j.label}</span>
                  <span style="color:${joints[j.key] >= 5 ? '#EF4444' : joints[j.key] >= 3 ? '#F59E0B' : '#10B981'};font-weight:800;" id="co-joint-val-${j.key}">${joints[j.key]}/10</span>
                </div>
                <input type="range" min="0" max="10" step="1" value="${joints[j.key]}" data-co-joint="${j.key}" />
              </div>
            `
          ).join('')}
        </div>

        <div>
          <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Nota da sessão (opcional)</label>
          <input type="text" id="co-note" class="text-field" placeholder="Ex: Boa energia, lombar firme no Stiff" />
        </div>

        <button type="button" class="btn btn-primary btn-full" id="co-confirm-btn">
          ✓ Salvar Check-out & Finalizar
        </button>
      </div>
    `;
  };

  const mountCheckout = () => {
    openSheet(`Check-out • ${draft ? draft.code : 'Treino'}`, renderCheckoutBody());
    const body = modalRootEl.querySelector('.sheet-body');

    body.querySelector('#co-minus-5').onclick = () => {
      totalMinutes = Math.max(5, totalMinutes - 5);
      mountCheckout();
    };
    body.querySelector('#co-plus-5').onclick = () => {
      totalMinutes = Math.min(360, totalMinutes + 5);
      mountCheckout();
    };
    body.querySelector('#checkout-garmin-fill').onclick = () => {
      totalMinutes = state.integrations.lastStrengthMinutes || state.integrations.lastActivityMinutes || 55;
      showToast(`Duração de Força preenchida (${totalMinutes} min via Garmin/Intervals).`);
      mountCheckout();
    };
    body.querySelector('#co-hours').oninput = (e) => {
      const h = Math.max(0, Math.min(6, Number(e.target.value || 0)));
      totalMinutes = h * 60 + (totalMinutes % 60);
    };
    body.querySelector('#co-mins').oninput = (e) => {
      const m = Math.max(0, Math.min(59, Number(e.target.value || 0)));
      totalMinutes = Math.floor(totalMinutes / 60) * 60 + m;
    };
    body.querySelectorAll('[data-co-readiness]').forEach((btn) => {
      btn.onclick = () => {
        readiness = btn.dataset.coReadiness;
        mountCheckout();
      };
    });
    body.querySelectorAll('[data-co-pse]').forEach((btn) => {
      btn.onclick = () => {
        pse = Number(btn.dataset.coPse);
        mountCheckout();
      };
    });
    body.querySelectorAll('[data-co-joint]').forEach((slider) => {
      slider.oninput = (e) => {
        const key = slider.dataset.coJoint;
        joints[key] = Number(e.target.value);
        const lbl = body.querySelector(`#co-joint-val-${key}`);
        if (lbl) {
          lbl.textContent = `${joints[key]}/10`;
          lbl.style.color = joints[key] >= 5 ? '#EF4444' : joints[key] >= 3 ? '#F59E0B' : '#10B981';
        }
      };
    });
    body.querySelector('#co-confirm-btn').onclick = async () => {
      const note = body.querySelector('#co-note')?.value?.trim() || '';
      const h = Math.floor(totalMinutes / 60);
      const m = totalMinutes % 60;
      completeWorkoutSession(state, state.selectedDayKey, resolved.templateId, draft, {
        hours: h,
        minutes: m,
        readiness,
        pse,
        joints,
        note
      }, resolved.activeSlot);
      await persist();
      closeSheet();
      renderAll();
      showToast('Treino concluído! Evolução, Radar e Fila Flutuante atualizados.');
    };
  };

  mountCheckout();
}

// ==================== CROSSFIT INDEPENDENT SWAP MODAL ====================
function openSwapCrossfitModal(fromDateISO) {
  const upcoming = getRollingCalendarDays(new Date(), 0, 7).filter((d) => d.iso !== fromDateISO);
  const fromLabel = formatShortDateLabel(fromDateISO);
  const optionsHtml = upcoming
    .map((d) => {
      const plan = getDayPlan(state, d.iso);
      const isFree = !plan || plan.primary === 'REST' || plan.status === 'postponed';
      return `
        <button type="button" class="btn btn-secondary btn-full" style="justify-content:space-between;" data-swap-to="${d.iso}">
          <span><strong>${d.label} ${d.dateShort}</strong> • ${d.full}</span>
          <span class="badge ${isFree ? 'badge-emerald' : 'badge-slate'}">${isFree ? 'Dia Livre' : plan.primary.replace('_', ' ')}</span>
        </button>
      `;
    })
    .join('');

  openSheet(
    '🔄 Trocar dia do CrossFit',
    `
      <div class="stack-md">
        <div class="info-soft">
          O CrossFit opera em <strong>faixa paralela</strong>. Ao mover para outro dia, <strong>${fromLabel}</strong> ficará livre (descanso/cardio) <strong>sem puxar musculação extra</strong> e <strong>sem penalizar seu Radar</strong>.
        </div>
        <div class="stack-sm">${optionsHtml}</div>
      </div>
    `
  );

  modalRootEl.querySelectorAll('[data-swap-to]').forEach((btn) => {
    btn.onclick = async () => {
      const targetDay = btn.dataset.swapTo;
      const res = moveCrossfitToDay(state, fromDateISO, targetDay);
      if (res.ok) {
        await persist();
        closeSheet();
        renderAll();
        showToast(res.message, 4200);
      } else {
        showToast(res.message);
      }
    };
  });
}

// ==================== REPROGRAM STRENGTH DAY MODAL ====================
function openReprogramModal(fromDateISO) {
  const current = structuredClone(getDayPlan(state, fromDateISO));
  if (!current) return;
  const fromLabel = formatShortDateLabel(fromDateISO);
  const upcoming = getRollingCalendarDays(new Date(), 0, 10).filter((d) => d.iso !== fromDateISO);
  const optionsHtml = upcoming
    .map((d) => {
      const p = getDayPlan(state, d.iso);
      return `
        <button type="button" class="btn btn-secondary btn-full" style="justify-content:space-between;" data-reprog-to="${d.iso}">
          <span><strong>${d.label} ${d.dateShort}</strong> • ${d.full}</span>
          <span class="badge badge-slate">${p.primary === 'REST' ? 'Livre' : p.primary.replace('_', ' ')}</span>
        </button>
      `;
    })
    .join('');

  openSheet(
    `📅 Reprogramar ${current.primary.replace('_', ' ')}`,
    `<div class="stack-sm"><p class="card-sub">Escolha a nova data para esta sessão:</p>${optionsHtml}</div>`
  );

  modalRootEl.querySelectorAll('[data-reprog-to]').forEach((btn) => {
    btn.onclick = async () => {
      const toISO = btn.dataset.reprogTo;
      if (!state.queue.datePlans) state.queue.datePlans = {};
      const prevTarget = structuredClone(getDayPlan(state, toISO));
      state.queue.datePlans[toISO] = { ...current, note: `Reprogramado de ${fromLabel}` };
      state.queue.datePlans[fromDateISO] = prevTarget.primary === 'REST'
        ? { primary: 'REST', status: 'planned', note: 'Livre' }
        : prevTarget;
      await persist();
      closeSheet();
      renderAll();
      showToast(`${current.primary.replace('_', ' ')} reprogramado para ${formatShortDateLabel(toISO)}.`);
    };
  });
}

// ==================== TRAVEL MODE DEACTIVATION (READAPTATION CHECK) ====================
function openTravelDeactivateModal() {
  let realDays = 0;
  if (state.travelMode.startedAt) {
    realDays = Math.max(0, Math.floor((Date.now() - new Date(state.travelMode.startedAt).getTime()) / 86400000));
  }

  openSheet(
    '✈️ Desativar Modo Viagem',
    `
      <div class="stack-md">
        <div class="info-soft">
          Regra de retorno automática:<br/>
          • <strong>Até 5 dias fora:</strong> retoma a fila normalmente.<br/>
          • <strong>Mais de 5 dias fora:</strong> aplica treino de readaptação (<strong>-10% carga/volume</strong>).
        </div>
        <div>
          <label class="muted" style="display:block;margin-bottom:5px;font-weight:700;">Quantos dias você ficou fora da academia?</label>
          <input type="number" id="travel-days-input" class="text-field" min="0" max="60" value="${realDays}" inputmode="numeric" />
        </div>
        <div class="kpi-grid-2">
          <button type="button" class="btn btn-secondary btn-sm" id="travel-cancel-off">Manter Viagem</button>
          <button type="button" class="btn btn-primary btn-sm" id="travel-confirm-off">Descongelar Fila</button>
        </div>
      </div>
    `
  );

  modalRootEl.querySelector('#travel-cancel-off').onclick = () => {
    closeSheet();
    renderAll();
  };
  modalRootEl.querySelector('#travel-confirm-off').onclick = async () => {
    const days = Math.max(0, Number(modalRootEl.querySelector('#travel-days-input').value || 0));
    const res = deactivateTravelMode(state, days);
    await persist();
    closeSheet();
    renderAll();
    showToast(res.message, 4500);
  };
}

// ==================== DEDICATED GARMIN SYNC & ACTIVITIES SHEET ====================
function openGarminSheet() {
  const integ = state.integrations || {};
  const connected = integ.garminViaIntervals && !!integ.intervalsApiKey;
  const acts = [...(integ.recentActivities || [])].sort((a, b) =>
    String(b.startDateTime || b.date || '').localeCompare(String(a.startDateTime || a.date || ''))
  );
  const strengthActs = acts.filter((a) => a.category === 'strength' || a.category === 'lpo' || a.category === 'crossfit');
  const cardioActs = acts.filter((a) => a.category === 'cardio');
  const otherActs = acts.filter((a) => a.category !== 'strength' && a.category !== 'lpo' && a.category !== 'crossfit' && a.category !== 'cardio');

  const renderActRow = (a) => `
    <div class="pdf-item" style="padding:9px 11px;">
      <div class="pdf-info">
        <div class="pdf-title" style="font-size:13px;">${a.name}</div>
        <div class="pdf-meta">${a.date.slice(5).split('-').reverse().join('/')} • ${a.type}${a.avgHr ? ` • FC ${a.avgHr} bpm` : ''}</div>
      </div>
      <span class="badge ${a.category === 'strength' ? 'badge-emerald' : 'badge-cobalt'}" style="white-space:nowrap;">⏱ ${a.durationMinutes} min</span>
    </div>
  `;

  openSheet(
    '⌚ Garmin • Atividades & Sono',
    `
      <div class="stack-md">
        <div class="card-dark" style="padding:14px;">
          <div class="row-between">
            <div>
              <div class="section-label" style="color:#93C5FD;margin-bottom:2px;">Garmin Connect via Intervals.icu</div>
              <div style="font-size:14px;font-weight:800;">${connected ? '● Conectado' : '○ Aguardando chaves'}</div>
              <div class="card-sub" style="font-size:11.5px;">${integ.lastSyncStatus || 'Configure no Painel LM'}</div>
            </div>
            <button type="button" class="btn btn-sm btn-primary" id="garmin-sheet-sync">🔄 Sincronizar</button>
          </div>
        </div>

        <div class="kpi-grid-3">
          <div class="kpi-box">
            <div class="kpi-label">Sono</div>
            <div class="kpi-value" style="font-size:17px;">🌙 ${state.athlete.sleepText}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Força (Últ.)</div>
            <div class="kpi-value" style="font-size:17px;color:#047857;">${integ.lastStrengthMinutes ? `${integ.lastStrengthMinutes}m` : '—'}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Cardio/Mob.</div>
            <div class="kpi-value" style="font-size:17px;color:#1D4ED8;">${integ.lastCardioMinutes ? `${integ.lastCardioMinutes}m` : '—'}</div>
          </div>
        </div>

        <div class="card">
          <div class="section-label" style="color:#047857;">⚡ Treinos de Força / LPO / CF (Relógio)</div>
          ${strengthActs.length > 0
            ? `<div class="stack-sm">${strengthActs.slice(0, 8).map(renderActRow).join('')}</div>`
            : `<p class="muted" style="margin:4px 0 0;">Nenhuma sessão de Força sincronizada ainda. Toque em <strong>🔄 Sincronizar</strong> acima!</p>`}
        </div>

        <div class="card">
          <div class="section-label" style="color:#1D4ED8;">🏃 Cardio • Core & Mobilidade (Relógio)</div>
          ${cardioActs.length > 0
            ? `<div class="stack-sm">${cardioActs.slice(0, 8).map(renderActRow).join('')}</div>`
            : `<p class="muted" style="margin:4px 0 0;">Suas sessões marcadas como "Cardio" no Garmin (Core + Mobilidade + Aquecimento) aparecem aqui automaticamente.</p>`}
        </div>

        ${otherActs.length > 0 ? `
          <div class="card">
            <div class="section-label">Outras Atividades</div>
            <div class="stack-sm">${otherActs.slice(0, 3).map(renderActRow).join('')}</div>
          </div>
        ` : ''}

        <button type="button" class="btn btn-secondary btn-full btn-sm" id="garmin-sheet-config">
          ⚙ Configurar Chaves Garmin / Intervals.icu no Painel LM
        </button>
      </div>
    `
  );

  modalRootEl.querySelector('#garmin-sheet-sync').onclick = async () => {
    try {
      showToast('Sincronizando atividades e sono do Garmin...', 2000);
      await syncWithIntervalsIcu(state);
      await persist();
      renderAll();
      openGarminSheet();
      showToast('Garmin sincronizado com sucesso!');
    } catch (err) {
      showToast(err.message, 4000);
    }
  };
  modalRootEl.querySelector('#garmin-sheet-config').onclick = () => {
    closeSheet();
    state.previousTab = state.activeTab !== 'painel' ? state.activeTab : 'hoje';
    state.activeTab = 'painel';
    renderAll();
    mainEl.scrollTop = mainEl.scrollHeight;
  };
}

// ==================== SLEEP EDITOR MODAL ====================
function openSleepModal() {
  openSheet(
    '🌙 Status de Sono',
    `
      <div class="stack-md">
        <p class="card-sub">Atualize manualmente ou sincronize via Intervals.icu (Garmin).</p>
        <div>
          <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Duração do sono (ex: 7h25)</label>
          <input type="text" id="sleep-text-input" class="text-field" value="${state.athlete.sleepText}" />
        </div>
        <button type="button" class="btn btn-primary btn-full" id="save-sleep-btn">Salvar Sono</button>
      </div>
    `
  );
  modalRootEl.querySelector('#save-sleep-btn').onclick = async () => {
    const val = modalRootEl.querySelector('#sleep-text-input').value.trim();
    if (val) {
      state.athlete.sleepText = val;
      await persist();
      renderHeader();
      showToast(`Sono atualizado para ${val}.`);
    }
    closeSheet();
  };
}

// ==================== LPO PR EDIT / ADD MODAL ====================
function openEditLpoPrModal(prId = null) {
  const prs = state.lpoPrs || [];
  const existing = prId ? prs.find((p) => p.id === prId) : null;

  openSheet(
    existing ? `🏆 PR • ${existing.name}` : '＋ Novo Movimento de LPO',
    `
      <div class="stack-md">
        <div>
          <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Movimento de LPO</label>
          <input type="text" id="lpo-pr-name" class="text-field" placeholder="Ex: Hang Snatch / Power Clean" value="${existing ? existing.name.replace(/"/g, '&quot;') : ''}" ${existing ? 'readonly style="background:#F8FAFC;"' : ''} />
        </div>
        <div>
          <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Seu PR / 1RM Atual (kg)</label>
          <input type="number" id="lpo-pr-kg" class="text-field" inputmode="decimal" step="0.5" min="0" placeholder="Ex: 65" value="${existing && existing.prKg > 0 ? existing.prKg : ''}" />
        </div>
        <div class="info-soft" style="font-size:12px;">
          A tabela de <strong>60% a 95%</strong> na tela de LPO será recalculada automaticamente em cima desse PR!
        </div>
        <button type="button" class="btn btn-primary btn-full" id="save-lpo-pr-btn">✓ Salvar PR de LPO</button>
      </div>
    `
  );

  modalRootEl.querySelector('#save-lpo-pr-btn').onclick = async () => {
    const name = modalRootEl.querySelector('#lpo-pr-name').value.trim();
    const kg = Math.max(0, Number(modalRootEl.querySelector('#lpo-pr-kg').value || 0));
    if (!name) {
      showToast('Digite o nome do movimento.');
      return;
    }

    if (existing) {
      existing.prKg = kg;
      state.selectedLpoPrId = existing.id;
    } else {
      const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_');
      const newId = `lpo_${slug || Date.now()}`;
      state.lpoPrs.push({ id: newId, name, prKg: kg });
      state.selectedLpoPrId = newId;
      if (!state.exerciseCatalog[newId]) state.exerciseCatalog[newId] = { name, category: 'lpo' };
      if (!state.exerciseHistory[newId]) state.exerciseHistory[newId] = [];
    }

    await persist();
    closeSheet();
    renderMain();
    showToast(`PR de ${name} atualizado para ${kg} kg!`);
  };
}

// ==================== ADD EXERCISE / LPO / CROSSFIT / CARDIO MODAL ====================
function openAddExerciseModal(initialMode = null, editCfEntry = null, editLpoEntry = null) {
  const dayKey = state.selectedDayKey;
  const dayShort = formatShortDateLabel(dayKey);
  const resolved = resolveDayWorkout(state, dayKey, state.selectedSlot);
  const existingDraft = getOrCreateWorkoutDraft(state, dayKey, resolved.templateId);

  let mode = editLpoEntry
    ? 'lpo'
    : editCfEntry
      ? 'crossfit'
      : (initialMode || (resolved.templateId === 'LPO' ? 'lpo' : existingDraft && existingDraft.type !== 'crossfit' ? 'strength' : 'crossfit'));

  let selectedCardioType = 'Esteira';
  let cfPse = editCfEntry ? Number(editCfEntry.pse || 7) : 7;
  let cfTitleDraft = editCfEntry ? (editCfEntry.title || '') : '';
  let cfDescDraft = editCfEntry ? (editCfEntry.description || '') : '';
  let cfScoreDraft = editCfEntry ? (editCfEntry.score || '') : '';
  let cfWeightDraft = editCfEntry ? (editCfEntry.weightKg || '') : '';
  let cfRepsDraft = editCfEntry ? (editCfEntry.reps || '') : '';
  let cfDurDraft = editCfEntry ? (editCfEntry.durationMin || '45') : '45';

  const lpoPrs = state.lpoPrs || [];
  let lpoMovementId = editLpoEntry ? (editLpoEntry.movementId || state.selectedLpoPrId || 'lpo_snatch') : (state.selectedLpoPrId || 'lpo_snatch');
  let lpoDescDraft = editLpoEntry ? (editLpoEntry.description || '') : '';
  let lpoWeightDraft = editLpoEntry ? (editLpoEntry.weightKg || '') : '';
  let lpoRepsDraft = editLpoEntry ? (editLpoEntry.reps || '2') : '2';
  let lpoDurDraft = editLpoEntry ? (editLpoEntry.durationMin || '60') : '60';
  let lpoPse = editLpoEntry ? Number(editLpoEntry.pse || 7) : 7;

  const ref = state.cardioReference || { type: 'Esteira', distanceKm: '2,0', durationStr: "13'56\"" };

  const mountModal = () => {
    const cardioTypes = [
      { id: 'Esteira', label: '🏃 Esteira' },
      { id: 'Corrida', label: '🛣️ Corrida' },
      { id: 'Natação', label: '🏊 Natação' },
      { id: 'Bike / Ergo', label: '🚴 Bike' }
    ];

    const bodyHtml = `
      <div class="stack-md">
        <div class="slot-switcher slot-switcher-4" role="tablist" aria-label="Tipo de registro">
          <button type="button" class="slot-btn ${mode === 'cardio' ? 'active' : ''}" id="add-mode-cardio">🏃 Cardio</button>
          <button type="button" class="slot-btn ${mode === 'crossfit' ? 'active' : ''}" id="add-mode-crossfit">🔥 CF</button>
          <button type="button" class="slot-btn ${mode === 'lpo' ? 'active' : ''}" id="add-mode-lpo">🏋️ LPO</button>
          <button type="button" class="slot-btn ${mode === 'strength' ? 'active' : ''}" id="add-mode-strength">💪 Força</button>
        </div>

        ${mode === 'cardio' ? `
          <div class="stack-md">
            <div>
              <label class="muted" style="display:block;margin-bottom:6px;font-weight:700;">Modalidade (${dayShort})</label>
              <div class="cardio-pills" style="margin:0;">
                ${cardioTypes
                  .map(
                    (c) => `<button type="button" class="cardio-pill ${selectedCardioType === c.id ? 'active' : ''}" data-pick-cardio="${c.id}">${c.label}</button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="kpi-grid-2">
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Distância (km)</label>
                <input type="text" id="new-cardio-dist" class="text-field" inputmode="decimal" placeholder="Ex: ${ref.distanceKm}" />
              </div>
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Tempo Manual</label>
                <input type="text" id="new-cardio-time" class="text-field" placeholder="Ex: ${ref.durationStr}" />
              </div>
            </div>

            <div>
              <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Observação (opcional)</label>
              <input type="text" id="new-cardio-note" class="text-field" placeholder="Ex: Ritmo confortável Z2" />
            </div>

            <div class="info-soft" style="font-size:11.5px;">
              Referência anterior: <strong>${ref.type} ${ref.distanceKm} km em ${ref.durationStr}</strong>. Preencha apenas o que realizar em ${dayShort}.
            </div>

            <button type="button" class="btn btn-primary btn-full" id="confirm-add-cardio">
              ✓ Registrar Cardio em ${dayShort}
            </button>
          </div>
        ` : mode === 'lpo' ? `
          <div class="stack-md">
            <div>
              <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Movimento Principal (LPO)</label>
              <select id="new-lpo-mov" class="select-field">
                ${lpoPrs.map((p) => `<option value="${p.id}" ${p.id === lpoMovementId ? 'selected' : ''}>${p.name}${p.prKg > 0 ? ` (PR: ${p.prKg} kg)` : ''}</option>`).join('')}
                <option value="custom" ${lpoMovementId === 'custom' ? 'selected' : ''}>Outro movimento / Complex técnico</option>
              </select>
            </div>

            <div>
              <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Anote o treino / complexos de LPO feitos</label>
              <textarea id="new-lpo-desc" class="textarea-field" rows="3" placeholder="Ex:&#10;• Snatch Pull + Hang Snatch: 5x2 @ 75% (45kg)&#10;• Front Squat: 4x3 @ 80%">${lpoDescDraft}</textarea>
            </div>

            <div class="kpi-grid-2">
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Maior Carga (kg)</label>
                <input type="number" id="new-lpo-kg" class="text-field" inputmode="decimal" min="0" step="0.5" placeholder="Ex: 52.5" value="${lpoWeightDraft}" />
              </div>
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Reps na série</label>
                <input type="number" id="new-lpo-reps" class="text-field" inputmode="numeric" min="1" value="${lpoRepsDraft}" />
              </div>
            </div>

            <div class="kpi-grid-2">
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Duração Manual (min)</label>
                <input type="number" id="new-lpo-dur" class="text-field" inputmode="numeric" min="5" max="240" value="${lpoDurDraft}" />
              </div>
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">PSE (1–10)</label>
                <select id="new-lpo-pse" class="select-field">
                  ${Array.from({ length: 10 }, (_, i) => i + 1)
                    .map((n) => `<option value="${n}" ${n === lpoPse ? 'selected' : ''}>PSE ${n}/10</option>`)
                    .join('')}
                </select>
              </div>
            </div>

            ${!editLpoEntry ? `
              <div>
                <label class="btn btn-sm btn-secondary btn-full" style="cursor:pointer;">
                  📋 Anexar Print no Quadro da Semana (expira em 8d)
                  <input type="file" id="modal-lpo-print-input" accept="image/*" multiple style="display:none;" />
                </label>
                <div id="modal-lpo-print-status" class="muted" style="margin-top:4px;text-align:center;"></div>
              </div>
            ` : ''}

            <div class="info-soft" style="font-size:11.5px;">
              Se a carga for maior que seu PR atual, o app <strong>atualiza seu PR de LPO e a tabela de % automaticamente</strong>!
            </div>

            <button type="button" class="btn btn-primary btn-full" id="confirm-add-lpo">
              ✓ ${editLpoEntry ? 'Salvar Alterações do LPO' : `Registrar LPO em ${dayShort}`}
            </button>
          </div>
        ` : mode === 'crossfit' ? `
          <div class="stack-md">
            <div>
              <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Título / Tipo do Treino</label>
              <input type="text" id="new-cf-title" class="text-field" placeholder="Ex: WOD de Domingo / Metcon / Fran" value="${cfTitleDraft.replace(/"/g, '&quot;')}" />
            </div>

            <div>
              <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Escreva o que você fez no treino</label>
              <textarea id="new-cf-desc" class="textarea-field" rows="3" placeholder="Ex:&#10;• Aquecimento + Mobilidade&#10;• For Time: 21-15-9 Thrusters 40kg + Pull-up">${cfDescDraft}</textarea>
            </div>

            <div>
              <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Resultado / Score (para comparar depois)</label>
              <input type="text" id="new-cf-score" class="text-field" placeholder="Ex: 14'20&quot; RX ou 6 rounds + 12 reps" value="${cfScoreDraft.replace(/"/g, '&quot;')}" />
            </div>

            <div class="kpi-grid-2">
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Carga Principal (kg • opc.)</label>
                <input type="number" id="new-cf-kg" class="text-field" inputmode="decimal" min="0" step="0.5" placeholder="Ex: 40" value="${cfWeightDraft}" />
              </div>
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Reps / Rounds (opc.)</label>
                <input type="number" id="new-cf-reps" class="text-field" inputmode="numeric" min="1" placeholder="Ex: 10" value="${cfRepsDraft}" />
              </div>
            </div>

            <div class="kpi-grid-2">
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Duração Manual (min)</label>
                <input type="number" id="new-cf-dur" class="text-field" inputmode="numeric" min="5" max="240" value="${cfDurDraft}" />
              </div>
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">PSE (Esforço 1–10)</label>
                <select id="new-cf-pse" class="select-field">
                  ${Array.from({ length: 10 }, (_, i) => i + 1)
                    .map((n) => `<option value="${n}" ${n === cfPse ? 'selected' : ''}>PSE ${n}/10</option>`)
                    .join('')}
                </select>
              </div>
            </div>

            ${!editCfEntry ? `
              <div>
                <label class="btn btn-sm btn-secondary btn-full" style="cursor:pointer;">
                  📋 Anexar Print no Quadro da Semana (expira em 8d)
                  <input type="file" id="modal-cf-print-input" accept="image/*" multiple style="display:none;" />
                </label>
                <div id="modal-cf-print-status" class="muted" style="margin-top:4px;text-align:center;"></div>
              </div>
            ` : ''}

            <button type="button" class="btn btn-primary btn-full" id="confirm-add-cf">
              ✓ ${editCfEntry ? 'Salvar Alterações do CrossFit' : `Registrar CrossFit em ${dayShort}`}
            </button>
          </div>
        ` : `
          <div class="stack-md">
            <div>
              <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Buscar ou digitar nome do exercício</label>
              <input type="text" id="new-ex-name" class="text-field" placeholder="Digite (ex: Supino, Remada, Flexora)..." autocomplete="off" />
              <div id="new-ex-autocomplete" class="autocomplete-list" style="display:none;"></div>
            </div>
            <div>
              <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Ou selecione direto da ficha</label>
              <select id="new-ex-existing" class="select-field">
                <option value="">✨ Exercício novo ou buscar acima...</option>
                ${(() => {
                  const known = getAllKnownExercises(state);
                  const byGroup = new Map();
                  known.forEach((item) => {
                    if (!byGroup.has(item.groupLabel)) byGroup.set(item.groupLabel, []);
                    byGroup.get(item.groupLabel).push(item);
                  });
                  return Array.from(byGroup.entries())
                    .map(
                      ([grp, items]) => `
                        <optgroup label="${grp}">
                          ${items.map((it) => `<option value="${it.optionKey}">${it.name} (${it.pattern})</option>`).join('')}
                        </optgroup>
                      `
                    )
                    .join('');
                })()}
              </select>
            </div>
            <div class="kpi-grid-3">
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;">Séries</label>
                <input type="number" id="new-ex-sets" class="text-field" value="3" min="1" max="8" />
              </div>
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;">Carga (kg)</label>
                <input type="number" id="new-ex-kg" class="text-field" placeholder="—" min="0" step="0.5" />
              </div>
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;">Reps</label>
                <input type="number" id="new-ex-reps" class="text-field" value="10" min="1" />
              </div>
            </div>
            <div>
              <div class="row-between" style="margin-bottom:4px;">
                <label class="muted" style="font-weight:700;">Padrão de Movimento</label>
                <span id="new-ex-pattern-hint" style="font-size:11px;font-weight:700;color:#1D4ED8;">✨ Direcionado automático</span>
              </div>
              <select id="new-ex-pattern" class="select-field">
                <option value="Empurrar">Empurrar</option>
                <option value="Puxar">Puxar</option>
                <option value="Quadríceps">Quadríceps</option>
                <option value="Posterior">Posterior</option>
                <option value="Core">Core</option>
                <option value="Acessórios">Acessórios</option>
              </select>
            </div>
            ${!existingDraft || existingDraft.type === 'crossfit' || existingDraft.type === 'lpo' ? `
              <div class="info-soft" style="font-size:11.5px;">
                Este exercício abrirá um bloco <strong>Treino Extra • Força</strong> em ${dayShort} sem alterar sua Fila Flutuante.
              </div>
            ` : ''}
            <button type="button" class="btn btn-primary btn-full" id="confirm-add-ex">
              ＋ Adicionar Exercício em ${dayShort}
            </button>
          </div>
        `}
      </div>
    `;

    openSheet(
      editLpoEntry ? `Editar LPO • ${dayShort}` : editCfEntry ? `Editar CrossFit • ${dayShort}` : `＋ Registrar em ${dayShort}`,
      bodyHtml
    );

    modalRootEl.querySelector('#add-mode-cardio').onclick = () => { mode = 'cardio'; mountModal(); };
    modalRootEl.querySelector('#add-mode-crossfit').onclick = () => { mode = 'crossfit'; mountModal(); };
    modalRootEl.querySelector('#add-mode-lpo').onclick = () => { mode = 'lpo'; mountModal(); };
    modalRootEl.querySelector('#add-mode-strength').onclick = () => { mode = 'strength'; mountModal(); };

    if (mode === 'cardio') {
      modalRootEl.querySelectorAll('[data-pick-cardio]').forEach((btn) => {
        btn.onclick = () => {
          selectedCardioType = btn.dataset.pickCardio;
          mountModal();
        };
      });

      modalRootEl.querySelector('#confirm-add-cardio').onclick = async () => {
        const dist = modalRootEl.querySelector('#new-cardio-dist').value.trim();
        const time = modalRootEl.querySelector('#new-cardio-time').value.trim();
        const note = modalRootEl.querySelector('#new-cardio-note').value.trim();

        if (!dist && !time) {
          showToast('Informe pelo menos a distância ou o tempo realizado.');
          return;
        }

        if (!state.dailyCardios) state.dailyCardios = {};
        if (!state.dailyCardios[dayKey]) state.dailyCardios[dayKey] = [];
        state.dailyCardios[dayKey].push({
          id: `cardio_${Date.now()}`,
          type: selectedCardioType,
          distanceKm: dist,
          durationStr: time,
          note,
          done: true
        });

        await persist();
        closeSheet();
        renderMain();
        showToast(`${selectedCardioType} registrado em ${dayShort}!`);
      };
    } else if (mode === 'lpo') {
      const printInput = modalRootEl.querySelector('#modal-lpo-print-input');
      let pendingLpoPrints = [];
      if (printInput) {
        printInput.onchange = () => {
          pendingLpoPrints = Array.from(printInput.files || []);
          const st = modalRootEl.querySelector('#modal-lpo-print-status');
          if (st) {
            st.textContent = pendingLpoPrints.length > 0
              ? `${pendingLpoPrints.length} ${pendingLpoPrints.length === 1 ? 'print selecionado' : 'prints selecionados'}!`
              : '';
          }
        };
      }

      modalRootEl.querySelector('#confirm-add-lpo').onclick = async () => {
        const movId = modalRootEl.querySelector('#new-lpo-mov').value;
        const prObj = lpoPrs.find((p) => p.id === movId);
        const title = prObj ? prObj.name : 'LPO • Complex Técnico';
        const description = modalRootEl.querySelector('#new-lpo-desc').value.trim();
        const weightKg = modalRootEl.querySelector('#new-lpo-kg').value.trim();
        const reps = modalRootEl.querySelector('#new-lpo-reps').value.trim();
        const durationMin = modalRootEl.querySelector('#new-lpo-dur').value.trim();
        const pse = Number(modalRootEl.querySelector('#new-lpo-pse').value || 7);

        if (!description && !weightKg && pendingLpoPrints.length === 0) {
          showToast('Anote o treino de LPO, informe a carga ou anexe um print.');
          return;
        }

        if (pendingLpoPrints.length > 0) {
          for (const pf of pendingLpoPrints) {
            await saveCrossfitPrint(pf);
          }
          userPdfs = await listUserPdfs();
          rebuildPrintThumbUrls();
        }

        let newPrToast = '';
        if (description || weightKg) {
          if (!state.dailyLpos) state.dailyLpos = {};
          if (!state.dailyLpos[dayKey]) state.dailyLpos[dayKey] = [];
          if (!state.lpoArchive) state.lpoArchive = [];
          const todayISO = dayKey.length === 10 ? dayKey : new Date().toISOString().slice(0, 10);

          if (editLpoEntry && editLpoEntry.id) {
            const updated = {
              ...editLpoEntry,
              movementId: movId,
              title,
              description: description || `${title} • ${weightKg} kg`,
              weightKg,
              reps,
              durationMin,
              pse
            };
            const idx = state.dailyLpos[dayKey].findIndex((x) => x.id === editLpoEntry.id);
            if (idx >= 0) state.dailyLpos[dayKey][idx] = updated;
            const aIdx = state.lpoArchive.findIndex((x) => x.id === editLpoEntry.id);
            if (aIdx >= 0) state.lpoArchive[aIdx] = updated;
            const res = registerLpoInExerciseHistory(state, updated);
            if (res.isNewPr) newPrToast = ` 🏆 Novo PR de ${res.label}: ${res.weight} kg!`;
          } else {
            const record = {
              id: `lpo_log_${Date.now()}`,
              date: todayISO,
              cycle: state.athlete.cycle,
              week: state.athlete.week,
              dayKey,
              movementId: movId,
              title,
              description: description || `${title} • ${weightKg} kg × ${reps || 1}`,
              weightKg,
              reps,
              durationMin,
              pse,
              done: true
            };
            state.dailyLpos[dayKey].push(record);
            state.lpoArchive.unshift(record);
            const res = registerLpoInExerciseHistory(state, record);
            if (res.isNewPr) newPrToast = ` 🏆 Novo PR de ${res.label}: ${res.weight} kg!`;
          }
        }

        await persist();
        closeSheet();
        renderMain();
        showToast(`LPO registrado em ${dayShort}!${newPrToast}`, 4000);
      };
    } else if (mode === 'crossfit') {
      const printInput = modalRootEl.querySelector('#modal-cf-print-input');
      let pendingPrintFiles = [];
      if (printInput) {
        printInput.onchange = () => {
          pendingPrintFiles = Array.from(printInput.files || []);
          const st = modalRootEl.querySelector('#modal-cf-print-status');
          if (st) {
            st.textContent = pendingPrintFiles.length > 0
              ? `${pendingPrintFiles.length} ${pendingPrintFiles.length === 1 ? 'print selecionado' : 'prints selecionados'} para subir!`
              : '';
          }
        };
      }

      modalRootEl.querySelector('#confirm-add-cf').onclick = async () => {
        const title = modalRootEl.querySelector('#new-cf-title').value.trim() || 'Treino de CrossFit';
        const description = modalRootEl.querySelector('#new-cf-desc').value.trim();
        const score = modalRootEl.querySelector('#new-cf-score').value.trim();
        const weightKg = modalRootEl.querySelector('#new-cf-kg')?.value?.trim() || '';
        const reps = modalRootEl.querySelector('#new-cf-reps')?.value?.trim() || '';
        const durationMin = modalRootEl.querySelector('#new-cf-dur').value.trim();
        const pse = Number(modalRootEl.querySelector('#new-cf-pse').value || 7);

        if (!description && pendingPrintFiles.length === 0) {
          showToast('Escreva o WOD realizado ou anexe pelo menos um print.');
          return;
        }

        if (pendingPrintFiles.length > 0) {
          for (const pf of pendingPrintFiles) {
            await saveCrossfitPrint(pf);
          }
          userPdfs = await listUserPdfs();
          rebuildPrintThumbUrls();
        }

        if (description) {
          if (!state.dailyCrossfits) state.dailyCrossfits = {};
          if (!state.dailyCrossfits[dayKey]) state.dailyCrossfits[dayKey] = [];
          if (!state.crossfitArchive) state.crossfitArchive = [];

          const todayISO = dayKey.length === 10 ? dayKey : new Date().toISOString().slice(0, 10);

          if (editCfEntry && editCfEntry.id) {
            const updatedRecord = {
              ...editCfEntry,
              title,
              description,
              score,
              weightKg,
              reps,
              durationMin,
              pse
            };
            const idx = state.dailyCrossfits[dayKey].findIndex((c) => c.id === editCfEntry.id);
            if (idx >= 0) state.dailyCrossfits[dayKey][idx] = updatedRecord;
            const archIdx = state.crossfitArchive.findIndex((a) => a.id === editCfEntry.id);
            if (archIdx >= 0) state.crossfitArchive[archIdx] = updatedRecord;
            registerCrossfitInExerciseHistory(state, updatedRecord);
          } else {
            const entryId = `cf_${Date.now()}`;
            const record = {
              id: entryId,
              date: todayISO,
              cycle: state.athlete.cycle,
              week: state.athlete.week,
              dayKey,
              title,
              description,
              score,
              weightKg,
              reps,
              durationMin,
              pse,
              done: true
            };
            state.dailyCrossfits[dayKey].push(record);
            state.crossfitArchive.unshift(record);
            registerCrossfitInExerciseHistory(state, record);
            state.queue.crossfitDoneThisWeek = true;
          }
        }

        await persist();
        closeSheet();
        renderMain();
        showToast(editCfEntry ? 'Treino de CrossFit atualizado!' : `CrossFit salvo em ${dayShort}, Diário e Por Exercício!`);
      };
    } else {
      const knownExercises = getAllKnownExercises(state);
      let pickedExisting = null;
      const existingSel = modalRootEl.querySelector('#new-ex-existing');
      const nameInput = modalRootEl.querySelector('#new-ex-name');
      const autoBox = modalRootEl.querySelector('#new-ex-autocomplete');
      const setsInput = modalRootEl.querySelector('#new-ex-sets');
      const kgInput = modalRootEl.querySelector('#new-ex-kg');
      const repsInput = modalRootEl.querySelector('#new-ex-reps');
      const patternSel = modalRootEl.querySelector('#new-ex-pattern');
      const patternHint = modalRootEl.querySelector('#new-ex-pattern-hint');

      const applyPickedKnown = (item) => {
        pickedExisting = item;
        nameInput.value = item.name;
        if (existingSel) existingSel.value = item.optionKey;
        setsInput.value = item.setsCount || 3;
        repsInput.value = item.targetReps || 10;
        kgInput.value = item.savedWeight !== '' ? item.savedWeight : '';
        patternSel.value = item.pattern;
        if (patternHint) patternHint.textContent = `✓ ${item.pattern} (da ficha)`;
        if (autoBox) autoBox.style.display = 'none';
      };

      if (existingSel) {
        existingSel.onchange = () => {
          const val = existingSel.value;
          const found = knownExercises.find((k) => k.optionKey === val) || null;
          if (found) {
            applyPickedKnown(found);
          } else {
            pickedExisting = null;
            if (patternHint) patternHint.textContent = '✨ Direcionado automático';
          }
        };
      }

      if (nameInput) {
        nameInput.oninput = () => {
          const q = nameInput.value.trim();
          if (pickedExisting && q !== pickedExisting.name) {
            pickedExisting = null;
            if (existingSel) existingSel.value = '';
          }
          const inferred = inferMovementPattern(q);
          patternSel.value = inferred;
          if (patternHint) {
            patternHint.textContent = q ? `✨ Auto: ${inferred}` : '✨ Direcionado automático';
          }

          if (autoBox) {
            if (q.length < 2) {
              autoBox.style.display = 'none';
              autoBox.innerHTML = '';
            } else {
              const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              const nq = norm(q);
              const matches = knownExercises.filter((k) => norm(k.name).includes(nq)).slice(0, 8);
              if (matches.length === 0) {
                autoBox.style.display = 'none';
                autoBox.innerHTML = '';
              } else {
                autoBox.style.display = 'block';
                autoBox.innerHTML = matches
                  .map(
                    (m) => `
                      <button type="button" class="autocomplete-item" data-ac-key="${m.optionKey}">
                        <span>${m.name}</span>
                        <span class="badge badge-slate" style="font-size:10px;padding:2px 6px;">${m.pattern}</span>
                      </button>
                    `
                  )
                  .join('');
                autoBox.querySelectorAll('[data-ac-key]').forEach((b) => {
                  b.onclick = () => {
                    const hit = knownExercises.find((x) => x.optionKey === b.dataset.acKey);
                    if (hit) applyPickedKnown(hit);
                  };
                });
              }
            }
          }
        };
      }

      modalRootEl.querySelector('#confirm-add-ex').onclick = async () => {
        const name = nameInput.value.trim();
        if (!name) {
          showToast('Escolha ou digite o nome do exercício.');
          return;
        }
        const setsCount = Math.max(1, Math.min(8, Number(setsInput.value || 3)));
        const rawKg = kgInput.value.trim();
        const kgVal = rawKg === '' ? '' : Math.max(0, Number(rawKg));
        const reps = Math.max(1, Number(repsInput.value || 10));
        const pattern = patternSel.value;

        const catalogId = pickedExisting ? pickedExisting.id : `custom_${Date.now()}`;
        // ALWAYS generate a unique instance ID so adding an existing exercise NEVER collides with already-checked cards!
        const uniqueInstanceId = `${catalogId}__inst_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
        const unit = pickedExisting && pickedExisting.unit === 'bw' ? 'bw' : (pattern === 'Core' && rawKg === '' ? 'bw' : 'kg');

        const targetDraft = existingDraft && existingDraft.type !== 'crossfit' && existingDraft.type !== 'lpo'
          ? existingDraft
          : getOrCreateWorkoutDraft(state, dayKey, 'EXTRA_STRENGTH');
        if (!targetDraft) return;

        if (!state.exerciseCatalog) state.exerciseCatalog = createDefaultExerciseCatalog();
        if (!state.exerciseCatalog[catalogId]) {
          state.exerciseCatalog[catalogId] = { name, category: 'strength' };
        }

        targetDraft.exercises.push({
          id: uniqueInstanceId,
          catalogId,
          isAddedExtra: true,
          name: pickedExisting ? pickedExisting.variations[0] : name,
          selectedVariationIdx: pickedExisting ? pickedExisting.selectedVariationIdx : 0,
          variations: pickedExisting ? [...pickedExisting.variations] : [name],
          unit,
          dualLoad: false,
          technique: '',
          warmupCount: 0,
          warmupSets: [],
          skipped: false,
          expanded: true,
          pattern,
          compound: true,
          rest: pickedExisting ? pickedExisting.rest : "1'30\"",
          targetReps: reps,
          stepKg: pickedExisting ? pickedExisting.stepKg : 2.5,
          note: pickedExisting ? 'Adicionado da ficha (extra do dia)' : 'Adicionado manualmente',
          sets: Array.from({ length: setsCount }, (_, i) => ({
            id: i + 1,
            weight: kgVal,
            weight2: '',
            reps,
            rir: '2',
            done: false
          }))
        });

        await persist();
        closeSheet();
        renderMain();
        showToast(`${name} (${pattern}) adicionado em ${dayShort}!`);
      };
    }
  };

  mountModal();
}

// ==================== GLOBAL EVENT DELEGATION ====================
document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) {
    if (event.target === modalRootEl) closeSheet();
    return;
  }

  const action = target.dataset.action;

  switch (action) {
    case 'close-modal':
      closeSheet();
      break;

    case 'goto-tab':
      if (target.dataset.tab === 'painel' && state.activeTab !== 'painel') {
        state.previousTab = state.activeTab;
      }
      state.activeTab = target.dataset.tab;
      await persist();
      renderAll();
      mainEl.scrollTop = 0;
      break;

    case 'toggle-painel-lm':
      if (state.activeTab === 'painel') {
        state.activeTab = state.previousTab && state.previousTab !== 'painel' ? state.previousTab : 'hoje';
      } else {
        state.previousTab = state.activeTab || 'hoje';
        state.activeTab = 'painel';
      }
      await persist();
      renderAll();
      mainEl.scrollTop = 0;
      break;

    case 'close-painel-lm':
      state.activeTab = state.previousTab && state.previousTab !== 'painel' ? state.previousTab : 'hoje';
      await persist();
      renderAll();
      mainEl.scrollTop = 0;
      break;

    case 'confirm-reset-cycle':
      openSheet(
        '🔄 Reiniciar Ciclo do Zero',
        `
          <div class="stack-md">
            <div class="info-soft">
              Isso volta o app para <strong>Ciclo 1 • Semana 1/8</strong>, zera o histórico de sessões de teste e reinicia a Fila Flutuante em <strong>UPPER A</strong> — mantendo suas <strong>cargas calibradas</strong>, PDFs do Acervo e chaves do Intervals.icu!
            </div>
            <div class="kpi-grid-2">
              <button type="button" class="btn btn-secondary btn-sm" data-action="close-modal">Cancelar</button>
              <button type="button" class="btn btn-primary btn-sm" id="do-reset-cycle-btn">Confirmar Reset</button>
            </div>
          </div>
        `
      );
      modalRootEl.querySelector('#do-reset-cycle-btn').onclick = async () => {
        state.athlete.cycle = 1;
        state.athlete.week = 1;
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
        state.exerciseCatalog = createDefaultExerciseCatalog();
        state.sessionLogs = [];
        state.dailyCardios = {};
        state.dailyCrossfits = {};
        await persist();
        closeSheet();
        renderAll();
        showToast('Ciclo reiniciado do zero (Ciclo 1 • Sem. 1/8)!');
      };
      break;

    case 'select-day':
      state.selectedDayKey = target.dataset.day;
      state.selectedSlot = 'primary';
      await persist();
      renderMain();
      break;

    case 'select-slot':
      state.selectedSlot = target.dataset.slot || 'primary';
      await persist();
      renderMain();
      break;

    case 'set-evolution-mode':
      state.evolutionViewMode = target.dataset.mode || 'geral';
      await persist();
      renderMain();
      break;

    case 'open-day':
      state.selectedDayKey = target.dataset.day;
      state.selectedSlot = target.dataset.slot || 'primary';
      state.activeTab = 'hoje';
      await persist();
      renderAll();
      mainEl.scrollTop = 0;
      break;

    case 'open-garmin-sheet':
      openGarminSheet();
      break;

    case 'edit-sleep':
      openSleepModal();
      break;

    case 'toggle-quick':
      state.queue.quickMode = !state.queue.quickMode;
      await persist();
      renderMain();
      showToast(state.queue.quickMode ? '⚡ Modo Rápido: focado apenas nos compostos principais.' : 'Modo completo restaurado.');
      break;

    case 'toggle-consolidate':
      state.queue.consolidateMode = !state.queue.consolidateMode;
      await persist();
      renderMain();
      showToast(state.queue.consolidateMode ? '🔄 Modo Consolidação ativo: FULL BODY CONSOLIDADO.' : 'Voltando à divisão normal da Fila Flutuante.');
      break;

    case 'postpone-today': {
      const res = postponeStrengthDay(state, state.selectedDayKey);
      if (res.ok) {
        await persist();
        renderAll();
      }
      showToast(res.message);
      break;
    }

    case 'postpone-day': {
      const res = postponeStrengthDay(state, target.dataset.day);
      if (res.ok) {
        await persist();
        renderAll();
      }
      showToast(res.message);
      break;
    }

    case 'open-swap-cf':
      openSwapCrossfitModal(target.dataset.day);
      break;

    case 'open-reprogram':
      openReprogramModal(target.dataset.day);
      break;

    case 'open-add-exercise':
      openAddExerciseModal(target.dataset.mode || null);
      break;

    case 'move-ex-up':
    case 'move-ex-down': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      if (!draft?.exercises) break;
      const idx = draft.exercises.findIndex((e) => e.id === target.dataset.ex);
      const delta = action === 'move-ex-up' ? -1 : 1;
      const targetIdx = idx + delta;
      if (idx >= 0 && targetIdx >= 0 && targetIdx < draft.exercises.length) {
        const [moved] = draft.exercises.splice(idx, 1);
        draft.exercises.splice(targetIdx, 0, moved);
        await persist();
        renderMain();
      }
      break;
    }

    case 'open-fila-view': {
      state.activeTab = 'fila';
      await persist();
      renderAll();
      break;
    }

    case 'open-garmin-modal': {
      const btn = document.createElement('button');
      btn.dataset.action = 'open-garmin-sheet';
      document.body.appendChild(btn);
      btn.click();
      btn.remove();
      break;
    }

    case 'open-app-guide': {
      const doc = BUILTIN_DOCS[0];
      if (doc) {
        openSheet(
          doc.name,
          `<pre style="white-space:pre-wrap;font-family:inherit;font-size:12.5px;line-height:1.5;color:#1E293B;background:#FFFFFF;padding:14px;border-radius:14px;border:1px solid #E2E8F0;margin:0;">${doc.content}</pre>`
        );
      }
      break;
    }

    case 'open-consolidate-picker': {
      const dayKey = state.selectedDayKey;
      const dayLabel = formatShortDateLabel(dayKey);
      const pairs = [
        { c1: 'TREINO_A', c2: 'TREINO_B', title: 'Treino A + Treino B', sub: 'Costas/Bíceps + Peito/Ombro/Tríceps (Upper Completo)' },
        { c1: 'TREINO_A', c2: 'TREINO_C', title: 'Treino A + Treino C', sub: 'Costas/Bíceps + Pernas Completo' },
        { c1: 'TREINO_B', c2: 'TREINO_C', title: 'Treino B + Treino C', sub: 'Peito/Ombro/Tríceps + Pernas Completo' }
      ];
      const curPair = state.consolidatedPair || ['TREINO_A', 'TREINO_B'];

      openSheet(
        `🔄 Consolidar Treinos (${dayLabel})`,
        `
          <div class="stack-sm">
            <p class="card-sub" style="margin-bottom:4px;">Escolha exatamente quais <strong>2 treinos</strong> deseja fundir hoje:</p>
            ${pairs
              .map((p) => {
                const isCur = state.queue.consolidateMode && curPair[0] === p.c1 && curPair[1] === p.c2;
                return `
                  <button type="button" class="btn ${isCur ? 'btn-soft-cobalt' : 'btn-secondary'} btn-full" style="justify-content:space-between;text-align:left;padding:12px 14px;" data-pick-consolidate="${p.c1}__${p.c2}">
                    <span style="flex:1;line-height:1.3;">
                      <strong style="display:block;font-size:13.5px;color:#0F172A;">${p.title}</strong>
                      <span style="display:block;font-size:11.5px;color:#475569;font-weight:500;">${p.sub}</span>
                    </span>
                    <span style="font-weight:800;color:#1D4ED8;">${isCur ? '✓' : '→'}</span>
                  </button>
                `;
              })
              .join('')}
            ${state.queue.consolidateMode ? `
              <button type="button" class="btn btn-sm btn-secondary btn-full" id="disable-consolidate-btn" style="margin-top:6px;color:#EF4444;">
                ✕ Desativar Consolidação (voltar ao treino normal)
              </button>
            ` : ''}
          </div>
        `
      );

      modalRootEl.querySelectorAll('[data-pick-consolidate]').forEach((btn) => {
        btn.onclick = async () => {
          const [c1, c2] = btn.dataset.pickConsolidate.split('__');
          const tpl = buildConsolidatedFromPair(state, c1, c2, dayKey);
          await persist();
          closeSheet();
          renderAll();
          showToast(`🔄 ${tpl?.name || 'Consolidado'} ativado para ${dayLabel}!`, 3600);
        };
      });

      const offBtn = modalRootEl.querySelector('#disable-consolidate-btn');
      if (offBtn) {
        offBtn.onclick = async () => {
          state.queue.consolidateMode = false;
          await persist();
          closeSheet();
          renderAll();
          showToast('Modo Consolidação desativado.');
        };
      }
      break;
    }

    case 'open-swap-workout': {
      const dayKey = state.selectedDayKey;
      const dayLabel = formatShortDateLabel(dayKey);
      const currentPlan = getDayPlan(state, dayKey);
      const currentCode = currentPlan.primary;
      const isCurrentStrength = STRENGTH_SEQUENCE.includes(currentCode);
      const projected = buildProjectedPlansMap(state, 15);
      const nextUp = findNextUpcomingStrengthDay(state, dayKey);
      const nextUpLabel = nextUp ? formatShortDateLabel(nextUp.iso) : 'próximo dia';
      const options = [
        { code: 'TREINO_A', title: 'TREINO A', sub: 'Costas, Bíceps, Trapézio & Core' },
        { code: 'TREINO_B', title: 'TREINO B', sub: 'Peito, Ombro, Tríceps & Core' },
        { code: 'TREINO_C', title: 'TREINO C', sub: 'Perna Completa, Glúteos & Core' }
      ];

      if (!isCurrentStrength) {
        let anticipateMode = 'move';
        const mountAnticipateSheet = () => {
          openSheet(
            `⏪ Antecipar Treino (${dayLabel})`,
            `
              <div class="stack-md">
                <div class="info-soft" style="font-size:12px;">
                  ${currentCode === 'LPO'
                    ? `<strong>${dayLabel}</strong> tem <strong>LPO Fixo</strong> — ao antecipar a musculação, você mantém as <strong>2 sessões</strong> no dia (Musculação + LPO)!`
                    : `Antecipe a musculação para <strong>${dayLabel}</strong> (ex.: puxar o treino de <strong>${nextUpLabel}</strong>).`}
                </div>
                <div>
                  <label class="muted" style="display:block;margin-bottom:6px;font-weight:700;">O que fazer com ${nextUpLabel}?</label>
                  <div class="slot-switcher">
                    <button type="button" class="slot-btn ${anticipateMode === 'move' ? 'active' : ''}" id="ant-mode-move">
                      🌿 Deixar ${nextUpLabel} livre
                    </button>
                    <button type="button" class="slot-btn ${anticipateMode === 'pull_queue' ? 'active' : ''}" id="ant-mode-pull">
                      ⚡ Seguir fila em ${nextUpLabel}
                    </button>
                  </div>
                </div>
                <div class="stack-sm">
                  <label class="muted" style="display:block;font-weight:700;">Escolha a musculação para antecipar para ${dayLabel}:</label>
                  ${options
                    .map((opt) => {
                      const isNextScheduled = nextUp && nextUp.templateId === opt.code;
                      return `
                        <button type="button" class="btn ${isNextScheduled ? 'btn-soft-cobalt' : 'btn-secondary'} btn-full" style="justify-content:space-between;text-align:left;padding:12px 14px;" data-pick-anticipate="${opt.code}">
                          <span style="flex:1;line-height:1.3;">
                            <strong style="display:block;font-size:13.5px;color:#0F172A;">${opt.title}${isNextScheduled ? ` • Próximo (${nextUpLabel})` : ''}</strong>
                            <span style="display:block;font-size:11.5px;color:#475569;font-weight:500;">${opt.sub}</span>
                            <span style="display:block;font-size:11px;color:#1D4ED8;font-weight:700;margin-top:2px;">
                              ${anticipateMode === 'move' ? `↩ Puxar para ${dayLabel} e deixar o dia original livre` : `↩ Fazer em ${dayLabel} e avançar a Fila Flutuante`}
                            </span>
                          </span>
                          <span style="font-weight:800;color:#1D4ED8;">⏪</span>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `
          );

          modalRootEl.querySelector('#ant-mode-move').onclick = () => { anticipateMode = 'move'; mountAnticipateSheet(); };
          modalRootEl.querySelector('#ant-mode-pull').onclick = () => { anticipateMode = 'pull_queue'; mountAnticipateSheet(); };
          modalRootEl.querySelectorAll('[data-pick-anticipate]').forEach((btn) => {
            btn.onclick = async () => {
              const picked = btn.dataset.pickAnticipate;
              const res = anticipateStrengthToDay(state, dayKey, picked, anticipateMode);
              state.selectedSlot = 'primary';
              await persist();
              closeSheet();
              renderAll();
              showToast(res.message, 4200);
            };
          });
        };

        mountAnticipateSheet();
        break;
      }

      const findSwapTargetLabel = (targetCode) => {
        if (!STRENGTH_SEQUENCE.includes(currentCode) || currentCode === targetCode) return '';
        const dt = new Date(Number(dayKey.slice(0, 4)), Number(dayKey.slice(5, 7)) - 1, Number(dayKey.slice(8, 10)));
        for (let offset = 1; offset <= 14; offset++) {
          const next = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + offset);
          const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
          const p = projected[iso] || state.queue.datePlans?.[iso];
          if (p && p.primary === targetCode && p.status !== 'done') {
            return `${currentCode.replace('_', ' ')} vai para ${formatShortDateLabel(iso)}`;
          }
        }
        return '';
      };

      openSheet(
        `🔀 Trocar / ⏪ Antecipar (${dayLabel})`,
        `
          <div class="stack-sm">
            <p class="card-sub" style="margin-bottom:4px;">
              Escolha qual musculação fazer em <strong>${dayLabel}</strong> — a Fila Flutuante reorganiza os próximos dias automaticamente:
            </p>
            ${options
              .map((opt) => {
                const isCurrent = opt.code === currentCode;
                const swapHint = findSwapTargetLabel(opt.code);
                return `
                  <button type="button" class="btn ${isCurrent ? 'btn-soft-cobalt' : 'btn-secondary'} btn-full" style="justify-content:space-between;text-align:left;padding:12px 14px;" data-pick-swap-workout="${opt.code}" ${isCurrent ? 'disabled' : ''}>
                    <span style="flex:1;line-height:1.3;">
                      <strong style="display:block;font-size:13.5px;color:#0F172A;">${opt.title}${isCurrent ? ' (Atual)' : ''}</strong>
                      <span style="display:block;font-size:11.5px;color:#475569;font-weight:500;">${opt.sub}</span>
                      ${swapHint ? `<span style="display:block;font-size:11px;color:#1D4ED8;font-weight:700;margin-top:2px;">⏪ ${swapHint}</span>` : ''}
                    </span>
                    <span style="font-weight:800;color:#1D4ED8;">${isCurrent ? '✓' : '⏪'}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
      );

      modalRootEl.querySelectorAll('[data-pick-swap-workout]').forEach((btn) => {
        btn.onclick = async () => {
          const picked = btn.dataset.pickSwapWorkout;
          const res = swapDayStrengthWorkout(state, dayKey, picked);
          state.selectedSlot = 'primary';
          await persist();
          closeSheet();
          renderAll();
          showToast(res.message, 4000);
        };
      });
      break;
    }

    case 'toggle-ex-unit':
    case 'open-unit-picker':
    case 'cycle-ex-unit': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (ex) {
        ex.unit = ex.unit === 'bw' ? 'kg' : 'bw';
        buildWarmupSetsForExercise(ex, ex.warmupCount);
        saveExerciseVariationMemory(state, ex);
        await persist();
        renderMain();
        showToast(ex.unit === 'bw' ? 'Unidade: Peso Corporal' : 'Unidade: Quilos (kg)');
      }
      break;
    }

    case 'toggle-ex-timed': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (ex) {
        ex.isTimed = !ex.isTimed;
        ex.sets.forEach((s) => {
          s.rir = ex.isTimed ? '10s' : '2';
        });
        saveExerciseVariationMemory(state, ex);
        await persist();
        renderMain();
        showToast(ex.isTimed ? '⏳ Modo Por Tempo (s) ativado! Use Reserva em segundos (0s = limite).' : 'Modo Repetições (RIR 0–3) restaurado.');
      }
      break;
    }

    case 'toggle-ex-dual': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (ex) {
        ex.dualLoad = !ex.dualLoad;
        saveExerciseVariationMemory(state, ex);
        await persist();
        renderMain();
        showToast(ex.dualLoad ? '⚡ Modo Uni + Bilat ativado (2 campos de peso por série)!' : 'Modo carga única restaurado.');
      }
      break;
    }

    case 'open-technique-picker': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (!ex) break;
      const curTech = ex.technique || '';
      openSheet(
        '🎯 Técnica / Método Especial',
        `
          <div class="stack-md">
            <p class="card-sub">Escolha um método (ex.: <strong>Iso Regressiva 5-4-3-2-1</strong>) ou escreva o seu:</p>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${TECHNIQUE_PRESETS.map(
                (t) => `
                  <button type="button" class="btn btn-sm ${curTech === t ? 'btn-primary' : 'btn-secondary'}" data-pick-tech="${t}">
                    ${t || 'Normal (padrão)'}
                  </button>
                `
              ).join('')}
            </div>
            <div>
              <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Ou digite uma técnica personalizada:</label>
              <input type="text" id="custom-tech-input" class="text-field" placeholder="Ex: 5(5s iso) -> 4(4s) -> 1" value="${curTech}" />
            </div>
            <button type="button" class="btn btn-primary btn-full" id="save-tech-btn">Salvar Técnica</button>
          </div>
        `
      );
      modalRootEl.querySelectorAll('[data-pick-tech]').forEach((b) => {
        b.onclick = () => {
          modalRootEl.querySelector('#custom-tech-input').value = b.dataset.pickTech;
        };
      });
      modalRootEl.querySelector('#save-tech-btn').onclick = async () => {
        ex.technique = modalRootEl.querySelector('#custom-tech-input').value.trim();
        saveExerciseVariationMemory(state, ex);
        await persist();
        closeSheet();
        renderMain();
        showToast(ex.technique ? `🎯 Técnica salva: ${ex.technique}` : 'Técnica removida (modo normal).');
      };
      break;
    }

    case 'toggle-conjugate': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const res = toggleConjugateWithNext(draft, target.dataset.ex);
      await persist();
      renderMain();
      showToast(res.message);
      break;
    }

    case 'delete-added-exercise': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      if (draft?.exercises) {
        const idx = draft.exercises.findIndex((e) => e.id === target.dataset.ex);
        if (idx >= 0) {
          const [rem] = draft.exercises.splice(idx, 1);
          await persist();
          renderMain();
          showToast(`"${rem.name}" removido deste treino.`);
        }
      }
      break;
    }

    case 'pick-weekend-strongbase': {
      const wd = target.dataset.wd;
      const pending = getPendingStrongBaseDays(state, state.selectedDayKey);
      const chosen = pending.find((p) => p.weekday === wd);
      if (!chosen) break;
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId || 'EXTRA_STRENGTH')
        || getOrCreateWorkoutDraft(state, state.selectedDayKey, 'EXTRA_STRENGTH');
      if (draft) {
        draft.warmup = {
          title: `Strong Base • ${chosen.weekday} (${chosen.title})`,
          items: [...chosen.items],
          done: false,
          skipped: false,
          expanded: true,
          weekendPickedWd: chosen.weekday,
          sbId: state.strongBaseActive?.id
        };
        await persist();
        renderMain();
        showToast(`🧘 Strong Base de ${chosen.weekday} carregada para hoje!`);
      }
      break;
    }

    case 'set-evolution-gran': {
      state.evolutionGranularity = target.dataset.gran || 'week';
      await persist();
      renderMain();
      break;
    }

    case 'cal-month-prev': {
      let y = state.calendarYear ?? new Date().getFullYear();
      let m = (state.calendarMonth ?? new Date().getMonth()) - 1;
      if (m < 0) { m = 11; y -= 1; }
      state.calendarYear = y;
      state.calendarMonth = m;
      await persist();
      renderMain();
      break;
    }

    case 'cal-month-next': {
      let y = state.calendarYear ?? new Date().getFullYear();
      let m = (state.calendarMonth ?? new Date().getMonth()) + 1;
      if (m > 11) { m = 0; y += 1; }
      state.calendarYear = y;
      state.calendarMonth = m;
      await persist();
      renderMain();
      break;
    }

    case 'jump-calendar-day': {
      const iso = target.dataset.day;
      if (iso) {
        state.selectedDayKey = iso;
        state.selectedSlot = 'primary';
        state.activeTab = 'hoje';
        await persist();
        renderAll();
      }
      break;
    }

    case 'toggle-cf-archive-item': {
      const id = target.dataset.id;
      if (!state.expandedCfArchiveIds) state.expandedCfArchiveIds = {};
      state.expandedCfArchiveIds[id] = !state.expandedCfArchiveIds[id];
      await persist();
      renderMain();
      break;
    }

    case 'toggle-ex-skip': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (ex) {
        ex.skipped = !ex.skipped;
        if (ex.skipped) {
          ex.expanded = false;
          ex.sets.forEach((s) => { s.done = false; });
        }
        await persist();
        renderMain();
        showToast(ex.skipped ? `"${ex.name}" marcado como Não fiz hoje.` : `"${ex.name}" reativado no treino!`);
      }
      break;
    }

    case 'toggle-warmup-skip': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      if (draft?.warmup) {
        draft.warmup.skipped = !draft.warmup.skipped;
        if (draft.warmup.skipped) {
          draft.warmup.done = false;
          draft.warmup.expanded = false;
        }
        await persist();
        renderMain();
        showToast(draft.warmup.skipped ? 'Mobilidade / Strong Base marcada como Não fiz hoje.' : 'Mobilidade / Strong Base reativada!');
      }
      break;
    }

    case 'set-warmup-count': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (ex) {
        const cnt = Number(target.dataset.count || 0);
        buildWarmupSetsForExercise(ex, cnt);
        saveExerciseVariationMemory(state, ex);
        await persist();
        renderMain();
      }
      break;
    }

    case 'recalc-warmups': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (ex) {
        buildWarmupSetsForExercise(ex, ex.warmupCount);
        await persist();
        renderMain();
        showToast('Aquecimentos recalculados com base na 1ª série válida!');
      }
      break;
    }

    case 'toggle-ex-expand': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (ex) {
        ex.expanded = !ex.expanded;
        await persist();
        renderMain();
      }
      break;
    }

    case 'toggle-all-ex-expand': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      if (draft?.exercises?.length) {
        const anyOpen = draft.exercises.some((e) => e.expanded);
        draft.exercises.forEach((e) => {
          e.expanded = !anyOpen;
        });
        await persist();
        renderMain();
      }
      break;
    }

    case 'toggle-warmup-set': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      const ws = ex?.warmupSets?.[Number(target.dataset.wset)];
      if (ws) {
        ws.done = !ws.done;
        await persist();
        renderMain();
      }
      break;
    }

    case 'toggle-warmup-expand': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      if (draft?.warmup) {
        draft.warmup.expanded = !draft.warmup.expanded;
        await persist();
        renderMain();
      }
      break;
    }

    case 'toggle-warmup-done': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      if (draft?.warmup) {
        draft.warmup.done = !draft.warmup.done;
        if (draft.warmup.done) draft.warmup.skipped = false;
        await persist();
        renderMain();
        if (draft.warmup.done) showToast('Aquecimento & mobilidade concluídos! 🔥');
      }
      break;
    }

    case 'open-variation-picker': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (!ex) break;
      if (!Array.isArray(ex.variations) || ex.variations.length === 0) ex.variations = [ex.name];

      const mountVarSheet = () => {
        const curIdx = Number(ex.selectedVariationIdx || 0);
        openSheet(
          'Variações & Nome do Exercício',
          `
            <div class="stack-sm">
              <p class="card-sub" style="margin-bottom:4px;">Escolha a variação, toque em <strong>✏️</strong> para consertar o nome ou adicione uma nova variação abaixo:</p>
              ${ex.variations
                .map(
                  (vName, idx) => `
                    <div style="display:flex;gap:5px;align-items:stretch;">
                      <button
                        type="button"
                        class="btn ${idx === curIdx ? 'btn-soft-cobalt' : 'btn-secondary'}"
                        style="flex:1;justify-content:space-between;text-align:left;padding:10px 12px;"
                        data-pick-var-idx="${idx}"
                      >
                        <span style="flex:1;line-height:1.3;">
                          <strong style="display:block;font-size:10.5px;text-transform:uppercase;color:${idx === curIdx ? '#1D4ED8' : '#64748B'};">
                            ${idx === 0 ? 'Principal' : `Variação ${idx}`}
                          </strong>
                          <span style="font-size:13px;color:#0F172A;">${vName}</span>
                        </span>
                        <span style="font-weight:800;color:#1D4ED8;">${idx === curIdx ? '✓' : ''}</span>
                      </button>
                      <button type="button" class="btn btn-sm btn-secondary" style="padding:0 10px;" data-rename-var-idx="${idx}" title="Consertar / renomear">✏️</button>
                      ${ex.variations.length > 1 ? `
                        <button type="button" class="btn btn-sm btn-secondary" style="padding:0 10px;color:#EF4444;" data-delete-var-idx="${idx}" title="Excluir variação">🗑️</button>
                      ` : ''}
                    </div>
                  `
                )
                .join('')}

              <div class="divider" style="margin:8px 0;"></div>
              <div>
                <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">＋ Incluir nova variação (peso independente)</label>
                <div style="display:flex;gap:6px;">
                  <input type="text" id="add-new-var-input" class="text-field" placeholder="Ex: Supino Inclinado Máquina Articulada" style="flex:1;" />
                  <button type="button" class="btn btn-sm btn-primary" id="add-new-var-btn">＋</button>
                </div>
              </div>
            </div>
          `
        );

        modalRootEl.querySelectorAll('[data-pick-var-idx]').forEach((btn) => {
          btn.onclick = async () => {
            const picked = Number(btn.dataset.pickVarIdx);
            switchExerciseVariation(state, ex, picked);
            await persist();
            closeSheet();
            renderMain();
            const hasWeight = ex.sets.some((s) => s.weight !== '' && Number(s.weight) > 0);
            showToast(
              `${picked === 0 ? 'Principal' : `Variação ${picked}`}: ${ex.variations[picked]}${hasWeight ? '' : ' (sem carga ainda — digite seu peso)'}`,
              3600
            );
          };
        });

        modalRootEl.querySelectorAll('[data-rename-var-idx]').forEach((btn) => {
          btn.onclick = async () => {
            const idx = Number(btn.dataset.renameVarIdx);
            const updated = window.prompt('Consertar / renomear variação:', ex.variations[idx]);
            if (updated && updated.trim()) {
              renameExerciseVariation(state, ex, idx, updated.trim());
              await persist();
              renderMain();
              mountVarSheet();
              showToast(`Nome atualizado para "${updated.trim()}"!`);
            }
          };
        });

        modalRootEl.querySelectorAll('[data-delete-var-idx]').forEach((btn) => {
          btn.onclick = async () => {
            const idx = Number(btn.dataset.deleteVarIdx);
            const vName = ex.variations[idx];
            if (!window.confirm(`Excluir a variação "${vName}"?`)) return;
            const res = deleteExerciseVariation(state, ex, idx);
            if (res.ok) {
              await persist();
              renderMain();
              mountVarSheet();
            }
            showToast(res.message);
          };
        });

        modalRootEl.querySelector('#add-new-var-btn').onclick = async () => {
          const inp = modalRootEl.querySelector('#add-new-var-input');
          const val = inp?.value?.trim();
          if (!val) {
            showToast('Digite o nome da nova variação.');
            return;
          }
          const newIdx = addExerciseVariation(state, ex, val);
          if (newIdx >= 0) {
            switchExerciseVariation(state, ex, newIdx);
            await persist();
            closeSheet();
            renderMain();
            showToast(`Nova variação "${val}" criada e selecionada!`);
          }
        };
      };

      mountVarSheet();
      break;
    }

    case 'edit-rest': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (!ex) break;
      openSheet(
        '⏱ Descanso de Referência',
        `
          <div class="stack-md">
            <p class="card-sub">Apenas referência visual (sem cronômetros disparando na tela).</p>
            <input type="text" id="rest-ref-input" class="text-field" value="${ex.rest || "1'30\""}" />
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${["1'00\"", "1'15\"", "1'30\"", "1'45\"", "2'00\"", "2'30\""]
                .map((r) => `<button type="button" class="btn btn-sm btn-secondary" data-pick-rest="${r}">${r}</button>`)
                .join('')}
            </div>
            <button type="button" class="btn btn-primary btn-full" id="save-rest-btn">Salvar Referência</button>
          </div>
        `
      );
      modalRootEl.querySelectorAll('[data-pick-rest]').forEach((b) => {
        b.onclick = () => {
          modalRootEl.querySelector('#rest-ref-input').value = b.dataset.pickRest;
        };
      });
      modalRootEl.querySelector('#save-rest-btn').onclick = async () => {
        ex.rest = modalRootEl.querySelector('#rest-ref-input').value.trim() || "1'30\"";
        await persist();
        closeSheet();
        renderMain();
      };
      break;
    }

    case 'set-rir': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      const set = ex?.sets[Number(target.dataset.set)];
      if (set) {
        set.rir = target.dataset.rir;
        await persist();
        renderMain();
      }
      break;
    }

    case 'toggle-set': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      const set = ex?.sets[Number(target.dataset.set)];
      if (set) {
        set.done = !set.done;
        await persist();
        renderMain();
      }
      break;
    }

    case 'add-set': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (ex && ex.sets.length < 10) {
        const last = ex.sets[ex.sets.length - 1] || { weight: 0, reps: 10, rir: '2' };
        ex.sets.push({ ...last, id: ex.sets.length + 1, done: false });
        await persist();
        renderMain();
      }
      break;
    }

    case 'remove-set': {
      const resolved = resolveDayWorkout(state, state.selectedDayKey);
      const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
      const ex = draft?.exercises.find((e) => e.id === target.dataset.ex);
      if (ex && ex.sets.length > 1) {
        ex.sets.pop();
        await persist();
        renderMain();
      }
      break;
    }

    case 'toggle-daily-cardio': {
      const list = state.dailyCardios?.[target.dataset.day] || [];
      const item = list.find((c) => c.id === target.dataset.id);
      if (item) {
        item.done = !item.done;
        await persist();
        renderMain();
      }
      break;
    }

    case 'remove-daily-cardio': {
      const day = target.dataset.day;
      if (state.dailyCardios?.[day]) {
        state.dailyCardios[day] = state.dailyCardios[day].filter((c) => c.id !== target.dataset.id);
        await persist();
        renderMain();
        showToast('Registro de cardio removido.');
      }
      break;
    }

    case 'toggle-daily-cf': {
      const list = state.dailyCrossfits?.[target.dataset.day] || [];
      const item = list.find((c) => c.id === target.dataset.id);
      if (item) {
        item.done = !item.done;
        await persist();
        renderMain();
      }
      break;
    }

    case 'edit-daily-cf': {
      const list = state.dailyCrossfits?.[target.dataset.day] || [];
      const item = list.find((c) => c.id === target.dataset.id);
      if (item) {
        openAddExerciseModal('crossfit', item);
      }
      break;
    }

    case 'select-lpo-pr':
      state.selectedLpoPrId = target.dataset.id;
      await persist();
      renderMain();
      break;

    case 'edit-lpo-pr':
      openEditLpoPrModal(target.dataset.id);
      break;

    case 'add-lpo-pr':
      openEditLpoPrModal(null);
      break;

    case 'toggle-daily-lpo': {
      const list = state.dailyLpos?.[target.dataset.day] || [];
      const item = list.find((c) => c.id === target.dataset.id);
      if (item) {
        item.done = !item.done;
        await persist();
        renderMain();
      }
      break;
    }

    case 'edit-daily-lpo': {
      const list = state.dailyLpos?.[target.dataset.day] || [];
      const item = list.find((c) => c.id === target.dataset.id);
      if (item) openAddExerciseModal('lpo', null, item);
      break;
    }

    case 'remove-daily-lpo': {
      const day = target.dataset.day;
      if (state.dailyLpos?.[day]) {
        state.dailyLpos[day] = state.dailyLpos[day].filter((c) => c.id !== target.dataset.id);
        await persist();
        renderMain();
        showToast('Registro de LPO removido.');
      }
      break;
    }

    case 'remove-daily-cf': {
      const day = target.dataset.day;
      if (state.dailyCrossfits?.[day]) {
        state.dailyCrossfits[day] = state.dailyCrossfits[day].filter((c) => c.id !== target.dataset.id);
        await persist();
        renderMain();
        showToast('Registro de CrossFit removido.');
      }
      break;
    }

    case 'open-checkout':
      openCheckoutModal();
      break;

    case 'step-week-next':
    case 'advance-week': {
      const nextWeek = state.athlete.week < state.athlete.totalWeeks ? state.athlete.week + 1 : 1;
      if (nextWeek === 1) state.athlete.cycle += 1;
      switchToCycleWeek(state, nextWeek, { isNewWeekRollover: false });
      await persist();
      renderAll();
      showToast(`Semana ${state.athlete.week}/${state.athlete.totalWeeks} aberta!`);
      break;
    }

    case 'step-week-prev': {
      if (state.athlete.week > 1) {
        switchToCycleWeek(state, state.athlete.week - 1, { isNewWeekRollover: false });
        await persist();
        renderAll();
        showToast(`Voltou para Semana ${state.athlete.week}/${state.athlete.totalWeeks}.`);
      }
      break;
    }

    case 'jump-week-1': {
      switchToCycleWeek(state, 1, { isNewWeekRollover: false });
      await persist();
      renderAll();
      showToast('Voltou para a Semana 1/8!');
      break;
    }

    case 'set-travel-style':
      state.travelMode.style = target.dataset.style;
      await persist();
      renderAll();
      showToast(state.travelMode.style === 'hotel' ? 'Treino adaptado: Com Academia de Hotel.' : 'Treino adaptado: Sem Academia (Calistenia).');
      break;

    case 'export-backup':
      downloadBackupFile(state);
      await persist();
      renderMain();
      showToast('Backup (.json) exportado com sucesso!');
      break;

    case 'save-cloud-email': {
      const email = document.getElementById('cloud-email-input')?.value?.trim() || '';
      state.backup.cloudEmail = email;
      state.backup.cloudReady = !!email;
      await persist();
      showToast(email ? `E-mail ${email} salvo para futura sincronização em nuvem.` : 'E-mail limpo.');
      break;
    }

    case 'view-builtin-doc': {
      const doc = BUILTIN_DOCS.find((d) => d.id === target.dataset.id);
      if (doc) {
        openSheet(
          doc.name,
          `<pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;line-height:1.55;color:#1E293B;background:#FFFFFF;padding:14px;border-radius:14px;border:1px solid #E2E8F0;margin:0;">${doc.content}</pre>`
        );
      }
      break;
    }

    case 'view-user-pdf': {
      const pdf = userPdfs.find((p) => p.id === target.dataset.id);
      if (pdf && pdf.buffer) {
        const blob = new Blob([pdf.buffer], { type: pdf.mimeType || 'application/pdf' });
        const url = URL.createObjectURL(blob);
        openSheet(
          pdf.name,
          `
            <div class="stack-sm">
              <iframe src="${url}" style="width:100%;height:62vh;border:1px solid #CBD5E1;border-radius:12px;background:#FFFFFF;"></iframe>
              <a href="${url}" target="_blank" rel="noopener" class="btn btn-primary btn-full" style="text-decoration:none;">Abrir PDF em Tela Cheia</a>
            </div>
          `
        );
      }
      break;
    }

    case 'view-cf-print': {
      const print = userPdfs.find((p) => p.id === target.dataset.id);
      const url = printThumbUrls[target.dataset.id];
      if (print && url) {
        openSheet(
          print.name || 'Print CrossFit',
          `
            <div class="stack-sm">
              <img src="${url}" alt="${print.name}" style="width:100%;height:auto;border-radius:12px;border:1px solid #CBD5E1;display:block;" />
              <a href="${url}" target="_blank" rel="noopener" class="btn btn-primary btn-full" style="text-decoration:none;">Abrir Imagem em Tela Cheia</a>
            </div>
          `
        );
      }
      break;
    }

    case 'clear-cf-prints': {
      const removed = await clearWeeklyCrossfitPrints();
      userPdfs = await listUserPdfs();
      rebuildPrintThumbUrls();
      renderMain();
      showToast(`${removed} ${removed === 1 ? 'print apagado' : 'prints apagados'} — seu Diário de CrossFit continua salvo!`);
      break;
    }

    case 'delete-archive-cf': {
      const id = target.dataset.id;
      state.crossfitArchive = (state.crossfitArchive || []).filter((a) => a.id !== id);
      await persist();
      renderMain();
      showToast('Registro removido do Diário de CrossFit.');
      break;
    }

    case 'generate-cf-pdf': {
      const archive = state.crossfitArchive || [];
      const pdfBuffer = generateCrossfitArchivePdf(archive, {
        cycle: state.athlete.cycle,
        athleteName: state.athlete.initials || 'LM'
      });
      const fileName = `Diario-CrossFit-Ciclo-${state.athlete.cycle}.pdf`;
      const fixedId = `pdf_cf_cycle_${state.athlete.cycle}`;
      await saveGeneratedPdfBuffer(fileName, pdfBuffer, 'Planilha CrossFit (Gerada)', fixedId);
      userPdfs = await listUserPdfs();
      rebuildPrintThumbUrls();
      renderMain();

      const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      openSheet(
        fileName,
        `
          <div class="stack-sm">
            <div class="info-soft" style="font-size:12px;">
              Planilha PDF gerada e salva em <strong>Planilhas & PDFs</strong>! Agora você pode limpar os prints antigos sem perder nenhum histórico.
            </div>
            <iframe src="${url}" style="width:100%;height:56vh;border:1px solid #CBD5E1;border-radius:12px;background:#FFFFFF;"></iframe>
            <a href="${url}" download="${fileName}" class="btn btn-primary btn-full" style="text-decoration:none;">⬇ Baixar / Salvar PDF no iPhone</a>
          </div>
        `
      );
      showToast(`PDF "${fileName}" gerado e salvo no Acervo!`);
      break;
    }

    case 'delete-user-pdf':
      await deleteUserPdf(target.dataset.id);
      userPdfs = await listUserPdfs();
      rebuildPrintThumbUrls();
      renderMain();
      showToast('Arquivo removido do Acervo.');
      break;

    case 'save-gemini-key': {
      const keyVal = (document.getElementById('gemini-api-key')?.value || '').replace(/\s+/g, '');
      state.integrations.geminiApiKey = keyVal;
      state.integrations.geminiStatus = keyVal ? 'Chave salva • Toque em "Testar Chave IA"' : '';
      await persist();
      renderMain();
      showToast(keyVal ? 'Chave Google Gemini salva localmente!' : 'Chave Gemini removida.');
      break;
    }

    case 'test-gemini-key': {
      const keyVal = (document.getElementById('gemini-api-key')?.value || state.integrations.geminiApiKey || '').replace(/\s+/g, '');
      state.integrations.geminiApiKey = keyVal;
      try {
        showToast('🧪 Testando conexão com Google Gemini...', 2000);
        const res = await testGeminiApiKey(keyVal);
        state.integrations.geminiStatus = `✅ Conectada (${res.endpointLabel})`;
        await persist();
        renderMain();
        showToast('✅ Chave Gemini funcionando perfeitamente!', 3800);
      } catch (err) {
        state.integrations.geminiStatus = `❌ ${err.message}`;
        await persist();
        renderMain();
        showToast(err.message, 5000);
      }
      break;
    }

    case 'ai-read-prints': {
      const prints = userPdfs.filter((p) => p.kind === 'cf_print');
      if (prints.length === 0) {
        showToast('Suba primeiro os prints no Quadro da Semana.');
        break;
      }
      try {
        showToast('✨ Lendo prints com Gemini IA e transcrevendo nos dias...', 4500);
        const workouts = await transcribeWodPrintsWithGemini(state.integrations.geminiApiKey, prints);
        const saved = saveTranscribedWodsToCalendar(state, workouts);
        await persist();
        renderAll();
        showToast(`✨ ${saved} ${saved === 1 ? 'treino transcrito' : 'treinos transcritos'} automaticamente nos dias da semana!`, 4500);
      } catch (err) {
        showToast(err.message || 'Erro ao ler prints com IA.', 4500);
      }
      break;
    }

    case 'ai-read-strongbase': {
      const pdf = userPdfs.find((p) => p.id === target.dataset.id);
      if (!pdf) break;
      try {
        showToast('✨ Lendo planilha Strong Base dia por dia com Gemini IA...', 4500);
        const parsed = await parseStrongBasePdfWithGemini(state.integrations.geminiApiKey, pdf);
        const saved = applyStrongBaseProtocol(state, parsed, pdf.name);
        const daysList = Object.keys(saved.byDay || {});
        await persist();
        renderAll();
        showToast(
          daysList.length > 0
            ? `✨ ${saved.label} lida por dia (${daysList.join(', ')}) e ativada na tela Hoje!`
            : `✨ ${saved.label} salva no banco Strong Base e ativada na tela Hoje!`,
          4800
        );
      } catch (err) {
        showToast(err.message || 'Erro ao ler Strong Base com IA.', 4500);
      }
      break;
    }

    case 'activate-strongbase': {
      const sb = (state.strongBaseArchive || []).find((x) => x.id === target.dataset.id);
      if (sb) {
        state.strongBaseActive = sb;
        refreshDraftsWithStrongBase(state);
        await persist();
        renderMain();
        showToast(`Protocolo "${sb.label}" ativado nos dias da semana!`);
      }
      break;
    }

    case 'remove-board-wod': {
      const day = target.dataset.day;
      if (state.weeklyBoxBoard?.[day]) {
        state.weeklyBoxBoard[day] = state.weeklyBoxBoard[day].filter((b) => b.id !== target.dataset.id);
        await persist();
        renderMain();
      }
      break;
    }

    case 'log-board-wod': {
      const day = target.dataset.day;
      const item = (state.weeklyBoxBoard?.[day] || []).find((b) => b.id === target.dataset.id);
      if (item) {
        if (item.modality === 'lpo') {
          openAddExerciseModal('lpo', null, {
            id: null,
            movementId: state.selectedLpoPrId || 'lpo_snatch',
            title: item.title,
            description: item.description,
            weightKg: '',
            reps: '2',
            durationMin: '60',
            pse: 7
          });
        } else {
          openAddExerciseModal('crossfit', {
            id: null,
            title: item.title,
            description: item.description,
            score: '',
            weightKg: '',
            reps: '',
            durationMin: '45',
            pse: 7
          });
        }
      }
      break;
    }

    case 'save-intervals': {
      const idVal = document.getElementById('intervals-athlete-id')?.value?.trim() || '';
      const keyVal = document.getElementById('intervals-api-key')?.value?.trim() || '';
      state.integrations.intervalsAthleteId = idVal;
      state.integrations.intervalsApiKey = keyVal;
      state.integrations.lastSyncStatus = idVal && keyVal ? 'Chaves salvas • Pronto para sincronizar' : 'Aguardando configuração';
      await persist();
      renderMain();
      showToast('Credenciais Intervals.icu salvas localmente.');
      break;
    }

    case 'sync-intervals': {
      const idVal = document.getElementById('intervals-athlete-id')?.value?.trim() || state.integrations.intervalsAthleteId;
      const keyVal = document.getElementById('intervals-api-key')?.value?.trim() || state.integrations.intervalsApiKey;
      state.integrations.intervalsAthleteId = idVal;
      state.integrations.intervalsApiKey = keyVal;
      try {
        showToast('Sincronizando com Intervals.icu (Garmin)...', 2000);
        await syncWithIntervalsIcu(state);
        await persist();
        renderAll();
        showToast('Sincronizado com sucesso! Sono e duração atualizados.');
      } catch (err) {
        state.integrations.lastSyncStatus = err.message;
        await persist();
        renderMain();
        showToast(err.message, 4200);
      }
      break;
    }
  }
});

// Input & Change handlers (numeric loads, reps, selects, toggles, file uploads)
document.addEventListener('input', async (event) => {
  const el = event.target;

  // Warm-up set weight / reps edits
  if (el.dataset && (el.dataset.warmupField === 'weight' || el.dataset.warmupField === 'reps')) {
    const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
    const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
    const ex = draft?.exercises.find((e) => e.id === el.dataset.ex);
    const ws = ex?.warmupSets?.[Number(el.dataset.wset)];
    if (ws) {
      ws[el.dataset.warmupField] = Number(el.value || 0);
      await persist();
    }
    return;
  }

  // Exercise set weight / weight2 (Uni+Bilat) / reps edits
  if (el.dataset && (el.dataset.field === 'weight' || el.dataset.field === 'weight2' || el.dataset.field === 'reps')) {
    const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
    const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
    const ex = draft?.exercises.find((e) => e.id === el.dataset.ex);
    const setIdx = Number(el.dataset.set);
    const set = ex?.sets[setIdx];
    if (set) {
      if (el.dataset.field === 'weight') {
        const raw = el.value.trim();
        set.weight = raw === '' ? '' : Number(raw);
        if (setIdx === 0 && raw !== '' && Number(raw) > 0 && ex.warmupSets?.length > 0) {
          const allWarmupsBlank = ex.warmupSets.every((w) => w.weight === '' || w.weight === 0);
          if (allWarmupsBlank) {
            buildWarmupSetsForExercise(ex, ex.warmupCount);
            ex.warmupSets.forEach((ws, wi) => {
              const wInput = document.querySelector(`input[data-warmup-field="weight"][data-ex="${ex.id}"][data-wset="${wi}"]`);
              if (wInput) wInput.value = ws.weight;
            });
          }
        }
        saveExerciseVariationMemory(state, ex);
      } else if (el.dataset.field === 'weight2') {
        const raw = el.value.trim();
        set.weight2 = raw === '' ? '' : Number(raw);
        saveExerciseVariationMemory(state, ex);
      } else {
        set.reps = Number(el.value || 0);
      }
      await persist();
    }
    return;
  }

  // Live search inside CrossFit Permanent Archive
  if (el.id === 'cf-archive-search') {
    state.crossfitSearchQuery = el.value;
    const cursorPos = el.selectionStart;
    renderMain();
    const restored = document.getElementById('cf-archive-search');
    if (restored) {
      restored.focus();
      try { restored.setSelectionRange(cursorPos, cursorPos); } catch (_) {}
    }
    return;
  }

  // Cardio fields
  if (el.dataset && el.dataset.cardioField) {
    state.cardio[el.dataset.cardioField] = el.value;
    await persist();
  }
});

document.addEventListener('change', async (event) => {
  const el = event.target;

  // Evolution exercise dropdown
  if (el.id === 'evolution-exercise-select') {
    state.selectedEvolutionExercise = el.value;
    await persist();
    renderMain();
    return;
  }

  // Travel Mode iOS Toggle
  if (el.id === 'travel-mode-toggle') {
    if (el.checked) {
      activateTravelMode(state, state.travelMode.style || 'hotel');
      await persist();
      renderAll();
      showToast('✈️ Modo Viagem ativado! Fila Flutuante e PRs congelados.');
    } else {
      openTravelDeactivateModal();
    }
    return;
  }

  // Restore Backup (.json)
  if (el.id === 'restore-backup-input' && el.files?.[0]) {
    try {
      const restored = await parseBackupFile(el.files[0]);
      state = restored;
      await persist();
      renderAll();
      showToast('Backup (.json) restaurado com sucesso!');
    } catch (err) {
      showToast(err.message || 'Erro ao restaurar arquivo JSON.', 4000);
    }
    el.value = '';
    return;
  }

  // Upload compressed CrossFit Prints (images) to IndexedDB Acervo
  if (el.id === 'cf-print-upload-input' && el.files?.length > 0) {
    try {
      const files = Array.from(el.files);
      showToast(`Comprimindo ${files.length} ${files.length === 1 ? 'print' : 'prints'}...`, 1800);
      for (const f of files) {
        await saveCrossfitPrint(f);
      }
      userPdfs = await listUserPdfs();
      rebuildPrintThumbUrls();
      renderMain();
      showToast(`${files.length} ${files.length === 1 ? 'print salvo' : 'prints salvos'} (comprimidos) no Acervo!`);
    } catch (err) {
      showToast('Não foi possível salvar o print selecionado.', 3500);
    }
    el.value = '';
    return;
  }

  // Upload PDF to IndexedDB Acervo (supports both top button and section button)
  if ((el.id === 'pdf-upload-input' || el.id === 'pdf-upload-input-2') && el.files?.[0]) {
    try {
      const file = el.files[0];
      await saveUserPdf(file, 'Planilha / PDF');
      userPdfs = await listUserPdfs();
      rebuildPrintThumbUrls();
      renderMain();
      showToast(`PDF "${file.name}" salvo offline no Acervo!`);
    } catch (err) {
      showToast('Não foi possível salvar o PDF.', 3500);
    }
    el.value = '';
  }
});

// ==================== iOS-NATIVE TOUCH & MOUSE DRAG-AND-DROP EXERCISE REORDER ====================
function initExerciseDragReorder() {
  let draggingId = null;
  let draggedCard = null;
  let dropTargetId = null;
  let dropPosition = 'after';
  let startY = 0;

  const clearIndicators = () => {
    if (draggedCard) {
      draggedCard.style.transform = '';
      draggedCard.style.zIndex = '';
    }
    document.querySelectorAll('.exercise-card.is-dragging, .exercise-card.drop-before, .exercise-card.drop-after').forEach((el) => {
      el.classList.remove('is-dragging', 'drop-before', 'drop-after');
    });
    if (mainEl) mainEl.style.overflowY = '';
  };

  const beginDrag = (handle, clientY) => {
    const card = handle.closest('.exercise-card[data-exercise-id]');
    if (!card) return false;
    draggingId = handle.dataset.dragHandle;
    draggedCard = card;
    dropTargetId = null;
    startY = clientY;
    card.classList.add('is-dragging');
    card.style.zIndex = '25';
    if (mainEl) mainEl.style.overflowY = 'hidden';
    return true;
  };

  const updateDrag = (clientY) => {
    if (!draggingId || !draggedCard) return;
    const dy = clientY - startY;
    draggedCard.style.transform = `translate3d(0, ${dy}px, 0) scale(1.02)`;

    const cards = Array.from(document.querySelectorAll('.exercise-card[data-exercise-id]'));
    cards.forEach((el) => el.classList.remove('drop-before', 'drop-after'));

    let bestCard = null;
    let bestPos = 'after';
    for (const c of cards) {
      const cid = c.dataset.exerciseId;
      if (cid === draggingId) continue;
      const rect = c.getBoundingClientRect();
      if (clientY >= rect.top - 14 && clientY <= rect.bottom + 14) {
        bestCard = c;
        bestPos = clientY < rect.top + rect.height / 2 ? 'before' : 'after';
        break;
      }
    }

    if (bestCard) {
      dropTargetId = bestCard.dataset.exerciseId;
      dropPosition = bestPos;
      bestCard.classList.add(bestPos === 'before' ? 'drop-before' : 'drop-after');
    } else {
      dropTargetId = null;
    }

    // Gentle auto-scroll near top/bottom edges of viewport while dragging
    if (mainEl) {
      const mainRect = mainEl.getBoundingClientRect();
      if (clientY < mainRect.top + 60) {
        mainEl.style.overflowY = 'auto';
        mainEl.scrollTop -= 12;
        mainEl.style.overflowY = 'hidden';
      } else if (clientY > mainRect.bottom - 70) {
        mainEl.style.overflowY = 'auto';
        mainEl.scrollTop += 12;
        mainEl.style.overflowY = 'hidden';
      }
    }
  };

  const finishDrag = async () => {
    if (!draggingId) return;
    const fromId = draggingId;
    const toId = dropTargetId;
    const pos = dropPosition;
    clearIndicators();
    draggingId = null;
    draggedCard = null;
    dropTargetId = null;

    if (!toId || fromId === toId) return;
    const resolved = resolveDayWorkout(state, state.selectedDayKey, state.selectedSlot);
    const draft = getOrCreateWorkoutDraft(state, state.selectedDayKey, resolved.templateId);
    if (!draft?.exercises) return;

    const fromIdx = draft.exercises.findIndex((x) => x.id === fromId);
    if (fromIdx < 0) return;
    const [moved] = draft.exercises.splice(fromIdx, 1);
    const toIdx = draft.exercises.findIndex((x) => x.id === toId);
    if (toIdx < 0) {
      draft.exercises.splice(fromIdx, 0, moved);
      return;
    }
    const insertIdx = pos === 'before' ? toIdx : toIdx + 1;
    draft.exercises.splice(insertIdx, 0, moved);
    await persist();
    renderMain();
    showToast('Ordem dos exercícios atualizada!');
  };

  // Native iOS Touch Events (passive: false so Safari NEVER steals drag for scrolling!)
  document.addEventListener('touchstart', (e) => {
    const handle = e.target.closest('[data-drag-handle]');
    if (!handle || !e.touches?.[0]) return;
    if (beginDrag(handle, e.touches[0].clientY)) {
      e.preventDefault();
    }
  }, { passive: false });

  document.addEventListener('touchmove', (e) => {
    if (!draggingId || !e.touches?.[0]) return;
    e.preventDefault();
    updateDrag(e.touches[0].clientY);
  }, { passive: false });

  document.addEventListener('touchend', finishDrag);
  document.addEventListener('touchcancel', finishDrag);

  // Desktop Mouse Events
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const handle = e.target.closest('[data-drag-handle]');
    if (!handle) return;
    if (beginDrag(handle, e.clientY)) {
      e.preventDefault();
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (!draggingId) return;
    e.preventDefault();
    updateDrag(e.clientY);
  });

  document.addEventListener('mouseup', finishDrag);
}

// ==================== BOOTSTRAP ====================
function startLiveClock() {
  setInterval(() => {
    const clockEl = document.getElementById('live-clock-text');
    if (clockEl) {
      clockEl.textContent = formatLiveDateTime(new Date());
    }
  }, 15000);

  document.addEventListener('visibilitychange', async () => {
    if (!document.hidden && state) {
      syncCalendarAndMigrate(state, new Date());
      await persist();
      renderAll();
    }
  });
}

async function init() {
  const loaded = await loadAppState();
  state = loaded || createInitialState();
  syncCalendarAndMigrate(state, new Date());
  await saveAppState(state);
  // Automatically purge weekly prints older than 8 days (never touches PDFs or Diaries!)
  const purgedCount = await purgeExpiredWeeklyPrints(8);
  userPdfs = await listUserPdfs();
  rebuildPrintThumbUrls();
  renderAll();
  startLiveClock();
  initExerciseDragReorder();

  // Auto-sync Garmin silently on startup if connected and last sync was > 30 minutes ago!
  if (state.integrations?.intervalsAthleteId && state.integrations?.intervalsApiKey) {
    const lastMs = state.integrations.lastSyncAt ? new Date(state.integrations.lastSyncAt).getTime() : 0;
    if (Date.now() - lastMs > 30 * 60 * 1000) {
      syncWithIntervalsIcu(state)
        .then(async () => {
          await saveAppState(state);
          renderAll();
        })
        .catch(() => {});
    }
  }
  if (purgedCount > 0) {
    showToast(`🧹 ${purgedCount} ${purgedCount === 1 ? 'print antigo (>8d) limpo' : 'prints antigos (>8d) limpos'} automaticamente!`, 4000);
  }

  // Register offline Service Worker & auto-reload once when a new version activates
  if ('serviceWorker' in navigator) {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.update().catch(() => {});
    }).catch((err) => {
      console.warn('Service Worker registration note:', err);
    });
  }
}

init();
