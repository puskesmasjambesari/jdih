/**
 * ============================================================================
 * FILE: js/viewer.js
 * Penampil PDF.js Terkendali (Secure Streaming Base64), Zoom (Fit Lebar,
 * 75%, 85%, 100% default), Watermark Dinamis, Cap Status Inaktif/Kadaluarsa,
 * Cetak Langsung (Watermark Menyatu ke Canvas) & Unduh Terkendali
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const viewerState = {
    pdfDoc: null,
    docMeta: null,
    streamData: null,
    zoomMode: '100', // 'fit' | '75' | '85' | '100' (default 100%)
    rendering: false
  };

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
      '    <div class="viewer-controls">',
      '      <span style="font-size:12px;color:#cbd5e1;">Zoom:</span>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" data-zoom="fit">Fit Lebar</button>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" data-zoom="75">75%</button>',
      '      <button type="button" class="btn btn-ghost-light btn-xs" data-zoom="85">85%</button>',
      '      <button type="button" class="btn btn-accent btn-xs" data-zoom="100">100%</button>',
      '      <span id="viewerPageInfo" style="margin-left:8px;font-size:12px;color:#e2e8f0;"></span>',
      '    </div>',
      '    <div class="viewer-controls">',
      '      <button type="button" class="btn btn-ghost-light btn-sm" id="viewerPrintBtn">🖨️ Cetak Langsung</button>',
      '      <button type="button" class="btn btn-accent btn-sm" id="viewerDownloadBtn">⬇️ Unduh PDF</button>',
      '    </div>',
      '  </div>',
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

    modal.querySelector('#viewerPrintBtn').addEventListener('click', function () {
      printCurrentDocument();
    });

    modal.querySelector('#viewerDownloadBtn').addEventListener('click', function () {
      if (!viewerState.streamData || !viewerState.streamData.can_download) {
        JDIH.Utils.showToast('Unduhan file asli dikunci untuk dokumen klasifikasi ini.', 'warning');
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
    const stage = document.getElementById('viewerStage');
    if (stage) stage.innerHTML = '';
  }

  /**
   * Menghitung teks Watermark & Cap Diagonal berdasarkan klasifikasi, status, dan identitas user
   */
  function getWatermarkConfig(docMeta) {
    const user = JDIH.Auth.getUser();
    const klas = String(docMeta.klasifikasi_keamanan || 'BIASA').toUpperCase();
    const status = String(docMeta.status_berkas || 'AKTIF').toUpperCase();
    const stampTime = new Date().toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    let footerText = '';
    if (klas !== 'BIASA' || user) {
      const actorStr = user
        ? (user.nama_lengkap + ' (' + user.username_nip + ')')
        : 'Portal JDIH Publik';
      footerText = 'SALINAN TERKENDALI [' + klas + '] — ' + actorStr + ' | ' + stampTime;
    }

    let diagonalText = '';
    let isDangerStamp = false;
    if (status === 'INAKTIF' || status === 'KADALUARSA') {
      diagonalText = 'DOKUMEN ' + status + ' — HANYA ARSIP';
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
   * Menggambar watermark langsung ke dalam Canvas (sehingga ikut tercetak permanen saat print)
   */
  function paintWatermarkOnCanvas(ctx, width, height, wm) {
    ctx.save();
    if (wm.diagonalText) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-32 * Math.PI / 180);
      const fontSize = Math.max(18, Math.round(width / 22));
      ctx.font = 'bold ' + fontSize + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = wm.isDangerStamp ? 'rgba(185, 28, 28, 0.22)' : 'rgba(15, 76, 92, 0.14)';
      ctx.strokeStyle = wm.isDangerStamp ? 'rgba(185, 28, 28, 0.28)' : 'rgba(15, 76, 92, 0.18)';
      ctx.lineWidth = 2;
      const metrics = ctx.measureText(wm.diagonalText);
      const padX = 18;
      const padY = 12;
      ctx.strokeRect(-(metrics.width / 2) - padX, -(fontSize / 2) - padY, metrics.width + padX * 2, fontSize + padY * 2);
      ctx.fillText(wm.diagonalText, 0, 0);
      ctx.restore();
      ctx.save();
    }

    if (wm.footerText) {
      const fSize = Math.max(10, Math.round(width / 68));
      ctx.font = fSize + 'px monospace';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(wm.footerText, 14, height - 10);
    }
    ctx.restore();
  }

  /**
   * Membuka pratinjau PDF (dan otomatis memicu cetak bila intent === 'print')
   */
  async function openViewer(docMeta, fileType, intent) {
    const U = JDIH.Utils;
    if (!global.pdfjsLib) {
      U.showToast('Pustaka PDF.js gagal dimuat. Periksa koneksi internet Anda.', 'error');
      return;
    }

    const modal = ensureViewerModal();
    const stage = modal.querySelector('#viewerStage');
    const dlBtn = modal.querySelector('#viewerDownloadBtn');
    const type = fileType || 'pdf_sah';

    U.setLoading(true, 'Mengalirkan berkas aman dari server...');
    try {
      const stream = await JDIH.API.call('stream_file', {
        doc_id: docMeta.doc_id,
        file_type: type,
        intent: intent || 'view'
      });

      viewerState.docMeta = Object.assign({}, docMeta, {
        status_berkas: stream.status_berkas || docMeta.status_berkas,
        klasifikasi_keamanan: stream.klasifikasi_keamanan || docMeta.klasifikasi_keamanan
      });
      viewerState.streamData = stream;
      viewerState.zoomMode = '100';

      modal.querySelector('#viewerDocTitle').textContent = stream.judul_dokumen || docMeta.judul_dokumen;
      modal.querySelector('#viewerDocSub').textContent =
        (stream.nomor_dokumen || 'Tanpa Nomor') + ' • ' + stream.file_name + ' (' + U.formatSizeKB(stream.size_kb) + ')';

      if (stream.can_download) {
        dlBtn.classList.remove('hidden');
      } else {
        dlBtn.classList.add('hidden');
      }

      updateZoomButtons(modal);
      modal.classList.remove('hidden');
      stage.innerHTML = '<div style="color:#ffffff;padding:24px;">Merender halaman PDF...</div>';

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

        let scale = 1.25; // 100% nyaman dibaca di layar desktop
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
        paintWatermarkOnCanvas(ctx, canvas.width, canvas.height, wm);

        wrapper.appendChild(canvas);
        stage.appendChild(wrapper);
      }
    } finally {
      viewerState.rendering = false;
    }
  }

  /**
   * Cetak Langsung PDF dari Browser dengan Watermark Tertanam di Setiap Halaman
   */
  async function printCurrentDocument() {
    if (!viewerState.pdfDoc) return;
    const U = JDIH.Utils;
    U.setLoading(true, 'Menyiapkan halaman cetak beresolusi tinggi...');

    try {
      let printRoot = document.getElementById('printAreaRoot');
      if (!printRoot) {
        printRoot = document.createElement('div');
        printRoot.id = 'printAreaRoot';
        document.body.appendChild(printRoot);
      }
      printRoot.innerHTML = '';

      const wm = getWatermarkConfig(viewerState.docMeta);
      const printScale = 1.8; // Resolusi tajam untuk cetak A4/F4

      for (let pageNum = 1; pageNum <= viewerState.pdfDoc.numPages; pageNum++) {
        const page = await viewerState.pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: printScale });

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        await page.render({ canvasContext: ctx, viewport: viewport }).promise;
        paintWatermarkOnCanvas(ctx, canvas.width, canvas.height, wm);

        const pageDiv = document.createElement('div');
        pageDiv.className = 'print-pdf-page';
        const img = document.createElement('img');
        img.src = canvas.toDataURL('image/jpeg', 0.92);
        pageDiv.appendChild(img);
        printRoot.appendChild(pageDiv);
      }

      U.setLoading(false);
      setTimeout(function () {
        window.print();
      }, 250);
    } catch (err) {
      U.setLoading(false);
      U.showToast('Gagal menyiapkan cetak: ' + err.message, 'error');
    }
  }

  /**
   * Unduh Langsung Berkas (PDF Sah / PDF Draf / CSV Master) sesuai RBAC
   */
  async function downloadDirect(docMeta, fileType) {
    const U = JDIH.Utils;
    const type = fileType || 'pdf_sah';

    // Jika dokumen publik aktif & punya tautan langsung, tetap bisa unduh cepat atau via stream
    U.setLoading(true, 'Menyiapkan unduhan berkas...');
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
