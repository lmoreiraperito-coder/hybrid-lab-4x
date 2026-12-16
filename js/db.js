// Robust IndexedDB persistence layer for Hybrid Lab • 4x
// Stores full application state AND binary PDF documents offline on iOS Safari.

const DB_NAME = 'HybridLab4xDB';
const DB_VERSION = 1;
const STORE_STATE = 'app_state';
const STORE_PDFS = 'pdf_library';
const FALLBACK_LS_KEY = 'hybrid_lab_4x_state_mirror';

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PDFS)) {
        db.createObjectStore(STORE_PDFS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAppState() {
  try {
    const db = await openDB();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readonly');
      const store = tx.objectStore(STORE_STATE);
      const req = store.get('main');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (record && record.data) {
      return record.data;
    }
  } catch (err) {
    console.warn('IndexedDB read fallback to localStorage:', err);
  }

  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.warn('localStorage fallback failed:', err);
  }
  return null;
}

export async function saveAppState(state) {
  // Always keep lightweight mirror in localStorage for instant resilience
  try {
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(state));
  } catch (_) {
    // Ignore quota error on mirror
  }

  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readwrite');
      const store = tx.objectStore(STORE_STATE);
      store.put({ id: 'main', data: state, updatedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB save warning:', err);
  }
}

// ==================== PDF LIBRARY (IndexedDB Blobs) ====================
export async function listUserPdfs() {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PDFS, 'readonly');
      const store = tx.objectStore(STORE_PDFS);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Failed to list PDFs:', err);
    return [];
  }
}

export async function saveUserPdf(file, category = 'Planilha / PDF') {
  const db = await openDB();
  const buffer = await file.arrayBuffer();
  const entry = {
    id: `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    kind: 'pdf',
    name: file.name,
    category,
    size: file.size,
    sizeLabel: formatBytes(file.size),
    addedAt: new Date().toISOString().slice(0, 10),
    mimeType: file.type || 'application/pdf',
    buffer
  };

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PDFS, 'readwrite');
    const store = tx.objectStore(STORE_PDFS);
    store.put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return entry;
}

/**
 * Compresses an image/screenshot from the iPhone gallery via HTML5 Canvas
 * (max width 1280px, JPEG 0.80) so weekly CrossFit prints stay ultra-light (~150 KB).
 */
async function compressImageFile(file, maxWidth = 1280, quality = 0.8) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    image.src = dataUrl;
  });

  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const blob = await new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
  });

  if (!blob) {
    const rawBuf = await file.arrayBuffer();
    return { buffer: rawBuf, size: file.size, mimeType: file.type || 'image/jpeg' };
  }
  const buffer = await blob.arrayBuffer();
  return { buffer, size: blob.size, mimeType: 'image/jpeg' };
}

export async function saveCrossfitPrint(file) {
  const db = await openDB();
  const compressed = await compressImageFile(file, 1280, 0.8);
  const now = Date.now();
  const entry = {
    id: `print_${now}_${Math.random().toString(36).slice(2, 7)}`,
    kind: 'cf_print',
    name: file.name || 'Print Treino.jpg',
    category: 'Quadro da Semana',
    size: compressed.size,
    sizeLabel: formatBytes(compressed.size),
    addedAt: new Date(now).toISOString().slice(0, 10),
    createdAtMs: now,
    mimeType: compressed.mimeType,
    buffer: compressed.buffer
  };

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PDFS, 'readwrite');
    const store = tx.objectStore(STORE_PDFS);
    store.put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return entry;
}

/**
 * Automatically purges weekly prints older than maxAgeDays (default 8 days).
 * Keeps Sunday-night uploads alive for the whole Mon-Sat week, then cleans them automatically!
 * Never deletes PDFs (Strong Base / generated PDFs).
 */
export async function purgeExpiredWeeklyPrints(maxAgeDays = 8) {
  const all = await listUserPdfs();
  const cutoffMs = Date.now() - maxAgeDays * 86400000;
  const expired = all.filter((item) => {
    if (item.kind !== 'cf_print') return false;
    const ts = item.createdAtMs || (item.addedAt ? new Date(item.addedAt).getTime() : Date.now());
    return ts < cutoffMs;
  });
  if (expired.length === 0) return 0;

  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PDFS, 'readwrite');
    const store = tx.objectStore(STORE_PDFS);
    expired.forEach((p) => store.delete(p.id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return expired.length;
}

export async function clearWeeklyCrossfitPrints() {
  const all = await listUserPdfs();
  const prints = all.filter((item) => item.kind === 'cf_print');
  if (prints.length === 0) return 0;
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PDFS, 'readwrite');
    const store = tx.objectStore(STORE_PDFS);
    prints.forEach((p) => store.delete(p.id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return prints.length;
}

export async function saveGeneratedPdfBuffer(name, buffer, category = 'Planilha CrossFit', replaceId = null) {
  const db = await openDB();
  const entry = {
    id: replaceId || `pdf_cf_${Date.now()}`,
    kind: 'pdf',
    name,
    category,
    size: buffer.byteLength,
    sizeLabel: formatBytes(buffer.byteLength),
    addedAt: new Date().toISOString().slice(0, 10),
    mimeType: 'application/pdf',
    buffer
  };

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PDFS, 'readwrite');
    const store = tx.objectStore(STORE_PDFS);
    store.put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return entry;
}

export function getAcervoTotalSizeLabel(items = []) {
  const total = items.reduce((acc, it) => acc + Number(it.size || 0), 0);
  return formatBytes(total);
}

export async function deleteUserPdf(id) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PDFS, 'readwrite');
    const store = tx.objectStore(STORE_PDFS);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ==================== JSON BACKUP EXPORT / RESTORE ====================
export function createBackupPayload(state) {
  return {
    app: 'Hybrid Lab • 4x',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    state
  };
}

export function downloadBackupFile(state) {
  const nowISO = new Date().toISOString();
  state.backup.lastBackupAt = nowISO;
  const payload = createBackupPayload(state);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = nowISO.slice(0, 10);
  a.href = url;
  a.download = `hybrid-lab-4x-backup-${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return nowISO;
}

export async function parseBackupFile(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const restoredState = parsed?.state || parsed;
  if (!restoredState || !restoredState.queue || !restoredState.athlete) {
    throw new Error('Arquivo JSON inválido ou incompatível com Hybrid Lab • 4x.');
  }
  return restoredState;
}

export function getBackupStatus(lastBackupAt, hasSessions = true) {
  if (!lastBackupAt) {
    return {
      days: null,
      label: hasSessions ? 'Sem backup ainda' : 'Início do ciclo',
      isAlert: false
    };
  }
  const diffMs = Date.now() - new Date(lastBackupAt).getTime();
  const days = Math.max(0, Math.floor(diffMs / 86400000));
  if (days === 0) {
    return { days: 0, label: 'Último backup: Hoje', isAlert: false };
  }
  if (days === 1) {
    return { days: 1, label: 'Último backup: 1 dia atrás', isAlert: false };
  }
  return {
    days,
    label: `Último backup: ${days} dias atrás`,
    isAlert: days > 15
  };
}
