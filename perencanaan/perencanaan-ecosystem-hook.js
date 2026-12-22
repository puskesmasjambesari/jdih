/**
 * ============================================================================
 * FILE: perencanaan/perencanaan-ecosystem-hook.js (Versi Utuh v4.6.5)
 * Native Binding Generator Perencanaan TQM – RUK – RPK – Perubahan RPK
 * TANPA mengubah 6 file JS inti maupun style.css (100% kompatibel CSV v2.x-v3.1):
 *   1. Sidebar Collapsible & Resizable (300-780px, simpan di localStorage,
 *      klik ganda reset ke 525px, auto-recalc Zoom Fit Lebar)
 *   2. Pengamanan Koneksi AI (Zero Exposure di UI & localStorage):
 *      - Membersihkan pusk_tqm_worker_url_v2 & pusk_tqm_worker_token_v2 dari localStorage
 *      - Mengunci callAiWorker() hanya untuk sesi SSO terverifikasi
 *      - Mengirim header X-SSO-Token + dukungan mode Zero-Client-Secret Proxy
 *        bila TQM_AI_PROXY_URL / Worker SSO sudah diaktifkan
 *   3. Sinkronisasi Kop 2 Baris, Pimpinan, NIP, Pegawai (#tqmPegawaiSuggest + auto-NIP),
 *      Klaster ILP, Tahun Perencanaan (N) & Tahun Data Dasar (N-1)
 *   4. Sandbox UU PDP ketat untuk Role TAMU (bersihkan identitas/PII di form & state)
 *      serta sensor NIP untuk Role SURVEYOR
 *   5. Pemilih 166 Acuan Perencanaan & Monev PDCA dari Matriks Slot #13
 *      (68 Input Masalah Plan, 26 RUK/RPK, 72 Monev/RTL) + Indikator Kinerja Merah
 *      & Pagu DPA server + 63 Katalog SmartTools langsung ke kotak AI tiap tahap
 * ============================================================================
 */

