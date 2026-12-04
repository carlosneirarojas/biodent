/**
 * BioDent Tomografías - Sistema Offline-First de Gestión de Radiología Odontológica y Comisiones
 * Almacenamiento 100% Local: LocalStorage + Espejo en IndexedDB sin dependencias externas
 */

const SYSTEM_MODES = {
  tomografias: {
    key: 'tomografias',
    title: 'BioDent Tomografías',
    subtitle: 'Tomografías Cone Beam 3D',
    pageTitle: 'BioDent Tomografías | Control de Tomografías, Comisiones y Egresos',
    badgeClass: 'tomografias',
    allowedPlates: ['Tomografía Cone Beam'],
    defaultPlate: 'Tomografía Cone Beam',
    firebaseUrl: 'https://biodent-sistema-default-rtdb.firebaseio.com/biodent_tomografias_v1.json',
    idbPrefix: 'tomo_',
    filePrefix: 'BioDent_Tomografias',
    storageKeys: {
      RECORDS: 'biodent_tomo_records_v1',
      SAFEGUARD_RECORDS: 'biodent_tomo_records_safeguard_v1',
      EXPENSES: 'biodent_tomo_expenses_v1',
      SAFEGUARD_EXPENSES: 'biodent_tomo_expenses_safeguard_v1',
      DELETED_IDS: 'biodent_tomo_deleted_ids_v1',
      DELETED_EXPENSE_IDS: 'biodent_tomo_deleted_expense_ids_v1',
      DOCTORS: 'biodent_tomo_doctors_v1',
      PROVINCES: 'biodent_tomo_provinces_v1',
      TARIFFS: 'biodent_tomo_tariffs_v1',
      CLOUD_UPDATED_AT: 'biodent_tomo_cloud_updated_at_v1',
      CLEARED_AT: 'biodent_tomo_cleared_at_v1'
    }
  },
  radiografias: {
    key: 'radiografias',
    title: 'BioDent Radiografías',
    subtitle: 'Panorámica y Cefalométrica',
    pageTitle: 'BioDent Radiografías | Control de Radiografías, Comisiones y Egresos',
    badgeClass: 'radiografias',
    allowedPlates: ['Panorámica', 'Cefalométrica'],
    defaultPlate: 'Panorámica',
    firebaseUrl: 'https://biodent-sistema-default-rtdb.firebaseio.com/biodent_radiografias_v1.json',
    idbPrefix: 'radio_',
    filePrefix: 'BioDent_Radiografias',
    storageKeys: {
      RECORDS: 'biodent_radio_records_v1',
      SAFEGUARD_RECORDS: 'biodent_radio_records_safeguard_v1',
      EXPENSES: 'biodent_radio_expenses_v1',
      SAFEGUARD_EXPENSES: 'biodent_radio_expenses_safeguard_v1',
      DELETED_IDS: 'biodent_radio_deleted_ids_v1',
      DELETED_EXPENSE_IDS: 'biodent_radio_deleted_expense_ids_v1',
      DOCTORS: 'biodent_radio_doctors_v1',
      PROVINCES: 'biodent_radio_provinces_v1',
      TARIFFS: 'biodent_radio_tariffs_v1',
      CLOUD_UPDATED_AT: 'biodent_radio_cloud_updated_at_v1',
      CLEARED_AT: 'biodent_radio_cleared_at_v1'
    }
  },
  general: {
    key: 'general',
    title: 'BioDent General (Histórico)',
    subtitle: 'Sistema Unificado',
    pageTitle: 'BioDent General | Sistema Unificado Histórico',
    badgeClass: 'general',
    allowedPlates: ['Panorámica', 'Cefalométrica', 'Periapical', 'Tomografía Cone Beam'],
    defaultPlate: 'Panorámica',
    firebaseUrl: 'https://biodent-sistema-default-rtdb.firebaseio.com/biodent_cloud_v2.json',
    idbPrefix: '',
    filePrefix: 'BioDent_General',
    storageKeys: {
      RECORDS: 'biodent_records_v2',
      SAFEGUARD_RECORDS: 'biodent_records_safeguard_v2',
      EXPENSES: 'biodent_expenses_v2',
      SAFEGUARD_EXPENSES: 'biodent_expenses_safeguard_v2',
      DELETED_IDS: 'biodent_deleted_ids_v2',
      DELETED_EXPENSE_IDS: 'biodent_deleted_expense_ids_v2',
      DOCTORS: 'biodent_doctors_v2',
      PROVINCES: 'biodent_provinces_v2',
      TARIFFS: 'biodent_tariffs_v2',
      CLOUD_UPDATED_AT: 'biodent_cloud_updated_at_v2',
      CLEARED_AT: 'biodent_cleared_at_v2'
    }
  }
};

let activeSystemMode = null; // 'tomografias' | 'radiografias' | 'general' | null (landing)

function getActiveModeConfig() {
  return SYSTEM_MODES[activeSystemMode] || SYSTEM_MODES.tomografias;
}

function getStorageKeys() {
  return getActiveModeConfig().storageKeys;
}

function getFirebaseUrl() {
  return getActiveModeConfig().firebaseUrl;
}

let isSyncingCloud = false;
let isPushingCloud = false;
let pendingCloudPush = false;

const DEFAULT_DOCTORS = [];

const DEFAULT_PROVINCES = [
  'Chota',
  'Cutervo',
  'Jaén',
  'Piura',
  'Bambamarca',
  'Cajamarca',
  'San Ignacio',
  'Santa Cruz',
  'Celendín',
  'Chiclayo'
];

const DEFAULT_TARIFFS = {
  'Panorámica': { price: 80, commission: 20 },
  'Cefalométrica': { price: 80, commission: 20 },
  'Periapical': { price: 25, commission: 0 },
  'Tomografía Cone Beam': { price: 180, commission: 40 }
};

let state = {
  records: [],
  deletedIds: [],
  expenses: [],
  deletedExpenseIds: [],
  doctors: [],
  provinces: [],
  tariffs: { ...DEFAULT_TARIFFS },
  selectedPlates: ['Panorámica'],
  editSelectedPlates: ['Panorámica'],
  dateFilterMode: 'all', // 'today' | 'week' | 'month' | 'all' | 'custom'
  customStartDate: '',
  customEndDate: '',
  pendingDeleteId: null,
  pendingDeleteType: 'record' // 'record' | 'expense'
};

/* ==========================================================================
   0. PORTAL LANDING Y ENRUTAMIENTO MULTI-SISTEMA (TOMOGRAFÍAS / RADIOGRAFÍAS / OCULTO)
   ========================================================================== */

function resolveInitialModeFromURL() {
  const params = new URLSearchParams(window.location.search);
  const rawParam = (params.get('modo') || params.get('sistema') || params.get('acceso') || '').trim().toLowerCase();
  const rawHash = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
  const token = rawParam || rawHash;

  if (token === 'general' || token === 'oculto' || token === 'completo' || token === 'historico') {
    return 'general';
  }
  if (token === 'tomografias' || token === 'tomografia' || token === 'tomo') {
    return 'tomografias';
  }
  if (token === 'radiografias' || token === 'radiografia' || token === 'rx' || token === 'radio') {
    return 'radiografias';
  }
  return null;
}

function updateURLForMode(modeKey) {
  try {
    const url = new URL(window.location.href);
    if (modeKey) {
      url.searchParams.set('modo', modeKey);
    } else {
      url.searchParams.delete('modo');
      url.searchParams.delete('sistema');
      url.searchParams.delete('acceso');
      url.hash = '';
    }
    window.history.replaceState({}, '', url.toString());
  } catch (_) {}
}

function applyModeUI() {
  const cfg = getActiveModeConfig();
  document.title = cfg.pageTitle;

  const sideTitle = document.getElementById('sidebar-brand-title');
  const sideSub = document.getElementById('sidebar-brand-subtitle');
  if (sideTitle) sideTitle.textContent = 'BioDent';
  if (sideSub) sideSub.textContent = cfg.subtitle;

  const cashBadge = document.getElementById('cash-system-badge');
  if (cashBadge) {
    cashBadge.textContent = cfg.title;
    cashBadge.className = `mode-pill-badge ${cfg.badgeClass}`;
  }

  // Filtrar tarjetas de selección de placas (Formulario principal y Modal de Edición)
  const plateSelector = document.getElementById('plate-selector-cards');
  if (plateSelector) {
    plateSelector.style.gridTemplateColumns =
      cfg.allowedPlates.length === 1 ? '1fr' : 'repeat(2, 1fr)';
  }
  const editPlateSelector = document.getElementById('edit-plate-selector-cards');
  if (editPlateSelector) {
    editPlateSelector.style.gridTemplateColumns =
      cfg.allowedPlates.length === 1 ? '1fr' : 'repeat(2, 1fr)';
  }

  document.querySelectorAll('#plate-selector-cards .plate-option, #edit-plate-selector-cards .plate-option').forEach((card) => {
    const allowed = cfg.allowedPlates.includes(card.dataset.plate);
    card.style.display = allowed ? '' : 'none';
  });

  // Filtrar selector de filtro de placa en la tabla principal
  const filterPlate = document.getElementById('filter-plate');
  if (filterPlate) {
    const plateLabels = {
      'Panorámica': 'P. Panorámica',
      'Cefalométrica': 'Cefalométrica',
      'Periapical': 'Periapical',
      'Tomografía Cone Beam': 'Tomografía Cone Beam'
    };
    if (cfg.allowedPlates.length === 1) {
      filterPlate.style.display = 'none';
      filterPlate.value = 'ALL';
    } else {
      filterPlate.style.display = '';
      filterPlate.innerHTML =
        `<option value="ALL">Todas las Placas</option>` +
        cfg.allowedPlates
          .map((p) => `<option value="${escapeHTML(p)}">${escapeHTML(plateLabels[p] || p)}</option>`)
          .join('');
    }
  }

  // Filtrar filas del tarifario (Vista Utilidades y Modal de Precios)
  document.querySelectorAll('[data-tariff-row]').forEach((row) => {
    const plate = row.getAttribute('data-tariff-row');
    row.style.display = cfg.allowedPlates.includes(plate) ? '' : 'none';
  });

  // Botones de exportación separada para migración (visibles solo en Modo General/Oculto)
  const genMig = document.getElementById('general-migration-exports');
  if (genMig) genMig.style.display = cfg.key === 'general' ? 'inline-flex' : 'none';
  const utilMig = document.getElementById('utilities-migration-exports');
  if (utilMig) utilMig.style.display = cfg.key === 'general' ? 'flex' : 'none';

  // Resetear búsqueda/filtros al cambiar de sistema
  resetAllTableFiltersForImport();
  const expSearch = document.getElementById('exp-search-input');
  if (expSearch) expSearch.value = '';
  const expCat = document.getElementById('exp-filter-category');
  if (expCat) expCat.value = 'ALL';
  const expPay = document.getElementById('exp-filter-payment');
  if (expPay) expPay.value = 'ALL';
}

function enterSystemMode(modeKey) {
  if (!SYSTEM_MODES[modeKey]) return;
  activeSystemMode = modeKey;
  isSyncingCloud = false;
  isPushingCloud = false;
  pendingCloudPush = false;

  updateURLForMode(modeKey);
  document.getElementById('landing-portal')?.classList.remove('open');

  applyModeUI();
  loadStateFromStorage();
  initDmyControls();
  populateDatalists();
  resetOrderForm();
  resetExpenseForm();
  switchView('view-operations');
  updateCloudBadgeUI('syncing', '🔄 Sincronizando...');
  pullFromCloudDatabase(true);
}

function openLandingPortal() {
  activeSystemMode = null;
  updateURLForMode(null);
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('landing-portal')?.classList.add('open');
  document.title = 'BioDent | Portal de Sistemas de Tomografías y Radiografías';
  checkAndUpdateLicenseUI(false);
}

/* ==========================================================================
   1. PERSISTENCIA LOCAL (LocalStorage + Respaldo Asíncrono en IndexedDB)
   ========================================================================== */

function initIndexedDBMirror() {
  if (!window.indexedDB) return;
  const req = window.indexedDB.open('BioDentOfflineDB', 1);
  req.onupgradeneeded = (e) => {
    const db = e.target.result;
    if (!db.objectStoreNames.contains('snapshots')) {
      db.createObjectStore('snapshots', { keyPath: 'id' });
    }
  };
}

function mirrorToIndexedDB() {
  if (!window.indexedDB || !activeSystemMode) return;
  try {
    const cfg = getActiveModeConfig();
    const req = window.indexedDB.open('BioDentOfflineDB', 1);
    req.onsuccess = (e) => {
      const db = e.target.result;
      const tx = db.transaction('snapshots', 'readwrite');
      const store = tx.objectStore('snapshots');
      const payload = {
        updatedAt: new Date().toISOString(),
        records: state.records,
        expenses: state.expenses,
        doctors: state.doctors,
        provinces: state.provinces,
        tariffs: state.tariffs
      };
      store.put({ id: `${cfg.idbPrefix}latest_backup`, ...payload });
      if ((Array.isArray(state.records) && state.records.length > 0) || (Array.isArray(state.expenses) && state.expenses.length > 0)) {
        store.put({ id: `${cfg.idbPrefix}last_non_empty_backup`, ...payload });
      }
    };
  } catch (_) {
    // Fallback silencioso a LocalStorage
  }
}

function tryRecoverFromIndexedDB() {
  if (!window.indexedDB || !activeSystemMode) return;
  try {
    const cfg = getActiveModeConfig();
    const modeAtCall = activeSystemMode;
    const req = window.indexedDB.open('BioDentOfflineDB', 1);
    req.onsuccess = (e) => {
      if (activeSystemMode !== modeAtCall) return;
      const db = e.target.result;
      if (!db.objectStoreNames.contains('snapshots')) return;
      const tx = db.transaction('snapshots', 'readonly');
      const store = tx.objectStore('snapshots');
      const getNonEmpty = store.get(`${cfg.idbPrefix}last_non_empty_backup`);
      getNonEmpty.onsuccess = () => {
        if (activeSystemMode !== modeAtCall) return;
        const snap = getNonEmpty.result;
            if (snap && Array.isArray(snap.records) && snap.records.length > 0 && state.records.length === 0) {
              state.records = snap.records.map((r) => sanitizeStoredRecord(r)).filter(Boolean);
              if (Array.isArray(snap.expenses) && state.expenses.length === 0) {
                state.expenses = snap.expenses.map((ex) => sanitizeStoredExpense(ex)).filter(Boolean);
              }
              if (Array.isArray(snap.doctors) && snap.doctors.length > 0) state.doctors = snap.doctors;
              if (Array.isArray(snap.provinces) && snap.provinces.length > 0) state.provinces = snap.provinces;
              saveStateToStorage(false);
              populateDatalists();
              renderAll();
            } else {
              const getLatest = store.get(`${cfg.idbPrefix}latest_backup`);
              getLatest.onsuccess = () => {
                if (activeSystemMode !== modeAtCall) return;
                const latest = getLatest.result;
                if (latest && Array.isArray(latest.records) && latest.records.length > 0 && state.records.length === 0) {
                  state.records = latest.records.map((r) => sanitizeStoredRecord(r)).filter(Boolean);
                  if (Array.isArray(latest.expenses) && state.expenses.length === 0) {
                    state.expenses = latest.expenses.map((ex) => sanitizeStoredExpense(ex)).filter(Boolean);
                  }
                  if (Array.isArray(latest.doctors) && latest.doctors.length > 0) state.doctors = latest.doctors;
                  if (Array.isArray(latest.provinces) && latest.provinces.length > 0) state.provinces = latest.provinces;
                  saveStateToStorage(false);
                  populateDatalists();
                  renderAll();
                }
              };
            }
      };
    };
  } catch (_) {}
}

function loadStateFromStorage() {
  const KEYS = getStorageKeys();
  try {
    // Limpiar claves antiguas de prueba v1 si existieran
    localStorage.removeItem('biodent_records_v1');
    localStorage.removeItem('biodent_doctors_v1');
    localStorage.removeItem('biodent_initialized_v1');

    const savedDoctors = localStorage.getItem(KEYS.DOCTORS);
    const savedProvinces = localStorage.getItem(KEYS.PROVINCES);
    const savedTariffs = localStorage.getItem(KEYS.TARIFFS);
    const savedRecords = localStorage.getItem(KEYS.RECORDS);
    const safeguardRecords = localStorage.getItem(KEYS.SAFEGUARD_RECORDS);
    const savedDeleted = localStorage.getItem(KEYS.DELETED_IDS);
    const savedExpenses = localStorage.getItem(KEYS.EXPENSES);
    const safeguardExpenses = localStorage.getItem(KEYS.SAFEGUARD_EXPENSES);
    const savedDeletedExp = localStorage.getItem(KEYS.DELETED_EXPENSE_IDS);

    state.deletedIds = savedDeleted ? JSON.parse(savedDeleted) : [];
    state.deletedExpenseIds = savedDeletedExp ? JSON.parse(savedDeletedExp) : [];

    state.doctors = savedDoctors ? JSON.parse(savedDoctors) : [...DEFAULT_DOCTORS];
    state.provinces = savedProvinces ? JSON.parse(savedProvinces) : [...DEFAULT_PROVINCES];
    state.tariffs = savedTariffs ? { ...DEFAULT_TARIFFS, ...JSON.parse(savedTariffs) } : { ...DEFAULT_TARIFFS };
    if (state.tariffs['Periapical']) {
      state.tariffs['Periapical'].commission = 0;
    }

    let parsedRecords = savedRecords ? JSON.parse(savedRecords) : [];
    if ((!Array.isArray(parsedRecords) || parsedRecords.length === 0) && safeguardRecords) {
      const parsedSafe = JSON.parse(safeguardRecords);
      if (Array.isArray(parsedSafe) && parsedSafe.length > 0) {
        parsedRecords = parsedSafe;
      }
    }
    state.records = Array.isArray(parsedRecords)
      ? parsedRecords.map((r) => sanitizeStoredRecord(r)).filter(Boolean)
      : [];

    let parsedExpenses = savedExpenses ? JSON.parse(savedExpenses) : [];
    if ((!Array.isArray(parsedExpenses) || parsedExpenses.length === 0) && safeguardExpenses) {
      const parsedSafeExp = JSON.parse(safeguardExpenses);
      if (Array.isArray(parsedSafeExp) && parsedSafeExp.length > 0) {
        parsedExpenses = parsedSafeExp;
      }
    }
    state.expenses = Array.isArray(parsedExpenses)
      ? parsedExpenses.map((ex) => sanitizeStoredExpense(ex)).filter(Boolean)
      : [];

    if (state.records.length === 0) {
      tryRecoverFromIndexedDB();
    }
  } catch (err) {
    console.error('Error cargando LocalStorage:', err);
    state.doctors = [...DEFAULT_DOCTORS];
    state.provinces = [...DEFAULT_PROVINCES];
    state.tariffs = { ...DEFAULT_TARIFFS };
    state.records = [];
    state.expenses = [];
    state.deletedIds = [];
    state.deletedExpenseIds = [];
  }
}

function updateCloudBadgeUI(status, text) {
  const badge = document.getElementById('cloud-sync-badge');
  if (!badge) return;
  if (status === 'online') {
    badge.style.background = '#ecfdf5';
    badge.style.borderColor = '#6ee7b7';
    badge.style.color = '#065f46';
    badge.textContent = text || '☁️ Nube Sincronizada';
  } else if (status === 'syncing') {
    badge.style.background = '#f0f9ff';
    badge.style.borderColor = '#7dd3fc';
    badge.style.color = '#0369a1';
    badge.textContent = text || '🔄 Sincronizando...';
  } else {
    badge.style.background = '#fffbeb';
    badge.style.borderColor = '#fcd34d';
    badge.style.color = '#92400e';
    badge.textContent = text || '📴 Modo Local (Offline)';
  }
}

