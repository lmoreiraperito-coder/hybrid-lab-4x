import { STRENGTH_SEQUENCE } from '../data.js';
import { buildFloatingTimeline } from '../engine.js';

export function renderFilaTab(state) {
  const timeline = buildFloatingTimeline(state);
  const nextCode = STRENGTH_SEQUENCE[state.queue.nextStrengthIndex].replace('_', ' ');

  const statusBadgeClass = (status) => {
    switch (status) {
      case 'done': return 'badge-emerald';
      case 'today': return 'badge-cobalt';
      case 'late': return 'badge-rose';
      case 'frozen': return 'badge-amber';
      default: return 'badge-slate';
    }
  };

  const timelineClass = (item) => {
    const classes = ['timeline-item'];
    if (item.status === 'today') classes.push('is-today');
    if (item.status === 'done') classes.push('status-done');
    if (item.status === 'late') classes.push('status-late');
    if (item.type === 'crossfit') classes.push('status-cf');
    if (item.type === 'lpo') classes.push('status-lpo');
    return classes.join(' ');
  };

  return `
    <div class="tab-view">
      <section class="card-dark">
        <div class="row-between">
          <div>
            <div class="section-label" style="color:#93C5FD;">Musculação 5x/sem • ABC com Variações</div>
            <h2 class="card-title">Fila Flutuante de Força</h2>
            <p class="card-sub">TREINO A → TREINO B → TREINO C</p>
          </div>
          <span class="badge ${state.travelMode.active ? 'badge-dark-amber' : 'badge-dark-emerald'}" style="white-space:nowrap;flex-shrink:0;">
            ${state.travelMode.active ? '❄️ Congelada' : `Próx: ${nextCode}`}
          </span>
        </div>
        <div class="divider" style="background:rgba(255,255,255,0.1);margin:12px 0;"></div>
        <div class="row-between" style="font-size:12px;color:#CBD5E1;">
          <span>🔥 CrossFit: faixa paralela</span>
          <span>🏋️ LPO: TER 17h / SÁB 09h</span>
        </div>
      </section>

      ${state.queue.readaptationActive ? `
        <div class="alert-soft">
          📉 Readaptação ativa (-10% carga/volume) após retorno de viagem > 5 dias. Será concluída automaticamente no próximo treino de força.
        </div>
      ` : ''}

      <section class="timeline" aria-label="Linha do tempo de treinos">
        ${timeline
          .map((item) => {
            const isStrength = STRENGTH_SEQUENCE.includes(item.templateId);
            const isCF = item.templateId === 'CROSSFIT';
            const canInteract = item.status !== 'done' && item.dayKey && item.dayKey.length === 10;
            return `
              <article class="${timelineClass(item)}">
                <div class="row-between">
                  <div>
                    <span class="muted" style="font-weight:700;letter-spacing:0.04em;">${item.dayShort || item.dayKey}${item.dayDateLabel ? ` (${item.dayDateLabel})` : ''}${item.dayFull ? ` • ${item.dayFull}` : ''}</span>
                    <h3 class="card-title" style="margin-top:2px;">${item.title}</h3>
                  </div>
                  <span class="badge ${statusBadgeClass(item.status)}" style="${item.status === 'today' ? 'background:#EFF6FF;color:#1D4ED8;border-color:rgba(29,78,216,0.3);' : ''}">
                    ${item.badgeText}
                  </span>
                </div>
                <p class="card-sub">${item.subtitle}</p>

                ${canInteract ? `
                  <div class="timeline-actions">
                    <button type="button" class="btn btn-sm btn-soft-cobalt" data-action="open-day" data-day="${item.dayKey}" data-slot="${item.slot || 'primary'}">
                      Abrir Treino
                    </button>
                    ${isStrength && !state.travelMode.active ? `
                      <button type="button" class="btn btn-sm btn-secondary" data-action="postpone-day" data-day="${item.dayKey}">
                        ⏭️ Adiar (+1 dia)
                      </button>
                      <button type="button" class="btn btn-sm btn-secondary" data-action="open-reprogram" data-day="${item.dayKey}">
                        📅 Reprogramar
                      </button>
                    ` : ''}
                    ${isCF ? `
                      <button type="button" class="btn btn-sm btn-secondary" style="color:#6D28D9;border-color:rgba(124,58,237,0.3);" data-action="open-swap-cf" data-day="${item.dayKey}">
                        🔄 Trocar dia do CrossFit
                      </button>
                    ` : ''}
                  </div>
                ` : ''}
              </article>
            `;
          })
          .join('')}
      </section>

      <section class="card">
        <div class="section-label">Controle de Semana • Virada Auto toda Segunda</div>
        <p class="card-sub" style="margin-bottom:10px;">Você está na <strong>Semana ${state.athlete.week}/${state.athlete.totalWeeks}</strong>. Pode avançar ou voltar à Semana 1 quando precisar (sem perder a Fila Flutuante).</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${state.athlete.week > 1 ? `
            <button type="button" class="btn btn-sm btn-soft-cobalt" style="flex:1;" data-action="jump-week-1">
              ↩ Voltar Sem. 1
            </button>
            <button type="button" class="btn btn-sm btn-secondary" style="flex:1;" data-action="step-week-prev">
              ◀ Sem. ${state.athlete.week - 1}
            </button>
          ` : ''}
          <button type="button" class="btn btn-sm btn-navy" style="flex:1;" data-action="step-week-next">
            Sem. ${state.athlete.week < state.athlete.totalWeeks ? state.athlete.week + 1 : 1}/${state.athlete.totalWeeks} →
          </button>
        </div>
      </section>
    </div>
  `;
}
