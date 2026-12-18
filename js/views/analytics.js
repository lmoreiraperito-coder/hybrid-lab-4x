import { getExerciseAnalytics, getGeneralEvolutionAnalytics, getRadarAnalytics, formatKg } from '../engine.js';
import { renderLineChartSVG, renderMultiLineChartSVG, renderRadarChartSVG, renderVolumeBarChartHTML } from '../charts.js';

const EXERCISE_LABELS = {
  stiff_rdl: 'Stiff (RDL)',
  leg_press_45: 'Leg Press 45°',
  puxada_alta_neutra: 'Puxada Alta Neutra',
  supino_inclinado_halteres: 'Supino Inclinado Halteres 30°',
  mesa_flexora: 'Mesa Flexora',
  remada_elev_lateral: 'Remada Peito Apoiado + Elev. Lateral',
  rosca_triceps: 'Rosca Martelo + Tríceps Corda',
  abd_lateral_polia: 'Abdominal Lateral Polia',
  abd_infra: 'Abdominal Infra'
};

function formatDateBR(iso) {
  if (!iso || iso.length < 10) return iso || '-';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}`;
}

export function renderEvolucaoTab(state) {
  const mode = state.evolutionViewMode || 'geral';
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

  const switcherHtml = `
    <div class="slot-switcher" role="tablist" aria-label="Modo de visualização de evolução">
      <button type="button" class="slot-btn ${mode === 'geral' ? 'active' : ''}" data-action="set-evolution-mode" data-mode="geral">
        📊 Evolução Geral
      </button>
      <button type="button" class="slot-btn ${mode === 'exercicio' ? 'active' : ''}" data-action="set-evolution-mode" data-mode="exercicio">
        🏋️ Por Exercício
      </button>
    </div>
  `;

  if (mode === 'geral') {
    const gen = getGeneralEvolutionAnalytics(state);
    return `
      <div class="tab-view">
        ${switcherHtml}

        <section class="kpi-grid-3">
          <div class="kpi-box highlight">
            <div class="kpi-label">Treinos</div>
            <div class="kpi-value">${gen.totalWorkouts}</div>
            <div class="kpi-sub">Ciclo ${state.athlete.cycle} • S${state.athlete.week}/${state.athlete.totalWeeks}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Tempo Total</div>
            <div class="kpi-value">${gen.totalMinutes > 0 ? gen.totalHoursText : '0 min'}</div>
            <div class="kpi-sub">Manual</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">PSE Médio</div>
            <div class="kpi-value" style="color:#1D4ED8;">${gen.avgPse !== null ? formatKg(gen.avgPse) : '—'}</div>
            <div class="kpi-sub">Esforço 1–10</div>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <div class="section-label" style="margin-bottom:2px;">Frequência Geral • Sem. 1 a Sem. 6</div>
              <h3 class="card-title">Evolução Geral de Treinos</h3>
            </div>
            <span class="badge badge-cobalt" style="background:#EFF6FF;color:#1D4ED8;border-color:rgba(29,78,216,0.25);">
              ${gen.totalWorkouts} ${gen.totalWorkouts === 1 ? 'registro' : 'registros'}
            </span>
          </div>
          <div class="chart-wrap">
            ${renderMultiLineChartSVG(gen.weekLabels, gen.modalitySeries)}
          </div>
          <div style="display:flex;justify-content:space-around;flex-wrap:wrap;gap:8px 10px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border-subtle);font-size:11.5px;font-weight:700;">
            <span style="display:inline-flex;align-items:center;gap:5px;color:#059669;">
              <span style="width:12px;height:3px;border-radius:3px;background:#059669;display:inline-block;"></span>
              Musculação: ${gen.strengthCount}
            </span>
            <span style="display:inline-flex;align-items:center;gap:5px;color:#D97706;">
              <span style="width:12px;height:3px;border-radius:3px;background:#D97706;display:inline-block;"></span>
              LPO: ${gen.lpoCount}
            </span>
            <span style="display:inline-flex;align-items:center;gap:5px;color:#7C3AED;">
              <span style="width:12px;height:3px;border-radius:3px;background:#7C3AED;display:inline-block;"></span>
              CrossFit: ${gen.cfCount}
            </span>
            <span style="display:inline-flex;align-items:center;gap:5px;color:#1D4ED8;">
              <span style="width:12px;height:3px;border-radius:3px;background:#1D4ED8;display:inline-block;"></span>
              Cardio: ${gen.cardioCount}
            </span>
          </div>
        </section>

        <section class="card">
          <div class="card-header" style="margin-bottom:6px;">
            <div>
              <div class="section-label" style="margin-bottom:2px;">Todas as Modalidades</div>
              <h3 class="card-title">Registro Geral de Treinos</h3>
            </div>
            <span class="muted">${gen.unifiedRecords.length} itens</span>
          </div>

          ${gen.unifiedRecords.length > 0 ? `
            <div class="stack-sm">
              ${gen.unifiedRecords
                .map(
                  (rec) => `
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
                  `
                )
                .join('')}
            </div>
          ` : `
            <div class="muted" style="text-align:center;padding:18px 8px;">
              Nenhum treino registrado ainda. Conclua um treino de Força/LPO, CrossFit ou Cardio na aba <strong>Hoje</strong> para alimentar sua Evolução Geral!
            </div>
          `}
        </section>
      </div>
    `;
  }

  const stats = getExerciseAnalytics(state, selectedId);
  const title = getLabel(selectedId);
  const selectedCat = getCategory(selectedId);
  const gainSign = stats.cycleGainPct > 0 ? '+' : '';
  const hasEntries = stats.entries.length > 0;
  const hasWeight = stats.prWeight > 0;

  return `
    <div class="tab-view">
      ${switcherHtml}

      <section class="card">
        <div class="row-between" style="margin-bottom:6px;">
          <div class="section-label" style="margin:0;">Selecionar Exercício / WOD</div>
          <span class="badge ${selectedCat === 'crossfit' ? 'badge-violet' : selectedCat === 'lpo' ? 'badge-amber' : 'badge-slate'}">
            ${selectedCat === 'crossfit' ? '🔥 CrossFit' : selectedCat === 'lpo' ? '🏋️ LPO' : '⚡ Musculação'}
          </span>
        </div>
        <select class="select-field" id="evolution-exercise-select" aria-label="Selecionar exercício para análise">
          <optgroup label="⚡ Musculação (Planilha & Extras)">
            ${strengthIds.map((id) => `<option value="${id}" ${id === selectedId ? 'selected' : ''}>${getLabel(id)}</option>`).join('')}
          </optgroup>
          ${lpoIds.length > 0 ? `
            <optgroup label="🏋️ LPO (Levantamento Olímpico)">
              ${lpoIds.map((id) => `<option value="${id}" ${id === selectedId ? 'selected' : ''}>${getLabel(id)}</option>`).join('')}
            </optgroup>
          ` : ''}
          ${cfIds.length > 0 ? `
            <optgroup label="🔥 CrossFit (Registrados na Semana)">
              ${cfIds.map((id) => `<option value="${id}" ${id === selectedId ? 'selected' : ''}>${getLabel(id)}</option>`).join('')}
            </optgroup>
          ` : ''}
        </select>
        ${cfIds.length === 0 ? `<div class="muted" style="margin-top:6px;">Seus treinos de <strong>CrossFit</strong> e novos exercícios de <strong>LPO</strong> entram automaticamente nesta lista conforme você os registra!</div>` : ''}
      </section>

      <section class="kpi-grid-3">
        <div class="kpi-box highlight">
          <div class="kpi-label">Recorde (PR)</div>
          <div class="kpi-value">${hasEntries && hasWeight ? `${formatKg(stats.prWeight)} kg` : hasEntries ? `${stats.entries.length}x` : '—'}</div>
          <div class="kpi-sub">${hasEntries && hasWeight ? `${stats.prReps} reps` : hasEntries ? 'Registrado' : 'Sem registro'}</div>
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
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Curva de Carga • Sem. 1 a Sem. 6</div>
            <h3 class="card-title">${title}</h3>
          </div>
          <span class="badge badge-cobalt" style="background:#EFF6FF;color:#1D4ED8;border-color:rgba(29,78,216,0.25);">
            ${state.travelMode.active ? '❄️ PR Congelado' : '📈 Tendência'}
          </span>
        </div>
        <div class="chart-wrap">
          ${renderLineChartSVG(
            stats.weeklyPoints,
            'kg',
            selectedCat === 'crossfit' ? '#7C3AED' : selectedCat === 'lpo' ? '#D97706' : '#059669'
          )}
        </div>
      </section>

      <section class="card">
        <div class="card-header" style="margin-bottom:6px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Registros Salvos</div>
            <h3 class="card-title">Histórico de Séries</h3>
          </div>
          <span class="muted">${stats.entries.length} sessões</span>
        </div>
        <div class="history-table-wrap">
          <table class="history-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Carga</th>
                <th>Reps</th>
                <th>RIR</th>
                <th>Notas</th>
              </tr>
            </thead>
            <tbody>
              ${hasEntries
                ? stats.entries
                    .map(
                      (row) => `
                        <tr>
                          <td style="font-weight:700;white-space:nowrap;">${formatDateBR(row.date)}</td>
                          <td style="font-weight:800;color:#1D4ED8;white-space:nowrap;">${formatKg(row.weight)} kg</td>
                          <td>${row.reps}</td>
                          <td><span class="badge badge-slate" style="padding:2px 6px;">${row.rir}</span></td>
                          <td style="color:#475569;font-size:11.5px;">${row.note || '—'}</td>
                        </tr>
                      `
                    )
                    .join('')
                : `
                    <tr>
                      <td colspan="5" style="text-align:center;color:#64748B;padding:18px 8px;">
                        Nenhuma série concluída ainda. Finalize seu primeiro treino na aba <strong>Hoje</strong> para iniciar sua curva!
                      </td>
                    </tr>
                  `}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

