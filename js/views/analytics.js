import {
  getExerciseAnalytics,
  getGeneralEvolutionAnalytics,
  getRadarAnalytics,
  getMonthlyCalendarData,
  getWeeklyVolumeAndPse,
  formatKg
} from '../engine.js';
import {
  renderLineChartSVG,
  renderMultiLineChartSVG,
  renderVolumePseComboSVG,
  renderRadarChartSVG,
  renderVolumeBarChartHTML
} from '../charts.js';

const EXERCISE_LABELS = {
  stiff_rdl: 'Stiff com Barra',
  leg_press_45: 'Leg Press 45°',
  puxada_alta_neutra: 'Puxada Alta Neutra',
  supino_inclinado_halteres: 'Supino Inclinado Halteres 30°',
  mesa_flexora: 'Mesa Flexora'
};

function formatDateBR(iso) {
  if (!iso || iso.length < 10) return iso || '-';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}`;
}

/**
 * Unified Tab 2: Radar & Performance (Apple Clean Light — Photo 2 layout!)
 * Combines:
 * - Top status pills (Adesão %, Treinos/Mês, Alerta Articular, Garmin)
 * - Monthly Calendar Grid with colored modality dots (Musculação, CrossFit, LPO, Corrida/Natação)
 * - Evolução & Progressão (Geral multi-line OR Por Exercício) with Dia | Semana | Mês selector
 * - Volume Semanal & PSE combo chart + Movement Pattern Bars
 * - Saúde Articular & Desconforto (Radar web + joint summary) + Unified Log
 */
export function renderRadarTab(state) {
  const now = new Date();
  const calYear = state.calendarYear ?? now.getFullYear();
  const calMonth = state.calendarMonth ?? now.getMonth();
  const cal = getMonthlyCalendarData(state, calYear, calMonth);

  const granularity = state.evolutionGranularity || 'week';
  const mode = state.evolutionViewMode || 'geral';
  const gen = getGeneralEvolutionAnalytics(state, granularity);
  const radar = getRadarAnalytics(state);
  const volPse = getWeeklyVolumeAndPse(state);

  const catalog = state.exerciseCatalog || {};
  const allIds = Array.from(new Set([...Object.keys(catalog), ...Object.keys(state.exerciseHistory || {})]));
  const getLabel = (id) => catalog[id]?.name || EXERCISE_LABELS[id] || id;
  const getCategory = (id) => {
    if (catalog[id]?.category) return catalog[id].category;
    if (id.startsWith('lpo_')) return 'lpo';
    if (id.startsWith('cf_')) return 'crossfit';
    return 'strength';
  };
  const strengthIds = allIds.filter((id) => getCategory(id) === 'strength');
  const lpoIds = allIds.filter((id) => getCategory(id) === 'lpo');
  const cfIds = allIds.filter((id) => getCategory(id) === 'crossfit');
  const selectedId = state.selectedEvolutionExercise && allIds.includes(state.selectedEvolutionExercise)
    ? state.selectedEvolutionExercise
    : strengthIds[0] || allIds[0] || 'stiff_rdl';

  const stats = getExerciseAnalytics(state, selectedId, granularity);
  const selectedCat = getCategory(selectedId);
  const gainSign = stats.cycleGainPct > 0 ? '+' : '';
  const hasEntries = stats.entries.length > 0;
  const hasWeight = stats.prWeight > 0;

  // Joint alert chip (finds highest avgPain joint)
  const topPainJoint = [...radar.axes].sort((a, b) => b.avgPain - a.avgPain)[0];
  const hasJointAlert = topPainJoint && topPainJoint.avgPain >= 2;

  const granLabel = granularity === 'day' ? 'Por Dia' : granularity === 'month' ? 'Por Mês' : 'Por Semana';

  return `
    <div class="tab-view">
      <!-- Top Horizontal Status Strip (Photo 2) -->
      <div class="status-strip">
        <span class="status-chip emerald">🎯 Adesão: ${cal.adherencePct}%</span>
        <span class="status-chip">🔥 ${cal.totalSessionsInMonth} Treinos / Mês</span>
        <span class="status-chip ${hasJointAlert ? 'amber' : 'emerald'}">
          ${hasJointAlert ? `⚠️ Alerta: ${topPainJoint.label} (${formatKg(topPainJoint.avgPain)}/10)` : '✅ Articulações OK'}
        </span>
        <button type="button" class="status-chip cobalt" data-action="open-garmin-modal">
          ⌚ Garmin ${state.integrations.garminViaIntervals ? 'On' : 'Conectar'}
        </button>
      </div>

      <!-- Monthly Calendar Card with Colored Modality Dots (Photo 2) -->
      <section class="card">
        <div class="row-between" style="margin-bottom:10px;">
          <h3 class="card-title" style="font-size:16px;">${cal.title}</h3>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="btn btn-sm btn-secondary" style="padding:4px 9px;" data-action="cal-month-prev" aria-label="Mês anterior">‹</button>
            <button type="button" class="btn btn-sm btn-secondary" style="padding:4px 9px;" data-action="cal-month-next" aria-label="Próximo mês">›</button>
            <span class="badge badge-slate" style="font-size:11px;">${cal.adherencePct}% Adesão</span>
          </div>
        </div>

        <div class="month-cal-weekdays">
          <span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span><span>D</span>
        </div>
        <div class="month-cal-grid">
          ${cal.cells
            .map((cell) => {
              if (cell.empty) return '<div></div>';
              return `
                <button type="button" class="month-cal-cell ${cell.isToday ? 'is-today' : ''}" data-action="jump-calendar-day" data-day="${cell.iso}">
                  <span class="month-cal-num">${cell.dayNum}</span>
                  <span class="month-cal-dots">
                    ${cell.dots.slice(0, 3).map((d) => `<span class="month-dot ${d}"></span>`).join('')}
                  </span>
                </button>
              `;
            })
            .join('')}
        </div>

        <div style="display:flex;justify-content:center;flex-wrap:wrap;gap:10px 14px;margin-top:10px;padding-top:9px;border-top:1px solid var(--border-subtle);font-size:11px;font-weight:700;color:#475569;">
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="month-dot strength"></span> Musculação</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="month-dot crossfit"></span> CrossFit</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="month-dot lpo"></span> LPO</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="month-dot cardio"></span> Corrida / Natação</span>
        </div>
      </section>

      <!-- Evolução & Progressão Card (Geral vs Por Exercício + Dia | Semana | Mês) -->
      <section class="card">
        <div class="row-between" style="margin-bottom:10px;gap:6px;flex-wrap:wrap;">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Evolução • ${granLabel}</div>
            <h3 class="card-title">${mode === 'geral' ? 'Frequência por Modalidade' : `Progressão: ${getLabel(selectedId)}`}</h3>
          </div>
          <div class="gran-pills" role="group" aria-label="Período do gráfico">
            <button type="button" class="gran-pill ${granularity === 'day' ? 'active' : ''}" data-action="set-evolution-gran" data-gran="day">Dia</button>
            <button type="button" class="gran-pill ${granularity === 'week' ? 'active' : ''}" data-action="set-evolution-gran" data-gran="week">Semana</button>
            <button type="button" class="gran-pill ${granularity === 'month' ? 'active' : ''}" data-action="set-evolution-gran" data-gran="month">Mês</button>
          </div>
        </div>

        <div class="slot-switcher" style="margin-bottom:10px;" role="tablist">
          <button type="button" class="slot-btn ${mode === 'geral' ? 'active' : ''}" data-action="set-evolution-mode" data-mode="geral">
            📊 Evolução Geral
          </button>
          <button type="button" class="slot-btn ${mode === 'exercicio' ? 'active' : ''}" data-action="set-evolution-mode" data-mode="exercicio">
            🏋️ Por Exercício
          </button>
        </div>

        ${mode === 'geral' ? `
          <div class="chart-wrap">
            ${renderMultiLineChartSVG(gen.weekLabels, gen.modalitySeries)}
          </div>
          <div style="display:flex;justify-content:space-around;flex-wrap:wrap;gap:8px 10px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border-subtle);font-size:11.5px;font-weight:700;">
            <span style="display:inline-flex;align-items:center;gap:5px;color:#1D4ED8;"><span style="width:12px;height:3px;border-radius:3px;background:#1D4ED8;display:inline-block;"></span>Musc: ${gen.strengthCount}</span>
            <span style="display:inline-flex;align-items:center;gap:5px;color:#06B6D4;"><span style="width:12px;height:3px;border-radius:3px;background:#06B6D4;display:inline-block;"></span>CF: ${gen.cfCount}</span>
            <span style="display:inline-flex;align-items:center;gap:5px;color:#7C3AED;"><span style="width:12px;height:3px;border-radius:3px;background:#7C3AED;display:inline-block;"></span>LPO: ${gen.lpoCount}</span>
            <span style="display:inline-flex;align-items:center;gap:5px;color:#10B981;"><span style="width:12px;height:3px;border-radius:3px;background:#10B981;display:inline-block;"></span>Cardio: ${gen.cardioCount}</span>
          </div>
        ` : `
          <select class="select-field" id="evolution-exercise-select" style="margin-bottom:10px;" aria-label="Selecionar exercício">
            <optgroup label="⚡ Musculação (Planilha & Extras)">
              ${strengthIds.map((id) => `<option value="${id}" ${id === selectedId ? 'selected' : ''}>${getLabel(id)}</option>`).join('')}
            </optgroup>
            ${lpoIds.length > 0 ? `
              <optgroup label="🏋️ LPO (Levantamento Olímpico)">
                ${lpoIds.map((id) => `<option value="${id}" ${id === selectedId ? 'selected' : ''}>${getLabel(id)}</option>`).join('')}
              </optgroup>
            ` : ''}
            ${cfIds.length > 0 ? `
              <optgroup label="🔥 CrossFit (Registrados)">
                ${cfIds.map((id) => `<option value="${id}" ${id === selectedId ? 'selected' : ''}>${getLabel(id)}</option>`).join('')}
              </optgroup>
            ` : ''}
          </select>

          <div class="kpi-grid-3" style="margin-bottom:10px;">
            <div class="kpi-box highlight">
              <div class="kpi-label">Recorde (PR)</div>
              <div class="kpi-value">${hasEntries && hasWeight ? `${formatKg(stats.prWeight)} kg` : hasEntries ? `${stats.entries.length}x` : '—'}</div>
              <div class="kpi-sub">${hasEntries && hasWeight ? `${stats.prReps} reps` : 'Sem registro'}</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Ganho Ciclo</div>
              <div class="kpi-value" style="color:${stats.cycleGainPct >= 0 ? '#10B981' : '#EF4444'};">${hasEntries && hasWeight ? `${gainSign}${formatKg(stats.cycleGainPct)}%` : '0%'}</div>
              <div class="kpi-sub">Sem. ${state.athlete.week}/${state.athlete.totalWeeks}</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">1RM Est.</div>
              <div class="kpi-value">${hasEntries && hasWeight ? `${formatKg(stats.est1RM)} kg` : '—'}</div>
              <div class="kpi-sub">Epley</div>
            </div>
          </div>

          <div class="chart-wrap">
            ${renderLineChartSVG(
              stats.weeklyPoints,
              'kg',
              selectedCat === 'crossfit' ? '#06B6D4' : selectedCat === 'lpo' ? '#7C3AED' : '#1D4ED8'
            )}
          </div>

          ${stats.entries.length > 0 ? `
            <div class="history-table-wrap" style="margin-top:10px;">
              <table class="history-table">
                <thead>
                  <tr><th>Data</th><th>Carga</th><th>Reps</th><th>RIR</th><th>Notas</th></tr>
                </thead>
                <tbody>
                  ${stats.entries.slice(0, 10).map((e) => `
                    <tr>
                      <td>${formatDateBR(e.date)}</td>
                      <td class="num">${e.weight > 0 ? `${formatKg(e.weight)} kg` : '—'}</td>
                      <td class="num">${e.reps}</td>
                      <td><span class="badge badge-slate" style="padding:2px 6px;font-size:10px;">${e.rir}</span></td>
                      <td class="muted">${e.note || '-'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : ''}
        `}
      </section>

      <!-- Volume Semanal & PSE Combo Chart (Photo 2) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Volume Semanal & PSE</h3>
            <p class="card-sub">Séries de trabalho vs. Esforço percebido (1–10)</p>
          </div>
          <span class="badge badge-slate">PSE Médio: ${gen.avgPse !== null ? formatKg(gen.avgPse) : '—'}</span>
        </div>
        <div class="chart-wrap">
          ${renderVolumePseComboSVG(volPse)}
        </div>
        <div style="display:flex;justify-content:center;gap:14px;margin-top:8px;font-size:11px;font-weight:700;color:#475569;">
          <span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:10px;height:10px;border-radius:3px;background:#1D4ED8;display:inline-block;"></span>Séries Força</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:10px;height:10px;border-radius:3px;background:#93C5FD;display:inline-block;"></span>Séries Core</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:12px;height:2.5px;background:#0F172A;display:inline-block;"></span>PSE Médio</span>
        </div>
      </section>

      <!-- Saúde Articular & Desconforto + Radar Web (Photo 2) -->
      <section class="card">
        <div class="card-header">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Fadiga: ${radar.fatigueScore}% (${radar.fatigueLabel})</div>
            <h3 class="card-title">${hasJointAlert ? '⚠️ ' : '✅ '}Saúde Articular & Radar</h3>
          </div>
          <span class="badge badge-${radar.fatigueTone}">${radar.fatigueLabel}</span>
        </div>
        <div class="chart-wrap">
          ${renderRadarChartSVG(radar.axes)}
        </div>
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border-subtle);font-size:12px;color:#334155;line-height:1.5;">
          ${radar.axes.map((a) => `<strong>${a.label}:</strong> ${a.avgPain >= 2 ? `<span style="color:#B45309;font-weight:700;">${formatKg(a.avgPain)}/10</span>` : 'Sem dor'}`).join(' • ')}
        </div>
      </section>

      <!-- Volume Semanal por Padrão -->
      <section class="card">
        <div class="card-header" style="margin-bottom:10px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Distribuição</div>
            <h3 class="card-title">Volume por Padrão de Movimento</h3>
          </div>
        </div>
        ${renderVolumeBarChartHTML(radar.volumeBars)}
      </section>

      <!-- Histórico Unificado -->
      <section class="card">
        <div class="card-header" style="margin-bottom:6px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Todas as Modalidades</div>
            <h3 class="card-title">Registro Geral (${gen.unifiedRecords.length})</h3>
          </div>
          <span class="muted">${gen.totalHoursText}</span>
        </div>
        ${gen.unifiedRecords.length > 0 ? `
          <div class="stack-sm">
            ${gen.unifiedRecords.slice(0, 15).map((rec) => `
              <div class="pdf-item" style="align-items:flex-start;">
                <div class="pdf-info">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                    <span class="badge ${rec.badgeClass}" style="padding:2px 7px;font-size:10px;">${rec.badge}</span>
                    <span class="muted" style="font-weight:700;">${formatDateBR(rec.date)} • Sem.${rec.week}</span>
                  </div>
                  <div class="pdf-title" style="white-space:normal;">${rec.title}</div>
                  <div class="pdf-meta">${rec.detail}${rec.durationStr ? ` • ${rec.durationStr}` : ''}${rec.pse ? ` • PSE ${rec.pse}/10` : ''}</div>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="muted" style="text-align:center;padding:14px 8px;">Nenhum treino concluído ainda.</div>
        `}
      </section>
    </div>
  `;
}

// Keep legacy export name pointing to unified Radar & Performance tab
export const renderEvolucaoTab = renderRadarTab;
