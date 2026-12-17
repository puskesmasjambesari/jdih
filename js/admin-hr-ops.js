/**
 * ============================================================================
 * FILE: js/admin-hr-ops.js (Modul Baru v4.0 — Operasional SDM Verifikator)
 * 1. Absensi Bulanan:
 *    - Upload 3 File Terpisah (PNS / PPPK / Non-ASN) atau 1 File Gabungan
 *    - Page-by-Page Vision AI OCR (pdf.js -> JPEG -> /ocr-absensi-vision)
 *      untuk skala 40-120 karyawan multi-halaman
 *    - Impor CSV / Isi Cepat dari Daftar Pegawai
 *    - Meja Verifikasi Tabel 7 Kolom (Masuk, Ijin, Sakit, Cuti, Alpa, DL/Latih, Lain)
 *      + Cek Silang Hari Kerja Efektif & Log Cuti
 *    - Rekap Individu, Kelompok, Klaster/Unit & Total Puskesmas
 * 2. Pemantauan Karyawan Sedang Cuti (Aktif Hari Ini, 14 Hari Mendatang, Bentrok Unit)
 * 3. Pengendalian Aset Pegawai (Kendaraan/STNK/Pajak H-30, Laptop/SN, Upload & Cetak BAST)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const opsState = {
    periodeBulan: new Date().toISOString().slice(0, 7),
    profilesCache: [],
    lastRekapData: null,
    draftRows: [],
    draftMeta: { abs_file_id: '', hari_kerja: 22, sumber_data: 'OCR_VISION_VERIFIED', cuti_map: {} },
    lastAsetItems: []
  };

  async function ensureProfilesLoaded() {
    if (opsState.profilesCache.length > 0) return opsState.profilesCache;
    const res = await JDIH.API.call('list_hr_profiles', { scope: 'all', only_active: true });
    opsState.profilesCache = res.profiles || [];
    return opsState.profilesCache;
  }

  /**
   * ==========================================================================
   * 1. ABSENSI BULANAN (MULTI-FILE + PAGE-BY-PAGE VISION AI OCR + REKAP 7 KOLOM)
   * ==========================================================================
   */
  async function renderAbsensiSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat arsip &amp; rekap absensi bulanan (' + opsState.periodeBulan + ')...</div>';

    try {
      const [profiles, filesRes, rekapRes] = await Promise.all([
        ensureProfilesLoaded(),
        JDIH.API.call('list_absensi_files', { periode_bulan: opsState.periodeBulan }),
        JDIH.API.call('get_absensi_rekap', { scope: 'all', periode_bulan: opsState.periodeBulan })
      ]);

      opsState.lastRekapData = rekapRes;
      opsState.draftMeta.cuti_map = rekapRes.cuti_cross_check || {};
      const files = filesRes.files || [];
      const tot = rekapRes.puskesmas_totals || {};
      const items = rekapRes.items || [];

      const fileRows = files.length > 0 ? files.map(function (f) {
        return '<tr><td><span class="badge badge-akred">' + U.escapeHtml(f.kelompok_pegawai) + '</span></td>' +
          '<td><strong>' + U.escapeHtml(f.nama_file_pdf) + '</strong><div class="form-hint">' + f.jumlah_halaman + ' hal • ' + U.formatSizeKB(f.ukuran_kb) + ' • HKE: ' + f.hari_kerja_efektif + ' hr</div></td>' +
          '<td><span class="badge ' + (f.status_rekap === 'TERVERIFIKASI' ? 'badge-aktif' : 'badge-warning') + '">' + U.escapeHtml(f.status_rekap) + '</span></td>' +
          '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-primary btn-xs" data-abs-ocr="' + U.escapeHtml(f.abs_file_id) + '">🤖 Baca Vision OCR</button>' +
          '<button type="button" class="btn btn-outline btn-xs" data-abs-view="' + U.escapeHtml(f.abs_file_id) + '">👁️ PDF</button>' +
          '<button type="button" class="btn btn-danger btn-xs" data-abs-del="' + U.escapeHtml(f.abs_file_id) + '">🗑️</button>' +
          '</div></td></tr>';
      }).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:14px;">Belum ada berkas PDF absensi diunggah untuk periode ' + opsState.periodeBulan + '. Unggah 3 file (PNS, PPPK, Non-ASN) atau 1 file Gabungan.</td></tr>';

      const rekapRows = items.length > 0 ? items.map(function (r, idx) {
        const warnRow = (r.selisih_hari_kerja !== 0 || r.selisih_cuti) ? ' style="background:#fffbeb;"' : '';
        return '<tr' + warnRow + '><td style="text-align:center;">' + (idx + 1) + '</td>' +
          '<td><strong>' + U.escapeHtml(r.nama_lengkap) + '</strong><div class="form-hint"><span class="badge badge-draf">' + U.escapeHtml(r.status_kepegawaian) + '</span> ' + U.escapeHtml(r.klaster_unit || '') + '</div></td>' +
          '<td style="text-align:center;"><strong>' + r.jml_masuk + '</strong></td>' +
          '<td style="text-align:center;">' + r.jml_ijin + '</td>' +
          '<td style="text-align:center;">' + r.jml_sakit + '</td>' +
          '<td style="text-align:center;">' + r.jml_cuti + (r.selisih_cuti ? ' <span title="Log Cuti: ' + r.cuti_tercatat_log + ' hr">⚠️</span>' : '') + '</td>' +
          '<td style="text-align:center;color:' + (r.jml_alpa > 0 ? 'var(--danger)' : 'inherit') + ';">' + r.jml_alpa + '</td>' +
          '<td style="text-align:center;">' + r.jml_dinas_luar + '</td>' +
          '<td style="text-align:center;">' + r.jml_lain + (r.keterangan_lain ? '<div class="form-hint">' + U.escapeHtml(r.keterangan_lain) + '</div>' : '') + '</td>' +
          '<td style="text-align:center;"><strong>' + r.persen_kehadiran + '%</strong></td></tr>';
      }).join('') : '<tr><td colspan="10" style="text-align:center;color:var(--text-muted);padding:18px;">Belum ada rekap tersimpan untuk bulan ' + opsState.periodeBulan + '. Unggah PDF lalu jalankan <strong>🤖 Baca Vision OCR</strong>, impor CSV, atau klik <strong>📝 Isi Manual Pegawai</strong>.</td></tr>';

      const grpSummaryRows = (rekapRes.by_kelompok || []).map(function (g) {
        return '<tr><td><strong>' + U.escapeHtml(g.kelompok) + '</strong></td><td style="text-align:center;">' + g.pegawai + '</td><td style="text-align:center;">' + g.masuk + '</td><td style="text-align:center;">' + g.ijin + '</td><td style="text-align:center;">' + g.sakit + '</td><td style="text-align:center;">' + g.cuti + '</td><td style="text-align:center;">' + g.alpa + '</td><td style="text-align:center;">' + g.dinas_luar + '</td><td style="text-align:center;">' + g.lain + '</td></tr>';
      }).join('');

      bodyEl.innerHTML = [
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">',
        '  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">',
        '    <label style="font-weight:700;font-size:13px;">Periode Bulan:</label>',
        '    <input type="month" id="absPeriodeInp" class="input" style="width:170px;" value="' + U.escapeHtml(opsState.periodeBulan) + '">',
        '    <button type="button" class="btn btn-outline btn-sm" id="btnAbsLoadPeriode">🔄 Muat Periode</button>',
        '  </div>',
        '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        '    <button type="button" class="btn btn-primary btn-sm" id="btnAbsUploadPdf">📤 Unggah PDF Absensi (PNS/PPPK/Non-ASN/Gabungan)</button>',
        '    <button type="button" class="btn btn-outline btn-sm" id="btnAbsManualDraft">📝 Isi / Edit Tabel Rekap</button>',
        '    <button type="button" class="btn btn-outline btn-sm" id="btnAbsCsvImport">📥 Impor CSV</button>',
        '    <button type="button" class="btn btn-accent btn-sm" id="btnAbsExportCsv">📊 Ekspor CSV</button>',
        '    <button type="button" class="btn btn-primary btn-sm" id="btnAbsPrintRep">🖨️ Cetak Laporan Bulanan</button>',
        '  </div>',
        '</div>',

        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + (tot.total_pegawai || 0) + '</div><div class="stat-lbl">Pegawai Terekap</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + (tot.jml_masuk || 0) + ' / ' + (tot.jml_dinas_luar || 0) + '</div><div class="stat-lbl">Total Masuk / DL-Latih</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + (tot.jml_ijin || 0) + ' / ' + (tot.jml_sakit || 0) + ' / ' + (tot.jml_cuti || 0) + '</div><div class="stat-lbl">Ijin / Sakit / Cuti</div></div>',
        '  <div class="stat-card stat-red"><div class="stat-num">' + (tot.jml_alpa || 0) + ' / ' + (tot.jml_lain || 0) + '</div><div class="stat-lbl">Alpa / Absen Lain</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + (tot.persen_kehadiran_efektif || 0) + '%</div><div class="stat-lbl">Kehadiran Puskesmas</div></div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><div><h4 class="card-title">📄 Arsip Berkas PDF Absensi TTD Manual — ' + U.escapeHtml(opsState.periodeBulan) + ' (' + files.length + ' file)</h4><div class="form-hint">Mendukung 3 file terpisah (PNS, PPPK, Non-ASN) atau 1 file Gabungan multi-halaman (40–120 pegawai).</div></div></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Kelompok</th><th>Nama Berkas &amp; Halaman</th><th>Status Rekap</th><th>Aksi</th></tr></thead><tbody>' + fileRows + '</tbody></table></div></div>',
        '</div>',

        '<div id="absWorkbenchMount" class="hidden" style="margin-bottom:14px;"></div>',

        (grpSummaryRows ? '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">🏥 Ringkasan Rekap Tingkat Puskesmas per Kelompok Status (' + U.escapeHtml(opsState.periodeBulan) + ')</h4></div><div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Kelompok</th><th style="text-align:center;">Pegawai</th><th style="text-align:center;">Masuk</th><th style="text-align:center;">Ijin</th><th style="text-align:center;">Sakit</th><th style="text-align:center;">Cuti</th><th style="text-align:center;">Alpa</th><th style="text-align:center;">DL/Latih</th><th style="text-align:center;">Lain</th></tr></thead><tbody>' + grpSummaryRows + '</tbody></table></div></div></div>' : ''),

        '<div class="card">',
        '  <div class="card-header"><h4 class="card-title">👥 Rekap Absensi per Karyawan — ' + U.escapeHtml(opsState.periodeBulan) + ' (' + items.length + ' Pegawai)</h4></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>No</th><th>Nama &amp; Status</th><th style="text-align:center;">Masuk</th><th style="text-align:center;">Ijin</th><th style="text-align:center;">Sakit</th><th style="text-align:center;">Cuti</th><th style="text-align:center;">Alpa</th><th style="text-align:center;">DL/Latih</th><th style="text-align:center;">Lain</th><th style="text-align:center;">% Hadir</th></tr></thead><tbody>' + rekapRows + '</tbody></table></div></div>',
        '</div>'
      ].join('');

      bodyEl.querySelector('#btnAbsUploadPdf').addEventListener('click', function () {
        const pVal = bodyEl.querySelector('#absPeriodeInp')?.value;
        if (pVal) opsState.periodeBulan = pVal;
        openUploadAbsensiModal(bodyEl);
      });

      bodyEl.querySelector('#btnAbsUploadPdf').addEventListener('click', function () {
        openUploadAbsensiModal(bodyEl);
      });

      bodyEl.querySelector('#btnAbsManualDraft').addEventListener('click', async function () {
        const cutiMap = (opsState.lastRekapData && opsState.lastRekapData.cuti_cross_check) || {};
        const curProfiles = (profiles && profiles.length > 0) ? profiles : await ensureProfilesLoaded();
        if (items.length > 0) {
          opsState.draftRows = items.map(function (r) { return Object.assign({}, r, { needs_review: false }); });
          opsState.draftMeta = { abs_file_id: '', hari_kerja: items[0].hari_kerja_efektif || 25, sumber_data: 'MANUAL_EDIT', cuti_map: cutiMap };
        } else if (curProfiles.length > 0) {
          opsState.draftRows = curProfiles.map(function (p) {
            const cLog = cutiMap[p.user_id] || 0;
            return {
              user_id: p.user_id, username_nip: p.username_nip, nama_lengkap: p.nama_lengkap,
              status_kepegawaian: p.status_kepegawaian || 'NON_ASN', klaster_unit: p.klaster_unit || '',
              jml_masuk: Math.max(0, 25 - cLog), jml_ijin: 0, jml_sakit: 0, jml_cuti: cLog,
              jml_alpa: 0, jml_dinas_luar: 0, jml_lain: 0, keterangan_lain: '',
              confidence: 'HIGH', needs_review: false, notes: ''
            };
          });
          opsState.draftMeta = { abs_file_id: '', hari_kerja: 25, sumber_data: 'MANUAL_INPUT', cuti_map: cutiMap };
        } else {
          opsState.draftRows = [{
            user_id: '', username_nip: '', nama_lengkap: '', status_kepegawaian: 'NON_ASN',
            klaster_unit: '', jml_masuk: 25, jml_ijin: 0, jml_sakit: 0, jml_cuti: 0,
            jml_alpa: 0, jml_dinas_luar: 0, jml_lain: 0, keterangan_lain: '', needs_review: false, notes: ''
          }];
          opsState.draftMeta = { abs_file_id: '', hari_kerja: 25, sumber_data: 'MANUAL_INPUT', cuti_map: cutiMap };
        }
        renderVerificationWorkbench(bodyEl);
        const wb = bodyEl.querySelector('#absWorkbenchMount');
        if (wb) wb.scrollIntoView({ behavior: 'smooth', block: 'start' });
        U.showToast('Meja Verifikasi Tabel Rekap terbuka (' + opsState.draftRows.length + ' baris).', 'info');
      });

      bodyEl.querySelector('#btnAbsCsvImport').addEventListener('click', function () {
        openImportAbsensiCsv(bodyEl);
      });

      bodyEl.querySelector('#btnAbsExportCsv').addEventListener('click', function () {
        if (JDIH.ExportV4 && JDIH.ExportV4.exportAbsensiCsv) JDIH.ExportV4.exportAbsensiCsv(opsState.lastRekapData);
        else U.showToast('Modul cetak v4.0 akan aktif setelah Tahap 7 selesai dipasang.', 'info');
      });

      bodyEl.querySelector('#btnAbsPrintRep').addEventListener('click', function () {
        if (JDIH.ExportV4 && JDIH.ExportV4.printAbsensiReport) JDIH.ExportV4.printAbsensiReport(opsState.lastRekapData);
        else U.showToast('Modul cetak v4.0 akan aktif setelah Tahap 7 selesai dipasang.', 'info');
      });

      bodyEl.querySelectorAll('button[data-abs-view]').forEach(function (b) {
        b.addEventListener('click', async function () {
          U.setLoading(true, 'Membuka PDF arsip absensi...');
          try {
            const st = await JDIH.API.call('stream_absensi_file', { abs_file_id: b.dataset.absView });
            U.setLoading(false);
            await JDIH.Ecosystem.openPrivatePdfViewer(st, { doc_id: b.dataset.absView, nomor_dokumen: st.periode_bulan, judul_dokumen: 'Absensi ' + st.periode_bulan + ' (' + st.kelompok_pegawai + ')', label_kategori: 'ABSENSI BULANAN', status_file: 'AKTIF' }, false);
          } catch (err) { U.setLoading(false); U.showToast(err.message, 'error'); }
        });
      });

      bodyEl.querySelectorAll('button[data-abs-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Hapus berkas PDF absensi ini beserta baris rekap yang terikat padanya?')) return;
          U.setLoading(true, 'Menghapus arsip absensi...');
          try {
            await JDIH.API.call('delete_absensi_file', { abs_file_id: b.dataset.absDel });
            U.showToast('Berkas absensi dihapus.', 'success');
            await renderAbsensiSubTab(bodyEl);
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });

      bodyEl.querySelectorAll('button[data-abs-ocr]').forEach(function (b) {
        b.addEventListener('click', async function () {
          const fRec = files.find(function (x) { return x.abs_file_id === b.dataset.absOcr; });
          if (!fRec) return;
          U.setLoading(true, 'Mengunduh berkas PDF dari Drive untuk dipindai Vision OCR per halaman...');
          try {
            const st = await JDIH.API.call('stream_absensi_file', { abs_file_id: fRec.abs_file_id });
            const bytes = U.base64ToUint8Array(st.base64);
            U.setLoading(false);
            await runPageByPageVisionOcr(bytes, fRec, bodyEl);
          } catch (err) {
            U.setLoading(false);
            U.showToast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  function openUploadAbsensiModal(parentBodyEl) {
    const U = JDIH.Utils;
    let selectedFile = null;
    let modal = document.getElementById('adminUploadAbsModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminUploadAbsModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    modal.innerHTML = [
      '<div class="modal-box" style="max-width:560px;">',
      '  <div class="modal-header"><h3>📤 Unggah PDF Scan Absensi TTD Manual Bulanan</h3><button type="button" class="modal-close" id="closeUabM">&times;</button></div>',
      '  <form id="adminUploadAbsForm"><div class="modal-body">',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Periode Bulan *</label><input type="month" id="uabPeriode" class="input" required value="' + U.escapeHtml(opsState.periodeBulan) + '"></div>',
      '      <div class="form-group"><label class="form-label">Kelompok Pegawai *</label><select id="uabKel" class="select"><option value="PNS">File PNS / ASN</option><option value="PPPK">File PPPK</option><option value="NON_ASN">File Non-ASN / BLUD</option><option value="GABUNGAN">1 File Gabungan Semua Pegawai</option></select></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Hari Kerja Efektif Bulan Ini *</label><input type="number" id="uabHke" class="input" min="1" max="31" value="25" required><div class="form-hint">Untuk cek silang otomatis di Meja Verifikasi</div></div>',
      '      <div class="form-group"><label class="form-label">File PDF Scan Absensi (Maks. 5 MB) *</label><input type="file" id="uabPdf" class="input" accept=".pdf,application/pdf" required></div>',
      '    </div>',
      '    <div class="form-group"><label class="form-label">Catatan (Opsional)</label><input type="text" id="uabCatatan" class="input" placeholder="Misal: Scan lembar 1-3 lengkap TTD Kepala Puskesmas"></div>',
      '    <label style="font-size:13px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;"><input type="checkbox" id="uabRunOcrNow" checked> 🤖 Langsung jalankan Vision AI OCR per halaman setelah unggah</label>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelUabM">Batal</button><button type="submit" class="btn btn-primary" id="saveUabBtn">📤 Unggah &amp; Proses</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeUabM').addEventListener('click', closeFn);
    modal.querySelector('#cancelUabM').addEventListener('click', closeFn);

    modal.querySelector('#uabPdf').addEventListener('change', function () {
      const f = this.files && this.files[0];
      if (!f) { selectedFile = null; return; }
      if (!/\.pdf$/i.test(f.name) || f.size > 5 * 1024 * 1024) {
        U.showToast('Berkas harus format .pdf dan maksimal 5 MB.', 'error');
        this.value = '';
        selectedFile = null;
        return;
      }
      selectedFile = f;
    });

    modal.querySelector('#adminUploadAbsForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!selectedFile) return;

      const periode = modal.querySelector('#uabPeriode').value;
      const kel = modal.querySelector('#uabKel').value;
      const hke = Number(modal.querySelector('#uabHke').value || 25);
      const runNow = modal.querySelector('#uabRunOcrNow').checked;

      U.setLoading(true, 'Menghitung halaman & mengunggah PDF absensi ke Drive privat...');
      try {
        const arrBuf = await selectedFile.arrayBuffer();
        const bytes = new Uint8Array(arrBuf);
        let numPages = 1;
        if (global.pdfjsLib) {
          global.pdfjsLib.GlobalWorkerOptions.workerSrc = JDIH.CONFIG.PDFJS_WORKER_SRC;
          const tmpPdf = await global.pdfjsLib.getDocument({ data: bytes.slice() }).promise;
          numPages = tmpPdf.numPages || 1;
        }

        const b64 = await U.readFileAsBase64(selectedFile);
        const upRes = await JDIH.API.call('upload_absensi_file', {
          periode_bulan: periode,
          kelompok_pegawai: kel,
          jumlah_halaman: numPages,
          hari_kerja_efektif: hke,
          catatan: modal.querySelector('#uabCatatan').value.trim(),
          file_pdf: { name: selectedFile.name, mimeType: 'application/pdf', base64: b64 }
        }, { timeoutMs: 90000 });

        opsState.periodeBulan = periode;
        U.showToast('PDF Absensi (' + numPages + ' halaman) tersimpan!', 'success');
        closeFn();
        U.setLoading(false);

        await renderAbsensiSubTab(parentBodyEl);
        if (runNow && upRes && upRes.file) {
          await runPageByPageVisionOcr(bytes, upRes.file, parentBodyEl);
        }
      } catch (err) {
        U.setLoading(false);
        U.showToast(err.message, 'error');
      }
    });
  }

  /**
   * Mesin Page-by-Page Vision AI OCR (untuk 40-120 pegawai multi-halaman)
   */
  async function runPageByPageVisionOcr(pdfUint8Array, absFileRec, parentBodyEl) {
    const U = JDIH.Utils;
    if (!global.pdfjsLib) {
      U.showToast('Pustaka PDF.js belum dimuat.', 'error');
      return;
    }

    const profiles = await ensureProfilesLoaded();
    const kel = String(absFileRec.kelompok_pegawai || 'GABUNGAN').toUpperCase();
    const directory = (kel === 'GABUNGAN')
      ? profiles
      : profiles.filter(function (p) { return String(p.status_kepegawaian || '').toUpperCase() === kel; });

    const wbMount = parentBodyEl.querySelector('#absWorkbenchMount');
    wbMount.classList.remove('hidden');
    wbMount.innerHTML = '<div class="detect-status detect-warn" id="ocrProgBanner">🤖 Menyiapkan pembacaan Vision AI OCR per halaman...</div>';

    try {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = JDIH.CONFIG.PDFJS_WORKER_SRC;
      const pdfDoc = await global.pdfjsLib.getDocument({ data: pdfUint8Array }).promise;
      const totalPages = pdfDoc.numPages;
      const mergedMap = {};
      const mergedList = [];
      let usedProvider = '';

      for (let p = 1; p <= totalPages; p++) {
        if (p > 1) {
         await new Promise(function (resolve) { setTimeout(resolve, 700); });
         }
        const progEl = wbMount.querySelector('#ocrProgBanner');
        if (progEl) {
          progEl.innerHTML = '🤖 <strong>Vision AI OCR sedang membaca halaman ' + p + ' dari ' + totalPages + '</strong> (' + U.escapeHtml(absFileRec.nama_file_pdf) + ') — mohon tunggu, jangan tutup halaman...';
        }

        const page = await pdfDoc.getPage(p);
        const baseVp = page.getViewport({ scale: 1.0 });
        const targetScale = Math.min(2.0, Math.max(1.3, 1800 / baseVp.width));
        const vp = page.getViewport({ scale: targetScale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;

        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        const ocrRes = await JDIH.Ecosystem.callVisionOcrAbsensi({
          image_base64: dataUrl,
          mime_type: 'image/jpeg',
          page_number: p,
          total_pages: totalPages,
          periode_bulan: absFileRec.periode_bulan,
          kelompok_pegawai: kel,
          hari_kerja_efektif: Number(absFileRec.hari_kerja_efektif || 25),
          employee_directory: directory.length > 0 ? directory : profiles
        });

        usedProvider = ocrRes.provider || usedProvider;
        const pageRows = (ocrRes.data && ocrRes.data.rows) || [];

        pageRows.forEach(function (r) {
          const key = r.user_id ? ('UID:' + r.user_id) : ('NM:' + String(r.nama_lengkap || '').toLowerCase().trim());
          if (!mergedMap[key]) {
            mergedMap[key] = Object.assign({}, r);
            mergedList.push(mergedMap[key]);
          } else {
            // Jika 1 pegawai terpecah di 2 halaman, akumulasikan nilainya
            const prev = mergedMap[key];
            prev.jml_masuk += Number(r.jml_masuk || 0);
            prev.jml_ijin += Number(r.jml_ijin || 0);
            prev.jml_sakit += Number(r.jml_sakit || 0);
            prev.jml_cuti += Number(r.jml_cuti || 0);
            prev.jml_alpa += Number(r.jml_alpa || 0);
            prev.jml_dinas_luar += Number(r.jml_dinas_luar || 0);
            prev.jml_lain += Number(r.jml_lain || 0);
            if (r.keterangan_lain) prev.keterangan_lain = [prev.keterangan_lain, r.keterangan_lain].filter(Boolean).join('; ');
            prev.needs_review = true;
          }
        });
      }

      opsState.draftRows = mergedList;
      opsState.draftMeta = {
        abs_file_id: absFileRec.abs_file_id,
        hari_kerja: Number(absFileRec.hari_kerja_efektif || 25),
        sumber_data: 'OCR_VISION:' + (usedProvider || 'AI'),
        cuti_map: (opsState.lastRekapData && opsState.lastRekapData.cuti_cross_check) || {}
      };

      U.showToast('Vision OCR selesai membaca ' + totalPages + ' halaman (' + mergedList.length + ' baris pegawai). Silakan periksa di Meja Verifikasi.', 'success');
      renderVerificationWorkbench(parentBodyEl);
    } catch (err) {
      wbMount.innerHTML = '<div class="detect-status detect-dup">⛔ Vision OCR terhenti: ' + U.escapeHtml(err.message) + ' — Gunakan tombol <strong>📝 Isi / Edit Tabel Rekap</strong> atau <strong>📥 Impor CSV</strong> sebagai cadangan.</div>';
    }
  }

  /**
   * Meja Verifikasi Interaktif 7 Kolom (Human-in-the-Loop sebelum simpan)
   */
  function renderVerificationWorkbench(parentBodyEl) {
    const U = JDIH.Utils;
    const wbMount = parentBodyEl.querySelector('#absWorkbenchMount');
    if (!wbMount) return;
    wbMount.classList.remove('hidden');

    const hke = Number(opsState.draftMeta.hari_kerja || 25);
    const cutiMap = opsState.draftMeta.cuti_map || {};

    const rowsHtml = opsState.draftRows.map(function (r, idx) {
      const sum = Number(r.jml_masuk || 0) + Number(r.jml_ijin || 0) + Number(r.jml_sakit || 0) +
                  Number(r.jml_cuti || 0) + Number(r.jml_alpa || 0) + Number(r.jml_dinas_luar || 0) + Number(r.jml_lain || 0);
      const cutiLog = r.user_id ? (cutiMap[r.user_id] || 0) : 0;
      const hasMismatch = (sum !== hke) || r.needs_review || (cutiLog > 0 && Number(r.jml_cuti || 0) !== cutiLog);

      return '<tr data-wb-idx="' + idx + '"' + (hasMismatch ? ' style="background:#fffbeb;"' : '') + '>' +
        '<td style="min-width:190px;"><input type="text" class="input wb-nama" value="' + U.escapeHtml(r.nama_lengkap) + '" style="padding:4px 6px;font-weight:700;">' +
        '<div class="form-hint">' + (r.user_id ? '✅ Cocok DB' : '⚠️ Belum terikat NIP') + (cutiLog > 0 ? ' • Log Cuti: <strong>' + cutiLog + ' hr</strong>' : '') + (r.notes ? ' • ' + U.escapeHtml(r.notes) : '') + '</div></td>' +
        '<td style="width:92px;"><select class="select wb-stat" style="padding:4px;">' + ['PNS', 'PPPK', 'NON_ASN'].map(function (s) { return '<option value="' + s + '"' + (String(r.status_kepegawaian || 'NON_ASN').toUpperCase() === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></td>' +
        '<td style="width:58px;"><input type="number" min="0" max="31" class="input wb-num" data-f="jml_masuk" value="' + Number(r.jml_masuk || 0) + '" style="padding:4px;text-align:center;"></td>' +
        '<td style="width:54px;"><input type="number" min="0" max="31" class="input wb-num" data-f="jml_ijin" value="' + Number(r.jml_ijin || 0) + '" style="padding:4px;text-align:center;"></td>' +
        '<td style="width:54px;"><input type="number" min="0" max="31" class="input wb-num" data-f="jml_sakit" value="' + Number(r.jml_sakit || 0) + '" style="padding:4px;text-align:center;"></td>' +
        '<td style="width:54px;"><input type="number" min="0" max="31" class="input wb-num" data-f="jml_cuti" value="' + Number(r.jml_cuti || 0) + '" style="padding:4px;text-align:center;"></td>' +
        '<td style="width:54px;"><input type="number" min="0" max="31" class="input wb-num" data-f="jml_alpa" value="' + Number(r.jml_alpa || 0) + '" style="padding:4px;text-align:center;"></td>' +
        '<td style="width:58px;"><input type="number" min="0" max="31" class="input wb-num" data-f="jml_dinas_luar" value="' + Number(r.jml_dinas_luar || 0) + '" style="padding:4px;text-align:center;"></td>' +
        '<td style="width:54px;"><input type="number" min="0" max="31" class="input wb-num" data-f="jml_lain" value="' + Number(r.jml_lain || 0) + '" style="padding:4px;text-align:center;"></td>' +
        '<td style="min-width:110px;"><input type="text" class="input wb-ket" value="' + U.escapeHtml(r.keterangan_lain || '') + '" placeholder="Ket. lain" style="padding:4px 6px;"></td>' +
        '<td style="text-align:center;width:54px;"><strong class="wb-sum" style="color:' + (sum !== hke ? 'var(--danger)' : 'var(--success)') + ';">' + sum + '</strong></td>' +
        '<td style="width:36px;"><button type="button" class="btn btn-danger btn-xs wb-del" data-idx="' + idx + '">&times;</button></td>' +
        '</tr>';
    }).join('');

    wbMount.innerHTML = [
      '<div class="card" style="border:2px solid var(--primary);">',
      '  <div class="card-header" style="background:#f0f9ff;">',
      '    <div><h4 class="card-title">🛠️ Meja Verifikasi Rekap Absensi (' + U.escapeHtml(opsState.periodeBulan) + ' — ' + opsState.draftRows.length + ' Baris)</h4>',
      '    <div class="form-hint">Baris kuning menandakan selisih total hari terhadap HKE (' + hke + ' hari), selisih Log Cuti, atau keyakinan OCR sedang/rendah. Edit langsung angka di bawah lalu klik <strong>💾 Simpan &amp; Kunci Rekap</strong>.</div></div>',
      '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '      <button type="button" class="btn btn-outline btn-xs" id="btnWbAddRow">➕ Tambah Baris</button>',
      '      <button type="button" class="btn btn-outline btn-xs" id="btnWbClose">Tutup</button>',
      '    </div>',
      '  </div>',
      '  <div class="card-body">',
      '    <div class="table-wrap" style="max-height:420px;overflow-y:auto;"><table class="data-table">',
      '      <thead><tr><th>Nama Pegawai</th><th>Status</th><th>Masuk</th><th>Ijin</th><th>Sakit</th><th>Cuti</th><th>Alpa</th><th>DL/Latih</th><th>Lain</th><th>Ket. Lain</th><th>Tot</th><th></th></tr></thead>',
      '      <tbody>' + rowsHtml + '</tbody>',
      '    </table></div>',
      '    <div style="margin-top:12px;display:flex;justify-content:flex-start;gap:8px;">',
      '      <button type="button" class="btn btn-primary" id="btnWbSaveAll">💾 Simpan &amp; Kunci Rekap Bulanan (' + opsState.draftRows.length + ' Pegawai)</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    wbMount.querySelector('#btnWbClose').addEventListener('click', function () { wbMount.classList.add('hidden'); });
    wbMount.querySelector('#btnWbAddRow').addEventListener('click', function () {
      opsState.draftRows.push({
        user_id: '', username_nip: '', nama_lengkap: '', status_kepegawaian: 'NON_ASN',
        klaster_unit: '', jml_masuk: hke, jml_ijin: 0, jml_sakit: 0, jml_cuti: 0,
        jml_alpa: 0, jml_dinas_luar: 0, jml_lain: 0, keterangan_lain: '', needs_review: false
      });
      renderVerificationWorkbench(parentBodyEl);
    });

    wbMount.querySelectorAll('tr[data-wb-idx]').forEach(function (tr) {
      const idx = Number(tr.dataset.wbIdx);
      const syncRow = function () {
        const r = opsState.draftRows[idx];
        r.nama_lengkap = tr.querySelector('.wb-nama').value.trim();
        r.status_kepegawaian = tr.querySelector('.wb-stat').value;
        r.keterangan_lain = tr.querySelector('.wb-ket').value.trim();
        let sum = 0;
        tr.querySelectorAll('.wb-num').forEach(function (inp) {
          const v = Math.max(0, Number(inp.value || 0));
          r[inp.dataset.f] = v;
          sum += v;
        });
        const sumEl = tr.querySelector('.wb-sum');
        sumEl.textContent = sum;
        sumEl.style.color = (sum !== hke) ? 'var(--danger)' : 'var(--success)';
      };
      tr.querySelectorAll('input,select').forEach(function (el) { el.addEventListener('input', syncRow); el.addEventListener('change', syncRow); });
      tr.querySelector('.wb-del').addEventListener('click', function () {
        opsState.draftRows.splice(idx, 1);
        renderVerificationWorkbench(parentBodyEl);
      });
    });

    wbMount.querySelector('#btnWbSaveAll').addEventListener('click', async function () {
      const validRows = opsState.draftRows.filter(function (r) { return String(r.nama_lengkap || '').trim() !== ''; });
      if (validRows.length === 0) {
        U.showToast('Tidak ada baris pegawai valid untuk disimpan.', 'warning');
        return;
      }
      U.setLoading(true, 'Menyimpan ' + validRows.length + ' baris rekap absensi terverifikasi...');
      try {
        await JDIH.API.call('save_absensi_rekap_batch', {
          periode_bulan: opsState.periodeBulan,
          abs_file_id: opsState.draftMeta.abs_file_id || '',
          hari_kerja_efektif: hke,
          sumber_data: opsState.draftMeta.sumber_data || 'OCR_VISION_VERIFIED',
          rows: validRows
        }, { timeoutMs: 90000 });
        U.showToast('Rekap absensi ' + opsState.periodeBulan + ' (' + validRows.length + ' pegawai) berhasil disimpan!', 'success');
        wbMount.classList.add('hidden');
        await renderAbsensiSubTab(parentBodyEl);
      } catch (err) {
        U.showToast(err.message, 'error');
      } finally {
        U.setLoading(false);
      }
    });
  }

  function openImportAbsensiCsv(parentBodyEl) {
    const U = JDIH.Utils;
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.csv,text/csv';
    inp.addEventListener('change', async function () {
      const f = inp.files && inp.files[0];
      if (!f) return;
      try {
        const text = await f.text();
        const lines = text.split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
        if (lines.length < 2) throw new Error('CSV kosong.');
        const sep = lines[0].split(';').length > lines[0].split(',').length ? ';' : ',';
        const headers = lines[0].split(sep).map(function (h) { return h.replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim().toLowerCase(); });
        const profiles = await ensureProfilesLoaded();

        opsState.draftRows = lines.slice(1).map(function (ln) {
          const vals = ln.split(sep).map(function (v) { return v.replace(/^"|"$/g, '').trim(); });
          const o = {};
          headers.forEach(function (h, i) { o[h] = vals[i] || ''; });
          const nama = o.nama_lengkap || o.nama || '';
          const hit = profiles.find(function (p) {
            return (o.username_nip && p.username_nip === o.username_nip) ||
                   p.nama_lengkap.toLowerCase() === nama.toLowerCase();
          });
          return {
            user_id: hit ? hit.user_id : '',
            username_nip: hit ? hit.username_nip : (o.username_nip || o.nip || ''),
            nama_lengkap: hit ? hit.nama_lengkap : nama,
            status_kepegawaian: hit ? hit.status_kepegawaian : (o.status_kepegawaian || 'NON_ASN'),
            klaster_unit: hit ? hit.klaster_unit : (o.klaster_unit || ''),
            jml_masuk: Number(o.jml_masuk || o.masuk || 0),
            jml_ijin: Number(o.jml_ijin || o.ijin || o.izin || 0),
            jml_sakit: Number(o.jml_sakit || o.sakit || 0),
            jml_cuti: Number(o.jml_cuti || o.cuti || 0),
            jml_alpa: Number(o.jml_alpa || o.alpa || 0),
            jml_dinas_luar: Number(o.jml_dinas_luar || o.dl || o.dinas_luar || 0),
            jml_lain: Number(o.jml_lain || o.lain || 0),
            keterangan_lain: o.keterangan_lain || o.keterangan || '',
            needs_review: !hit
          };
        }).filter(function (r) { return r.nama_lengkap; });

        opsState.draftMeta = {
          abs_file_id: '',
          hari_kerja: 25,
          sumber_data: 'IMPOR_CSV',
          cuti_map: (opsState.lastRekapData && opsState.lastRekapData.cuti_cross_check) || {}
        };
        U.showToast('Terbaca ' + opsState.draftRows.length + ' baris dari CSV. Silakan tinjau & simpan.', 'success');
        renderVerificationWorkbench(parentBodyEl);
      } catch (err) {
        U.showToast('Gagal memparsing CSV absensi: ' + err.message, 'error');
      }
    });
    inp.click();
  }

  /**
   * ==========================================================================
   * 2. PEMANTAUAN KARYAWAN SEDANG CUTI
   * ==========================================================================
   */
  async function renderCutiSubTab(bodyEl) {
    const U = JDIH.Utils;
    const curYear = new Date().getFullYear();
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat pemantauan cuti pegawai tahun ' + curYear + '...</div>';

    try {
      const [profiles, cutiRes] = await Promise.all([
        ensureProfilesLoaded(),
        JDIH.API.call('list_cuti', { scope: 'all', tahun: curYear })
      ]);

      const todayList = cutiRes.sedang_cuti_hari_ini || [];
      const upList = cutiRes.cuti_mendatang_14_hari || [];
      const bentrok = cutiRes.peringatan_bentrok_unit || [];
      const items = cutiRes.items || [];
      const usedMap = cutiRes.terpakai_tahunan_per_user || {};

      const bentrokHtml = bentrok.length > 0
        ? '<div class="detect-status detect-dup" style="margin-bottom:12px;">🚨 <strong>Peringatan Bentrok Layanan Unit Hari Ini:</strong> ' +
          bentrok.map(function (b) { return U.escapeHtml(b.klaster_unit) + ' (' + b.jumlah_cuti_bersamaan + ' pegawai cuti bersamaan)'; }).join(', ') + '</div>'
        : '';

      const activeCards = todayList.length > 0
        ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;margin-bottom:14px;">' +
          todayList.map(function (c) {
            return '<div class="card" style="border-left:4px solid #f59e0b;background:#fffbeb;"><div class="card-body" style="padding:10px 12px;">' +
              '<span class="badge badge-warning">🏖️ SEDANG CUTI</span>' +
              '<div style="font-weight:800;margin-top:4px;">' + U.escapeHtml(c.nama_lengkap) + '</div>' +
              '<div class="form-hint">' + U.escapeHtml(c.klaster_unit || '-') + ' • ' + U.escapeHtml(String(c.jenis_cuti).replace(/_/g, ' ')) + '</div>' +
              '<div class="form-hint"><strong>' + U.formatDateID(c.tanggal_mulai) + ' s.d. ' + U.formatDateID(c.tanggal_selesai) + '</strong></div>' +
              '<div class="form-hint">Pelimpahan: <strong>' + U.escapeHtml(c.pelimpahan_tugas || '-') + '</strong></div>' +
              '</div></div>';
          }).join('') + '</div>'
        : '<div class="detect-status detect-ok" style="margin-bottom:12px;">✅ Hari ini (' + U.formatDateID(cutiRes.today) + ') tidak ada pegawai yang sedang cuti.</div>';

      const rowsHtml = items.length > 0 ? items.map(function (c) {
        const sisa = Math.max(0, 12 - (usedMap[c.user_id] || 0));
        return '<tr><td><strong>' + U.escapeHtml(c.nama_lengkap) + '</strong><div class="form-hint">' + U.escapeHtml(c.klaster_unit || '-') + ' • Sisa Cuti Thn: <strong>' + sisa + ' hr</strong></div></td>' +
          '<td><span class="badge badge-draf">' + U.escapeHtml(String(c.jenis_cuti).replace(/_/g, ' ')) + '</span><div class="form-hint">' + U.escapeHtml(c.nomor_surat_cuti || '-') + '</div></td>' +
          '<td><strong>' + U.formatDateID(c.tanggal_mulai) + ' → ' + U.formatDateID(c.tanggal_selesai) + '</strong><div class="form-hint">' + c.jumlah_hari_kerja + ' hari kerja</div></td>' +
          '<td>' + U.escapeHtml(c.pelimpahan_tugas || '-') + '</td>' +
          '<td><span class="badge ' + (c.status_cuti === 'DIBATALKAN' ? 'badge-inaktif' : 'badge-aktif') + '">' + U.escapeHtml(c.status_cuti) + '</span></td>' +
          '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
          (c.id_file_pdf ? '<button type="button" class="btn btn-outline btn-xs" data-ct-pdf="' + U.escapeHtml(c.cuti_id) + '">📄 PDF</button>' : '') +
          '<button type="button" class="btn btn-outline btn-xs" data-ct-edit="' + U.escapeHtml(c.cuti_id) + '">✏️</button>' +
          '<button type="button" class="btn btn-danger btn-xs" data-ct-del="' + U.escapeHtml(c.cuti_id) + '">🗑️</button>' +
          '</div></td></tr>';
      }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:18px;">Belum ada catatan cuti pegawai tahun ' + curYear + '.</td></tr>';

      bodyEl.innerHTML = [
        bentrokHtml,
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + todayList.length + '</div><div class="stat-lbl">Sedang Cuti Hari Ini</div></div>',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + upList.length + '</div><div class="stat-lbl">Cuti 14 Hari Mendatang</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + items.length + '</div><div class="stat-lbl">Total Cuti Tahun ' + curYear + '</div></div>',
        '</div>',
        activeCards,
        '<div class="card">',
        '  <div class="card-header"><h4 class="card-title">🏖️ Daftar Pengendalian Cuti Pegawai (' + curYear + ')</h4><button type="button" class="btn btn-primary btn-sm" id="btnAddCuti">➕ Catat Cuti Pegawai</button></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Pegawai &amp; Sisa Cuti</th><th>Jenis &amp; Nomor Surat</th><th>Tanggal &amp; Lama</th><th>Pelimpahan Tugas</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div></div>',
        '</div>'
      ].join('');

      bodyEl.querySelector('#btnAddCuti').addEventListener('click', function () {
        openCutiModal(null, profiles, function () { renderCutiSubTab(bodyEl); });
      });

      bodyEl.querySelectorAll('button[data-ct-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const item = items.find(function (x) { return x.cuti_id === b.dataset.ctEdit; });
          if (item) openCutiModal(item, profiles, function () { renderCutiSubTab(bodyEl); });
        });
      });

      bodyEl.querySelectorAll('button[data-ct-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Hapus data cuti ini?')) return;
          U.setLoading(true, 'Menghapus catatan cuti...');
          try {
            await JDIH.API.call('delete_cuti', { cuti_id: b.dataset.ctDel });
            U.showToast('Catatan cuti dihapus.', 'success');
            await renderCutiSubTab(bodyEl);
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });

      bodyEl.querySelectorAll('button[data-ct-pdf]').forEach(function (b) {
        b.addEventListener('click', async function () {
          U.setLoading(true, 'Membuka PDF Surat Cuti...');
          try {
            const st = await JDIH.API.call('stream_cuti_file', { cuti_id: b.dataset.ctPdf });
            U.setLoading(false);
            await JDIH.Ecosystem.openPrivatePdfViewer(st, { doc_id: b.dataset.ctPdf, nomor_dokumen: b.dataset.ctPdf, judul_dokumen: 'Surat Cuti Pegawai', label_kategori: 'SURAT CUTI', status_file: 'AKTIF' }, false);
          } catch (err) { U.setLoading(false); U.showToast(err.message, 'error'); }
        });
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  function openCutiModal(existing, profiles, onSaved) {
    const U = JDIH.Utils;
    let pdfFile = null;
    let modal = document.getElementById('adminCutiModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminCutiModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const empOpts = profiles.map(function (p) {
      return '<option value="' + U.escapeHtml(p.user_id) + '"' + (existing && existing.user_id === p.user_id ? ' selected' : '') + '>' + U.escapeHtml(p.nama_lengkap + ' (' + p.username_nip + ')') + '</option>';
    }).join('');
    const jenisOpts = ['CUTI_TAHUNAN', 'CUTI_BESAR', 'CUTI_SAKIT', 'CUTI_MELAHIRKAN', 'CUTI_ALASAN_PENTING', 'CLTN'].map(function (j) {
      return '<option value="' + j + '"' + (existing && existing.jenis_cuti === j ? ' selected' : '') + '>' + j.replace(/_/g, ' ') + '</option>';
    }).join('');

    modal.innerHTML = [
      '<div class="modal-box" style="max-width:580px;">',
      '  <div class="modal-header"><h3>' + (existing ? '✏️ Edit Catatan Cuti' : '➕ Catat Cuti Pegawai') + '</h3><button type="button" class="modal-close" id="closeCtM">&times;</button></div>',
      '  <form id="adminCutiForm"><div class="modal-body">',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Pegawai *</label><select id="ctEmp" class="select" required>' + empOpts + '</select></div>',
      '      <div class="form-group"><label class="form-label">Jenis Cuti *</label><select id="ctJenis" class="select">' + jenisOpts + '</select></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Tanggal Mulai *</label><input type="date" id="ctMulai" class="input" required value="' + U.escapeHtml(existing ? existing.tanggal_mulai : new Date().toISOString().slice(0, 10)) + '"></div>',
      '      <div class="form-group"><label class="form-label">Tanggal Selesai *</label><input type="date" id="ctSelesai" class="input" required value="' + U.escapeHtml(existing ? existing.tanggal_selesai : new Date().toISOString().slice(0, 10)) + '"></div>',
      '      <div class="form-group"><label class="form-label">Jml Hari Kerja (0=Auto)</label><input type="number" id="ctHari" class="input" min="0" value="' + Number(existing ? existing.jumlah_hari_kerja : 0) + '"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Nomor Surat Cuti</label><input type="text" id="ctNomor" class="input" value="' + U.escapeHtml(existing ? existing.nomor_surat_cuti : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Pegawai Pelimpahan Tugas</label><input type="text" id="ctLimpah" class="input" placeholder="Nama pengganti sementara" value="' + U.escapeHtml(existing ? existing.pelimpahan_tugas : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Status</label><select id="ctStatus" class="select"><option value="DISETUJUI"' + (!existing || existing.status_cuti !== 'DIBATALKAN' ? ' selected' : '') + '>DISETUJUI</option><option value="DIBATALKAN"' + (existing && existing.status_cuti === 'DIBATALKAN' ? ' selected' : '') + '>DIBATALKAN</option></select></div>',
      '      <div class="form-group"><label class="form-label">Lampiran PDF SK Cuti (Opsional)</label><input type="file" id="ctPdf" class="input" accept=".pdf,application/pdf"></div>',
      '    </div>',
      '    <div class="form-group"><label class="form-label">Catatan</label><input type="text" id="ctCat" class="input" value="' + U.escapeHtml(existing ? existing.catatan : '') + '"></div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelCtM">Batal</button><button type="submit" class="btn btn-primary">💾 Simpan Cuti</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeCtM').addEventListener('click', closeFn);
    modal.querySelector('#cancelCtM').addEventListener('click', closeFn);

    modal.querySelector('#ctPdf').addEventListener('change', function () {
      const f = this.files && this.files[0];
      if (!f) { pdfFile = null; return; }
      if (!/\.pdf$/i.test(f.name) || f.size > 5 * 1024 * 1024) { U.showToast('Wajib PDF maks 5 MB.', 'error'); this.value = ''; pdfFile = null; return; }
      pdfFile = f;
    });

    modal.querySelector('#adminCutiForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      U.setLoading(true, 'Menyimpan catatan cuti...');
      try {
        const payload = {
          cuti_id: existing ? existing.cuti_id : '',
          user_id: modal.querySelector('#ctEmp').value,
          jenis_cuti: modal.querySelector('#ctJenis').value,
          tanggal_mulai: modal.querySelector('#ctMulai').value,
          tanggal_selesai: modal.querySelector('#ctSelesai').value,
          jumlah_hari_kerja: Number(modal.querySelector('#ctHari').value || 0),
          nomor_surat_cuti: modal.querySelector('#ctNomor').value.trim(),
          pelimpahan_tugas: modal.querySelector('#ctLimpah').value.trim(),
          status_cuti: modal.querySelector('#ctStatus').value,
          catatan: modal.querySelector('#ctCat').value.trim()
        };
        if (pdfFile) {
          payload.file_pdf = { name: pdfFile.name, mimeType: 'application/pdf', base64: await U.readFileAsBase64(pdfFile) };
        }
        await JDIH.API.call('upsert_cuti', payload, { timeoutMs: 90000 });
        U.showToast('Catatan cuti pegawai disimpan!', 'success');
        closeFn();
        if (typeof onSaved === 'function') await onSaved();
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });
  }

  /**
   * ==========================================================================
   * 3. PENGENDALIAN ASET YANG DIPEGANG KARYAWAN (BMD PERORANGAN + STNK)
   * ==========================================================================
   */
  async function renderAsetSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat daftar pengendalian aset pegawai...</div>';
    try {
      const [profiles, asetRes] = await Promise.all([
        ensureProfilesLoaded(),
        JDIH.API.call('list_aset_pegawai', { scope: 'all' })
      ]);

      const stats = asetRes.stats || { total: 0, dipakai: 0, kendaraan: 0, pajak_dekat: 0 };
      const items = asetRes.items || [];
      opsState.lastAsetItems = items;

      const rowsHtml = items.length > 0 ? items.map(function (a) {
        const pajakTag = a.tgl_pajak_tahunan
          ? '<div class="form-hint">Pajak: <strong>' + U.formatDateID(a.tgl_pajak_tahunan) + '</strong>' + (a.pajak_alert ? ' <span class="badge badge-kadaluarsa">⚠️ H-' + (a.days_to_pajak !== null ? a.days_to_pajak : '-') + '</span>' : '') + '</div>'
          : '';
        return '<tr' + (a.pajak_alert ? ' style="background:#fef2f2;"' : '') + '>' +
          '<td><span class="badge badge-draf">' + U.escapeHtml(a.kategori_aset) + '</span><div style="font-weight:700;margin-top:3px;">' + U.escapeHtml(a.nama_aset) + '</div><div class="form-hint">' + U.escapeHtml(a.merk_tipe || '-') + ' • Thn ' + U.escapeHtml(a.tahun_perolehan || '-') + '</div></td>' +
          '<td><code>' + U.escapeHtml(a.nomor_seri_imei || a.kode_barang_nup || '-') + '</code>' + (a.nomor_polisi ? '<div class="form-hint">Nopol: <strong>' + U.escapeHtml(a.nomor_polisi) + '</strong> | STNK: ' + U.escapeHtml(a.nomor_stnk || '-') + '</div>' : '') + pajakTag + '</td>' +
          '<td><strong>' + U.escapeHtml(a.nama_pemegang) + '</strong><div class="form-hint">' + U.escapeHtml(a.klaster_unit || '-') + ' • Tgl: ' + U.formatDateID(a.tgl_serah_terima) + '</div></td>' +
          '<td><span class="badge ' + (a.status_aset === 'DIPAKAI' ? 'badge-aktif' : 'badge-inaktif') + '">' + U.escapeHtml(a.status_aset) + '</span> <span class="badge badge-rdows">' + U.escapeHtml(a.kondisi_aset) + '</span></td>' +
          '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
          (a.id_file_pdf ? '<button type="button" class="btn btn-outline btn-xs" data-as-pdf="' + U.escapeHtml(a.aset_id) + '">📄 PDF</button>' : '') +
          '<button type="button" class="btn btn-primary btn-xs" data-as-bast="' + U.escapeHtml(a.aset_id) + '" title="Cetak Berita Acara Serah Terima Barang">🖨️ BAST</button>' +
          '<button type="button" class="btn btn-outline btn-xs" data-as-edit="' + U.escapeHtml(a.aset_id) + '">✏️</button>' +
          '<button type="button" class="btn btn-danger btn-xs" data-as-del="' + U.escapeHtml(a.aset_id) + '">🗑️</button>' +
          '</div></td></tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px;">Belum ada aset dinas yang dicatat pemegangnya.</td></tr>';

      bodyEl.innerHTML = [
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + stats.total + '</div><div class="stat-lbl">Total Aset Tercatat</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + stats.dipakai + '</div><div class="stat-lbl">Sedang Dipegang Pegawai</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + stats.kendaraan + '</div><div class="stat-lbl">Kendaraan Dinas</div></div>',
        '  <div class="stat-card stat-red"><div class="stat-num">' + stats.pajak_dekat + '</div><div class="stat-lbl">Pajak STNK &le; 30 Hari</div></div>',
        '</div>',
        '<div class="card">',
        '  <div class="card-header"><div><h4 class="card-title">🚗💻 Pengendalian Aset Dinas yang Dipegang Karyawan</h4><div class="form-hint">Dilengkapi Asset Clearance Guard: akun pegawai tidak dapat dinonaktifkan sebelum aset berstatus DIPAKAI ditarik/dialihkan.</div></div>',
        '  <div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn btn-accent btn-sm" id="btnAsetCsv">📊 Ekspor CSV</button><button type="button" class="btn btn-primary btn-sm" id="btnAddAset">➕ Catat Aset Pegawai</button></div></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Aset &amp; Merk</th><th>No. Seri / Nopol / STNK &amp; Pajak</th><th>Pemegang Saat Ini</th><th>Status &amp; Kondisi</th><th>Aksi</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div></div>',
        '</div>'
      ].join('');

      bodyEl.querySelector('#btnAddAset').addEventListener('click', function () {
        openAsetModal(null, profiles, function () { renderAsetSubTab(bodyEl); });
      });

      bodyEl.querySelector('#btnAsetCsv').addEventListener('click', function () {
        if (JDIH.ExportV4 && JDIH.ExportV4.exportAsetCsv) JDIH.ExportV4.exportAsetCsv(opsState.lastAsetItems);
        else U.showToast('Modul cetak v4.0 akan aktif setelah Tahap 7 selesai dipasang.', 'info');
      });

      bodyEl.querySelectorAll('button[data-as-bast]').forEach(function (b) {
        b.addEventListener('click', function () {
          const item = items.find(function (x) { return x.aset_id === b.dataset.asBast; });
          if (!item) return;
          if (JDIH.ExportV4 && JDIH.ExportV4.printBastAset) JDIH.ExportV4.printBastAset(item);
          else U.showToast('Modul cetak BAST akan aktif setelah Tahap 7 selesai dipasang.', 'info');
        });
      });

      bodyEl.querySelectorAll('button[data-as-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const item = items.find(function (x) { return x.aset_id === b.dataset.asEdit; });
          if (item) openAsetModal(item, profiles, function () { renderAsetSubTab(bodyEl); });
        });
      });

      bodyEl.querySelectorAll('button[data-as-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Hapus catatan aset pegawai ini?')) return;
          U.setLoading(true, 'Menghapus catatan aset...');
          try {
            await JDIH.API.call('delete_aset_pegawai', { aset_id: b.dataset.asDel });
            U.showToast('Data aset dihapus.', 'success');
            await renderAsetSubTab(bodyEl);
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });

      bodyEl.querySelectorAll('button[data-as-pdf]').forEach(function (b) {
        b.addEventListener('click', async function () {
          U.setLoading(true, 'Membuka PDF BAST / STNK...');
          try {
            const st = await JDIH.API.call('stream_aset_file', { aset_id: b.dataset.asPdf });
            U.setLoading(false);
            await JDIH.Ecosystem.openPrivatePdfViewer(st, { doc_id: b.dataset.asPdf, nomor_dokumen: b.dataset.asPdf, judul_dokumen: 'BAST / STNK Aset Dinas', label_kategori: 'ASET DINAS', status_file: 'AKTIF' }, false);
          } catch (err) { U.setLoading(false); U.showToast(err.message, 'error'); }
        });
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  function openAsetModal(existing, profiles, onSaved) {
    const U = JDIH.Utils;
    let pdfFile = null;
    let modal = document.getElementById('adminAsetModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminAsetModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const empOpts = profiles.map(function (p) {
      return '<option value="' + U.escapeHtml(p.user_id) + '"' + (existing && existing.user_id_pemegang === p.user_id ? ' selected' : '') + '>' + U.escapeHtml(p.nama_lengkap + ' (' + p.username_nip + ')') + '</option>';
    }).join('');
    const katOpts = ['Kendaraan Dinas R2', 'Kendaraan Dinas R4 / Ambulans', 'Laptop / Komputer', 'Tablet / HP Dinas', 'Alkes Portabel', 'Peralatan Kantor / Lainnya'].map(function (k) {
      return '<option value="' + k + '"' + (existing && existing.kategori_aset === k ? ' selected' : '') + '>' + k + '</option>';
    }).join('');

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>' + (existing ? '✏️ Edit Aset Pegawai' : '➕ Catat Aset Dinas Dipegang Karyawan') + '</h3><button type="button" class="modal-close" id="closeAsM">&times;</button></div>',
      '  <form id="adminAsetForm"><div class="modal-body" style="max-height:74vh;overflow-y:auto;">',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Kategori Aset *</label><select id="asKat" class="select">' + katOpts + '</select></div>',
      '      <div class="form-group"><label class="form-label">Nama Aset *</label><input type="text" id="asNama" class="input" required placeholder="Misal: Honda Vario 125 / Laptop Lenovo" value="' + U.escapeHtml(existing ? existing.nama_aset : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Merk / Tipe</label><input type="text" id="asMerk" class="input" value="' + U.escapeHtml(existing ? existing.merk_tipe : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Nomor Seri / IMEI / No. Rangka</label><input type="text" id="asSn" class="input" value="' + U.escapeHtml(existing ? existing.nomor_seri_imei : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Kode Barang / NUP BMD</label><input type="text" id="asNup" class="input" value="' + U.escapeHtml(existing ? existing.kode_barang_nup : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Tahun Perolehan</label><input type="number" id="asThn" class="input" value="' + U.escapeHtml(existing ? existing.tahun_perolehan : new Date().getFullYear()) + '"></div>',
      '    </div>',
      '    <div style="padding:10px 12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);margin-bottom:10px;">',
      '      <div style="font-weight:700;font-size:12.5px;color:var(--primary);margin-bottom:6px;">Khusus Kendaraan Dinas (Opsional untuk non-kendaraan)</div>',
      '      <div class="form-grid-2">',
      '        <div class="form-group"><label class="form-label">Nomor Polisi (Plat)</label><input type="text" id="asNopol" class="input" placeholder="P 1234 AP" value="' + U.escapeHtml(existing ? existing.nomor_polisi : '') + '"></div>',
      '        <div class="form-group"><label class="form-label">Nomor STNK</label><input type="text" id="asStnk" class="input" value="' + U.escapeHtml(existing ? existing.nomor_stnk : '') + '"></div>',
      '        <div class="form-group"><label class="form-label">Jatuh Tempo Pajak Tahunan (Notif H-30)</label><input type="date" id="asPajak" class="input" value="' + U.escapeHtml(existing ? existing.tgl_pajak_tahunan : '') + '"></div>',
      '        <div class="form-group"><label class="form-label">Masa Berlaku STNK / Plat 5 Tahunan</label><input type="date" id="asStnk5" class="input" value="' + U.escapeHtml(existing ? existing.tgl_stnk_5tahunan : '') + '"></div>',
      '      </div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Pegawai Pemegang Aset *</label><select id="asEmp" class="select" required>' + empOpts + '</select></div>',
      '      <div class="form-group"><label class="form-label">Tanggal Serah Terima</label><input type="date" id="asTglSt" class="input" value="' + U.escapeHtml(existing ? existing.tgl_serah_terima : new Date().toISOString().slice(0, 10)) + '"></div>',
      '      <div class="form-group"><label class="form-label">Kondisi &amp; Status</label><div style="display:flex;gap:5px;"><select id="asKondisi" class="select"><option value="BAIK"' + (!existing || existing.kondisi_aset === 'BAIK' ? ' selected' : '') + '>BAIK</option><option value="RUSAK_RINGAN"' + (existing && existing.kondisi_aset === 'RUSAK_RINGAN' ? ' selected' : '') + '>RUSAK RINGAN</option><option value="RUSAK_BERAT"' + (existing && existing.kondisi_aset === 'RUSAK_BERAT' ? ' selected' : '') + '>RUSAK BERAT</option></select><select id="asStatus" class="select"><option value="DIPAKAI"' + (!existing || existing.status_aset === 'DIPAKAI' ? ' selected' : '') + '>DIPAKAI</option><option value="DIKEMBALIKAN"' + (existing && existing.status_aset === 'DIKEMBALIKAN' ? ' selected' : '') + '>DIKEMBALIKAN</option><option value="PERBAIKAN"' + (existing && existing.status_aset === 'PERBAIKAN' ? ' selected' : '') + '>PERBAIKAN</option></select></div></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">PDF BAST / Scan STNK (Opsional, .pdf)</label><input type="file" id="asPdf" class="input" accept=".pdf,application/pdf"></div>',
      '      <div class="form-group"><label class="form-label">Catatan</label><input type="text" id="asCat" class="input" value="' + U.escapeHtml(existing ? existing.catatan : '') + '"></div>',
      '    </div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelAsM">Batal</button><button type="submit" class="btn btn-primary">💾 Simpan Aset Pegawai</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeAsM').addEventListener('click', closeFn);
    modal.querySelector('#cancelAsM').addEventListener('click', closeFn);

    modal.querySelector('#asPdf').addEventListener('change', function () {
      const f = this.files && this.files[0];
      if (!f) { pdfFile = null; return; }
      if (!/\.pdf$/i.test(f.name) || f.size > 5 * 1024 * 1024) { U.showToast('Wajib PDF maks 5 MB.', 'error'); this.value = ''; pdfFile = null; return; }
      pdfFile = f;
    });

    modal.querySelector('#adminAsetForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      U.setLoading(true, 'Menyimpan data aset pegawai...');
      try {
        const payload = {
          aset_id: existing ? existing.aset_id : '',
          kategori_aset: modal.querySelector('#asKat').value,
          nama_aset: modal.querySelector('#asNama').value.trim(),
          merk_tipe: modal.querySelector('#asMerk').value.trim(),
          nomor_seri_imei: modal.querySelector('#asSn').value.trim(),
          kode_barang_nup: modal.querySelector('#asNup').value.trim(),
          tahun_perolehan: modal.querySelector('#asThn').value.trim(),
          nomor_polisi: modal.querySelector('#asNopol').value.trim(),
          nomor_stnk: modal.querySelector('#asStnk').value.trim(),
          tgl_pajak_tahunan: modal.querySelector('#asPajak').value,
          tgl_stnk_5tahunan: modal.querySelector('#asStnk5').value,
          user_id_pemegang: modal.querySelector('#asEmp').value,
          tgl_serah_terima: modal.querySelector('#asTglSt').value,
          kondisi_aset: modal.querySelector('#asKondisi').value,
          status_aset: modal.querySelector('#asStatus').value,
          catatan: modal.querySelector('#asCat').value.trim()
        };
        if (pdfFile) {
          payload.file_pdf = { name: pdfFile.name, mimeType: 'application/pdf', base64: await U.readFileAsBase64(pdfFile) };
        }
        await JDIH.API.call('upsert_aset_pegawai', payload, { timeoutMs: 90000 });
        U.showToast('Data aset pegawai tersimpan!', 'success');
        closeFn();
        if (typeof onSaved === 'function') await onSaved();
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });
  }

  JDIH.AdminHrOps = {
    renderAbsensiSubTab: renderAbsensiSubTab,
    renderCutiSubTab: renderCutiSubTab,
    renderAsetSubTab: renderAsetSubTab
  };
})(window);
