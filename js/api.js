/**
 * ============================================================================
 * FILE: js/api.js (Versi Utuh v3.1)
 * Klien API GAS (Anti-CORS), Bundled initWorkspace (3-in-1),
 * Edge Cache Cloudflare (Publik), LocalStorage Cache v3.1 (24 Jam),
 * SWR SessionStorage, State Wajib Baca, Helper Bidang/Sub-Unit,
 * Generator Links & Master Ruangan Distribusi Fisik
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;
  const YEAR_STORAGE_KEY = 'JDIH_SELECTED_YEAR';
  const REFS_CACHE_KEY = 'JDIH_CACHE_REFS_v31';
  const STD_CACHE_PREFIX = 'JDIH_CACHE_STD_v31_';
  const ORG_CACHE_PREFIX = 'JDIH_CACHE_ORG_v31_';
  const SWR_DOCS_PREFIX = 'JDIH_SWR_DOCS_v31_';

  const REFS_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
  const SWR_TTL_MS = 10 * 60 * 1000;       // 10 menit

  const DOC_WRITE_ACTIONS = [
    'create_document', 'replace_document', 'revise_document',
    'quick_change_status', 'soft_delete_document', 'restore_document',
    'hard_delete_document', 'bulk_remap_akreditasi',
    'record_review', 'save_physical_distribution',
    'update_physical_copy_status', 'sync_register_book'
  ];

  const SYS_WRITE_ACTIONS = [
    'execute_year_rollover', 'toggle_year_lock', 'bind_year_org_structure',
    'upsert_referensi', 'import_standard', 'clear_cache',
    'create_org_structure', 'update_org_structure_meta',
    'upsert_org_unit', 'delete_org_unit', 'save_drive_shard',
    'save_crosswalk', 'delete_crosswalk', 'save_notification_settings'
  ];

  // Pastikan seluruh properti State v3.1 selalu terdefinisi
  JDIH.State.orgStructures = JDIH.State.orgStructures || [];
  JDIH.State.activeOrgStructure = JDIH.State.activeOrgStructure || null;
  JDIH.State.userReadDocIds = JDIH.State.userReadDocIds || [];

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
    } catch (e) {}
  }

  function clearDocSwrCache() {
    try {
      Object.keys(sessionStorage).forEach(function (k) {
        if (k.indexOf(SWR_DOCS_PREFIX) === 0 || k.indexOf('JDIH_SWR_DOCS_') === 0) {
          sessionStorage.removeItem(k);
        }
      });
    } catch (e) {}
  }

  function clearAllBrowserCaches() {
    clearDocSwrCache();
    try {
      localStorage.removeItem(REFS_CACHE_KEY);
      Object.keys(localStorage).forEach(function (k) {
        if (
          k.indexOf(STD_CACHE_PREFIX) === 0 ||
          k.indexOf(ORG_CACHE_PREFIX) === 0 ||
          k.indexOf('JDIH_CACHE_') === 0
        ) {
          localStorage.removeItem(k);
        }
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

  function markDocReadLocal(docId) {
    const id = String(docId || '').trim();
    if (!id) return;
    if (!Array.isArray(JDIH.State.userReadDocIds)) JDIH.State.userReadDocIds = [];
    if (JDIH.State.userReadDocIds.indexOf(id) === -1) {
      JDIH.State.userReadDocIds.push(id);
    }
    clearDocSwrCache();
    try {
      global.dispatchEvent(new CustomEvent('jdih:read-updated', { detail: { doc_id: id } }));
    } catch (e) {}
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

      if (action === 'confirm_read' && payload && payload.doc_id) {
        markDocReadLocal(payload.doc_id);
      } else if (SYS_WRITE_ACTIONS.indexOf(action) !== -1) {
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
   * 3-in-1 Workspace Loader (Edge Cache Publik + SWR + LocalStorage v3.1 + Status Baca User)
   */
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

    const cachedRefs = cfg.forceFresh ? null : readJsonCache(localStorage, REFS_CACHE_KEY, REFS_TTL_MS);
    if (cachedRefs) {
      JDIH.State.referensi = cachedRefs.referensi || {};
      JDIH.State.standards = cachedRefs.standards || [];
      JDIH.State.orgStructures = cachedRefs.org_structures || [];
      applyInstansiFromRefs(JDIH.State.referensi);
    }

    const cachedSnap = cfg.forceFresh ? null : readJsonCache(sessionStorage, swrKey, SWR_TTL_MS);
    const knownStdId = cachedSnap ? cachedSnap.standard_id : null;
    const knownOrgId = cachedSnap ? cachedSnap.org_structure_id : null;

    const cachedStd = (cfg.wantStandard && knownStdId && !cfg.forceFresh)
      ? readJsonCache(localStorage, STD_CACHE_PREFIX + knownStdId, REFS_TTL_MS)
      : null;
    const cachedOrg = (knownOrgId && !cfg.forceFresh)
      ? readJsonCache(localStorage, ORG_CACHE_PREFIX + knownOrgId, REFS_TTL_MS)
      : null;

    if (cachedStd) JDIH.State.activeStandard = cachedStd;
    if (cachedOrg) JDIH.State.activeOrgStructure = cachedOrg;

    let renderedFromCache = false;
    if (cachedSnap && cachedRefs && cachedOrg && typeof cfg.onCachedData === 'function') {
      JDIH.State.years = cachedSnap.years || [];
      JDIH.State.activeYear = cachedSnap.active_year;
      JDIH.State.documents = cachedSnap.documents || [];
      JDIH.State.userReadDocIds = Array.isArray(cachedSnap.user_read_doc_ids) ? cachedSnap.user_read_doc_ids : [];
      renderedFromCache = true;
      cfg.onCachedData(cachedSnap);
    }

    const isAnonymousPublic =
      cfg.mode === 'catalog' &&
      !cfg.requireRoles &&
      !cfg.wantStandard &&
      !(JDIH.Auth && JDIH.Auth.getToken && JDIH.Auth.getToken());

    let res = null;
    if (isAnonymousPublic) {
      res = await fetchPublicEdgeCatalog(targetYear, cfg.forceFresh);
    }

    if (!res) {
      const needRefs = !cachedRefs;
      const needOrg = !cachedOrg;
      const needStandard = Boolean(cfg.wantStandard && !cachedStd);
      res = await callGAS('init_workspace', {
        mode: cfg.mode,
        require_roles: cfg.requireRoles || null,
        include_refs: needRefs,
        include_org: needOrg,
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
    JDIH.State.userReadDocIds = Array.isArray(res.user_read_doc_ids) ? res.user_read_doc_ids : [];
    setSelectedYear(res.active_year);

    if (res.referensi && res.standards) {
      JDIH.State.referensi = res.referensi;
      JDIH.State.standards = res.standards;
      if (Array.isArray(res.org_structures)) JDIH.State.orgStructures = res.org_structures;
      applyInstansiFromRefs(res.referensi);
      writeJsonCache(localStorage, REFS_CACHE_KEY, {
        referensi: res.referensi,
        standards: res.standards,
        org_structures: JDIH.State.orgStructures
      });
    }

    if (res.active_org_structure && res.active_org_structure.structure) {
      JDIH.State.activeOrgStructure = res.active_org_structure;
      writeJsonCache(
        localStorage,
        ORG_CACHE_PREFIX + res.active_org_structure.structure.org_structure_id,
        res.active_org_structure
      );
    } else if (res.org_structure_id) {
      await ensureOrgStructureLoaded(res.org_structure_id);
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

    const snapObj = {
      active_year: res.active_year,
      status_tahun: res.status_tahun,
      standard_id: res.standard_id,
      org_structure_id: res.org_structure_id || 'ORG_ILP_2023',
      years: res.years,
      documents: res.documents,
      user_read_doc_ids: JDIH.State.userReadDocIds
    };
    const finalRole = res.user ? res.user.role : 'PUBLIC';
    writeJsonCache(sessionStorage, SWR_DOCS_PREFIX + cfg.mode + '_' + finalRole + '_' + res.active_year, snapObj);
    if (!cfg.tahun) {
      writeJsonCache(sessionStorage, SWR_DOCS_PREFIX + cfg.mode + '_' + finalRole + '_DEFAULT', snapObj);
    }

    return Object.assign({ renderedFromCache: renderedFromCache }, res);
  }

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

  async function ensureOrgStructureLoaded(orgStructureId) {
    const activeEntry = (JDIH.State.years || []).find(function (y) {
      return Number(y.tahun) === Number(JDIH.State.activeYear);
    });
    const oid = orgStructureId || (activeEntry && activeEntry.org_structure_id) || 'ORG_ILP_2023';

    if (
      JDIH.State.activeOrgStructure &&
      JDIH.State.activeOrgStructure.structure &&
      JDIH.State.activeOrgStructure.structure.org_structure_id === oid
    ) {
      return JDIH.State.activeOrgStructure;
    }

    const cached = readJsonCache(localStorage, ORG_CACHE_PREFIX + oid, REFS_TTL_MS);
    if (cached) {
      JDIH.State.activeOrgStructure = cached;
      return cached;
    }

    const fresh = await callGAS('get_org_structure', { org_structure_id: oid });
    JDIH.State.activeOrgStructure = fresh;
    writeJsonCache(localStorage, ORG_CACHE_PREFIX + oid, fresh);
    return fresh;
  }

  /* ==========================================================================
   * HELPER STRUKTUR ORGANISASI, GENERATOR LINKS & RUANGAN DISTRIBUSI (v3.1)
   * ========================================================================== */
  function getOrgMeta() {
    const st = JDIH.State.activeOrgStructure && JDIH.State.activeOrgStructure.structure;
    return {
      org_structure_id: (st && st.org_structure_id) || 'ORG_ILP_2023',
      nama_struktur: (st && st.nama_struktur) || 'Struktur Klaster ILP',
      label1: (st && st.label_level_1) || 'Klaster',
      label2: (st && st.label_level_2) || 'Sub Unit / Program'
    };
  }

  function getOrgLevel1List() {
    const active = JDIH.State.activeOrgStructure;
    if (active && Array.isArray(active.level1) && active.level1.length > 0) {
      return active.level1;
    }
    const refs = (JDIH.State.referensi && JDIH.State.referensi.KLASTER) || [];
    return refs.map(function (r) {
      return {
        unit_id: 'REF-' + r.kode,
        kode_unit: r.kode,
        nama_unit: r.nilai,
        keterangan: r.keterangan,
        sub_units: []
      };
    });
  }

  function getOrgSubUnits(level1Name) {
    const list1 = getOrgLevel1List();
    if (!level1Name || level1Name === 'ALL') {
      return list1.map(function (p) {
        return { parentName: p.nama_unit, subUnits: p.sub_units || [] };
      });
    }
    const found = list1.find(function (p) {
      return String(p.nama_unit) === String(level1Name) || String(p.unit_id) === String(level1Name);
    });
    return found && Array.isArray(found.sub_units) ? found.sub_units : [];
  }

  function getGeneratorLinks() {
    const list = (JDIH.State.referensi && JDIH.State.referensi.GENERATOR_LINK) || [];
    return list
      .filter(function (g) {
        const url = String(g.keterangan || '').trim();
        return String(g.aktif || 'YA').toUpperCase() === 'YA' && /^https?:\/\//i.test(url);
      })
      .map(function (g) {
        return {
          kode: g.kode,
          nama: g.nilai,
          url: String(g.keterangan).trim()
        };
      });
  }

  /**
   * Mengembalikan daftar ruangan/unit pelayanan untuk pelacakan Distribusi Fisik (v3.1)
   */
  function getDistributionRooms() {
    const list = (JDIH.State.referensi && JDIH.State.referensi.RUANGAN_DISTRIBUSI) || [];
    const active = list
      .filter(function (r) { return String(r.aktif || 'YA').toUpperCase() === 'YA' && r.nilai; })
      .map(function (r) {
        return { kode: r.kode, nama: r.nilai, keterangan: r.keterangan || '' };
      });

    if (active.length > 0) return active;

    return [
      { kode: 'RUANG_TU', nama: 'Ruang Tata Usaha & Manajemen', keterangan: '' },
      { kode: 'RUANG_MUTU', nama: 'Ruang Tim Mutu / Pengendali Dokumen', keterangan: '' },
      { kode: 'RUANG_PENDAFTARAN', nama: 'Loket Pendaftaran & Rekam Medis', keterangan: '' },
      { kode: 'RUANG_UGD', nama: 'Ruang UGD / Tindakan Gawat Darurat', keterangan: '' },
      { kode: 'RUANG_POLI_UMUM', nama: 'Poli Umum / Layanan Klaster 3', keterangan: '' },
      { kode: 'RUANG_KIA_KB', nama: 'Poli KIA, KB & Layanan Klaster 2', keterangan: '' },
      { kode: 'RUANG_GIGI', nama: 'Poli Kesehatan Gigi & Mulut', keterangan: '' },
      { kode: 'RUANG_FARMASI', nama: 'Ruang Farmasi & Gudang Obat', keterangan: '' },
      { kode: 'RUANG_LAB', nama: 'Ruang Laboratorium', keterangan: '' },
      { kode: 'RUANG_PERSALINAN', nama: 'Ruang Persalinan / Rawat Inap / PONED', keterangan: '' },
      { kode: 'RUANG_GIZI_P2', nama: 'Ruang Gizi, Imunisasi, P2P & Kesling', keterangan: '' },
      { kode: 'RUANG_PUSTU', nama: 'Pustu / Polindes / Jaringan Pelayanan', keterangan: '' }
    ];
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
        edge_cache_enabled: Boolean(json.edge_cache_enabled),
        providers: json.providers_configured || {},
        message: 'Terhubung ke Cloudflare Worker AI (Read-Only)' + (json.edge_cache_enabled ? ' + Edge Cache Aktif.' : '.')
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
        const orgMeta = getOrgMeta();
        bannerEl.innerHTML = '📂 Anda sedang melihat arsip database tahun <strong>' + activeYear + '</strong>' +
          (currentEntry.status_tahun === 'ARSIP_TERKUNCI' ? ' (ARSIP TERKUNCI / Read-Only)' : '') +
          ' — Struktur: <strong>' + JDIH.Utils.escapeHtml(orgMeta.nama_struktur) + '</strong>' +
          ' • Standar: <strong>' + JDIH.Utils.escapeHtml(stdName) + '</strong>.';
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
    ensureOrgStructureLoaded: ensureOrgStructureLoaded,
    getOrgMeta: getOrgMeta,
    getOrgLevel1List: getOrgLevel1List,
    getOrgSubUnits: getOrgSubUnits,
    getGeneratorLinks: getGeneratorLinks,
    getDistributionRooms: getDistributionRooms,
    markDocReadLocal: markDocReadLocal,
    clearAllBrowserCaches: clearAllBrowserCaches,
    callAIWorker: callAIWorker,
    pingAIWorker: pingAIWorker,
    loadBootstrap: loadBootstrap,
    getSelectedYear: getSelectedYear,
    setSelectedYear: setSelectedYear,
    renderYearSwitcher: renderYearSwitcher
  };
})(window);