async function pushToCloudDatabase(isExplicitClear = false) {
  if (!activeSystemMode) return;
  if (!navigator.onLine) {
    pendingCloudPush = true;
    updateCloudBadgeUI('offline');
    return;
  }
  const KEYS = getStorageKeys();
  const dbUrl = getFirebaseUrl();
  const modeAtCall = activeSystemMode;

  isPushingCloud = true;
  try {
    updateCloudBadgeUI('syncing');
    const nowTs = Date.now();
    localStorage.setItem(KEYS.CLOUD_UPDATED_AT, String(nowTs));
    const payload = {
      updatedAt: nowTs,
      clearedAt: isExplicitClear ? nowTs : Number(localStorage.getItem(KEYS.CLEARED_AT) || 0),
      records: state.records,
      deletedIds: state.deletedIds || [],
      expenses: state.expenses || [],
      deletedExpenseIds: state.deletedExpenseIds || [],
      doctors: state.doctors,
      provinces: state.provinces,
      tariffs: state.tariffs
    };
    const res = await fetch(dbUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (activeSystemMode !== modeAtCall) return;
    if (res.ok) {
      pendingCloudPush = false;
      updateCloudBadgeUI('online', `☁️ Nube Sincronizada (${state.records.length})`);
    } else {
      pendingCloudPush = true;
      updateCloudBadgeUI('offline');
    }
  } catch (_) {
    pendingCloudPush = true;
    updateCloudBadgeUI('offline');
  } finally {
    isPushingCloud = false;
  }
}

async function pullFromCloudDatabase(isInitialBoot = false) {
  if (!activeSystemMode) return;
  if (!navigator.onLine || isSyncingCloud || isPushingCloud) {
    if (!navigator.onLine) updateCloudBadgeUI('offline');
    return;
  }
  const KEYS = getStorageKeys();
  const dbUrl = getFirebaseUrl();
  const modeAtCall = activeSystemMode;

  isSyncingCloud = true;
  try {
    const res = await fetch(`${dbUrl}?t=${Date.now()}`, { cache: 'no-store' });
    if (activeSystemMode !== modeAtCall) {
      isSyncingCloud = false;
      return;
    }
    if (!res.ok) {
      updateCloudBadgeUI('offline');
      isSyncingCloud = false;
      return;
    }
    const cloudData = await res.json();
    if (activeSystemMode !== modeAtCall) {
      isSyncingCloud = false;
      return;
    }

    // Si la nube aún está vacía pero esta PC tiene datos, subirlos inmediatamente a la nube
    if (!cloudData || (!Array.isArray(cloudData.records) && !Array.isArray(cloudData.expenses) && (state.records.length > 0 || state.expenses.length > 0))) {
      if (state.records.length > 0 || state.expenses.length > 0 || state.doctors.length > 0) {
        isSyncingCloud = false;
        await pushToCloudDatabase(false);
        return;
      }
      updateCloudBadgeUI('online', '☁️ Nube Sincronizada (0)');
      isSyncingCloud = false;
      return;
    }

    const cloudUpdatedAt = Number(cloudData.updatedAt || 0);
    const cloudClearedAt = Number(cloudData.clearedAt || 0);
    const localClearedAt = Number(localStorage.getItem(KEYS.CLEARED_AT) || 0);
    const cloudRecords = Array.isArray(cloudData.records) ? cloudData.records : [];
    const cloudExpenses = Array.isArray(cloudData.expenses) ? cloudData.expenses : [];

    // Si en otro dispositivo se dio clic en "Dejar en Cero" explícitamente
    if (cloudClearedAt > localClearedAt && cloudRecords.length === 0 && cloudExpenses.length === 0 && cloudUpdatedAt === cloudClearedAt) {
      localStorage.setItem(KEYS.CLEARED_AT, String(cloudClearedAt));
      localStorage.setItem(KEYS.CLOUD_UPDATED_AT, String(cloudUpdatedAt));
      localStorage.removeItem(KEYS.SAFEGUARD_RECORDS);
      localStorage.removeItem(KEYS.SAFEGUARD_EXPENSES);
      state.records = [];
      state.expenses = [];
      state.doctors = Array.isArray(cloudData.doctors) ? cloudData.doctors : [];
      state.provinces = Array.isArray(cloudData.provinces) ? cloudData.provinces : [...DEFAULT_PROVINCES];
      if (cloudData.tariffs) state.tariffs = { ...DEFAULT_TARIFFS, ...cloudData.tariffs };
      saveStateToStorage(false);
      populateDatalists();
      renderAll();
      updateCloudBadgeUI('online', '☁️ Nube Sincronizada (0)');
      isSyncingCloud = false;
      return;
    }

    // Unir IDs eliminados y registros de la nube + registros locales preservando la versión más reciente
    const cloudDeleted = Array.isArray(cloudData.deletedIds) ? cloudData.deletedIds : [];
    const deletedSet = new Set([...(state.deletedIds || []), ...cloudDeleted]);
    state.deletedIds = Array.from(deletedSet);
    localStorage.setItem(KEYS.DELETED_IDS, JSON.stringify(state.deletedIds));

    const prevRecordsSnap = JSON.stringify(state.records);
    const prevExpensesSnap = JSON.stringify(state.expenses);
    const prevTariffsSnap = JSON.stringify(state.tariffs);

    const pickNewerItem = (localItem, cloudItem) => {
      if (!localItem) return cloudItem;
      if (!cloudItem) return localItem;
      const localTs = Number(localItem.updatedAt || 0);
      const cloudTs = Number(cloudItem.updatedAt || 0);
      if (localTs > cloudTs) return localItem;
      if (cloudTs > localTs) return cloudItem;
      return pendingCloudPush ? localItem : cloudItem;
    };

    const mergedMap = new Map();
    state.records.forEach((raw) => {
      const r = sanitizeStoredRecord(raw);
      if (r && r.id && !deletedSet.has(r.id)) mergedMap.set(r.id, r);
    });
    cloudRecords.forEach((raw) => {
      const r = sanitizeStoredRecord(raw);
      if (r && r.id && !deletedSet.has(r.id)) {
        mergedMap.set(r.id, pickNewerItem(mergedMap.get(r.id), r));
      }
    });
    const mergedRecords = Array.from(mergedMap.values()).sort((a, b) =>
      normalizeDateTimeString(b.datetime).localeCompare(normalizeDateTimeString(a.datetime))
    );

    // Unir IDs eliminados y egresos de la nube + egresos locales
    const cloudDeletedExp = Array.isArray(cloudData.deletedExpenseIds) ? cloudData.deletedExpenseIds : [];
    const deletedExpSet = new Set([...(state.deletedExpenseIds || []), ...cloudDeletedExp]);
    state.deletedExpenseIds = Array.from(deletedExpSet);
    localStorage.setItem(KEYS.DELETED_EXPENSE_IDS, JSON.stringify(state.deletedExpenseIds));

    const mergedExpMap = new Map();
    state.expenses.forEach((raw) => {
      const ex = sanitizeStoredExpense(raw);
      if (ex && ex.id && !deletedExpSet.has(ex.id)) mergedExpMap.set(ex.id, ex);
    });
    cloudExpenses.forEach((raw) => {
      const ex = sanitizeStoredExpense(raw);
      if (ex && ex.id && !deletedExpSet.has(ex.id)) {
        mergedExpMap.set(ex.id, pickNewerItem(mergedExpMap.get(ex.id), ex));
      }
    });
    const mergedExpenses = Array.from(mergedExpMap.values()).sort((a, b) =>
      normalizeDateTimeString(b.datetime).localeCompare(normalizeDateTimeString(a.datetime))
    );

    const cloudNeedsPush =
      cloudRecords.length < mergedRecords.length ||
      cloudExpenses.length < mergedExpenses.length;

    state.records = mergedRecords;
    state.expenses = mergedExpenses;

    if (Array.isArray(cloudData.doctors)) {
      cloudData.doctors.forEach((d) => ensureCatalogEntry(state.doctors, d));
    }
    if (Array.isArray(cloudData.provinces)) {
      cloudData.provinces.forEach((p) => ensureCatalogEntry(state.provinces, p));
    }
    if (cloudData.tariffs) {
      state.tariffs = { ...DEFAULT_TARIFFS, ...cloudData.tariffs };
      if (state.tariffs['Periapical']) state.tariffs['Periapical'].commission = 0;
    }

    const hadChanges =
      isInitialBoot ||
      JSON.stringify(state.records) !== prevRecordsSnap ||
      JSON.stringify(state.expenses) !== prevExpensesSnap ||
      JSON.stringify(state.tariffs) !== prevTariffsSnap;

    localStorage.setItem(KEYS.CLOUD_UPDATED_AT, String(Math.max(cloudUpdatedAt, Date.now())));
    saveStateToStorage(false);
    populateDatalists();

    // IMPORTANTE: Nunca alterar ni resetear el filtro de fechas elegido por el usuario durante la sincronización
    if (hadChanges) {
      renderAll();
    }

    if (pendingCloudPush || cloudNeedsPush) {
      isSyncingCloud = false;
      await pushToCloudDatabase(false);
      return;
    }

    updateCloudBadgeUI('online', `☁️ Nube Sincronizada (${state.records.length})`);
  } catch (_) {
    updateCloudBadgeUI('offline');
  } finally {
    isSyncingCloud = false;
  }
}

function forceCloudSyncNow() {
  if (!activeSystemMode) return;
  if (pendingCloudPush) {
    pushToCloudDatabase(false);
  } else {
    pullFromCloudDatabase(true);
  }
}

function saveStateToStorage(syncCloud = true) {
  if (!activeSystemMode) return;
  const KEYS = getStorageKeys();
  localStorage.setItem(KEYS.RECORDS, JSON.stringify(state.records));
  if (Array.isArray(state.records) && state.records.length > 0) {
    localStorage.setItem(KEYS.SAFEGUARD_RECORDS, JSON.stringify(state.records));
  }
  localStorage.setItem(KEYS.EXPENSES, JSON.stringify(state.expenses));
  if (Array.isArray(state.expenses) && state.expenses.length > 0) {
    localStorage.setItem(KEYS.SAFEGUARD_EXPENSES, JSON.stringify(state.expenses));
  }
  localStorage.setItem(KEYS.DOCTORS, JSON.stringify(state.doctors));
  localStorage.setItem(KEYS.PROVINCES, JSON.stringify(state.provinces));
  localStorage.setItem(KEYS.TARIFFS, JSON.stringify(state.tariffs));
  mirrorToIndexedDB();
  if (syncCloud) {
    pushToCloudDatabase(false);
  }
}

function resetAllDataToZero() {
  const cfg = getActiveModeConfig();
  if (!confirm(`¿Está seguro de dejar en CERO únicamente "${cfg.title}" (eliminar todos sus registros, egresos y doctores)?`)) {
    return;
  }
  const KEYS = getStorageKeys();
  state.records = [];
  state.expenses = [];
  state.deletedIds = [];
  state.deletedExpenseIds = [];
  state.doctors = [];
  state.provinces = [...DEFAULT_PROVINCES];
  const nowTs = Date.now();
  localStorage.setItem(KEYS.CLEARED_AT, String(nowTs));
  localStorage.removeItem(KEYS.SAFEGUARD_RECORDS);
  localStorage.removeItem(KEYS.SAFEGUARD_EXPENSES);
  localStorage.removeItem(KEYS.DELETED_IDS);
  localStorage.removeItem(KEYS.DELETED_EXPENSE_IDS);
  saveStateToStorage(false);
  pushToCloudDatabase(true);
  populateDatalists();
  renderAll();
  showToast(`${cfg.title} reiniciado en CERO en este equipo y en la nube.`);
}

/* ==========================================================================
   2. UTILIDADES DE FECHA, MONEDA Y EXACTITUD MATEMÁTICA
   ========================================================================== */

function parseFlexNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  let cleaned = String(val ?? '')
    .trim()
    .replace(/^S\/\s*/i, '')
    .replace(/\s+/g, '');
  if (!cleaned) return NaN;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Determinar cuál es el separador decimal según cuál aparece al final
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // Formato europeo/latino: 1.250,50
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato inglés/Perú: 1,250.50
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Si tiene formato exacto de miles (ej. 1,200 o 12,500), quitar comas; si no, es decimal (70,50)
    if (/^-?\d{1,3}(,\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  }

  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function round2(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function parseAmountSafe(val) {
  const n = parseFlexNumber(val);
  return Number.isFinite(n) ? round2(n) : 0;
}

function toCents(val) {
  return Math.round(parseAmountSafe(val) * 100);
}

function fromCents(cents) {
  return Math.round(Number(cents) || 0) / 100;
}

function formatCurrency(val) {
  const num = parseAmountSafe(val);
  return 'S/ ' + num.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getLocalNowISOString() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function parseLocalDateTimeParts(rawDt) {
  if (!rawDt) return null;
  const str = String(rawDt).trim();
  if (!str) return null;

  // 1. ISO local sin zona horaria (YYYY-MM-DD o YYYY-MM-DDTHH:mm[:ss]) -> nunca desplazar por UTC
  const isoLocalMatch = str.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/
  );
  if (isoLocalMatch) {
    return {
      year: Number(isoLocalMatch[1]),
      month: Number(isoLocalMatch[2]),
      day: Number(isoLocalMatch[3]),
      hours: isoLocalMatch[4] !== undefined ? Number(isoLocalMatch[4]) : 8,
      mins: isoLocalMatch[5] !== undefined ? Number(isoLocalMatch[5]) : 0
    };
  }

  // 2. Formato DD/MM/YYYY [HH:mm [AM/PM]] o DD-MM-YYYY
  const dmyMatch = str.match(
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:[T\s]+(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(AM|PM|a\.?\s*m\.?|p\.?\s*m\.?))?)?$/i
  );
  if (dmyMatch) {
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    let hours = dmyMatch[4] !== undefined ? Number(dmyMatch[4]) : 8;
    const mins = dmyMatch[5] !== undefined ? Number(dmyMatch[5]) : 0;
    const ampm = (dmyMatch[6] || '').toUpperCase();
    if (ampm.startsWith('P') && hours < 12) hours += 12;
    if (ampm.startsWith('A') && hours === 12) hours = 0;
    return {
      year,
      month: Number(dmyMatch[2]),
      day: Number(dmyMatch[1]),
      hours,
      mins
    };
  }

  // 3. ISO con Z / offset de zona horaria u otro formato reconocible por Date -> convertir a hora local
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate(),
      hours: parsed.getHours(),
      mins: parsed.getMinutes()
    };
  }

  return null;
}

function getRecordYMD(rawDt) {
  const parts = parseLocalDateTimeParts(rawDt);
  if (!parts) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

function normalizeDateTimeString(rawDt) {
  const parts = parseLocalDateTimeParts(rawDt);
  if (!parts) return getLocalNowISOString();
  const pad = (n) => String(n).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hours)}:${pad(parts.mins)}`;
}

function normalizePaymentMethodName(rawMethod) {
  const m = String(rawMethod || '').trim().toLowerCase();
  if (m === 'mixto' || m.includes('mixt')) return 'Mixto';
  if (m === 'yape' || m.includes('yape')) return 'Yape';
  return 'Efectivo';
}

function sanitizeStoredRecord(r) {
  if (!r || typeof r !== 'object') return null;
  const amount = Math.max(0, parseAmountSafe(r.amount));
  const plates = getRecordPlatesList(r);
  const onlyPer = isPlateListOnlyPeriapical(plates);
  const commission = onlyPer ? 0 : Math.max(0, parseAmountSafe(r.commission));
  const paymentMethod = normalizePaymentMethodName(r.paymentMethod);

  let amountEfectivo = 0;
  let amountYape = 0;
  if (paymentMethod === 'Mixto') {
    const rawEf = parseAmountSafe(r.amountEfectivo);
    const rawYp = parseAmountSafe(r.amountYape);
    if (rawEf === 0 && rawYp === 0 && amount > 0) {
      amountEfectivo = round2(amount / 2);
      amountYape = round2(amount - amountEfectivo);
    } else if (Math.abs(round2(rawEf + rawYp) - amount) > 0.01) {
      amountEfectivo = Math.min(amount, Math.max(0, rawEf));
      amountYape = round2(amount - amountEfectivo);
    } else {
      amountEfectivo = rawEf;
      amountYape = rawYp;
    }
  } else if (paymentMethod === 'Yape') {
    amountEfectivo = 0;
    amountYape = amount;
  } else {
    amountEfectivo = amount;
    amountYape = 0;
  }

  return {
    ...r,
    datetime: r.datetime ? normalizeDateTimeString(r.datetime) : getLocalNowISOString(),
    plateTypes: plates,
    plateType: plates.join(' + '),
    amount,
    commission,
    paymentMethod,
    amountEfectivo,
    amountYape,
    commissionPaid: onlyPer || commission <= 0 ? false : Boolean(r.commissionPaid)
  };
}

function sanitizeStoredExpense(ex) {
  if (!ex || typeof ex !== 'object') return null;
  return {
    ...ex,
    datetime: ex.datetime ? normalizeDateTimeString(ex.datetime) : getLocalNowISOString(),
    amount: Math.max(0, parseAmountSafe(ex.amount)),
    paymentMethod: normalizePaymentMethodName(ex.paymentMethod) === 'Yape' ? 'Yape' : 'Efectivo'
  };
}

function setNowToDateTimeInput(inputId) {
  const el = document.getElementById(inputId);
  if (el) {
    el.value = getLocalNowISOString();
    syncDmyFromInput(inputId);
  }
}

function formatYMDToDMY(ymdStr) {
  const cleanYMD = getRecordYMD(ymdStr);
  if (!cleanYMD) return '...';
  const parts = cleanYMD.split('-');
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getDaysInMonth(year, month) {
  return new Date(Number(year), Number(month), 0).getDate();
}

function initDmyControls() {
  document.querySelectorAll('.dmy-control').forEach((ctrl) => {
    const targetId = ctrl.dataset.target;
    if (targetId) {
      syncDmyFromInput(targetId);
    }
  });
}

function syncDmyFromInput(inputId) {
  const inputEl = document.getElementById(inputId);
  const ctrl = document.querySelector(`.dmy-control[data-target="${inputId}"]`);
  if (!inputEl || !ctrl) return;

  let val = inputEl.value;
  if (!val) {
    val = getLocalNowISOString();
    inputEl.value = ctrl.dataset.hasTime === 'true' ? val : val.slice(0, 10);
  }

  const parts = parseLocalDateTimeParts(val);
  const pad = (n) => String(n).padStart(2, '0');
  const year = parts ? parts.year : new Date().getFullYear();
  const month = pad(parts ? parts.month : 1);
  const day = pad(parts ? parts.day : 1);
  const timePart = parts ? `${pad(parts.hours)}:${pad(parts.mins)}` : '08:00';

  const textInp = ctrl.querySelector('.dmy-text-input');
  const timeInp = ctrl.querySelector('.dmy-time');

  if (textInp) {
    textInp.value = `${day}/${month}/${year}`;
  }
  if (timeInp) {
    timeInp.value = timePart;
  }
}

function applyDmyDateToHiddenInput(inputId, dayNum, monthNum, yearNum, updateTextInput = false) {
  const inputEl = document.getElementById(inputId);
  const ctrl = document.querySelector(`.dmy-control[data-target="${inputId}"]`);
  if (!inputEl || !ctrl) return;

  const year = Math.min(Math.max(2000, Number(yearNum) || new Date().getFullYear()), 2100);
  const month = Math.min(Math.max(1, Number(monthNum) || 1), 12);
  const maxDays = getDaysInMonth(year, month);
  const day = Math.min(Math.max(1, Number(dayNum) || 1), maxDays);
  const pad = (n) => String(n).padStart(2, '0');

  const ymd = `${year}-${pad(month)}-${pad(day)}`;
  const textInp = ctrl.querySelector('.dmy-text-input');
  const timeInp = ctrl.querySelector('.dmy-time');

  if (updateTextInput && textInp) {
    textInp.value = `${pad(day)}/${pad(month)}/${year}`;
  }

  if (ctrl.dataset.hasTime === 'true') {
    const hm = timeInp?.value || '08:00';
    inputEl.value = `${ymd}T${hm}`;
  } else {
    inputEl.value = ymd;
  }

  if (inputId === 'filter-date-start' || inputId === 'filter-date-end') {
    applyCustomDateRange();
  }
}

function onDmyTextInput(inputId) {
  const ctrl = document.querySelector(`.dmy-control[data-target="${inputId}"]`);
  if (!ctrl) return;
  const textInp = ctrl.querySelector('.dmy-text-input');
  if (!textInp) return;

  const raw = textInp.value.trim();

  // Si el usuario escribe manualmente con barras o guiones (ej. 1/11/2026 o 01/11/2026)
  const slashFullMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slashFullMatch) {
    applyDmyDateToHiddenInput(
      inputId,
      Number(slashFullMatch[1]),
      Number(slashFullMatch[2]),
      Number(slashFullMatch[3]),
      true
    );
    return;
  }

  // Si está escribiendo con barra explícita un día o mes de 1 dígito (ej. "1/11/20"), no desordenar sus dígitos
  if (/[\/\-]/.test(raw) && /^\d{1,2}[\/\-](\d{0,2}([\/\-]\d{0,4})?)?$/.test(raw)) {
    const firstPart = raw.split(/[\/\-]/)[0];
    const secondPart = raw.split(/[\/\-]/)[1] || '';
    if (firstPart.length === 1 || (secondPart.length === 1 && raw.split(/[\/\-]/).length >= 3)) {
      return;
    }
  }

  const digits = raw.replace(/\D/g, '').slice(0, 8);
  let formatted = '';
  if (digits.length <= 2) {
    formatted = digits;
  } else if (digits.length <= 4) {
    formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
  } else {
    formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  }

  textInp.value = formatted;

  // Cuando completa los 8 dígitos (DDMMAAAA), aplica y valida de inmediato
  if (digits.length === 8) {
    const d = Number(digits.slice(0, 2));
    const m = Number(digits.slice(2, 4));
    const y = Number(digits.slice(4, 8));
    applyDmyDateToHiddenInput(inputId, d, m, y, true);
  }
}

function onDmyTextBlur(inputId) {
  const ctrl = document.querySelector(`.dmy-control[data-target="${inputId}"]`);
  if (!ctrl) return;
  const textInp = ctrl.querySelector('.dmy-text-input');
  if (!textInp) return;

  const raw = textInp.value.trim();
  const slashMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (slashMatch) {
    let yr = Number(slashMatch[3]);
    if (yr < 100) yr += 2000;
    applyDmyDateToHiddenInput(inputId, Number(slashMatch[1]), Number(slashMatch[2]), yr, true);
    return;
  }

  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8) {
    applyDmyDateToHiddenInput(
      inputId,
      Number(digits.slice(0, 2)),
      Number(digits.slice(2, 4)),
      Number(digits.slice(4, 8)),
      true
    );
  } else if (digits.length === 6) {
    // Permite escribir DDMMAA (ej. 161126 -> 16/11/2026)
    applyDmyDateToHiddenInput(
      inputId,
      Number(digits.slice(0, 2)),
      Number(digits.slice(2, 4)),
      2000 + Number(digits.slice(4, 6)),
      true
    );
  } else {
    // Si quedó incompleto, restaura la fecha válida actual del campo oculto
    syncDmyFromInput(inputId);
  }
}

function onDmyTimeChange(inputId) {
  const inputEl = document.getElementById(inputId);
  const ctrl = document.querySelector(`.dmy-control[data-target="${inputId}"]`);
  if (!inputEl || !ctrl) return;
  const timeInp = ctrl.querySelector('.dmy-time');
  const datePart = getRecordYMD(inputEl.value) || getLocalNowISOString().slice(0, 10);
  const hm = timeInp?.value || '08:00';
  inputEl.value = `${datePart}T${hm}`;
}

function openNativePicker(inputId) {
  const inputEl = document.getElementById(inputId);
  if (!inputEl) return;
  try {
    if (typeof inputEl.showPicker === 'function') {
      inputEl.showPicker();
    } else {
      inputEl.focus();
      inputEl.click();
    }
  } catch (_) {
    inputEl.focus();
  }
}

function formatReadableDateTime(isoStr) {
  if (!isoStr) return '-';
  const parts = parseLocalDateTimeParts(isoStr);
  if (!parts) return String(isoStr);
  const pad = (n) => String(n).padStart(2, '0');
  const day = pad(parts.day);
  const month = pad(parts.month);
  const year = parts.year;
  let hours = parts.hours;
  const mins = pad(parts.mins);
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day}/${month}/${year} ${pad(hours)}:${mins} ${ampm}`;
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* ==========================================================================
   3. FILTRADO POR RANGO DE FECHAS Y BÚSQUEDA EN TIEMPO REAL
   ========================================================================== */

