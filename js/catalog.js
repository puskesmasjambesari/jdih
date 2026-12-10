/**
 * ============================================================================
 * FILE: js/catalog.js
 * Mesin Katalog Dokumen, Filter Multi-Kriteria, Klaster ILP Pills, Paginasi,
 * Modal Detail + Riwayat Versi (Version Stacking), QR Verifikasi & Read Receipt
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  function buildStatusPinHtml(d) {
    const st = String((d && d.status_berkas) || '').toUpperCase();
    if (st === 'KADALUARSA') {
      return '<div class="doc-pin-banner doc-pin-kadaluarsa">📌 PIN KADALUARSA — Masa berlaku habis (' +
        JDIH.Utils.formatDateID(d.tanggal_kadaluarsa) + '). Hanya untuk arsip, tidak berlaku di layanan.</div>';
    }
    if (st === 'INAKTIF') {
      return '<div class="doc-pin-banner doc-pin-inaktif">📌 PIN INAKTIF — Dokumen telah ditarik atau digantikan versi terbaru.</div>';
    }
    if (st === 'DRAF') {
      return '<div class="doc-pin-banner doc-pin-draf">📌 DRAF — Belum disahkan Kepala Puskesmas.</div>';
    }
    return '';
  }
  
  function createCatalogController(opts) {
    const cfg = Object.assign({
      pillsEl: null,
      searchEl: null,
      jenisEl: null,
      klasifikasiEl: null,
      statusEl: null,
      resetBtnEl: null,
      gridEl: null,
      paginationEl: null,
      countEl: null,
      isInternal: false,
      defaultStatus: 'ALL',
      pageSize: JDIH.CONFIG.PAGE_SIZE || 12
    }, opts || {});

    const state = {
      allDocs: [],
      filteredDocs: [],
      selectedKlaster: 'ALL',
      page: 1
    };

    function populateFilterOptions() {
      const refs = JDIH.State.referensi || {};

      // 1. Pintasan Filter Klaster ILP
      if (cfg.pillsEl) {
        const klasters = refs.KLASTER || [];
        let html = '<button type="button" class="pill-btn' + (state.selectedKlaster === 'ALL' ? ' active' : '') + '" data-klaster="ALL">Semua Klaster</button>';
        klasters.forEach(function (k) {
          const val = JDIH.Utils.escapeHtml(k.nilai);
          const act = state.selectedKlaster === k.nilai ? ' active' : '';
          html += '<button type="button" class="pill-btn' + act + '" data-klaster="' + val + '">' + val + '</button>';
        });
        cfg.pillsEl.innerHTML = html;

        cfg.pillsEl.querySelectorAll('.pill-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            state.selectedKlaster = btn.dataset.klaster || 'ALL';
            state.page = 1;
            cfg.pillsEl.querySelectorAll('.pill-btn').forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
            applyFilters();
          });
        });
      }

      // 2. Dropdown Jenis Dokumen
      if (cfg.jenisEl) {
        const jenisList = refs.JENIS_DOKUMEN || [];
        cfg.jenisEl.innerHTML = '<option value="ALL">Semua Jenis Dokumen</option>' +
          jenisList.map(function (j) {
            return '<option value="' + JDIH.Utils.escapeHtml(j.nilai) + '">' + JDIH.Utils.escapeHtml(j.nilai) + '</option>';
          }).join('');
      }

      // 3. Dropdown Klasifikasi Keamanan (khusus portal internal)
      if (cfg.klasifikasiEl) {
        cfg.klasifikasiEl.innerHTML = [
          '<option value="ALL">Semua Klasifikasi</option>',
          '<option value="BIASA">Biasa (Publik / JDIH)</option>',
          '<option value="TERBATAS">Terbatas (Internal)</option>',
          '<option value="RAHASIA">Rahasia</option>',
          '<option value="SANGAT_RAHASIA">Sangat Rahasia</option>'
        ].join('');
      }
    }

    function setDocuments(docs) {
      state.allDocs = Array.isArray(docs) ? docs : [];
      state.page = 1;
      applyFilters();
    }

    function applyFilters() {
      const q = cfg.searchEl ? cfg.searchEl.value.trim().toLowerCase() : '';
      const jenis = cfg.jenisEl ? cfg.jenisEl.value : 'ALL';
      const klas = cfg.klasifikasiEl ? cfg.klasifikasiEl.value : 'ALL';
      const status = cfg.statusEl ? cfg.statusEl.value : 'ALL';

      state.filteredDocs = state.allDocs.filter(function (d) {
        if (state.selectedKlaster !== 'ALL' && String(d.klaster) !== state.selectedKlaster) return false;
        if (jenis !== 'ALL' && String(d.jenis_dokumen) !== jenis) return false;
        if (klas !== 'ALL' && String(d.klasifikasi_keamanan).toUpperCase() !== klas) return false;
        if (status !== 'ALL') {
          if (status === 'EXPIRING') {
            if (!d.expiring_soon) return false;
          } else if (status === 'AKREDITASI') {
            if (String(d.is_akreditasi).toUpperCase() !== 'YA') return false;
          } else if (String(d.status_berkas).toUpperCase() !== status) {
            return false;
          }
        }
        if (q) {
          const hay = [
            d.nomor_dokumen, d.judul_dokumen, d.jenis_dokumen,
            d.klaster, d.sub_unit_program, d.kode_akreditasi, d.ringkasan_isi
          ].join(' ').toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      render();
    }

    function render() {
      const total = state.filteredDocs.length;
      const totalPages = Math.max(1, Math.ceil(total / cfg.pageSize));
      if (state.page > totalPages) state.page = totalPages;

      const start = (state.page - 1) * cfg.pageSize;
      const pageItems = state.filteredDocs.slice(start, start + cfg.pageSize);

      if (cfg.countEl) {
        cfg.countEl.textContent = 'Menampilkan ' + pageItems.length + ' dari ' + total + ' dokumen (Total tersedia: ' + state.allDocs.length + ')';
      }

      if (!cfg.gridEl) return;

      if (pageItems.length === 0) {
        cfg.gridEl.innerHTML = [
          '<div class="empty-state" style="grid-column:1/-1;">',
          '  <div style="font-size:28px;margin-bottom:6px;">📂</div>',
          '  <strong>Tidak ada dokumen yang cocok dengan filter saat ini.</strong>',
          '  <div class="form-hint">Coba ubah kata kunci pencarian, pilih klaster lain, atau ganti tahun dokumen di bilah atas.</div>',
          '</div>'
        ].join('');
        renderPagination(total, totalPages);
        return;
      }

      const U = JDIH.Utils;
      cfg.gridEl.innerHTML = pageItems.map(function (d) {
        const akredBadge = d.is_akreditasi === 'YA' && d.kode_akreditasi
          ? '<span class="badge badge-akred" title="Kode Instrumen Akreditasi">🏅 ' + U.escapeHtml(d.kode_akreditasi) + (d.jenis_bukti_akreditasi ? ' (' + U.escapeHtml(d.jenis_bukti_akreditasi) + ')' : '') + '</span>'
          : '';
        const expBadge = d.expiring_soon
          ? '<span class="badge badge-warning" title="Mendekati masa tinjauan/kadaluarsa">⏳ ' + d.days_to_expiry + ' hr lagi</span>'
          : '';
        const verBadge = d.version_count > 1
          ? '<span class="badge badge-rdows" title="Memiliki riwayat revisi">' + d.version_count + ' Versi</span>'
          : '';

        const btnView = d.has_pdf_sah
          ? '<button type="button" class="btn btn-primary btn-sm" data-act="view" data-id="' + U.escapeHtml(d.doc_id) + '">👁️ Lihat</button>'
          : '';
        const btnPrint = d.has_pdf_sah
          ? '<button type="button" class="btn btn-outline btn-sm" data-act="print" data-id="' + U.escapeHtml(d.doc_id) + '">🖨️ Cetak</button>'
          : '';
        const btnDl = (d.has_pdf_sah && d.can_download_pdf_sah)
          ? '<button type="button" class="btn btn-accent btn-sm" data-act="download" data-id="' + U.escapeHtml(d.doc_id) + '">⬇️ Unduh</button>'
          : (d.has_pdf_sah ? '<span class="badge badge-rahasia" title="Unduh file asli dikunci oleh kebijakan klasifikasi">🔒 View Only</span>' : '');

        return [
          '<article class="doc-card' + cardExtraCls + '">',
     '  <div>',
     '    ' + buildStatusPinHtml(d),
          '    <div class="doc-card-top">',
          '      <span class="doc-number">' + U.escapeHtml(d.nomor_dokumen || 'Tanpa Nomor') + '</span>',
          '      <div style="display:flex;gap:4px;flex-wrap:wrap;">',
          '        ' + U.statusBadgeHtml(d.status_berkas),
          '        ' + U.klasifikasiBadgeHtml(d.klasifikasi_keamanan),
          '      </div>',
          '    </div>',
          '    <h3 class="doc-title">' + U.escapeHtml(d.judul_dokumen) + '</h3>',
          '    <div class="doc-meta" style="margin-top:8px;">',
          '      <span>📁 ' + U.escapeHtml(d.jenis_dokumen) + '</span>',
          '      <span>🏷️ ' + U.escapeHtml(d.klaster) + '</span>',
          '      <span>🔄 Rev. ' + U.escapeHtml(d.nomor_revisi) + '</span>',
          '      <span>📅 Terbit: ' + U.formatDateID(d.tanggal_terbit) + '</span>',
          (d.tanggal_kadaluarsa ? '<span>🗓️ Berlaku s.d.: ' + U.formatDateID(d.tanggal_kadaluarsa) + '</span>' : ''),
          '    </div>',
          '    <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;">',
          '      ' + akredBadge + expBadge + verBadge,
          '    </div>',
          '  </div>',
          '  <div class="doc-actions">',
          '    ' + btnView + btnPrint + btnDl,
          '    <button type="button" class="btn btn-outline btn-sm" data-act="detail" data-id="' + U.escapeHtml(d.doc_id) + '">ℹ️ Detail & Versi</button>',
          '  </div>',
          '</article>'
        ].join('');
      }).join('');

      // Bind aksi pada setiap kartu
      const cardExtraCls = d.status_berkas === 'KADALUARSA'
     ? ' doc-card-expired'
     : (d.status_berkas === 'INAKTIF' ? ' doc-card-inactive' : '');
   const btnDl = (d.has_pdf_sah && d.can_download_pdf_sah)
     ? '<button type="button" class="btn btn-accent btn-sm" data-act="download" data-id="' + U.escapeHtml(d.doc_id) + '">⬇️ Unduh</button>'
     : (d.has_pdf_sah ? '<span class="badge badge-terbatas" title="Unduh dikunci; gunakan Lihat atau Cetak Ber-Watermark">🔒 Cetak Saja</span>' : '');
      cfg.gridEl.querySelectorAll('button[data-act]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const act = btn.dataset.act;
          const docId = btn.dataset.id;
          const doc = state.allDocs.find(function (x) { return x.doc_id === docId; });
          if (!doc) return;

          if (act === 'view') {
            JDIH.Viewer.open(doc, 'pdf_sah', 'view');
          } else if (act === 'print') {
            JDIH.Viewer.open(doc, 'pdf_sah', 'print');
          } else if (act === 'download') {
            JDIH.Viewer.downloadDirect(doc, 'pdf_sah');
          } else if (act === 'detail') {
            openDetailModal(docId, JDIH.State.activeYear);
          }
        });
      });

      renderPagination(total, totalPages);
    }

    function renderPagination(total, totalPages) {
      if (!cfg.paginationEl) return;
      if (total <= cfg.pageSize) {
        cfg.paginationEl.innerHTML = '';
        return;
      }

      let btns = '';
      btns += '<button type="button" class="btn btn-outline btn-sm" ' + (state.page <= 1 ? 'disabled' : '') + ' data-p="' + (state.page - 1) + '">‹ Sebelumnya</button>';
      const startP = Math.max(1, state.page - 2);
      const endP = Math.min(totalPages, state.page + 2);
      for (let p = startP; p <= endP; p++) {
        btns += '<button type="button" class="btn ' + (p === state.page ? 'btn-primary' : 'btn-outline') + ' btn-sm" data-p="' + p + '">' + p + '</button>';
      }
      btns += '<button type="button" class="btn btn-outline btn-sm" ' + (state.page >= totalPages ? 'disabled' : '') + ' data-p="' + (state.page + 1) + '">Berikutnya ›</button>';

      cfg.paginationEl.innerHTML = '<div class="form-hint">Halaman <strong>' + state.page + '</strong> dari <strong>' + totalPages + '</strong> (' + total + ' dokumen)</div>' +
        '<div class="page-buttons">' + btns + '</div>';

      cfg.paginationEl.querySelectorAll('button[data-p]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.page = Number(b.dataset.p);
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });
    }

    function bindEvents() {
      let searchTimer = null;
      if (cfg.searchEl) {
        cfg.searchEl.addEventListener('input', function () {
          clearTimeout(searchTimer);
          searchTimer = setTimeout(function () {
            state.page = 1;
            applyFilters();
          }, 180);
        });
      }
      [cfg.jenisEl, cfg.klasifikasiEl, cfg.statusEl].forEach(function (el) {
        if (el) {
          el.addEventListener('change', function () {
            state.page = 1;
            applyFilters();
          });
        }
      });
      if (cfg.resetBtnEl) {
        cfg.resetBtnEl.addEventListener('click', function () {
          state.selectedKlaster = 'ALL';
          state.page = 1;
          if (cfg.searchEl) cfg.searchEl.value = '';
          if (cfg.jenisEl) cfg.jenisEl.value = 'ALL';
          if (cfg.klasifikasiEl) cfg.klasifikasiEl.value = 'ALL';
          if (cfg.statusEl) cfg.statusEl.value = cfg.defaultStatus || 'ALL';
          populateFilterOptions();
          applyFilters();
        });
      }
    }

    populateFilterOptions();
    bindEvents();

    return {
      refreshOptions: populateFilterOptions,
      setDocuments: setDocuments,
      applyFilters: applyFilters,
      getFilteredDocs: function () { return state.filteredDocs; }
    };
  }

  /**
   * Modal Detail Dokumen + Riwayat Versi (Version Stacking) + QR Verifikasi + Konfirmasi Baca
   */
  async function openDetailModal(docId, tahun) {
    const U = JDIH.Utils;
    U.setLoading(true, 'Memuat detail & riwayat versi dokumen...');
    try {
      const targetYear = Number(tahun || JDIH.State.activeYear);
      const res = await JDIH.API.call('get_document_detail', { doc_id: docId }, { tahun: targetYear });
      const d = res.document;
      const versions = res.versions || [];
      const user = JDIH.Auth.getUser();
      const isAdmin = JDIH.Auth.isAdmin();

      let modal = document.getElementById('jdihDetailModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'jdihDetailModal';
        modal.className = 'modal-backdrop';
        document.body.appendChild(modal);
      }

      const verifyUrl = U.buildVerifyUrl(targetYear, d.doc_id);
      const qrImgUrl = U.buildQrImageUrl(verifyUrl);

      const readReceiptSection = (user && d.status_berkas === 'AKTIF') ? [
        '<div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:#f0fdf4;border:1px solid #86efac;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">',
        '  <div><strong>Konfirmasi Baca Karyawan:</strong> ' + (res.user_has_read ? '<span style="color:#15803d;font-weight:700;">✅ Anda telah mengonfirmasi membaca dokumen ini.</span>' : 'Konfirmasikan bahwa Anda telah membaca & memahami dokumen terkendali ini.') + '</div>',
        (!res.user_has_read ? '<button type="button" class="btn btn-success btn-sm" id="btnConfirmRead">✅ Saya Telah Membaca Dokumen Ini</button>' : ''),
        '</div>'
      ].join('') : '';

      const adminFilesHtml = isAdmin ? [
        '<div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:#f8fafc;border:1px solid var(--border);">',
        '  <div style="font-weight:700;margin-bottom:6px;color:var(--primary);">📦 Berkas Internal Admin (3 Format Tersimpan)</div>',
        '  <div style="display:flex;flex-wrap:wrap;gap:6px;">',
        (d.has_csv ? '<button type="button" class="btn btn-outline btn-sm" data-stream="csv">📄 Unduh CSV Master (' + U.escapeHtml(d.nama_file_csv) + ')</button>' : '<span class="badge badge-inaktif">CSV Master: Belum ada</span>'),
        (d.has_pdf_draft ? '<button type="button" class="btn btn-outline btn-sm" data-stream="pdf_draft">📝 Lihat PDF Draf (Sebelum Sah)</button>' : '<span class="badge badge-inaktif">PDF Draf: Belum ada</span>'),
        (d.has_pdf_sah ? '<button type="button" class="btn btn-primary btn-sm" data-stream="pdf_sah">📑 Lihat PDF Sah (Setelah Disahkan)</button>' : '<span class="badge badge-warning">PDF Sah: Belum diunggah</span>'),
        '  </div>',
        '</div>'
      ].join('') : '';

      const versionRows = versions.length > 0 ? versions.map(function (v) {
        const isCurrent = v.doc_id === d.doc_id;
        return [
          '<tr' + (isCurrent ? ' style="background:#eff6ff;"' : '') + '>',
          '  <td><strong>Rev. ' + U.escapeHtml(v.nomor_revisi) + '</strong>' + (isCurrent ? ' <span class="badge badge-draf">Dibuka</span>' : '') + '</td>',
          '  <td>' + U.escapeHtml(v.nomor_dokumen || '-') + '</td>',
          '  <td>' + U.statusBadgeHtml(v.status_berkas) + '</td>',
          '  <td>' + U.formatDateID(v.tanggal_terbit) + '</td>',
          '  <td>' + U.escapeHtml(v.keterangan_perubahan || '-') + '</td>',
          '  <td>',
          (v.has_pdf_sah ? '<button type="button" class="btn btn-outline btn-xs" data-ver-view="' + U.escapeHtml(v.doc_id) + '">Lihat PDF</button>' : '-'),
          '  </td>',
          '</tr>'
        ].join('');
      }).join('') : '<tr><td colspan="6" style="text-align:center;">Belum ada riwayat revisi sebelumnya.</td></tr>';

      modal.innerHTML = [
        '<div class="modal-box modal-lg">',
        '  <div class="modal-header">',
        '    <h3>📄 Detail Pengendalian Dokumen</h3>',
        '    <button type="button" class="modal-close" id="closeDetailModal">&times;</button>',
        '  </div>',
        '  <div class="modal-body">',
        '    ' + buildStatusPinHtml(d),
        '    <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px;">',
        '      <span class="doc-number">' + U.escapeHtml(d.nomor_dokumen || 'Tanpa Nomor') + '</span>',
        '      ' + U.statusBadgeHtml(d.status_berkas),
        '      ' + U.klasifikasiBadgeHtml(d.klasifikasi_keamanan),
        '      <span class="badge badge-rdows">Revisi ' + U.escapeHtml(d.nomor_revisi) + '</span>',
        '      <span class="badge badge-rdows">Tahun ' + targetYear + '</span>',
        '    </div>',
        '    <h2 style="margin:4px 0 12px 0;font-size:18px;color:var(--primary);">' + U.escapeHtml(d.judul_dokumen) + '</h2>',
        '    <div class="table-wrap">',
        '      <table class="data-table">',
        '        <tbody>',
        '          <tr><th style="width:210px;">Jenis Dokumen</th><td>' + U.escapeHtml(d.jenis_dokumen) + '</td></tr>',
        '          <tr><th>Klaster / Unit Program</th><td>' + U.escapeHtml(d.klaster) + (d.sub_unit_program ? ' — ' + U.escapeHtml(d.sub_unit_program) : '') + '</td></tr>',
        '          <tr><th>Tanggal Terbit / Efektif / Berlaku</th><td>Terbit: <strong>' + U.formatDateID(d.tanggal_terbit) + '</strong> | Efektif: <strong>' + U.formatDateID(d.tanggal_efektif) + '</strong> | Kadaluarsa: <strong>' + U.formatDateID(d.tanggal_kadaluarsa) + '</strong></td></tr>',
        '          <tr><th>Pemetaan Akreditasi</th><td>' + (d.is_akreditasi === 'YA'
          ? '<span class="badge badge-akred">' + U.escapeHtml(d.kode_akreditasi || 'Belum dipetakan') + '</span> ' +
            (d.jenis_bukti_akreditasi ? '<span class="badge badge-rdows">Bukti: ' + U.escapeHtml(d.jenis_bukti_akreditasi) + '</span> ' : '') +
            '<span class="form-hint">(Standar: ' + U.escapeHtml(d.standard_id) + ')</span>' +
            (d.riwayat_kode_standar_lama ? '<div class="form-hint">Riwayat standar lama: ' + U.escapeHtml(d.riwayat_kode_standar_lama) + '</div>' : '')
          : 'Bukan dokumen pemetaan akreditasi') + '</td></tr>',
        '          <tr><th>Ringkasan & Catatan Perubahan</th><td>' + U.escapeHtml(d.ringkasan_isi || '-') + (d.keterangan_perubahan ? '<div class="form-hint">Catatan perubahan: ' + U.escapeHtml(d.keterangan_perubahan) + '</div>' : '') + '</td></tr>',
        '          <tr><th>Lokasi Simpan Fisik & Ukuran</th><td>' + U.escapeHtml(d.lokasi_simpan_fisik || 'Arsip Digital Google Drive') + ' (' + U.formatSizeKB(d.ukuran_total_kb) + ')</td></tr>',
        '        </tbody>',
        '      </table>',
        '    </div>',
        '    ' + readReceiptSection,
        '    ' + adminFilesHtml,
        '    <div class="qr-card">',
        '      <img src="' + qrImgUrl + '" alt="QR Verifikasi Dokumen">',
        '      <div>',
        '        <div style="font-weight:700;color:var(--primary);">QR Code Verifikasi Keaslian Cetakan</div>',
        '        <div class="form-hint">Pindai QR ini pada cetakan dokumen di ruang layanan untuk memverifikasi apakah dokumen masih <strong>BERLAKU</strong> atau sudah <strong>INAKTIF/KADALUARSA</strong>.</div>',
        '        <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">',
        '          <a href="' + verifyUrl + '" target="_blank" rel="noopener" class="btn btn-outline btn-xs">🔗 Buka Tautan Verifikasi</a>',
        '          <button type="button" class="btn btn-outline btn-xs" id="btnCopyVerifyUrl">📋 Salin Tautan</button>',
        '        </div>',
        '      </div>',
        '    </div>',
        '    <div style="margin-top:16px;">',
        '      <h4 style="margin:0 0 8px 0;color:var(--primary);">🕒 Riwayat Versi Dokumen (' + versions.length + ')</h4>',
        '      <div class="table-wrap">',
        '        <table class="data-table">',
        '          <thead><tr><th>Revisi</th><th>Nomor</th><th>Status</th><th>Tgl Terbit</th><th>Catatan Perubahan</th><th>Aksi</th></tr></thead>',
        '          <tbody>' + versionRows + '</tbody>',
        '        </table>',
        '      </div>',
        '    </div>',
        '  </div>',
        '  <div class="modal-footer">',
        (d.has_pdf_sah ? '<button type="button" class="btn btn-primary" id="detailBtnView">👁️ Buka PDF</button>' : ''),
        (d.has_pdf_sah ? '<button type="button" class="btn btn-outline" id="detailBtnPrint">🖨️ Cetak Langsung</button>' : ''),
        (d.has_pdf_sah && d.can_download_pdf_sah ? '<button type="button" class="btn btn-accent" id="detailBtnDl">⬇️ Unduh PDF</button>' : ''),
        '    <button type="button" class="btn btn-outline" id="closeDetailModalFoot">Tutup</button>',
        '  </div>',
        '</div>'
      ].join('');

      modal.classList.remove('hidden');

      const closeFn = function () { modal.classList.add('hidden'); };
      modal.querySelector('#closeDetailModal').addEventListener('click', closeFn);
      modal.querySelector('#closeDetailModalFoot').addEventListener('click', closeFn);

      const copyBtn = modal.querySelector('#btnCopyVerifyUrl');
      if (copyBtn) {
        copyBtn.addEventListener('click', function () {
          navigator.clipboard.writeText(verifyUrl).then(function () {
            U.showToast('Tautan verifikasi QR disalin.', 'success');
          });
        });
      }

      const readBtn = modal.querySelector('#btnConfirmRead');
      if (readBtn) {
        readBtn.addEventListener('click', async function () {
          readBtn.disabled = true;
          try {
            await JDIH.API.call('confirm_read', { doc_id: d.doc_id }, { tahun: targetYear });
            U.showToast('Konfirmasi baca berhasil dicatat.', 'success');
            openDetailModal(d.doc_id, targetYear);
          } catch (err) {
            U.showToast(err.message, 'error');
            readBtn.disabled = false;
          }
        });
      }

      modal.querySelectorAll('button[data-stream]').forEach(function (b) {
        b.addEventListener('click', function () {
          const ft = b.dataset.stream;
          if (ft === 'csv') JDIH.Viewer.downloadDirect(d, 'csv');
          else JDIH.Viewer.open(d, ft, 'view');
        });
      });

      modal.querySelectorAll('button[data-ver-view]').forEach(function (b) {
        b.addEventListener('click', function () {
          const vDoc = versions.find(function (x) { return x.doc_id === b.dataset.verView; });
          if (vDoc) JDIH.Viewer.open(vDoc, 'pdf_sah', 'view');
        });
      });

      const vBtn = modal.querySelector('#detailBtnView');
      if (vBtn) vBtn.addEventListener('click', function () { JDIH.Viewer.open(d, 'pdf_sah', 'view'); });

      const pBtn = modal.querySelector('#detailBtnPrint');
      if (pBtn) pBtn.addEventListener('click', function () { JDIH.Viewer.open(d, 'pdf_sah', 'print'); });

      const dlBtn = modal.querySelector('#detailBtnDl');
      if (dlBtn) dlBtn.addEventListener('click', function () { JDIH.Viewer.downloadDirect(d, 'pdf_sah'); });
    } catch (err) {
      U.showToast(err.message || 'Gagal memuat detail dokumen.', 'error');
    } finally {
      U.setLoading(false);
    }
  }

  JDIH.Catalog = {
    create: createCatalogController,
    openDetailModal: openDetailModal
  };
})(window);
