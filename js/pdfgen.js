// Pure-JS lightweight PDF 1.4 generator (Zero external dependencies, WinAnsi Latin-1 support)
// Compiles permanent CrossFit workout logs into a clean Strong Base-style spreadsheet PDF.

function toWinAnsiBytes(str = '') {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    let b = 0x3f; // '?'
    if (code >= 0x20 && code <= 0x7e) {
      b = code;
    } else if (code >= 0xa0 && code <= 0xff) {
      b = code;
    } else if (code === 0x2022) {
      b = 0x95; // bullet •
    } else if (code === 0x2013) {
      b = 0x96; // en-dash –
    } else if (code === 0x2014) {
      b = 0x97; // em-dash —
    } else if (code === 0x2018 || code === 0x2019) {
      b = 0x27; // apostrophe
    } else if (code === 0x201c || code === 0x201d) {
      b = 0x22; // quotes
    } else {
      continue; // skip emojis cleanly in PDF text stream
    }
    // Escape PDF literal string special characters: ( ) \
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      bytes.push(0x5c);
    }
    bytes.push(b);
  }
  return bytes;
}

function asciiBytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    out.push(str.charCodeAt(i) & 0xff);
  }
  return out;
}

function wrapText(text, maxChars = 76) {
  const paragraphs = String(text || '').split(/\r?\n/);
  const lines = [];
  paragraphs.forEach((p) => {
    const words = p.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return;
    let cur = '';
    words.forEach((w) => {
      if ((cur + ' ' + w).trim().length <= maxChars) {
        cur = (cur + ' ' + w).trim();
      } else {
        if (cur) lines.push(cur);
        cur = w.length > maxChars ? w.slice(0, maxChars) : w;
      }
    });
    if (cur) lines.push(cur);
  });
  return lines;
}

function buildPageStream(commands) {
  const bytes = [];
  commands.forEach((cmd) => {
    if (typeof cmd === 'string') {
      bytes.push(...asciiBytes(cmd + '\n'));
    } else if (cmd && cmd.type === 'text') {
      bytes.push(
        ...asciiBytes(`BT /${cmd.font || 'F1'} ${cmd.size || 10} Tf ${cmd.color || '0.06 0.09 0.16 rg'} ${cmd.x.toFixed(1)} ${cmd.y.toFixed(1)} Td (`)
      );
      bytes.push(...toWinAnsiBytes(cmd.value));
      bytes.push(...asciiBytes(') Tj ET\n'));
    }
  });
  return new Uint8Array(bytes);
}

/**
 * Generates a real binary PDF (ArrayBuffer) from state.crossfitArchive
 * formatted like a clean Strong Base training sheet.
 */
