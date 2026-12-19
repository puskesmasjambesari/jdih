/**
 * ============================================================================
 * FILE: js/generator-bridge.js (Versi Utuh v4.6.5 — Auto-Refresh Slot #13 Matriks)
 * Perbaikan v4.6.5:
 *   1. Kunci cache baru PKM_SMARTTOOLS_L2_V465 (otomatis buang cache 12-modul lama)
 *   2. Auto-retry ?fresh=1 otomatis bila Slot #13 (Matriks 20 Kelompok) belum ada
 *   3. Deteksi kolom Matriks tahan BOM/huruf besar-kecil + helper refreshSmartTools()
 * ============================================================================
 */

(function (global) {
  'use strict';

  const SSO_KEY = 'PKM_ECOSYSTEM_SESSION';
  const CTX_CACHE_PREFIX = 'PKM_GEN_CTX_V46::';
  const ST_CACHE_KEY = 'PKM_SMARTTOOLS_L2_V465';
  const ST_OLD_CACHE_KEY = 'PKM_SMARTTOOLS_L2_V46';
  const KLAS_CACHE_KEY = 'PKM_KLAS_SURAT_L2_V465';
  const CTX_TTL_MS = 300000;
  const REF_TTL_MS = 1800000;

  const DETECTED_JDIH_BASE = (function () {
    try {
      const src = (document.currentScript && document.currentScript.src) || '';
      if (src) return src.replace(/\/js\/generator-bridge\.js(?:\?.*)?$/i, '/');
    } catch (e) {}
    return '/jdih/';
  })();

  const bridgeState = {
    initialized: false,
    jdihBase: DETECTED_JDIH_BASE,
    options: {},
    session: null,
    context: null,
    smarttoolsRaw: null,
    smarttoolsIdx: null,
    klasifikasi: null
  };

  function resolveGasApiUrl(opts, cfg) {
    const c = cfg || {};
    const directCandidates = [
      opts && opts.apiUrl, c.GAS_API_URL, c.API_URL, c.GAS_URL,
      c.WEB_APP_URL, c.GAS_WEB_APP_URL, c.GAS_EXEC_URL,
      c.API_ENDPOINT, c.BACKEND_URL, c.SCRIPT_URL
    ];
    for (let i = 0; i < directCandidates.length; i++) {
      const v = String(directCandidates[i] || '').trim();
      if (/^https?:\/\//i.test(v) && v.indexOf('PASTE_') === -1) return v;
    }
    const keys = Object.keys(c);
    for (let j = 0; j < keys.length; j++) {
      const val = c[keys[j]];
      if (typeof val === 'string' && /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(val.trim())) {
        return val.trim();
      }
    }
    return '';
  }

  function resolveWorkerUrl(opts, cfg) {
    const c = cfg || {};
    const candidates = [opts && opts.workerUrl, c.AI_WORKER_URL, c.WORKER_URL, c.EDGE_WORKER_URL];
    for (let i = 0; i < candidates.length; i++) {
      const v = String(candidates[i] || '').trim().replace(/\/+$/, '');
      if (/^https?:\/\//i.test(v) && v.indexOf('PASTE_') === -1) return v;
    }
    return '';
  }

  function getConfig(opts) {
    const cfg = (global.JDIH && global.JDIH.CONFIG) || {};
    const base = String((opts && opts.jdihBase) || DETECTED_JDIH_BASE).replace(/\/+$/, '') + '/';
    return {
      jdihBase: base,
      apiUrl: resolveGasApiUrl(opts, cfg),
      workerUrl: resolveWorkerUrl(opts, cfg),
      portalUrl: String((opts && opts.portalUrl) || (base + 'portal.html')).trim(),
      jdihIndexUrl: String((opts && opts.jdihIndexUrl) || (base + 'index.html')).trim(),
      klasUrl: String((opts && opts.klasUrl) || (base + 'klasifikasi-surat.html')).trim(),
      adminUrl: String((opts && opts.adminUrl) || (base + 'admin.html')).trim(),
      appCode: String((opts && opts.appCode) || 'generic').toLowerCase().trim(),
      appName: String((opts && opts.appName) || document.title || 'Generator Dokumen Puskesmas').trim(),
      mountRibbon: !opts || opts.mountRibbon !== false,
      requireLogin: !opts || opts.requireLogin !== false,
      loadSmartTools: !opts || opts.loadSmartTools !== false,
      loadKlasifikasi: !opts || opts.loadKlasifikasi !== false
    };
  }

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

  function escHtml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function matchBabExact(text, babFilter) {
    const f = String(babFilter || '').trim().toLowerCase();
    if (!f || f === 'all') return true;
    const escaped = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('\\b' + escaped + '(?![ivx])', 'i').test(String(text || ''));
  }

  function unlockFailClosedPage() {
    const lockStyle = document.getElementById('pkmFailClosedStyle');
    if (lockStyle) lockStyle.remove();
    const curtain = document.getElementById('pkmAuthCheckCurtain');
    if (curtain) curtain.remove();
    const gate = document.getElementById('pkmGenLoginGate');
    if (gate) gate.remove();
    global.__PKM_AUTH_RESOLVED = true;
  }

  async function postGas(apiUrl, action, token, payload) {
    if (!apiUrl) {
      const err = new Error('URL Web App GAS belum ditemukan di /jdih/js/config.js.');
      err.isConfigError = true;
      throw err;
    }
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({ action: action, token: token || '', payload: payload || {} })
    });
    const json = await resp.json();
    if (!json || !json.ok) {
      const err = new Error((json && json.message) || ('Gagal memanggil ' + action));
      err.status = Number((json && json.code) || resp.status || 500);
      throw err;
    }
    return json.data;
  }

  function isRealAuthError(err) {
    if (!err || err.isConfigError) return false;
    if (err.status === 401 || err.status === 403) return true;
    return /(sesi|token|unauthorized|expired|kedaluwarsa|berakhir|tidak valid|login ulang|autentikasi)/.test(String(err.message || '').toLowerCase());
  }

  async function fetchEdgeOrGas(cfg, edgePath, gasAction, cacheKey, forceFresh) {
    if (!forceFresh) {
      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const entry = JSON.parse(raw);
          if (entry && entry.ts && (Date.now() - Number(entry.ts)) < REF_TTL_MS && entry.data) {
            return entry.data;
          }
        }
      } catch (e) {}
    }

    let data = null;
    if (cfg.workerUrl) {
      try {
        const resp = await fetch(cfg.workerUrl + edgePath + (forceFresh ? '?fresh=1' : ''), { method: 'GET' });
        const j = await resp.json();
        if (resp.ok && j && j.ok && j.data) data = j.data;
      } catch (e) {}
    }

    if (!data && cfg.apiUrl) {
      const sep = cfg.apiUrl.indexOf('?') === -1 ? '?' : '&';
      const resp = await fetch(cfg.apiUrl + sep + 'action=' + encodeURIComponent(gasAction) + (forceFresh ? '&fresh=1' : ''), { method: 'GET', redirect: 'follow' });
      const j = await resp.json();
      if (j && j.ok && j.data) data = j.data;
    }

    if (data) {
      try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: data })); } catch (e) {}
    }
    return data;
  }

  /* ==========================================================================
   * 2. GERBANG LOGIN WAJIB (FAIL-CLOSED) & PITA STATUS EKOSISTEM + LOGOUT
   * ========================================================================== */

  function renderLoginGate(cfg, reasonMsg, showRetryBtn) {
    global.__PKM_AUTH_RESOLVED = true;
    const curtain = document.getElementById('pkmAuthCheckCurtain');
    if (curtain) curtain.remove();
    const old = document.getElementById('pkmGenLoginGate');
    if (old) old.remove();

    if (!document.getElementById('pkmFailClosedStyle')) {
      const st = document.createElement('style');
      st.id = 'pkmFailClosedStyle';
      st.textContent = 'body > :not(#pkmGenLoginGate) { display: none !important; }';
      document.head.appendChild(st);
    }

    const redirectBack = encodeURIComponent(global.location.href);
    const loginHref = cfg.portalUrl + (cfg.portalUrl.indexOf('?') === -1 ? '?' : '&') + 'redirect=' + redirectBack;

    const gate = document.createElement('div');
    gate.id = 'pkmGenLoginGate';
    gate.style.cssText = 'position:fixed;inset:0;z-index:99999;background:linear-gradient(135deg,#0a2430 0%,#0f4c5c 100%);display:flex;align-items:center;justify-content:center;padding:18px;font-family:Inter,-apple-system,Segoe UI,sans-serif;';
    gate.innerHTML = [
      '<div style="background:#ffffff;max-width:460px;width:100%;border-radius:16px;padding:28px 24px;box-shadow:0 24px 48px rgba(0,0,0,0.35);text-align:center;">',
      '  <div style="font-size:40px;margin-bottom:8px;">🔐</div>',
      '  <h2 style="margin:0 0 8px 0;font-size:19px;color:#0f4c5c;">Login Ekosistem Diperlukan</h2>',
      '  <p style="margin:0 0 16px 0;font-size:13.5px;color:#475569;line-height:1.55;">' + escHtml(reasonMsg || ('Untuk menggunakan ' + cfg.appName + ', silakan masuk terlebih dahulu melalui Portal SSO UPTD Puskesmas Jambesari (karyawan, surveyor, atau akun tamu).')) + '</p>',
      '  <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">',
      (showRetryBtn ? '    <button type="button" id="pkmGateRetryBtn" style="display:inline-flex;align-items:center;gap:6px;padding:10px 16px;background:#f59e0b;color:#0f172a;border:none;border-radius:9px;font-weight:700;font-size:13.5px;cursor:pointer;">🔄 Coba Muat Ulang</button>' : ''),
      '    <a href="' + escHtml(loginHref) + '" style="display:inline-flex;align-items:center;gap:6px;padding:10px 18px;background:#0f4c5c;color:#ffffff;text-decoration:none;border-radius:9px;font-weight:700;font-size:13.5px;">🔑 Masuk via Portal SSO</a>',
      '    <a href="' + escHtml(cfg.jdihIndexUrl) + '" style="display:inline-flex;align-items:center;gap:6px;padding:10px 16px;background:#f1f5f9;color:#1e293b;text-decoration:none;border-radius:9px;font-weight:700;font-size:13.5px;border:1px solid #cbd5e1;">📚 Katalog JDIH Publik</a>',
      '  </div>',
      '</div>'
    ].join('');
    document.body.appendChild(gate);

    const retryBtn = gate.querySelector('#pkmGateRetryBtn');
    if (retryBtn) retryBtn.addEventListener('click', function () { global.location.reload(); });
  }

  function mountStatusRibbon(cfg, ctx) {
    if (!cfg.mountRibbon || !document.body || !ctx) return;
    const old = document.getElementById('pkmGenEcoRibbon');
    if (old) old.remove();

    const mode = ctx.mode || 'INTERNAL_FULL';
    const isTamu = mode === 'TAMU_SANDBOX';
    const isSurv = mode === 'SURVEYOR_PREVIEW';
    const bg = isTamu ? '#e0f2fe' : (isSurv ? '#fef3c7' : '#ecfdf5');
    const border = isTamu ? '#0284c7' : (isSurv ? '#d97706' : '#16a34a');
    const color = isTamu ? '#0c4a6e' : (isSurv ? '#78350f' : '#14532d');
    const badge = isTamu ? '🛡️ MODE TAMU (SANDBOX)' : (isSurv ? '🔎 MODE SURVEYOR (PREVIEW)' : '✅ SSO AKTIF');
    const u = ctx.user || {};
    const kop = ctx.kop || {};

    const bar = document.createElement('div');
    bar.id = 'pkmGenEcoRibbon';
    bar.className = 'no-print';
    bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:7px 14px;background:' + bg + ';color:' + color + ';border-bottom:2px solid ' + border + ';font-family:Inter,-apple-system,Segoe UI,sans-serif;font-size:12px;line-height:1.4;z-index:9000;position:relative;';
    bar.innerHTML = [
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">',
      '  <strong style="padding:2px 8px;border-radius:999px;background:rgba(255,255,255,0.78);border:1px solid ' + border + ';">' + badge + '</strong>',
      '  <span><strong>' + escHtml(u.nama_lengkap || 'Pengguna') + '</strong> (' + escHtml(u.role || '') + ')</span>',
      '  <span>• Tahun: <strong>' + escHtml(ctx.tahun_aktif) + '</strong></span>',
      (!isTamu ? '  <span>• Kode Surat: <strong>' + escHtml(kop.kode_instansi_surat || '430.9.3.15') + '</strong></span>' : '  <span>• <em>Mode Sandbox tanpa data internal</em></span>'),
      '</div>',
      '<div id="pkmGenRibbonActions" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">',
      '  <a href="' + escHtml(cfg.klasUrl) + '" target="_blank" style="color:' + color + ';font-weight:700;text-decoration:none;padding:4px 9px;border-radius:7px;background:rgba(255,255,255,0.75);border:1px solid rgba(0,0,0,0.14);">📑 Kode Surat</a>',
      '  <a href="' + escHtml(cfg.portalUrl) + '" style="color:' + color + ';font-weight:700;text-decoration:none;padding:4px 9px;border-radius:7px;background:rgba(255,255,255,0.75);border:1px solid rgba(0,0,0,0.14);">🏠 Portal SSO</a>',
      '  <button type="button" id="btnPkmGenLogout" style="color:#991b1b;font-weight:700;padding:4px 9px;border-radius:7px;background:#fee2e2;border:1px solid #fca5a5;cursor:pointer;font-size:12px;">🚪 Keluar</button>',
      '</div>'
    ].join('');

    document.body.insertBefore(bar, document.body.firstChild);
    const outBtn = bar.querySelector('#btnPkmGenLogout');
    if (outBtn) outBtn.addEventListener('click', logout);

    if (!document.getElementById('pkmGenPrintHideStyle')) {
      const st = document.createElement('style');
      st.id = 'pkmGenPrintHideStyle';
      st.textContent = '@media print { #pkmGenEcoRibbon, #pkmStPickerModal, #pkmGaDrawerBackdrop, #pkmGaDrawer, #pkmAuthCheckCurtain { display: none !important; } }';
      document.head.appendChild(st);
    }
  }

  /* ==========================================================================
   * 3. MESIN RELATIONAL JOIN 13 FILE CSV SMARTTOOLS (SLOT #01-#12 + #13 MATRIKS)
   * ========================================================================== */

  function cleanRowKeys(rawObj) {
    const out = {};
    if (!rawObj || typeof rawObj !== 'object') return out;
    Object.keys(rawObj).forEach(function (k) {
      const cleanK = String(k).replace(/^\uFEFF/, '').replace(/^"+|"+$/g, '').trim();
      out[cleanK] = rawObj[k];
    });
    return out;
  }

  function buildSmartToolsRelationalIndex(rawIndex) {
    const idx = {
      totalModules: 0,
      masterList: [],
      byKatalog: {},
      mappingByKatalog: {},
      klasterByRef: {},
      klasterByKatalog: {},
      babByRef: {},
      babByKatalog: {},
      matriksDokumenList: [],
      matriksByKode: {},
      modulesBySlot: {}
    };
    if (!rawIndex || !Array.isArray(rawIndex.modules)) return idx;
    idx.totalModules = rawIndex.modules.length;

    rawIndex.modules.forEach(function (mod) {
      const slotNo = Number(mod.slot_no || 0);
      idx.modulesBySlot[slotNo] = mod;
      const fname = String(mod.nama_file || '').toLowerCase();
      const katMod = String(mod.kategori || '').toUpperCase();
      const rows = Array.isArray(mod.rows) ? mod.rows.map(cleanRowKeys) : [];
      const firstRow = rows[0] || {};
      const isMatriks = slotNo === 13 ||
        katMod === 'MATRIKS_DOKUMEN_AKREDITASI' ||
        /matriks|sdca|pdca/.test(fname) ||
        firstRow.SDCA_Regulasi_Internal_SK !== undefined ||
        firstRow.SDCA_SOP_dan_Daftar_Tilik !== undefined ||
        firstRow.Kelompok_Klaster_ILP !== undefined;

      if (isMatriks) {
        rows.forEach(function (r) {
          const kodeVal = String(r.Kode || r.kode || '').trim();
          if (!kodeVal) return;
          const normRow = Object.assign({}, r, { Kode: kodeVal });
          idx.matriksDokumenList.push(normRow);
          idx.matriksByKode[kodeVal] = normRow;
        });
      } else if (fname.indexOf('00-master') !== -1 || slotNo === 1) {
        rows.forEach(function (r) {
          if (!r.id_katalog) return;
          idx.masterList.push(r);
          idx.byKatalog[String(r.id_katalog).toUpperCase()] = r;
        });
      } else if (fname.indexOf('01-mapping') !== -1 || slotNo === 2) {
        rows.forEach(function (r) {
          if (!r.id_katalog) return;
          idx.mappingByKatalog[String(r.id_katalog).toUpperCase()] = r;
        });
      } else if (/^k[1-5]-/.test(fname) || (slotNo >= 3 && slotNo <= 7)) {
        rows.forEach(function (r) {
          if (r.id_klaster_ref) idx.klasterByRef[String(r.id_klaster_ref).toUpperCase()] = r;
          if (r.id_katalog) idx.klasterByKatalog[String(r.id_katalog).toUpperCase()] = r;
        });
      } else if (/^b[1-5]-/.test(fname) || (slotNo >= 8 && slotNo <= 12)) {
        rows.forEach(function (r) {
          if (r.id_bab_ref) idx.babByRef[String(r.id_bab_ref).toUpperCase()] = r;
          if (r.id_katalog) idx.babByKatalog[String(r.id_katalog).toUpperCase()] = r;
        });
      }
    });

    return idx;
  }

  function resolveKatalog(idKatalog) {
    const idx = bridgeState.smarttoolsIdx;
    if (!idx || !idKatalog) return null;
    const key = String(idKatalog).toUpperCase().trim();
    const master = idx.byKatalog[key] || null;
    if (!master) return null;
    const mapping = idx.mappingByKatalog[key] || null;
    const klaster = (master.id_klaster_ref && idx.klasterByRef[String(master.id_klaster_ref).toUpperCase()]) || idx.klasterByKatalog[key] || null;
    const bab = (master.id_bab_ref && idx.babByRef[String(master.id_bab_ref).toUpperCase()]) || idx.babByKatalog[key] || null;
    return { id_katalog: key, master: master, mapping: mapping, klaster: klaster, bab: bab };
  }

  function searchSmartTools(filter) {
    const idx = bridgeState.smarttoolsIdx;
    if (!idx || !idx.masterList.length) return [];
    const f = filter || {};
    const q = String(f.query || '').trim().toLowerCase();
    const qTerms = q ? q.split(/\s+/).filter(Boolean) : [];
    const fKlaster = String(f.klaster || '').toLowerCase().trim();
    const fBab = String(f.bab || '').toLowerCase().trim();
    const fTool = String(f.toolId || '').toUpperCase().trim();
    const fMode = String(f.mode || '').toLowerCase().trim();
    const limit = Number(f.limit || 63);

    const out = [];
    for (let i = 0; i < idx.masterList.length; i++) {
      const m = idx.masterList[i];
      if (fKlaster && fKlaster !== 'all' && String(m.klaster_ilp || '').toLowerCase() !== fKlaster) continue;
      if (fBab && fBab !== 'all' && !matchBabExact(m.bab, fBab)) continue;
      if (fMode && fMode !== 'all' && String(m.mode_laporan || '').toLowerCase() !== fMode) continue;
      if (fTool && fTool !== 'ALL') {
        const t1 = String(m.id_tool_utama || '').toUpperCase();
        const t2 = String(m.id_tool_pendukung || '').toUpperCase();
        if (t1.indexOf(fTool) === -1 && t2.indexOf(fTool) === -1) continue;
      }
      if (qTerms.length > 0) {
        const hay = [m.id_katalog, m.nama_laporan, m.bab, m.ep_kode, m.label_klaster, m.unit_tim, m.id_tool_utama, m.regulasi_inti, m.kata_kunci_cari].join(' ').toLowerCase();
        let ok = true;
        for (let j = 0; j < qTerms.length; j++) { if (hay.indexOf(qTerms[j]) === -1) { ok = false; break; } }
        if (!ok) continue;
      }
      out.push(m);
      if (out.length >= limit) break;
    }
    return out;
  }

  function searchMatriksDokumen(filter) {
    const idx = bridgeState.smarttoolsIdx;
    if (!idx || !Array.isArray(idx.matriksDokumenList) || !idx.matriksDokumenList.length) return [];
    const f = filter || {};
    const fKlaster = String(f.klaster || 'all').toLowerCase().trim();
    const fBab = String(f.bab || 'all').toLowerCase().trim();
    const q = String(f.query || '').trim().toLowerCase();
    const qTerms = q ? q.split(/\s+/).filter(Boolean) : [];

    return idx.matriksDokumenList.filter(function (row) {
      const klTxt = String(row.Kelompok_Klaster_ILP || '').toLowerCase();
      if (fKlaster && fKlaster !== 'all') {
        if (fKlaster === 'klaster1_manajemen' && !(klTxt.indexOf('klaster 1') !== -1 && klTxt.indexOf('sub-klaster mutu') === -1)) return false;
        else if (fKlaster === 'klaster1_mutu' && klTxt.indexOf('sub-klaster mutu') === -1) return false;
        else if (fKlaster === 'klaster2' && klTxt.indexOf('klaster 2') === -1) return false;
        else if (fKlaster === 'klaster3' && klTxt.indexOf('klaster 3') === -1) return false;
        else if (fKlaster === 'klaster4' && klTxt.indexOf('klaster 4') === -1) return false;
        else if (fKlaster === 'lintas' && klTxt.indexOf('lintas klaster') === -1) return false;
      }
      if (fBab && fBab !== 'all' && !matchBabExact(row.Cakupan_Bab_Akreditasi, fBab)) return false;
      if (qTerms.length > 0) {
        const hay = Object.keys(row).map(function (k) { return row[k]; }).join(' ').toLowerCase();
        for (let j = 0; j < qTerms.length; j++) {
          if (hay.indexOf(qTerms[j]) === -1) return false;
        }
      }
      return true;
    });
  }

  function buildCompactAiContext(idKatalog, extraOpts) {
    const o = extraOpts || {};
    const ctx = bridgeState.context || {};
    const isTamu = ctx.mode === 'TAMU_SANDBOX';
    const joined = idKatalog ? resolveKatalog(idKatalog) : null;

    const pack = {
      mode: ctx.mode || 'TAMU_SANDBOX',
      tahun_aktif: ctx.tahun_aktif || new Date().getFullYear(),
      instansi: ctx.kop ? {
        nama_puskesmas: ctx.kop.nama_puskesmas,
        kabupaten: ctx.kop.pemerintah_daerah,
        kode_surat: ctx.kop.kode_instansi_surat,
        kepala: isTamu ? '' : (ctx.kop.kepala_nama || '')
      } : null
    };

    if (joined) {
      const m = joined.master || {}, mp = joined.mapping || {}, k = joined.klaster || {}, b = joined.bab || {};
      pack.smarttools_ref = {
        id_katalog: m.id_katalog, nama_laporan: m.nama_laporan, klaster: m.label_klaster, unit_tim: m.unit_tim,
        bab_ep: m.bab + ' — ' + m.ep_kode + ' (' + m.kode_rdows + ')', tool_utama: m.id_tool_utama,
        regulasi_inti: b.regulasi_lengkap || m.regulasi_inti || '', pokok_pikiran: b.pokok_pikiran_kunci || '',
        bukti_d_wajib: b.bukti_d_wajib || '', jebakan_surveior: b.jebakan_surveior || '',
        standar_operasional: k.standar_ideal_operasional || '', tahapan_ideal: k.tahapan_pelaksanaan_ideal || '',
        tabel_utama: k.tabel_utama_judul ? (k.tabel_utama_judul + ': [' + k.tabel_utama_kolom + ']') : '',
        cara_hitung: k.cara_isi_dan_hitung || '', lintas_program: mp.klaster_pendukung_lp || '',
        lintas_sektor: mp.mitra_lintas_sektor_ls || '', bab_ep_terkait: mp.bab_ep_pendukung || ''
      };
    }

    if (o.matriksKode && bridgeState.smarttoolsIdx && bridgeState.smarttoolsIdx.matriksByKode[String(o.matriksKode)]) {
      pack.matriks_dokumen_sdca_pdca = bridgeState.smarttoolsIdx.matriksByKode[String(o.matriksKode)];
    }

    if (!isTamu && o.includeJdihLimit && Array.isArray(ctx.jdih_docs_ringkas)) {
      const lim = Math.min(20, Number(o.includeJdihLimit));
      const epFilter = joined && joined.master ? String(joined.master.kriteria || '').toLowerCase() : '';
      let docs = ctx.jdih_docs_ringkas;
      if (epFilter) {
        const matched = docs.filter(function (d) { return String(d.ep || '').toLowerCase().indexOf(epFilter) !== -1; });
        if (matched.length > 0) docs = matched;
      }
      pack.jdih_terkait = docs.slice(0, lim).map(function (d) { return d.jenis + ' ' + d.nomor + ' — ' + d.judul; });
    }

    if (!isTamu && o.includeKinerjaMerah && ctx.kinerja_ringkas && Array.isArray(ctx.kinerja_ringkas.indikator_merah)) {
      pack.indikator_kinerja_belum_tercapai = ctx.kinerja_ringkas.indikator_merah.slice(0, 15);
    }

    if (!isTamu && o.includeKeuangan && ctx.keuangan_ringkas) {
      pack.ringkasan_anggaran_aktif = ctx.keuangan_ringkas.summary;
    }

    return pack;
  }

  function formatNomorSurat(kodeKlas, noUrut, tahun) {
    const kop = (bridgeState.context && bridgeState.context.kop) || {};
    const fmt = kop.format_nomor_default || '{KODE_KLAS}/{NO_URUT}/{KODE_INSTANSI}/{TAHUN}';
    return fmt
      .replace(/\{KODE_KLAS\}/g, String(kodeKlas || '400.7.10'))
      .replace(/\{NO_URUT\}/g, String(noUrut || '001'))
      .replace(/\{KODE_INSTANSI\}/g, String(kop.kode_instansi_surat || '430.9.3.15'))
      .replace(/\{TAHUN\}/g, String(tahun || (bridgeState.context && bridgeState.context.tahun_aktif) || new Date().getFullYear()));
  }

  function populateKopFields(fieldMap, overwriteExisting) {
    const ctx = bridgeState.context;
    if (!ctx || !ctx.kop || !fieldMap) return;
    if (ctx.mode === 'TAMU_SANDBOX' && !overwriteExisting) return;
    const kop = ctx.kop;
    const mapKeys = {
      pemda: kop.pemerintah_daerah, dinas: kop.dinas_induk, namaPkm: kop.nama_puskesmas,
      alamat: kop.alamat_kantor, kecamatanKab: kop.kecamatan_kab, kodePos: kop.kode_pos,
      telepon: kop.telepon, email: kop.email_resmi, website: kop.website_resmi,
      kodeSurat: kop.kode_instansi_surat, kepalaJabatan: kop.kepala_jabatan,
      kepalaNama: kop.kepala_nama, kepalaNip: kop.kepala_nip, kepalaPangkat: kop.kepala_pangkat,
      kasubagNama: kop.kasubag_tu_nama, kasubagNip: kop.kasubag_tu_nip
    };
    Object.keys(fieldMap).forEach(function (k) {
      const sel = fieldMap[k], val = mapKeys[k];
      if (!sel || val === undefined || val === null) return;
      const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
      if (el && (overwriteExisting || !String(el.value || '').trim())) {
        el.value = String(val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }

  function populatePegawaiDatalist(datalistId) {
    const dl = document.getElementById(datalistId);
    const list = (bridgeState.context && bridgeState.context.pegawai) || [];
    if (!dl) return;
    dl.innerHTML = list.map(function (p) {
      return '<option value="' + escHtml(p.nama_lengkap) + '">' + escHtml((p.jabatan || '') + (p.nip ? ' • NIP ' + p.nip : '')) + '</option>';
    }).join('');
  }

  function openSmartToolsPickerModal(onPick) {
    const idx = bridgeState.smarttoolsIdx;
    if (!idx || !idx.masterList.length) {
      alert('Indeks CSV SmartTools belum dimuat atau belum diunggah di Panel Pengelola -> Pengaturan.');
      return;
    }
    let modal = document.getElementById('pkmStPickerModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pkmStPickerModal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Inter,-apple-system,Segoe UI,sans-serif;';
      document.body.appendChild(modal);
    }

    modal.innerHTML = [
      '<div style="background:#ffffff;max-width:920px;width:100%;max-height:88vh;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 22px 46px rgba(0,0,0,0.28);">',
      '  <div style="background:#0f4c5c;color:#ffffff;padding:13px 18px;display:flex;justify-content:space-between;align-items:center;">',
      '    <strong style="font-size:15px;">🧩 Pilih Katalog SmartTools ILP × Akreditasi (63 Acuan Terpadu)</strong>',
      '    <button type="button" id="stPkClose" style="background:none;border:none;color:#ffffff;font-size:22px;cursor:pointer;">&times;</button>',
      '  </div>',
      '  <div style="padding:12px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;">',
      '    <input type="text" id="stPkQ" placeholder="Cari judul, EP (1.1.1), SmartTool (HVA, ICRA, INM)..." style="padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;">',
      '    <select id="stPkKl" style="padding:8px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;"><option value="all">Semua Klaster ILP</option><option value="klaster1">Klaster 1</option><option value="klaster2">Klaster 2</option><option value="klaster3">Klaster 3</option><option value="klaster4">Klaster 4</option><option value="lintas">Lintas Klaster</option></select>',
      '    <select id="stPkBab" style="padding:8px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;"><option value="all">Semua Bab (I–V)</option><option value="bab i">Bab I</option><option value="bab ii">Bab II</option><option value="bab iii">Bab III</option><option value="bab iv">Bab IV</option><option value="bab v">Bab V</option></select>',
      '  </div>',
      '  <div id="stPkList" style="padding:12px 16px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:8px;"></div>',
      '</div>'
    ].join('');

    const closeModal = function () { modal.style.display = 'none'; };
    modal.style.display = 'flex';
    modal.querySelector('#stPkClose').addEventListener('click', closeModal);

    function paint() {
      const list = searchSmartTools({ query: modal.querySelector('#stPkQ').value, klaster: modal.querySelector('#stPkKl').value, bab: modal.querySelector('#stPkBab').value });
      const box = modal.querySelector('#stPkList');
      if (!list.length) { box.innerHTML = '<div style="text-align:center;padding:24px;color:#64748b;">Tidak ada katalog yang cocok.</div>'; return; }
      box.innerHTML = list.map(function (m) {
        return '<div style="border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:10px;background:#ffffff;">' +
          '<div><div style="font-size:11.5px;color:#0f4c5c;font-weight:800;"><code>' + escHtml(m.id_katalog) + '</code> • ' + escHtml(m.bab) + ' (' + escHtml(m.ep_kode) + ') • ' + escHtml(m.label_klaster) + '</div>' +
          '<div style="font-size:13.5px;font-weight:700;color:#0f172a;margin:2px 0;">' + escHtml(m.nama_laporan) + '</div>' +
          '<div style="font-size:11.5px;color:#64748b;">Tool: <code>' + escHtml(m.id_tool_utama) + '</code> • RDOWS: ' + escHtml(m.kode_rdows) + '</div></div>' +
          '<button type="button" data-st-pick="' + escHtml(m.id_katalog) + '" style="padding:7px 12px;background:#0f4c5c;color:#ffffff;border:none;border-radius:8px;font-weight:700;font-size:12px;cursor:pointer;white-space:nowrap;">✅ Pilih</button></div>';
      }).join('');
      box.querySelectorAll('button[data-st-pick]').forEach(function (b) {
        b.addEventListener('click', function () {
          const joined = resolveKatalog(b.dataset.stPick);
          closeModal();
          if (typeof onPick === 'function') onPick(joined);
        });
      });
    }

    modal.querySelector('#stPkQ').addEventListener('input', paint);
    modal.querySelector('#stPkKl').addEventListener('change', paint);
    modal.querySelector('#stPkBab').addEventListener('change', paint);
    paint();
  }

  async function refreshSmartTools() {
    const cfg = getConfig(bridgeState.options);
    try { localStorage.removeItem(ST_CACHE_KEY); localStorage.removeItem(ST_OLD_CACHE_KEY); } catch (e) {}
    const freshSt = await fetchEdgeOrGas(cfg, '/public-smarttools-index', 'get_public_smarttools_index', ST_CACHE_KEY, true);
    if (freshSt) {
      bridgeState.smarttoolsRaw = freshSt;
      bridgeState.smarttoolsIdx = buildSmartToolsRelationalIndex(freshSt);
    }
    return bridgeState.smarttoolsIdx;
  }

  async function init(options) {
    try { localStorage.removeItem(ST_OLD_CACHE_KEY); } catch (e) {}
    const cfg = getConfig(options);
    bridgeState.options = cfg;
    const sess = readSsoSession();
    bridgeState.session = sess;

    if (cfg.requireLogin && (!sess || !sess.token)) {
      renderLoginGate(cfg, '', false);
      return { authenticated: false, context: null, smarttools: null, klasifikasi: null };
    }

    let ctxData = null;
    const uid = (sess && sess.user && sess.user.user_id) || 'ANON';
    const ctxKey = CTX_CACHE_PREFIX + uid;
    if (!(options && options.forceFresh)) {
      try {
        const raw = sessionStorage.getItem(ctxKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.ts && (Date.now() - Number(parsed.ts)) < CTX_TTL_MS && parsed.data) ctxData = parsed.data;
        }
      } catch (e) {}
    }

    if (!ctxData && sess && sess.token) {
      try {
        ctxData = await postGas(cfg.apiUrl, 'get_generator_bootstrap', sess.token, {});
        try { sessionStorage.setItem(ctxKey, JSON.stringify({ ts: Date.now(), data: ctxData })); } catch (e) {}
      } catch (err) {
        if (cfg.requireLogin) {
          const authFailed = isRealAuthError(err);
          if (authFailed) { try { localStorage.removeItem(SSO_KEY); } catch (e) {} }
          renderLoginGate(
            cfg,
            authFailed
              ? ('Sesi login Anda berakhir atau tidak valid (' + err.message + '). Silakan login ulang melalui Portal SSO.')
              : ('Gagal memuat konteks dari server (' + err.message + '). Sesi login Anda masih tersimpan — silakan coba muat ulang.'),
            !authFailed
          );
          return { authenticated: false, error: err.message };
        }
      }
    }

    if (cfg.requireLogin && !ctxData) {
      renderLoginGate(cfg, 'Gagal memverifikasi sesi login. Silakan masuk kembali melalui Portal SSO.', true);
      return { authenticated: false, context: null, smarttools: null, klasifikasi: null };
    }

    bridgeState.context = ctxData;
    unlockFailClosedPage();
    mountStatusRibbon(cfg, ctxData);

    const tasks = [];
    if (cfg.loadSmartTools) {
      tasks.push(
        fetchEdgeOrGas(cfg, '/public-smarttools-index', 'get_public_smarttools_index', ST_CACHE_KEY, Boolean(options && options.forceFresh))
          .then(async function (rawSt) {
            let idx = buildSmartToolsRelationalIndex(rawSt);
            // Auto-bypass Edge Cache jika Slot #13 (20 Matriks) belum muncul pada respons cache biasa
            if ((!idx.matriksDokumenList || idx.matriksDokumenList.length === 0) && !(options && options.forceFresh)) {
              const freshSt = await fetchEdgeOrGas(cfg, '/public-smarttools-index', 'get_public_smarttools_index', ST_CACHE_KEY, true);
              if (freshSt) {
                rawSt = freshSt;
                idx = buildSmartToolsRelationalIndex(freshSt);
              }
            }
            bridgeState.smarttoolsRaw = rawSt;
            bridgeState.smarttoolsIdx = idx;
          }).catch(function () {})
      );
    }
    if (cfg.loadKlasifikasi) {
      tasks.push(
        fetchEdgeOrGas(cfg, '/public-klasifikasi-surat', 'get_public_klasifikasi_surat', KLAS_CACHE_KEY, Boolean(options && options.forceFresh))
          .then(function (rawKl) { bridgeState.klasifikasi = rawKl; }).catch(function () {})
      );
    }
    await Promise.all(tasks);

    bridgeState.initialized = true;
    const out = {
      authenticated: Boolean(ctxData),
      config: cfg,
      context: bridgeState.context,
      smarttools: bridgeState.smarttoolsIdx,
      klasifikasi: bridgeState.klasifikasi
    };

    try { global.dispatchEvent(new CustomEvent('pkm-generator-ready', { detail: out })); } catch (e) {}
    requestAnimationFrame(function () { if (typeof global.updatePreview === 'function') global.updatePreview(); });
    return out;
  }

  function logout() {
    try { localStorage.removeItem(SSO_KEY); } catch (e) {}
    try {
      Object.keys(sessionStorage).forEach(function (k) {
        if (k.indexOf(CTX_CACHE_PREFIX) === 0 || k.indexOf('JDIH_') === 0) sessionStorage.removeItem(k);
      });
    } catch (e) {}
    renderLoginGate(getConfig(bridgeState.options), 'Anda telah keluar dari sesi SSO. Silakan masuk kembali untuk menggunakan generator.', false);
  }

  const api = {
    init: init,
    refreshSmartTools: refreshSmartTools,
    getJdihBase: function () { return bridgeState.jdihBase; },
    getConfig: function () { return bridgeState.options; },
    getContext: function () { return bridgeState.context; },
    getKop: function () { return (bridgeState.context && bridgeState.context.kop) || null; },
    getPegawai: function () { return (bridgeState.context && bridgeState.context.pegawai) || []; },
    getSmartToolsIndex: function () { return bridgeState.smarttoolsIdx; },
    getMatriksDokumen: function () { return (bridgeState.smarttoolsIdx && bridgeState.smarttoolsIdx.matriksDokumenList) || []; },
    getKlasifikasiSurat: function () { return bridgeState.klasifikasi; },
    resolveKatalog: resolveKatalog,
    searchSmartTools: searchSmartTools,
    searchMatriksDokumen: searchMatriksDokumen,
    buildCompactAiContext: buildCompactAiContext,
    formatNomorSurat: formatNomorSurat,
    populateKopFields: populateKopFields,
    populatePegawaiDatalist: populatePegawaiDatalist,
    openSmartToolsPickerModal: openSmartToolsPickerModal,
    logout: logout
  };

  global.PKMGeneratorBridge = api;
  global.JDIH = global.JDIH || {};
  global.JDIH.GeneratorBridge = api;
})(window);