(function (global) {
  'use strict';

  const SIDEBAR_STORAGE_KEY = 'pkm_tqm_sidebar_width_v31';
  const SIDEBAR_MIN_W = 300;
  const SIDEBAR_MAX_W = 780;
  const SIDEBAR_DEFAULT_W = 525;
  const SSO_KEY = 'PKM_ECOSYSTEM_SESSION';

  const NEUTRAL_SANDBOX_LOGO_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">' +
    '<rect x="6" y="6" width="108" height="108" rx="14" fill="#f8fafc" stroke="#94a3b8" stroke-width="3" stroke-dasharray="6,4"/>' +
    '<text x="60" y="55" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="bold" fill="#475569">LOGO</text>' +
    '<text x="60" y="74" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#64748b">INSTANSI</text>' +
    '</svg>'
  );

  // Bersihkan segera jejak URL & PIN lama dari localStorage browser
  try {
    localStorage.removeItem('pusk_tqm_worker_url_v2');
    localStorage.removeItem('pusk_tqm_worker_token_v2');
  } catch (e) {}

  let tqmSidebarWidthPx = SIDEBAR_DEFAULT_W;
  let tqmSidebarCollapsed = false;

  let activeSmartTool = null;
  let selectedMatriksKode = '';
  let selectedPdcaFocus = 'PLAN'; // 'PLAN' | 'RUK_RPK' | 'MONEV'
  let selectedMatriksItemIdx = '0';

  function setValSafe(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = String(val === undefined || val === null ? '' : val);
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function splitBulletLines(text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(function (ln) { return ln.trim().replace(/^[-•*]\s*/, '').trim(); })
      .filter(Boolean);
  }

  function readSsoToken() {
    try {
      const raw = localStorage.getItem(SSO_KEY);
      if (!raw) return '';
      const obj = JSON.parse(raw);
      if (!obj || !obj.token || (obj.expires_at && Date.now() > Number(obj.expires_at))) return '';
      return String(obj.token);
    } catch (e) {
      return '';
    }
  }

  function extractKotaFromKop(kop) {
    const k = String((kop && kop.kecamatan_kab) || '').trim();
    if (k) {
      const parts = k.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      if (parts.length >= 2) return parts[1];
    }
    const pemda = String((kop && kop.pemerintah_daerah) || '').trim();
    const m = pemda.match(/(?:KABUPATEN|KOTA)\s+(.+)$/i);
    if (m && m[1]) {
      return m[1].toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }
    return '';
  }

  /* ==========================================================================
   * 1. OVERRIDE AMAN KONEKSI AI (ZERO DISPLAY DI UI, ZERO LOCALSTORAGE, SSO-GUARD)
   *    Dieksekusi sinkron sebelum DOMContentLoaded agar js-editors.js tidak
   *    pernah membaca/menulis URL & Token ke DOM atau localStorage.
   * ========================================================================== */

  function resolveManagedAiEndpoint() {
    const cfg = (global.JDIH && global.JDIH.CONFIG) || {};
    const B = global.PKMGeneratorBridge;
    const ctx = (B && B.getContext()) || {};

    // Prioritas 1: Proxy Zero-Secret berbasis SSO (jika TQM_AI_PROXY_URL dipasang di config.js / server)
    const ssoProxy = String((ctx.ai_config && ctx.ai_config.tqm_proxy_url) || cfg.TQM_AI_PROXY_URL || '').trim();
    if (ssoProxy && /^https?:\/\//i.test(ssoProxy)) {
      return { url: ssoProxy, token: '', mode: 'SSO_PROXY' };
    }

    // Prioritas 2: Endpoint terkelola dari config.js / konstanta internal mesin (tanpa tampil di UI/localStorage)
    const managedUrl = String((ctx.ai_config && ctx.ai_config.tqm_worker_url) || cfg.TQM_AI_WORKER_URL || global.DEFAULT_WORKER_URL || '').trim();
    const managedTok = String((ctx.ai_config && ctx.ai_config.tqm_worker_token) || cfg.TQM_AI_TOKEN || global.DEFAULT_WORKER_TOKEN || '').trim();
    return { url: managedUrl, token: managedTok, mode: 'MANAGED_WORKER' };
  }

  global.loadAiConfigFromStorage = function () {
    try {
      localStorage.removeItem('pusk_tqm_worker_url_v2');
      localStorage.removeItem('pusk_tqm_worker_token_v2');
    } catch (e) {}
    if (typeof global.updateAiStatusChip === 'function') {
      global.updateAiStatusChip(true, 'Terkelola SSO');
    }
  };

  global.saveAiConfigSilent = function () {};
  global.resetAiConfigToDefault = function () {};

  global.testAiWorkerConnection = async function () {
    const ssoTok = readSsoToken();
    const msgEl = document.getElementById('aiConnectionMsg');
    if (!ssoTok) {
      if (typeof global.updateAiStatusChip === 'function') global.updateAiStatusChip(false, 'Perlu Login SSO');
      if (typeof global.showAiToast === 'function') global.showAiToast('Sesi SSO tidak ditemukan. Silakan login ulang.', 'error', 4000);
      return;
    }

    const ep = resolveManagedAiEndpoint();
    if (!ep.url) {
      if (typeof global.updateAiStatusChip === 'function') global.updateAiStatusChip(false, 'Belum Dikonfigurasi');
      if (msgEl) msgEl.textContent = 'Layanan AI belum dikonfigurasi pada sistem pusat.';
      return;
    }

    if (typeof global.showAiToast === 'function') global.showAiToast('Menguji koneksi layanan AI terkelola SSO...', 'loading');
    try {
      const resp = await fetch(ep.url, {
        method: 'GET',
        headers: { 'X-SSO-Token': ssoTok }
      });
      const data = await resp.json();
      if (resp.ok && data && data.ok && data.apiKeyConfigured !== false) {
        if (typeof global.updateAiStatusChip === 'function') {
          global.updateAiStatusChip(true, 'Aktif (' + (data.model || 'Gemini') + ')');
        }
        if (msgEl) {
          msgEl.textContent = 'Koneksi AI terkelola aktif • Model: ' + (data.model || 'Gemini') + ' • Kredensial terlindungi di server.';
        }
        if (typeof global.showAiToast === 'function') {
          global.showAiToast('Layanan AI aktif (' + (data.model || 'Gemini') + ') — terhubung aman via SSO.', 'success', 3200);
        }
      } else {
        if (typeof global.updateAiStatusChip === 'function') global.updateAiStatusChip(false, 'Cek Layanan');
        if (msgEl) msgEl.textContent = 'Server AI merespons, namun kunci API sisi server perlu diperiksa pengelola.';
        if (typeof global.showAiToast === 'function') global.showAiToast('Layanan AI perlu pengecekan kunci API server.', 'error', 4200);
      }
    } catch (err) {
      if (typeof global.updateAiStatusChip === 'function') global.updateAiStatusChip(false, 'Gangguan Jaringan');
      if (msgEl) msgEl.textContent = 'Tidak dapat menjangkau server AI saat ini. Coba ulangi beberapa saat lagi.';
      if (typeof global.showAiToast === 'function') global.showAiToast('Gagal menguji koneksi layanan AI.', 'error', 4200);
    }
  };

  global.callAiWorker = async function (task, payload, fileInputId, loadingMsg, reuseRefCheckboxId) {
    const ssoTok = readSsoToken();
    const B = global.PKMGeneratorBridge;
    const ctx = (B && B.getContext()) || null;
    if (!ssoTok || !ctx) {
      alert('Sesi login SSO belum aktif atau sudah berakhir. Silakan masuk ulang melalui Portal SSO untuk menggunakan Asisten AI.');
      return null;
    }

    const ep = resolveManagedAiEndpoint();
    if (!ep.url) {
      alert('Endpoint layanan AI belum dikonfigurasi oleh Pengelola Sistem.');
      return null;
    }

    if (typeof global.showAiToast === 'function') {
      global.showAiToast(loadingMsg || 'AI Gemini sedang menganalisis data...', 'loading');
    }

    try {
      const files = (typeof global.collectFilesForAi === 'function')
        ? await global.collectFilesForAi(fileInputId, reuseRefCheckboxId)
        : [];

      const headers = {
        'Content-Type': 'application/json',
        'X-SSO-Token': ssoTok,
        'Authorization': 'Bearer ' + ssoTok
      };
      if (ep.token) headers['X-App-Token'] = ep.token;

      const resp = await fetch(ep.url, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ task: task, payload: payload, files: files })
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error((json && json.error) || ('HTTP ' + resp.status));
      }
      if (typeof global.showAiToast === 'function') {
        global.showAiToast('AI (' + (json.model || 'Gemini') + ') selesai memproses!', 'success', 2800);
      }
      return json.data;
    } catch (err) {
      if (typeof global.showAiToast === 'function') {
        global.showAiToast('Gagal memproses AI: ' + err.message, 'error', 5000);
      }
      alert('Gagal memproses Asisten AI:\n' + err.message);
      return null;
    }
  };

  /* ==========================================================================
   * 2. SIDEBAR COLLAPSIBLE & RESIZABLE (MOUSE + TOUCH + DOUBLE-CLICK RESET)
   * ========================================================================== */

  function applyTqmSidebarWidth(pxVal, persist) {
    const maxAllowed = Math.min(SIDEBAR_MAX_W, Math.max(SIDEBAR_MIN_W, global.innerWidth - 360));
    const clamped = Math.max(SIDEBAR_MIN_W, Math.min(maxAllowed, Math.round(pxVal)));
    tqmSidebarWidthPx = clamped;
    document.documentElement.style.setProperty('--tqm-sidebar-w', clamped + 'px');
    if (persist) {
      try { localStorage.setItem(SIDEBAR_STORAGE_KEY, String(clamped)); } catch (e) {}
    }
  }

  function toggleTqmSidebarCollapse(forceState) {
    tqmSidebarCollapsed = (typeof forceState === 'boolean') ? forceState : !tqmSidebarCollapsed;
    const mainEl = document.getElementById('mainContainer');
    const navBtn = document.getElementById('btnToggleSidebarNav');
    const floatBtn = document.getElementById('btnExpandSidebarFloat');

    if (mainEl) mainEl.classList.toggle('sidebar-collapsed', tqmSidebarCollapsed);
    if (navBtn) {
      navBtn.classList.toggle('is-collapsed', tqmSidebarCollapsed);
      navBtn.title = tqmSidebarCollapsed ? 'Tampilkan Sidebar Editor' : 'Sembunyikan Sidebar Editor';
    }
    if (floatBtn) floatBtn.style.display = tqmSidebarCollapsed ? 'inline-flex' : 'none';

    requestAnimationFrame(function () {
      if (typeof global.applyPreviewZoom === 'function') global.applyPreviewZoom();
    });
  }

  global.toggleTqmSidebarCollapse = toggleTqmSidebarCollapse;

  function initTqmSidebarResizer() {
    if (document._tqmResizerInit) return;
    document._tqmResizerInit = true;

    try {
      const saved = parseInt(localStorage.getItem(SIDEBAR_STORAGE_KEY) || '', 10);
      if (!isNaN(saved) && saved >= SIDEBAR_MIN_W && saved <= SIDEBAR_MAX_W) {
        tqmSidebarWidthPx = saved;
      }
    } catch (e) {}
    applyTqmSidebarWidth(tqmSidebarWidthPx, false);

    const resizer = document.getElementById('sidebarResizer');
    if (!resizer) return;

    let dragging = false;
    let startX = 0;
    let startW = tqmSidebarWidthPx;

    function startDrag(clientX) {
      if (tqmSidebarCollapsed || global.innerWidth <= 1180) return;
      dragging = true;
      startX = clientX;
      startW = tqmSidebarWidthPx;
      document.body.classList.add('is-resizing-sidebar');
      resizer.classList.add('is-dragging');
    }

    function moveDrag(clientX) {
      if (!dragging) return;
      applyTqmSidebarWidth(startW + (clientX - startX), false);
      if (global.currentPreviewZoom === 'fit' && typeof global.applyPreviewZoom === 'function') {
        global.applyPreviewZoom();
      }
    }

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('is-resizing-sidebar');
      resizer.classList.remove('is-dragging');
      applyTqmSidebarWidth(tqmSidebarWidthPx, true);
      requestAnimationFrame(function () {
        if (typeof global.applyPreviewZoom === 'function') global.applyPreviewZoom();
      });
    }

    resizer.addEventListener('mousedown', function (e) { e.preventDefault(); startDrag(e.clientX); });
    global.addEventListener('mousemove', function (e) { if (dragging) moveDrag(e.clientX); });
    global.addEventListener('mouseup', function () { if (dragging) endDrag(); });

    resizer.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches[0]) startDrag(e.touches[0].clientX);
    }, { passive: true });
    global.addEventListener('touchmove', function (e) {
      if (dragging && e.touches && e.touches[0]) moveDrag(e.touches[0].clientX);
    }, { passive: true });
    global.addEventListener('touchend', function () { if (dragging) endDrag(); });

    resizer.addEventListener('dblclick', function () {
      applyTqmSidebarWidth(SIDEBAR_DEFAULT_W, true);
      requestAnimationFrame(function () {
        if (typeof global.applyPreviewZoom === 'function') global.applyPreviewZoom();
      });
    });

    global.addEventListener('resize', function () {
      if (!tqmSidebarCollapsed && global.innerWidth > 1180) {
        applyTqmSidebarWidth(tqmSidebarWidthPx, false);
      }
    });
  }

  /* ==========================================================================
   * 3. SINKRONISASI KOP, PEGAWAI, TAHUN & SANDBOX UU PDP (3 MODE ROLE)
   * ========================================================================== */

  function scrubDeepForTamu(obj) {
    if (typeof obj === 'string') {
      return obj
        .replace(/UPTD\s+PUSKESMAS\s+JAMBESARI/gi, 'UPTD PUSKESMAS ...')
        .replace(/Anwar\s+Hidayat,\s*Amd\.Kep/gi, '[Nama Penanggung Jawab]')
        .replace(/Anwar\s+Hidayat/gi, '[Nama Penanggung Jawab]')
        .replace(/drg\.\s*Noeri\s+Rustianti/gi, '[Nama Kepala Puskesmas]')
        .replace(/Kecamatan\s+Jambesari\s+Darussholah/gi, 'Kecamatan ...')
        .replace(/Kabupaten\s+Bondowoso/gi, 'Kabupaten ...');
    }
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) obj[i] = scrubDeepForTamu(obj[i]);
      return obj;
    }
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach(function (k) { obj[k] = scrubDeepForTamu(obj[k]); });
      return obj;
    }
    return obj;
  }

  function applyEcosystemContextToPerencanaan(detail) {
    if (!detail || !detail.authenticated || !detail.context) return;
    const ctx = detail.context;
    const mode = ctx.mode || 'INTERNAL_FULL';
    const kop = ctx.kop || {};
    const tahunAktifNum = parseInt(ctx.tahun_aktif, 10) || new Date().getFullYear();
    const tahunPlan = String(tahunAktifNum);
    const tahunData = String(tahunAktifNum - 1);

    if (mode === 'TAMU_SANDBOX') {
      setValSafe('cfgPemda', 'PEMERINTAH KABUPATEN / KOTA ...');
      setValSafe('cfgDinas', 'DINAS KESEHATAN');
      setValSafe('cfgPuskesmas', 'UPTD PUSKESMAS ...');
      setValSafe('cfgAlamat1', 'Jl. ...');
      setValSafe('cfgAlamat2', 'Telepon (...), Laman ..., Pos-el ...');
      setValSafe('cfgKota', '...');
      setValSafe('cfgTahunAnggaran', tahunPlan);
      setValSafe('cfgTahunData', tahunData);
      setValSafe('cfgKaPuskesmas', '[Nama Kepala Puskesmas]');
      setValSafe('cfgNipKa', '[NIP Pimpinan]');
      setValSafe('cfgPjNama', '[Nama Penanggung Jawab]');
      setValSafe('cfgPjNip', '[NIP Penanggung Jawab]');
      setValSafe('cfgKeuNama', '[Nama Pejabat Keuangan]');
      setValSafe('cfgKeuNip', '[NIP Pejabat Keuangan]');
      global.customLogoDataUrl = NEUTRAL_SANDBOX_LOGO_SVG;

      if (global.state) {
        scrubDeepForTamu(global.state);
        if (typeof global.loadAllFormsFromState === 'function') global.loadAllFormsFromState();
      }
    } else if (mode === 'SURVEYOR_PREVIEW') {
      if (kop.pemerintah_daerah) setValSafe('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setValSafe('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setValSafe('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.alamat_kantor) {
        setValSafe('cfgAlamat1', [kop.alamat_kantor, kop.kecamatan_kab, kop.kode_pos].filter(Boolean).join(', '));
      }
      const cleanWeb = String(kop.website_resmi || '').replace(/^https?:\/\//i, '');
      const line2 = [kop.telepon ? ('Telepon ' + kop.telepon) : '', cleanWeb ? ('Laman ' + cleanWeb) : '', kop.email_resmi ? ('Pos-el ' + kop.email_resmi) : ''].filter(Boolean).join(', ');
      if (line2) setValSafe('cfgAlamat2', line2);
      const kota = extractKotaFromKop(kop);
      if (kota) setValSafe('cfgKota', kota);
      setValSafe('cfgTahunAnggaran', tahunPlan);
      setValSafe('cfgTahunData', tahunData);
      if (kop.kepala_nama) setValSafe('cfgKaPuskesmas', kop.kepala_nama);
      setValSafe('cfgNipKa', '[Disensor — Mode Surveyor UU PDP]');
      setValSafe('cfgPjNip', '[Disensor — Mode Surveyor]');
      setValSafe('cfgKeuNip', '[Disensor — Mode Surveyor]');
    } else {
      // INTERNAL_FULL
      if (kop.pemerintah_daerah) setValSafe('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setValSafe('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setValSafe('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.alamat_kantor) {
        setValSafe('cfgAlamat1', [kop.alamat_kantor, kop.kecamatan_kab, kop.kode_pos].filter(Boolean).join(', '));
      }
      const cleanWeb = String(kop.website_resmi || '').replace(/^https?:\/\//i, '');
      const line2 = [kop.telepon ? ('Telepon ' + kop.telepon) : '', cleanWeb ? ('Laman ' + cleanWeb) : '', kop.email_resmi ? ('Pos-el ' + kop.email_resmi) : ''].filter(Boolean).join(', ');
      if (line2) setValSafe('cfgAlamat2', line2);
      const kota = extractKotaFromKop(kop);
      if (kota) setValSafe('cfgKota', kota);
      setValSafe('cfgTahunAnggaran', tahunPlan);
      setValSafe('cfgTahunData', tahunData);
      if (kop.kepala_nama) setValSafe('cfgKaPuskesmas', kop.kepala_nama);
      if (kop.kepala_nip) setValSafe('cfgNipKa', kop.kepala_nip);

      populatePegawaiAndKlasterDatalists(ctx);
    }

    if (typeof global.updatePreview === 'function') global.updatePreview();
    renderPerencanaanMatriksSlot();
  }

  function populatePegawaiAndKlasterDatalists(ctx) {
    const dlPeg = document.getElementById('tqmPegawaiSuggest');
    if (dlPeg && Array.isArray(ctx.pegawai)) {
      dlPeg.innerHTML = ctx.pegawai.map(function (p) {
        return '<option value="' + esc(p.nama_lengkap) + '">' + esc((p.jabatan || '') + (p.nip ? ' • NIP ' + p.nip : '')) + '</option>';
      }).join('');

      [
        { nameId: 'cfgPjNama', nipId: 'cfgPjNip', jabId: 'cfgPjJabatan' },
        { nameId: 'cfgKeuNama', nipId: 'cfgKeuNip', jabId: 'cfgKeuJabatan' }
      ].forEach(function (pair) {
        const el = document.getElementById(pair.nameId);
        if (el && !el._pkmNipBound) {
          el.addEventListener('change', function () {
            const val = String(el.value || '').trim().toLowerCase();
            const found = (ctx.pegawai || []).find(function (p) { return String(p.nama_lengkap || '').trim().toLowerCase() === val; });
            if (found) {
              if (found.nip) setValSafe(pair.nipId, found.nip);
              if (found.jabatan && !document.getElementById(pair.jabId).value.trim()) setValSafe(pair.jabId, found.jabatan);
              if (typeof global.schedulePreviewUpdate === 'function') global.schedulePreviewUpdate('anchor-ttd');
            }
          });
          el._pkmNipBound = true;
        }
      });
    }

    const dlKl = document.getElementById('tqmKlasterSuggest');
    if (dlKl && Array.isArray(ctx.org_units)) {
      const names = Array.from(new Set(ctx.org_units.map(function (u) { return String(u.nama_unit || '').trim(); }).filter(Boolean)));
      dlKl.innerHTML = names.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
    }
  }

  /* ==========================================================================
   * 4. PEMILIH 166 ACUAN PDCA MATRIKS SLOT #13 + 63 SMARTTOOLS + KINERJA MERAH
   * ========================================================================== */

  function getMatriksPdcaItems(row, focus) {
    if (!row) return [];
    if (focus === 'PLAN') return splitBulletLines(row.PDCA_Analisis_Masalah_Input_Plan);
    if (focus === 'RUK_RPK') return splitBulletLines(row.PDCA_RUK_dan_RPK);
    return splitBulletLines(row.PDCA_Laporan_Monev_dan_RTL);
  }

  function injectAcuanToTargetInput(targetStep, matriksRow, chosenItem, extraSt) {
    const B = global.PKMGeneratorBridge;
    const ctx = (B && B.getContext()) || {};
    const isTamu = ctx.mode === 'TAMU_SANDBOX';
    const lines = [];

    if (matriksRow) {
      lines.push('ACUAN MATRIKS TERPADU AKREDITASI ILP × SDCA-PDCA [' + matriksRow.Kode + ']:');
      lines.push('- Kelompok Klaster ILP : ' + (matriksRow.Kelompok_Klaster_ILP || '-'));
      lines.push('- Cakupan Bab Akreditasi : ' + (matriksRow.Cakupan_Bab_Akreditasi || '-'));
      if (chosenItem) lines.push('- Fokus Acuan Terpilih : ' + chosenItem);
      lines.push('- Input Analisis Masalah / Plan : ' + (splitBulletLines(matriksRow.PDCA_Analisis_Masalah_Input_Plan).join('; ') || '-'));
      lines.push('- Target RUK & RPK : ' + (splitBulletLines(matriksRow.PDCA_RUK_dan_RPK).join('; ') || '-'));
      lines.push('- Regulasi Eksternal & SK Payung : ' + splitBulletLines(matriksRow.SDCA_Regulasi_Eksternal).concat(splitBulletLines(matriksRow.SDCA_Regulasi_Internal_SK)).join('; '));
      lines.push('- Target Monev & RTL PDCA : ' + (splitBulletLines(matriksRow.PDCA_Laporan_Monev_dan_RTL).join('; ') || '-'));
    }

    if (extraSt && extraSt.master) {
      const m = extraSt.master, b = extraSt.bab || {}, k = extraSt.klaster || {};
      lines.push('ACUAN SMARTTOOLS ' + m.id_katalog + ' (' + m.bab + ' ' + m.ep_kode + '): ' + m.nama_laporan);
      lines.push('- Pokok Pikiran: ' + (b.pokok_pikiran_kunci || '-'));
      lines.push('- Indikator Capaian & RTL: ' + (b.template_indikator_capaian || '-') + ' | ' + (b.template_rtl_fokus || '-'));
      lines.push('- Standar Operasional: ' + (k.standar_ideal_operasional || '-'));
    }

    if (!isTamu && ctx.kinerja_ringkas && Array.isArray(ctx.kinerja_ringkas.indikator_merah) && ctx.kinerja_ringkas.indikator_merah.length > 0 && (targetStep === 'bab1' || targetStep === 'masalah')) {
      const topMerah = ctx.kinerja_ringkas.indikator_merah.slice(0, 6).map(function (m) {
        return '[' + m.jenis + '] ' + m.nama + ' (Target ' + m.target + ', Capaian ' + m.capaian + '%)';
      });
      lines.push('- Data Kinerja Puskesmas Belum Tercapai (Live Server): ' + topMerah.join('; '));
    }
    if (!isTamu && ctx.keuangan_ringkas && ctx.keuangan_ringkas.summary && ctx.keuangan_ringkas.summary.total_pagu_aktif > 0 && targetStep === 'ruk') {
      lines.push('- Info Pagu Anggaran Aktif Puskesmas: Rp ' + Math.round(ctx.keuangan_ringkas.summary.total_pagu_aktif).toLocaleString('id-ID'));
    }

    const textBlock = lines.join('\n');
    let targetElId = 'aiInputMasalahNarasi';
    if (targetStep === 'bab1') {
      if (typeof global.setDocMode === 'function') global.setDocMode('tqm_analisis');
      if (typeof global.setTqmSubtab === 'function') global.setTqmSubtab('tqm_umum');
      targetElId = 'aiInputBab1Narasi';
    } else if (targetStep === 'masalah') {
      if (typeof global.setDocMode === 'function') global.setDocMode('tqm_analisis');
      if (typeof global.setTqmSubtab === 'function') global.setTqmSubtab('tqm_masalah');
      targetElId = 'aiInputMasalahNarasi';
    } else if (targetStep === 'ruk') {
      if (typeof global.setDocMode === 'function') global.setDocMode('ruk');
      targetElId = 'aiInputRukExtraNarasi';
    } else if (targetStep === 'monev') {
      if (typeof global.setDocMode === 'function') global.setDocMode('tqm_impl');
      if (typeof global.setImplSubtab === 'function') global.setImplSubtab('impl_monev');
      targetElId = 'aiInputMonevNarasi';
    }

    const ta = document.getElementById(targetElId);
    if (ta) {
      ta.value = textBlock;
      ta.focus();
      ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (typeof global.showAiToast === 'function') {
      global.showAiToast('Acuan Matriks/SmartTools disisipkan ke input AI. Klik tombol Generate AI di kotak tersebut.', 'success', 3400);
    }
  }

  function renderPerencanaanMatriksSlot() {
    const slot = document.getElementById('tqmSmartToolsAiSlot');
    if (!slot) return;
    const B = global.PKMGeneratorBridge;
    const matriksList = (B && typeof B.getMatriksDokumen === 'function') ? B.getMatriksDokumen() : [];
    const selSt = activeSmartTool;
    const mSt = selSt && selSt.master;

    if (matriksList.length > 0 && (!selectedMatriksKode || !matriksList.some(function (x) { return x.Kode === selectedMatriksKode; }))) {
      selectedMatriksKode = matriksList[0].Kode;
      selectedMatriksItemIdx = '0';
    }

    const curMatriks = matriksList.find(function (x) { return x.Kode === selectedMatriksKode; }) || null;
    const pdcaItems = getMatriksPdcaItems(curMatriks, selectedPdcaFocus);

    const matriksHtml = matriksList.length > 0
      ? [
          '<div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:8px;padding:8px 10px;margin-bottom:7px;">',
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:5px;">',
          '    <strong style="font-size:11.5px;color:#166534;">📋 Matriks 20 Kelompok PDCA (Slot #13 — 68 Plan, 26 RUK/RPK, 72 Monev)</strong>',
          '    <span style="font-size:10.5px;color:#15803d;font-weight:700;">' + esc(curMatriks ? curMatriks.Cakupan_Bab_Akreditasi : '') + '</span>',
          '  </div>',
          '  <div style="display:grid;grid-template-columns:1.2fr 0.8fr;gap:5px;margin-bottom:5px;">',
          '    <div>',
          '      <label style="font-size:10.5px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">1. Kelompok Klaster ILP (20):</label>',
          '      <select id="tqmMxGroupSel" style="font-size:11px;padding:4px 6px;">',
                 matriksList.map(function (r) {
                   return '<option value="' + esc(r.Kode) + '"' + (r.Kode === selectedMatriksKode ? ' selected' : '') + '>[' + esc(r.Kode) + '] ' + esc(r.Cakupan_Bab_Akreditasi) + ' — ' + esc(String(r.Kelompok_Klaster_ILP || '').slice(0, 32)) + '</option>';
                 }).join(''),
          '      </select>',
          '    </div>',
          '    <div>',
          '      <label style="font-size:10.5px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">2. Fokus PDCA:</label>',
          '      <select id="tqmMxFocusSel" style="font-size:11px;padding:4px 6px;">',
          '        <option value="PLAN"' + (selectedPdcaFocus === 'PLAN' ? ' selected' : '') + '>Input Masalah / Plan (68)</option>',
          '        <option value="RUK_RPK"' + (selectedPdcaFocus === 'RUK_RPK' ? ' selected' : '') + '>Target RUK &amp; RPK (26)</option>',
          '        <option value="MONEV"' + (selectedPdcaFocus === 'MONEV' ? ' selected' : '') + '>Laporan Monev &amp; RTL (72)</option>',
          '      </select>',
          '    </div>',
          '  </div>',
          '  <div style="margin-bottom:6px;">',
          '    <label style="font-size:10.5px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">3. Item Acuan (' + pdcaItems.length + ' item di kelompok ini):</label>',
          '    <select id="tqmMxItemSel" style="font-size:11px;padding:4px 6px;">',
               pdcaItems.map(function (it, i) {
                 return '<option value="' + i + '"' + (String(i) === String(selectedMatriksItemIdx) ? ' selected' : '') + '>' + esc(it) + '</option>';
               }).join(''),
          '      <option value="ALL"' + (selectedMatriksItemIdx === 'ALL' ? ' selected' : '') + '>— Seluruh Cakupan Kelompok [' + esc(selectedMatriksKode) + '] —</option>',
          '    </select>',
          '  </div>',
          '  <div style="display:flex;gap:4px;flex-wrap:wrap;">',
          '    <button type="button" class="btn btn-xs btn-primary" id="btnTqmMxToBab1" style="width:auto;">📥 Ke AI Bab I</button>',
          '    <button type="button" class="btn btn-xs btn-primary" id="btnTqmMxToMasalah" style="width:auto;">📥 Ke Masalah Potensial</button>',
          '    <button type="button" class="btn btn-xs btn-outline" id="btnTqmMxToRuk" style="width:auto;">📥 Ke AI RUK</button>',
          '    <button type="button" class="btn btn-xs btn-outline" id="btnTqmMxToMonev" style="width:auto;">📥 Ke AI Monev</button>',
          '  </div>',
          '</div>'
        ].join('')
      : [
          '<div style="background:#fffbeb;border:1.5px solid #fcd34d;border-radius:8px;padding:7px 9px;margin-bottom:7px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">',
          '  <span style="font-size:11px;color:#92400e;"><strong>📋 Matriks 20 Dokumen (Slot #13)</strong> belum terbaca di cache lokal.</span>',
          '  <button type="button" class="btn btn-xs btn-outline" id="btnTqmMxRefreshL2" style="width:auto;">🔄 Segarkan L2</button>',
          '</div>'
        ].join('');

    const stHtml = [
      '<div style="background:#f0f9ff;border:1.5px solid #bae6fd;border-radius:8px;padding:7px 9px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">',
      '  <div style="font-size:11px;color:#0f4c5c;min-width:0;flex:1;">',
      (mSt
        ? '<strong>🧩 SmartTools:</strong> <code>' + esc(mSt.id_katalog) + '</code> — ' + esc(mSt.nama_laporan)
        : '<strong>🧩 63 Katalog SmartTools (ILP × EP):</strong> Pilih acuan indikator &amp; RTL.'),
      '  </div>',
      '  <div style="display:flex;gap:5px;">',
      '    <button type="button" class="btn btn-xs btn-outline" id="btnTqmPickSt" style="width:auto;">🔍 Pilih 63 Katalog</button>',
      (mSt ? '    <button type="button" class="btn btn-xs btn-primary" id="btnTqmApplySt" style="width:auto;">📥 Sisip</button>' : ''),
      '  </div>',
      '</div>'
    ].join('');

    slot.innerHTML = matriksHtml + stHtml;

    const grpSel = slot.querySelector('#tqmMxGroupSel');
    const focSel = slot.querySelector('#tqmMxFocusSel');
    const itemSel = slot.querySelector('#tqmMxItemSel');
    if (grpSel) grpSel.addEventListener('change', function () { selectedMatriksKode = this.value; selectedMatriksItemIdx = '0'; renderPerencanaanMatriksSlot(); });
    if (focSel) focSel.addEventListener('change', function () { selectedPdcaFocus = this.value; selectedMatriksItemIdx = '0'; renderPerencanaanMatriksSlot(); });
    if (itemSel) itemSel.addEventListener('change', function () { selectedMatriksItemIdx = this.value; });

    const getChosen = function () {
      if (selectedMatriksItemIdx === 'ALL') return '';
      return pdcaItems[Number(selectedMatriksItemIdx)] || pdcaItems[0] || '';
    };

    const bindSend = function (id, step) {
      const b = slot.querySelector(id);
      if (b && curMatriks) b.addEventListener('click', function () { injectAcuanToTargetInput(step, curMatriks, getChosen(), activeSmartTool); });
    };
    bindSend('#btnTqmMxToBab1', 'bab1');
    bindSend('#btnTqmMxToMasalah', 'masalah');
    bindSend('#btnTqmMxToRuk', 'ruk');
    bindSend('#btnTqmMxToMonev', 'monev');

    const btnRef = slot.querySelector('#btnTqmMxRefreshL2');
    if (btnRef) {
      btnRef.addEventListener('click', async function () {
        btnRef.disabled = true; btnRef.textContent = '⏳ Menyegarkan...';
        try { if (B && typeof B.refreshSmartTools === 'function') await B.refreshSmartTools(); }
        finally { renderPerencanaanMatriksSlot(); }
      });
    }

    const btnPickSt = slot.querySelector('#btnTqmPickSt');
    if (btnPickSt) {
      btnPickSt.addEventListener('click', function () {
        if (B && B.openSmartToolsPickerModal) {
          B.openSmartToolsPickerModal(function (joined) {
            activeSmartTool = joined;
            renderPerencanaanMatriksSlot();
            injectAcuanToTargetInput('masalah', null, '', joined);
          });
        }
      });
    }
    const btnApplySt = slot.querySelector('#btnTqmApplySt');
    if (btnApplySt && selSt) {
      btnApplySt.addEventListener('click', function () { injectAcuanToTargetInput('masalah', null, '', selSt); });
    }
  }

  global.addEventListener('pkm-generator-ready', function (e) {
    initTqmSidebarResizer();
    applyEcosystemContextToPerencanaan(e.detail);
  });

  global.addEventListener('pkm-smarttool-selected', function (e) {
    activeSmartTool = e.detail || null;
    renderPerencanaanMatriksSlot();
  });

  global.addEventListener('pkm-matriks-selected', function (e) {
    if (e.detail && e.detail.Kode) {
      selectedMatriksKode = String(e.detail.Kode);
      selectedMatriksItemIdx = '0';
      renderPerencanaanMatriksSlot();
    }
  });

  document.addEventListener('DOMContentLoaded', function () {
    initTqmSidebarResizer();
    setTimeout(function () {
      if (global.PKMGeneratorBridge && global.PKMGeneratorBridge.getContext()) {
        applyEcosystemContextToPerencanaan({
          authenticated: true,
          context: global.PKMGeneratorBridge.getContext()
        });
      }
    }, 450);
  });
})(window);