function getEffectiveCustomDateBounds() {
  const startYMD = getRecordYMD(state.customStartDate);
  const endYMD = getRecordYMD(state.customEndDate);
  if (startYMD && endYMD && startYMD > endYMD) {
    return { start: endYMD, end: startYMD };
  }
  return { start: startYMD, end: endYMD };
}

function setDateRangeFilter(mode) {
  state.dateFilterMode = mode;
  document.querySelectorAll('.chip-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.range === mode);
  });

  const customBox = document.getElementById('custom-date-box');
  if (mode === 'custom') {
    customBox.style.display = 'flex';
    if (!state.customStartDate || !state.customEndDate) {
      const todayStr = getLocalNowISOString().slice(0, 10);
      state.customStartDate = state.customStartDate || todayStr;
      state.customEndDate = state.customEndDate || todayStr;
    }
    const startInp = document.getElementById('filter-date-start');
    const endInp = document.getElementById('filter-date-end');
    if (startInp) startInp.value = state.customStartDate;
    if (endInp) endInp.value = state.customEndDate;
    syncDmyFromInput('filter-date-start');
    syncDmyFromInput('filter-date-end');
  } else {
    customBox.style.display = 'none';
  }

  renderAll();
}

function applyCustomDateRange() {
  state.customStartDate = getRecordYMD(document.getElementById('filter-date-start')?.value);
  state.customEndDate = getRecordYMD(document.getElementById('filter-date-end')?.value);
  renderAll();
}

function isRecordWithinSelectedDateRange(rec) {
  if (state.dateFilterMode === 'all') return true;
  if (!rec || !rec.datetime) return false;

  const recDateStr = getRecordYMD(rec.datetime);
  if (!recDateStr) return false;

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const toYMD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayStr = toYMD(now);

  if (state.dateFilterMode === 'today') {
    return recDateStr === todayStr;
  }

  if (state.dateFilterMode === 'week') {
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayOfWeek = startOfWeek.getDay() || 7; // Lunes = 1 ... Domingo = 7
    startOfWeek.setDate(startOfWeek.getDate() - dayOfWeek + 1);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 6);
    const startWeekStr = toYMD(startOfWeek);
    const endWeekStr = toYMD(endOfWeek);
    return recDateStr >= startWeekStr && recDateStr <= endWeekStr;
  }

  if (state.dateFilterMode === 'month') {
    const currentYearMonth = todayStr.slice(0, 7);
    return recDateStr.slice(0, 7) === currentYearMonth;
  }

  if (state.dateFilterMode === 'custom') {
    const { start, end } = getEffectiveCustomDateBounds();
    if (start && recDateStr < start) return false;
    if (end && recDateStr > end) return false;
    return true;
  }

  return true;
}

function getRecordsForPeriod() {
  return state.records
    .filter(isRecordWithinSelectedDateRange)
    .sort((a, b) => normalizeDateTimeString(b.datetime).localeCompare(normalizeDateTimeString(a.datetime)));
}

function getEffectiveCommission(r) {
  if (!r || isRecordOnlyPeriapical(r)) return 0;
  return Math.max(0, parseAmountSafe(r.commission));
}

function getPaymentSplit(r) {
  const amt = Math.max(0, parseAmountSafe(r?.amount));
  const method = normalizePaymentMethodName(r?.paymentMethod);
  if (method === 'Mixto') {
    let ef = Math.max(0, parseAmountSafe(r.amountEfectivo));
    let yp = Math.max(0, parseAmountSafe(r.amountYape));
    if (ef === 0 && yp === 0 && amt > 0) {
      ef = round2(amt / 2);
      yp = round2(amt - ef);
    } else if (Math.abs(round2(ef + yp) - amt) > 0.01) {
      ef = Math.min(amt, ef);
      yp = round2(amt - ef);
    }
    return { efectivo: ef, yape: yp };
  }
  if (method === 'Yape') {
    return { efectivo: 0, yape: amt };
  }
  return { efectivo: amt, yape: 0 };
}

const CANONICAL_PLATES_ORDER = [
  'Panorámica',
  'Cefalométrica',
  'Periapical',
  'Tomografía Cone Beam'
];

