import { BUILTIN_DOCS } from '../data.js';
import { getBackupStatus, getAcervoTotalSizeLabel } from '../db.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Aba 5 (Barra Inferior): Acervo — Prints da Semana (CrossFit) + Planilhas & PDFs Offline
 */
export function renderAcervoTab(state, userItems = [], printThumbUrls = {}) {
  const cfPrints = userItems.filter((it) => it.kind === 'cf_print');
  const pdfDocs = userItems.filter((it) => it.kind !== 'cf_print');
  const totalSize = getAcervoTotalSizeLabel(userItems);
  const archive = state.crossfitArchive || [];
  const q = (state.crossfitSearchQuery || '').trim().toLowerCase();
  const filteredArchive = q
    ? archive.filter((item) =>
        `${item.title || ''} ${item.description || ''} ${item.score || ''} ${item.date || ''}`
          .toLowerCase()
          .includes(q)
      )
    : archive;

  const sbCount = (state.strongBaseArchive || []).length;
  const sbPct = Math.min(100, Math.round((sbCount / 24) * 100));

  return `
    <div class="tab-view">
      <!-- Base Strong Base Progress Card (Photo 1 Apple Clean Light aesthetic) -->
      <section class="card">
        <div class="row-between" style="margin-bottom:6px;">
          <div style="font-size:14.5px;font-weight:800;color:#0F172A;">📅 Base Strong Base: ${sbCount}/24 Semanas</div>
          <span style="font-size:13px;font-weight:800;color:#1D4ED8;">${sbPct}%</span>
        </div>
        <div class="progress-track light" style="margin-bottom:10px;">
          <div class="progress-fill" style="width:${Math.max(sbCount > 0 ? 6 : 0, sbPct)}%"></div>
        </div>
        <div class="row-between" style="gap:8px;flex-wrap:wrap;">
          <span class="badge badge-slate">📚 ${totalSize} offline • ${pdfDocs.length} PDFs • ${cfPrints.length} prints</span>
          <label class="btn btn-sm btn-primary" style="cursor:pointer;white-space:nowrap;">
            ＋ Importar PDF Strong Base
            <input type="file" id="pdf-upload-input" accept="application/pdf,.pdf" style="display:none;" />
          </label>
        </div>
      </section>

      <!-- Quadro da Semana (Prints CrossFit & LPO) com limpeza automática após 8 dias + Leitor IA -->
      <section class="card">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;color:#6D28D9;">Consulta • Limpeza auto após 8 dias</div>
            <h3 class="card-title">📋 Quadro da Semana (Prints)</h3>
          </div>
          <label class="btn btn-sm btn-primary" style="cursor:pointer;white-space:nowrap;">
            ＋ Print(s)
            <input type="file" id="cf-print-upload-input" accept="image/*" multiple style="display:none;" />
          </label>
        </div>

        ${cfPrints.length > 0 ? `
          <div class="prints-grid">
            ${cfPrints
              .map(
                (p) => `
                  <div class="print-card">
                    <button type="button" class="print-thumb-btn" data-action="view-cf-print" data-id="${p.id}" aria-label="Abrir print ${escapeHtml(p.name)}">
                      ${printThumbUrls[p.id] ? `<img src="${printThumbUrls[p.id]}" alt="${escapeHtml(p.name)}" />` : `<div class="muted" style="padding:24px 8px;">Carregando...</div>`}
                    </button>
                    <div class="print-card-foot">
                      <span class="print-meta">${p.sizeLabel} • ${p.addedAt.slice(5).split('-').reverse().join('/')}</span>
                      <button type="button" class="mini-link-btn danger" style="padding:2px 5px;" data-action="delete-user-pdf" data-id="${p.id}" title="Remover print">✕</button>
                    </div>
                  </div>
                `
              )
              .join('')}
          </div>
          <button type="button" class="btn btn-sm btn-primary btn-full" style="margin-top:10px;" data-action="ai-read-prints">
            ✨ Ler Prints com IA & Transcrever nos Dias
          </button>
          <div class="row-between" style="margin-top:8px;">
            <span class="muted" style="font-size:11px;">🧹 Expira sozinho em 8 dias • Não altera Evolução</span>
            <button type="button" class="mini-link-btn danger" data-action="clear-cf-prints">
              🗑️ Limpar agora
            </button>
          </div>
        ` : `
          <div class="info-soft" style="font-size:12px;">
            Suba aqui <strong>todos os prints da semana (CrossFit & LPO)</strong>. Com a chave gratuita do Gemini no <strong>Painel LM</strong>, o app lê as imagens e transcreve cada WOD automaticamente no seu dia da semana — e os prints somem sozinhos após 8 dias!
          </div>
        `}
      </section>

      <!-- Diário Permanente de CrossFit (Texto pesquisável + Gerador de Planilha PDF estilo Strong Base) -->
      <section class="card">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;color:#1D4ED8;">Histórico Permanente • Comparação</div>
            <h3 class="card-title">🔥 Diário de CrossFit (${archive.length})</h3>
          </div>
          <button type="button" class="btn btn-sm btn-primary" data-action="generate-cf-pdf" style="white-space:nowrap;">
            📄 Gerar PDF
          </button>
        </div>

        <input
          type="search"
          id="cf-archive-search"
          class="text-field"
          style="height:38px;font-size:13px;margin-bottom:10px;"
          placeholder="🔍 Buscar WOD ou exercício para comparar (ex: Thruster, Fran)..."
          value="${escapeHtml(state.crossfitSearchQuery || '')}"
        />

        ${filteredArchive.length > 0 ? `
          <div class="stack-sm">
            ${filteredArchive
              .map((w) => {
                const dateBr = w.date && w.date.length >= 10 ? `${w.date.slice(8, 10)}/${w.date.slice(5, 7)}/${w.date.slice(2, 4)}` : '-';
                const isOpen = Boolean(state.expandedCfArchiveIds?.[w.id]);
                return `
                  <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:12px;padding:10px 12px;">
                    <button
                      type="button"
                      data-action="toggle-cf-archive-item"
                      data-id="${w.id}"
                      style="width:100%;border:none;background:transparent;padding:0;text-align:left;cursor:pointer;"
                    >
                      <div class="row-between" style="gap:6px;">
                        <div style="font-weight:800;font-size:13.5px;color:#0F172A;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                          ${escapeHtml(w.title || 'WOD CrossFit')}
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                          <span class="muted" style="font-weight:700;font-size:11px;">${dateBr}</span>
                          <span style="color:#64748B;font-size:13px;">${isOpen ? '▴' : '▾'}</span>
                        </div>
                      </div>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;">
                        ${w.score ? `<span class="badge badge-emerald" style="padding:2px 7px;font-size:10px;">🏆 ${escapeHtml(w.score)}</span>` : ''}
                        ${w.durationMin ? `<span class="badge badge-violet" style="padding:2px 7px;font-size:10px;">⏱ ${escapeHtml(w.durationMin)} min</span>` : ''}
                        ${w.pse ? `<span class="badge badge-slate" style="padding:2px 7px;font-size:10px;">PSE ${escapeHtml(w.pse)}/10</span>` : ''}
                        ${!isOpen && !w.score ? `<span class="muted" style="font-size:11px;">Toque para abrir o WOD completo</span>` : ''}
                      </div>
                    </button>
                    ${isOpen ? `
                      <div style="white-space:pre-wrap;font-size:12.5px;line-height:1.45;color:#334155;margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);">${escapeHtml(w.description)}</div>
                      <div style="display:flex;justify-content:flex-end;margin-top:6px;">
                        <button type="button" class="mini-link-btn danger" style="padding:2px 6px;" data-action="delete-archive-cf" data-id="${w.id}" title="Apagar do histórico">🗑️ Apagar</button>
                      </div>
                    ` : ''}
                  </div>
                `;
              })
              .join('')}
          </div>
        ` : `
          <div class="muted" style="text-align:center;padding:14px 6px;">
            ${q ? 'Nenhum treino encontrado para essa busca.' : 'Nenhum WOD registrado ainda. Ao registrar um CrossFit em Hoje (＋ Exercício), ele fica salvo aqui para sempre — mesmo depois de apagar os prints!'}
          </div>
        `}
      </section>

      <!-- Planilhas & PDFs (Strong Base, Manuais, Protocolos) -->
      <section class="card">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Strong Base & Protocolos</div>
            <h3 class="card-title">📄 Planilhas & PDFs</h3>
          </div>
          <label class="btn btn-sm btn-soft-cobalt" style="cursor:pointer;white-space:nowrap;">
            ＋ PDF
            <input type="file" id="pdf-upload-input-2" accept="application/pdf,.pdf" style="display:none;" />
          </label>
        </div>

        <div class="stack-sm">
          ${BUILTIN_DOCS.map(
            (doc) => `
              <div class="pdf-item">
                <div class="pdf-icon">DOC</div>
                <div class="pdf-info">
                  <div class="pdf-title">${escapeHtml(doc.name)}</div>
                  <div class="pdf-meta">${escapeHtml(doc.category)} • ${doc.sizeLabel}</div>
                </div>
                <button type="button" class="btn btn-sm btn-secondary" data-action="view-builtin-doc" data-id="${doc.id}">Abrir</button>
              </div>
            `
          ).join('')}

          ${pdfDocs.map(
            (pdf) => `
              <div class="pdf-item">
                <div class="pdf-icon" style="background:#FEF2F2;color:#B91C1C;">PDF</div>
                <div class="pdf-info">
                  <div class="pdf-title">${escapeHtml(pdf.name)}</div>
                  <div class="pdf-meta">${escapeHtml(pdf.category)} • ${pdf.sizeLabel} • ${pdf.addedAt}</div>
                </div>
                <div style="display:flex;gap:4px;flex-shrink:0;">
                  <button type="button" class="btn btn-sm btn-primary" style="padding:7px 9px;font-size:11px;" data-action="ai-read-strongbase" data-id="${pdf.id}" title="Ler mobilidade Strong Base com IA">✨ IA</button>
                  <button type="button" class="btn btn-sm btn-soft-cobalt" style="padding:7px 9px;font-size:11.5px;" data-action="view-user-pdf" data-id="${pdf.id}">Ver</button>
                  <button type="button" class="btn btn-sm btn-secondary" style="color:#EF4444;padding:7px 8px;" data-action="delete-user-pdf" data-id="${pdf.id}" title="Remover PDF">✕</button>
                </div>
              </div>
            `
          ).join('')}
        </div>

        ${(state.strongBaseArchive || []).length > 0 ? `
          <div class="divider" style="margin:12px 0;"></div>
          <div class="section-label" style="color:#B45309;">🧘 Banco Strong Base (Ciclo 6 Meses • ${state.strongBaseArchive.length})</div>
          <div class="stack-sm">
            ${state.strongBaseArchive
              .map(
                (sb) => {
                  const dayKeys = Object.keys(sb.byDay || {});
                  const sbMeta = dayKeys.length > 0
                    ? `${sb.addedAt} • ${dayKeys.join(' · ')} (${dayKeys.length} dias)`
                    : `${sb.addedAt} • ${sb.upperMobility?.length || 0} sup. / ${sb.lowerMobility?.length || 0} inf.`;
                  return `
                  <div class="pdf-item" style="border-color:${state.strongBaseActive?.id === sb.id ? 'rgba(245,158,11,0.5)' : 'var(--border-subtle)'};">
                    <div class="pdf-info">
                      <div class="pdf-title">${escapeHtml(sb.label)}</div>
                      <div class="pdf-meta">${escapeHtml(sbMeta)}</div>
                    </div>
                    <button type="button" class="btn btn-sm ${state.strongBaseActive?.id === sb.id ? 'btn-navy' : 'btn-secondary'}" data-action="activate-strongbase" data-id="${sb.id}">
                      ${state.strongBaseActive?.id === sb.id ? 'Ativo ✓' : 'Usar'}
                    </button>
                  </div>
                `;
                }
              )
              .join('')}
          </div>
        ` : ''}
      </section>

      <section class="card">
        <div class="row-between">
          <div>
            <h3 class="card-title" style="font-size:14px;">Configurações, Modo Viagem & Backup</h3>
            <p class="card-sub">Acesse tocando no ícone <strong>LM</strong> no topo esquerdo.</p>
          </div>
          <button type="button" class="btn btn-sm btn-soft-cobalt" data-action="toggle-painel-lm">
            Abrir Painel LM →
          </button>
        </div>
      </section>
    </div>
  `;
}