export function renderRadarTab(state) {
  const radar = getRadarAnalytics(state);
  const connected = state.integrations.garminViaIntervals && !!state.integrations.intervalsApiKey;

  return `
    <div class="tab-view">
      <section class="card">
        <div class="card-header">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Monitoramento Biomecânico</div>
            <h2 class="card-title">Estresse vs. Recuperação Articular</h2>
          </div>
          <span class="badge badge-emerald">CrossFit s/ penalidade</span>
        </div>

        <div class="chart-wrap">
          ${renderRadarChartSVG(radar.axes)}
        </div>

        <div class="divider" style="margin:12px 0;"></div>

        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px;text-align:center;">
          ${radar.axes
            .map((a) => {
              const tone = a.avgPain >= 5 ? '#EF4444' : a.avgPain >= 3 ? '#F59E0B' : '#10B981';
              return `
                <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:7px 3px;">
                  <div style="font-size:9.5px;font-weight:700;color:#64748B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${a.label}</div>
                  <div style="font-size:13px;font-weight:800;color:${tone};margin-top:2px;">${a.avgPain}/10</div>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>

      <section class="kpi-grid-2">
        <div class="card" style="padding:14px;">
          <div class="section-label">Fadiga Acumulada</div>
          <div class="row-between" style="margin-top:4px;">
            <span style="font-size:24px;font-weight:800;color:#0F172A;font-variant-numeric:tabular-nums;">${radar.fatigueScore}<span style="font-size:13px;color:#64748B;">/100</span></span>
            <span class="badge badge-${radar.fatigueTone}">${radar.fatigueLabel}</span>
          </div>
          <div class="progress-track light" style="margin-top:10px;">
            <div class="progress-fill" style="width:${radar.fatigueScore}%;background:${radar.fatigueTone === 'rose' ? '#EF4444' : radar.fatigueTone === 'amber' ? '#F59E0B' : '#10B981'};"></div>
          </div>
        </div>

        <div class="card" style="padding:14px;">
          <div class="section-label">Garmin / Intervals.icu</div>
          <div style="margin-top:6px;">
            <span class="badge ${connected ? 'badge-emerald' : 'badge-slate'}">
              ${connected ? '● Conectado' : '○ Modo Manual'}
            </span>
          </div>
          <p class="muted" style="margin:6px 0 8px;line-height:1.3;">${state.integrations.lastSyncStatus}</p>
          <button type="button" class="mini-link-btn" style="padding:0;" data-action="open-garmin-sheet">
            ⌚ Ver Tela Garmin →
          </button>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Distribuição Semanal</div>
            <h3 class="card-title">Volume por Padrão de Movimento</h3>
          </div>
          <span class="muted">Últimos 7 dias</span>
        </div>
        ${renderVolumeBarChartHTML(radar.volumeBars)}
      </section>
    </div>
  `;
}