function getRecordPlatesList(r) {
  if (!r) return ['Panorámica'];
  if (Array.isArray(r.plateTypes) && r.plateTypes.length > 0) {
    return r.plateTypes.map((p) => String(p).trim()).filter(Boolean);
  }
  const raw = String(r.plateType || 'Panorámica');
  const list = raw
    .split(/\s*\+\s*|\s*,\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  return list.length > 0 ? list : ['Panorámica'];
}

function isPlateListOnlyPeriapical(platesList) {
  return Array.isArray(platesList) && platesList.length > 0 && platesList.every((p) => p === 'Periapical');
}

function isRecordOnlyPeriapical(r) {
  return isPlateListOnlyPeriapical(getRecordPlatesList(r));
}

function getRecordPlateShares(r) {
  const plates = getRecordPlatesList(r);
  const totalAmtCents = toCents(r.amount);
  const totalCommCents = toCents(getEffectiveCommission(r));

  if (plates.length <= 1) {
    return [{ plate: plates[0] || 'Panorámica', amount: fromCents(totalAmtCents), comm: fromCents(totalCommCents) }];
  }

  let sumTariffPrice = 0;
  let sumTariffComm = 0;
  plates.forEach((p) => {
    const t = state.tariffs[p] || { price: 0, commission: 0 };
    sumTariffPrice += parseAmountSafe(t.price);
    if (p !== 'Periapical') {
      sumTariffComm += parseAmountSafe(t.commission);
    }
  });

  let accAmtCents = 0;
  let accCommCents = 0;
  const nonPeriapicalCount = plates.filter((p) => p !== 'Periapical').length;

  return plates.map((p, idx) => {
    const isLast = idx === plates.length - 1;
    const t = state.tariffs[p] || { price: 0, commission: 0 };
    let shareAmtCents = 0;
    if (isLast) {
      shareAmtCents = Math.max(0, totalAmtCents - accAmtCents);
    } else if (sumTariffPrice > 0) {
      shareAmtCents = Math.round((parseAmountSafe(t.price) / sumTariffPrice) * totalAmtCents);
      accAmtCents += shareAmtCents;
    } else {
      shareAmtCents = Math.round(totalAmtCents / plates.length);
      accAmtCents += shareAmtCents;
    }

    let shareCommCents = 0;
    if (p === 'Periapical') {
      shareCommCents = 0;
    } else if (isLast || nonPeriapicalCount === 1) {
      shareCommCents = Math.max(0, totalCommCents - accCommCents);
      accCommCents += shareCommCents;
    } else if (sumTariffComm > 0) {
      shareCommCents = Math.round((parseAmountSafe(t.commission) / sumTariffComm) * totalCommCents);
      accCommCents += shareCommCents;
    } else {
      shareCommCents = Math.round(totalCommCents / Math.max(1, nonPeriapicalCount));
      accCommCents += shareCommCents;
    }

    return { plate: p, amount: fromCents(shareAmtCents), comm: fromCents(shareCommCents) };
  });
}

function hasActiveTableFilters() {
  const q = (document.getElementById('search-input')?.value || '').trim();
  const docFilter = document.getElementById('filter-doctor')?.value || 'ALL';
  const commFilter = document.getElementById('filter-comm-status')?.value || 'ALL';
  const plateFilter = document.getElementById('filter-plate')?.value || 'ALL';
  const payFilter = document.getElementById('filter-payment')?.value || 'ALL';
  const provFilter = document.getElementById('filter-province')?.value || 'ALL';
  return Boolean(
    q ||
    docFilter !== 'ALL' ||
    commFilter !== 'ALL' ||
    plateFilter !== 'ALL' ||
    payFilter !== 'ALL' ||
    provFilter !== 'ALL'
  );
}

function clearAllTableFilters() {
  resetAllTableFiltersForImport();
  renderAll();
}

function getFilteredRecordsForTable() {
  const periodRecords = getRecordsForPeriod();
  const q = (document.getElementById('search-input')?.value || '').trim().toLowerCase();
  const docFilter = document.getElementById('filter-doctor')?.value || 'ALL';
  const commFilter = document.getElementById('filter-comm-status')?.value || 'ALL';
  const plateFilter = document.getElementById('filter-plate')?.value || 'ALL';
  const payFilter = document.getElementById('filter-payment')?.value || 'ALL';
  const provFilter = document.getElementById('filter-province')?.value || 'ALL';

  return periodRecords.filter((r) => {
    if (docFilter !== 'ALL' && r.doctor !== docFilter) return false;
    const effComm = getEffectiveCommission(r);
    if (commFilter === 'PENDING' && (effComm <= 0 || r.commissionPaid)) return false;
    if (commFilter === 'PAID' && (effComm <= 0 || !r.commissionPaid)) return false;
    if (plateFilter !== 'ALL' && !getRecordPlatesList(r).includes(plateFilter)) return false;
    if (payFilter !== 'ALL' && normalizePaymentMethodName(r.paymentMethod) !== payFilter) return false;
    if (provFilter !== 'ALL' && r.province !== provFilter) return false;
    if (q) {
      const hay = `${r.patient} ${r.doctor} ${r.province} ${r.plateType}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function filterByDoctorQuick(doctorName) {
  switchView('view-operations');
  const sel = document.getElementById('filter-doctor');
  if (sel) {
    sel.value = doctorName;
  }
  renderAll();
}

function clearDoctorFilter() {
  const sel = document.getElementById('filter-doctor');
  if (sel) sel.value = 'ALL';
  const searchEl = document.getElementById('search-input');
  if (searchEl) searchEl.value = '';
  renderAll();
}

/* ==========================================================================
   4. FORMULARIO DE REGISTRO Y EVENTOS INTERACTIVOS (SELECCIÓN MÚLTIPLE)
   ========================================================================== */

function applySelectedPlatesToForm() {
  const cfg = getActiveModeConfig();
  if (!Array.isArray(state.selectedPlates)) {
    state.selectedPlates = [cfg.defaultPlate];
  }
  state.selectedPlates = state.selectedPlates.filter((p) => cfg.allowedPlates.includes(p));
  if (state.selectedPlates.length === 0) {
    state.selectedPlates = [cfg.defaultPlate];
  }

  // Ordenar según orden canónico
  state.selectedPlates.sort(
    (a, b) => CANONICAL_PLATES_ORDER.indexOf(a) - CANONICAL_PLATES_ORDER.indexOf(b)
  );

  const combinedString = state.selectedPlates.join(' + ');
  const hiddenInp = document.getElementById('inp-plate-type');
  if (hiddenInp) hiddenInp.value = combinedString;

  document.querySelectorAll('#plate-selector-cards .plate-option').forEach((card) => {
    card.classList.toggle('selected', state.selectedPlates.includes(card.dataset.plate));
  });

  let totalPrice = 0;
  let totalComm = 0;
  state.selectedPlates.forEach((p) => {
    const t = state.tariffs[p] || { price: 0, commission: 0 };
    totalPrice += Number(t.price) || 0;
    if (p !== 'Periapical') {
      totalComm += Number(t.commission) || 0;
    }
  });

  document.getElementById('inp-amount').value = totalPrice;

  const commInput = document.getElementById('inp-commission');
  const commGroup = document.getElementById('commission-input-group');
  const priceCommRow = document.getElementById('price-comm-row');
  const statusGroup = document.getElementById('form-comm-status-group');

  const onlyPeriapical = isPlateListOnlyPeriapical(state.selectedPlates);
  if (onlyPeriapical) {
    commInput.value = 0;
    if (commGroup) commGroup.style.display = 'none';
    if (priceCommRow) priceCommRow.style.gridTemplateColumns = '1fr';
    if (statusGroup) statusGroup.style.display = 'none';
  } else {
    commInput.value = totalComm;
    if (commGroup) commGroup.style.display = 'block';
    if (priceCommRow) priceCommRow.style.gridTemplateColumns = '1fr 1fr';
    if (statusGroup) statusGroup.style.display = 'block';
  }

  handleTotalAmountChange();
}

function selectPlateType(plateType, forceSingle = false) {
  if (forceSingle) {
    state.selectedPlates = [plateType];
  } else {
    const idx = state.selectedPlates.indexOf(plateType);
    if (idx !== -1) {
      if (state.selectedPlates.length > 1) {
        state.selectedPlates.splice(idx, 1);
      } else {
        // Si hace clic en la única seleccionada, se mantiene seleccionada
        return;
      }
    } else {
      state.selectedPlates.push(plateType);
    }
  }
  applySelectedPlatesToForm();
}

function selectFormCommissionStatus(isPaid) {
  document.getElementById('inp-comm-paid').value = isPaid ? 'true' : 'false';
  document.getElementById('comm-opt-pending')?.classList.toggle('selected', !isPaid);
  document.getElementById('comm-opt-paid')?.classList.toggle('selected', isPaid);
}

function selectPaymentMethod(method) {
  document.getElementById('inp-payment-method').value = method;
  document.getElementById('pay-opt-efectivo')?.classList.toggle('selected', method === 'Efectivo');
  document.getElementById('pay-opt-yape')?.classList.toggle('selected', method === 'Yape');
  document.getElementById('pay-opt-mixto')?.classList.toggle('selected', method === 'Mixto');

  const mixBox = document.getElementById('mixed-payment-box');
  if (mixBox) {
    if (method === 'Mixto') {
      mixBox.style.display = 'block';
      const total = parseFloat(document.getElementById('inp-amount').value) || 0;
      const half = Math.round((total / 2) * 2) / 2;
      document.getElementById('inp-mix-efectivo').value = half.toFixed(2);
      document.getElementById('inp-mix-yape').value = Math.max(0, total - half).toFixed(2);
    } else {
      mixBox.style.display = 'none';
    }
  }
}

function handleTotalAmountChange() {
  const method = document.getElementById('inp-payment-method')?.value;
  if (method === 'Mixto') {
    const total = parseFloat(document.getElementById('inp-amount').value) || 0;
    const ef = parseFloat(document.getElementById('inp-mix-efectivo').value) || 0;
    const newYape = Math.max(0, total - ef);
    document.getElementById('inp-mix-yape').value = newYape.toFixed(2);
  }
  updateNetPreview();
}

function handleMixSplitInput(changedField) {
  const total = parseFloat(document.getElementById('inp-amount').value) || 0;
  if (changedField === 'efectivo') {
    let ef = parseFloat(document.getElementById('inp-mix-efectivo').value) || 0;
    if (ef > total) {
      ef = total;
      document.getElementById('inp-mix-efectivo').value = ef;
    }
    document.getElementById('inp-mix-yape').value = Math.max(0, total - ef).toFixed(2);
  } else {
    let yp = parseFloat(document.getElementById('inp-mix-yape').value) || 0;
    if (yp > total) {
      yp = total;
      document.getElementById('inp-mix-yape').value = yp;
    }
    document.getElementById('inp-mix-efectivo').value = Math.max(0, total - yp).toFixed(2);
  }
}

function applyCommissionPercent(pct) {
  const plateType = document.getElementById('inp-plate-type').value;
  if (plateType === 'Periapical') return;
  const amount = parseFloat(document.getElementById('inp-amount').value) || 0;
  const comm = Math.round(amount * (pct / 100) * 2) / 2;
  document.getElementById('inp-commission').value = comm.toFixed(2);
  updateNetPreview();
}

function updateNetPreview() {
  const amount = parseFloat(document.getElementById('inp-amount').value) || 0;
  const onlyPeriapical = isPlateListOnlyPeriapical(state.selectedPlates);
  const comm = onlyPeriapical ? 0 : parseFloat(document.getElementById('inp-commission').value) || 0;
  const net = amount - comm;
  const el = document.getElementById('order-net-preview');
  if (el) {
    el.textContent = formatCurrency(net);
    el.style.color = net >= 0 ? 'var(--brand-emerald-700)' : 'var(--danger-600)';
  }
}

function resetOrderForm() {
  const cfg = getActiveModeConfig();
  setNowToDateTimeInput('inp-datetime');
  document.getElementById('inp-patient').value = '';
  document.getElementById('inp-doctor').value = '';
  document.getElementById('inp-province').value = '';
  selectPlateType(cfg.defaultPlate, true);
  selectPaymentMethod('Efectivo');
  selectFormCommissionStatus(false);
}

function ensureCatalogEntry(list, val) {
  const clean = val.trim();
  if (!clean) return;
  const exists = list.some((item) => item.toLowerCase() === clean.toLowerCase());
  if (!exists) {
    list.push(clean);
  }
}

function handleSaveOrder(e) {
  e.preventDefault();

  const datetime = document.getElementById('inp-datetime').value || getLocalNowISOString();
  const patient = document.getElementById('inp-patient').value.trim();
  const doctor = document.getElementById('inp-doctor').value.trim();
  const province = document.getElementById('inp-province').value.trim();
  const plateTypes = Array.isArray(state.selectedPlates) && state.selectedPlates.length > 0
    ? [...state.selectedPlates]
    : [getActiveModeConfig().defaultPlate];
  const plateType = plateTypes.join(' + ');
  const onlyPeriapical = isPlateListOnlyPeriapical(plateTypes);
  const amount = parseFloat(document.getElementById('inp-amount').value) || 0;
  const commission = onlyPeriapical ? 0 : parseFloat(document.getElementById('inp-commission').value) || 0;
  const paymentMethod = document.getElementById('inp-payment-method').value;
  const commissionPaid =
    onlyPeriapical || commission <= 0
      ? false
      : document.getElementById('inp-comm-paid').value === 'true';

  if (!patient || !doctor || !province) {
    showToast('Por favor complete todos los campos obligatorios.', true);
    return;
  }

  let amountEfectivo = 0;
  let amountYape = 0;
  if (paymentMethod === 'Mixto') {
    amountEfectivo = parseFloat(document.getElementById('inp-mix-efectivo').value) || 0;
    amountYape = parseFloat(document.getElementById('inp-mix-yape').value) || 0;
    if (Math.abs(amountEfectivo + amountYape - amount) > 0.05) {
      showToast('En Pago Mixto, la suma de Efectivo + Yape debe coincidir con el Monto Total.', true);
      return;
    }
  } else if (paymentMethod === 'Yape') {
    amountYape = amount;
  } else {
    amountEfectivo = amount;
  }

  ensureCatalogEntry(state.doctors, doctor);
  ensureCatalogEntry(state.provinces, province);

  const newRecord = sanitizeStoredRecord({
    id: 'ORD-' + Date.now(),
    datetime: normalizeDateTimeString(datetime),
    patient,
    doctor,
    province,
    plateType,
    plateTypes,
    amount: parseAmountSafe(amount),
    commission: parseAmountSafe(commission),
    paymentMethod,
    amountEfectivo: parseAmountSafe(amountEfectivo),
    amountYape: parseAmountSafe(amountYape),
    commissionPaid,
    updatedAt: Date.now()
  });

  state.records.unshift(newRecord);
  saveStateToStorage();
  populateDatalists();
  resetOrderForm();
  renderAll();

  showToast(`Orden registrada: ${patient} (${plateType})`);
}

/* ==========================================================================
   5. EDICIÓN, ELIMINACIÓN Y LIQUIDACIÓN DE COMISIONES
   ========================================================================== */

function syncEditPlatesUI(recalculateTotals = false) {
  const cfg = getActiveModeConfig();
  if (!Array.isArray(state.editSelectedPlates) || state.editSelectedPlates.length === 0) {
    state.editSelectedPlates = [cfg.defaultPlate];
  }
  state.editSelectedPlates.sort(
    (a, b) => CANONICAL_PLATES_ORDER.indexOf(a) - CANONICAL_PLATES_ORDER.indexOf(b)
  );

  const combined = state.editSelectedPlates.join(' + ');
  const editPlateInp = document.getElementById('edit-plate');
  if (editPlateInp) editPlateInp.value = combined;

  document.querySelectorAll('#edit-plate-selector-cards .plate-option').forEach((card) => {
    card.classList.toggle('selected', state.editSelectedPlates.includes(card.dataset.plate));
  });

  if (recalculateTotals) {
    let totalPrice = 0;
    let totalComm = 0;
    state.editSelectedPlates.forEach((p) => {
      const t = state.tariffs[p] || { price: 0, commission: 0 };
      totalPrice += Number(t.price) || 0;
      if (p !== 'Periapical') {
        totalComm += Number(t.commission) || 0;
      }
    });
    document.getElementById('edit-amount').value = totalPrice;
    document.getElementById('edit-commission').value = totalComm;
    handleEditAmountChange();
  }

  handleEditPlateChange();
}

function toggleEditPlateType(plateType) {
  const idx = state.editSelectedPlates.indexOf(plateType);
  if (idx !== -1) {
    if (state.editSelectedPlates.length > 1) {
      state.editSelectedPlates.splice(idx, 1);
    } else {
      return;
    }
  } else {
    state.editSelectedPlates.push(plateType);
  }
  syncEditPlatesUI(true);
}

function handleEditPlateChange() {
  const onlyPeriapical = isPlateListOnlyPeriapical(state.editSelectedPlates);
  const commInp = document.getElementById('edit-commission');
  const statusGroup = document.getElementById('edit-comm-status-group');
  if (onlyPeriapical) {
    commInp.value = 0;
    commInp.disabled = true;
    commInp.style.background = 'var(--slate-100)';
    if (statusGroup) statusGroup.style.display = 'none';
  } else {
    commInp.disabled = false;
    commInp.style.background = '#ffffff';
    if (statusGroup) statusGroup.style.display = 'block';
  }
}

function handleEditPaymentChange() {
  const method = document.getElementById('edit-payment').value;
  const mixBox = document.getElementById('edit-mixed-box');
  if (method === 'Mixto') {
    mixBox.style.display = 'block';
    const amt = parseFloat(document.getElementById('edit-amount').value) || 0;
    const half = Math.round((amt / 2) * 2) / 2;
    document.getElementById('edit-mix-efectivo').value = half.toFixed(2);
    document.getElementById('edit-mix-yape').value = Math.max(0, amt - half).toFixed(2);
  } else {
    mixBox.style.display = 'none';
  }
}

function handleEditAmountChange() {
  const method = document.getElementById('edit-payment').value;
  if (method === 'Mixto') {
    const total = parseFloat(document.getElementById('edit-amount').value) || 0;
    const ef = parseFloat(document.getElementById('edit-mix-efectivo').value) || 0;
    document.getElementById('edit-mix-yape').value = Math.max(0, total - ef).toFixed(2);
  }
}

function handleEditMixSplit(changedField) {
  const total = parseFloat(document.getElementById('edit-amount').value) || 0;
  if (changedField === 'efectivo') {
    let ef = parseFloat(document.getElementById('edit-mix-efectivo').value) || 0;
    if (ef > total) ef = total;
    document.getElementById('edit-mix-yape').value = Math.max(0, total - ef).toFixed(2);
  } else {
    let yp = parseFloat(document.getElementById('edit-mix-yape').value) || 0;
    if (yp > total) yp = total;
    document.getElementById('edit-mix-efectivo').value = Math.max(0, total - yp).toFixed(2);
  }
}

function openEditModal(id) {
  const rec = state.records.find((r) => r.id === id);
  if (!rec) return;

  state.editSelectedPlates = getRecordPlatesList(rec);

  document.getElementById('edit-id').value = rec.id;
  document.getElementById('edit-datetime').value = rec.datetime;
  syncDmyFromInput('edit-datetime');
  document.getElementById('edit-patient').value = rec.patient;
  document.getElementById('edit-doctor').value = rec.doctor;
  document.getElementById('edit-province').value = rec.province;
  document.getElementById('edit-payment').value = rec.paymentMethod;
  document.getElementById('edit-amount').value = rec.amount;
  document.getElementById('edit-commission').value = isRecordOnlyPeriapical(rec) ? 0 : rec.commission;
  document.getElementById('edit-comm-paid').value = String(Boolean(rec.commissionPaid));

  syncEditPlatesUI(false);

  const mixBox = document.getElementById('edit-mixed-box');
  if (rec.paymentMethod === 'Mixto') {
    mixBox.style.display = 'block';
    const split = getPaymentSplit(rec);
    document.getElementById('edit-mix-efectivo').value = split.efectivo.toFixed(2);
    document.getElementById('edit-mix-yape').value = split.yape.toFixed(2);
  } else {
    mixBox.style.display = 'none';
  }

  document.getElementById('edit-modal').classList.add('open');
}

function handleUpdateOrder(e) {
  e.preventDefault();
  const id = document.getElementById('edit-id').value;
  const idx = state.records.findIndex((r) => r.id === id);
  if (idx === -1) return;

  const doctor = document.getElementById('edit-doctor').value.trim();
  const province = document.getElementById('edit-province').value.trim();
  const plateTypes = Array.isArray(state.editSelectedPlates) && state.editSelectedPlates.length > 0
    ? [...state.editSelectedPlates]
    : [getActiveModeConfig().defaultPlate];
  const plateType = plateTypes.join(' + ');
  const onlyPeriapical = isPlateListOnlyPeriapical(plateTypes);
  const paymentMethod = document.getElementById('edit-payment').value;
  const amount = parseFloat(document.getElementById('edit-amount').value) || 0;
  const commission = onlyPeriapical ? 0 : parseFloat(document.getElementById('edit-commission').value) || 0;

  let amountEfectivo = 0;
  let amountYape = 0;
  if (paymentMethod === 'Mixto') {
    amountEfectivo = parseFloat(document.getElementById('edit-mix-efectivo').value) || 0;
    amountYape = parseFloat(document.getElementById('edit-mix-yape').value) || 0;
    if (Math.abs(amountEfectivo + amountYape - amount) > 0.05) {
      showToast('En Pago Mixto, la suma de Efectivo + Yape debe ser igual al Monto Total.', true);
      return;
    }
  } else if (paymentMethod === 'Yape') {
    amountYape = amount;
  } else {
    amountEfectivo = amount;
  }

  ensureCatalogEntry(state.doctors, doctor);
  ensureCatalogEntry(state.provinces, province);

  state.records[idx] = sanitizeStoredRecord({
    ...state.records[idx],
    datetime: normalizeDateTimeString(document.getElementById('edit-datetime').value),
    patient: document.getElementById('edit-patient').value.trim(),
    doctor,
    province,
    plateType,
    plateTypes,
    paymentMethod,
    amount: parseAmountSafe(amount),
    amountEfectivo: parseAmountSafe(amountEfectivo),
    amountYape: parseAmountSafe(amountYape),
    commission: parseAmountSafe(commission),
    commissionPaid: onlyPeriapical || commission <= 0 ? false : document.getElementById('edit-comm-paid').value === 'true',
    updatedAt: Date.now()
  });

  saveStateToStorage();
  populateDatalists();
  closeModal('edit-modal');
  renderAll();
  showToast('Registro actualizado correctamente.');
}

function openDeleteModal(id) {
  const rec = state.records.find((r) => r.id === id);
  if (!rec) return;
  state.pendingDeleteId = id;
  state.pendingDeleteType = 'record';
  document.getElementById('delete-modal-text').innerHTML =
    `¿Está seguro de eliminar el registro de <strong>${escapeHTML(rec.patient)}</strong> (${escapeHTML(rec.plateType)} - ${formatCurrency(rec.amount)})?`;
  document.getElementById('delete-modal').classList.add('open');
}

function openDeleteExpenseModal(id) {
  const exp = state.expenses.find((ex) => ex.id === id);
  if (!exp) return;
  state.pendingDeleteId = id;
  state.pendingDeleteType = 'expense';
  document.getElementById('delete-modal-text').innerHTML =
    `¿Está seguro de eliminar el egreso <strong>${escapeHTML(exp.concept)}</strong> (${escapeHTML(exp.category)} - ${formatCurrency(exp.amount)})?`;
  document.getElementById('delete-modal').classList.add('open');
}

document.getElementById('confirm-delete-btn').addEventListener('click', () => {
  if (!state.pendingDeleteId) return;
  const KEYS = getStorageKeys();
  if (state.pendingDeleteType === 'expense') {
    if (!Array.isArray(state.deletedExpenseIds)) state.deletedExpenseIds = [];
    if (!state.deletedExpenseIds.includes(state.pendingDeleteId)) {
      state.deletedExpenseIds.push(state.pendingDeleteId);
      localStorage.setItem(KEYS.DELETED_EXPENSE_IDS, JSON.stringify(state.deletedExpenseIds));
    }
    state.expenses = state.expenses.filter((ex) => ex.id !== state.pendingDeleteId);
    state.pendingDeleteId = null;
    state.pendingDeleteType = 'record';
    saveStateToStorage();
    closeModal('delete-modal');
    renderAll();
    showToast('Egreso eliminado correctamente.');
    return;
  }

  if (!Array.isArray(state.deletedIds)) state.deletedIds = [];
  if (!state.deletedIds.includes(state.pendingDeleteId)) {
    state.deletedIds.push(state.pendingDeleteId);
    localStorage.setItem(KEYS.DELETED_IDS, JSON.stringify(state.deletedIds));
  }
  state.records = state.records.filter((r) => r.id !== state.pendingDeleteId);
  state.pendingDeleteId = null;
  saveStateToStorage();
  closeModal('delete-modal');
  renderAll();
  showToast('Registro eliminado.');
});

/* ==========================================================================
   5B. MÓDULO DE EGRESOS / GASTOS (CRUD, FILTROS, TABLA Y EXPORTACIÓN CSV)
   ========================================================================== */

function getExpensesForPeriod() {
  return (state.expenses || [])
    .filter(isRecordWithinSelectedDateRange)
    .sort((a, b) => normalizeDateTimeString(b.datetime).localeCompare(normalizeDateTimeString(a.datetime)));
}

function getFilteredExpensesForTable() {
  const periodExpenses = getExpensesForPeriod();
  const q = (document.getElementById('exp-search-input')?.value || '').trim().toLowerCase();
  const catFilter = document.getElementById('exp-filter-category')?.value || 'ALL';
  const payFilter = document.getElementById('exp-filter-payment')?.value || 'ALL';

  return periodExpenses.filter((ex) => {
    if (catFilter !== 'ALL' && ex.category !== catFilter) return false;
    if (payFilter !== 'ALL' && ex.paymentMethod !== payFilter) return false;
    if (q) {
      const hay = `${ex.concept} ${ex.category} ${ex.note || ''} ${ex.paymentMethod}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function resetExpenseForm() {
  setNowToDateTimeInput('exp-datetime');
  const concept = document.getElementById('exp-concept');
  if (concept) concept.value = '';
  const cat = document.getElementById('exp-category');
  if (cat) cat.value = 'Insumos';
  const amt = document.getElementById('exp-amount');
  if (amt) amt.value = '';
  const pay = document.getElementById('exp-payment');
  if (pay) pay.value = 'Efectivo';
  const note = document.getElementById('exp-note');
  if (note) note.value = '';
}

function handleSaveExpense(e) {
  e.preventDefault();
  const datetime = document.getElementById('exp-datetime').value || getLocalNowISOString();
  const concept = document.getElementById('exp-concept').value.trim();
  const category = document.getElementById('exp-category').value || 'Otros';
  const amount = parseFloat(document.getElementById('exp-amount').value) || 0;
  const paymentMethod = document.getElementById('exp-payment').value || 'Efectivo';
  const note = (document.getElementById('exp-note')?.value || '').trim();

  if (!concept || amount <= 0) {
    showToast('Ingrese un concepto y un monto válido mayor a 0.', true);
    return;
  }

  const newExpense = sanitizeStoredExpense({
    id: 'EGR-' + Date.now(),
    datetime: normalizeDateTimeString(datetime),
    concept,
    category,
    amount: parseAmountSafe(amount),
    paymentMethod,
    note,
    updatedAt: Date.now()
  });

  if (!Array.isArray(state.expenses)) state.expenses = [];
  state.expenses.unshift(newExpense);
  saveStateToStorage();
  resetExpenseForm();
  renderAll();
  showToast(`Egreso registrado: ${concept} (${formatCurrency(amount)})`);
}

function openEditExpenseModal(id) {
  const exp = (state.expenses || []).find((ex) => ex.id === id);
  if (!exp) return;

  document.getElementById('edit-exp-id').value = exp.id;
  document.getElementById('edit-exp-datetime').value = exp.datetime;
  syncDmyFromInput('edit-exp-datetime');
  document.getElementById('edit-exp-concept').value = exp.concept || '';
  document.getElementById('edit-exp-category').value = exp.category || 'Otros';
  document.getElementById('edit-exp-payment').value = exp.paymentMethod || 'Efectivo';
  document.getElementById('edit-exp-amount').value = exp.amount || 0;
  document.getElementById('edit-exp-note').value = exp.note || '';

  document.getElementById('edit-expense-modal').classList.add('open');
}

function handleUpdateExpense(e) {
  e.preventDefault();
  const id = document.getElementById('edit-exp-id').value;
  const idx = (state.expenses || []).findIndex((ex) => ex.id === id);
  if (idx === -1) return;

  const concept = document.getElementById('edit-exp-concept').value.trim();
  const amount = parseFloat(document.getElementById('edit-exp-amount').value) || 0;
  if (!concept || amount <= 0) {
    showToast('Ingrese un concepto y un monto válido mayor a 0.', true);
    return;
  }

  state.expenses[idx] = sanitizeStoredExpense({
    ...state.expenses[idx],
    datetime: normalizeDateTimeString(document.getElementById('edit-exp-datetime').value || getLocalNowISOString()),
    concept,
    category: document.getElementById('edit-exp-category').value || 'Otros',
    paymentMethod: document.getElementById('edit-exp-payment').value || 'Efectivo',
    amount: parseAmountSafe(amount),
    note: (document.getElementById('edit-exp-note')?.value || '').trim(),
    updatedAt: Date.now()
  });

  saveStateToStorage();
  closeModal('edit-expense-modal');
  renderAll();
  showToast('Egreso actualizado correctamente.');
}

function renderExpensesView(periodExpenses) {
  let totalExpCents = 0;
  let expEfecCents = 0;
  let expYapeCents = 0;

  periodExpenses.forEach((ex) => {
    const cents = toCents(ex.amount);
    totalExpCents += cents;
    if (normalizePaymentMethodName(ex.paymentMethod) === 'Yape') expYapeCents += cents;
    else expEfecCents += cents;
  });

  const kpiTot = document.getElementById('exp-kpi-total');
  if (kpiTot) kpiTot.textContent = formatCurrency(fromCents(totalExpCents));
  const kpiCnt = document.getElementById('exp-kpi-count');
  if (kpiCnt) kpiCnt.textContent = `${periodExpenses.length} egreso(s) en el periodo`;
  const kpiEf = document.getElementById('exp-kpi-efectivo');
  if (kpiEf) kpiEf.textContent = formatCurrency(fromCents(expEfecCents));
  const kpiYp = document.getElementById('exp-kpi-yape');
  if (kpiYp) kpiYp.textContent = formatCurrency(fromCents(expYapeCents));

  const filtered = getFilteredExpensesForTable();
  const subtitle = document.getElementById('expenses-table-subtitle');
  if (subtitle) {
    subtitle.textContent = `${filtered.length} egreso(s) encontrados en "${getPeriodLabelText()}"`;
  }

  const tbody = document.getElementById('expenses-tbody');
  const tfoot = document.getElementById('expenses-tfoot');
  if (!tbody || !tfoot) return;

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7">
          <div class="empty-state">
            <strong>No se encontraron egresos registrados en este filtro</strong>
            <p>Registre un egreso en el formulario superior o cambie el rango de fechas.</p>
          </div>
        </td>
      </tr>
    `;
    tfoot.innerHTML = '';
    return;
  }

  let sumFilteredCents = 0;
  tbody.innerHTML = filtered
    .map((ex) => {
      const amtCents = toCents(ex.amount);
      const amt = fromCents(amtCents);
      sumFilteredCents += amtCents;
      const payBadge =
        normalizePaymentMethodName(ex.paymentMethod) === 'Yape'
          ? `<span class="badge badge-yape">📱 Yape</span>`
          : `<span class="badge badge-efectivo">💵 Efectivo</span>`;

      return `
        <tr>
          <td style="white-space: nowrap; font-size: 0.8rem; color: var(--slate-600);">${formatReadableDateTime(ex.datetime)}</td>
          <td><strong>${escapeHTML(ex.concept)}</strong></td>
          <td><span class="badge badge-expense-cat">${escapeHTML(ex.category)}</span></td>
          <td>${payBadge}</td>
          <td style="font-size: 0.82rem; color: var(--slate-600);">${escapeHTML(ex.note || '—')}</td>
          <td style="text-align: right; font-weight: 800; color: var(--danger-600);">- ${formatCurrency(amt)}</td>
          <td style="text-align: center;">
            <div class="row-actions" style="justify-content: center;">
              <button class="icon-btn edit" onclick="openEditExpenseModal('${ex.id}')" title="Editar egreso">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
              <button class="icon-btn delete" onclick="openDeleteExpenseModal('${ex.id}')" title="Eliminar egreso">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  tfoot.innerHTML = `
    <tr>
      <td colspan="5" style="text-align: right;">TOTAL EGRESOS FILTRADOS (${filtered.length} registros):</td>
      <td style="text-align: right; color: var(--danger-600);">- ${formatCurrency(fromCents(sumFilteredCents))}</td>
      <td></td>
    </tr>
  `;
}

function exportExpensesCSV() {
  const expenses = getFilteredExpensesForTable();
  if (expenses.length === 0) {
    showToast('No hay egresos en la tabla actual para exportar.', true);
    return;
  }

  const headers = ['ID Egreso', 'Fecha y Hora', 'Concepto', 'Categoria', 'Metodo de Pago', 'Observacion', 'Monto (S/)'];
  const escapeCSV = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const delim = getPreferredCsvDelimiter();
  const rows = expenses.map((ex) =>
    [
      escapeCSV(ex.id),
      escapeCSV(formatReadableDateTime(ex.datetime)),
      escapeCSV(ex.concept),
      escapeCSV(ex.category),
      escapeCSV(ex.paymentMethod),
      escapeCSV(ex.note || ''),
      (Number(ex.amount) || 0).toFixed(2)
    ].join(delim)
  );

  const csvContent = '\uFEFF' + [headers.join(delim), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = getLocalNowISOString().slice(0, 10);
  const cfg = getActiveModeConfig();
  a.href = url;
  a.download = `${cfg.filePrefix}_Egresos_${datePart}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast(`Reporte de Egresos Excel (CSV) exportado (${expenses.length} registros).`);
}

function toggleCommissionStatus(id) {
  const rec = state.records.find((r) => r.id === id);
  if (!rec || getEffectiveCommission(rec) <= 0) return;
  rec.commissionPaid = !rec.commissionPaid;
  rec.updatedAt = Date.now();
  saveStateToStorage();
  renderAll();
  showToast(
    rec.commissionPaid
      ? `Comisión marcada como CANCELADA / PAGADA (${rec.doctor})`
      : `Comisión marcada como PENDIENTE (${rec.doctor})`
  );
}

function markAllDoctorCommissionsPaid(doctorName) {
  const periodRecords = getRecordsForPeriod();
  let count = 0;
  const nowTs = Date.now();
  periodRecords.forEach((r) => {
    if (r.doctor === doctorName && !r.commissionPaid && getEffectiveCommission(r) > 0) {
      r.commissionPaid = true;
      r.updatedAt = nowTs;
      count++;
    }
  });
  if (count > 0) {
    saveStateToStorage();
    renderAll();
    showToast(`Se marcaron como CANCELADAS ${count} comisiones para ${doctorName}.`);
  } else {
    showToast(`No hay comisiones pendientes para ${doctorName} en este periodo.`);
  }
}

/* ==========================================================================
   6. RENDERIZADO GENERAL DE VISTAS Y REPORTES
   ========================================================================== */

function populateDatalists() {
  const allDocs = Array.from(
    new Set([...state.doctors, ...state.records.map((r) => r.doctor).filter(Boolean)])
  ).sort();

  const docList = document.getElementById('doctors-datalist');
  if (docList) {
    docList.innerHTML = allDocs.map((d) => `<option value="${escapeHTML(d)}"></option>`).join('');
  }

  const filterDoc = document.getElementById('filter-doctor');
  if (filterDoc) {
    const currentDoc = filterDoc.value || 'ALL';
    filterDoc.innerHTML =
      `<option value="ALL">👨‍⚕️ Todos los Doctores</option>` +
      allDocs.map((d) => `<option value="${escapeHTML(d)}">👨‍⚕️ ${escapeHTML(d)}</option>`).join('');
    filterDoc.value = allDocs.includes(currentDoc) ? currentDoc : 'ALL';
  }

  const provList = document.getElementById('provinces-datalist');
  if (provList) {
    provList.innerHTML = state.provinces
      .slice()
      .sort()
      .map((p) => `<option value="${escapeHTML(p)}"></option>`)
      .join('');
  }

  const filterProv = document.getElementById('filter-province');
  if (filterProv) {
    const currentVal = filterProv.value || 'ALL';
    const allProvs = Array.from(
      new Set([...state.provinces, ...state.records.map((r) => r.province).filter(Boolean)])
    ).sort();
    filterProv.innerHTML =
      `<option value="ALL">Todas las Provincias</option>` +
      allProvs.map((p) => `<option value="${escapeHTML(p)}">${escapeHTML(p)}</option>`).join('');
    filterProv.value = allProvs.includes(currentVal) ? currentVal : 'ALL';
  }

  // Actualizar hints de precios en tarjetas de tipo de placa
  const tPan = state.tariffs['Panorámica'] || { price: 80, commission: 20 };
  const tCef = state.tariffs['Cefalométrica'] || { price: 80, commission: 20 };
  const tPer = state.tariffs['Periapical'] || { price: 25, commission: 0 };
  const tCon = state.tariffs['Tomografía Cone Beam'] || { price: 180, commission: 40 };

  document.getElementById('hint-panoramica').textContent = `S/ ${tPan.price} · Com: S/ ${tPan.commission}`;
  const hintCef = document.getElementById('hint-cefalometrica');
  if (hintCef) hintCef.textContent = `S/ ${tCef.price} · Com: S/ ${tCef.commission}`;
  document.getElementById('hint-periapical').textContent = `S/ ${tPer.price}`;
  document.getElementById('hint-conebeam').textContent = `S/ ${tCon.price} · Com: S/ ${tCon.commission}`;

  // Rellenar formulario de configuración de tarifas
  const cfgPanP = document.getElementById('cfg-price-panoramica');
  if (cfgPanP) {
    cfgPanP.value = tPan.price;
    document.getElementById('cfg-comm-panoramica').value = tPan.commission;
    const cfgCefP = document.getElementById('cfg-price-cefalometrica');
    if (cfgCefP) {
      cfgCefP.value = tCef.price;
      document.getElementById('cfg-comm-cefalometrica').value = tCef.commission;
    }
    document.getElementById('cfg-price-periapical').value = tPer.price;
    document.getElementById('cfg-price-conebeam').value = tCon.price;
    document.getElementById('cfg-comm-conebeam').value = tCon.commission;
  }
}

function getPeriodLabelText() {
  const { start, end } = getEffectiveCustomDateBounds();
  const labels = {
    today: 'Hoy',
    week: 'Esta Semana',
    month: 'Este Mes',
    all: 'Todos los Registros Históricos',
    custom: `Personalizado (${formatYMDToDMY(start)} al ${formatYMDToDMY(end)})`
  };
  return labels[state.dateFilterMode] || 'Periodo Seleccionado';
}

function renderAll() {
  if (!activeSystemMode) return;
  const periodRecords = getRecordsForPeriod();
  const periodExpenses = getExpensesForPeriod();
  const tableRecords = getFilteredRecordsForTable();

  document.getElementById('nav-count-records').textContent = periodRecords.length;
  const navExpCount = document.getElementById('nav-count-expenses');
  if (navExpCount) navExpCount.textContent = periodExpenses.length;
  document.getElementById('active-period-label').textContent = `Mostrando: ${getPeriodLabelText()}`;

  renderKPIs(periodRecords, periodExpenses);
  renderDoctorFilterBanner(periodRecords);
  renderMainTable(tableRecords, periodRecords.length);
  renderExpensesView(periodExpenses);
  renderCashClosing(periodRecords, periodExpenses);
  renderAnalyticsDashboard(periodRecords, periodExpenses);
  renderDoctorsCommissionsView(periodRecords);
}

function renderDoctorFilterBanner(periodRecords) {
  const banner = document.getElementById('doctor-filter-banner');
  if (!banner) return;

  const selectedDoc = document.getElementById('filter-doctor')?.value || 'ALL';
  if (selectedDoc === 'ALL') {
    banner.style.display = 'none';
    return;
  }

  const docRecords = periodRecords.filter((r) => r.doctor === selectedDoc);
  let totalAmtCents = 0;
  let pendingCommCents = 0;
  let paidCommCents = 0;

  docRecords.forEach((r) => {
    totalAmtCents += toCents(r.amount);
    const comCents = toCents(getEffectiveCommission(r));
    if (comCents > 0) {
      if (r.commissionPaid) paidCommCents += comCents;
      else pendingCommCents += comCents;
    }
  });

  const totalAmt = fromCents(totalAmtCents);
  const pendingComm = fromCents(pendingCommCents);
  const paidComm = fromCents(paidCommCents);

  banner.style.display = 'flex';
  banner.innerHTML = `
    <div>
      <div style="font-size: 0.92rem; font-weight: 800; color: var(--slate-900);">
        👨‍⚕️ Órdenes enviadas por: <span style="color: var(--med-blue-700);">${escapeHTML(selectedDoc)}</span>
      </div>
      <div style="font-size: 0.8rem; color: var(--slate-600); margin-top: 2px;">
        <strong>${docRecords.length}</strong> orden(es) en el periodo · Producción: <strong>${formatCurrency(totalAmt)}</strong> ·
        <span style="color: #b45309; font-weight: 700;">⏳ Pendiente: ${formatCurrency(pendingComm)}</span> ·
        <span style="color: var(--brand-emerald-700); font-weight: 700;">✅ Cancelado: ${formatCurrency(paidComm)}</span>
      </div>
    </div>
    <div style="display: flex; gap: 0.5rem; align-items: center;">
      ${
        pendingComm > 0
          ? `<button class="btn btn-emerald btn-sm" onclick="markAllDoctorCommissionsPaid('${escapeHTML(selectedDoc)}')">✅ Marcar Todo Cancelado (${formatCurrency(pendingComm)})</button>`
          : ''
      }
      <button class="btn btn-outline btn-sm" onclick="clearDoctorFilter()">✕ Ver Todos los Doctores</button>
    </div>
  `;
}

function renderKPIs(records, expenses = []) {
  let totalProdCents = 0;
  let totalCommCents = 0;
  let pendingCommCents = 0;
  let paidCommCents = 0;
  let totalEfectivoCents = 0;
  let totalYapeCents = 0;
  let countEfectivo = 0;
  let countYape = 0;
  let countMixto = 0;
  let totalStudiesCount = 0;

  records.forEach((r) => {
    const amtCents = toCents(r.amount);
    const comCents = toCents(getEffectiveCommission(r));
    totalProdCents += amtCents;
    totalCommCents += comCents;
    totalStudiesCount += getRecordPlatesList(r).length;
    if (comCents > 0) {
      if (r.commissionPaid) paidCommCents += comCents;
      else pendingCommCents += comCents;
    }

    const split = getPaymentSplit(r);
    totalEfectivoCents += toCents(split.efectivo);
    totalYapeCents += toCents(split.yape);

    const method = normalizePaymentMethodName(r.paymentMethod);
    if (method === 'Mixto') countMixto++;
    else if (method === 'Yape') countYape++;
    else countEfectivo++;
  });

  let totalExpensesCents = 0;
  let expEfectivoCents = 0;
  let expYapeCents = 0;
  expenses.forEach((ex) => {
    const amtCents = toCents(ex.amount);
    totalExpensesCents += amtCents;
    if (normalizePaymentMethodName(ex.paymentMethod) === 'Yape') expYapeCents += amtCents;
    else expEfectivoCents += amtCents;
  });

  const totalProd = fromCents(totalProdCents);
  const totalComm = fromCents(totalCommCents);
  const pendingComm = fromCents(pendingCommCents);
  const paidComm = fromCents(paidCommCents);
  const totalEfectivo = fromCents(totalEfectivoCents);
  const totalYape = fromCents(totalYapeCents);
  const totalExpenses = fromCents(totalExpensesCents);
  const expEfectivo = fromCents(expEfectivoCents);
  const expYape = fromCents(expYapeCents);

  const netProfit = fromCents(totalProdCents - totalCommCents - totalExpensesCents);
  const marginPct = totalProd > 0 ? ((netProfit / totalProd) * 100).toFixed(1) : '0.0';

  document.getElementById('kpi-total-prod').textContent = formatCurrency(totalProd);
  document.getElementById('kpi-studies-count').textContent = `${totalStudiesCount} estudios (${records.length} órdenes)`;
  document.getElementById('kpi-pay-split').textContent = `Efec: ${formatCurrency(totalEfectivo)} | Yape: ${formatCurrency(totalYape)}`;
  document.getElementById('kpi-pay-counts').textContent = `${countEfectivo} Efec · ${countYape} Yape · ${countMixto} Mixto`;
  document.getElementById('kpi-total-comm').textContent = formatCurrency(totalComm);
  document.getElementById('kpi-comm-status').textContent = `Pendiente: ${formatCurrency(pendingComm)} | Cancelado: ${formatCurrency(paidComm)}`;

  const kpiExp = document.getElementById('kpi-total-expenses');
  if (kpiExp) kpiExp.textContent = formatCurrency(totalExpenses);
  const kpiExpSplit = document.getElementById('kpi-expenses-split');
  if (kpiExpSplit) kpiExpSplit.textContent = `${expenses.length} gastos · Efec: ${formatCurrency(expEfectivo)} | Yape: ${formatCurrency(expYape)}`;

  const netEl = document.getElementById('kpi-net-profit');
  netEl.textContent = formatCurrency(netProfit);
  netEl.style.color = netProfit >= 0 ? 'var(--brand-emerald-700)' : 'var(--danger-600)';
  document.getElementById('kpi-profit-margin').textContent = `Prod. - Comisiones - Egresos (${marginPct}%)`;
}

function getPlateBadgeClass(plateType) {
  if (plateType === 'Panorámica') return 'badge-panoramica';
  if (plateType === 'Cefalométrica') return 'badge-cefalometrica';
  if (plateType === 'Periapical') return 'badge-periapical';
  return 'badge-conebeam';
}

function renderRecordPlatesBadges(r) {
  const plates = getRecordPlatesList(r);
  return `<div style="display: inline-flex; flex-wrap: wrap; gap: 0.28rem;">${plates
    .map((p) => {
      const label = p === 'Panorámica' ? 'P. Panorámica' : p;
      return `<span class="badge ${getPlateBadgeClass(p)}">${escapeHTML(label)}</span>`;
    })
    .join('')}</div>`;
}

function getSmartReportTitle() {
  const titlesByMode = {
    today: 'INFORME DEL DÍA',
    week: 'INFORME DE LA SEMANA',
    month: 'INFORME DEL MES',
    custom: 'INFORME POR PERIODO',
    all: 'INFORME GENERAL'
  };
  return titlesByMode[state.dateFilterMode] || 'INFORME DEL PERIODO';
}

function renderMainTable(records, totalPeriodCount = records.length) {
  const tbody = document.getElementById('records-tbody');
  const tfoot = document.getElementById('records-tfoot');
  const subtitleEl = document.getElementById('table-results-subtitle');
  const extraFilters = hasActiveTableFilters();

  if (subtitleEl) {
    if (extraFilters) {
      subtitleEl.innerHTML =
        `Mostrando <strong>${records.length}</strong> de ${totalPeriodCount} orden(es) en "${escapeHTML(getPeriodLabelText())}" · ` +
        `<span style="color: #b45309; font-weight: 700;">Filtros de tabla activos</span> ` +
        `<button type="button" onclick="clearAllTableFilters()" style="margin-left: 6px; padding: 1px 8px; border-radius: 999px; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; font-size: 0.74rem; font-weight: 700; cursor: pointer;">✕ Limpiar filtros</button>`;
    } else {
      subtitleEl.textContent = `${records.length} orden(es) encontradas en "${getPeriodLabelText()}"`;
    }
  }

  if (records.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="10">
          <div class="empty-state">
            <strong>No se encontraron órdenes radiológicas para este filtro</strong>
            <p>Registre una nueva placa en el formulario o cambie el filtro superior.</p>
          </div>
        </td>
      </tr>
    `;
    tfoot.innerHTML = '';
    return;
  }

  let sumAmountCents = 0;
  let sumCommCents = 0;
  let totalStudiesCount = 0;

  tbody.innerHTML = records
    .map((r) => {
      const amtCents = toCents(r.amount);
      const onlyPer = isRecordOnlyPeriapical(r);
      const comCents = onlyPer ? 0 : toCents(r.commission);
      const netCents = amtCents - comCents;

      const amt = fromCents(amtCents);
      const com = fromCents(comCents);
      const net = fromCents(netCents);

      sumAmountCents += amtCents;
      sumCommCents += comCents;
      totalStudiesCount += getRecordPlatesList(r).length;

      let commBadge = '';
      if (onlyPer || comCents <= 0) {
        commBadge = `<span class="badge" style="background: var(--slate-100); color: var(--slate-500);">Sin comisión</span>`;
      } else {
        commBadge = `<span class="badge ${r.commissionPaid ? 'badge-paid' : 'badge-pending'}" onclick="toggleCommissionStatus('${r.id}')" title="Clic para cambiar entre Pendiente y Cancelado">
          ${formatCurrency(com)} · ${r.commissionPaid ? '✅ Cancelado' : '⏳ Pendiente'}
        </span>`;
      }

      const method = normalizePaymentMethodName(r.paymentMethod);
      let payBadge = '';
      if (method === 'Mixto') {
        const split = getPaymentSplit(r);
        payBadge = `<span class="badge badge-mixto" title="Efectivo: ${formatCurrency(split.efectivo)} + Yape: ${formatCurrency(split.yape)}">
          🔀 Mixto (Ef: S/ ${split.efectivo.toFixed(2)} | Yp: S/ ${split.yape.toFixed(2)})
        </span>`;
      } else if (method === 'Yape') {
        payBadge = `<span class="badge badge-yape">📱 Yape</span>`;
      } else {
        payBadge = `<span class="badge badge-efectivo">💵 Efectivo</span>`;
      }

      return `
        <tr>
          <td style="white-space: nowrap; font-size: 0.8rem; color: var(--slate-600);">${formatReadableDateTime(r.datetime)}</td>
          <td><strong>${escapeHTML(r.patient)}</strong></td>
          <td>
            <span style="cursor: pointer; color: var(--med-blue-800); font-weight: 700; text-decoration: underline dotted;" onclick="filterByDoctorQuick('${escapeHTML(r.doctor)}')" title="Clic para ver todas las órdenes de este doctor">
              ${escapeHTML(r.doctor)}
            </span>
          </td>
          <td><span class="badge" style="background: var(--slate-100); color: var(--slate-700);">${escapeHTML(r.province)}</span></td>
          <td>${renderRecordPlatesBadges(r)}</td>
          <td>${payBadge}</td>
          <td style="text-align: right; font-weight: 700;">${formatCurrency(amt)}</td>
          <td style="text-align: right;">${commBadge}</td>
          <td style="text-align: right; font-weight: 800; color: var(--brand-emerald-700);">${formatCurrency(net)}</td>
          <td style="text-align: center;">
            <div class="row-actions" style="justify-content: center;">
              <button class="icon-btn edit" onclick="openEditModal('${r.id}')" title="Editar registro">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
              <button class="icon-btn delete" onclick="openDeleteModal('${r.id}')" title="Eliminar registro">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  const sumAmount = fromCents(sumAmountCents);
  const sumComm = fromCents(sumCommCents);
  const sumNet = fromCents(sumAmountCents - sumCommCents);
  tfoot.innerHTML = `
    <tr>
      <td colspan="6" style="text-align: right;">TOTALES DE LA TABLA (${records.length} órdenes · ${totalStudiesCount} estudios):</td>
      <td style="text-align: right; color: var(--slate-900);">${formatCurrency(sumAmount)}</td>
      <td style="text-align: right; color: var(--amber-600);">${formatCurrency(sumComm)}</td>
      <td style="text-align: right; color: var(--brand-emerald-700);">${formatCurrency(sumNet)}</td>
      <td></td>
    </tr>
  `;
}

/* ==========================================================================
   7. MÓDULO 3: CIERRE DE CAJA Y PRODUCCIÓN TOTAL DEL DÍA / PERIODO
   ========================================================================== */

function renderCashClosing(records, expenses = []) {
  const cfg = getActiveModeConfig();
  const reportTitleEl = document.getElementById('cash-report-title');
  if (reportTitleEl) {
    reportTitleEl.textContent = getSmartReportTitle();
  }

  let totalProdCents = 0;
  let totalCommCents = 0;
  let paidCommCents = 0;
  let pendingCommCents = 0;
  let efectivoCents = 0;
  let efectivoCnt = 0;
  let yapeCents = 0;
  let yapeCnt = 0;
  let mixtoCnt = 0;
  let totalPlatesCount = 0;

  let totalExpensesCents = 0;
  let expEfectivoCents = 0;
  let expYapeCents = 0;
  expenses.forEach((ex) => {
    const amtCents = toCents(ex.amount);
    totalExpensesCents += amtCents;
    if (normalizePaymentMethodName(ex.paymentMethod) === 'Yape') expYapeCents += amtCents;
    else expEfectivoCents += amtCents;
  });

  const plateMeta = {
    'Tomografía Cone Beam': { label: 'Tomografía', count: 0, amountCents: 0, commCents: 0, color: 'var(--brand-emerald-700)', bg: 'var(--brand-emerald-50)' },
    'Panorámica': { label: 'P. Panorámica', count: 0, amountCents: 0, commCents: 0, color: 'var(--med-blue-700)', bg: 'var(--med-blue-50)' },
    'Cefalométrica': { label: 'Cefalométrica', count: 0, amountCents: 0, commCents: 0, color: '#0f766e', bg: '#f0fdfa' },
    'Periapical': { label: 'Periapical', count: 0, amountCents: 0, commCents: 0, color: '#4338ca', bg: '#eef2ff' }
  };

  const byPlate = {};
  const preferredOrder = ['Tomografía Cone Beam', 'Panorámica', 'Cefalométrica', 'Periapical'];
  preferredOrder.forEach((k) => {
    if (cfg.allowedPlates.includes(k)) {
      byPlate[k] = { ...plateMeta[k] };
    }
  });

  const byDoctor = {};

  records.forEach((r) => {
    const amtCents = toCents(r.amount);
    const comCents = toCents(getEffectiveCommission(r));
    totalProdCents += amtCents;
    totalCommCents += comCents;
    if (comCents > 0) {
      if (r.commissionPaid) paidCommCents += comCents;
      else pendingCommCents += comCents;
    }

    const split = getPaymentSplit(r);
    efectivoCents += toCents(split.efectivo);
    yapeCents += toCents(split.yape);

    const method = normalizePaymentMethodName(r.paymentMethod);
    if (method === 'Mixto') mixtoCnt++;
    else if (method === 'Yape') yapeCnt++;
    else efectivoCnt++;

    const shares = getRecordPlateShares(r);
    shares.forEach((sh) => {
      if (!byPlate[sh.plate]) {
        byPlate[sh.plate] = plateMeta[sh.plate]
          ? { ...plateMeta[sh.plate] }
          : { label: sh.plate, count: 0, amountCents: 0, commCents: 0, color: 'var(--slate-800)', bg: 'var(--slate-50)' };
      }
      byPlate[sh.plate].count++;
      byPlate[sh.plate].amountCents += toCents(sh.amount);
      byPlate[sh.plate].commCents += toCents(sh.comm);
      totalPlatesCount++;
    });

    const doc = r.doctor || 'Sin Especificar';
    if (!byDoctor[doc]) {
      byDoctor[doc] = { count: 0, amountCents: 0, commCents: 0 };
    }
    byDoctor[doc].count++;
    byDoctor[doc].amountCents += amtCents;
    byDoctor[doc].commCents += comCents;
  });

  const totalProd = fromCents(totalProdCents);
  const totalComm = fromCents(totalCommCents);
  const paidComm = fromCents(paidCommCents);
  const pendingComm = fromCents(pendingCommCents);
  const efectivoAmt = fromCents(efectivoCents);
  const yapeAmt = fromCents(yapeCents);
  const totalExpenses = fromCents(totalExpensesCents);
  const expEfectivo = fromCents(expEfectivoCents);
  const expYape = fromCents(expYapeCents);

  document.getElementById('cash-period-subtitle').textContent =
    `Periodo evaluado: ${getPeriodLabelText()} · Órdenes: ${records.length} · Estudios: ${totalPlatesCount} · Egresos: ${expenses.length}`;

  // Resumen superior destacado de cantidades de exámenes (+ Egresos en Tomografías/Radiografías)
  const countsStrip = document.getElementById('cash-exam-counts-strip');
  if (countsStrip) {
    const stripCards = Object.entries(byPlate).map(([, item]) => `
      <div class="report-exam-count-card" style="background: ${item.bg};">
        <div>
          <span class="exam-label" style="color: ${item.color};">${escapeHTML(item.label)}</span>
          <div class="exam-sub">Total: ${formatCurrency(fromCents(item.amountCents))}</div>
        </div>
        <div class="exam-qty" style="color: ${item.color};">${item.count}</div>
      </div>
    `);

    if (cfg.key !== 'general' || expenses.length > 0) {
      stripCards.push(`
        <div class="report-exam-count-card" style="background: #fef2f2; border-color: #fecaca;">
          <div>
            <span class="exam-label" style="color: var(--danger-600);">Egresos / Gastos</span>
            <div class="exam-sub">Total: - ${formatCurrency(totalExpenses)}</div>
          </div>
          <div class="exam-qty" style="color: var(--danger-600);">${expenses.length}</div>
        </div>
      `);
    }

    const colClass = stripCards.length <= 2 ? 'cols-2' : stripCards.length === 3 ? 'cols-3' : 'cols-4';
    countsStrip.className = `report-exam-counts-grid ${colClass}`;
    countsStrip.innerHTML = stripCards.join('');
  }

  const netProfit = fromCents(totalProdCents - totalCommCents - totalExpensesCents);

  // 1. Balance Financiero
  document.getElementById('cash-financial-summary').innerHTML = `
    <div class="breakdown-item">
      <span><strong>Producción Total Cobrada</strong></span>
      <strong style="font-size: 1.08rem; color: var(--med-blue-800);">${formatCurrency(totalProd)}</strong>
    </div>
    <div class="breakdown-item">
      <span><strong>(-) Total Comisiones a Doctores</strong><br><small style="color: var(--slate-500);">Canceladas: ${formatCurrency(paidComm)} | Pendientes: ${formatCurrency(pendingComm)}</small></span>
      <strong style="font-size: 1.02rem; color: var(--amber-600);">- ${formatCurrency(totalComm)}</strong>
    </div>
    <div class="breakdown-item" style="background: #fef2f2; border-color: #fecaca;">
      <span><strong style="color: #991b1b;">(-) Total Egresos / Gastos</strong><br><small style="color: #7f1d1d;">${expenses.length} registro(s) · Efec: ${formatCurrency(expEfectivo)} | Yape: ${formatCurrency(expYape)}</small></span>
      <strong style="font-size: 1.02rem; color: var(--danger-600);">- ${formatCurrency(totalExpenses)}</strong>
    </div>
    <div class="breakdown-item" style="background: var(--brand-emerald-50); border-color: var(--brand-emerald-100);">
      <span><strong style="color: var(--brand-emerald-900);">(=) Utilidad Neta Real</strong><br><small style="color: var(--brand-emerald-800);">Producción - Comisiones - Egresos</small></span>
      <strong style="font-size: 1.22rem; color: ${netProfit >= 0 ? 'var(--brand-emerald-700)' : 'var(--danger-600)'};">${formatCurrency(netProfit)}</strong>
    </div>
  `;

  // 2. Desglose por Método de Pago (incluyendo descuento de egresos por medio de pago)
  const efecPct = totalProdCents > 0 ? Math.round((efectivoCents / totalProdCents) * 100) : 0;
  const yapePct = totalProdCents > 0 ? Math.round((yapeCents / totalProdCents) * 100) : 0;
  const netCashBox = fromCents(efectivoCents - paidCommCents - expEfectivoCents);
  const netYapeBox = fromCents(yapeCents - expYapeCents);

  document.getElementById('cash-payment-breakdown').innerHTML = `
    <div class="breakdown-item" style="flex-direction: column; align-items: stretch;">
      <div style="display: flex; justify-content: space-between;">
        <span><strong>💵 Ingresos en Efectivo</strong> (${efectivoCnt} directos + ${mixtoCnt} mixtos)</span>
        <strong style="color: var(--brand-emerald-700);">${formatCurrency(efectivoAmt)} (${efecPct}%)</strong>
      </div>
      <div class="progress-bar-wrap">
        <div class="progress-bar-fill" style="width: ${efecPct}%; background: var(--brand-emerald-600);"></div>
      </div>
    </div>

    <div class="breakdown-item" style="flex-direction: column; align-items: stretch;">
      <div style="display: flex; justify-content: space-between;">
        <span><strong>📱 Ingresos en Yape</strong> (${yapeCnt} directos + ${mixtoCnt} mixtos)</span>
        <strong style="color: var(--yape-purple);">${formatCurrency(yapeAmt)} (${yapePct}%)</strong>
      </div>
      <div class="progress-bar-wrap">
        <div class="progress-bar-fill" style="width: ${yapePct}%; background: var(--yape-purple);"></div>
      </div>
    </div>

    <div class="breakdown-item">
      <span><strong>Efectivo Físico Neto en Caja</strong><br><small style="color: var(--slate-500);">Efectivo - Comisiones Canceladas - Egresos Efec.</small></span>
      <strong style="white-space: nowrap; font-size: 1.05rem; color: ${netCashBox >= 0 ? 'var(--slate-900)' : 'var(--danger-600)'};">${formatCurrency(netCashBox)}</strong>
    </div>

    <div class="breakdown-item">
      <span><strong>Yape Neto en Cuenta</strong><br><small style="color: var(--slate-500);">Ingresos Yape - Egresos Yape</small></span>
      <strong style="white-space: nowrap; font-size: 1.05rem; color: ${netYapeBox >= 0 ? 'var(--yape-purple)' : 'var(--danger-600)'};">${formatCurrency(netYapeBox)}</strong>
    </div>
  `;

  // 3. Estudios Realizados por Tipo de Placa
  document.getElementById('cash-plate-breakdown').innerHTML =
    Object.entries(byPlate)
      .map(
        ([plate, info]) => `
        <div class="breakdown-item">
          <div>
            <strong>${escapeHTML(info.label || plate)}</strong>
            <div style="font-size: 0.78rem; color: var(--slate-500);">Cantidad: <strong>${info.count}</strong> estudio(s)</div>
          </div>
          <div style="text-align: right;">
            <strong>${formatCurrency(fromCents(info.amountCents))}</strong>
            <div style="font-size: 0.75rem; color: var(--amber-600);">Com: ${formatCurrency(fromCents(info.commCents))}</div>
          </div>
        </div>
      `
      )
      .join('') +
    `
    <div class="breakdown-item" style="background: var(--med-blue-50); border-color: var(--med-blue-100);">
      <strong>Total de Estudios Realizados</strong>
      <strong style="font-size: 1.1rem; color: var(--med-blue-800);">${totalPlatesCount} placas</strong>
    </div>
  `;

  // 4. Tabla de Doctores en el Cierre (si existiera en el DOM)
  const docRows = Object.entries(byDoctor).sort((a, b) => b[1].amountCents - a[1].amountCents);
  const cashDocsTbody = document.getElementById('cash-doctors-tbody');
  if (cashDocsTbody) {
    if (docRows.length === 0) {
      cashDocsTbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 1.5rem; color: var(--slate-500);">Sin registros en este periodo.</td></tr>`;
    } else {
      cashDocsTbody.innerHTML = docRows
        .map(
          ([doc, d]) => `
          <tr>
            <td><strong>${escapeHTML(doc)}</strong></td>
            <td style="text-align: center;">${d.count}</td>
            <td style="text-align: right;">${formatCurrency(fromCents(d.amountCents))}</td>
            <td style="text-align: right; color: var(--amber-600); font-weight: 700;">${formatCurrency(fromCents(d.commCents))}</td>
            <td style="text-align: right; color: var(--brand-emerald-700); font-weight: 700;">${formatCurrency(fromCents(d.amountCents - d.commCents))}</td>
          </tr>
        `
        )
        .join('');
    }
  }
}

/* ==========================================================================
   8. MÓDULO 4: REPORTES AVANZADOS Y ESTADÍSTICAS (DASHBOARD ANALÍTICO)
   ========================================================================== */

function renderAnalyticsDashboard(records, expenses = []) {
  const cfg = getActiveModeConfig();
  // 1. Ranking de Doctores
  const docMap = {};
  records.forEach((r) => {
    const doc = r.doctor || 'Sin especificar';
    if (!docMap[doc]) docMap[doc] = { count: 0, amountCents: 0, commCents: 0 };
    docMap[doc].count++;
    docMap[doc].amountCents += toCents(r.amount);
    docMap[doc].commCents += toCents(getEffectiveCommission(r));
  });

  const docRanking = Object.entries(docMap).sort((a, b) => b[1].count - a[1].count || b[1].amountCents - a[1].amountCents);
  const maxDocCount = docRanking.length > 0 ? docRanking[0][1].count : 1;

  const docContainer = document.getElementById('analytics-doctors-ranking');
  if (docRanking.length === 0) {
    docContainer.innerHTML = `<div class="empty-state">No hay datos de doctores en este rango de fechas.</div>`;
  } else {
    docContainer.innerHTML = docRanking
      .map(([doc, info], idx) => {
        const pct = Math.round((info.count / maxDocCount) * 100);
        const amt = fromCents(info.amountCents);
        const comm = fromCents(info.commCents);
        const net = fromCents(info.amountCents - info.commCents);
        return `
          <div class="ranking-item">
            <div class="ranking-top">
              <div>
                <span class="rank-number ${idx === 0 ? 'top-1' : ''}">${idx + 1}</span>
                <strong>${escapeHTML(doc)}</strong>
              </div>
              <div style="text-align: right;">
                <span class="badge badge-panoramica">${info.count} placas</span>
                <strong style="margin-left: 0.4rem;">${formatCurrency(amt)}</strong>
              </div>
            </div>
            <div class="progress-bar-wrap">
              <div class="progress-bar-fill" style="width: ${pct}%; background: linear-gradient(90deg, var(--med-blue-600), var(--brand-emerald-500));"></div>
            </div>
            <div style="font-size: 0.74rem; color: var(--slate-500); margin-top: 0.25rem; display: flex; justify-content: space-between;">
              <span>Comisión generada: ${formatCurrency(comm)}</span>
              <span>Aporte Neto BioDent: ${formatCurrency(net)}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 2. Tipo de Placa más Vendida (Gráfico Donut SVG + Leyenda)
  const plateColors = {
    'Panorámica': '#0284c7',
    'Cefalométrica': '#0d9488',
    'Periapical': '#4f46e5',
    'Tomografía Cone Beam': '#059669'
  };

  const plateCounts = {};
  cfg.allowedPlates.forEach((p) => {
    plateCounts[p] = { count: 0, amount: 0 };
  });

  let totalPlates = 0;
  records.forEach((r) => {
    const shares = getRecordPlateShares(r);
    shares.forEach((sh) => {
      if (!plateCounts[sh.plate]) plateCounts[sh.plate] = { count: 0, amount: 0 };
      plateCounts[sh.plate].count++;
      plateCounts[sh.plate].amount += sh.amount;
      totalPlates++;
    });
  });
  let cumulativePercent = 0;
  const radius = 60;
  const circumference = 2 * Math.PI * radius;

  const circlesSvg = Object.entries(plateCounts)
    .map(([plate, data]) => {
      const pct = totalPlates > 0 ? data.count / totalPlates : 0;
      const strokeDasharray = `${pct * circumference} ${circumference}`;
      const strokeDashoffset = -cumulativePercent * circumference;
      cumulativePercent += pct;
      return `<circle r="${radius}" cx="80" cy="80" fill="transparent" stroke="${plateColors[plate] || '#64748b'}" stroke-width="24" stroke-dasharray="${strokeDasharray}" stroke-dashoffset="${strokeDashoffset}" transform="rotate(-90 80 80)" />`;
    })
    .join('');

  document.getElementById('analytics-plates-chart').innerHTML = `
    <div class="donut-layout">
      <div style="position: relative; width: 160px; height: 160px; display: flex; align-items: center; justify-content: center;">
        <svg width="160" height="160" viewBox="0 0 160 160">
          <circle r="${radius}" cx="80" cy="80" fill="transparent" stroke="#e2e8f0" stroke-width="24" />
          ${circlesSvg}
        </svg>
        <div style="position: absolute; text-align: center;">
          <div style="font-size: 1.35rem; font-weight: 800; color: var(--slate-900); line-height: 1;">${totalPlates}</div>
          <div style="font-size: 0.7rem; color: var(--slate-500); font-weight: 700; text-transform: uppercase;">Estudios</div>
        </div>
      </div>

      <div class="donut-legend">
        ${Object.entries(plateCounts)
          .map(([plate, data]) => {
            const pct = totalPlates > 0 ? ((data.count / totalPlates) * 100).toFixed(1) : '0.0';
            return `
              <div class="legend-item">
                <div>
                  <span class="legend-dot" style="background: ${plateColors[plate] || '#64748b'};"></span>
                  <strong>${escapeHTML(plate)}</strong>
                  <div style="font-size: 0.75rem; color: var(--slate-500); margin-left: 1.25rem;">${data.count} vendidos (${pct}%)</div>
                </div>
                <strong style="color: var(--slate-800);">${formatCurrency(data.amount)}</strong>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;

  // 3. Distribución Geográfica por Provincias
  const provMap = {};
  records.forEach((r) => {
    const p = r.province || 'No especificada';
    if (!provMap[p]) provMap[p] = { count: 0, amount: 0 };
    provMap[p].count++;
    provMap[p].amount += Number(r.amount) || 0;
  });

  const provList = Object.entries(provMap).sort((a, b) => b[1].count - a[1].count);
  const provContainer = document.getElementById('analytics-provinces-chart');

  if (provList.length === 0) {
    provContainer.innerHTML = `<div class="empty-state">Sin datos de provincias en este rango.</div>`;
  } else {
    provContainer.innerHTML = provList
      .map(([prov, info]) => {
        const pct = totalPlates > 0 ? Math.round((info.count / totalPlates) * 100) : 0;
        return `
          <div class="ranking-item">
            <div class="ranking-top">
              <strong>📍 ${escapeHTML(prov)}</strong>
              <span><strong>${info.count} pac.</strong> (${pct}%) · ${formatCurrency(info.amount)}</span>
            </div>
            <div class="progress-bar-wrap">
              <div class="progress-bar-fill" style="width: ${pct}%; background: var(--med-blue-600);"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 4. Métricas Financieras de Rendimiento (incluye descuento de Egresos diarios)
  let totalAmtCents = 0;
  let totalCommCents = 0;
  let totalExpCents = 0;
  const byDay = {};

  records.forEach((r) => {
    const amtCents = toCents(r.amount);
    const comCents = toCents(getEffectiveCommission(r));
    totalAmtCents += amtCents;
    totalCommCents += comCents;
    const dayKey = getRecordYMD(r.datetime);
    if (dayKey) {
      if (!byDay[dayKey]) byDay[dayKey] = { prodCents: 0, expCents: 0, netCents: 0, count: 0 };
      byDay[dayKey].prodCents += amtCents;
      byDay[dayKey].netCents += amtCents - comCents;
      byDay[dayKey].count++;
    }
  });

  expenses.forEach((ex) => {
    const amtCents = toCents(ex.amount);
    totalExpCents += amtCents;
    const dayKey = getRecordYMD(ex.datetime);
    if (dayKey) {
      if (!byDay[dayKey]) byDay[dayKey] = { prodCents: 0, expCents: 0, netCents: 0, count: 0 };
      byDay[dayKey].expCents += amtCents;
      byDay[dayKey].netCents -= amtCents;
    }
  });

  const totalAmt = fromCents(totalAmtCents);
  const totalComm = fromCents(totalCommCents);
  const totalExp = fromCents(totalExpCents);
  const avgTicket = totalPlates > 0 ? totalAmt / totalPlates : 0;
  const dayEntries = Object.entries(byDay).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7);

  document.getElementById('analytics-financial-metrics').innerHTML = `
    <div class="form-row" style="margin-bottom: 1rem;">
      <div class="breakdown-item">
        <div>
          <span style="font-size: 0.76rem; color: var(--slate-500);">Ticket Promedio por Estudio</span>
          <div style="font-size: 1.15rem; font-weight: 800; color: var(--med-blue-800);">${formatCurrency(avgTicket)}</div>
        </div>
      </div>
      <div class="breakdown-item">
        <div>
          <span style="font-size: 0.76rem; color: var(--slate-500);">Retención Neta (Post-Comisión y Egresos)</span>
          <div style="font-size: 1.15rem; font-weight: 800; color: var(--brand-emerald-700);">
            ${totalAmt > 0 ? (((totalAmt - totalComm - totalExp) / totalAmt) * 100).toFixed(1) : '0.0'}%
          </div>
        </div>
      </div>
    </div>
    <h4 style="font-size: 0.8rem; text-transform: uppercase; color: var(--slate-500); margin-bottom: 0.6rem;">Rendimiento por Fecha (Últimos días activos)</h4>
    ${
      dayEntries.length === 0
        ? `<div class="empty-state">Sin movimientos registrados.</div>`
        : dayEntries
            .map(
              ([day, d]) => {
                const dProd = fromCents(d.prodCents);
                const dExp = fromCents(d.expCents);
                const dNet = fromCents(d.netCents);
                return `
              <div class="breakdown-item" style="margin-bottom: 0.5rem;">
                <div>
                  <strong>📅 ${formatYMDToDMY(day)}</strong>
                  <span style="font-size: 0.78rem; color: var(--slate-500); margin-left: 0.5rem;">(${d.count} órdenes${dExp > 0 ? ` · Egr: ${formatCurrency(dExp)}` : ''})</span>
                </div>
                <div style="text-align: right;">
                  <span style="font-size: 0.8rem; color: var(--slate-600);">Bruto: ${formatCurrency(dProd)}</span> ·
                  <strong style="color: ${dNet >= 0 ? 'var(--brand-emerald-700)' : 'var(--danger-600)'};">Neto: ${formatCurrency(dNet)}</strong>
                </div>
              </div>
            `;
              }
            )
            .join('')
    }
  `;
}

/* ==========================================================================
   9. VISTA DE COMISIONES Y DIRECTORIO DE DOCTORES
   ========================================================================== */

function renderDoctorsCommissionsView(records) {
  const map = {};
  state.doctors.forEach((d) => {
    map[d] = { count: 0, pan: 0, cef: 0, per: 0, cone: 0, prodCents: 0, paidCents: 0, pendingCents: 0 };
  });

  records.forEach((r) => {
    const doc = r.doctor || 'Sin especificar';
    if (!map[doc]) {
      map[doc] = { count: 0, pan: 0, cef: 0, per: 0, cone: 0, prodCents: 0, paidCents: 0, pendingCents: 0 };
    }
    map[doc].count++;
    getRecordPlatesList(r).forEach((p) => {
      if (p === 'Panorámica') map[doc].pan++;
      else if (p === 'Cefalométrica') map[doc].cef++;
      else if (p === 'Periapical') map[doc].per++;
      else map[doc].cone++;
    });

    map[doc].prodCents += toCents(r.amount);
    const comCents = toCents(getEffectiveCommission(r));
    if (comCents > 0) {
      if (r.commissionPaid) map[doc].paidCents += comCents;
      else map[doc].pendingCents += comCents;
    }
  });

  const rows = Object.entries(map).sort((a, b) => b[1].pendingCents - a[1].pendingCents || b[1].count - a[1].count);
  const tbody = document.getElementById('doctors-commissions-tbody');

  if (rows.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7">
          <div class="empty-state">
            <strong>Aún no hay doctores ni comisiones registradas</strong>
            <p>Al registrar la primera orden radiológica o agregar un doctor, aparecerá aquí automáticamente.</p>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  const cfg = getActiveModeConfig();
  tbody.innerHTML = rows
    .map(([doc, info]) => {
      const prod = fromCents(info.prodCents);
      const paid = fromCents(info.paidCents);
      const pending = fromCents(info.pendingCents);
      let platesDetail = `Pan: ${info.pan} · Cef: ${info.cef} · Per: ${info.per} · Tomo: ${info.cone}`;
      if (cfg.key === 'tomografias') {
        platesDetail = `Tomografía: ${info.cone}`;
      } else if (cfg.key === 'radiografias') {
        platesDetail = `Pan: ${info.pan} · Cef: ${info.cef}`;
      }
      return `
      <tr>
        <td><strong>${escapeHTML(doc)}</strong></td>
        <td style="text-align: center;"><strong>${info.count}</strong></td>
        <td style="font-size: 0.8rem; color: var(--slate-600);">
          ${platesDetail}
        </td>
        <td style="text-align: right; font-weight: 700;">${formatCurrency(prod)}</td>
        <td style="text-align: right; color: var(--brand-emerald-700); font-weight: 700;">${formatCurrency(paid)}</td>
        <td style="text-align: right; color: var(--amber-600); font-weight: 800;">${formatCurrency(pending)}</td>
        <td style="text-align: center;">
          <div style="display: inline-flex; gap: 0.4rem; align-items: center;">
            <button class="btn btn-outline btn-sm" onclick="filterByDoctorQuick('${escapeHTML(doc)}')">🔍 Ver Órdenes</button>
            ${
              pending > 0
                ? `<button class="btn btn-emerald btn-sm" onclick="markAllDoctorCommissionsPaid('${escapeHTML(doc)}')">✅ Cancelar S/ ${pending.toFixed(2)}</button>`
                : `<span class="badge badge-paid">✅ Cancelado</span>`
            }
          </div>
        </td>
      </tr>
    `;
    })
    .join('');
}

/* ==========================================================================
   10. MÓDULO 5: PORTABILIDAD OFFLINE (BACKUP JSON, RESTORE JSON, EXCEL CSV)
   ========================================================================== */

function exportBackupJSON() {
  if (!Array.isArray(state.records) || state.records.length === 0) {
    loadStateFromStorage();
  }
  const cfg = getActiveModeConfig();

  const payload = {
    system: `${cfg.title} - Control y Gestión de Radiología, Comisiones y Egresos`,
    mode: cfg.key,
    author: 'By. Carlos Neira',
    version: '2.0',
    exportedAt: new Date().toISOString(),
    records: state.records,
    expenses: state.expenses || [],
    doctors: state.doctors,
    provinces: state.provinces,
    tariffs: state.tariffs
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = getLocalNowISOString().slice(0, 10);
  a.href = url;
  a.download = `${cfg.filePrefix}_Backup_${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast(`Backup JSON descargado (${state.records.length} órdenes, ${(state.expenses || []).length} egresos).`);
}

function triggerImportJSON() {
  const input = document.getElementById('hidden-json-input');
  input.value = '';
  input.click();
}

function normalizeSinglePlateName(rawName) {
  const s = String(rawName || '').trim();
  const low = s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!low) return '';
  if (low.includes('tomograf') || low.includes('cone') || low.includes('3d')) return 'Tomografía Cone Beam';
  if (low.includes('panoram')) return 'Panorámica';
  if (low.includes('cefalo')) return 'Cefalométrica';
  if (low.includes('periap')) return 'Periapical';
  return s;
}

function normalizeImportedRecord(r, idx) {
  if (!r || typeof r !== 'object') return null;
  const amount = parseFlexNumber(r.amount ?? r.monto ?? r.total ?? 0) || 0;
  const rawPlateStr = String(r.plateType ?? r.tipoPlaca ?? r.placa ?? 'Panorámica').trim() || 'Panorámica';
  const rawList = Array.isArray(r.plateTypes) && r.plateTypes.length > 0
    ? r.plateTypes
    : rawPlateStr.split(/\s*\+\s*|\s*,\s*/);
  const plateTypes = Array.from(new Set(rawList.map((p) => normalizeSinglePlateName(p)).filter(Boolean)));
  if (plateTypes.length === 0) plateTypes.push('Panorámica');

  const plateType = plateTypes.join(' + ');
  const onlyPer = isPlateListOnlyPeriapical(plateTypes);
  const rawComm = parseFlexNumber(r.commission ?? r.comision ?? 0) || 0;
  const commission = onlyPer ? 0 : rawComm;
  const paymentMethod = String(r.paymentMethod ?? r.metodoPago ?? r.pago ?? 'Efectivo').trim() || 'Efectivo';

  let amountEfectivo = parseFlexNumber(r.amountEfectivo);
  let amountYape = parseFlexNumber(r.amountYape);
  if (isNaN(amountEfectivo) || isNaN(amountYape)) {
    if (paymentMethod === 'Yape') {
      amountEfectivo = 0;
      amountYape = amount;
    } else if (paymentMethod === 'Mixto') {
      amountEfectivo = amount / 2;
      amountYape = amount - amountEfectivo;
    } else {
      amountEfectivo = amount;
      amountYape = 0;
    }
  }

  return sanitizeStoredRecord({
    id: String(r.id || `ORD-IMP-${Date.now()}-${idx}`),
    datetime: normalizeDateTimeString(r.datetime || r.fecha || r.date),
    patient: String(r.patient ?? r.paciente ?? 'Paciente').trim(),
    doctor: String(r.doctor ?? r.doctorSolicitante ?? 'Sin especificar').trim(),
    province: String(r.province ?? r.provincia ?? 'Chota').trim(),
    plateType,
    plateTypes,
    amount: parseAmountSafe(amount),
    commission: parseAmountSafe(commission),
    paymentMethod,
    amountEfectivo: parseAmountSafe(amountEfectivo),
    amountYape: parseAmountSafe(amountYape),
    commissionPaid: Boolean(r.commissionPaid ?? r.comisionPagada ?? false),
    updatedAt: Number(r.updatedAt) || Date.now()
  });
}

function parseCSVBackupRecords(csvText) {
  let lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length > 0 && /^sep=./i.test(lines[0])) {
    lines = lines.slice(1);
  }
  if (lines.length < 2) return [];

  // Autodetectar separador: punto y coma (Excel español) o coma (CSV estándar)
  const headerLine = lines[0];
  const semiCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  const delimiter = semiCount >= commaCount && semiCount > 0 ? ';' : ',';

  const splitCSVLine = (line) => {
    const res = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        res.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    res.push(cur.trim());
    return res;
  };

  return lines.slice(1).map((line, idx) => {
    const cols = splitCSVLine(line);
    if (cols.length < 6) return null;
    return normalizeImportedRecord(
      {
        id: cols[0],
        datetime: cols[1],
        patient: cols[2],
        doctor: cols[3],
        province: cols[4],
        plateType: cols[5],
        paymentMethod: cols[6],
        amountEfectivo: cols[7],
        amountYape: cols[8],
        amount: cols[9],
        commission: cols[10],
        commissionPaid: String(cols[11] || '').toLowerCase().includes('cancelado')
      },
      idx
    );
  }).filter(Boolean);
}

function filterRecordForAllowedPlates(r, allowedPlates) {
  const plates = getRecordPlatesList(r);
  const matching = plates.filter((p) => allowedPlates.includes(p));
  if (matching.length === 0) return null;

  // Si todas las placas del registro ya pertenecen al sistema destino, pasa completo
  if (matching.length === plates.length) {
    return {
      ...r,
      plateTypes: matching,
      plateType: matching.join(' + ')
    };
  }

  // Si era un registro combinado (ej. Panorámica + Tomografía), extraer solo la parte que corresponde
  const shares = getRecordPlateShares(r).filter((sh) => allowedPlates.includes(sh.plate));
  const subAmount = Math.round(shares.reduce((sum, sh) => sum + (Number(sh.amount) || 0), 0) * 100) / 100;
  const subComm = Math.round(shares.reduce((sum, sh) => sum + (Number(sh.comm) || 0), 0) * 100) / 100;
  const ratio = (Number(r.amount) || 0) > 0 ? subAmount / (Number(r.amount) || 1) : 1;
  const split = getPaymentSplit(r);
  const subEfec = Math.round(split.efectivo * ratio * 100) / 100;
  const subYape = Math.max(0, Math.round((subAmount - subEfec) * 100) / 100);

  return {
    ...r,
    plateTypes: matching,
    plateType: matching.join(' + '),
    amount: subAmount,
    commission: isPlateListOnlyPeriapical(matching) ? 0 : subComm,
    amountEfectivo: r.paymentMethod === 'Yape' ? 0 : r.paymentMethod === 'Mixto' ? subEfec : subAmount,
    amountYape: r.paymentMethod === 'Yape' ? subAmount : r.paymentMethod === 'Mixto' ? subYape : 0
  };
}

function resetAllTableFiltersForImport() {
  const searchEl = document.getElementById('search-input');
  if (searchEl) searchEl.value = '';
  ['filter-doctor', 'filter-comm-status', 'filter-plate', 'filter-payment', 'filter-province'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = 'ALL';
  });
}

function handleImportJSONFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const rawText = String(e.target.result || '').trim();
      let importedRecords = [];
      let importedExpenses = [];
      let importedDoctors = [];
      let importedProvinces = [];
      let importedTariffs = null;

      if (file.name.toLowerCase().endsWith('.csv') || (!rawText.startsWith('{') && !rawText.startsWith('['))) {
        importedRecords = parseCSVBackupRecords(rawText);
      } else {
        const data = JSON.parse(rawText.replace(/^\uFEFF/, ''));
        const rawList = Array.isArray(data)
          ? data
          : Array.isArray(data.records)
            ? data.records
            : Array.isArray(data.data)
              ? data.data
              : null;

        if (!rawList) {
          showToast('El archivo seleccionado no tiene el formato válido de BioDent.', true);
          return;
        }

        importedRecords = rawList.map((r, idx) => normalizeImportedRecord(r, idx)).filter(Boolean);
        if (Array.isArray(data.expenses)) {
          importedExpenses = data.expenses
            .filter((ex) => ex && typeof ex === 'object')
            .map((ex, idx) => ({
              id: String(ex.id || `EGR-IMP-${Date.now()}-${idx}`),
              datetime: normalizeDateTimeString(ex.datetime || ex.fecha),
              concept: String(ex.concept || ex.concepto || 'Egreso').trim(),
              category: String(ex.category || ex.categoria || 'Otros').trim(),
              amount: parseFloat(ex.amount ?? ex.monto ?? 0) || 0,
              paymentMethod: String(ex.paymentMethod || ex.pago || 'Efectivo').trim(),
              note: String(ex.note || ex.nota || '').trim()
            }));
        }
        if (Array.isArray(data.doctors)) importedDoctors = data.doctors;
        if (Array.isArray(data.provinces)) importedProvinces = data.provinces;
        if (data.tariffs && typeof data.tariffs === 'object') importedTariffs = data.tariffs;
      }

      if (importedRecords.length === 0 && importedExpenses.length === 0) {
        tryRecoverFromIndexedDB();
        showToast(
          `⚠️ El archivo de respaldo seleccionado está vacío (0 registros). No se borraron sus datos actuales.`,
          true
        );
        return;
      }

      // Filtro de seguridad automático según el sistema activo (Tomografías / Radiografías / General)
      const cfg = getActiveModeConfig();
      const rawTotalBeforeFilter = importedRecords.length;
      if (cfg.key !== 'general') {
        importedRecords = importedRecords
          .map((r) => filterRecordForAllowedPlates(r, cfg.allowedPlates))
          .filter(Boolean);
      }
      const skippedByMode = rawTotalBeforeFilter - importedRecords.length;

      if (importedRecords.length === 0 && importedExpenses.length === 0) {
        showToast(
          `⚠️ Ningún registro del archivo pertenece a "${cfg.title}" (se omitieron ${skippedByMode} de otros tipos de placa).`,
          true
        );
        return;
      }

      const KEYS = getStorageKeys();
      const importedIdSet = new Set(importedRecords.map((r) => r.id));
      if (Array.isArray(state.deletedIds)) {
        state.deletedIds = state.deletedIds.filter((id) => !importedIdSet.has(id));
        localStorage.setItem(KEYS.DELETED_IDS, JSON.stringify(state.deletedIds));
      }

      const importedExpIdSet = new Set(importedExpenses.map((ex) => ex.id));
      if (Array.isArray(state.deletedExpenseIds)) {
        state.deletedExpenseIds = state.deletedExpenseIds.filter((id) => !importedExpIdSet.has(id));
        localStorage.setItem(KEYS.DELETED_EXPENSE_IDS, JSON.stringify(state.deletedExpenseIds));
      }

      // Combinar registros existentes con los importados sin duplicar para no perder órdenes nuevas
      const existingById = new Map();
      state.records.forEach((r) => {
        if (r && r.id) existingById.set(r.id, r);
      });
      importedRecords.forEach((r) => {
        existingById.set(r.id, r);
        ensureCatalogEntry(state.doctors, r.doctor);
        ensureCatalogEntry(state.provinces, r.province);
      });

      state.records = Array.from(existingById.values()).sort((a, b) =>
        (b.datetime || '').localeCompare(a.datetime || '')
      );

      // Combinar egresos existentes con los importados
      if (importedExpenses.length > 0) {
        const existingExpById = new Map();
        (state.expenses || []).forEach((ex) => {
          if (ex && ex.id) existingExpById.set(ex.id, ex);
        });
        importedExpenses.forEach((ex) => {
          existingExpById.set(ex.id, ex);
        });
        state.expenses = Array.from(existingExpById.values()).sort((a, b) =>
          (b.datetime || '').localeCompare(a.datetime || '')
        );
      }

      importedDoctors.forEach((d) => ensureCatalogEntry(state.doctors, d));
      importedProvinces.forEach((p) => ensureCatalogEntry(state.provinces, p));

      if (importedTariffs) {
        state.tariffs = { ...DEFAULT_TARIFFS, ...importedTariffs };
        if (state.tariffs['Periapical']) state.tariffs['Periapical'].commission = 0;
      }

      saveStateToStorage();
      populateDatalists();
      resetAllTableFiltersForImport();

      // Activar filtro "Todos los Registros" y llevar a la tabla principal para que se visualicen de inmediato
      setDateRangeFilter('all');
      switchView('view-operations');

      const skippedMsg = skippedByMode > 0 ? ` (se omitieron ${skippedByMode} de otros exámenes)` : '';
      showToast(`✅ Se cargaron ${importedRecords.length} registro(s) en ${cfg.title}${skippedMsg}.`);
    } catch (err) {
      console.error('Error al importar respaldo:', err);
      showToast('Error al leer el archivo de respaldo. Verifique que sea un archivo JSON o CSV de BioDent.', true);
    }
  };
  reader.readAsText(file, 'UTF-8');
}

function getPreferredCsvDelimiter() {
  const sel = document.getElementById('export-csv-delimiter');
  return sel && sel.value === ',' ? ',' : ';';
}

function openExportExcelModal() {
  const cfg = getActiveModeConfig();
  const periodRecords = getRecordsForPeriod();
  const tableRecords = getFilteredRecordsForTable();
  const periodExpenses = getExpensesForPeriod();

  const tomoCount = periodRecords
    .map((r) => filterRecordForAllowedPlates(r, ['Tomografía Cone Beam']))
    .filter(Boolean).length;
  const radioCount = periodRecords
    .map((r) => filterRecordForAllowedPlates(r, ['Panorámica', 'Cefalométrica']))
    .filter(Boolean).length;

  const optTomo = document.getElementById('exp-opt-tomografias');
  const optRadio = document.getElementById('exp-opt-radiografias');
  const optExp = document.getElementById('exp-opt-expenses');

  if (optTomo) {
    optTomo.style.display = cfg.key === 'radiografias' ? 'none' : 'flex';
  }
  if (optRadio) {
    optRadio.style.display = cfg.key === 'tomografias' ? 'none' : 'flex';
  }
  if (optExp) {
    optExp.style.display = 'flex';
  }

  const tomoLbl = document.getElementById('exp-opt-tomo-count');
  if (tomoLbl) {
    tomoLbl.textContent = `${tomoCount} paciente(s) encontrados · listo para BioDent Tomografías`;
  }
  const radioLbl = document.getElementById('exp-opt-radio-count');
  if (radioLbl) {
    radioLbl.textContent = `${radioCount} paciente(s) encontrados (excluye Periapical) · listo para BioDent Radiografías`;
  }
  const tableLbl = document.getElementById('exp-opt-table-count');
  if (tableLbl) {
    tableLbl.textContent = `${tableRecords.length} registro(s) en el periodo "${getPeriodLabelText()}"`;
  }
  const expLbl = document.getElementById('exp-opt-expenses-count');
  if (expLbl) {
    expLbl.textContent = `${periodExpenses.length} egreso(s) registrados en este periodo`;
  }

  document.getElementById('export-excel-modal')?.classList.add('open');
}

function runExcelExportFromModal(choice) {
  closeModal('export-excel-modal');
  if (choice === 'tomografias') {
    exportFilteredCSV('tomografias');
  } else if (choice === 'radiografias') {
    exportFilteredCSV('radiografias');
  } else if (choice === 'expenses') {
    exportExpensesCSV();
  } else {
    exportFilteredCSV(null);
  }
}

function exportFilteredCSV(exportPreset = null) {
  let records = [];
  let customFilePrefix = null;
  let presetLabel = '';

  if (exportPreset === 'tomografias') {
    const allowed = ['Tomografía Cone Beam'];
    records = getRecordsForPeriod()
      .map((r) => filterRecordForAllowedPlates(r, allowed))
      .filter(Boolean);
    customFilePrefix = 'BioDent_Solo_Tomografias';
    presetLabel = 'Solo Tomografías';
  } else if (exportPreset === 'radiografias') {
    const allowed = ['Panorámica', 'Cefalométrica'];
    records = getRecordsForPeriod()
      .map((r) => filterRecordForAllowedPlates(r, allowed))
      .filter(Boolean);
    customFilePrefix = 'BioDent_Solo_Radiografias';
    presetLabel = 'Solo Radiografías (Panorámica y Cefalométrica)';
  } else {
    records = getFilteredRecordsForTable();
  }

  if (records.length === 0) {
    showToast(
      exportPreset
        ? `No hay pacientes de "${presetLabel}" en el periodo actual para exportar.`
        : 'No hay registros en la tabla actual para exportar.',
      true
    );
    return;
  }

  const headers = [
    'ID Orden',
    'Fecha y Hora',
    'Paciente',
    'Doctor Solicitante',
    'Provincia',
    'Tipo de Placa',
    'Metodo de Pago',
    'Monto Efectivo (S/)',
    'Monto Yape (S/)',
    'Monto Total Pagado (S/)',
    'Comision Doctor (S/)',
    'Estado Comision',
    'Utilidad Neta BioDent (S/)'
  ];

  const escapeCSV = (val) => {
    const str = String(val ?? '').replace(/\r?\n/g, ' ').replace(/"/g, '""');
    return `"${str}"`;
  };

  const delim = getPreferredCsvDelimiter();

  const rows = records.map((r) => {
    const amt = Number(r.amount) || 0;
    const onlyPer = isRecordOnlyPeriapical(r);
    const com = onlyPer ? 0 : Number(r.commission) || 0;
    const net = amt - com;
    const split = getPaymentSplit(r);
    const commStatus =
      onlyPer || com <= 0
        ? 'Sin comision'
        : r.commissionPaid
          ? 'Cancelado'
          : 'Pendiente';

    return [
      escapeCSV(r.id),
      escapeCSV(formatReadableDateTime(r.datetime)),
      escapeCSV(r.patient),
      escapeCSV(r.doctor),
      escapeCSV(r.province),
      escapeCSV(r.plateType),
      escapeCSV(r.paymentMethod),
      split.efectivo.toFixed(2),
      split.yape.toFixed(2),
      amt.toFixed(2),
      com.toFixed(2),
      escapeCSV(commStatus),
      net.toFixed(2)
    ].join(delim);
  });

  // UTF-8 BOM (\uFEFF) + separador punto y coma (;) para que Excel en español abra cada dato en su columna limpia
  const csvContent = '\uFEFF' + [headers.join(delim), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = getLocalNowISOString().slice(0, 10);
  const cfg = getActiveModeConfig();
  a.href = url;
  a.download = `${customFilePrefix || `${cfg.filePrefix}_Reporte`}_${datePart}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast(
    exportPreset
      ? `Excel (${presetLabel}) descargado en columnas limpias con ${records.length} registro(s).`
      : `Reporte Excel (CSV) exportado en columnas con ${records.length} registro(s).`
  );
}

/* ==========================================================================
   11. NAVEGACIÓN, MODALES RÁPIDOS Y CONFIGURACIÓN DE PRECIOS
   ========================================================================== */

function switchView(viewId) {
  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === viewId);
  });
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewId);
  });

  const cfg = getActiveModeConfig();
  const titles = {
    'view-operations': [
      `${cfg.title} · Registro y Órdenes`,
      cfg.key === 'tomografias'
        ? 'Registro rápido de Tomografías Cone Beam 3D, pagos y comisiones'
        : cfg.key === 'radiografias'
          ? 'Registro rápido de Placas Panorámicas y Cefalométricas, pagos y comisiones'
          : 'Registro histórico y gestión unificada de placas radiográficas y tomografías'
    ],
    'view-expenses': [
      `${cfg.title} · Control de Egresos y Gastos`,
      'Registre gastos en Efectivo o Yape para el descuento automático en caja y utilidad neta'
    ],
    'view-cash': [
      `${cfg.title} · Cierre de Caja e Informe`,
      'Balance financiero completo: producción, comisiones, egresos, arqueo y utilidad neta real'
    ],
    'view-analytics': [
      `${cfg.title} · Dashboard Analítico`,
      'Ranking de doctores solicitantes, rendimiento diario, egresos y procedencia por provincias'
    ],
    'view-doctors': [
      `${cfg.title} · Comisiones y Doctores`,
      'Control de comisiones pendientes y canceladas por doctor remitente'
    ],
    'view-utilities': [
      `${cfg.title} · Backups y Tarifario`,
      'Respaldo JSON, exportación a Excel (CSV) y precios sugeridos de exámenes'
    ]
  };

  if (titles[viewId]) {
    document.getElementById('current-view-title').textContent = titles[viewId][0];
    document.getElementById('current-view-subtitle').textContent = titles[viewId][1];
  }

  document.getElementById('sidebar').classList.remove('open');
  renderAll();
}

function toggleMobileSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

function closeModal(modalId) {
  document.getElementById(modalId)?.classList.remove('open');
}

function openTariffsModal() {
  const tPan = state.tariffs['Panorámica'] || { price: 80, commission: 20 };
  const tCef = state.tariffs['Cefalométrica'] || { price: 80, commission: 20 };
  const tPer = state.tariffs['Periapical'] || { price: 25, commission: 0 };
  const tCon = state.tariffs['Tomografía Cone Beam'] || { price: 180, commission: 40 };

  document.getElementById('modal-price-panoramica').value = tPan.price;
  document.getElementById('modal-comm-panoramica').value = tPan.commission;
  const mCefP = document.getElementById('modal-price-cefalometrica');
  if (mCefP) {
    mCefP.value = tCef.price;
    document.getElementById('modal-comm-cefalometrica').value = tCef.commission;
  }
  document.getElementById('modal-price-periapical').value = tPer.price;
  document.getElementById('modal-price-conebeam').value = tCon.price;
  document.getElementById('modal-comm-conebeam').value = tCon.commission;

  document.getElementById('tariffs-modal').classList.add('open');
}

function handleQuickTariffsSave(e) {
  e.preventDefault();
  state.tariffs = {
    'Panorámica': {
      price: parseFloat(document.getElementById('modal-price-panoramica').value) || 0,
      commission: parseFloat(document.getElementById('modal-comm-panoramica').value) || 0
    },
    'Cefalométrica': {
      price: parseFloat(document.getElementById('modal-price-cefalometrica')?.value) || 0,
      commission: parseFloat(document.getElementById('modal-comm-cefalometrica')?.value) || 0
    },
    'Periapical': {
      price: parseFloat(document.getElementById('modal-price-periapical').value) || 0,
      commission: 0
    },
    'Tomografía Cone Beam': {
      price: parseFloat(document.getElementById('modal-price-conebeam').value) || 0,
      commission: parseFloat(document.getElementById('modal-comm-conebeam').value) || 0
    }
  };

  saveStateToStorage();
  populateDatalists();
  applySelectedPlatesToForm();
  closeModal('tariffs-modal');
  showToast('Precios de exámenes actualizados.');
}

function openQuickAddModal(type) {
  document.getElementById('quick-add-type').value = type;
  const input = document.getElementById('quick-add-input');
  input.value = '';

  if (type === 'doctor') {
    document.getElementById('quick-add-title').textContent = 'Agregar Nuevo Doctor Solicitante';
    document.getElementById('quick-add-label').textContent = 'Nombre completo del Doctor(a)';
    input.placeholder = 'Ej. Dr. Roberto Mendoza Huamán';
  } else {
    document.getElementById('quick-add-title').textContent = 'Agregar Nueva Provincia';
    document.getElementById('quick-add-label').textContent = 'Nombre de la Provincia o Distrito';
    input.placeholder = 'Ej. Bambamarca, Bagua, Celendín...';
  }

  document.getElementById('quick-add-modal').classList.add('open');
  setTimeout(() => input.focus(), 80);
}

function handleQuickAddSubmit(e) {
  e.preventDefault();
  const type = document.getElementById('quick-add-type').value;
  const val = document.getElementById('quick-add-input').value.trim();
  if (!val) return;

  if (type === 'doctor') {
    ensureCatalogEntry(state.doctors, val);
    document.getElementById('inp-doctor').value = val;
    showToast(`Doctor agregado: ${val}`);
  } else {
    ensureCatalogEntry(state.provinces, val);
    document.getElementById('inp-province').value = val;
    showToast(`Provincia agregada: ${val}`);
  }

  saveStateToStorage();
  populateDatalists();
  closeModal('quick-add-modal');
  renderAll();
}

function saveTariffsConfig(e) {
  e.preventDefault();
  state.tariffs = {
    'Panorámica': {
      price: parseFloat(document.getElementById('cfg-price-panoramica').value) || 0,
      commission: parseFloat(document.getElementById('cfg-comm-panoramica').value) || 0
    },
    'Cefalométrica': {
      price: parseFloat(document.getElementById('cfg-price-cefalometrica')?.value) || 0,
      commission: parseFloat(document.getElementById('cfg-comm-cefalometrica')?.value) || 0
    },
    'Periapical': {
      price: parseFloat(document.getElementById('cfg-price-periapical').value) || 0,
      commission: 0
    },
    'Tomografía Cone Beam': {
      price: parseFloat(document.getElementById('cfg-price-conebeam').value) || 0,
      commission: parseFloat(document.getElementById('cfg-comm-conebeam').value) || 0
    }
  };

  saveStateToStorage();
  populateDatalists();
  applySelectedPlatesToForm();
  showToast('Precios y comisiones predeterminadas actualizadas.');
}

function showToast(message, isError = false) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${isError ? 'error' : ''}`;
  toast.innerHTML = `<span>${isError ? '⚠️' : '✅'}</span><span>${escapeHTML(message)}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 250);
  }, 3200);
}

/* ==========================================================================
   12. PROTECCIÓN DE AUTORÍA E INTEGRIDAD DEL SISTEMA (By. Carlos Neira)
   ========================================================================== */

function initSecurityAndIntegrityGuard() {
  const REQUIRED_AUTHOR = 'By. Carlos Neira';

  // 1. Bloquear clic derecho e inspección de código en la interfaz del cliente
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  document.addEventListener('keydown', (e) => {
    const key = (e.key || '').toUpperCase();
    const ctrlOrMeta = e.ctrlKey || e.metaKey;
    if (
      e.key === 'F12' ||
      (ctrlOrMeta && e.shiftKey && ['I', 'J', 'C', 'K'].includes(key)) ||
      (ctrlOrMeta && ['U', 'S'].includes(key))
    ) {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
  });

  // 2. Verificador continuo de integridad de la firma de autor
  const verifyAuthorIntegrity = () => {
    const s1 = document.getElementById('sig-sidebar');
    const s2 = document.getElementById('sig-author-badge');
    const f2 = document.getElementById('sig-footer');

    const REQUIRED_PHONE = '969 029 276';
    const valid =
      s1 &&
      s2 &&
      f2 &&
      s1.textContent.includes(REQUIRED_AUTHOR) &&
      s1.textContent.includes(REQUIRED_PHONE) &&
      s2.textContent.includes(REQUIRED_AUTHOR) &&
      s2.textContent.includes(REQUIRED_PHONE) &&
      window.getComputedStyle(s2).display !== 'none' &&
      window.getComputedStyle(f2).display !== 'none' &&
      window.getComputedStyle(s2).visibility !== 'hidden';

    if (!valid) {
      document.body.innerHTML = `
        <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0f172a;color:#fff;font-family:sans-serif;padding:2rem;text-align:center;">
          <div style="max-width:480px;background:#1e293b;padding:2rem;border-radius:16px;border:1px solid #ef4444;box-shadow:0 20px 25px rgba(0,0,0,0.4);">
            <h2 style="color:#f87171;margin-bottom:0.75rem;">Sistema Bloqueado por Modificación No Autorizada</h2>
            <p style="color:#cbd5e1;font-size:0.95rem;line-height:1.5;margin-bottom:1rem;">
              Se ha detectado una alteración en los archivos o créditos originales del sistema. Solicite el paquete oficial de actualización al desarrollador.
            </p>
            <div style="display:inline-block;padding:0.5rem 1.2rem;background:#065f46;color:#a7f3d0;border-radius:999px;font-weight:700;font-size:0.9rem;">
              ${REQUIRED_AUTHOR} · 📲 WhatsApp: ${REQUIRED_PHONE}
            </div>
          </div>
        </div>
      `;
      throw new Error('Integrity check failed.');
    }
  };

  verifyAuthorIntegrity();
  setInterval(verifyAuthorIntegrity, 2500);
}

/* ==========================================================================
   13. SISTEMA DE LICENCIAMIENTO POR PC Y VENCIMIENTO DE PRUEBA (7 DÍAS)
   ========================================================================== */

const LICENSE_STORAGE_KEY = 'biodent_pc_license_v1';
const MACHINE_UID_KEY = 'biodent_machine_uid_v1';
const KEY_HASH_TRIAL_ADMIN = '5a17666c-1045fae'; // CARLOS-PRUEBA-2026
const KEY_HASH_PERMANENT = 'cd1e490-104b93b';   // CARLOS-FULL-BIODENT

function computeLicenseHash(str) {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    a ^= str.charCodeAt(i);
    a = Math.imul(a, b) >>> 0;
    b = (b + str.charCodeAt(i) * 131) >>> 0;
  }
  return a.toString(16) + '-' + b.toString(16);
}

function getMachineFingerprint() {
  let uid = localStorage.getItem(MACHINE_UID_KEY);
  if (!uid) {
    uid =
      'M-' +
      Math.random().toString(36).substring(2, 8).toUpperCase() +
      '-' +
      Date.now().toString(36).toUpperCase().slice(-4);
    localStorage.setItem(MACHINE_UID_KEY, uid);
  }
  const hwRaw = [
    uid,
    navigator.platform || 'WIN',
    navigator.hardwareConcurrency || 4,
    screen.width + 'x' + screen.height,
    screen.colorDepth || 24,
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'PE'
  ].join('|');

  const shortHash = computeLicenseHash(hwRaw).split('-')[0].toUpperCase().padStart(8, '0');
  return `PC-${shortHash.slice(0, 4)}-${shortHash.slice(4, 8)}`;
}

function signLicenseObject(status, expiresAt, machineId, clockTampered) {
  return computeLicenseHash(`${status}|${expiresAt}|${machineId}|${Boolean(clockTampered)}|BIODENT-PC-LOCK`);
}

function loadOrCreateLicense() {
  const machineId = getMachineFingerprint();
  const now = Date.now();
  const defaultExpires = now + 7 * 24 * 60 * 60 * 1000; // 7 días de prueba iniciales

  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const expectedSig = signLicenseObject(
        parsed.status,
        parsed.expiresAt,
        machineId,
        parsed.clockTampered
      );
      // Si la firma coincide con ESTA PC específica
      if (parsed.machineId === machineId && parsed.sig === expectedSig) {
        // Detectar si atrasaron el reloj de Windows más de 1 hora respecto al último uso
        if (now < (parsed.lastSeenAt || 0) - 3600 * 1000) {
          parsed.clockTampered = true;
        } else {
          parsed.lastSeenAt = Math.max(now, parsed.lastSeenAt || now);
        }
        parsed.sig = signLicenseObject(parsed.status, parsed.expiresAt, machineId, parsed.clockTampered);
        localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(parsed));
        return parsed;
      }
    }
  } catch (_) {}

  // Crear nueva licencia de prueba de 7 días vinculada a esta PC
  const freshLicense = {
    machineId,
    status: 'TRIAL', // 'TRIAL' | 'PERMANENT'
    createdAt: now,
    expiresAt: defaultExpires,
    lastSeenAt: now,
    clockTampered: false,
    sig: signLicenseObject('TRIAL', defaultExpires, machineId, false)
  };
  localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(freshLicense));
  return freshLicense;
}

