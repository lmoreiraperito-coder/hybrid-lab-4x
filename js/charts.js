// Clean, responsive, Apple-grade inline SVG charts (Zero external CDN dependencies)

/**
 * Renders the Load Progression Line Chart (Sem. 1 -> Sem. 6) with modality-matched strokeColor.
 */
export function renderLineChartSVG(points, unit = 'kg', strokeColor = '#1D4ED8') {
  const width = 340;
  const height = 190;
  const padL = 42;
  const padR = 18;
  const padT = 26;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const valid = points.filter((p) => p.value !== null && p.value !== undefined);
  if (valid.length === 0) {
    return `<div class="muted" style="text-align:center;padding:30px 0;">Registre séries para visualizar a curva de evolução.</div>`;
  }

  const values = valid.map((p) => p.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = Math.max(4, rawMax - rawMin);
  const minVal = Math.max(0, Math.floor(rawMin - span * 0.25));
  const maxVal = Math.ceil(rawMax + span * 0.25);

  const getX = (idx) => padL + (points.length <= 1 ? plotW / 2 : (idx / (points.length - 1)) * plotW);
  const getY = (val) => padT + plotH - ((val - minVal) / Math.max(1, maxVal - minVal)) * plotH;

  // Horizontal grid lines (4 steps)
  let gridHtml = '';
  for (let i = 0; i <= 3; i++) {
    const ratio = i / 3;
    const y = padT + ratio * plotH;
    const labelVal = Math.round(maxVal - ratio * (maxVal - minVal));
    gridHtml += `
      <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="3 3" stroke-width="1" />
      <text x="${padL - 7}" y="${y + 4}" text-anchor="end" font-size="10" font-weight="600" fill="#64748B">${labelVal}</text>
    `;
  }

  // Build polyline & gradient area for valid points
  const plotted = points
    .map((p, idx) => ({ ...p, idx, x: getX(idx), y: p.value !== null ? getY(p.value) : null }))
    .filter((p) => p.y !== null);

  const linePath = plotted.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = plotted.length >= 2
    ? `${linePath} L ${plotted[plotted.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${plotted[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
    : '';

  // Dashed projection line toward future weeks if available
  let projLine = '';
  if (plotted.length >= 2) {
    const last = plotted[plotted.length - 1];
    const prev = plotted[plotted.length - 2];
    const slope = (last.value - prev.value) / Math.max(1, last.idx - prev.idx);
    const futurePoints = points
      .map((p, idx) => ({ idx, x: getX(idx) }))
      .filter((p) => p.idx > last.idx);
    if (futurePoints.length > 0 && slope > 0) {
      const targetIdx = futurePoints[futurePoints.length - 1].idx;
      const projVal = Math.min(maxVal, last.value + slope * (targetIdx - last.idx) * 0.7);
      projLine = `<line x1="${last.x.toFixed(1)}" y1="${last.y.toFixed(1)}" x2="${getX(targetIdx).toFixed(1)}" y2="${getY(projVal).toFixed(1)}" stroke="${strokeColor}" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="5 4" />`;
    }
  }

  const xLabels = points
    .map((p, idx) => `<text x="${getX(idx).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="10" font-weight="600" fill="#64748B">${p.label}</text>`)
    .join('');

  const gradId = `lineGrad_${strokeColor.replace(/[^a-zA-Z0-9]/g, '')}`;
  const dots = plotted
    .map((p, i) => {
      const isLast = i === plotted.length - 1;
      const isFirst = p.idx === 0;
      const labelX = isFirst ? p.x + 6 : p.x;
      const anchor = isFirst ? 'start' : 'middle';
      return `
        <g>
          ${isLast ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="8" fill="${strokeColor}" fill-opacity="0.16" />` : ''}
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isLast ? 4.8 : 3.8}" fill="${isLast ? strokeColor : '#FFFFFF'}" stroke="${strokeColor}" stroke-width="2.4" />
          <text x="${labelX.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="${anchor}" font-size="10.5" font-weight="700" fill="#0F172A">${String(p.value).replace('.', ',')}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block;overflow:visible;" role="img" aria-label="Gráfico de evolução de carga">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.22" />
          <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      ${gridHtml}
      ${areaPath ? `<path d="${areaPath}" fill="url(#${gradId})" />` : ''}
      ${projLine}
      <path d="${linePath}" fill="none" stroke="${strokeColor}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
      ${dots}
      ${xLabels}
    </svg>
  `;
}

/**
 * Renders a Multi-Line Colored Chart for General Evolution (one distinct color per modality:
 * Musculação = Emerald #059669, LPO = Amber #D97706, CrossFit = Violet #7C3AED, Cardio = Cobalt #1D4ED8).
 */
export function renderMultiLineChartSVG(weekLabels = [], seriesList = []) {
  const width = 340;
  const height = 196;
  const padL = 36;
  const padR = 18;
  const padT = 24;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const activeSeries = (seriesList || []).filter((s) =>
    (s.points || []).some((p) => p.value !== null && p.value !== undefined && p.value > 0)
  );

  if (activeSeries.length === 0) {
    return `<div class="muted" style="text-align:center;padding:30px 0;">Registre treinos para visualizar a evolução colorida por modalidade.</div>`;
  }

  const allVals = activeSeries.flatMap((s) => s.points.map((p) => p.value).filter((v) => v !== null && v !== undefined));
  const rawMax = Math.max(3, ...allVals);
  const maxVal = Math.ceil(rawMax + 1);
  const minVal = 0;

  const totalSlots = Math.max(1, weekLabels.length);
  const getX = (idx) => padL + (totalSlots <= 1 ? plotW / 2 : (idx / (totalSlots - 1)) * plotW);
  const getY = (val) => padT + plotH - ((val - minVal) / Math.max(1, maxVal - minVal)) * plotH;

  // Horizontal grid lines
  const gridSteps = Math.min(4, maxVal);
  let gridHtml = '';
  for (let i = 0; i <= gridSteps; i++) {
    const ratio = i / gridSteps;
    const y = padT + ratio * plotH;
    const labelVal = Math.round(maxVal - ratio * (maxVal - minVal));
    gridHtml += `
      <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="3 3" stroke-width="1" />
      <text x="${padL - 7}" y="${y + 4}" text-anchor="end" font-size="10" font-weight="600" fill="#64748B">${labelVal}</text>
    `;
  }

  const xLabels = weekLabels
    .map((lbl, idx) => `<text x="${getX(idx).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="10" font-weight="600" fill="#64748B">${lbl}</text>`)
    .join('');

  // Track occupied (weekIdx, value) slots so identical counts don't hide each other!
  const collisionTracker = new Map();

  const seriesHtml = activeSeries
    .map((s) => {
      const plotted = s.points
        .map((p, idx) => {
          if (p.value === null || p.value === undefined) return null;
          const colKey = `${idx}_${p.value}`;
          const dupCount = collisionTracker.get(colKey) || 0;
          collisionTracker.set(colKey, dupCount + 1);
          const dx = dupCount === 0 ? 0 : dupCount % 2 === 1 ? 5 : -5;
          const dy = dupCount === 0 ? 0 : -dupCount * 2.5;
          return {
            ...p,
            idx,
            x: getX(idx) + dx,
            y: getY(p.value) + dy,
            labelOffsetY: -9 - dupCount * 11
          };
        })
        .filter(Boolean);

      const linePath = plotted.length >= 2
        ? plotted.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
        : '';

      const dotsHtml = plotted
        .map((p, i) => {
          const isLast = i === plotted.length - 1;
          return `
            <g>
              ${isLast ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="7" fill="${s.color}" fill-opacity="0.16" />` : ''}
              <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isLast ? 4.4 : 3.6}" fill="${isLast ? s.color : '#FFFFFF'}" stroke="${s.color}" stroke-width="2.3" />
              <text x="${p.x.toFixed(1)}" y="${(p.y + p.labelOffsetY).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="800" fill="${s.color}">${p.value}</text>
            </g>
          `;
        })
        .join('');

      return `
        <g>
          ${linePath ? `<path d="${linePath}" fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />` : ''}
          ${dotsHtml}
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block;overflow:visible;" role="img" aria-label="Gráfico colorido de evolução por modalidade">
      ${gridHtml}
      ${seriesHtml}
      ${xLabels}
    </svg>
  `;
}

/**
 * Renders Volume Semanal (Stacked Strength + Core sets) & PSE Curve Combo Chart (Photo 2!)
 */
export function renderVolumePseComboSVG(rows = []) {
  const width = 340;
  const height = 175;
  const padL = 16;
  const padR = 16;
  const padT = 26;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const hasAny = rows.some((r) => r.strengthSets > 0 || r.coreSets > 0 || r.avgPse !== null);
  if (!hasAny) {
    return `<div class="muted" style="text-align:center;padding:24px 0;">Conclua treinos com check-out de PSE para visualizar o Volume Semanal & PSE.</div>`;
  }

  const maxSets = Math.max(20, ...rows.map((r) => (r.strengthSets || 0) + (r.coreSets || 0)));
  const count = Math.max(1, rows.length);
  const slotW = plotW / count;
  const barW = Math.min(34, slotW * 0.54);

  const barsHtml = rows
    .map((r, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const total = (r.strengthSets || 0) + (r.coreSets || 0);
      const totalH = (total / maxSets) * (plotH * 0.82);
      const strH = (r.strengthSets / Math.max(1, total)) * totalH;
      const coreH = totalH - strH;
      const yBottom = padT + plotH;
      const yStr = yBottom - strH;
      const yCore = yStr - coreH;

      return `
        <g>
          ${total > 0 ? `
            <rect x="${(cx - barW / 2).toFixed(1)}" y="${yCore.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, coreH + strH).toFixed(1)}" rx="6" fill="#93C5FD" />
            <rect x="${(cx - barW / 2).toFixed(1)}" y="${yStr.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, strH).toFixed(1)}" rx="4" fill="#1D4ED8" />
          ` : `
            <rect x="${(cx - barW / 2).toFixed(1)}" y="${(yBottom - 6).toFixed(1)}" width="${barW.toFixed(1)}" height="6" rx="3" fill="#E2E8F0" />
          `}
          <text x="${cx.toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="10" font-weight="600" fill="#64748B">${r.label}</text>
        </g>
      `;
    })
    .join('');

  const psePts = rows
    .map((r, idx) => {
      if (r.avgPse === null || r.avgPse === undefined) return null;
      const cx = padL + slotW * idx + slotW / 2;
      const y = padT + plotH - (Math.min(10, Math.max(0, r.avgPse)) / 10) * (plotH * 0.88);
      return { cx, y, val: r.avgPse };
    })
    .filter(Boolean);

  const psePath = psePts.length >= 2
    ? psePts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
    : '';

  const pseDots = psePts
    .map(
      (p) => `
        <g>
          <circle cx="${p.cx.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="#0F172A" stroke="#FFFFFF" stroke-width="1.8" />
          <text x="${p.cx.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0F172A">${String(p.val).replace('.', ',')}</text>
        </g>
      `
    )
    .join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block;overflow:visible;" role="img" aria-label="Volume Semanal e PSE Médio">
      <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="#E2E8F0" stroke-width="1" />
      ${barsHtml}
      ${psePath ? `<path d="${psePath}" fill="none" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
      ${pseDots}
    </svg>
  `;
}

/**
 * Renders the 5-axis Radar (Spider) Chart: Stress vs. Articular Recovery
 */
export function renderRadarChartSVG(axes) {
  const size = 276;
  const cx = size / 2;
  const cy = size / 2 + 4;
  const radius = 86;
  const count = axes.length;

  const angleFor = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / count;
  const pointAt = (i, pct) => {
    const a = angleFor(i);
    const r = (pct / 100) * radius;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };

  // Concentric pentagon webs (25%, 50%, 75%, 100%)
  const rings = [25, 50, 75, 100]
    .map((pct) => {
      const pts = axes.map((_, i) => pointAt(i, pct).map((v) => v.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="${pct === 100 ? '' : '3 3'}" />`;
    })
    .join('');

  // Spokes + axis labels
  const spokesAndLabels = axes
    .map((axis, i) => {
      const [ex, ey] = pointAt(i, 100);
      const [lx, ly] = pointAt(i, 126);
      const anchor = Math.abs(lx - cx) < 12 ? 'middle' : lx > cx ? 'start' : 'end';
      return `
        <line x1="${cx}" y1="${cy}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#E2E8F0" stroke-width="1" />
        <text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="${anchor}" font-size="11" font-weight="700" fill="#0F172A">${axis.label}</text>
      `;
    })
    .join('');

  const recoveryPoly = axes
    .map((a, i) => pointAt(i, a.recovery).map((v) => v.toFixed(1)).join(','))
    .join(' ');

  const stressPoly = axes
    .map((a, i) => pointAt(i, a.stress).map((v) => v.toFixed(1)).join(','))
    .join(' ');

  const recoveryDots = axes
    .map((a, i) => {
      const [x, y] = pointAt(i, a.recovery);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="1.5" />`;
    })
    .join('');

  const stressDots = axes
    .map((a, i) => {
      const [x, y] = pointAt(i, a.stress);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="#EF4444" stroke="#FFFFFF" stroke-width="1.5" />`;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:295px;margin:0 auto;display:block;overflow:visible;" role="img" aria-label="Gráfico de radar articular">
      ${rings}
      ${spokesAndLabels}
      <polygon points="${recoveryPoly}" fill="rgba(29, 78, 216, 0.22)" stroke="#1D4ED8" stroke-width="2.2" stroke-linejoin="round" />
      <polygon points="${stressPoly}" fill="rgba(239, 68, 68, 0.18)" stroke="#EF4444" stroke-width="2" stroke-dasharray="4 3" stroke-linejoin="round" />
      ${recoveryDots}
      ${stressDots}
    </svg>
    <div style="display:flex;justify-content:center;gap:16px;margin-top:6px;font-size:11.5px;font-weight:700;">
      <span style="display:inline-flex;align-items:center;gap:6px;color:#1D4ED8;">
        <span style="width:10px;height:10px;border-radius:3px;background:#1D4ED8;"></span> Recuperação Articular
      </span>
      <span style="display:inline-flex;align-items:center;gap:6px;color:#EF4444;">
        <span style="width:10px;height:10px;border-radius:3px;background:#EF4444;"></span> Estresse / Dor
      </span>
    </div>
  `;
}

/**
 * Renders Weekly Volume Bar Chart by Movement Pattern
 */
export function renderVolumeBarChartHTML(bars) {
  const maxVal = Math.max(12, ...bars.map((b) => Math.max(b.sets, b.target)));
  return `
    <div class="stack-sm">
      ${bars
        .map((b) => {
          const pct = Math.min(100, Math.round((b.sets / maxVal) * 100));
          const targetPct = Math.min(100, Math.round((b.target / maxVal) * 100));
          return `
            <div>
              <div class="row-between" style="font-size:12px;margin-bottom:4px;">
                <span style="font-weight:700;color:#0F172A;">${b.label}</span>
                <span style="font-weight:700;color:#1D4ED8;font-variant-numeric:tabular-nums;">${b.sets} séries <span class="muted" style="font-weight:500;">/ meta ${b.target}</span></span>
              </div>
              <div style="position:relative;height:10px;background:#E2E8F0;border-radius:999px;overflow:hidden;">
                <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#1D4ED8 0%,#3B82F6 100%);border-radius:999px;transition:width 0.35s ease;"></div>
                <div style="position:absolute;left:${targetPct}%;top:0;bottom:0;width:2px;background:#0F172A;opacity:0.35;" title="Meta semanal"></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}
