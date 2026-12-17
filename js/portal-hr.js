/**
 * ============================================================================
 * FILE: js/portal-hr.js (Modul Baru v4.0 — Pilar 2: Portal Kepegawaian Saya)
 * 1. Kelengkapan Berkas Kepegawaian Mandiri (Wajib PDF, Privasi Perorangan,
 *    OCR Multi-Nomor Surat, Koreksi/Replace, Hapus vs Ajukan Hapus Terverifikasi,
 *    Unduh Utuh vs View/Cetak Ber-Watermark+QR, Penanda Alih Media Hardcopy)
 * 2. Profil Kepegawaian & Hitung Mundur Harian (STR, SIP < 6 Bln, KP, Jenjang,
 *    Alih Kategori Terampil->Ahli & KGB)
 * 3. Rekap Absensi Pribadi (7 Kolom), Status Cuti & Daftar Aset Dinas Dipegang
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const state = {
    activeSubTab: 'files', // 'files' | 'career' | 'ops'
    klasifikasi: [],
    files: [],
    completeness: null,
    profile: null,
    today: '',
    containerEl: null
  };

  function statusVerifBadge(st) {
    const s = String(st || 'MENUNGGU_VERIFIKASI').toUpperCase();
    if (s === 'TERVERIFIKASI') return '<span class="badge badge-aktif">✅ TERVERIFIKASI</span>';
    if (s === 'PERLU_PERBAIKAN') return '<span class="badge badge-kadaluarsa">⚠️ PERLU PERBAIKAN</span>';
    if (s === 'PENGAJUAN_HAPUS') return '<span class="badge badge-warning">📨 PENGAJUAN HAPUS</span>';
    return '<span class="badge badge-draf">⏳ MENUNGGU VERIFIKASI</span>';
  }

  function statusFileBadge(st) {
    const s = String(st || 'AKTIF').toUpperCase();
    return s === 'INAKTIF'
      ? '<span class="badge badge-inaktif">INAKTIF</span>'
      : '<span class="badge badge-aktif">AKTIF</span>';
  }

  function levelCardStyle(level) {
    const l = String(level || '').toUpperCase();
    if (l === 'LEWAT_BATAS' || l === 'KRITIS') return 'border-left:4px solid #dc2626;background:#fef2f2;';
    if (l === 'PERINGATAN') return 'border-left:4px solid #d97706;background:#fffbeb;';
    if (l === 'AMAN') return 'border-left:4px solid #16a34a;background:#f0fdf4;';
    return 'border-left:4px solid #64748b;background:#f8fafc;';
  }

  function isValidPdfFile(file) {
    if (!file) return { valid: false, msg: 'Pilih berkas PDF terlebih dahulu.' };
    if (!/\.pdf$/i.test(file.name) && String(file.type).toLowerCase() !== 'application/pdf') {
      return { valid: false, msg: 'Hanya format file PDF (.pdf) yang diperbolehkan.' };
    }
    if (file.size > 5 * 1024 * 1024) {
      return { valid: false, msg: 'Ukuran file melebihi batas maksimal 5 MB (' + Math.round(file.size / 1024) + ' KB).' };
    }
    return { valid: true };
  }

  /**
   * Ekstraksi cepat kandidat nomor surat di browser (PDF teks via PDF.js)
   */
  async function extractClientPdfNumbers(file) {
    if (!global.pdfjsLib) return { isScan: true, candidates: [] };
    try {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = JDIH.CONFIG.PDFJS_WORKER_SRC;
      const buf = await file.arrayBuffer();
      const pdf = await global.pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
      let text = '';
      const maxPages = Math.min(pdf.numPages, 3);
      for (let i = 1; i <= maxPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map(function (it) { return it.str; }).join(' ') + '\n';
      }
      if (text.trim().length < 25) {
        return { isScan: true, candidates: [] };
      }

      const seen = {};
      const out = [];
      const pushHit = function (raw, label) {
        const clean = String(raw || '').trim().replace(/^[:.\-\s]+|[:.\-\s,;]+$/g, '');
        if (clean.length < 5 || clean.length > 75 || !/[0-9]/.test(clean)) return;
        const k = clean.toUpperCase();
        if (seen[k]) return;
        seen[k] = true;
        out.push({ nomor: clean, tipe: label });
      };

      const rx1 = /(?:Nomor|No\.?\s*(?:SK|Surat|STR|SIP|SIK|Ijazah|Sertifikat|Reg)?)\s*[:=]\s*([A-Z0-9][A-Z0-9.\/\-_ ]{4,55})/gi;
      let m;
      while ((m = rx1.exec(text)) !== null) pushHit(m[1], 'Berlabel');

      const rx2 = /\b\d{2,4}(?:\.\d{1,3}){0,4}\/[A-Z0-9.\-]{1,15}(?:\/[A-Z0-9.\-]{1,20}){1,4}\b/gi;
      while ((m = rx2.exec(text)) !== null) pushHit(m[0], 'Nomor SK / Dinas');

      const rx3 = /\b(?:[A-Z]{2}\d{14}|\d{16})\b/g;
      while ((m = rx3.exec(text)) !== null) pushHit(m[0], 'STR / Registrasi');

      return { isScan: false, candidates: out.slice(0, 12) };
    } catch (e) {
      return { isScan: true, candidates: [] };
    }
  }

  /**
   * Entry Point Utama: Render Portal Kepegawaian Saya
   */
  async function mount(containerEl, initialSubTab) {
    if (!containerEl) return;
    state.containerEl = containerEl;
    if (initialSubTab) state.activeSubTab = initialSubTab;

    const user = JDIH.Auth.getUser();
    const U = JDIH.Utils;

    containerEl.innerHTML = [
      '<div class="detect-status detect-ok" style="margin-bottom:12px;">',
      '  🔐 <strong>Ruang Kepegawaian Pribadi (Rahasia — UU PDP):</strong> Hanya Anda (' + U.escapeHtml(user ? user.nama_lengkap : '-') + ') dan Verifikator SDM berwenang yang dapat mengakses berkas pada halaman ini. Pegawai lain tidak dapat melihat berkas Anda.',
      '</div>',
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'files' ? 'btn-primary' : 'btn-outline') + '" data-phr-tab="files">📁 1. Kelengkapan Berkas PDF Saya</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'career' ? 'btn-primary' : 'btn-outline') + '" data-phr-tab="career">⏳ 2. Profil &amp; Hitung Mundur STR/SIP/Karier</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'ops' ? 'btn-primary' : 'btn-outline') + '" data-phr-tab="ops">🗓️ 3. Absensi, Cuti &amp; Aset Dinas Saya</button>',
      '</div>',
      '<div id="portalHrSubBody"></div>'
    ].join('');

    containerEl.querySelectorAll('button[data-phr-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        mount(containerEl, btn.dataset.phrTab);
      });
    });

    const subBody = containerEl.querySelector('#portalHrSubBody');
    if (state.activeSubTab === 'files') await renderFilesSubTab(subBody);
    else if (state.activeSubTab === 'career') await renderCareerSubTab(subBody);
    else await renderOpsSubTab(subBody);
  }

  /**
   * ==========================================================================
   * SUB-TAB 1: KELENGKAPAN FILE KEPEGAWAIAN SAYA (WAJIB PDF)
   * ==========================================================================
   */
  async function renderFilesSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat kelengkapan berkas kepegawaian Anda...</div>';

    try {
      const [klasRes, filesRes] = await Promise.all([
        JDIH.API.call('list_hr_klasifikasi', { include_inactive: false }),
        JDIH.API.call('list_hr_files', { scope: 'own' })
      ]);

      state.klasifikasi = klasRes.items || [];
      state.files = filesRes.files || [];
      state.completeness = filesRes.completeness || {
        total_wajib: 0, sudah_unggah: 0, sudah_terverifikasi: 0,
        persen_unggah: 100, persen_terverifikasi: 100, belum_terverifikasi: []
      };

      const comp = state.completeness;
      const pctCls = comp.persen_terverifikasi >= 80 ? 'is-high' : (comp.persen_terverifikasi >= 50 ? 'is-mid' : 'is-low');
      const missingChips = (comp.belum_terverifikasi || []).length > 0
        ? '<div style="margin-top:8px;font-size:12.5px;"><strong>Belum Terverifikasi (' + comp.belum_terverifikasi.length + ' kategori wajib):</strong> ' +
          comp.belum_terverifikasi.map(function (m) {
            return '<span class="badge badge-warning" style="margin:2px;">' + U.escapeHtml(m.nama) + '</span>';
          }).join(' ') + '</div>'
        : '<div style="margin-top:6px;color:var(--success);font-weight:700;font-size:12.5px;">✅ Seluruh kategori berkas wajib kepegawaian Anda telah terverifikasi!</div>';

      let cntMenunggu = 0, cntVerif = 0, cntPerbaikan = 0;
      state.files.forEach(function (f) {
        const sv = String(f.status_verifikasi || '').toUpperCase();
        if (sv === 'TERVERIFIKASI') cntVerif++;
        else if (sv === 'PERLU_PERBAIKAN') cntPerbaikan++;
        else if (sv === 'MENUNGGU_VERIFIKASI') cntMenunggu++;
      });

      const klasFilterOpts = '<option value="ALL">Semua Klasifikasi Berkas</option>' +
        state.klasifikasi.map(function (k) {
          return '<option value="' + U.escapeHtml(k.kode_klasifikasi) + '">' + U.escapeHtml(k.nama_klasifikasi) + '</option>';
        }).join('');

      bodyEl.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-body">',
        '    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px;">',
        '      <strong>📊 Progres Kelengkapan Berkas Wajib Akreditasi Anda (KMK 165/2023)</strong>',
        '      <span>Terverifikasi: <strong>' + comp.sudah_terverifikasi + ' / ' + comp.total_wajib + ' (' + comp.persen_terverifikasi + '%)</strong> • Diunggah: ' + comp.sudah_unggah + '/' + comp.total_wajib + '</span>',
        '    </div>',
        '    <div class="compliance-bar-track"><div class="compliance-bar-fill ' + pctCls + '" style="width:' + comp.persen_terverifikasi + '%;"></div></div>',
        '    ' + missingChips,
        '  </div>',
        '</div>',

        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + state.files.length + '</div><div class="stat-lbl">Total Berkas Diunggah</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + cntVerif + '</div><div class="stat-lbl">Terverifikasi (Terkunci)</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + cntMenunggu + '</div><div class="stat-lbl">Menunggu Verifikasi SDM</div></div>',
        '  <div class="stat-card stat-red"><div class="stat-num">' + cntPerbaikan + '</div><div class="stat-lbl">Perlu Perbaikan</div></div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header">',
        '    <div>',
        '      <h4 class="card-title">📁 Daftar Berkas Kepegawaian Saya (Format PDF)</h4>',
        '      <div class="form-hint">File belum terverifikasi bebas dihapus/diubah sendiri. File sudah terverifikasi terkunci dan memerlukan persetujuan Admin SDM untuk dihapus.</div>',
        '    </div>',
        '    <button type="button" class="btn btn-primary btn-sm" id="btnHrUploadNew">➕ Unggah Berkas PDF Saya</button>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:12px;">',
        '      <input type="text" id="phrSearch" class="input" placeholder="Cari nomor, judul berkas...">',
        '      <select id="phrKlasFilter" class="select">' + klasFilterOpts + '</select>',
        '      <select id="phrStatusFilter" class="select"><option value="ALL">Semua Status File</option><option value="AKTIF">AKTIF</option><option value="INAKTIF">INAKTIF</option></select>',
        '      <select id="phrVerifFilter" class="select"><option value="ALL">Semua Status Verifikasi</option><option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option><option value="TERVERIFIKASI">Terverifikasi</option><option value="PERLU_PERBAIKAN">Perlu Perbaikan</option><option value="PENGAJUAN_HAPUS">Pengajuan Hapus</option></select>',
        '    </div>',
        '    <div class="table-wrap">',
        '      <table class="data-table">',
        '        <thead><tr><th>Klasifikasi &amp; Nomor</th><th>Judul Berkas &amp; Catatan</th><th>Status &amp; Verifikasi</th><th>Masa Berlaku / JP</th><th>Aksi Berkas</th></tr></thead>',
        '        <tbody id="phrFilesTbody"></tbody>',
        '      </table>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');

      function paintFilesTable() {
        const q = (bodyEl.querySelector('#phrSearch')?.value || '').trim().toLowerCase();
        const kl = bodyEl.querySelector('#phrKlasFilter')?.value || 'ALL';
        const sf = bodyEl.querySelector('#phrStatusFilter')?.value || 'ALL';
        const sv = bodyEl.querySelector('#phrVerifFilter')?.value || 'ALL';

        const filtered = state.files.filter(function (f) {
          if (kl !== 'ALL' && f.kode_klasifikasi !== kl) return false;
          if (sf !== 'ALL' && String(f.status_file).toUpperCase() !== sf) return false;
          if (sv !== 'ALL' && String(f.status_verifikasi).toUpperCase() !== sv) return false;
          if (q) {
            const hay = [f.nomor_dokumen, f.judul_berkas, f.nama_klasifikasi, f.keterangan, f.jenis_pelatihan_tag].join(' ').toLowerCase();
            if (hay.indexOf(q) === -1) return false;
          }
          return true;
        });

        const tbody = bodyEl.querySelector('#phrFilesTbody');
        if (filtered.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:22px;color:var(--text-muted);">Belum ada berkas kepegawaian sesuai filter. Klik <strong>➕ Unggah Berkas PDF Saya</strong> untuk menambahkan.</td></tr>';
          return;
        }

        tbody.innerHTML = filtered.map(function (f) {
          const stV = String(f.status_verifikasi || 'MENUNGGU_VERIFIKASI').toUpperCase();
          const isLocked = stV === 'TERVERIFIKASI' || stV === 'PENGAJUAN_HAPUS';
          const baTag = f.perlu_ba_alih_media === 'YA'
            ? (f.status_alih_media === 'SUDAH_BA'
              ? '<div class="form-hint">📜 BA Alih Media: <strong>' + U.escapeHtml(f.nomor_ba_alih_media) + '</strong></div>'
              : '<div class="form-hint">⏳ Antrean BA Alih Media Hardcopy</div>')
            : '';

          const masaStr = f.berlaku_seumur_hidup === 'YA'
            ? '<span class="badge badge-aktif">Seumur Hidup</span>'
            : (f.tanggal_berlaku_sd ? 's.d. <strong>' + U.formatDateID(f.tanggal_berlaku_sd) + '</strong>' : '-');
          const jpStr = Number(f.jumlah_jp || 0) > 0
            ? '<div class="form-hint">🎓 ' + Number(f.jumlah_jp) + ' JP' + (f.jenis_pelatihan_tag ? ' (' + U.escapeHtml(f.jenis_pelatihan_tag) + ')' : '') + '</div>'
            : '';

          const noteVerif = f.catatan_verifikator
            ? '<div class="form-hint" style="color:' + (stV === 'PERLU_PERBAIKAN' ? 'var(--danger)' : 'var(--primary)') + ';margin-top:3px;">💬 Admin SDM: ' + U.escapeHtml(f.catatan_verifikator) + '</div>'
            : '';

          const delBtnHtml = stV === 'PENGAJUAN_HAPUS'
            ? '<span class="form-hint">Menunggu persetujuan hapus</span>'
            : (isLocked
              ? '<button type="button" class="btn btn-warning btn-xs" data-hr-act="req-del" data-id="' + U.escapeHtml(f.hr_doc_id) + '" title="File sudah terverifikasi — ajukan penghapusan ke Admin SDM">📨 Ajukan Hapus</button>'
              : '<button type="button" class="btn btn-danger btn-xs" data-hr-act="del" data-id="' + U.escapeHtml(f.hr_doc_id) + '" title="Hapus file yang belum terverifikasi">🗑️ Hapus</button>');

          return '<tr>' +
            '<td><span class="badge badge-akred">' + U.escapeHtml(f.nama_klasifikasi) + '</span>' +
            '<div class="doc-number" style="margin-top:4px;">' + U.escapeHtml(f.nomor_dokumen || '-') + '</div>' +
            '<div class="form-hint">' + U.escapeHtml(f.hr_doc_id) + ' • v' + (f.versi_ke || 1) + ' (' + U.formatSizeKB(f.ukuran_kb) + ')</div></td>' +
            '<td><strong>' + U.escapeHtml(f.judul_berkas) + '</strong>' +
            '<div class="form-hint">Thn ' + U.escapeHtml(f.tahun_dokumen || '-') + (f.tanggal_dokumen ? ' • Tgl: ' + U.formatDateID(f.tanggal_dokumen) : '') + '</div>' +
            baTag + noteVerif + '</td>' +
            '<td>' + statusFileBadge(f.status_file) + '<div style="margin-top:4px;">' + statusVerifBadge(f.status_verifikasi) + '</div></td>' +
            '<td>' + masaStr + jpStr + '</td>' +
            '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
            '  <button type="button" class="btn btn-primary btn-xs" data-hr-act="view-wm" data-id="' + U.escapeHtml(f.hr_doc_id) + '" title="Lihat &amp; Cetak Salinan Terkendali Ber-Watermark &amp; QR">🛡️ Watermark+QR</button>' +
            '  <button type="button" class="btn btn-accent btn-xs" data-hr-act="dl-raw" data-id="' + U.escapeHtml(f.hr_doc_id) + '" title="Unduh file PDF asli utuh tanpa watermark">⬇️ Utuh</button>' +
            '  <button type="button" class="btn btn-outline btn-xs" data-hr-act="replace" data-id="' + U.escapeHtml(f.hr_doc_id) + '" title="Koreksi metadata atau ganti/replace file PDF">✏️ Koreksi/Replace</button>' +
            '  ' + delBtnHtml +
            '</div></td>' +
            '</tr>';
        }).join('');

        tbody.querySelectorAll('button[data-hr-act]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const f = state.files.find(function (x) { return x.hr_doc_id === btn.dataset.id; });
            if (!f) return;
            const act = btn.dataset.hrAct;
            if (act === 'view-wm') openHrPdf(f, 'watermark');
            else if (act === 'dl-raw') openHrPdf(f, 'raw');
            else if (act === 'replace') openHrUploadModal(f);
            else if (act === 'del') handleHrDelete(f, false);
            else if (act === 'req-del') handleHrDelete(f, true);
          });
        });
      }

      paintFilesTable();
      ['#phrSearch', '#phrKlasFilter', '#phrStatusFilter', '#phrVerifFilter'].forEach(function (sel) {
        const el = bodyEl.querySelector(sel);
        if (el) el.addEventListener(sel === '#phrSearch' ? 'input' : 'change', paintFilesTable);
      });
      bodyEl.querySelector('#btnHrUploadNew').addEventListener('click', function () {
        openHrUploadModal(null);
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  async function openHrPdf(fileRec, mode) {
    const U = JDIH.Utils;
    U.setLoading(true, mode === 'raw' ? 'Mengunduh PDF asli utuh...' : 'Menyiapkan pratinjau ber-Watermark & QR...');
    try {
      const stream = await JDIH.API.call('stream_hr_file', {
        hr_doc_id: fileRec.hr_doc_id,
        intent: mode === 'raw' ? 'download' : 'view'
      });
      U.setLoading(false);
      if (mode === 'raw') {
        JDIH.Ecosystem.downloadOriginalPdf(stream);
      } else {
        await JDIH.Ecosystem.openPrivatePdfViewer(stream, {
          doc_id: fileRec.hr_doc_id,
          nomor_dokumen: fileRec.nomor_dokumen || fileRec.hr_doc_id,
          judul_dokumen: fileRec.judul_berkas,
          status_file: fileRec.status_file,
          status_verifikasi: fileRec.status_verifikasi,
          label_kategori: 'KEPEGAWAIAN • ' + fileRec.nama_klasifikasi,
          allow_original_download: true
        }, false);
      }
    } catch (err) {
      U.setLoading(false);
      U.showToast(err.message || 'Gagal membuka file PDF.', 'error');
    }
  }

  async function handleHrDelete(fileRec, isRequestMode) {
    const U = JDIH.Utils;
    let alasan = '';
    if (isRequestMode) {
      alasan = prompt('File "' + fileRec.judul_berkas + '" sudah TERVERIFIKASI sehingga terkunci.\nMasukkan alasan pengajuan penghapusan ke Admin SDM:');
      if (alasan === null) return;
      if (!alasan.trim()) {
        U.showToast('Alasan pengajuan penghapusan wajib diisi.', 'warning');
        return;
      }
    } else {
      if (!confirm('Hapus berkas "' + fileRec.judul_berkas + '" yang belum terverifikasi ini?')) return;
      alasan = 'Dihapus mandiri oleh pegawai sebelum verifikasi';
    }

    U.setLoading(true, isRequestMode ? 'Mengirim pengajuan hapus ke Admin SDM...' : 'Menghapus berkas...');
    try {
      const res = await JDIH.API.call('delete_hr_file', { hr_doc_id: fileRec.hr_doc_id, alasan: alasan.trim() });
      if (res.action_taken === 'REQUESTED_DELETE') {
        U.showToast('Pengajuan penghapusan berhasil dikirim ke Admin SDM.', 'info');
      } else if (res.action_taken === 'INACTIVATED_BA_GUARD') {
        U.showToast('Berkas sudah masuk Berita Acara Alih Media sehingga diubah menjadi INAKTIF (arsip historis).', 'info');
      } else {
        U.showToast('Berkas berhasil dihapus.', 'success');
      }
      await mount(state.containerEl, 'files');
    } catch (err) {
      U.showToast(err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  /**
   * Modal Unggah Baru & Koreksi / Replace File Kepegawaian (Wajib PDF + OCR Multi-Nomor)
   */
  function openHrUploadModal(existing) {
    const U = JDIH.Utils;
    const isEdit = Boolean(existing);
    let selectedFile = null;

    let modal = document.getElementById('portalHrUploadModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'portalHrUploadModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const klasOpts = state.klasifikasi.map(function (k) {
      const sel = existing && existing.kode_klasifikasi === k.kode_klasifikasi ? ' selected' : '';
      return '<option value="' + U.escapeHtml(k.kode_klasifikasi) + '"' + sel + '>' +
        U.escapeHtml(k.nama_klasifikasi + (k.wajib_untuk !== 'OPSIONAL' ? ' [Wajib]' : '')) + '</option>';
    }).join('');

    const curBa = existing && existing.perlu_ba_alih_media === 'YA';
    const baLocked = existing && existing.status_alih_media === 'SUDAH_BA';

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header">',
      '    <h3>' + (isEdit ? '✏️ Koreksi / Replace Berkas Kepegawaian' : '➕ Unggah Berkas Kepegawaian Baru (Wajib PDF)') + '</h3>',
      '    <button type="button" class="modal-close" id="closeHrUpM">&times;</button>',
      '  </div>',
      '  <form id="portalHrUploadForm">',
      '    <div class="modal-body" style="max-height:74vh;overflow-y:auto;">',
      (isEdit ? '<div class="detect-status detect-warn" style="margin-bottom:10px;">⚠️ Perubahan atau replace file PDF akan mengamankan versi lama ke karantina dan mengembalikan status ke <strong>MENUNGGU VERIFIKASI</strong> Admin SDM.</div>' : ''),
      '      <div class="form-group">',
      '        <label class="form-label">Berkas PDF ' + (isEdit ? '(Kosongkan jika hanya koreksi metadata)' : '* (Wajib .pdf, Maks. 5 MB)') + '</label>',
      '        <input type="file" id="hrPdfInput" class="input" accept=".pdf,application/pdf"' + (isEdit ? '' : ' required') + '>',
      '        <div id="hrOcrBox" class="hidden" style="margin-top:8px;"></div>',
      '      </div>',
      '      <div class="form-grid-2">',
      '        <div class="form-group"><label class="form-label">Klasifikasi File Kepegawaian *</label><select id="hrKlasSel" class="select" required>' + klasOpts + '</select></div>',
      '        <div class="form-group"><label class="form-label">Status File (Statis)</label><select id="hrStatusSel" class="select"><option value="AKTIF"' + (!existing || existing.status_file === 'AKTIF' ? ' selected' : '') + '>AKTIF (Berlaku saat ini)</option><option value="INAKTIF"' + (existing && existing.status_file === 'INAKTIF' ? ' selected' : '') + '>INAKTIF (Arsip lama)</option></select></div>',
      '      </div>',
      '      <div class="form-grid-2">',
      '        <div class="form-group"><label class="form-label">Nomor Surat / SK / STR / SIP / Ijazah</label><input type="text" id="hrNomorInp" class="input" placeholder="Ketik atau klik hasil deteksi OCR..." value="' + U.escapeHtml(existing ? existing.nomor_dokumen : '') + '"></div>',
      '        <div class="form-group"><label class="form-label">Judul / Nama Berkas *</label><input type="text" id="hrJudulInp" class="input" required placeholder="Misal: SIP Perawat 2025-2030 / Ijazah S1 Keperawatan" value="' + U.escapeHtml(existing ? existing.judul_berkas : '') + '"></div>',
      '      </div>',
      '      <div class="form-grid-3">',
      '        <div class="form-group"><label class="form-label">Tahun Dokumen</label><input type="number" id="hrTahunInp" class="input" value="' + U.escapeHtml(existing ? existing.tahun_dokumen : new Date().getFullYear()) + '"></div>',
      '        <div class="form-group"><label class="form-label">Tanggal Ditetapkan / Terbit</label><input type="date" id="hrTglDokInp" class="input" value="' + U.escapeHtml(existing ? existing.tanggal_dokumen : '') + '"></div>',
      '        <div class="form-group"><label class="form-label">Berlaku Sampai (Opsional: SIP/RKK/MCU)</label><input type="date" id="hrExpInp" class="input" value="' + U.escapeHtml(existing ? existing.tanggal_berlaku_sd : '') + '"><label style="font-size:12px;margin-top:4px;display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="hrSeumurChk"' + (existing && existing.berlaku_seumur_hidup === 'YA' ? ' checked' : '') + '> Berlaku Seumur Hidup (misal e-STR)</label></div>',
      '      </div>',
      '      <div class="form-grid-2">',
      '        <div class="form-group"><label class="form-label">Jumlah JP (Khusus Sertifikat Pelatihan/Diklat)</label><input type="number" id="hrJpInp" class="input" min="0" value="' + Number(existing ? existing.jumlah_jp : 0) + '"></div>',
      '        <div class="form-group"><label class="form-label">Tag Jenis Pelatihan (Misal: BTCLS, PPI, BHD, APN)</label><input type="text" id="hrTagPelInp" class="input" placeholder="Opsional — untuk cek kesesuaian kompetensi" value="' + U.escapeHtml(existing ? existing.jenis_pelatihan_tag : '') + '"></div>',
      '      </div>',
      '      <div style="padding:10px 12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);margin-bottom:10px;">',
      '        <label style="font-weight:700;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">',
      '          <input type="checkbox" id="hrPerluBaChk"' + (curBa ? ' checked' : '') + (baLocked ? ' disabled' : '') + '> 📜 Berkas ini hasil alih media (scan) dari Hardcopy yang perlu masuk Berita Acara Alih Media',
      '        </label>',
      (baLocked ? '<div class="form-hint" style="color:var(--success);">Sudah tercatat dalam BA Alih Media: <strong>' + U.escapeHtml(existing.nomor_ba_alih_media) + '</strong></div>' : ''),
      '        <div id="hrBaDetailWrap" class="' + (curBa ? '' : 'hidden') + '" style="margin-top:8px;">',
      '          <div class="form-grid-3">',
      '            <div class="form-group"><label class="form-label">Kondisi Fisik Asli</label><select id="hrKondisiFisik" class="select"><option value="Baik"' + (!existing || existing.kondisi_fisik_asli === 'Baik' ? ' selected' : '') + '>Baik</option><option value="Cukup"' + (existing && existing.kondisi_fisik_asli === 'Cukup' ? ' selected' : '') + '>Cukup</option><option value="Rusak Ringan"' + (existing && existing.kondisi_fisik_asli === 'Rusak Ringan' ? ' selected' : '') + '>Rusak Ringan</option></select></div>',
      '            <div class="form-group"><label class="form-label">Lokasi Simpan Fisik Asli</label><input type="text" id="hrLokasiFisik" class="input" placeholder="Misal: Map Pegawai TU / Pribadi" value="' + U.escapeHtml(existing ? existing.lokasi_fisik_asli : '') + '"></div>',
      '            <div class="form-group"><label class="form-label">Media Asli</label><input type="text" id="hrMediaAsli" class="input" value="' + U.escapeHtml(existing && existing.media_asli ? existing.media_asli : 'Kertas Asli / Sertifikat') + '"></div>',
      '          </div>',
      '        </div>',
      '      </div>',
      '      <div class="form-group"><label class="form-label">Keterangan Tambahan (Opsional)</label><textarea id="hrKetInp" class="textarea" rows="2">' + U.escapeHtml(existing ? existing.keterangan : '') + '</textarea></div>',
      '    </div>',
      '    <div class="modal-footer">',
      '      <button type="button" class="btn btn-outline" id="cancelHrUpM">Batal</button>',
      '      <button type="submit" class="btn btn-primary" id="submitHrUpBtn">💾 ' + (isEdit ? 'Simpan Perubahan' : 'Unggah Berkas PDF') + '</button>',
      '    </div>',
      '  </form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeHrUpM').addEventListener('click', closeFn);
    modal.querySelector('#cancelHrUpM').addEventListener('click', closeFn);

    const baChk = modal.querySelector('#hrPerluBaChk');
    const baWrap = modal.querySelector('#hrBaDetailWrap');
    baChk.addEventListener('change', function () { baWrap.classList.toggle('hidden', !baChk.checked); });

    const pdfInp = modal.querySelector('#hrPdfInput');
    const ocrBox = modal.querySelector('#hrOcrBox');
    const nomorInp = modal.querySelector('#hrNomorInp');

    function renderOcrCandidates(candidates, allowServerOcrBtn, fileRef) {
      let html = '';
      if (candidates && candidates.length > 0) {
        html += '<div class="detect-status detect-ok" style="flex-direction:column;align-items:flex-start;gap:6px;">' +
          '<div>🔎 <strong>Nomor terdeteksi pada PDF</strong> (klik untuk mengisi kolom Nomor):</div>' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
          candidates.map(function (c) {
            return '<button type="button" class="btn btn-outline btn-xs hr-ocr-pick" data-num="' + U.escapeHtml(c.nomor) + '" style="background:#fff;"><code>' + U.escapeHtml(c.nomor) + '</code> <small>(' + U.escapeHtml(c.tipe) + ')</small></button>';
          }).join('') + '</div></div>';
      } else if (allowServerOcrBtn && fileRef) {
        html += '<div class="detect-status detect-warn"><span>📷 PDF terdeteksi hasil scan/gambar. Klik OCR Server untuk mendeteksi seluruh nomor surat/SK/STR/SIP:</span>' +
          '<button type="button" class="btn btn-primary btn-xs" id="btnRunHrServerOcr">🔍 Pindai Semua Nomor (OCR)</button></div>';
      }

      if (!html) { ocrBox.classList.add('hidden'); return; }
      ocrBox.innerHTML = html;
      ocrBox.classList.remove('hidden');

      ocrBox.querySelectorAll('.hr-ocr-pick').forEach(function (b) {
        b.addEventListener('click', function () {
          nomorInp.value = b.dataset.num;
          U.showToast('Nomor diterapkan: ' + b.dataset.num, 'success');
        });
      });

      const srvBtn = ocrBox.querySelector('#btnRunHrServerOcr');
      if (srvBtn && fileRef) {
        srvBtn.addEventListener('click', async function () {
          srvBtn.disabled = true;
          srvBtn.textContent = '⏳ Memindai OCR...';
          try {
            const b64 = await U.readFileAsBase64(fileRef);
            const res = await JDIH.API.call('ocr_extract_all_numbers', { base64: b64, file_name: fileRef.name }, { timeoutMs: 60000 });
            if (res.candidates && res.candidates.length > 0) {
              if (!nomorInp.value.trim()) nomorInp.value = res.candidates[0].nomor;
              renderOcrCandidates(res.candidates, false, null);
            } else {
              ocrBox.innerHTML = '<div class="detect-status detect-warn">ℹ️ OCR selesai, tidak ditemukan pola nomor otomatis. Silakan ketik nomor secara manual.</div>';
            }
          } catch (err) {
            U.showToast(err.message, 'error');
            srvBtn.disabled = false;
            srvBtn.textContent = '🔍 Coba OCR Lagi';
          }
        });
      }
    }

    pdfInp.addEventListener('change', async function () {
      const f = pdfInp.files && pdfInp.files[0];
      if (!f) { selectedFile = null; ocrBox.classList.add('hidden'); return; }
      const chk = isValidPdfFile(f);
      if (!chk.valid) {
        U.showToast(chk.msg, 'error');
        pdfInp.value = '';
        selectedFile = null;
        return;
      }
      selectedFile = f;
      const clientScan = await extractClientPdfNumbers(f);
      if (clientScan.candidates.length > 0 && !nomorInp.value.trim()) {
        nomorInp.value = clientScan.candidates[0].nomor;
      }
      renderOcrCandidates(clientScan.candidates, clientScan.isScan || clientScan.candidates.length === 0, f);
    });

    modal.querySelector('#portalHrUploadForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!isEdit && !selectedFile) {
        U.showToast('Pilih berkas PDF terlebih dahulu.', 'warning');
        return;
      }

      const btn = modal.querySelector('#submitHrUpBtn');
      btn.disabled = true;
      U.setLoading(true, isEdit ? 'Menyimpan perubahan berkas...' : 'Mengunggah berkas PDF ke folder privat Anda...');

      try {
        const payload = {
          kode_klasifikasi: modal.querySelector('#hrKlasSel').value,
          status_file: modal.querySelector('#hrStatusSel').value,
          nomor_dokumen: nomorInp.value.trim(),
          judul_berkas: modal.querySelector('#hrJudulInp').value.trim(),
          tahun_dokumen: modal.querySelector('#hrTahunInp').value.trim(),
          tanggal_dokumen: modal.querySelector('#hrTglDokInp').value,
          tanggal_berlaku_sd: modal.querySelector('#hrExpInp').value,
          berlaku_seumur_hidup: modal.querySelector('#hrSeumurChk').checked ? 'YA' : 'TIDAK',
          jumlah_jp: Number(modal.querySelector('#hrJpInp').value || 0),
          jenis_pelatihan_tag: modal.querySelector('#hrTagPelInp').value.trim(),
          perlu_ba_alih_media: baChk.checked ? 'YA' : 'TIDAK',
          kondisi_fisik_asli: modal.querySelector('#hrKondisiFisik').value,
          lokasi_fisik_asli: modal.querySelector('#hrLokasiFisik').value.trim(),
          media_asli: modal.querySelector('#hrMediaAsli').value.trim(),
          keterangan: modal.querySelector('#hrKetInp').value.trim()
        };

        if (selectedFile) {
          payload.file_pdf = {
            name: selectedFile.name,
            mimeType: 'application/pdf',
            base64: await U.readFileAsBase64(selectedFile)
          };
        }

        if (isEdit) {
          payload.hr_doc_id = existing.hr_doc_id;
          await JDIH.API.call('replace_hr_file', payload, { timeoutMs: 90000 });
          U.showToast('Berkas berhasil diperbarui (menunggu verifikasi Admin SDM).', 'success');
        } else {
          await JDIH.API.call('upload_hr_file', payload, { timeoutMs: 90000 });
          U.showToast('Berkas PDF berhasil diunggah dan masuk antrean verifikasi Admin SDM!', 'success');
        }

        closeFn();
        await mount(state.containerEl, 'files');
      } catch (err) {
        U.showToast(err.message || 'Gagal mengunggah berkas.', 'error');
      } finally {
        U.setLoading(false);
        btn.disabled = false;
      }
    });
  }

  /**
   * ==========================================================================
   * SUB-TAB 2: PROFIL KEPEGAWAIAN & HITUNG MUNDUR HARIAN (STR, SIP, KP, KGB)
   * ==========================================================================
   */
  async function renderCareerSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Menghitung estimasi karier &amp; masa berlaku STR/SIP Anda...</div>';

    try {
      const res = await JDIH.API.call('list_hr_profiles', { scope: 'own' });
      const pr = (res.profiles && res.profiles[0]) || null;
      state.profile = pr;
      state.today = res.today || '';

      if (!pr) {
        bodyEl.innerHTML = '<div class="empty-state">Profil kepegawaian belum tersedia. Hubungi Verifikator SDM.</div>';
        return;
      }

      const est = pr.estimates || {};
      const makeCard = function (icon, title, info, dateVal, extra) {
        const lvl = info ? info.level : '';
        const lbl = info ? info.label : '-';
        const ovrTag = (info && info.is_override) ? ' <span class="badge badge-akred">Disetel Admin</span>' : '';
        return '<div class="card" style="' + levelCardStyle(lvl) + '"><div class="card-body" style="padding:12px 14px;">' +
          '<div style="font-size:12px;font-weight:800;color:var(--primary);">' + icon + ' ' + title + ovrTag + '</div>' +
          '<div style="font-size:16px;font-weight:800;margin:4px 0;">' + U.escapeHtml(lbl) + '</div>' +
          '<div class="form-hint">Target/Batas: <strong>' + (dateVal && dateVal !== 'SEUMUR_HIDUP' ? U.formatDateID(dateVal) : U.escapeHtml(dateVal || '-')) + '</strong>' + (extra ? ' • ' + U.escapeHtml(extra) : '') + '</div>' +
          '</div></div>';
      };

      bodyEl.innerHTML = [
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;margin-bottom:16px;">',
        makeCard('🩺', 'Masa Berlaku STR (< 6 Bln)', est.str, est.str && est.str.target_date, pr.no_str ? 'No: ' + pr.no_str : ''),
        makeCard('📜', 'Masa Berlaku SIP (< 6 Bln)', est.sip, est.sip && est.sip.target_date, pr.no_sip ? 'No: ' + pr.no_sip : ''),
        makeCard('📈', 'Estimasi Kenaikan Pangkat (KP)', est.kp, est.kp && est.kp.effective_date, pr.pangkat_golongan ? 'Gol: ' + pr.pangkat_golongan : ''),
        makeCard('🏅', 'Estimasi Kenaikan Jenjang / Ukom', est.jenjang, est.jenjang && est.jenjang.effective_date, est.jenjang && est.jenjang.eligible_next_jenjang),
        makeCard('🎓', 'Alih Kategori (Terampil → Ahli)', est.alih_kategori, est.alih_kategori && est.alih_kategori.target_date, pr.kategori_jf),
        makeCard('💰', 'Estimasi KGB Berikutnya', est.kgb, est.kgb && est.kgb.effective_date, 'MKG: ' + (pr.mkg_tahun || 0) + ' th ' + (pr.mkg_bulan || 0) + ' bln'),
        '</div>',

        '<div class="card">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">👤 Pemutakhiran Biodata Profil Kepegawaian Saya</h4><div class="form-hint">Kolom akan otomatis menyesuaikan aturan PNS, PPPK, Non-ASN, JF/Non-JF, serta Nakes/Non-Nakes.</div></div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div id="prSmartBanner" class="detect-status detect-ok" style="margin-bottom:12px;font-size:12.5px;"></div>',
        '    <form id="ownHrProfileForm">',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Gelar Depan</label><input type="text" id="prGelarD" class="input" value="' + U.escapeHtml(pr.gelar_depan || '') + '" placeholder="dr. / Ns."></div>',
        '        <div class="form-group"><label class="form-label">Nama Lengkap</label><input type="text" id="prNama" class="input" required value="' + U.escapeHtml(pr.nama_lengkap || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">Gelar Belakang</label><input type="text" id="prGelarB" class="input" value="' + U.escapeHtml(pr.gelar_belakang || '') + '" placeholder="S.Kep., Ns / A.Md.Keb"></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Jenis Kelamin</label><select id="prJk" class="select"><option value="">- Pilih -</option><option value="L"' + (pr.jenis_kelamin === 'L' ? ' selected' : '') + '>Laki-laki</option><option value="P"' + (pr.jenis_kelamin === 'P' ? ' selected' : '') + '>Perempuan</option></select></div>',
        '        <div class="form-group"><label class="form-label">Tempat Lahir</label><input type="text" id="prTptLahir" class="input" value="' + U.escapeHtml(pr.tempat_lahir || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">Tanggal Lahir</label><input type="date" id="prTglLahir" class="input" value="' + U.escapeHtml(pr.tanggal_lahir || '') + '"></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Status Kepegawaian *</label><select id="prStatPeg" class="select"><option value="PNS"' + (pr.status_kepegawaian === 'PNS' ? ' selected' : '') + '>PNS</option><option value="PPPK"' + (pr.status_kepegawaian === 'PPPK' ? ' selected' : '') + '>PPPK</option><option value="NON_ASN"' + (pr.status_kepegawaian === 'NON_ASN' ? ' selected' : '') + '>Non-ASN / BLUD / Sukwan</option></select></div>',
        '        <div class="form-group"><label class="form-label">Jenis Tenaga *</label><select id="prJenisTen" class="select"><option value="NAKES"' + (pr.jenis_tenaga !== 'NON_NAKES' ? ' selected' : '') + '>Tenaga Kesehatan (Nakes)</option><option value="NON_NAKES"' + (pr.jenis_tenaga === 'NON_NAKES' ? ' selected' : '') + '>Tenaga Non-Kesehatan</option></select></div>',
        '        <div class="form-group"><label class="form-label">Profesi / Jabatan</label><input type="text" id="prProfesi" class="input" value="' + U.escapeHtml(pr.profesi || pr.jabatan || '') + '" placeholder="Perawat / Bidan / Dokter / Admin"></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label" id="prGolLbl">Pangkat / Golongan</label><input type="text" id="prGol" class="input" list="prGolDatalist" value="' + U.escapeHtml(pr.pangkat_golongan || '') + '"><datalist id="prGolDatalist"></datalist></div>',
        '        <div class="form-group"><label class="form-label" id="prTmtPLbl">TMT Pangkat Terakhir</label><input type="date" id="prTmtPangkat" class="input" value="' + U.escapeHtml(pr.tmt_pangkat || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">Kategori Jabatan Fungsional</label><select id="prKatJf" class="select"><option value="NON_JF"' + (pr.kategori_jf === 'NON_JF' ? ' selected' : '') + '>Pelaksana / Struktural / Non-JF</option><option value="KETERAMPILAN"' + (pr.kategori_jf === 'KETERAMPILAN' ? ' selected' : '') + '>JF Keterampilan (Terampil/Mahir/Penyelia)</option><option value="KEAHLIAN"' + (pr.kategori_jf === 'KEAHLIAN' ? ' selected' : '') + '>JF Keahlian (Ahli Pertama/Muda/Madya)</option></select></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">TMT Jabatan Terakhir</label><input type="date" id="prTmtJab" class="input" value="' + U.escapeHtml(pr.tmt_jabatan || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">TMT KGB Terakhir</label><input type="date" id="prTmtKgb" class="input" value="' + U.escapeHtml(pr.tmt_kgb_terakhir || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">TMT Awal Masuk Kerja</label><input type="date" id="prTmtMasuk" class="input" value="' + U.escapeHtml(pr.tmt_masuk_kerja || '') + '"></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Pendidikan Terakhir</label><select id="prPend" class="select"><option value="">- Pilih -</option>' +
          ['SMA', 'SMK', 'D1', 'D2', 'D3', 'D4', 'S1', 'PROFESI', 'S2', 'S3'].map(function (ed) {
            return '<option value="' + ed + '"' + (String(pr.pendidikan_terakhir || '').toUpperCase() === ed ? ' selected' : '') + '>' + ed + '</option>';
          }).join('') + '</select></div>',
        '        <div class="form-group"><label class="form-label">Jurusan Pendidikan</label><input type="text" id="prJurusan" class="input" value="' + U.escapeHtml(pr.jurusan_pendidikan || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">Tahun Lulus &amp; SK Ibel/Tubel</label><div style="display:flex;gap:6px;"><input type="number" id="prThnLulus" class="input" style="width:95px;" value="' + U.escapeHtml(pr.tahun_lulus || '') + '" placeholder="Tahun"><select id="prIbel" class="select"><option value="TIDAK"' + (pr.ada_sk_izin_tugas_belajar !== 'YA' ? ' selected' : '') + '>Belum Ada SK Ibel/Tubel</option><option value="YA"' + (pr.ada_sk_izin_tugas_belajar === 'YA' ? ' selected' : '') + '>Ada SK Ibel/Tubel</option></select></div></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Nomor STR</label><input type="text" id="prNoStr" class="input" value="' + U.escapeHtml(pr.no_str || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">Masa Berlaku STR</label><select id="prStrLife" class="select"><option value="YA"' + (pr.str_seumur_hidup === 'YA' ? ' selected' : '') + '>Berlaku Seumur Hidup (e-STR)</option><option value="TIDAK"' + (pr.str_seumur_hidup !== 'YA' ? ' selected' : '') + '>Berbatas Tanggal</option></select></div>',
        '        <div class="form-group"><label class="form-label">STR Berlaku s.d. (jika berbatas)</label><input type="date" id="prStrExp" class="input" value="' + U.escapeHtml(pr.str_berlaku_sd || '') + '"></div>',
        '      </div>',
        '      <div class="form-grid-2">',
        '        <div class="form-group"><label class="form-label">Nomor SIP / SIK</label><input type="text" id="prNoSip" class="input" value="' + U.escapeHtml(pr.no_sip || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">SIP Berlaku Sampai Tanggal</label><input type="date" id="prSipExp" class="input" value="' + U.escapeHtml(pr.sip_berlaku_sd || '') + '"></div>',
        '      </div>',
        '      <div style="display:flex;justify-content:flex-start;margin-top:8px;">',
        '        <button type="submit" class="btn btn-primary">💾 Simpan Profil &amp; Hitung Ulang Estimasi Karier</button>',
        '      </div>',
        '    </form>',
        '  </div>',
        '</div>'
      ].join('');

      const elStat = bodyEl.querySelector('#prStatPeg');
      const elTen = bodyEl.querySelector('#prJenisTen');
      const elGol = bodyEl.querySelector('#prGol');
      const elGolLbl = bodyEl.querySelector('#prGolLbl');
      const elGolList = bodyEl.querySelector('#prGolDatalist');
      const elTmtP = bodyEl.querySelector('#prTmtPangkat');
      const elTmtPLbl = bodyEl.querySelector('#prTmtPLbl');
      const elJf = bodyEl.querySelector('#prKatJf');
      const elTmtJ = bodyEl.querySelector('#prTmtJab');
      const elTmtKgb = bodyEl.querySelector('#prTmtKgb');
      const elIbel = bodyEl.querySelector('#prIbel');
      const elNoStr = bodyEl.querySelector('#prNoStr');
      const elStrLife = bodyEl.querySelector('#prStrLife');
      const elStrExp = bodyEl.querySelector('#prStrExp');
      const elNoSip = bodyEl.querySelector('#prNoSip');
      const elSipExp = bodyEl.querySelector('#prSipExp');
      const elBanner = bodyEl.querySelector('#prSmartBanner');

      const PNS_G = ['I/a', 'I/b', 'I/c', 'I/d', 'II/a', 'II/b', 'II/c', 'II/d', 'III/a', 'III/b', 'III/c', 'III/d', 'IV/a', 'IV/b', 'IV/c', 'IV/d', 'IV/e'];
      const PPPK_G = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII'];

      function lockEl(el, locked, resetVal) {
        if (!el) return;
        el.disabled = Boolean(locked);
        if (locked && resetVal !== undefined) el.value = resetVal;
      }

      function applyOwnProfileRules() {
        const st = elStat.value;
        const isNonAsn = st === 'NON_ASN';
        const isPppk = st === 'PPPK';
        const isNakes = elTen.value !== 'NON_NAKES';

        if (isNonAsn) {
          elGolLbl.textContent = 'Golongan (Tidak Berlaku — Non-ASN)';
          elGol.placeholder = 'Tidak berlaku';
          elGolList.innerHTML = '';
          elTmtPLbl.textContent = 'TMT Pangkat (Tidak Berlaku)';
          lockEl(elGol, true, '');
          lockEl(elTmtP, true, '');
          lockEl(elJf, true, 'NON_JF');
          lockEl(elTmtJ, true, '');
          lockEl(elTmtKgb, true, '');
          lockEl(elIbel, true, 'TIDAK');
        } else if (isPppk) {
          elGolLbl.textContent = 'Golongan PPPK (I s.d. XVII)';
          elGol.placeholder = 'Contoh: V / VII / IX';
          elGolList.innerHTML = PPPK_G.map(function (g) { return '<option value="' + g + '">'; }).join('');
          elTmtPLbl.textContent = 'TMT Kontrak / Golongan PPPK';
          lockEl(elGol, false);
          lockEl(elTmtP, false);
          lockEl(elJf, false);
          lockEl(elTmtJ, false);
          lockEl(elTmtKgb, false);
          lockEl(elIbel, true, 'TIDAK');
        } else {
          elGolLbl.textContent = 'Pangkat / Golongan PNS (I/a s.d. IV/e)';
          elGol.placeholder = 'Contoh: II/d, III/a, III/b';
          elGolList.innerHTML = PNS_G.map(function (g) { return '<option value="' + g + '">'; }).join('');
          elTmtPLbl.textContent = 'TMT Pangkat Terakhir';
          lockEl(elGol, false);
          lockEl(elTmtP, false);
          lockEl(elJf, false);
          lockEl(elTmtJ, false);
          lockEl(elTmtKgb, false);
          lockEl(elIbel, elJf.value !== 'KETERAMPILAN', elJf.value !== 'KETERAMPILAN' ? 'TIDAK' : undefined);
        }

        if (!isNakes) {
          lockEl(elNoStr, true, '');
          lockEl(elStrLife, true, 'TIDAK');
          lockEl(elStrExp, true, '');
          lockEl(elNoSip, true, '');
          lockEl(elSipExp, true, '');
        } else {
          lockEl(elNoStr, false);
          lockEl(elStrLife, false);
          lockEl(elNoSip, false);
          lockEl(elSipExp, false);
          lockEl(elStrExp, elStrLife.value === 'YA', '');
        }

        const msg = isNonAsn
          ? 'Mode Non-ASN: Kolom Golongan, JF, TMT Pangkat & KGB otomatis dikunci.'
          : (isPppk
            ? 'Mode PPPK: Golongan PPPK & KGB (2 tahunan) aktif; Kenaikan Pangkat PNS & Alih Kategori tidak berlaku.'
            : 'Mode PNS (' + elJf.value + '): ' + (elJf.value === 'KETERAMPILAN' ? 'KP, Jenjang, Alih Kategori & KGB aktif.' : (elJf.value === 'KEAHLIAN' ? 'KP, Jenjang & KGB aktif (sudah Keahlian).' : 'KP Reguler 4 tahunan & KGB aktif.')));
        elBanner.innerHTML = '🧠 ' + msg + (!isNakes ? ' • Non-Nakes: kolom STR &amp; SIP dikunci.' : (elStrLife.value === 'YA' ? ' • e-STR Seumur Hidup: tgl berakhir STR dikunci.' : ''));
      }

      [elStat, elTen, elJf, elStrLife].forEach(function (el) { el.addEventListener('change', applyOwnProfileRules); });
      applyOwnProfileRules();

      bodyEl.querySelector('#ownHrProfileForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan profil & memperbarui estimasi hitung mundur...');
        try {
          await JDIH.API.call('save_hr_profile', {
            user_id: pr.user_id,
            gelar_depan: bodyEl.querySelector('#prGelarD').value.trim(),
            nama_lengkap: bodyEl.querySelector('#prNama').value.trim(),
            gelar_belakang: bodyEl.querySelector('#prGelarB').value.trim(),
            jenis_kelamin: bodyEl.querySelector('#prJk').value,
            tempat_lahir: bodyEl.querySelector('#prTptLahir').value.trim(),
            tanggal_lahir: bodyEl.querySelector('#prTglLahir').value,
            status_kepegawaian: elStat.value,
            jenis_tenaga: elTen.value,
            profesi: bodyEl.querySelector('#prProfesi').value.trim(),
            jabatan: bodyEl.querySelector('#prProfesi').value.trim(),
            pangkat_golongan: elGol.disabled ? '' : elGol.value.trim(),
            tmt_pangkat: elTmtP.disabled ? '' : elTmtP.value,
            kategori_jf: elJf.disabled ? 'NON_JF' : elJf.value,
            tmt_jabatan: elTmtJ.disabled ? '' : elTmtJ.value,
            tmt_kgb_terakhir: elTmtKgb.disabled ? '' : elTmtKgb.value,
            tmt_masuk_kerja: bodyEl.querySelector('#prTmtMasuk').value,
            pendidikan_terakhir: bodyEl.querySelector('#prPend').value,
            jurusan_pendidikan: bodyEl.querySelector('#prJurusan').value.trim(),
            tahun_lulus: bodyEl.querySelector('#prThnLulus').value.trim(),
            ada_sk_izin_tugas_belajar: elIbel.disabled ? 'TIDAK' : elIbel.value,
            no_str: elNoStr.disabled ? '' : elNoStr.value.trim(),
            str_seumur_hidup: elStrLife.disabled ? 'TIDAK' : elStrLife.value,
            str_berlaku_sd: elStrExp.disabled ? '' : elStrExp.value,
            no_sip: elNoSip.disabled ? '' : elNoSip.value.trim(),
            sip_berlaku_sd: elSipExp.disabled ? '' : elSipExp.value
          });
          U.showToast('Profil kepegawaian & hitung mundur karier berhasil diperbarui!', 'success');
          await renderCareerSubTab(bodyEl);
        } catch (err) {
          U.showToast(err.message, 'error');
        } finally {
          U.setLoading(false);
        }
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }
  /**
   * ==========================================================================
   * SUB-TAB 3: ABSENSI BULANAN PRIBADI, STATUS CUTI & ASET DINAS SAYA
   * ==========================================================================
   */
  async function renderOpsSubTab(bodyEl) {
    const U = JDIH.Utils;
    const curYear = new Date().getFullYear();
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat rekap absensi, cuti &amp; aset dinas Anda...</div>';

    try {
      const [absRes, cutiRes, asetRes] = await Promise.all([
        JDIH.API.call('get_absensi_rekap', { scope: 'own', periode_bulan: String(curYear) }),
        JDIH.API.call('list_cuti', { scope: 'own', tahun: curYear }),
        JDIH.API.call('list_aset_pegawai', { scope: 'own' })
      ]);

      const absItems = absRes.items || [];
      const cutiItems = cutiRes.items || [];
      const cutiToday = cutiRes.sedang_cuti_hari_ini || [];
      const asetItems = asetRes.items || [];

      const absRows = absItems.length > 0 ? absItems.map(function (a) {
        return '<tr><td><strong>' + U.escapeHtml(a.periode_bulan) + '</strong></td>' +
          '<td style="text-align:center;">' + a.jml_masuk + '</td><td style="text-align:center;">' + a.jml_ijin + '</td>' +
          '<td style="text-align:center;">' + a.jml_sakit + '</td><td style="text-align:center;">' + a.jml_cuti + '</td>' +
          '<td style="text-align:center;">' + a.jml_alpa + '</td><td style="text-align:center;">' + a.jml_dinas_luar + '</td>' +
          '<td style="text-align:center;">' + a.jml_lain + (a.keterangan_lain ? '<div class="form-hint">' + U.escapeHtml(a.keterangan_lain) + '</div>' : '') + '</td>' +
          '<td style="text-align:center;"><strong>' + a.persen_kehadiran + '%</strong></td></tr>';
      }).join('') : '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:16px;">Belum ada rekap absensi bulanan Anda pada tahun ' + curYear + '.</td></tr>';

      const cutiRows = cutiItems.length > 0 ? cutiItems.map(function (c) {
        return '<tr><td><strong>' + U.escapeHtml(String(c.jenis_cuti || '').replace(/_/g, ' ')) + '</strong><div class="form-hint">' + U.escapeHtml(c.nomor_surat_cuti || '-') + '</div></td>' +
          '<td>' + U.formatDateID(c.tanggal_mulai) + ' s.d. ' + U.formatDateID(c.tanggal_selesai) + ' (' + c.jumlah_hari_kerja + ' hr)</td>' +
          '<td>' + U.escapeHtml(c.pelimpahan_tugas || '-') + '</td>' +
          '<td><span class="badge ' + (c.status_cuti === 'DIBATALKAN' ? 'badge-inaktif' : 'badge-aktif') + '">' + U.escapeHtml(c.status_cuti) + '</span></td>' +
          '<td>' + (c.id_file_pdf ? '<button type="button" class="btn btn-outline btn-xs" data-own-cuti-pdf="' + U.escapeHtml(c.cuti_id) + '">📄 PDF SK Cuti</button>' : '-') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:14px;">Belum ada riwayat cuti tercatat pada tahun ' + curYear + '.</td></tr>';

      const asetRows = asetItems.length > 0 ? asetItems.map(function (a) {
        const pajakInfo = a.tgl_pajak_tahunan
          ? '<div class="form-hint">Pajak: ' + U.formatDateID(a.tgl_pajak_tahunan) + (a.pajak_alert ? ' <span class="badge badge-kadaluarsa">⚠️ Segera Bayar</span>' : '') + '</div>'
          : '';
        return '<tr><td><span class="badge badge-draf">' + U.escapeHtml(a.kategori_aset) + '</span><div style="font-weight:700;margin-top:3px;">' + U.escapeHtml(a.nama_aset) + '</div><div class="form-hint">' + U.escapeHtml(a.merk_tipe || '-') + '</div></td>' +
          '<td><code>' + U.escapeHtml(a.nomor_seri_imei || a.kode_barang_nup || '-') + '</code>' + (a.nomor_polisi ? '<div class="form-hint">Nopol: <strong>' + U.escapeHtml(a.nomor_polisi) + '</strong> | STNK: ' + U.escapeHtml(a.nomor_stnk || '-') + '</div>' : '') + pajakInfo + '</td>' +
          '<td>' + U.formatDateID(a.tgl_serah_terima) + '</td>' +
          '<td><span class="badge ' + (a.status_aset === 'DIPAKAI' ? 'badge-aktif' : 'badge-inaktif') + '">' + U.escapeHtml(a.status_aset) + '</span> <span class="badge badge-rdows">' + U.escapeHtml(a.kondisi_aset) + '</span></td>' +
          '<td>' + (a.id_file_pdf ? '<button type="button" class="btn btn-outline btn-xs" data-own-aset-pdf="' + U.escapeHtml(a.aset_id) + '">📄 BAST/STNK</button>' : '-') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:14px;">Tidak ada aset dinas yang tercatat atas nama Anda.</td></tr>';

      const cutiBannerToday = cutiToday.length > 0
        ? '<div class="detect-status detect-warn" style="margin-bottom:12px;">🏖️ <strong>Rekan Sedang Cuti Hari Ini (' + cutiToday.length + ' orang):</strong> ' +
          cutiToday.map(function (c) {
            return '<strong>' + U.escapeHtml(c.nama_lengkap) + '</strong> (' + U.escapeHtml(c.klaster_unit || '-') + (c.pelimpahan_tugas ? ', Pelimpahan: ' + U.escapeHtml(c.pelimpahan_tugas) : '') + ')';
          }).join(' • ') + '</div>'
        : '';

      bodyEl.innerHTML = [
        cutiBannerToday,
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-green"><div class="stat-num">' + (cutiRes.own_sisa_cuti_tahunan !== undefined ? cutiRes.own_sisa_cuti_tahunan : 12) + ' hr</div><div class="stat-lbl">Sisa Hak Cuti Tahunan (' + curYear + ')</div></div>',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + absItems.length + ' bln</div><div class="stat-lbl">Rekap Absensi Tercatat</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + asetItems.filter(function (x) { return x.status_aset === 'DIPAKAI'; }).length + ' unit</div><div class="stat-lbl">Aset Dinas Dipegang</div></div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🗓️ Rekap Absensi Bulanan Saya — Tahun ' + curYear + '</h4></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Bulan</th><th style="text-align:center;">Masuk</th><th style="text-align:center;">Ijin</th><th style="text-align:center;">Sakit</th><th style="text-align:center;">Cuti</th><th style="text-align:center;">Alpa</th><th style="text-align:center;">DL/Latih</th><th style="text-align:center;">Lain</th><th style="text-align:center;">Hadir</th></tr></thead><tbody>' + absRows + '</tbody></table></div></div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🏖️ Riwayat Cuti Saya (' + curYear + ')</h4></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Jenis &amp; Nomor Surat</th><th>Tanggal &amp; Lama</th><th>Pelimpahan Tugas</th><th>Status</th><th>Berkas</th></tr></thead><tbody>' + cutiRows + '</tbody></table></div></div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header"><div><h4 class="card-title">💻 Aset / Inventaris Dinas yang Dipegang Atas Nama Saya</h4><div class="form-hint">Harap menjaga kondisi aset dan melaporkan jika ada perpindahan pemegang atau mendekati jatuh tempo pajak STNK.</div></div></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Aset &amp; Merk</th><th>Nomor Seri / STNK &amp; Pajak</th><th>Tgl Serah Terima</th><th>Status &amp; Kondisi</th><th>BAST/STNK</th></tr></thead><tbody>' + asetRows + '</tbody></table></div></div>',
        '</div>'
      ].join('');

      bodyEl.querySelectorAll('button[data-own-cuti-pdf]').forEach(function (b) {
        b.addEventListener('click', async function () {
          U.setLoading(true, 'Membuka PDF Surat Cuti...');
          try {
            const st = await JDIH.API.call('stream_cuti_file', { cuti_id: b.dataset.ownCutiPdf });
            U.setLoading(false);
            await JDIH.Ecosystem.openPrivatePdfViewer(st, { doc_id: b.dataset.ownCutiPdf, nomor_dokumen: b.dataset.ownCutiPdf, judul_dokumen: 'Surat Cuti', label_kategori: 'SURAT CUTI', status_file: 'AKTIF' }, false);
          } catch (err) { U.setLoading(false); U.showToast(err.message, 'error'); }
        });
      });

      bodyEl.querySelectorAll('button[data-own-aset-pdf]').forEach(function (b) {
        b.addEventListener('click', async function () {
          U.setLoading(true, 'Membuka PDF BAST / STNK Aset...');
          try {
            const st = await JDIH.API.call('stream_aset_file', { aset_id: b.dataset.ownAsetPdf });
            U.setLoading(false);
            await JDIH.Ecosystem.openPrivatePdfViewer(st, { doc_id: b.dataset.ownAsetPdf, nomor_dokumen: b.dataset.ownAsetPdf, judul_dokumen: 'BAST / STNK Aset Dinas', label_kategori: 'ASET DINAS', status_file: 'AKTIF' }, false);
          } catch (err) { U.setLoading(false); U.showToast(err.message, 'error'); }
        });
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  JDIH.PortalHR = {
    mount: mount
  };
})(window);