function saveLicenseState(lic) {
  const machineId = getMachineFingerprint();
  lic.machineId = machineId;
  lic.lastSeenAt = Date.now();
  lic.sig = signLicenseObject(lic.status, lic.expiresAt, machineId, lic.clockTampered);
  localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(lic));
}

function getLicenseEvaluation() {
  const lic = loadOrCreateLicense();
  const now = Date.now();

  if (lic.status === 'PERMANENT' && !lic.clockTampered) {
    return {
      lic,
      isLocked: false,
      isPermanent: true,
      daysLeft: Infinity,
      reason: 'Licencia Permanente Activada en esta PC'
    };
  }

  if (lic.clockTampered) {
    return {
      lic,
      isLocked: true,
      isPermanent: false,
      daysLeft: 0,
      reason: 'Se detectó alteración en la fecha/reloj del sistema. Ingrese clave de autorización.'
    };
  }

  const msLeft = lic.expiresAt - now;
  const daysLeft = Math.ceil(msLeft / (24 * 60 * 60 * 1000));

  if (msLeft <= 0) {
    return {
      lic,
      isLocked: true,
      isPermanent: false,
      daysLeft: 0,
      reason: 'El periodo de prueba de 7 días ha finalizado en este equipo.'
    };
  }

  return {
    lic,
    isLocked: false,
    isPermanent: false,
    daysLeft,
    reason: `Periodo de prueba activo: quedan ${daysLeft} día(s) en este equipo.`
  };
}

