/**
 * ============================================================================
 * FILE: js/api.js
 * Klien API Google Apps Script (Anti-CORS text/plain) & Proxy AI Cloudflare
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;
  const YEAR_STORAGE_KEY = 'JDIH_SELECTED_YEAR';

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
        headers: {
          // WAJIB text/plain agar browser tidak mengirim CORS preflight OPTIONS ke GAS
          'Content-Type': 'text/plain;charset=utf-8'
        },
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
        // Jika token habis/tidak valid (401) saat sudah login, bersihkan sesi lokal
        if (json.code === 401 && token && action !== 'login' && action !== 'change_own_password') {
          if (JDIH.Auth && JDIH.Auth.clearLocalSession) {
            JDIH.Auth.clearLocalSession();
          }
          if (!opts.silentAuthError) {
            JDIH.Utils.showToast('Sesi login berakhir. Silakan login kembali.', 'warning');
          }
        }
        const err = new Error(json.message || 'Permintaan ditolak oleh server.');
        err.code = json.code || 400;
        throw err;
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
   * Panggilan ke Cloudflare Worker AI Assistant (Strictly Read-Only)
   */
  async function callAIWorker(body) {
    const workerUrl = JDIH.CONFIG.AI_WORKER_URL;
    if (!workerUrl || workerUrl.indexOf('PASTE_URL') !== -1) {
      return {
        ok: true,
        provider: 'client_fallback',
        data: null
      };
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
      if (!resp.ok || !json.ok) {
        throw new Error(json.message || 'AI Assistant sedang sibuk.');
      }
      return json;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Cek Koneksi Worker AI (untuk Dashboard System Health Super Admin)
   */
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

  /**
   * Memuat data Bootstrap 1x (Daftar Tahun, Referensi Master, Standar Akreditasi Tahun Aktif)
   */
  async function loadBootstrap(requestedYear) {
    const yearToLoad = requestedYear || getSelectedYear();
    const data = await callGAS('bootstrap', {}, { tahun: yearToLoad });

    JDIH.State.bootstrap = data;
    JDIH.State.years = data.years || [];
    JDIH.State.referensi = data.referensi || {};
    JDIH.State.standards = data.standards || [];
    JDIH.State.activeStandard = data.active_standard || null;
    setSelectedYear(data.active_year);

    // Perbarui identitas instansi dari Referensi_Master bila tersedia
    const inst = (data.referensi && data.referensi.INSTANSI) || [];
    inst.forEach(function (item) {
      if (item.kode === 'NAMA_PUSKESMAS' && item.nilai) JDIH.CONFIG.INSTANSI_NAMA = item.nilai;
      if (item.kode === 'PEMERINTAH_DAERAH' && item.nilai) JDIH.CONFIG.INSTANSI_PEMDA = item.nilai;
    });

    return data;
  }

  /**
   * Mengisi dropdown Year Switcher & pita penanda arsip tahun lampau secara seragam di semua halaman
   */
  function renderYearSwitcher(selectEl, bannerEl, onChangeCallback) {
    if (!selectEl) return;
    const years = JDIH.State.years || [];
    const activeYear = JDIH.State.activeYear;

    selectEl.innerHTML = years.map(function (y) {
      const lockIcon = y.status_tahun === 'ARSIP_TERKUNCI' ? ' 🔒' : '';
      const sel = Number(y.tahun) === Number(activeYear) ? ' selected' : '';
      return '<option value="' + y.tahun + '"' + sel + '>' + y.tahun + lockIcon + ' (' + y.jumlah_dokumen + ')</option>';
    }).join('');

    // Perbarui pita peringatan jika sedang melihat tahun lampau / terkunci
    if (bannerEl) {
      const currentEntry = years.find(function (y) { return Number(y.tahun) === Number(activeYear); });
      const latestActive = years.find(function (y) { return y.status_tahun === 'AKTIF'; }) || years[0];
      const isArchive = currentEntry && (
        currentEntry.status_tahun === 'ARSIP_TERKUNCI' ||
        (latestActive && Number(currentEntry.tahun) !== Number(latestActive.tahun))
      );

      if (isArchive) {
        const stdName = (JDIH.State.activeStandard && JDIH.State.activeStandard.standard)
          ? JDIH.State.activeStandard.standard.nama_standar
          : currentEntry.standard_id;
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
        if (typeof onChangeCallback === 'function') {
          await onChangeCallback(chosenYear);
        }
      });
    }
  }

  JDIH.API = {
    call: callGAS,
    callAIWorker: callAIWorker,
    pingAIWorker: pingAIWorker,
    loadBootstrap: loadBootstrap,
    getSelectedYear: getSelectedYear,
    setSelectedYear: setSelectedYear,
    renderYearSwitcher: renderYearSwitcher
  };
})(window);