export function generateCrossfitArchivePdf(entries = [], meta = {}) {
  const cycle = meta.cycle || 1;
  const athleteName = meta.athleteName || 'LM';
  const generatedDate = new Date().toLocaleDateString('pt-BR');

  // A4 dimensions in PDF points: 595 x 842
  const pages = [];
  let cmds = [];
  let y = 800;

  const startNewPage = (isFirst = false) => {
    if (cmds.length > 0) {
      pages.push(buildPageStream(cmds));
    }
    cmds = [];

    // Dark Navy Header Band
    cmds.push('0.06 0.09 0.16 rg 0 778 595 64 re f');
    cmds.push('0.11 0.31 0.85 rg 0 774 595 4 re f');

    cmds.push({
      type: 'text',
      font: 'F2',
      size: 16,
      color: '0.96 0.97 0.98 rg',
      x: 36,
      y: 812,
      value: 'HYBRID LAB • 4X — PLANILHA DE CROSSFIT'
    });
    cmds.push({
      type: 'text',
      font: 'F1',
      size: 9.5,
      color: '0.75 0.85 0.99 rg',
      x: 36,
      y: 794,
      value: `Atleta: ${athleteName} • Ciclo ${cycle} • Gerado em ${generatedDate} • ${entries.length} treinos registrados`
    });

    y = 750;
    if (isFirst) {
      cmds.push({
        type: 'text',
        font: 'F2',
        size: 10,
        color: '0.11 0.31 0.85 rg',
        x: 36,
        y,
        value: 'HISTORICO PERMANENTE PARA COMPARACAO DE WODS, CARGAS E TEMPOS'
      });
      y -= 18;
    }

    // Table header bar
    cmds.push('0.94 0.96 0.99 rg 32 ' + (y - 6) + ' 531 20 re f');
    cmds.push('0.85 0.88 0.92 RG 0.6 w 32 ' + (y - 6) + ' 531 20 re S');
    cmds.push({ type: 'text', font: 'F2', size: 8.5, color: '0.20 0.25 0.33 rg', x: 38, y: y + 1, value: 'DATA / SEM' });
    cmds.push({ type: 'text', font: 'F2', size: 8.5, color: '0.20 0.25 0.33 rg', x: 112, y: y + 1, value: 'TREINO / WOD REGISTRADO' });
    cmds.push({ type: 'text', font: 'F2', size: 8.5, color: '0.20 0.25 0.33 rg', x: 428, y: y + 1, value: 'RESULTADO / TEMPO / PSE' });
    y -= 22;
  };

  startNewPage(true);

  if (entries.length === 0) {
    cmds.push({
      type: 'text',
      font: 'F1',
      size: 10.5,
      color: '0.35 0.40 0.48 rg',
      x: 38,
      y: y - 10,
      value: 'Nenhum treino de CrossFit registrado ainda. Use "+ Exercicio -> CrossFit" para adicionar seu primeiro WOD.'
    });
  } else {
    entries.forEach((item, idx) => {
      const descLines = wrapText(item.description || '', 54);
      const rowHeight = Math.max(38, 22 + descLines.length * 12 + 8);

      if (y - rowHeight < 52) {
        startNewPage(false);
      }

      // Alternating soft row fill
      if (idx % 2 === 1) {
        cmds.push(`0.98 0.99 1.00 rg 32 ${(y - rowHeight + 10).toFixed(1)} 531 ${rowHeight.toFixed(1)} re f`);
      }
      // Subtle bottom divider
      cmds.push(`0.88 0.91 0.94 RG 0.5 w 32 ${(y - rowHeight + 10).toFixed(1)} m 563 ${(y - rowHeight + 10).toFixed(1)} l S`);

      const dateBr = item.date && item.date.length >= 10
        ? `${item.date.slice(8, 10)}/${item.date.slice(5, 7)}/${item.date.slice(2, 4)}`
        : (item.date || '-');

      cmds.push({ type: 'text', font: 'F2', size: 9, color: '0.06 0.09 0.16 rg', x: 38, y, value: dateBr });
      cmds.push({ type: 'text', font: 'F1', size: 8, color: '0.40 0.45 0.55 rg', x: 38, y: y - 12, value: `C${item.cycle || 1} • Sem.${item.week || 1} (${item.dayKey || '-'})` });

      // Title
      cmds.push({
        type: 'text',
        font: 'F2',
        size: 9.5,
        color: '0.11 0.31 0.85 rg',
        x: 112,
        y,
        value: (item.title || 'WOD CrossFit').slice(0, 48)
      });

      // Description lines
      let ly = y - 13;
      descLines.forEach((line) => {
        cmds.push({ type: 'text', font: 'F1', size: 8.5, color: '0.20 0.25 0.33 rg', x: 112, y: ly, value: line });
        ly -= 12;
      });

      // Result / Duration / PSE column
      const scoreText = item.score ? item.score.slice(0, 22) : 'Registrado';
      cmds.push({ type: 'text', font: 'F2', size: 8.8, color: '0.06 0.09 0.16 rg', x: 428, y, value: scoreText });
      const metaLine = `${item.durationMin ? `${item.durationMin} min` : '-'}${item.pse ? ` • PSE ${item.pse}/10` : ''}`;
      cmds.push({ type: 'text', font: 'F1', size: 8, color: '0.40 0.45 0.55 rg', x: 428, y: y - 12, value: metaLine });

      y -= rowHeight;
    });
  }

  // Footer note on last page
  cmds.push({
    type: 'text',
    font: 'F1',
    size: 8,
    color: '0.45 0.50 0.58 rg',
    x: 36,
    y: 26,
    value: 'Hybrid Lab • 4x — Documento gerado offline no dispositivo. Prints semanais podem ser limpos sem perder este historico.'
  });

  pages.push(buildPageStream(cmds));

  // Assemble valid PDF 1.4 binary with exact byte offsets
  const objects = [];
  // Obj 1: Catalog
  objects.push(asciiBytes('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));
  // Obj 2: Pages (kids filled after knowing page obj numbers)
  const pageObjNums = pages.map((_, i) => 5 + i * 2);
  objects.push(
    asciiBytes(`2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`)
  );
  // Obj 3: Helvetica Regular with WinAnsiEncoding
  objects.push(
    asciiBytes('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n')
  );
  // Obj 4: Helvetica Bold with WinAnsiEncoding
  objects.push(
    asciiBytes('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n')
  );

  // Page & Content objects
  pages.forEach((streamBytes, i) => {
    const pageNum = 5 + i * 2;
    const contentNum = pageNum + 1;
    objects.push(
      asciiBytes(
        `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`
      )
    );
    const header = asciiBytes(`${contentNum} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    const footer = asciiBytes('\nendstream\nendobj\n');
    const combined = new Uint8Array(header.length + streamBytes.length + footer.length);
    combined.set(header, 0);
    combined.set(streamBytes, header.length);
    combined.set(footer, header.length + streamBytes.length);
    objects.push(Array.from(combined));
  });

  const pdfBytes = [];
  pdfBytes.push(...asciiBytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));

  const offsets = [0];
  objects.forEach((obj) => {
    offsets.push(pdfBytes.length);
    pdfBytes.push(...obj);
  });

  const xrefStart = pdfBytes.length;
  pdfBytes.push(...asciiBytes(`xref\n0 ${objects.length + 1}\n`));
  pdfBytes.push(...asciiBytes('0000000000 65535 f \n'));
  for (let i = 1; i <= objects.length; i++) {
    const offStr = String(offsets[i]).padStart(10, '0');
    pdfBytes.push(...asciiBytes(`${offStr} 00000 n \n`));
  }

  pdfBytes.push(
    ...asciiBytes(
      `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
    )
  );

  return new Uint8Array(pdfBytes).buffer;
}