function checkAndUpdateLicenseUI(forceOpenModal = false) {
  const evalState = getLicenseEvaluation();
  const badge = document.getElementById('sidebar-license-badge');
  const badgeText = document.getElementById('sidebar-license-text');
  const badgeDot = document.getElementById('sidebar-license-dot');
  const landBadge = document.getElementById('landing-license-badge');
  const landText = document.getElementById('landing-license-text');
  const landDot = document.getElementById('landing-license-dot');
  const overlay = document.getElementById('license-overlay');
  const closeBtn = document.getElementById('license-close-btn');
  const machineLabel = document.getElementById('license-machine-label');
  const alertBox = document.getElementById('license-status-alert');
  const titleEl = document.getElementById('license-modal-title');

  if (machineLabel) {
    machineLabel.textContent = `ID único de esta PC: ${evalState.lic.machineId}`;
  }
  const waLink = document.getElementById('license-whatsapp-link');
  if (waLink) {
    const msg = encodeURIComponent(
      `Hola Carlos Neira, solicito clave de activación para el sistema BioDent (ID de Equipo: ${evalState.lic.machineId}).`
    );
    waLink.href = `https://wa.me/51969029276?text=${msg}`;
  }

  const applyBadgeStyle = (el, dot, txtEl, label, dotColor, bg, border, color) => {
    if (txtEl) txtEl.textContent = label;
    if (dot) dot.style.background = dotColor;
    if (el) {
      el.style.background = bg;
      el.style.borderColor = border;
      el.style.color = color;
    }
  };

  if (evalState.isPermanent) {
    applyBadgeStyle(badge, badgeDot, badgeText, '✅ Licencia Permanente Activa', '#10b981', 'rgba(16, 185, 129, 0.16)', 'rgba(16, 185, 129, 0.35)', '#a7f3d0');
    applyBadgeStyle(landBadge, landDot, landText, '✅ Licencia Permanente Activa', '#10b981', 'rgba(16, 185, 129, 0.16)', 'rgba(16, 185, 129, 0.35)', '#a7f3d0');
  } else if (evalState.isLocked) {
    applyBadgeStyle(badge, badgeDot, badgeText, '🔒 Prueba Vencida (Activar)', '#ef4444', 'rgba(239, 68, 68, 0.18)', 'rgba(239, 68, 68, 0.4)', '#fecaca');
    applyBadgeStyle(landBadge, landDot, landText, '🔒 Prueba Vencida (Activar)', '#ef4444', 'rgba(239, 68, 68, 0.18)', 'rgba(239, 68, 68, 0.4)', '#fecaca');
  } else {
    const label = `⏳ Prueba: ${evalState.daysLeft} día(s) restantes`;
    applyBadgeStyle(badge, badgeDot, badgeText, label, '#f59e0b', 'rgba(245, 158, 11, 0.15)', 'rgba(245, 158, 11, 0.35)', '#fde68a');
    applyBadgeStyle(landBadge, landDot, landText, label, '#f59e0b', 'rgba(245, 158, 11, 0.15)', 'rgba(245, 158, 11, 0.35)', '#fde68a');
  }

  if (alertBox) {
    if (evalState.isPermanent) {
      alertBox.style.background = 'var(--brand-emerald-50)';
      alertBox.style.borderColor = '#6ee7b7';
      alertBox.style.color = 'var(--brand-emerald-900)';
      alertBox.innerHTML = `<strong>✅ Sistema Liberado en este Equipo</strong><br>${escapeHTML(evalState.reason)} (No transferible a otras computadoras).`;
    } else if (evalState.isLocked) {
      alertBox.style.background = 'var(--danger-50)';
      alertBox.style.borderColor = '#fca5a5';
      alertBox.style.color = '#991b1b';
      alertBox.innerHTML = `<strong>🔒 Sistema Bloqueado — Licencia Vencida</strong><br>${escapeHTML(evalState.reason)} Todos sus registros están seguros. Ingrese la clave de extensión o liberación.`;
    } else {
      alertBox.style.background = 'var(--amber-50)';
      alertBox.style.borderColor = '#fcd34d';
      alertBox.style.color = '#92400e';
      const expDate = new Date(evalState.lic.expiresAt).toLocaleDateString('es-PE');
      alertBox.innerHTML = `<strong>⏳ Versión de Prueba Activa</strong><br>${escapeHTML(evalState.reason)} (Vence el ${expDate}).`;
    }
  }

  if (evalState.isLocked) {
    if (titleEl) titleEl.textContent = '🔒 Periodo de Prueba Finalizado';
    if (closeBtn) closeBtn.style.display = 'none';
    if (overlay) overlay.classList.add('open');
  } else {
    if (titleEl) titleEl.textContent = 'Control de Licencia del Sistema';
    if (closeBtn) closeBtn.style.display = 'inline-flex';
    if (forceOpenModal && overlay) {
      overlay.classList.add('open');
    }
  }
}

