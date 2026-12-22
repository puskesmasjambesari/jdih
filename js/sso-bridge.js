/**
 * ============================================================================
 * FILE: js/sso-bridge.js (Versi Utuh v4.6.6 — Sinkronisasi Lintas Halaman Ekosistem)
 * Standar Baku Seluruh Halaman Eksisting & Pengembangan Fitur Berikutnya:
 *   1. Global Style Injection (Stats Horizontal, Form Grid, Upload Modal 3 Kartu,
 *      Pita Highlight Mode Surveyor & Mode Tamu, Pita Sub-Modul Data Dasar)
 *   2. SSO Same-Origin (PKM_ECOSYSTEM_SESSION) + 5 Role x 4 Flag Granular
 *   3. Pita Highlight Persisten & Auto-Lock Read-Only UI untuk SURVEYOR
 *   4. Universal L1 Browser SWR Cache + L2 Edge Direct Read + Auto-Invalidation
 *   5. Laci "⊞ Ekosistem" tersinkron lintas halaman (localStorage + Edge /public-catalog)
 *      dengan URL fallback resmi subfolder /jdih/{sop,regulasi,kak,perencanaan,laporan}/
 *   6. Helper OCR Hibrida + Viewer PDF Privat WM+QR
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;
  if (!JDIH) return;

  const SSO_KEY = 'PKM_ECOSYSTEM_SESSION';
  const DEFAULT_TTL_SEC = 21600;

  const L1_PREFIX = 'JDIH_V43_L1::';
  const L1_TTL_MS = 180000;
  const L1_REVALIDATE_MS = 20000;
  const L1_ME_TTL_MS = 90000;
  const L1_MAX_ITEM_CHARS = 420000;

  const ECO_APPS_CACHE_KEY = 'JDIH_ECO_APPS_CACHE_V46';
  const ECO_APPS_TTL_MS = 1800000;

  /* ==========================================================================
   * 0. INJEKSI CSS GLOBAL v4.5
   * ========================================================================== */
  (function injectV4GlobalStyles() {
    if (document.getElementById('jdihV4GlobalStyles')) return;
    const style = document.createElement('style');
    style.id = 'jdihV4GlobalStyles';
    style.textContent = [
      '.stats-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 10px; margin-bottom: 14px; }',
      '.stat-card { background: #ffffff; border: 1px solid #e2e8f0; border-top: 3px solid #0f4c5c; border-radius: 10px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05); display: flex; flex-direction: column; justify-content: center; min-width: 0; }',
      '.stat-card.stat-blue { border-top-color: #2563eb; background: linear-gradient(180deg, #eff6ff 0%, #ffffff 38%); }',
      '.stat-card.stat-green { border-top-color: #16a34a; background: linear-gradient(180deg, #f0fdf4 0%, #ffffff 38%); }',
      '.stat-card.stat-amber { border-top-color: #d97706; background: linear-gradient(180deg, #fffbeb 0%, #ffffff 38%); }',
      '.stat-card.stat-red { border-top-color: #dc2626; background: linear-gradient(180deg, #fef2f2 0%, #ffffff 38%); }',
      '.stat-num { font-size: 21px; font-weight: 800; color: #0f172a; line-height: 1.2; }',
      '.stat-card.stat-blue .stat-num { color: #1d4ed8; }',
      '.stat-card.stat-green .stat-num { color: #15803d; }',
      '.stat-card.stat-amber .stat-num { color: #b45309; }',
      '.stat-card.stat-red .stat-num { color: #b91c1c; }',
      '.stat-lbl { font-size: 12px; font-weight: 600; color: #64748b; margin-top: 3px; line-height: 1.3; }',
      '.form-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }',
      '.form-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }',
      '.upload-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 6px; }',
      '.upload-slot { position: relative; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; padding: 14px; border: 2px dashed #cbd5e1; border-radius: 12px; background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%); transition: border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease; min-width: 0; }',
      '.upload-slot:hover { border-color: #0f4c5c; background: #f0f9ff; box-shadow: 0 4px 12px rgba(15, 76, 92, 0.08); }',
      '.upload-slot.has-file { border: 2px solid #16a34a; background: linear-gradient(180deg, #f0fdf4 0%, #ffffff 100%); box-shadow: 0 4px 12px rgba(22, 163, 74, 0.12); }',
      '.upload-slot label, .upload-slot .upload-slot-title { font-size: 13px; font-weight: 800; color: #0f4c5c; line-height: 1.3; margin: 0; }',
      '.upload-slot small, .upload-slot .form-hint { font-size: 11.5px; color: #64748b; line-height: 1.35; }',
      '.upload-slot input[type="file"] { width: 100%; max-width: 100%; font-size: 11.5px; color: #334155; padding: 6px; border-radius: 8px; border: 1px solid #e2e8f0; background: #ffffff; cursor: pointer; }',
      '.upload-slot input[type="file"]::file-selector-button { margin-right: 8px; padding: 5px 10px; border: none; border-radius: 6px; background: #0f4c5c; color: #ffffff; font-size: 11.5px; font-weight: 700; cursor: pointer; }',
      '.upload-file-info { font-size: 11.5px; font-weight: 600; color: #166534; background: #dcfce7; border: 1px solid #bbf7d0; border-radius: 7px; padding: 6px 8px; word-break: break-word; line-height: 1.35; }',
      '.upload-file-info:empty { display: none; }',
      '.input:disabled, .select:disabled, .textarea:disabled { background: #f1f5f9 !important; color: #94a3b8 !important; border-color: #e2e8f0 !important; cursor: not-allowed !important; opacity: 0.85; }',
      '.gov-role-banner { position: sticky; top: 0; z-index: 1200; padding: 9px 16px; font-size: 12.5px; line-height: 1.45; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; border-bottom: 2px solid; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.1); }',
      '.gov-role-banner.is-surveyor { background: linear-gradient(90deg, #fef3c7 0%, #fde68a 50%, #fef3c7 100%); color: #78350f; border-bottom-color: #d97706; }',
      '.gov-role-banner.is-tamu { background: linear-gradient(90deg, #e0f2fe 0%, #bae6fd 100%); color: #0c4a6e; border-bottom-color: #0284c7; }',
      '.surveyor-locked-btn { opacity: 0.45 !important; pointer-events: none !important; filter: grayscale(60%); cursor: not-allowed !important; }',
      '.dd-submod-strip { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; padding: 10px 14px; margin: 0 0 14px 0; background: linear-gradient(90deg, #f0f9ff 0%, #f0fdf4 100%); border: 1.5px solid #bae6fd; border-radius: 12px; }',
      '@media (max-width: 820px) { .upload-grid { grid-template-columns: 1fr; } }',
      '@media (max-width: 720px) { .stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } .form-grid-2, .form-grid-3 { grid-template-columns: 1fr; } }'
    ].join('\n');
    document.head.appendChild(style);
  })();

  /* ==========================================================================
   * 1. SHARED SESSION STORAGE (SSO 1 AKUN SAME-ORIGIN)
   * ========================================================================== */

  function readSsoSession() {
    try {
      const raw = localStorage.getItem(SSO_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || !obj.token || !obj.expires_at) return null;
      if (Date.now() > Number(obj.expires_at)) {
        localStorage.removeItem(SSO_KEY);
        return null;
      }
      return obj;
    } catch (e) {
      return null;
    }
  }

  function writeSsoSession(token, user, expiresInSec) {
    if (!token) return;
    try {
      const prev = readSsoSession();
      const ttlMs = (Number(expiresInSec) || DEFAULT_TTL_SEC) * 1000;
      const payload = {
        token: String(token),
        user: user || (prev ? prev.user : null),
        expires_at: expiresInSec ? (Date.now() + ttlMs) : (prev ? prev.expires_at : (Date.now() + ttlMs)),
        updated_at: Date.now(),
        origin: 'JDIH_PUSKESMAS_V46'
      };
      localStorage.setItem(SSO_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  function clearSsoSession() {
    try { localStorage.removeItem(SSO_KEY); } catch (e) {}
  }

  /* ==========================================================================
   * 2. MESIN UNIVERSAL L1 BROWSER SWR CACHE & L2 EDGE DIRECT READ (v4.6.6)
   * ========================================================================== */

  const inFlightRevalidations = new Set();

  function getWorkerBaseUrl() {
    const base = String((JDIH.CONFIG && JDIH.CONFIG.AI_WORKER_URL) || '').trim().replace(/\/+$/, '');
    if (!base || base.indexOf('PASTE_URL') !== -1 || !/^https?:\/\//i.test(base)) return '';
    return base;
  }

  function getActiveCacheScopeUid() {
    const u = JDIH.Auth && typeof JDIH.Auth.getUser === 'function' ? JDIH.Auth.getUser() : null;
    const tok = JDIH.Auth && typeof JDIH.Auth.getToken === 'function' ? JDIH.Auth.getToken() : '';
    if (u && u.user_id) return String(u.user_id);
    if (tok) return 'TOK_' + String(tok).slice(-10);
    return 'PUBLIC';
  }

  function stableHashPayload(obj) {
    if (!obj || typeof obj !== 'object') return '_';
    try {
      const keys = Object.keys(obj).sort();
      const clean = {};
      keys.forEach(function (k) {
        if (k === 'force_fresh' || k === 'forceFresh') return;
        const v = obj[k];
        if (typeof v === 'string' && v.length > 500) return;
        clean[k] = v;
      });
      return JSON.stringify(clean);
    } catch (e) {
      return '_';
    }
  }

  function isCacheableReadAction(action) {
    const act = String(action || '').toLowerCase().trim();
    if (!act) return false;
    if (/^(stream_|ocr_|check_|verify_|ai_|test_|preview_|login|logout)/.test(act)) return false;
    if (act === 'me' || act === 'bootstrap' || act === 'init_workspace') return true;
    return /^(list_|get_)/.test(act);
  }

  function isReadOnlyAllowedForSurveyor(action) {
    const act = String(action || '').toLowerCase().trim();
    if (!act) return false;
    if ([
      'me', 'login', 'logout', 'bootstrap', 'init_workspace',
      'public_snapshot_registry', 'get_public_klasifikasi_surat',
      'get_public_smarttools_index', 'get_active_kop_instansi',
      'list_kop_versions', 'get_server_time_info', 'get_generator_bootstrap'
    ].indexOf(act) !== -1) return true;
    return /^(list_|get_|stream_|verify_|check_|ai_|preview_)/.test(act);
  }

  function buildL1Key(action, payload) {
    return L1_PREFIX + getActiveCacheScopeUid() + '::' + String(action) + '::' + stableHashPayload(payload);
  }

  function readL1Cache(key, ttlMs) {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const entry = JSON.parse(raw);
      if (!entry || !entry.ts) return null;
      const age = Date.now() - Number(entry.ts);
      if (age > (ttlMs || L1_TTL_MS)) {
        sessionStorage.removeItem(key);
        return null;
      }
      return { data: entry.data, age: age };
    } catch (e) {
      return null;
    }
  }

  function writeL1Cache(key, data) {
    try {
      const serialized = JSON.stringify({ ts: Date.now(), data: data });
      if (serialized.length > L1_MAX_ITEM_CHARS) return;
      sessionStorage.setItem(key, serialized);
    } catch (e) {
      clearL1Caches(null);
      try {
        const serialized2 = JSON.stringify({ ts: Date.now(), data: data });
        if (serialized2.length <= L1_MAX_ITEM_CHARS) sessionStorage.setItem(key, serialized2);
      } catch (e2) {}
    }
  }

  function clearL1Caches(actionRegex) {
    try {
      const toRemove = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (!k || k.indexOf(L1_PREFIX) !== 0) continue;
        if (!actionRegex || actionRegex.test(k)) toRemove.push(k);
      }
      toRemove.forEach(function (k) { sessionStorage.removeItem(k); });
    } catch (e) {}
  }

  function clearEcoAppsCache() {
    try { localStorage.removeItem(ECO_APPS_CACHE_KEY); } catch (e) {}
  }

  function normalizeEcoAppList(rawRefs) {
    if (!Array.isArray(rawRefs)) return [];
    return rawRefs
      .filter(function (a) {
        return a &&
          String(a.aktif || 'YA').toUpperCase() === 'YA' &&
          /^https?:\/\//i.test(String(a.keterangan || a.url || '').trim());
      })
      .map(function (a) {
        return {
          kode: String(a.kode || '').trim(),
          nama: String(a.nilai || a.nama || a.kode || 'Aplikasi').trim(),
          url: String(a.keterangan || a.url || '').trim()
        };
      });
  }

  function writeEcoAppsCache(apps) {
    if (!Array.isArray(apps) || apps.length === 0) return;
    try {
      localStorage.setItem(ECO_APPS_CACHE_KEY, JSON.stringify({ ts: Date.now(), apps: apps }));
    } catch (e) {}
  }

  function readEcoAppsCache() {
    try {
      const raw = localStorage.getItem(ECO_APPS_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.apps) || !parsed.apps.length) return null;
      if (parsed.ts && (Date.now() - Number(parsed.ts)) > ECO_APPS_TTL_MS) return null;
      return parsed.apps;
    } catch (e) {
      return null;
    }
  }

  function captureEcoAppsFromApiResult(action, res) {
    if (!res || typeof res !== 'object') return;
    const act = String(action || '').toLowerCase();
    if (act === 'init_workspace' || act === 'bootstrap') {
      const refs = res.referensi && res.referensi.ECOSYSTEM_APP;
      const list = normalizeEcoAppList(refs);
      if (list.length > 0) writeEcoAppsCache(list);
    } else if (act === 'list_referensi' && Array.isArray(res.items)) {
      const ecoOnly = res.items.filter(function (x) {
        return String(x && x.kategori || '').toUpperCase() === 'ECOSYSTEM_APP';
      });
      const list = normalizeEcoAppList(ecoOnly);
      if (list.length > 0) writeEcoAppsCache(list);
    }
  }

  function purgeWorkerEdgeCacheSilent(tahun, scope) {
    const base = getWorkerBaseUrl();
    if (!base) return;
    try {
      fetch(base + '/purge-public-cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tahun: tahun || (JDIH.State && JDIH.State.activeYear) || '', scope: scope || 'all' })
      }).catch(function () {});
    } catch (e) {}
  }

  function invalidateAfterClientWrite(action, payload) {
    const act = String(action || '').toLowerCase().trim();
    if (!act || isCacheableReadAction(act) || /^(stream_|ocr_|check_|verify_|ai_|test_|preview_|login|logout)/.test(act)) {
      return;
    }

    const yr = (payload && (payload.tahun || payload.tahun_dokumen || payload.tahun_data || payload.tahun_anggaran)) || (JDIH.State && JDIH.State.activeYear) || '';

    if (act === 'upsert_referensi') {
      clearEcoAppsCache();
      clearL1Caches(null);
      purgeWorkerEdgeCacheSilent(yr, 'all');
      return;
    }

    if (act === 'rollover_kop_instansi' || act === 'rollover_klasifikasi_surat') {
      clearL1Caches(null);
      purgeWorkerEdgeCacheSilent(yr, 'all');
      return;
    }

    if (act.indexOf('kinerja') !== -1) {
      clearL1Caches(/::(list_kinerja_hierarki|get_data_dasar|get_ecosystem_context)::/i);
      return;
    }

    if (act.indexOf('keuangan') !== -1) {
      clearL1Caches(/::(list_keuangan_bundle|get_keuangan_doc_detail)::/i);
      return;
    }

    if (/(hr_|standar_kompetensi|absensi|cuti|aset)/.test(act)) {
      clearL1Caches(/::(list_hr_|get_duk_|get_competency_|get_hr_|list_standar_kompetensi|list_absensi_|get_absensi_|list_cuti|list_aset_|get_data_dasar|get_ecosystem_context)::/i);
      if (/(hr_profile)/.test(act)) purgeWorkerEdgeCacheSilent(yr, 'data_dasar');
      return;
    }

    if (/(vault_|alih_media)/.test(act)) {
      clearL1Caches(/::(list_vault_|list_alih_media_|list_hr_files)::/i);
      return;
    }

    if (act.indexOf('data_dasar') !== -1) {
      clearL1Caches(/::(get_data_dasar|get_ecosystem_context)::/i);
      purgeWorkerEdgeCacheSilent(yr, 'data_dasar');
      return;
    }

    if (/(document|review|physical|register|confirm_read|remap|surveyor)/.test(act)) {
      clearL1Caches(/::(list_documents|get_document_|init_workspace|bootstrap|get_read_|get_expiring_|list_reviews|list_physical_|list_register_|list_surveyor_)::/i);
      purgeWorkerEdgeCacheSilent(yr, 'catalog');
      return;
    }

    clearEcoAppsCache();
    clearL1Caches(null);
    if (/(user|referensi|org_|year_|standard|klasifikasi|snapshot|cache)/.test(act)) {
      purgeWorkerEdgeCacheSilent(yr, 'all');
    }
  }

  async function fetchPublicDataDasarEdge(forceFresh) {
    const base = getWorkerBaseUrl();
    if (!base) return null;
    const url = base + '/public-data-dasar' + (forceFresh ? '?fresh=1' : '');
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 10000);
    try {
      const resp = await fetch(url, { method: 'GET', signal: controller.signal });
      const json = await resp.json();
      if (resp.ok && json && json.ok && json.data && Array.isArray(json.data.identitas_list)) return json.data;
      return null;
    } catch (e) { return null; } finally { clearTimeout(timer); }
  }

  async function fetchPublicKlasifikasiEdge(forceFresh) {
    const base = getWorkerBaseUrl();
    if (!base) return null;
    const url = base + '/public-klasifikasi-surat' + (forceFresh ? '?fresh=1' : '');
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 10000);
    try {
      const resp = await fetch(url, { method: 'GET', signal: controller.signal });
      const json = await resp.json();
      if (resp.ok && json && json.ok && json.data && Array.isArray(json.data.items)) return json.data;
      return null;
    } catch (e) { return null; } finally { clearTimeout(timer); }
  }

  let ecoAppsSyncInFlight = null;

  async function syncEcosystemAppsFromEdge(forceFresh) {
    if (!forceFresh) {
      const cached = readEcoAppsCache();
      if (cached) return cached;
    }
    if (ecoAppsSyncInFlight) return ecoAppsSyncInFlight;
    const base = getWorkerBaseUrl();
    if (!base) return null;

    ecoAppsSyncInFlight = (async function () {
      try {
        const resp = await fetch(base + '/public-catalog' + (forceFresh ? '?fresh=1' : ''), { method: 'GET' });
        const json = await resp.json();
        const refs = json && json.ok && json.data && json.data.referensi && json.data.referensi.ECOSYSTEM_APP;
        const list = normalizeEcoAppList(refs);
        if (list.length > 0) {
          writeEcoAppsCache(list);
          if (JDIH.State) {
            JDIH.State.referensi = JDIH.State.referensi || {};
            JDIH.State.referensi.ECOSYSTEM_APP = refs;
          }
          return list;
        }
      } catch (e) {
      } finally {
        ecoAppsSyncInFlight = null;
      }
      return null;
    })();
    return ecoAppsSyncInFlight;
  }

  async function callSWR(action, payload, opts) {
    const o = opts || {};
    const key = buildL1Key(action, payload);
    const hit = !o.forceFresh ? readL1Cache(key, o.ttlMs || L1_TTL_MS) : null;
    if (hit && typeof o.onData === 'function') o.onData(hit.data, true);
    const fresh = await JDIH.API.call(action, payload, { forceFresh: true, timeoutMs: o.timeoutMs });
    if (typeof o.onData === 'function') o.onData(fresh, false);
    return fresh;
  }

  /* ==========================================================================
   * 3. PATCH NON-DESTRUKTIF PADA JDIH.Auth & JDIH.API
   * ========================================================================== */

  if (JDIH.Auth && !JDIH.Auth._v4SsoPatched) {
    const origGetToken = JDIH.Auth.getToken;
    const origGetUser = JDIH.Auth.getUser;
    const origSyncUser = JDIH.Auth.syncVerifiedUser;
    const origClear = JDIH.Auth.clearLocalSession;
    const origLogout = JDIH.Auth.logout;

    JDIH.Auth.getToken = function () {
      const t = typeof origGetToken === 'function' ? origGetToken() : '';
      if (t) return t;
      const sso = readSsoSession();
      return sso ? sso.token : '';
    };

    JDIH.Auth.getUser = function () {
      const u = typeof origGetUser === 'function' ? origGetUser() : null;
      const sso = readSsoSession();
      if (u && sso && sso.user && u.user_id === sso.user.user_id) return Object.assign({}, sso.user, u);
      return u || (sso ? sso.user : null);
    };

    JDIH.Auth.syncVerifiedUser = function (user) {
      if (typeof origSyncUser === 'function') origSyncUser(user);
      const tok = JDIH.Auth.getToken();
      if (tok && user) writeSsoSession(tok, user, null);
      mountGovernanceRoleBannerAndLocks();
      mountDataDasarSubmoduleStrip();
    };

    JDIH.Auth.clearLocalSession = function () {
      clearL1Caches(null);
      if (typeof origClear === 'function') origClear();
      clearSsoSession();
    };

    JDIH.Auth.logout = function (redirectUrl) {
      clearL1Caches(null);
      clearSsoSession();
      if (typeof origLogout === 'function') return origLogout(redirectUrl);
    };

    JDIH.Auth.isLoggedIn = function () { return Boolean(JDIH.Auth.getToken()); };
    JDIH.Auth.getRole = function () {
      const u = JDIH.Auth.getUser();
      return u ? String(u.role || 'KARYAWAN').toUpperCase() : '';
    };
    JDIH.Auth.isTamu = function () { return JDIH.Auth.getRole() === 'TAMU'; };
    JDIH.Auth.isSurveyor = function () { return JDIH.Auth.getRole() === 'SURVEYOR'; };
    JDIH.Auth.isStrictSuperAdmin = function () { return JDIH.Auth.getRole() === 'SUPER_ADMIN'; };

    JDIH.Auth.isSuperAdmin = function () {
      const r = JDIH.Auth.getRole();
      return r === 'SUPER_ADMIN' || r === 'SURVEYOR';
    };
    JDIH.Auth.isJdihAdmin = function () {
      const r = JDIH.Auth.getRole();
      return r === 'ADMIN' || r === 'SUPER_ADMIN' || r === 'SURVEYOR';
    };
    JDIH.Auth.hasSdmVerifier = function () {
      const u = JDIH.Auth.getUser();
      if (!u) return false;
      const r = String(u.role || '').toUpperCase();
      if (r === 'SUPER_ADMIN' || r === 'SURVEYOR') return true;
      if (r === 'TAMU') return false;
      return String(u.flag_verifikator_sdm || 'TIDAK').toUpperCase() === 'YA';
    };
    JDIH.Auth.hasStaticVault = function () {
      const u = JDIH.Auth.getUser();
      if (!u) return false;
      const r = String(u.role || '').toUpperCase();
      if (r === 'SUPER_ADMIN' || r === 'SURVEYOR') return true;
      if (r === 'TAMU') return false;
      return String(u.flag_brankas_statis || 'TIDAK').toUpperCase() === 'YA';
    };
    JDIH.Auth.hasDataDasarEditor = function () {
      const u = JDIH.Auth.getUser();
      if (!u) return false;
      const r = String(u.role || '').toUpperCase();
      if (r === 'SUPER_ADMIN' || r === 'SURVEYOR') return true;
      if (r === 'TAMU') return false;
      return String(u.flag_editor_data_dasar || 'TIDAK').toUpperCase() === 'YA';
    };
    JDIH.Auth.hasKeuanganAnggaran = function () {
      const u = JDIH.Auth.getUser();
      if (!u) return false;
      const r = String(u.role || '').toUpperCase();
      if (r === 'SUPER_ADMIN' || r === 'SURVEYOR') return true;
      if (r === 'TAMU') return false;
      return String(u.flag_keuangan_anggaran || 'TIDAK').toUpperCase() === 'YA';
    };
    JDIH.Auth.canWriteKeuangan = function () {
      const u = JDIH.Auth.getUser();
      if (!u) return false;
      const r = String(u.role || '').toUpperCase();
      if (r === 'SUPER_ADMIN') return true;
      if (r === 'TAMU' || r === 'SURVEYOR') return false;
      return String(u.flag_keuangan_anggaran || 'TIDAK').toUpperCase() === 'YA';
    };
    JDIH.Auth.canWriteKinerja = function () {
      const u = JDIH.Auth.getUser();
      if (!u) return false;
      const r = String(u.role || '').toUpperCase();
      if (r === 'SUPER_ADMIN') return true;
      if (r === 'TAMU' || r === 'SURVEYOR') return false;
      return String(u.flag_editor_data_dasar || 'TIDAK').toUpperCase() === 'YA';
    };
    JDIH.Auth.canOpenAdminPanel = function () {
      if (JDIH.Auth.isTamu()) return false;
      return (
        JDIH.Auth.isJdihAdmin() ||
        JDIH.Auth.hasSdmVerifier() ||
        JDIH.Auth.hasStaticVault() ||
        JDIH.Auth.hasDataDasarEditor() ||
        JDIH.Auth.hasKeuanganAnggaran()
      );
    };

    JDIH.Auth._v4SsoPatched = true;
  }

  const RETRYABLE_COLDSTART_ACTIONS = new Set([
    'quick_change_status', 'init_workspace', 'bootstrap', 'list_documents',
    'get_document_detail', 'stream_file', 'stream_hr_file', 'stream_vault_document',
    'stream_aset_file', 'stream_cuti_file', 'stream_absensi_file', 'stream_keuangan_pdf',
    'get_data_dasar', 'list_kinerja_hierarki', 'list_keuangan_bundle', 'get_keuangan_doc_detail',
    'list_users', 'get_system_health', 'get_audit_logs',
    'list_hr_files', 'list_hr_profiles', 'list_vault_documents',
    'list_absensi_files', 'get_absensi_rekap', 'list_cuti', 'list_aset_pegawai',
    'get_read_compliance_matrix', 'list_org_structures', 'get_org_structure_admin',
    'get_public_klasifikasi_surat', 'list_kop_versions', 'get_active_kop_instansi'
  ]);

  if (JDIH.API && typeof JDIH.API.clearAllBrowserCaches === 'function' && !JDIH.API._v43ClearPatched) {
    const origClearAll = JDIH.API.clearAllBrowserCaches;
    JDIH.API.clearAllBrowserCaches = function () {
      clearL1Caches(null);
      clearEcoAppsCache();
      return origClearAll.apply(this, arguments);
    };
    JDIH.API._v43ClearPatched = true;
  }

  if (JDIH.API && typeof JDIH.API.call === 'function' && !JDIH.API._v4CallPatched) {
    const origCall = JDIH.API.call;

    async function executeWithRetry(action, payload, options) {
      let attempt = 0;
      const canRetry = RETRYABLE_COLDSTART_ACTIONS.has(String(action || ''));
      while (true) {
        try {
          return await origCall(action, payload, options);
        } catch (err) {
          const msg = String((err && err.message) || '');
          const isTransientNetwork = /failed to fetch|networkerror|load failed|cors|aborted/i.test(msg);
          if (canRetry && isTransientNetwork && attempt === 0) {
            attempt++;
            await new Promise(function (r) { setTimeout(r, 1200); });
            continue;
          }
          throw err;
        }
      }
    }

    JDIH.API.call = async function (action, payload, options) {
      const act = String(action || '');
      const opts = options || {};

      if (JDIH.Auth && JDIH.Auth.isSurveyor && JDIH.Auth.isSurveyor() && !isReadOnlyAllowedForSurveyor(act)) {
        throw new Error('MODE TELUSUR SURVEYOR (READ-ONLY): Aksi ubah/simpan/hapus dinonaktifkan sesuai wewenang Surveyor.');
      }

      const forceFresh = Boolean(opts.forceFresh || (payload && (payload.force_fresh || payload.forceFresh)));
      const cacheable = isCacheableReadAction(act);
      const l1Key = cacheable ? buildL1Key(act, payload) : '';
      const ttl = act === 'me' ? L1_ME_TTL_MS : L1_TTL_MS;

      if (cacheable && !forceFresh) {
        const hit = readL1Cache(l1Key, ttl);
        if (hit) {
          captureEcoAppsFromApiResult(act, hit.data);
          if (hit.age > L1_REVALIDATE_MS && !inFlightRevalidations.has(l1Key)) {
            inFlightRevalidations.add(l1Key);
            (async function () {
              try {
                let bgRes = null;
                const isPubDd = act === 'get_data_dasar' && (!JDIH.Auth.getToken() || (payload && payload.public_only));
                const isPubKlas = act === 'get_public_klasifikasi_surat' && !(payload && payload.versi_id);
                if (isPubDd) bgRes = await fetchPublicDataDasarEdge(false);
                else if (isPubKlas) bgRes = await fetchPublicKlasifikasiEdge(false);
                if (!bgRes) bgRes = await executeWithRetry(act, payload, opts);
                if (bgRes) {
                  writeL1Cache(l1Key, bgRes);
                  captureEcoAppsFromApiResult(act, bgRes);
                }
              } catch (e) {
              } finally {
                inFlightRevalidations.delete(l1Key);
              }
            })();
          }
          return hit.data;
        }
      }

      const isPublicDataDasar = act === 'get_data_dasar' && (!JDIH.Auth.getToken() || (payload && payload.public_only));
      if (isPublicDataDasar) {
        const edgeData = await fetchPublicDataDasarEdge(forceFresh);
        if (edgeData) {
          if (cacheable) writeL1Cache(l1Key, edgeData);
          return edgeData;
        }
      }

      const isPublicKlasifikasi = act === 'get_public_klasifikasi_surat' && !(payload && payload.versi_id);
      if (isPublicKlasifikasi) {
        const edgeKlas = await fetchPublicKlasifikasiEdge(forceFresh);
        if (edgeKlas) {
          if (cacheable) writeL1Cache(l1Key, edgeKlas);
          return edgeKlas;
        }
      }

      const res = await executeWithRetry(act, payload, opts);

      if (act === 'login' && res && res.token) {
        clearL1Caches(null);
        writeSsoSession(res.token, res.user, res.expires_in);
        mountGovernanceRoleBannerAndLocks();
      } else if (act === 'logout') {
        clearL1Caches(null);
        clearSsoSession();
      } else if (cacheable && res) {
        writeL1Cache(l1Key, res);
        captureEcoAppsFromApiResult(act, res);
      } else {
        invalidateAfterClientWrite(act, payload);
      }

      return res;
    };

    JDIH.API._v4CallPatched = true;
  }

  /* ==========================================================================
   * 4. PITA HIGHLIGHT & AUTO-LOCK UI READ-ONLY + PITA SUB-MODUL DATA DASAR
   * ========================================================================== */

  let surveyorObserver = null;

  function isSafeReadOnlyControl(el) {
    if (!el) return true;
    if (el.closest('#ecoAppDrawerGlobal') || el.closest('#jdihPrivatePdfModal') || el.closest('#pdfViewerModal')) return true;
    const id = String(el.id || '').toLowerCase();
    const cls = String(el.className || '').toLowerCase();
    const txt = String(el.textContent || '').trim().toLowerCase();
    if (/logout|keluar|close|cancel|batal|tutup|zoom|print|cetak|export|ekspor|unduh|download|reload|segarkan|refresh|copy|salin|search|cari|filter|expand|collapse|buka semua|tutup semua|auditglobal|auditdoc|ai|detail|lihat|rincian|pdf/.test(id + ' ' + txt)) {
      return true;
    }
    if (cls.indexOf('tab-btn') !== -1 || cls.indexOf('modal-close') !== -1 || el.hasAttribute('data-tab') || el.hasAttribute('data-subtab')) return true;
    if (el.hasAttribute('data-tr-view') || el.hasAttribute('data-tr-det') || el.hasAttribute('data-dd-print-sec')) return true;
    return false;
  }

  function isWriteControlForSurveyor(el) {
    if (!el || isSafeReadOnlyControl(el)) return false;
    const tag = el.tagName;
    if (tag !== 'BUTTON' && !(tag === 'INPUT' && el.type === 'submit')) return false;
    const id = String(el.id || '').toLowerCase();
    const txt = String(el.textContent || el.value || '').trim().toLowerCase();
    const attrs = Array.from(el.attributes || []).map(function (a) { return a.name + '=' + a.value; }).join(' ').toLowerCase();
    if (el.type === 'submit') return true;
    if (/(tambah|edit|hapus|simpan|verifikasi|reset sandi|rollover|impor|nonaktifkan|aktifkan|bangun ulang|bersihkan cache|uji kirim|tes akses|unggah|buat |tarik|alihkan|revisi|sinkron|kunci|pulihkan|konfirmasi baca|kirim|ocr|perbaiki)/.test(txt)) return true;
    if (/(add|edit|del|delete|save|create|update|import|rollover|rebuild|clear|test|upload|verify|remap|lock|restore|uact|dd-add|dd-edit|dd-del|org-edit|org-del|ref-edit|ref-tog|tr-upload|ocr)/.test(id + ' ' + attrs)) return true;
    return false;
  }

  function applySurveyorLocksToDom() {
    if (!JDIH.Auth || !JDIH.Auth.isSurveyor || !JDIH.Auth.isSurveyor()) return;
    document.querySelectorAll('button, input[type="submit"]').forEach(function (el) {
      if (isWriteControlForSurveyor(el)) {
        el.disabled = true;
        el.classList.add('surveyor-locked-btn');
        el.title = 'Dinonaktifkan pada Mode Telusur Surveyor (Read-Only)';
      }
    });
  }

  function mountDataDasarSubmoduleStrip() {
    const pathLower = String(global.location.pathname || '').toLowerCase();
    if (pathLower.indexOf('data-dasar.html') === -1) return;
    if (document.getElementById('ddSubmoduleNavStrip')) return;
    const mainEl = document.querySelector('main');
    if (!mainEl) return;

    const canKeu = JDIH.Auth && JDIH.Auth.hasKeuanganAnggaran && JDIH.Auth.hasKeuanganAnggaran();
    const strip = document.createElement('div');
    strip.id = 'ddSubmoduleNavStrip';
    strip.className = 'dd-submod-strip';
    strip.innerHTML = [
      '<strong style="color:#0f4c5c;font-size:13px;">🏥 Sub-Modul Data Dasar v4.5:</strong>',
      '<a href="./data-dasar.html" class="btn btn-primary btn-xs">📋 Profil, Wilayah, Layanan &amp; Sarpras</a>',
      '<a href="./kinerja-keuangan.html?tab=kinerja" class="btn btn-outline btn-xs">📊 Penilaian Kinerja (PKP, SPM, INM, IMPP, IMPEL, IKM + OCR)</a>',
      (canKeu
        ? '<a href="./kinerja-keuangan.html?tab=keuangan" class="btn btn-accent btn-xs">💰 Keuangan &amp; Anggaran (DPA, Pergeseran, PAK, LRA + OCR)</a>'
        : '')
    ].join('');
    mainEl.insertBefore(strip, mainEl.firstChild);
  }

  function mountGovernanceRoleBannerAndLocks() {
    if (!document.body || !JDIH.Auth || !JDIH.Auth.isLoggedIn || !JDIH.Auth.isLoggedIn()) return;
    const isSurv = JDIH.Auth.isSurveyor && JDIH.Auth.isSurveyor();
    const isTamu = JDIH.Auth.isTamu && JDIH.Auth.isTamu();
    const u = JDIH.Auth.getUser() || {};

    const old = document.getElementById('govRoleHighlightBanner');
    if (old) old.remove();
    if (!isSurv && !isTamu) return;

    const expInfo = u.berlaku_sd ? ' • Masa berlaku akun s.d. <strong>' + JDIH.Utils.escapeHtml(u.berlaku_sd) + '</strong>' : '';
    const banner = document.createElement('div');
    banner.id = 'govRoleHighlightBanner';
    banner.className = 'gov-role-banner ' + (isSurv ? 'is-surveyor' : 'is-tamu');

    if (isSurv) {
      banner.innerHTML =
        '<div>🔎 <strong>MODE TELUSUR SURVEYOR (READ-ONLY)</strong> — Anda masuk sebagai <strong>' + JDIH.Utils.escapeHtml(u.nama_lengkap || 'Surveyor') + '</strong>' + expInfo +
        '. Seluruh menu tata kelola ditampilkan untuk telusur akreditasi; seluruh fungsi ubah/simpan/hapus dinonaktifkan, serta dokumen <strong>Rahasia/Sangat Rahasia</strong> dan data pribadi sensitif (UU PDP) disembunyikan.</div>' +
        '<span class="badge badge-warning" style="white-space:nowrap;">👁️ Hanya Lihat (Telusur)</span>';
    } else {
      banner.innerHTML =
        '<div>👤 <strong>MODE AKUN TAMU (SANDBOX)</strong> — Anda masuk sebagai <strong>' + JDIH.Utils.escapeHtml(u.nama_lengkap || 'Tamu') + '</strong>' + expInfo +
        '. Akses data internal Puskesmas (pegawai, KTP, NIP, kop surat, kinerja &amp; keuangan internal) dikunci sesuai UU PDP; Anda dapat menggunakan katalog publik, referensi klasifikasi surat, serta Generator dalam mode generik.</div>' +
        '<span class="badge badge-draf" style="white-space:nowrap;">🛡️ Mode Tamu</span>';
    }

    document.body.insertBefore(banner, document.body.firstChild);

    const pathLower = String(global.location.pathname || '').toLowerCase();
    if (pathLower.indexOf('kepegawaian.html') !== -1) {
      const mainEl = document.querySelector('main');
      if (mainEl && !document.getElementById('govHrBlockedNotice')) {
        const notice = document.createElement('div');
        notice.id = 'govHrBlockedNotice';
        notice.className = 'detect-status detect-dup';
        notice.style.margin = '16px';
        notice.innerHTML = isSurv
          ? '🔎 <strong>Info Mode Surveyor:</strong> Halaman <em>Kepegawaian Saya</em> khusus untuk unggah berkas pribadi karyawan. Untuk menelusuri DUK, Kompetensi, Absensi, Cuti &amp; Aset Puskesmas, silakan buka <strong><a href="./admin.html">Panel Pengelola → Tab SDM</a></strong>.'
          : '⛔ <strong>Akses Dibatasi (Role Tamu):</strong> Ruang berkas kepegawaian internal hanya tersedia untuk karyawan UPTD Puskesmas Jambesari.';
        mainEl.prepend(notice);
      }
    }

    if (isSurv) {
      applySurveyorLocksToDom();
      if (!surveyorObserver) {
        surveyorObserver = new MutationObserver(function () { applySurveyorLocksToDom(); });
        surveyorObserver.observe(document.body, { childList: true, subtree: true });
      }
      if (!document._surveyorSubmitBlocked) {
        document.addEventListener('submit', function (e) {
          if (!JDIH.Auth.isSurveyor()) return;
          const formId = String((e.target && e.target.id) || '').toLowerCase();
          if (/search|ai|filter|klasai/.test(formId)) return;
          e.preventDefault();
          e.stopPropagation();
          if (JDIH.Utils && JDIH.Utils.showToast) JDIH.Utils.showToast('Mode Telusur Surveyor: Aksi simpan/ubah dinonaktifkan.', 'warning');
        }, true);
        document._surveyorSubmitBlocked = true;
      }
    }
  }

  function onReadyBootstrap() {
    mountGovernanceRoleBannerAndLocks();
    mountDataDasarSubmoduleStrip();
    if (!readEcoAppsCache()) {
      syncEcosystemAppsFromEdge(false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReadyBootstrap);
  } else {
    onReadyBootstrap();
  }

  /* ==========================================================================
   * 5. LACI NAVIGASI "⊞ EKOSISTEM" (SINKRON LINTAS HALAMAN + SUBFOLDER /jdih/)
   * ========================================================================== */

  function getEcosystemApps() {
    const refs = (JDIH.State && JDIH.State.referensi && JDIH.State.referensi.ECOSYSTEM_APP) || [];
    const active = normalizeEcoAppList(refs);
    if (active.length > 0) {
      writeEcoAppsCache(active);
      return active;
    }

    const cached = readEcoAppsCache();
    if (cached && cached.length > 0) return cached;

    const host = 'https://' + 'puskesmasjambesari.github.io';
    return [
      { kode: 'APP_HOME', nama: 'Portal Utama Puskesmas', url: host + '/home/' },
      { kode: 'APP_GEN_SOP', nama: 'Generator SOP AP', url: host + '/jdih/sop/' },
      { kode: 'APP_GEN_REGULASI', nama: 'Generator Regulasi (SK/Pedoman/Panduan)', url: host + '/jdih/regulasi/' },
      { kode: 'APP_GEN_KAK', nama: 'Generator KAP & KAK', url: host + '/jdih/kak/' },
      { kode: 'APP_GEN_PERENCANAAN', nama: 'Generator Perencanaan (TQM/RUK/RPK)', url: host + '/jdih/perencanaan/' },
      { kode: 'APP_GEN_LAPORAN', nama: 'Generator Laporan Kegiatan & Akreditasi', url: host + '/jdih/laporan/' }
    ];
  }

  function mountAppSwitcher(targetActionsEl) {
    if (!targetActionsEl || targetActionsEl.querySelector('#ecoAppSwitcherWrap')) return;
    const U = JDIH.Utils;

    const wrap = document.createElement('div');
    wrap.id = 'ecoAppSwitcherWrap';
    wrap.style.cssText = 'position:relative;display:inline-block;';
    wrap.innerHTML = '<button type="button" class="btn btn-ghost-light btn-sm" id="btnEcoAppSwitcher" title="Pindah cepat ke aplikasi lain dalam 1 ekosistem Puskesmas">⊞ Ekosistem</button>';
    targetActionsEl.insertBefore(wrap, targetActionsEl.firstChild);

    let drawer = document.getElementById('ecoAppDrawerGlobal');
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = 'ecoAppDrawerGlobal';
      drawer.className = 'hidden';
      drawer.style.cssText = 'position:fixed;width:310px;max-width:calc(100vw - 20px);max-height:78vh;overflow-y:auto;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 14px 32px rgba(15,23,42,0.22);z-index:2500;padding:10px;';
      document.body.appendChild(drawer);
    }

    const btn = wrap.querySelector('#btnEcoAppSwitcher');

    function renderDrawerContent() {
      const apps = getEcosystemApps();
      const canKeu = JDIH.Auth && JDIH.Auth.hasKeuanganAnggaran && JDIH.Auth.hasKeuanganAnggaran();
      const isTamu = JDIH.Auth && JDIH.Auth.isTamu && JDIH.Auth.isTamu();

      drawer.innerHTML = [
        '<div style="font-size:12px;font-weight:800;color:#0f4c5c;padding:2px 6px 8px 6px;border-bottom:1px solid #e2e8f0;margin-bottom:7px;display:flex;justify-content:space-between;align-items:center;">',
        '  <span>⊞ Ekosistem Digital (1 Akun SSO)</span>',
        '  <button type="button" id="ecoDrawerCloseX" style="border:none;background:none;font-size:16px;cursor:pointer;color:#64748b;padding:0 4px;">&times;</button>',
        '</div>',
        '<div style="display:flex;flex-direction:column;gap:5px;">',
        '  <a href="./klasifikasi-surat.html" style="display:block;padding:8px 10px;border-radius:8px;text-decoration:none;color:#0f172a;font-size:12.5px;font-weight:700;background:#eff6ff;border:1px solid #bfdbfe;">📑 Klasifikasi Nomor Surat (Permendagri)</a>',
        '  <a href="./data-dasar.html" style="display:block;padding:8px 10px;border-radius:8px;text-decoration:none;color:#0f172a;font-size:12.5px;font-weight:700;background:#f0fdf4;border:1px solid #bbf7d0;">🏥 Data Dasar &amp; Profil Puskesmas</a>',
        (!isTamu
          ? '  <a href="./kinerja-keuangan.html?tab=kinerja" style="display:block;padding:8px 10px;border-radius:8px;text-decoration:none;color:#0f172a;font-size:12.5px;font-weight:700;background:#f0f9ff;border:1px solid #bae6fd;">📊 Data Kinerja (PKP, SPM, INM, IMPP, IMPEL, IKM)</a>'
          : ''),
        (canKeu
          ? '  <a href="./kinerja-keuangan.html?tab=keuangan" style="display:block;padding:8px 10px;border-radius:8px;text-decoration:none;color:#78350f;font-size:12.5px;font-weight:700;background:#fffbeb;border:1px solid #fcd34d;">💰 Keuangan &amp; Anggaran (DPA, Pergeseran, LRA)</a>'
          : ''),
        apps.map(function (a) {
          return '<a href="' + U.escapeHtml(a.url) + '" target="_blank" rel="noopener noreferrer" style="display:block;padding:8px 10px;border-radius:8px;text-decoration:none;color:#334155;font-size:12.5px;font-weight:600;background:#f8fafc;border:1px solid #e2e8f0;">🔗 ' + U.escapeHtml(a.nama) + '</a>';
        }).join(''),
        '</div>'
      ].join('');

      drawer.querySelector('#ecoDrawerCloseX').addEventListener('click', function () { drawer.classList.add('hidden'); });
    }

    function positionAndOpen() {
      renderDrawerContent();

      const rect = btn.getBoundingClientRect();
      const drawerW = Math.min(310, window.innerWidth - 20);
      const topPos = Math.min(window.innerHeight - 120, rect.bottom + 8);
      const leftPos = Math.max(10, Math.min(rect.left, window.innerWidth - drawerW - 10));

      drawer.style.width = drawerW + 'px';
      drawer.style.top = topPos + 'px';
      drawer.style.left = leftPos + 'px';
      drawer.classList.remove('hidden');

      if (!readEcoAppsCache()) {
        syncEcosystemAppsFromEdge(false).then(function (freshApps) {
          if (freshApps && !drawer.classList.contains('hidden')) renderDrawerContent();
        });
      }
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (drawer.classList.contains('hidden')) positionAndOpen();
      else drawer.classList.add('hidden');
    });
    document.addEventListener('click', function (e) {
      if (!wrap.contains(e.target) && !drawer.contains(e.target)) drawer.classList.add('hidden');
    });
    window.addEventListener('resize', function () {
      if (!drawer.classList.contains('hidden')) positionAndOpen();
    });
  }

  /* ==========================================================================
   * 6. VIEWER PDF PRIVAT BER-WATERMARK (+ STEMPEL SURVEYOR) & QR POJOK BAWAH
   * ========================================================================== */

  const privViewerState = {
    pdfDoc: null, streamData: null, meta: null, qrImage: null, zoomMode: '100', rendering: false
  };

  function loadCorsQr(verifyUrl) {
    if (!verifyUrl) return Promise.resolve(null);
    const tryOne = function (url) {
      return new Promise(function (resolve) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        let done = false;
        const fin = function (r) { if (done) return; done = true; clearTimeout(t); resolve(r); };
        const t = setTimeout(function () { fin(null); }, 4500);
        img.onload = function () {
          try {
            const c = document.createElement('canvas');
            c.width = 4; c.height = 4;
            c.getContext('2d').drawImage(img, 0, 0, 4, 4);
            c.toDataURL('image/png');
            fin(img);
          } catch (e) { fin(null); }
        };
        img.onerror = function () { fin(null); };
        img.src = url;
      });
    };
    const primary = JDIH.Utils.buildQrImageUrl(verifyUrl);
    return tryOne(primary).then(function (img1) {
      return img1 || tryOne('https://' + 'quickchart.io/qr?size=200&margin=1&text=' + encodeURIComponent(verifyUrl));
    });
  }

  function paintPrivateWatermarkAndQr(ctx, width, height, meta, qrImg) {
    const user = JDIH.Auth.getUser();
    const isSurv = JDIH.Auth.isSurveyor && JDIH.Auth.isSurveyor();
    const stampTime = new Date().toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const actorStr = user ? (user.nama_lengkap + ' (' + user.username_nip + ')') : 'Internal';
    const stFile = String((meta && meta.status_file) || 'AKTIF').toUpperCase();
    const stVerif = String((meta && meta.status_verifikasi) || '').toUpperCase();
    const labelKat = String((meta && meta.label_kategori) || 'DOKUMEN TERKENDALI').toUpperCase();

    let diagText = '';
    if (stFile === 'INAKTIF') diagText = 'ARSIP INAKTIF — TIDAK BERLAKU';
    else if (stVerif === 'MENUNGGU_VERIFIKASI') diagText = 'MENUNGGU VERIFIKASI ADMIN SDM';
    else if (stVerif === 'PERLU_PERBAIKAN') diagText = 'PERLU PERBAIKAN — BELUM TERVERIFIKASI';
    else if (stVerif === 'PENGAJUAN_HAPUS') diagText = 'DALAM PENGAJUAN HAPUS';
    else if (isSurv) diagText = 'TELUSUR SURVEYOR — ' + String((user && user.nama_lengkap) || 'AKREDITASI').toUpperCase();

    ctx.save();
    if (diagText) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-32 * Math.PI / 180);
      const fontSize = Math.max(18, Math.round(width / 22));
      ctx.font = 'bold ' + fontSize + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isSurv ? 'rgba(15, 76, 92, 0.16)' : 'rgba(185, 28, 28, 0.22)';
      ctx.strokeStyle = isSurv ? 'rgba(15, 76, 92, 0.22)' : 'rgba(185, 28, 28, 0.28)';
      ctx.lineWidth = Math.max(2, Math.round(width / 420));
      const m = ctx.measureText(diagText);
      const px = Math.round(fontSize * 0.65);
      const py = Math.round(fontSize * 0.42);
      ctx.strokeRect(-(m.width / 2) - px, -(fontSize / 2) - py, m.width + px * 2, fontSize + py * 2);
      ctx.fillText(diagText, 0, 0);
      ctx.restore();
      ctx.save();
    }

    const pad = Math.max(10, Math.round(width * 0.016));
    const qrSize = Math.max(48, Math.round(width * 0.095));
    const labelFont = Math.max(7, Math.round(qrSize * 0.145));
    const boxPad = Math.max(4, Math.round(qrSize * 0.08));
    const boxW = qrSize + boxPad * 2;
    const boxH = qrSize + boxPad * 2 + labelFont + 3;
    const boxX = width - boxW - pad;
    const boxY = height - boxH - pad;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = 'rgba(15, 76, 92, 0.6)';
    ctx.lineWidth = Math.max(1, Math.round(width / 700));
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    if (qrImg) {
      ctx.drawImage(qrImg, boxX + boxPad, boxY + boxPad, qrSize, qrSize);
    } else {
      ctx.fillStyle = '#0f4c5c';
      ctx.font = 'bold ' + Math.max(8, Math.round(qrSize * 0.15)) + 'px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VERIFIKASI', boxX + boxW / 2, boxY + boxPad + qrSize * 0.38);
      ctx.fillText(String((meta && meta.doc_id) || '').slice(-8), boxX + boxW / 2, boxY + boxPad + qrSize * 0.65);
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold ' + labelFont + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('CEK STATUS QR', boxX + boxW / 2, boxY + boxH - Math.max(2, Math.round(boxPad * 0.45)));

    const footerPrefix = isSurv ? 'TELUSUR SURVEYOR' : 'SALINAN TERKENDALI';
    const footerText = footerPrefix + ' [' + labelKat + ' • ' + stFile + '] — ' + actorStr + ' | ' + stampTime;
    const fSize = Math.max(9, Math.round(width / 74));
    ctx.font = 'bold ' + fSize + 'px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    const textY = height - pad;
    const maxW = Math.max(120, boxX - pad * 2);
    const measW = Math.min(maxW, ctx.measureText(footerText).width);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillRect(pad - 3, textY - fSize - 2, measW + 6, fSize + 4);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.74)';
    ctx.fillText(footerText, pad, textY, maxW);
    ctx.restore();
  }

  function ensurePrivateViewerModal() {
    let modal = document.getElementById('jdihPrivatePdfModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'jdihPrivatePdfModal';
    modal.className = 'modal-backdrop hidden';
    modal.style.zIndex = '1300';
    modal.innerHTML = [
      '<div class="modal-box modal-xl" style="height:92vh;">',
      '  <div class="modal-header">',
      '    <div><h3 id="pvTitle" style="margin:0;">Pratinjau Dokumen Terkendali</h3><div id="pvSub" style="font-size:11.5px;opacity:0.9;"></div></div>',
      '    <button type="button" class="modal-close" id="pvClose">&times;</button>',
      '  </div>',
      '  <div class="viewer-toolbar">',
      '    <div class="viewer-controls">',
      '      <span style="font-size:12px;color:#cbd5e1;">Zoom:</span>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" data-pv-zoom="fit">Fit</button>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" data-pv-zoom="75">75%</button>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" data-pv-zoom="85">85%</button>',
      '      <button type="button" class="btn btn-accent btn-xs" data-pv-zoom="100">100%</button>',
      '      <span id="pvPageInfo" style="margin-left:8px;font-size:12px;color:#e2e8f0;"></span>',
      '      <span class="viewer-fast-pill" style="margin-left:6px;">🛡️ Watermark + QR Aktif</span>',
      '    </div>',
      '    <div class="viewer-controls">',
      '      <button type="button" class="btn btn-ghost-light btn-sm" id="pvPrintWmBtn">🖨️ Cetak / Save PDF Ber-Watermark &amp; QR</button>',
      '      <button type="button" class="btn btn-accent btn-sm" id="pvDownloadRawBtn">⬇️ Unduh Utuh (Asli)</button>',
      '    </div>',
      '  </div>',
      '  <div class="viewer-stage" id="pvStage"></div>',
      '</div>'
    ].join('');
    document.body.appendChild(modal);

    modal.querySelector('#pvClose').addEventListener('click', function () {
      modal.classList.add('hidden');
      privViewerState.pdfDoc = null;
      privViewerState.streamData = null;
      modal.querySelector('#pvStage').innerHTML = '';
    });

    modal.querySelectorAll('button[data-pv-zoom]').forEach(function (b) {
      b.addEventListener('click', function () {
        privViewerState.zoomMode = b.dataset.pvZoom;
        modal.querySelectorAll('button[data-pv-zoom]').forEach(function (x) {
          x.classList.toggle('btn-accent', x === b);
          x.classList.toggle('btn-ghost-light', x !== b);
        });
        renderPrivatePages();
      });
    });

    modal.querySelector('#pvPrintWmBtn').addEventListener('click', printPrivatePages);
    modal.querySelector('#pvDownloadRawBtn').addEventListener('click', function () {
      if (privViewerState.streamData) downloadOriginalPdf(privViewerState.streamData);
    });
    return modal;
  }

  async function renderPrivatePages() {
    if (!privViewerState.pdfDoc || privViewerState.rendering) return;
    privViewerState.rendering = true;
    const stage = document.getElementById('pvStage');
    stage.innerHTML = '';
    const availW = Math.max(320, stage.clientWidth - 48);
    try {
      for (let i = 1; i <= privViewerState.pdfDoc.numPages; i++) {
        const page = await privViewerState.pdfDoc.getPage(i);
        const baseVp = page.getViewport({ scale: 1.0 });
        const scale = privViewerState.zoomMode === 'fit'
          ? (availW / baseVp.width)
          : (1.25 * (Number(privViewerState.zoomMode || 100) / 100));
        const vp = page.getViewport({ scale: scale });

        const wrap = document.createElement('div');
        wrap.className = 'pdf-page-wrapper';
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        paintPrivateWatermarkAndQr(ctx, canvas.width, canvas.height, privViewerState.meta, privViewerState.qrImage);
        wrap.appendChild(canvas);
        stage.appendChild(wrap);
      }
    } finally {
      privViewerState.rendering = false;
    }
  }

  async function printPrivatePages() {
    if (!privViewerState.pdfDoc) return;
    const U = JDIH.Utils;
    U.setLoading(true, 'Menyiapkan halaman cetak ber-Watermark & QR...');
    try {
      let printRoot = document.getElementById('printAreaRoot');
      if (!printRoot) {
        printRoot = document.createElement('div');
        printRoot.id = 'printAreaRoot';
        document.body.appendChild(printRoot);
      }
      printRoot.innerHTML = '';
      for (let i = 1; i <= privViewerState.pdfDoc.numPages; i++) {
        const page = await privViewerState.pdfDoc.getPage(i);
        const vp = page.getViewport({ scale: 1.8 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        paintPrivateWatermarkAndQr(ctx, canvas.width, canvas.height, privViewerState.meta, privViewerState.qrImage);
        const div = document.createElement('div');
        div.className = 'print-pdf-page';
        const img = document.createElement('img');
        img.src = canvas.toDataURL('image/jpeg', 0.92);
        div.appendChild(img);
        printRoot.appendChild(div);
      }
      U.setLoading(false);
      setTimeout(function () { window.print(); }, 250);
    } catch (err) {
      U.setLoading(false);
      U.showToast('Gagal mencetak dokumen: ' + err.message, 'error');
    }
  }

  function downloadOriginalPdf(streamData) {
    if (!streamData || !streamData.base64) return;
    JDIH.Utils.downloadBase64File(
      streamData.base64,
      streamData.file_name || 'dokumen.pdf',
      streamData.mime_type || 'application/pdf'
    );
    JDIH.Utils.showToast('Mengunduh PDF utuh: ' + (streamData.file_name || 'dokumen.pdf'), 'success');
  }

  async function openPrivatePdfViewer(streamData, meta, autoPrint) {
    const U = JDIH.Utils;
    if (!global.pdfjsLib) { U.showToast('Pustaka PDF.js belum dimuat.', 'error'); return; }

    const modal = ensurePrivateViewerModal();
    const stage = modal.querySelector('#pvStage');
    const docId = String((meta && meta.doc_id) || '');
    const verifyUrl = docId ? U.buildVerifyUrl(JDIH.State.activeYear || new Date().getFullYear(), docId) : '';

    privViewerState.streamData = streamData;
    privViewerState.meta = meta || {};
    privViewerState.zoomMode = '100';

    modal.querySelector('#pvTitle').textContent = (meta && meta.judul_dokumen) || streamData.file_name || 'Dokumen PDF';
    modal.querySelector('#pvSub').textContent =
      ((meta && meta.nomor_dokumen) ? meta.nomor_dokumen + ' • ' : '') +
      (streamData.file_name || 'dokumen.pdf') +
      (streamData.size_kb ? ' (' + U.formatSizeKB(streamData.size_kb) + ')' : '');

    const hideRaw = (meta && meta.allow_original_download === false) || (JDIH.Auth.isSurveyor && JDIH.Auth.isSurveyor());
    modal.querySelector('#pvDownloadRawBtn').classList.toggle('hidden', hideRaw);
    modal.classList.remove('hidden');
    stage.innerHTML = '<div style="color:#ffffff;padding:24px;">⏳ Merender PDF ber-Watermark &amp; QR Code...</div>';

    try {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = JDIH.CONFIG.PDFJS_WORKER_SRC;
      const bytes = U.base64ToUint8Array(streamData.base64);
      const [pdfDoc, qrImg] = await Promise.all([
        global.pdfjsLib.getDocument({ data: bytes }).promise,
        loadCorsQr(verifyUrl)
      ]);
      privViewerState.pdfDoc = pdfDoc;
      privViewerState.qrImage = qrImg;
      modal.querySelector('#pvPageInfo').textContent = pdfDoc.numPages + ' Halaman';
      await renderPrivatePages();
      if (autoPrint) setTimeout(printPrivatePages, 320);
    } catch (err) {
      stage.innerHTML = '<div style="color:#fecaca;padding:24px;">⛔ Gagal merender PDF: ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /* ==========================================================================
   * 7. HELPER WORKER OCR HIBRIDA (ABSENSI, KINERJA & KEUANGAN v4.5)
   * ========================================================================== */

  async function callWorkerPostJson(endpointPath, payload, timeoutMs) {
    const base = getWorkerBaseUrl();
    if (!base) throw new Error('URL Cloudflare Worker belum diisi pada js/config.js.');
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, timeoutMs || 85000);
    try {
      const resp = await fetch(base + endpointPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error((json && json.message) || ('Permintaan Worker gagal (HTTP ' + resp.status + ')'));
      }
      return json;
    } catch (err) {
      if (err.name === 'AbortError') throw new Error('Waktu tunggu Worker habis (>' + Math.round((timeoutMs || 85000) / 1000) + ' detik).');
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  function callVisionOcrAbsensi(payload) {
    return callWorkerPostJson('/ocr-absensi-vision', payload, 85000);
  }

  function callHybridOcrKinerja(payload) {
    return callWorkerPostJson('/ocr-kinerja', payload, 85000);
  }

  function callHybridOcrKeuangan(payload) {
    return callWorkerPostJson('/ocr-keuangan', payload, 85000);
  }

  JDIH.Ecosystem = {
    readSsoSession: readSsoSession,
    writeSsoSession: writeSsoSession,
    clearSsoSession: clearSsoSession,
    getEcosystemApps: getEcosystemApps,
    syncEcosystemAppsFromEdge: syncEcosystemAppsFromEdge,
    clearEcoAppsCache: clearEcoAppsCache,
    mountAppSwitcher: mountAppSwitcher,
    openPrivatePdfViewer: openPrivatePdfViewer,
    downloadOriginalPdf: downloadOriginalPdf,
    callVisionOcrAbsensi: callVisionOcrAbsensi,
    callHybridOcrKinerja: callHybridOcrKinerja,
    callHybridOcrKeuangan: callHybridOcrKeuangan,
    callSWR: callSWR,
    clearL1Caches: clearL1Caches,
    fetchPublicDataDasarEdge: fetchPublicDataDasarEdge,
    fetchPublicKlasifikasiEdge: fetchPublicKlasifikasiEdge,
    purgeWorkerEdgeCacheSilent: purgeWorkerEdgeCacheSilent,
    mountGovernanceRoleBannerAndLocks: mountGovernanceRoleBannerAndLocks,
    mountDataDasarSubmoduleStrip: mountDataDasarSubmoduleStrip
  };
})(window);