/**
 * Painel LM & Configurações — aberto pelo toque no ícone LM do topo esquerdo
 */
export function renderPainelTab(state) {
  const backupStatus = getBackupStatus(state.backup.lastBackupAt, state.sessionLogs.length > 0);
  const totalSessions = state.sessionLogs.length;
  const cyclePct = totalSessions === 0 && state.athlete.week === 1
    ? 0
    : Math.min(100, Math.round((state.athlete.week / state.athlete.totalWeeks) * 100));

  return `
    <div class="tab-view">
      <div class="row-between" style="padding:2px 2px 0;">
        <div>
          <div class="section-label" style="margin-bottom:2px;color:#1D4ED8;">Configurações do Atleta</div>
          <h2 class="card-title" style="font-size:19px;">Painel LM</h2>
        </div>
        <button type="button" class="btn btn-sm btn-secondary" data-action="close-painel-lm">
          ← Voltar
        </button>
      </div>

      <!-- Resumo do Ciclo de 8 Semanas + Controle de Semana -->
      <section class="card-dark">
        <div class="row-between">
          <div>
            <div class="section-label" style="color:#93C5FD;">Periodização • Virada Auto na Segunda</div>
            <h2 class="card-title">Ciclo ${state.athlete.cycle} — Semana ${state.athlete.week} de ${state.athlete.totalWeeks}</h2>
            <p class="card-sub">${totalSessions} ${totalSessions === 1 ? 'sessão concluída' : 'sessões concluídas'} • Fila Flutuante 5x (ABC)</p>
          </div>
          <div style="text-align:right;">
            <span style="font-size:22px;font-weight:800;color:#60A5FA;font-variant-numeric:tabular-nums;">${cyclePct}%</span>
          </div>
        </div>
        <div class="progress-track" style="margin-top:12px;">
          <div class="progress-fill" style="width:${cyclePct}%"></div>
        </div>

        <div style="display:flex;gap:6px;margin-top:12px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" style="flex:1;background:rgba(255,255,255,0.1);color:#F8FAFC;border:1px solid rgba(255,255,255,0.18);" data-action="step-week-prev" ${state.athlete.week <= 1 ? 'disabled style="opacity:0.4;flex:1;background:rgba(255,255,255,0.08);color:#F8FAFC;"' : ''}>
            ◀ Sem. Anterior
          </button>
          <button type="button" class="btn btn-sm" style="flex:1;background:rgba(255,255,255,0.1);color:#F8FAFC;border:1px solid rgba(255,255,255,0.18);" data-action="step-week-next">
            Próx. Sem. ▶
          </button>
        </div>

        <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
          ${state.athlete.week > 1 ? `
            <button type="button" class="btn btn-sm" style="flex:1;background:rgba(59,130,246,0.28);color:#EFF6FF;border:1px solid rgba(96,165,250,0.4);" data-action="jump-week-1">
              ↩ Voltar para Sem. 1
            </button>
          ` : ''}
          <button type="button" class="btn btn-sm" style="flex:1;background:rgba(255,255,255,0.08);color:#CBD5E1;border:1px solid rgba(255,255,255,0.15);" data-action="confirm-reset-cycle">
            🔄 Reiniciar Ciclo do Zero
          </button>
        </div>
      </section>

      <!-- Modo Viagem -->
      <section class="card">
        <div class="row-between">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Proteção da Fila & PRs</div>
            <h3 class="card-title">✈️ Modo Viagem</h3>
            <p class="card-sub">Congela a fila flutuante e aplica readaptação (-10%) se ficar &gt; 5 dias fora.</p>
          </div>
          <label class="ios-toggle" aria-label="Ativar ou desativar Modo Viagem">
            <input type="checkbox" id="travel-mode-toggle" ${state.travelMode.active ? 'checked' : ''} />
            <span class="ios-toggle-slider"></span>
          </label>
        </div>

        ${state.travelMode.active ? `
          <div class="divider" style="margin:12px 0;"></div>
          <div class="section-label">Tipo de Treino na Viagem</div>
          <div class="cardio-pills" style="margin:6px 0 0;">
            <button type="button" class="cardio-pill ${state.travelMode.style === 'hotel' ? 'active' : ''}" data-action="set-travel-style" data-style="hotel">
              🏨 Com Academia de Hotel
            </button>
            <button type="button" class="cardio-pill ${state.travelMode.style === 'bodyweight' ? 'active' : ''}" data-action="set-travel-style" data-style="bodyweight">
              🤸 Sem Academia (Calistenia)
            </button>
          </div>
        ` : ''}
      </section>

      <!-- Backup JSON & Persistência Offline -->
      <section class="card">
        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Segurança dos Dados (IndexedDB)</div>
            <h3 class="card-title">Backup Local (.json)</h3>
          </div>
          <span class="badge ${backupStatus.isAlert ? 'badge-amber' : backupStatus.days === null ? 'badge-slate' : 'badge-emerald'}">
            ${backupStatus.label}
          </span>
        </div>

        ${backupStatus.isAlert ? `
          <div class="alert-soft" style="margin-bottom:10px;">
            ⚠️ Faz mais de 15 dias desde seu último backup. Exporte uma cópia de segurança para seu iCloud Drive.
          </div>
        ` : ''}

        <p class="card-sub" style="margin-bottom:12px;">
          Seus treinos e arquivos ficam salvos automaticamente no iPhone (mesmo sem internet). Use o backup quando quiser guardar uma cópia extra.
        </p>

        <div class="kpi-grid-2">
          <button type="button" class="btn btn-primary btn-sm" data-action="export-backup">
            [↑] Exportar Backup (.json)
          </button>
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
            [↓] Restaurar Backup (.json)
            <input type="file" id="restore-backup-input" accept=".json,application/json" style="display:none;" />
          </label>
        </div>

        <div class="divider" style="margin:12px 0;"></div>
        <div class="section-label">Preparação para Nuvem (Opcional)</div>
        <div style="display:flex;gap:8px;">
          <input
            type="email"
            id="cloud-email-input"
            class="text-field"
            style="height:38px;font-size:13px;"
            placeholder="seu-email@icloud.com"
            value="${escapeHtml(state.backup.cloudEmail || '')}"
          />
          <button type="button" class="btn btn-sm btn-soft-cobalt" data-action="save-cloud-email">Salvar</button>
        </div>
      </section>

      <!-- Conexão Garmin via Intervals.icu -->
      <section class="card">
        <div class="card-header" style="margin-bottom:8px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;">Integrações Automáticas</div>
            <h3 class="card-title">⌚ Garmin API / Intervals.icu</h3>
          </div>
          <span class="badge ${state.integrations.garminViaIntervals ? 'badge-emerald' : 'badge-slate'}">
            ${state.integrations.garminViaIntervals ? 'Ativo' : 'Manual'}
          </span>
        </div>

        <div class="info-soft" style="margin-bottom:12px;">
          <strong>Como conectar seu Garmin em 2 passos:</strong><br/>
          1. Crie sua conta gratuita em <strong>intervals.icu</strong> e conecte o Garmin Connect em <em>Settings → Connections</em>.<br/>
          2. Em <em>Settings → Developer Settings</em>, copie seu <strong>Athlete ID</strong> (ex: <code>i123456</code>) e sua <strong>API Key</strong> e cole abaixo.
        </div>

        <div class="stack-sm">
          <div>
            <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Intervals.icu Athlete ID</label>
            <input
              type="text"
              id="intervals-athlete-id"
              class="text-field"
              style="height:40px;"
              placeholder="Ex: i123456"
              value="${escapeHtml(state.integrations.intervalsAthleteId || '')}"
            />
          </div>
          <div>
            <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Intervals.icu API Key</label>
            <input
              type="password"
              id="intervals-api-key"
              class="text-field"
              style="height:40px;"
              placeholder="Cole sua API Key aqui"
              value="${escapeHtml(state.integrations.intervalsApiKey || '')}"
            />
          </div>
          <div class="kpi-grid-2" style="margin-top:4px;">
            <button type="button" class="btn btn-sm btn-secondary" data-action="save-intervals">Salvar Chaves</button>
            <button type="button" class="btn btn-sm btn-primary" data-action="sync-intervals">🔄 Sincronizar Agora</button>
          </div>
          <div class="muted" style="margin-top:2px;">Status: ${escapeHtml(state.integrations.lastSyncStatus)}</div>
        </div>
      </section>

      <!-- Leitor Automático IA (Google Gemini — Grátis no AI Studio) -->
      <section class="card">
        <div class="card-header" style="margin-bottom:8px;">
          <div>
            <div class="section-label" style="margin-bottom:2px;color:#1D4ED8;">Leitura de Prints & Strong Base</div>
            <h3 class="card-title">✨ Leitor Automático IA (Gemini)</h3>
          </div>
          <span class="badge ${state.integrations.geminiApiKey ? 'badge-emerald' : 'badge-slate'}">
            ${state.integrations.geminiApiKey ? 'Chave Salva' : 'Opcional'}
          </span>
        </div>

        <div class="info-soft" style="margin-bottom:12px;">
          <strong>Para transcrever prints de WODs e ler PDFs da Strong Base automaticamente:</strong><br/>
          1. Acesse <strong>aistudio.google.com/apikey</strong> (gratuito com sua conta Google) e clique em <em>Create API Key</em>.<br/>
          2. Cole a chave abaixo — ela fica salva <strong>somente no seu iPhone</strong>.
        </div>

        <div class="stack-sm">
          <div>
            <label class="muted" style="display:block;margin-bottom:4px;font-weight:700;">Google Gemini API Key</label>
            <input
              type="password"
              id="gemini-api-key"
              class="text-field"
              style="height:40px;"
              placeholder="Cole sua chave AQ... ou AIza... aqui"
              value="${escapeHtml(state.integrations.geminiApiKey || '')}"
            />
          </div>
          <div class="kpi-grid-2" style="margin-top:4px;">
            <button type="button" class="btn btn-sm btn-secondary" data-action="save-gemini-key">Salvar Chave</button>
            <button type="button" class="btn btn-sm btn-primary" data-action="test-gemini-key">🧪 Testar Chave IA</button>
          </div>
          ${state.integrations.geminiStatus ? `<div class="muted" style="margin-top:2px;line-height:1.35;">Status IA: ${escapeHtml(state.integrations.geminiStatus)}</div>` : ''}
        </div>
      </section>
    </div>
  `;
}