function openLicenseModal() {
  document.getElementById('inp-license-key').value = '';
  document.getElementById('trial-admin-panel')?.classList.remove('open');
  checkAndUpdateLicenseUI(true);
}

function closeLicenseModal() {
  const evalState = getLicenseEvaluation();
  if (evalState.isLocked) {
    showToast('Debe ingresar una clave válida para desbloquear el sistema.', true);
    return;
  }
  document.getElementById('license-overlay')?.classList.remove('open');
  document.getElementById('trial-admin-panel')?.classList.remove('open');
}

function handleLicenseKeySubmit(e) {
  e.preventDefault();
  const rawInput = (document.getElementById('inp-license-key').value || '').trim().toUpperCase();
  if (!rawInput) return;

  const candidateHash = computeLicenseHash(`${rawInput}|BIODENT-SALT`);

  // CLAVE 2: Liberación Definitiva en esta PC (CARLOS-FULL-BIODENT)
  if (candidateHash === KEY_HASH_PERMANENT) {
    const lic = loadOrCreateLicense();
    lic.status = 'PERMANENT';
    lic.clockTampered = false;
    saveLicenseState(lic);
    document.getElementById('inp-license-key').value = '';
    document.getElementById('trial-admin-panel')?.classList.remove('open');
    checkAndUpdateLicenseUI(false);
    document.getElementById('license-overlay')?.classList.remove('open');
    showToast('✅ ¡Licencia Permanente activada con éxito en esta PC!');
    return;
  }

  // CLAVE 1: Clave para Expandir 7 días o Editar días de prueba (CARLOS-PRUEBA-2026)
  if (candidateHash === KEY_HASH_TRIAL_ADMIN) {
    document.getElementById('inp-license-key').value = '';
    const adminPanel = document.getElementById('trial-admin-panel');
    if (adminPanel) {
      adminPanel.classList.add('open');
    }
    showToast('🔓 Modo Administrador de Prueba habilitado. Elija cuántos días asignar.');
    return;
  }

  showToast('Clave de autorización incorrecta. Verifique con By. Carlos Neira.', true);
}

