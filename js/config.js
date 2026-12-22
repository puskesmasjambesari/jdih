/**
 * ============================================================================
 * FILE: js/config.js
 * Pusat Konfigurasi Frontend & Utilitas Global (Namespace: window.JDIH)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const CONFIG = {
    // 1. WAJIB ISI: URL Web App Google Apps Script (/exec) hasil Deploy Batch 3
    GAS_API_URL: 'https://script.google.com/macros/s/AKfycbz6w6nm3rBD1WMc-5_1aiInF-WtGAp-Y4wJiV1zKp4alF-K_F4X4WaB-Ke6TBROsosTQA/exec',

    // 2. OPSIONAL (ISI JIKA WORKER SUDAH AKTIF): URL Cloudflare Worker AI Read-Only Batch 4
    AI_WORKER_URL: 'https://jdih-puskesmas-ai.sip-puskesmas-jambesari.workers.dev',

    // 3. Alamat Website GitHub Pages & Tautan Beranda Induk
    SITE_BASE_URL: 'https://puskesmasjambesari.github.io/jdih',
    HOME_PORTAL_URL: 'https://puskesmasjambesari.github.io/home/',

    // 4. Identitas Bawaan (otomatis diperbarui dari Referensi_Master GAS saat bootstrap)
    INSTANSI_NAMA: 'UPTD Puskesmas Jambesari',
    INSTANSI_PEMDA: 'Dinas Kesehatan Kabupaten Bondowoso',

    // 5. Batas Teknis & Keamanan
    MAX_UPLOAD_BYTES: 5 * 1024 * 1024, // 5 MB per berkas
    REQUEST_TIMEOUT_MS: 45000,         // 45 detik (cukup untuk upload Base64 / OCR)
    IDLE_TIMEOUT_MINUTES: 45,          // Auto-logout jika komputer bersama dibiarkan idle
    PAGE_SIZE: 12,                     // Jumlah kartu per halaman katalog

    // 6. Proxy URL TQM AI
    TQM_AI_PROXY_URL: 'https://puskesmas-tqm-ai.sip-puskesmas-jambesari.workers.dev',
    
    // 7. PDF.js CDN (hanya dipakai saat pratinjau PDF & baca nomor surat halaman 1)
    PDFJS_WORKER_SRC: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
  };

  /**
   * Utilitas Global Aman & Serbaguna
   */
  const Utils = {
    escapeHtml: function (str) {
      return String(str === null || str === undefined ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    formatDateID: function (ymd) {
      if (!ymd) return '-';
      const s = String(ymd).substring(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      const p = s.split('-');
      return parseInt(p[2], 10) + ' ' + bulan[parseInt(p[1], 10) - 1] + ' ' + p[0];
    },

    formatDateTimeID: function (iso) {
      if (!iso) return '-';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      return d.toLocaleString('id-ID', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    },

    formatSizeKB: function (kb) {
      const n = Number(kb || 0);
      if (n <= 0) return '-';
      if (n >= 1024) return (n / 1024).toFixed(2) + ' MB';
      return n + ' KB';
    },

    getUrlParam: function (name) {
      const params = new URLSearchParams(window.location.search);
      return params.get(name);
    },

    statusBadgeHtml: function (status) {
      const st = String(status || '').toUpperCase();
      const map = {
        AKTIF: { cls: 'badge-aktif', label: 'AKTIF' },
        DRAF: { cls: 'badge-draf', label: 'DRAF' },
        INAKTIF: { cls: 'badge-inaktif', label: 'INAKTIF' },
        KADALUARSA: { cls: 'badge-kadaluarsa', label: 'KADALUARSA' },
        DIHAPUS: { cls: 'badge-dihapus', label: 'DIHAPUS' }
      };
      const cfg = map[st] || { cls: 'badge-inaktif', label: st || '-' };
      return '<span class="badge ' + cfg.cls + '">' + Utils.escapeHtml(cfg.label) + '</span>';
    },

    klasifikasiBadgeHtml: function (klas) {
      const k = String(klas || 'BIASA').toUpperCase();
      const map = {
        BIASA: { cls: 'badge-biasa', label: 'Biasa (Publik)' },
        TERBATAS: { cls: 'badge-terbatas', label: 'Terbatas' },
        RAHASIA: { cls: 'badge-rahasia', label: 'Rahasia' },
        SANGAT_RAHASIA: { cls: 'badge-sangat-rahasia', label: 'Sangat Rahasia' }
      };
      const cfg = map[k] || map.BIASA;
      return '<span class="badge ' + cfg.cls + '">' + cfg.label + '</span>';
    },

    showToast: function (message, type) {
      let container = document.getElementById('toastContainer');
      if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
      }
      const el = document.createElement('div');
      el.className = 'toast toast-' + (type || 'info');
      el.textContent = message;
      container.appendChild(el);
      setTimeout(function () {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.25s ease';
        setTimeout(function () { el.remove(); }, 280);
      }, 4000);
    },

    setLoading: function (show, message) {
      let overlay = document.getElementById('globalLoadingOverlay');
      if (!show) {
        if (overlay) overlay.classList.add('hidden');
        return;
      }
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'globalLoadingOverlay';
        overlay.className = 'loading-overlay';
        overlay.innerHTML = '<div class="spinner"></div><div id="globalLoadingText">Memproses...</div>';
        document.body.appendChild(overlay);
      }
      const txt = overlay.querySelector('#globalLoadingText');
      if (txt) txt.textContent = message || 'Memuat data dari server...';
      overlay.classList.remove('hidden');
    },

    readFileAsBase64: function (file) {
      return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onload = function () {
          const result = String(reader.result || '');
          const idx = result.indexOf('base64,');
          resolve(idx !== -1 ? result.substring(idx + 7) : result);
        };
        reader.onerror = function () {
          reject(new Error('Gagal membaca berkas: ' + file.name));
        };
        reader.readAsDataURL(file);
      });
    },

    downloadBase64File: function (base64, fileName, mimeType) {
      const bin = atob(base64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: mimeType || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'dokumen';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    },

    base64ToUint8Array: function (base64) {
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    },

    buildVerifyUrl: function (tahun, docId) {
      const base = CONFIG.SITE_BASE_URL.replace(/\/$/, '');
      return base + '/index.html?verify=' + encodeURIComponent(docId) + '&tahun=' + encodeURIComponent(tahun);
    },

    buildQrImageUrl: function (text) {
      return 'https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=4&data=' + encodeURIComponent(text);
    }
  };

  // Inisialisasi Namespace Global & State Bersama
  global.JDIH = global.JDIH || {};
  global.JDIH.CONFIG = CONFIG;
  global.JDIH.Utils = Utils;
  global.JDIH.State = {
    bootstrap: null,
    activeYear: null,
    years: [],
    referensi: {},
    standards: [],
    activeStandard: null,
    documents: []
  };
})(window);
