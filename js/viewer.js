/**
 * ============================================================================
 * FILE: js/viewer.js (Versi Utuh v3.0)
 * Hybrid PDF Viewer & Direct Print Engine:
 * - View Ber-Watermark & Cetak Langsung: PDF.js + Watermark "SALINAN TERKENDALI"
 *   (pojok kiri bawah) + Cap Diagonal Status + QR Code Verifikasi di Pojok
 *   Kanan Bawah Setiap Halaman (CORS-safe untuk cetak resolusi tinggi)
 * - Pengunjung Publik Anonim (BIASA + AKTIF + Boleh Unduh): Mode Cepat Drive
 *   dengan tombol cepat "View Ber-Watermark & QR" & cetak otomatis ber-QR
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const viewerState = {
    pdfDoc: null,
    docMeta: null,
    fileType: 'pdf_sah',
    streamData: null,
    qrImage: null,
    verifyUrl: '',
    zoomMode: '100',
    mode: 'pdfjs', // 'fast_public' | 'pdfjs'
    rendering: false
  };

  /**
   * Mode Cepat Drive hanya dipakai untuk pratinjau awal pengunjung publik anonim
   * pada dokumen BIASA + AKTIF + boleh unduh.
   * Pegawai/Admin login, dokumen dikunci unduh, arsip, serta semua proses Cetak
   * otomatis menggunakan jalur PDF.js Ber-Watermark + QR Code per halaman.
   */
  function isEligibleFastPublicPdf(docMeta, fileType, intent) {
    if (!docMeta || fileType !== 'pdf_sah') return false;
    if (intent === 'print' || intent === 'watermark') return false;
    if (!docMeta.can_download_pdf_sah) return false;
    if (JDIH.Auth && typeof JDIH.Auth.isLoggedIn === 'function' && JDIH.Auth.isLoggedIn()) {
      return false;
    }
    const klas = String(docMeta.klasifikasi_keamanan || '').toUpperCase();
    const status = String(docMeta.status_berkas || '').toUpperCase();
    return klas === 'BIASA' && status === 'AKTIF' && Boolean(docMeta.public_preview_url);
  }

  /**
   * Memuat gambar QR Code yang aman untuk kanvas cetak (anti canvas-tainting CORS)
   */
  function loadCorsImage(url, timeoutMs) {
    return new Promise(function (resolve) {
      if (!url) { resolve(null); return; }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      let done = false;

      const finish = function (res) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(res);
      };

      const timer = setTimeout(function () { finish(null); }, timeoutMs || 4500);

      img.onload = function () {
        // Verifikasi bahwa kanvas tidak terkena taint CORS sebelum dipakai cetak
        try {
          const testCanvas = document.createElement('canvas');
          testCanvas.width = 4;
          testCanvas.height = 4;
          const tctx = testCanvas.getContext('2d');
          tctx.drawImage(img, 0, 0, 4, 4);
          testCanvas.toDataURL('image/png');
          finish(img);
        } catch (e) {
          finish(null);
        }
      };

      img.onerror = function () { finish(null); };
      img.src = url;
    });
  }

  async function loadQrImageForCanvas(verifyUrl) {
    if (!verifyUrl) return null;
    const primaryUrl = JDIH.Utils.buildQrImageUrl(verifyUrl);
    const img1 = await loadCorsImage(primaryUrl, 4500);
    if (img1) return img1;

    // Fallback server QR kedua jika server pertama lambat/diblokir
    const fallbackUrl = 'https://quickchart.io/qr?size=200&margin=1&text=' + encodeURIComponent(verifyUrl);
    return await loadCorsImage(fallbackUrl, 4500);
  }

  function ensureViewerModal() {
    let modal = document.getElementById('jdihPdfViewerModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'jdihPdfViewerModal';
    modal.className = 'modal-backdrop hidden';
    modal.innerHTML = [
      '<div class="modal-box modal-xl" style="height:92vh;">',
      '  <div class="modal-header">',
      '    <div>',
      '      <h3 id="viewerDocTitle" style="margin:0;">Pratinjau Dokumen</h3>',
      '      <div id="viewerDocSub" style="font-size:11.5px;opacity:0.88;"></div>',
      '    </div>',
      '    <button type="button" class="modal-close" id="viewerCloseBtn">&times;</button>',
      '  </div>',
      '  <div class="viewer-toolbar">',
      '    <div class="viewer-controls" id="viewerZoomControls">',
      '      <span style="font-size:12px;color:#cbd5e1;">Zoom:</span>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" data-zoom="fit">Fit Lebar</button>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" data-zoom="75">75%</button>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" data-zoom="85">85%</button>',
      '      <button type="button" class="btn btn-accent btn-xs" data-zoom="100">100%</button>',
      '      <span id="viewerPageInfo" style="margin-left:8px;font-size:12px;color:#e2e8f0;"></span>',
      '      <span class="viewer-fast-pill" style="margin-left:6px;" title="Setiap halaman dibubuhi Watermark Salinan Terkendali & QR Code Verifikasi">🛡️ Watermark + QR Aktif</span>',
      '    </div>',
      '    <div class="viewer-controls hidden" id="viewerFastControls">',
      '      <span class="viewer-fast-pill">⚡ Mode Cepat Publik (Direct Preview)</span>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" id="viewerSwitchPdfJsBtn">🛡️ View Ber-Watermark &amp; QR</button>',
      '    </div>',
      '    <div class="viewer-controls">',
      '      <button type="button" class="btn btn-ghost-light btn-sm" id="viewerPrintBtn">🖨️ Cetak Ber-Watermark &amp; QR</button>',
      '      <button type="button" class="btn btn-accent btn-sm" id="viewerDownloadBtn">⬇️ Unduh PDF</button>',
      '    </div>',
      '  </div>',
      '  <div id="viewerPinBanner" class="viewer-pin-bar hidden"></div>',
      '  <div class="viewer-stage" id="viewerStage"></div>',
      '</div>'
    ].join('');
    document.body.appendChild(modal);

    modal.querySelector('#viewerCloseBtn').addEventListener('click', closeViewer);
    modal.querySelectorAll('button[data-zoom]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        viewerState.zoomMode = btn.dataset.zoom;
        updateZoomButtons(modal);
        renderAllPages();
      });
    });

    modal.querySelector('#viewerSwitchPdfJsBtn').addEventListener('click', function () {
      if (viewerState.docMeta) {
        openSecurePdfJsViewer(viewerState.docMeta, viewerState.fileType, 'watermark');
      }
    });

    modal.querySelector('#viewerPrintBtn').addEventListener('click', function () {
      if (viewerState.mode === 'fast_public' && viewerState.docMeta) {
        openSecurePdfJsViewer(viewerState.docMeta, viewerState.fileType, 'print');
      } else {
        printCurrentDocument();
      }
    });

    modal.querySelector('#viewerDownloadBtn').addEventListener('click', function () {
      if (viewerState.mode === 'fast_public' && viewerState.docMeta && viewerState.docMeta.can_download_pdf_sah && viewerState.docMeta.public_download_url) {
        triggerDirectUrlDownload(viewerState.docMeta.public_download_url, viewerState.docMeta.nama_file_pdf_sah);
        return;
      }
      if (!viewerState.streamData || !viewerState.streamData.can_download) {
        JDIH.Utils.showToast('Unduhan file asli dikunci untuk dokumen ini. Gunakan tombol Cetak Ber-Watermark & QR.', 'warning');
        return;
      }
      JDIH.Utils.downloadBase64File(
        viewerState.streamData.base64,
        viewerState.streamData.file_name,
        viewerState.streamData.mime_type
      );
      JDIH.Utils.showToast('Mengunduh ' + viewerState.streamData.file_name, 'success');
    });

    return modal;
  }

  function updateZoomButtons(modal) {
    modal.querySelectorAll('button[data-zoom]').forEach(function (b) {
      if (b.dataset.zoom === viewerState.zoomMode) {
        b.classList.remove('btn-ghost-light');
        b.classList.add('btn-accent');
      } else {
        b.classList.remove('btn-accent');
        b.classList.add('btn-ghost-light');
      }
    });
  }

  function closeViewer() {
    const modal = document.getElementById('jdihPdfViewerModal');
    if (modal) modal.classList.add('hidden');
    viewerState.pdfDoc = null;
    viewerState.streamData = null;
    viewerState.qrImage = null;
    viewerState.verifyUrl = '';
    const stage = document.getElementById('viewerStage');
    if (stage) stage.innerHTML = '';
  }

  function renderViewerPinBanner(modal, docMeta) {
    const pinEl = modal.querySelector('#viewerPinBanner');
    if (!pinEl) return;
    const st = String((docMeta && docMeta.status_berkas) || 'AKTIF').toUpperCase();
    if (st === 'KADALUARSA') {
      pinEl.className = 'viewer-pin-bar viewer-pin-kadaluarsa';
      pinEl.textContent = '📌 PIN ARSIP: DOKUMEN INI TELAH KADALUARSA (' +
        JDIH.Utils.formatDateID(docMeta.tanggal_kadaluarsa) + ') — TIDAK BERLAKU UNTUK PELAYANAN';
    } else if (st === 'INAKTIF') {
      pinEl.className = 'viewer-pin-bar viewer-pin-inaktif';
      pinEl.textContent = '📌 PIN ARSIP: DOKUMEN INI BERSTATUS INAKTIF (SUDAH DITARIK / DIGANTI VERSI BARU)';
    } else if (st === 'DRAF') {
      pinEl.className = 'viewer-pin-bar viewer-pin-draf';
      pinEl.textContent = '📌 DRAF DOKUMEN: BELUM DISAHKAN — BUKAN DOKUMEN BERLAKU';
    } else {
      pinEl.className = 'viewer-pin-bar hidden';
      pinEl.textContent = '';
    }
  }

  function triggerDirectUrlDownload(url, fileName) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (fileName) a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    JDIH.Utils.showToast('Memulai unduhan langsung ' + (fileName || 'PDF') + '...', 'success');
  }

  /**
   * Konfigurasi Watermark Salinan Terkendali (selalu aktif pada View/Print PDF.js)
   */
  function getWatermarkConfig(docMeta) {
    const user = JDIH.Auth.getUser();
    const klas = String((docMeta && docMeta.klasifikasi_keamanan) || 'BIASA').toUpperCase();
    const status = String((docMeta && docMeta.status_berkas) || 'AKTIF').toUpperCase();
    const isDownloadLocked = docMeta && docMeta.can_download_pdf_sah === false;
    const stampTime = new Date().toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    const actorStr = user ? (user.nama_lengkap + ' (' + user.username_nip + ')') : 'Portal JDIH Publik';
    const lockNote = isDownloadLocked ? ' | CETAK TERKENDALI' : '';
    const revStr = docMeta && docMeta.nomor_revisi ? (' | Rev.' + String(docMeta.nomor_revisi).padStart(2, '0')) : '';
    const footerText = 'SALINAN TERKENDALI [' + klas + lockNote + ']' + revStr + ' — ' + actorStr + ' | ' + stampTime;

    let diagonalText = '';
    let isDangerStamp = false;
    if (status === 'KADALUARSA') {
      diagonalText = 'DOKUMEN KADALUARSA — TIDAK BERLAKU';
      isDangerStamp = true;
    } else if (status === 'INAKTIF') {
      diagonalText = 'DOKUMEN INAKTIF — HANYA ARSIP';
      isDangerStamp = true;
    } else if (status === 'DRAF') {
      diagonalText = 'DRAF — BELUM DISAHKAN';
      isDangerStamp = true;
    } else if (klas === 'RAHASIA' || klas === 'SANGAT_RAHASIA') {
      diagonalText = klas.replace('_', ' ') + ' — ' + (user ? user.username_nip : 'INTERNAL');
      isDangerStamp = false;
    }

    return { footerText: footerText, diagonalText: diagonalText, isDangerStamp: isDangerStamp };
  }

  /**
   * Membubuhkan Watermark Diagonal (jika ada), Teks "SALINAN TERKENDALI" di kiri bawah,
   * serta QR Code Verifikasi Dokumen di POJOK KANAN BAWAH setiap halaman
   */
  function paintWatermarkAndQrOnCanvas(ctx, width, height, wm, qrImage, docMeta) {
    ctx.save();

    // 1. Cap Diagonal Status / Rahasia di tengah halaman
    if (wm.diagonalText) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-32 * Math.PI / 180);
      const fontSize = Math.max(18, Math.round(width / 22));
      ctx.font = 'bold ' + fontSize + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = wm.isDangerStamp ? 'rgba(185, 28, 28, 0.22)' : 'rgba(15, 76, 92, 0.14)';
      ctx.strokeStyle = wm.isDangerStamp ? 'rgba(185, 28, 28, 0.28)' : 'rgba(15, 76, 92, 0.18)';
      ctx.lineWidth = Math.max(2, Math.round(width / 420));
      const metrics = ctx.measureText(wm.diagonalText);
      const padX = Math.round(fontSize * 0.7);
      const padY = Math.round(fontSize * 0.45);
      ctx.strokeRect(-(metrics.width / 2) - padX, -(fontSize / 2) - padY, metrics.width + padX * 2, fontSize + padY * 2);
      ctx.fillText(wm.diagonalText, 0, 0);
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

    // Latar putih semi-solid agar QR selalu tajam dan mudah dipindai kamera HP
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = 'rgba(15, 76, 92, 0.6)';
    ctx.lineWidth = Math.max(1, Math.round(width / 700));
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    if (qrImage) {
      ctx.drawImage(qrImage, boxX + boxPad, boxY + boxPad, qrSize, qrSize);
    } else {
      ctx.fillStyle = '#0f4c5c';
      ctx.font = 'bold ' + Math.max(8, Math.round(qrSize * 0.15)) + 'px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VERIFIKASI', boxX + boxW / 2, boxY + boxPad + qrSize * 0.38);
      ctx.fillText(String((docMeta && docMeta.doc_id) || '').slice(-8), boxX + boxW / 2, boxY + boxPad + qrSize * 0.65);
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold ' + labelFont + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('CEK STATUS QR', boxX + boxW / 2, boxY + boxH - Math.max(2, Math.round(boxPad * 0.45)));

    // 3. Teks Watermark "SALINAN TERKENDALI" di Pojok Kiri Bawah (dibatasi agar tidak menabrak QR)
    if (wm.footerText) {
      const fSize = Math.max(9, Math.round(width / 74));
      ctx.font = 'bold ' + fSize + 'px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      const textY = height - pad;
      const maxFooterW = Math.max(120, boxX - pad * 2);
      const measuredW = Math.min(maxFooterW, ctx.measureText(wm.footerText).width);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.fillRect(pad - 3, textY - fSize - 2, measuredW + 6, fSize + 4);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillText(wm.footerText, pad, textY, maxFooterW);
    }

    ctx.restore();
  }

  /**
   * Entry Point Utama
   */
  async function openViewer(docMeta, fileType, intent) {
    const type = fileType || 'pdf_sah';
    if (isEligibleFastPublicPdf(docMeta, type, intent || 'view')) {
      openFastPublicPreview(docMeta, type);
      return;
    }
    await openSecurePdfJsViewer(docMeta, type, intent || 'view');
  }

  function openFastPublicPreview(docMeta, fileType) {
    const U = JDIH.Utils;
    const modal = ensureViewerModal();
    const stage = modal.querySelector('#viewerStage');

    viewerState.mode = 'fast_public';
    viewerState.docMeta = docMeta;
    viewerState.fileType = fileType;
    viewerState.pdfDoc = null;
    viewerState.streamData = null;
    viewerState.qrImage = null;

    modal.querySelector('#viewerDocTitle').textContent = docMeta.judul_dokumen || 'Dokumen Publik';
    modal.querySelector('#viewerDocSub').textContent =
      (docMeta.nomor_dokumen || 'Tanpa Nomor') + ' • ' + (docMeta.nama_file_pdf_sah || 'PDF Sah Publik') +
      (docMeta.ukuran_total_kb ? ' (' + U.formatSizeKB(docMeta.ukuran_total_kb) + ')' : '');

    modal.querySelector('#viewerZoomControls').classList.add('hidden');
    modal.querySelector('#viewerFastControls').classList.remove('hidden');

    const dlBtn = modal.querySelector('#viewerDownloadBtn');
    if (docMeta.can_download_pdf_sah) dlBtn.classList.remove('hidden');
    else dlBtn.classList.add('hidden');

    renderViewerPinBanner(modal, docMeta);
    stage.style.padding = '8px';
    stage.innerHTML = '<iframe class="viewer-iframe-frame" src="' + U.escapeHtml(docMeta.public_preview_url) + '" allow="autoplay" title="Pratinjau PDF Publik"></iframe>';
    modal.classList.remove('hidden');
  }

  async function openSecurePdfJsViewer(docMeta, fileType, intent) {
    const U = JDIH.Utils;
    if (!global.pdfjsLib) {
      U.showToast('Pustaka PDF.js gagal dimuat. Periksa koneksi internet Anda.', 'error');
      return;
    }

    const modal = ensureViewerModal();
    const stage = modal.querySelector('#viewerStage');
    const dlBtn = modal.querySelector('#viewerDownloadBtn');
    const type = fileType || 'pdf_sah';

    U.setLoading(true, 'Mengalirkan berkas aman & menyiapkan QR Code halaman...');
    try {
      const targetYear = Number(docMeta.tahun_dokumen || JDIH.State.activeYear || new Date().getFullYear());
      const verifyUrl = U.buildVerifyUrl(targetYear, docMeta.doc_id);

      // Jalankan stream berkas & muat gambar QR secara paralel agar cepat
      const [stream, qrImg] = await Promise.all([
        JDIH.API.call('stream_file', {
          doc_id: docMeta.doc_id,
          file_type: type,
          intent: intent === 'print' ? 'print' : 'view'
        }),
        loadQrImageForCanvas(verifyUrl)
      ]);

      viewerState.mode = 'pdfjs';
      viewerState.fileType = type;
      viewerState.qrImage = qrImg;
      viewerState.verifyUrl = verifyUrl;
      viewerState.docMeta = Object.assign({}, docMeta, {
        status_berkas: stream.status_berkas || docMeta.status_berkas,
        klasifikasi_keamanan: stream.klasifikasi_keamanan || docMeta.klasifikasi_keamanan,
        can_download_pdf_sah: stream.can_download
      });
      viewerState.streamData = stream;
      viewerState.zoomMode = '100';

      modal.querySelector('#viewerDocTitle').textContent = stream.judul_dokumen || docMeta.judul_dokumen;
      modal.querySelector('#viewerDocSub').textContent =
        (stream.nomor_dokumen || 'Tanpa Nomor') + ' • ' + stream.file_name + ' (' + U.formatSizeKB(stream.size_kb) + ')';

      modal.querySelector('#viewerZoomControls').classList.remove('hidden');
      modal.querySelector('#viewerFastControls').classList.add('hidden');
      if (stream.can_download) dlBtn.classList.remove('hidden');
      else dlBtn.classList.add('hidden');

      renderViewerPinBanner(modal, viewerState.docMeta);
      updateZoomButtons(modal);
      stage.style.padding = '18px';
      modal.classList.remove('hidden');
      stage.innerHTML = '<div style="color:#ffffff;padding:24px;">Merender halaman PDF ber-Watermark &amp; QR Code...</div>';

      global.pdfjsLib.GlobalWorkerOptions.workerSrc = JDIH.CONFIG.PDFJS_WORKER_SRC;
      const bytes = U.base64ToUint8Array(stream.base64);
      viewerState.pdfDoc = await global.pdfjsLib.getDocument({ data: bytes }).promise;

      modal.querySelector('#viewerPageInfo').textContent = viewerState.pdfDoc.numPages + ' Halaman';
      await renderAllPages();

      if (intent === 'print') {
        setTimeout(function () { printCurrentDocument(); }, 350);
      }
    } catch (err) {
      U.showToast(err.message || 'Gagal membuka pratinjau dokumen.', 'error');
    } finally {
      U.setLoading(false);
    }
  }

  async function renderAllPages() {
    if (!viewerState.pdfDoc || viewerState.rendering) return;
    viewerState.rendering = true;

    const stage = document.getElementById('viewerStage');
    stage.innerHTML = '';

    const wm = getWatermarkConfig(viewerState.docMeta);
    const availableWidth = Math.max(320, stage.clientWidth - 48);

    try {
      for (let pageNum = 1; pageNum <= viewerState.pdfDoc.numPages; pageNum++) {
        const page = await viewerState.pdfDoc.getPage(pageNum);
        const baseViewport = page.getViewport({ scale: 1.0 });

        let scale = 1.25;
        if (viewerState.zoomMode === 'fit') {
          scale = availableWidth / baseViewport.width;
        } else {
          const pct = Number(viewerState.zoomMode || 100) / 100;
          scale = 1.25 * pct;
        }

        const viewport = page.getViewport({ scale: scale });
        const wrapper = document.createElement('div');
        wrapper.className = 'pdf-page-wrapper';

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        await page.render({ canvasContext: ctx, viewport: viewport }).promise;
        paintWatermarkAndQrOnCanvas(ctx, canvas.width, canvas.height, wm, viewerState.qrImage, viewerState.docMeta);

        wrapper.appendChild(canvas);
        stage.appendChild(wrapper);
      }
    } finally {
      viewerState.rendering = false;
    }
  }

  async function printCurrentDocument() {
    if (!viewerState.pdfDoc) return;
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

      const wm = getWatermarkConfig(viewerState.docMeta);
      const printScale = 1.8;

      for (let pageNum = 1; pageNum <= viewerState.pdfDoc.numPages; pageNum++) {
        const page = await viewerState.pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: printScale });

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        await page.render({ canvasContext: ctx, viewport: viewport }).promise;
        paintWatermarkAndQrOnCanvas(ctx, canvas.width, canvas.height, wm, viewerState.qrImage, viewerState.docMeta);

        const pageDiv = document.createElement('div');
        pageDiv.className = 'print-pdf-page';
        const img = document.createElement('img');
        img.src = canvas.toDataURL('image/jpeg', 0.92);
        pageDiv.appendChild(img);
        printRoot.appendChild(pageDiv);
      }

      U.setLoading(false);
      setTimeout(function () { window.print(); }, 250);
    } catch (err) {
      U.setLoading(false);
      U.showToast('Gagal menyiapkan cetak: ' + err.message, 'error');
    }
  }

  async function downloadDirect(docMeta, fileType) {
    const U = JDIH.Utils;
    const type = fileType || 'pdf_sah';

    if (type === 'pdf_sah' && !docMeta.can_download_pdf_sah) {
      U.showToast('Unduhan file asli dikunci untuk dokumen ini. Gunakan tombol Lihat atau Cetak Ber-Watermark & QR.', 'warning');
      return;
    }

    if (
      type === 'pdf_sah' &&
      String(docMeta.klasifikasi_keamanan || '').toUpperCase() === 'BIASA' &&
      String(docMeta.status_berkas || '').toUpperCase() === 'AKTIF' &&
      docMeta.public_download_url
    ) {
      triggerDirectUrlDownload(docMeta.public_download_url, docMeta.nama_file_pdf_sah);
      return;
    }

    U.setLoading(true, 'Menyiapkan unduhan berkas aman...');
    try {
      const stream = await JDIH.API.call('stream_file', {
        doc_id: docMeta.doc_id,
        file_type: type,
        intent: 'download'
      });
      U.downloadBase64File(stream.base64, stream.file_name, stream.mime_type);
      U.showToast('Mengunduh ' + stream.file_name, 'success');
    } catch (err) {
      U.showToast(err.message || 'Gagal mengunduh berkas.', 'error');
    } finally {
      U.setLoading(false);
    }
  }

  JDIH.Viewer = {
    open: openViewer,
    close: closeViewer,
    downloadDirect: downloadDirect
  };
})(window);
