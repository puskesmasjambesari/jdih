/**
 * ============================================================================
 * FILE: js/api.js
 * Klien API GAS (Anti-CORS), Bundled initWorkspace (3-in-1),
 * LocalStorage Cache (24 Jam) & SessionStorage Stale-While-Revalidate (SWR)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;
  const YEAR_STORAGE_KEY = 'JDIH_SELECTED_YEAR';
  const REFS_CACHE_KEY = 'JDIH_CACHE_REFS_v1';
  const STD_CACHE_PREFIX = 'JDIH_CACHE_STD_v1_';
  const SWR_DOCS_PREFIX = 'JDIH_SWR_DOCS_v1_';

  const REFS_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
  const SWR_TTL_MS = 10 * 60 * 1000;       // 10 menit (tampil instan sambil refresh latar)

  const DOC_WRITE_ACTIONS = [
    'create_document', 'replace_document', 'revise_document',
    'quick_change_status', 'soft_delete_document', 'restore_document',
    'hard_delete_document', 'bulk_remap_akreditasi'
  ];

  const SYS_WRITE_ACTIONS = [
    'execute_year_rollover', 'toggle_year_lock',
    'upsert_referensi', 'import_standard', 'clear_cache'
  ];

  function getSelectedYear() {
    const urlYear = JDIH.Utils.getUrlParam('tahun');
    if (urlYear && /^\d{4}$/.test(urlYear)) return Number(urlYear);
    const saved = sessionStorage.getItem(YEAR_STORAGE_KEY);
    if (saved && /^\d{4}$/.test(saved)) return Number(saved);
    return JDIH.State.activeYear || null;
  }

  function setSelectedYear(tahun) {
    if (!tahun) return;
    const y = Number(tahun);
    JDIH.State.activeYear = y;
    sessionStorage.setItem(YEAR_STORAGE_KEY, String(y));
  }

  /* --- Helper Cache Browser (localStorage & sessionStorage) --- */
  function readJsonCache(storage, key, maxAgeMs) {
    try {
      const raw = storage.getItem(key);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || !obj.ts || (Date.now() - obj.ts > maxAgeMs)) return null;
      return obj.data;
    } catch (e) {
      return null;
    }
  }

  function writeJsonCache(storage, key, data) {
    try {
      storage.setItem(key, JSON.stringify({ ts: Date.now(), data: data }));
    } catch (e) {
      // Abaikan bila kuota storage penuh
    }
  }

  function clearDocSwrCache() {
    try {
      Object.keys(sessionStorage).forEach(function (k) {
        if (k.indexOf(SWR_DOCS_PREFIX) === 0) sessionStorage.removeItem(k);
      });
    } catch (e) {}
  }

  function clearAllBrowserCaches() {
    clearDocSwrCache();
    try {
      localStorage.removeItem(REFS_CACHE_KEY);
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf(STD_CACHE_PREFIX) === 0) localStorage.removeItem(k);
      });
    } catch (e) {}
  }

  function applyInstansiFromRefs(referensi) {
    const inst = (referensi && referensi.INSTANSI) || [];
    inst.forEach(function (item) {
      if (item.kode === 'NAMA_PUSKESMAS' && item.nilai) JDIH.CONFIG.INSTANSI_NAMA = item.nilai;
      if (item.kode === 'PEMERINTAH_DAERAH' && item.nilai) JDIH.CONFIG.INSTANSI_PEMDA = item.nilai;
    });
  }

  /**
   * Panggilan POST utama ke Google Apps Script Web App
   */
  async function callGAS(action, payload, options) {
    const opts = options || {};
    const url = JDIH.CONFIG.GAS_API_URL;

    if (!url || url.indexOf('PASTE_URL') !== -1) {
      throw new Error('URL Google Apps Script belum diisi di file js/config.js.');
    }

    const token = (JDIH.Auth && JDIH.Auth.getToken) ? JDIH.Auth.getToken() : '';
    const tahun = opts.tahun !== undefined ? opts.tahun : getSelectedYear();

    const controller = new AbortController();
    const timeoutMs = opts.timeoutMs || JDIH.CONFIG.REQUEST_TIMEOUT_MS;
    const timer = setTimeout(function () { controller.abort(); }, timeoutMs);

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: action,
          token: token || '',
          tahun: tahun || null,
          payload: payload || {}
        }),
        redirect: 'follow',
        signal: controller.signal
      });

      const rawText = await resp.text();
      let json;
      try {
        json = JSON.parse(rawText);
      } catch (parseErr) {
        throw new Error('Respons server tidak valid (bukan JSON). Pastikan deployment GAS sudah "Siapa saja".');
      }

      if (!json.ok) {
        if (json.code === 401 && token && action !== 'login' && action !== 'change_own_password') {
          if (JDIH.Auth && JDIH.Auth.clearLocalSession) JDIH.Auth.clearLocalSession();
          if (!opts.silentAuthError) {
            JDIH.Utils.showToast('Sesi login berakhir. Silakan login kembali.', 'warning');
          }
        }
        const err = new Error(json.message || 'Permintaan ditolak oleh server.');
        err.code = json.code || 400;
        throw err;
      }

      // Otomatis bersihkan cache browser jika ada operasi tulis/ubah data
      if (SYS_WRITE_ACTIONS.indexOf(action) !== -1) {
        clearAllBrowserCaches();
        purgePublicEdgeCacheAsync(tahun);
      } else if (DOC_WRITE_ACTIONS.indexOf(action) !== -1) {
        clearDocSwrCache();
        purgePublicEdgeCacheAsync(tahun);
      }
      
      return json.data;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Waktu tunggu habis (timeout). Periksa koneksi internet atau ukuran berkas Anda.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * 3-in-1 Workspace Loader dengan Stale-While-Revalidate & LocalStorage Cache
   */
  function getWorkerBaseUrl() {
    const u = String(JDIH.CONFIG.AI_WORKER_URL || '').trim();
    if (!u || u.indexOf('PASTE_URL') !== -1) return '';
    return u.replace(/\/+$/, '');
  }

  async function fetchPublicEdgeCatalog(tahun, forceFresh) {
    const base = getWorkerBaseUrl();
    if (!base) return null;
    const qs = [];
    if (tahun) qs.push('tahun=' + encodeURIComponent(tahun));
    if (forceFresh) qs.push('fresh=1');
    const url = base + '/public-catalog' + (qs.length ? '?' + qs.join('&') : '');

    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 18000);
    try {
      const resp = await fetch(url, { method: 'GET', signal: controller.signal });
      const json = await resp.json();
      if (!resp.ok || !json.ok || !json.data) return null;
      return json.data;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function purgePublicEdgeCacheAsync(tahun) {
    const base = getWorkerBaseUrl();
    if (!base) return;
    fetch(base + '/purge-public-cache', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tahun: tahun || getSelectedYear() || '' })
    }).catch(function () {});
  }
  
  async function initWorkspace(opts) {
    const cfg = Object.assign({
      tahun: null,
      mode: 'catalog',
      requireRoles: null,
      wantStandard: false,
      forceFresh: false,
      onCachedData: null
    }, opts || {});

    const targetYear = cfg.tahun || getSelectedYear();
    const cachedUser = (JDIH.Auth && JDIH.Auth.getUser) ? JDIH.Auth.getUser() : null;
    const roleTag = cachedUser ? cachedUser.role : 'PUBLIC';
    const swrKey = SWR_DOCS_PREFIX + cfg.mode + '_' + roleTag + '_' + (targetYear || 'DEFAULT');

    // 1. Cek cache localStorage (Referensi & Daftar Standar — 24 jam)
    const cachedRefs = cfg.forceFresh ? null : readJsonCache(localStorage, REFS_CACHE_KEY, REFS_TTL_MS);
    if (cachedRefs) {
      JDIH.State.referensi = cachedRefs.referensi || {};
      JDIH.State.standards = cachedRefs.standards || [];
      applyInstansiFromRefs(JDIH.State.referensi);
    }

    // 2. Stale-While-Revalidate: tampilkan data sesi secara instan (< 50 ms) sambil sinkronisasi latar
    const cachedSnap = cfg.forceFresh ? null : readJsonCache(sessionStorage, swrKey, SWR_TTL_MS);
    let knownStdId = cachedSnap ? cachedSnap.standard_id : null;
    let cachedStd = (cfg.wantStandard && knownStdId && !cfg.forceFresh)
      ? readJsonCache(localStorage, STD_CACHE_PREFIX + knownStdId, REFS_TTL_MS)
      : null;

    if (cachedStd) {
      JDIH.State.activeStandard = cachedStd;
    }

    let renderedFromCache = false;
    if (cachedSnap && cachedRefs && typeof cfg.onCachedData === 'function') {
      JDIH.State.years = cachedSnap.years || [];
      JDIH.State.activeYear = cachedSnap.active_year;
      JDIH.State.documents = cachedSnap.documents || [];
      renderedFromCache = true;
      cfg.onCachedData(cachedSnap);
    }

    // 3. Jika pengunjung publik anonim -> coba jalur Edge Cache Cloudflare dulu (0,2-0,4 detik!)
    const isAnonymousPublic =
      cfg.mode === 'catalog' &&
      !cfg.requireRoles &&
      !cfg.wantStandard &&
      !(JDIH.Auth && JDIH.Auth.getToken && JDIH.Auth.getToken());

    let res = null;
    if (isAnonymousPublic) {
      res = await fetchPublicEdgeCatalog(targetYear, cfg.forceFresh);
    }

    // Fallback atau request internal/admin -> panggil GAS init_workspace (3-in-1)
    if (!res) {
      const needRefs = !cachedRefs;
      const needStandard = Boolean(cfg.wantStandard && !cachedStd);
      res = await callGAS('init_workspace', {
        mode: cfg.mode,
        require_roles: cfg.requireRoles || null,
        include_refs: needRefs,
        include_standard: needStandard
      }, {
        tahun: targetYear,
        silentAuthError: Boolean(cfg.requireRoles)
      });
    }

    if (res.user && JDIH.Auth && JDIH.Auth.syncVerifiedUser) {
      JDIH.Auth.syncVerifiedUser(res.user);
    }

    JDIH.State.years = res.years || [];
    JDIH.State.documents = res.documents || [];
    setSelectedYear(res.active_year);

    if (res.referensi && res.standards) {
      JDIH.State.referensi = res.referensi;
      JDIH.State.standards = res.standards;
      applyInstansiFromRefs(res.referensi);
      writeJsonCache(localStorage, REFS_CACHE_KEY, {
        referensi: res.referensi,
        standards: res.standards
      });
    }

    if (res.active_standard) {
      JDIH.State.activeStandard = res.active_standard;
      writeJsonCache(localStorage, STD_CACHE_PREFIX + res.active_standard.standard.standard_id, res.active_standard);
    } else if (res.standard_id) {
      const localStd = readJsonCache(localStorage, STD_CACHE_PREFIX + res.standard_id, REFS_TTL_MS);
      if (localStd) {
        JDIH.State.activeStandard = localStd;
      } else if (cfg.wantStandard) {
        await ensureStandardLoaded(res.standard_id);
      }
    }

    // Simpan snapshot SWR untuk pindah halaman instan
    const snapObj = {
      active_year: res.active_year,
      status_tahun: res.status_tahun,
      standard_id: res.standard_id,
      years: res.years,
      documents: res.documents
    };
    const finalRole = res.user ? res.user.role : 'PUBLIC';
    writeJsonCache(sessionStorage, SWR_DOCS_PREFIX + cfg.mode + '_' + finalRole + '_' + res.active_year, snapObj);
    if (!cfg.tahun) {
      writeJsonCache(sessionStorage, SWR_DOCS_PREFIX + cfg.mode + '_' + finalRole + '_DEFAULT', snapObj);
    }

    return Object.assign({ renderedFromCache: renderedFromCache }, res);
  }

  /**
   * Lazy Loader 484 Node Instrumen Akreditasi (cek localStorage 24 jam dulu -> baru GAS)
   */
  async function ensureStandardLoaded(standardId) {
    const activeEntry = (JDIH.State.years || []).find(function (y) {
      return Number(y.tahun) === Number(JDIH.State.activeYear);
    });
    const sid = standardId || (activeEntry && activeEntry.standard_id) || 'STD_KMK_165_2023';

    if (
      JDIH.State.activeStandard &&
      JDIH.State.activeStandard.standard &&
      JDIH.State.activeStandard.standard.standard_id === sid
    ) {
      return JDIH.State.activeStandard;
    }

    const cached = readJsonCache(localStorage, STD_CACHE_PREFIX + sid, REFS_TTL_MS);
    if (cached) {
      JDIH.State.activeStandard = cached;
      return cached;
    }

    const fresh = await callGAS('get_standard_tree', { standard_id: sid });
    JDIH.State.activeStandard = fresh;
    writeJsonCache(localStorage, STD_CACHE_PREFIX + sid, fresh);
    return fresh;
  }

  async function callAIWorker(body) {
    const workerUrl = JDIH.CONFIG.AI_WORKER_URL;
    if (!workerUrl || workerUrl.indexOf('PASTE_URL') !== -1) {
      return { ok: true, provider: 'client_fallback', data: null };
    }
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 30000);
    try {
      const resp = await fetch(workerUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.message || 'AI Assistant sedang sibuk.');
      return json;
    } finally {
      clearTimeout(timer);
    }
  }

  async function pingAIWorker() {
    const workerUrl = JDIH.CONFIG.AI_WORKER_URL;
    if (!workerUrl || workerUrl.indexOf('PASTE_URL') !== -1) {
      return { configured: false, online: false, message: 'URL Cloudflare Worker belum diisi di js/config.js.' };
    }
    try {
      const resp = await fetch(workerUrl, { method: 'GET' });
      const json = await resp.json();
      return {
        configured: true,
        online: Boolean(resp.ok && json.ok),
        providers: json.providers_configured || {},
        message: 'Terhubung ke Cloudflare Worker AI (Read-Only).'
      };
    } catch (e) {
      return { configured: true, online: false, message: 'Gagal terhubung: ' + e.message };
    }
  }

  async function loadBootstrap(requestedYear) {
    return initWorkspace({ tahun: requestedYear, mode: 'catalog', wantStandard: false });
  }

  function renderYearSwitcher(selectEl, bannerEl, onChangeCallback) {
    if (!selectEl) return;
    const years = JDIH.State.years || [];
    const activeYear = JDIH.State.activeYear;

    selectEl.innerHTML = years.map(function (y) {
      const lockIcon = y.status_tahun === 'ARSIP_TERKUNCI' ? ' 🔒' : '';
      const sel = Number(y.tahun) === Number(activeYear) ? ' selected' : '';
      return '<option value="' + y.tahun + '"' + sel + '>' + y.tahun + lockIcon + ' (' + y.jumlah_dokumen + ')</option>';
    }).join('');

    if (bannerEl) {
      const currentEntry = years.find(function (y) { return Number(y.tahun) === Number(activeYear); });
      const latestActive = years.find(function (y) { return y.status_tahun === 'AKTIF'; }) || years[0];
      const isArchive = currentEntry && (
        currentEntry.status_tahun === 'ARSIP_TERKUNCI' ||
        (latestActive && Number(currentEntry.tahun) !== Number(latestActive.tahun))
      );

      if (isArchive) {
        const stdObj = (JDIH.State.standards || []).find(function (s) { return s.standard_id === currentEntry.standard_id; });
        const stdName = stdObj ? stdObj.nama_standar : currentEntry.standard_id;
        bannerEl.innerHTML = '📂 Anda sedang melihat arsip database tahun <strong>' + activeYear + '</strong>' +
          (currentEntry.status_tahun === 'ARSIP_TERKUNCI' ? ' (ARSIP TERKUNCI / Read-Only)' : '') +
          ' — Standar Akreditasi: <strong>' + JDIH.Utils.escapeHtml(stdName) + '</strong>.';
        bannerEl.classList.remove('hidden');
      } else {
        bannerEl.classList.add('hidden');
      }
    }

    if (!selectEl.dataset.bound) {
      selectEl.dataset.bound = '1';
      selectEl.addEventListener('change', async function () {
        const chosenYear = Number(selectEl.value);
        setSelectedYear(chosenYear);
        if (typeof onChangeCallback === 'function') await onChangeCallback(chosenYear);
      });
    }
  }

  JDIH.API = {
    call: callGAS,
    initWorkspace: initWorkspace,
    ensureStandardLoaded: ensureStandardLoaded,
    clearAllBrowserCaches: clearAllBrowserCaches,
    callAIWorker: callAIWorker,
    pingAIWorker: pingAIWorker,
    loadBootstrap: loadBootstrap,
    getSelectedYear: getSelectedYear,
    setSelectedYear: setSelectedYear,
    renderYearSwitcher: renderYearSwitcher
  };
})(window);