function applyTrialExtensionDays(daysToAdd, additive = true) {
  const lic = loadOrCreateLicense();
  const now = Date.now();
  const baseTime = additive && lic.expiresAt > now ? lic.expiresAt : now;
  lic.status = 'TRIAL';
  lic.clockTampered = false;
  lic.expiresAt = baseTime + Number(daysToAdd) * 24 * 60 * 60 * 1000;
  saveLicenseState(lic);

  document.getElementById('trial-admin-panel')?.classList.remove('open');
  checkAndUpdateLicenseUI(false);
  if (!getLicenseEvaluation().isLocked) {
    document.getElementById('license-overlay')?.classList.remove('open');
  }
  showToast(`⏳ Se asignaron los días de prueba correctamente.`);
}

function applyCustomTrialDaysFromInput() {
  const days = parseInt(document.getElementById('inp-custom-trial-days').value, 10);
  if (isNaN(days) || days < 0) {
    showToast('Ingrese un número válido de días (0 o más).', true);
    return;
  }
  applyTrialExtensionDays(days, false);
}

/* ==========================================================================
   14. INICIALIZACIÓN AL CARGAR LA PÁGINA (COMPATIBLE CON PAQUETE BLINDADO)
   ========================================================================== */

function bootBioDentSystem() {
  if (window.__biodentBooted) return;
  if (!document.getElementById('records-tbody')) return;
  window.__biodentBooted = true;

  initSecurityAndIntegrityGuard();
  initIndexedDBMirror();
  initDmyControls();

  const initialMode = resolveInitialModeFromURL();
  if (initialMode) {
    enterSystemMode(initialMode);
  } else {
    openLandingPortal();
  }

  checkAndUpdateLicenseUI(false);
  setInterval(() => checkAndUpdateLicenseUI(false), 60000);

  // Sincronización en tiempo real con Firebase Cloud (solo cuando está dentro de un sistema)
  setInterval(() => {
    if (!document.hidden && activeSystemMode) {
      forceCloudSyncNow();
    }
  }, 8000);
  window.addEventListener('online', () => {
    if (activeSystemMode) forceCloudSyncNow();
  });
  window.addEventListener('offline', () => {
    if (activeSystemMode) updateCloudBadgeUI('offline');
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && activeSystemMode) forceCloudSyncNow();
  });
}

window.bootBioDentSystem = bootBioDentSystem;

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootBioDentSystem);
} else {
  bootBioDentSystem();
}
window.addEventListener('load', bootBioDentSystem);
