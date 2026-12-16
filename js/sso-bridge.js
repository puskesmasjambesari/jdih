/**
 * ============================================================================
 * FILE: js/sso-bridge.js (Modul Baru v4.0)
 * 1. Single Sign-On (SSO) Same-Origin via localStorage (PKM_ECOSYSTEM_SESSION)
 *    sehingga 1 login berlaku lintas Portal JDIH & seluruh aplikasi generator
 *    di origin puskesmasjambesari.github.io
 * 2. Helper 3 Flag Granular Independen pada JDIH.Auth:
 *    - hasSdmVerifier()       (flag_verifikator_sdm)
 *    - hasStaticVault()       (flag_brankas_statis)
 *    - hasDataDasarEditor()   (flag_editor_data_dasar)
 *    - canOpenAdminPanel()
 * 3. Laci Navigasi Aplikasi "⊞ Ekosistem" (ECOSYSTEM_APP)
 * 4. Mesin Viewer PDF Privat Ber-Watermark + QR Code Pojok Kanan Bawah
 *    (untuk File Kepegawaian, Brankas Statis, Cuti, Aset & BA) + Unduh Utuh
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;
  if (!JDIH) return;

  const SSO_KEY = 'PKM_ECOSYSTEM_SESSION';
  const DEFAULT_TTL_SEC = 21600; // 6 jam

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
        origin: 'JDIH_PUSKESMAS_V4'
      };
      localStorage.setItem(SSO_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  function clearSsoSession() {
    try { localStorage.removeItem(SSO_KEY); } catch (e) {}
  }

  /* ==========================================================================
   * 2. PATCH NON-DESTRUKTIF PADA JDIH.Auth & JDIH.API (ZERO-DISRUPTION)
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
      if (u && sso && sso.user && u.user_id === sso.user.user_id) {
        return Object.assign({}, sso.user, u);
      }
      return u || (sso ? sso.user : null);
    };

    JDIH.Auth.syncVerifiedUser = function (user) {
      if (typeof origSyncUser === 'function') origSyncUser(user);
      const tok = JDIH.Auth.getToken();
      if (tok && user) writeSsoSession(tok, user, null);
    };

    JDIH.Auth.clearLocalSession = function () {
      if (typeof origClear === 'function') origClear();
      clearSsoSession();
    };

    JDIH.Auth.logout = function (redirectUrl) {
      clearSsoSession();
      if (typeof origLogout === 'function') return origLogout(redirectUrl);
    };

    JDIH.Auth.isLoggedIn = function () {
      return Boolean(JDIH.Auth.getToken());
    };

    JDIH.Auth.isSuperAdmin = function () {
      const u = JDIH.Auth.getUser();
      return Boolean(u && String(u.role).toUpperCase() === 'SUPER_ADMIN');
    };

    JDIH.Auth.isJdihAdmin = function () {
      const u = JDIH.Auth.getUser();
      return Boolean(u && (u.role === 'ADMIN' || u.role === 'SUPER_ADMIN'));
    };

    JDIH.Auth.hasSdmVerifier = function () {
      const u = JDIH.Auth.getUser();
      if (!u) return false;
      return u.role === 'SUPER_ADMIN' || String(u.flag_verifikator_sdm || 'TIDAK').toUpperCase() === 'YA';
    };

    JDIH.Auth.hasStaticVault = function () {
      const u = JDIH.Auth.getUser();
      if (!u) return false;
      return u.role === 'SUPER_ADMIN' || String(u.flag_brankas_statis || 'TIDAK').toUpperCase() === 'YA';
    };

    JDIH.Auth.hasDataDasarEditor = function () {
      const u = JDIH.Auth.getUser();
      if (!u) return false;
      return u.role === 'SUPER_ADMIN' || String(u.flag_editor_data_dasar || 'TIDAK').toUpperCase() === 'YA';
    };

    JDIH.Auth.canOpenAdminPanel = function () {
      return (
        JDIH.Auth.isJdihAdmin() ||
        JDIH.Auth.hasSdmVerifier() ||
        JDIH.Auth.hasStaticVault() ||
        JDIH.Auth.hasDataDasarEditor()
      );
    };

    JDIH.Auth._v4SsoPatched = true;
  }

  // Tangkap hasil login otomatis untuk disimpan ke SSO same-origin
  if (JDIH.API && typeof JDIH.API.call === 'function' && !JDIH.API._v4CallPatched) {
    const origCall = JDIH.API.call;
    JDIH.API.call = async function (action, payload, options) {
      const res = await origCall(action, payload, options);
      if (action === 'login' && res && res.token) {
        writeSsoSession(res.token, res.user, res.expires_in);
      } else if (action === 'logout') {
        clearSsoSession();
      }
      return res;
    };
    JDIH.API._v4CallPatched = true;
  }

  /* ==========================================================================
   * 3. LACI NAVIGASI APLIKASI "⊞ EKOSISTEM" (SIAP INTEGRASI GENERATOR v5.0)
   * ========================================================================== */

  function getEcosystemApps() {
    const refs = (JDIH.State && JDIH.State.referensi && JDIH.State.referensi.ECOSYSTEM_APP) || [];
    const active = refs
      .filter(function (a) {
        return String(a.aktif || 'YA').toUpperCase() === 'YA' && /^https?:\/\//i.test(String(a.keterangan || '').trim());
      })
      .map(function (a) {
        return { kode: a.kode, nama: a.nilai, url: String(a.keterangan).trim() };
      });

    if (active.length > 0) return active;
    return [
      { kode: 'APP_HOME', nama: 'Portal Utama Puskesmas', url: 'https://puskesmasjambesari.github.io/home/' },
      { kode: 'APP_GEN_SOP', nama: 'Generator SOP AP', url: 'https://puskesmasjambesari.github.io/sop/' },
      { kode: 'APP_GEN_REGULASI', nama: 'Generator Regulasi (SK/Pedoman/Panduan)', url: 'https://puskesmasjambesari.github.io/regulasi/' },
      { kode: 'APP_GEN_KAK', nama: 'Generator KAP & KAK', url: 'https://puskesmasjambesari.github.io/generator-kak-puskesmas/' },
      { kode: 'APP_GEN_TQM', nama: 'Generator Perencanaan (TQM/RUK/RPK)', url: 'https://puskesmasjambesari.github.io/perencanaan/' },
      { kode: 'APP_GEN_LAPORAN', nama: 'Generator Laporan Kegiatan & Akreditasi', url: 'https://puskesmasjambesari.github.io/laporan/' }
    ];
  }

  function mountAppSwitcher(targetActionsEl) {
    if (!targetActionsEl || targetActionsEl.querySelector('#ecoAppSwitcherWrap')) return;
    const U = JDIH.Utils;

    const wrap = document.createElement('div');
    wrap.id = 'ecoAppSwitcherWrap';
    wrap.style.cssText = 'position:relative;display:inline-block;';
    wrap.innerHTML = [
      '<button type="button" class="btn btn-ghost-light btn-sm" id="btnEcoAppSwitcher" title="Pindah cepat ke aplikasi lain dalam 1 ekosistem Puskesmas">⊞ Ekosistem</button>',
      '<div id="ecoAppDrawer" class="hidden" style="position:absolute;right:0;top:calc(100% + 6px);width:290px;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 12px 28px rgba(15,23,42,0.18);z-index:250;padding:10px;"></div>'
    ].join('');

    targetActionsEl.insertBefore(wrap, targetActionsEl.firstChild);

    const btn = wrap.querySelector('#btnEcoAppSwitcher');
    const drawer = wrap.querySelector('#ecoAppDrawer');

    function renderAppsList() {
      const apps = getEcosystemApps();
      drawer.innerHTML = [
        '<div style="font-size:11.5px;font-weight:800;color:#0f4c5c;padding:2px 6px 8px 6px;border-bottom:1px solid #e2e8f0;margin-bottom:6px;">⊞ Ekosistem Digital Puskesmas (1 Akun SSO)</div>',
        '<div style="display:flex;flex-direction:column;gap:4px;">',
        '  <a href="./data-dasar.html" style="display:block;padding:7px 9px;border-radius:7px;text-decoration:none;color:#0f172a;font-size:12.5px;font-weight:600;background:#f0fdf4;border:1px solid #bbf7d0;">🏥 Data Dasar &amp; Profil Puskesmas</a>',
        apps.map(function (a) {
          return '<a href="' + U.escapeHtml(a.url) + '" target="_blank" rel="noopener noreferrer" style="display:block;padding:7px 9px;border-radius:7px;text-decoration:none;color:#334155;font-size:12.5px;font-weight:600;background:#f8fafc;border:1px solid #e2e8f0;">🔗 ' + U.escapeHtml(a.nama) + '</a>';
        }).join(''),
        '</div>'
      ].join('');
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      renderAppsList();
      drawer.classList.toggle('hidden');
    });

    document.addEventListener('click', function (e) {
      if (!wrap.contains(e.target)) drawer.classList.add('hidden');
    });
  }

  /* ==========================================================================
   * 4. VIEWER PDF PRIVAT BER-WATERMARK + QR POJOK KANAN BAWAH & UNDUH UTUH
   *    (Digunakan oleh Pilar 2 Kepegawaian & Pilar 3 Brankas Statis)
   * ========================================================================== */

  const privViewerState = {
    pdfDoc: null,
    streamData: null,
    meta: null,
    qrImage: null,
    zoomMode: '100',
    rendering: false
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
      if (img1) return img1;
      return tryOne('https://quickchart.io/qr?size=200&margin=1&text=' + encodeURIComponent(verifyUrl));
    });
  }

  function paintPrivateWatermarkAndQr(ctx, width, height, meta, qrImg) {
    const user = JDIH.Auth.getUser();
    const stampTime = new Date().toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const actorStr = user ? (user.nama_lengkap + ' (' + user.username_nip + ')') : 'Internal';
    const stFile = String((meta && meta.status_file) || 'AKTIF').toUpperCase();
    const stVerif = String((meta && meta.status_verifikasi) || '').toUpperCase();
    const labelKat = String((meta && meta.label_kategori) || 'DOKUMEN STATIS').toUpperCase();

    let diagText = '';
    let diagDanger = false;
    if (stFile === 'INAKTIF') {
      diagText = 'ARSIP INAKTIF — TIDAK BERLAKU';
      diagDanger = true;
    } else if (stVerif === 'MENUNGGU_VERIFIKASI') {
      diagText = 'MENUNGGU VERIFIKASI ADMIN SDM';
      diagDanger = true;
    } else if (stVerif === 'PERLU_PERBAIKAN') {
      diagText = 'PERLU PERBAIKAN — BELUM TERVERIFIKASI';
      diagDanger = true;
    } else if (stVerif === 'PENGAJUAN_HAPUS') {
      diagText = 'DALAM PENGAJUAN HAPUS';
      diagDanger = true;
    }

    ctx.save();

    // 1. Cap Diagonal Status (bila non-aktif / belum terverifikasi)
    if (diagText) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-32 * Math.PI / 180);
      const fontSize = Math.max(18, Math.round(width / 22));
      ctx.font = 'bold ' + fontSize + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = diagDanger ? 'rgba(185, 28, 28, 0.22)' : 'rgba(15, 76, 92, 0.14)';
      ctx.strokeStyle = diagDanger ? 'rgba(185, 28, 28, 0.28)' : 'rgba(15, 76, 92, 0.18)';
      ctx.lineWidth = Math.max(2, Math.round(width / 420));
      const m = ctx.measureText(diagText);
      const px = Math.round(fontSize * 0.65);
      const py = Math.round(fontSize * 0.42);
      ctx.strokeRect(-(m.width / 2) - px, -(fontSize / 2) - py, m.width + px * 2, fontSize + py * 2);
      ctx.fillText(diagText, 0, 0);
      ctx.restore();
      ctx.save();
    }

    // 2. QR Code Verifikasi di POJOK KANAN BAWAH setiap halaman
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

    // 3. Watermark "SALINAN TERKENDALI" di Pojok Kiri Bawah
    const footerText = 'SALINAN TERKENDALI [' + labelKat + ' • ' + stFile + '] — ' + actorStr + ' | ' + stampTime;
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
      '    <div>',
      '      <h3 id="pvTitle" style="margin:0;">Pratinjau Dokumen Terkendali</h3>',
      '      <div id="pvSub" style="font-size:11.5px;opacity:0.9;"></div>',
      '    </div>',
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
    U.setLoading(true, 'Menyiapkan halaman cetak ber-Watermark & QR Code resolusi tinggi...');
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
    if (!global.pdfjsLib) {
      U.showToast('Pustaka PDF.js belum dimuat.', 'error');
      return;
    }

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

    modal.querySelector('#pvDownloadRawBtn').classList.toggle('hidden', meta && meta.allow_original_download === false);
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

  /**
   * Helper panggilan Endpoint Vision OCR Cloudflare Worker (per halaman PDF absensi)
   */
  async function callVisionOcrAbsensi(payload) {
    const base = String((JDIH.CONFIG && JDIH.CONFIG.AI_WORKER_URL) || '').trim().replace(/\/+$/, '');
    if (!base || base.indexOf('PASTE_URL') !== -1) {
      throw new Error('URL Cloudflare Worker belum diisi pada js/config.js.');
    }
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 65000);
    try {
      const resp = await fetch(base + '/ocr-absensi-vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error((json && json.message) || ('Vision OCR gagal (HTTP ' + resp.status + ')'));
      }
      return json;
    } catch (err) {
      if (err.name === 'AbortError') throw new Error('Waktu tunggu Vision OCR habis (>65 detik).');
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  JDIH.Ecosystem = {
    readSsoSession: readSsoSession,
    writeSsoSession: writeSsoSession,
    clearSsoSession: clearSsoSession,
    getEcosystemApps: getEcosystemApps,
    mountAppSwitcher: mountAppSwitcher,
    openPrivatePdfViewer: openPrivatePdfViewer,
    downloadOriginalPdf: downloadOriginalPdf,
    callVisionOcrAbsensi: callVisionOcrAbsensi
  };
})(window);
