/**
 * ============================================================================
 * FILE: js/admin-vault.js (Modul Baru v4.0 — Pilar 3: Brankas Dokumen Statis)
 * Akses Khusus: SUPER_ADMIN & Pemegang Flag flag_brankas_statis
 * 1. Kendali Dokumen Statis & Vital Non-SRIKANDI (Izin Operasional, Sertifikat
 *    Tanah/PBG/IMB, PKS/MoU, Sertifikat Akreditasi, Kalibrasi Alkes, IPAL/B3)
 *    + Wajib PDF + OCR Multi-Nomor Surat + Watermark/QR vs Unduh Utuh
 *    + BA Delete Guard (tidak bisa dihapus permanen jika sudah masuk BA)
 * 2. Antrean Penerbitan Batch Berita Acara Alih Media (ANRI) — Gabungan dari
 *    Brankas Statis & Berkas Kepegawaian yang ditandai Alih Media Hardcopy
 * 3. Arsip Berita Acara Alih Media Terbit (Cetak Draft BA, Unggah PDF BA Sah
 *    Bertanda Tangan Basah/TTE, dan Pratinjau PDF BA)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const KATEGORI_STATIS = [
    'Izin Operasional & Registrasi Fasyankes',
    'Sertifikat Tanah, IMB / PBG & Aset Vital',
    'Sertifikat Akreditasi & Mutu',
    'PKS / MoU / Kontrak Kerja Sama',
    'Kalibrasi Alat Kesehatan & Sarpras',
    'Perizinan Lingkungan (SPPL / IPAL / TPS B3)',
    'Dokumen BLUD & Legalitas Keuangan',
    'Arsip Statis / Vital Lainnya'
  ];

  const state = {
    activeSubTab: 'docs', // 'docs' | 'queue' | 'batches'
    docs: [],
    queueItems: [],
    batches: []
  };

  function isValidPdfFile(file) {
    if (!file) return { valid: false, msg: 'Pilih berkas PDF terlebih dahulu.' };
    if (!/\.pdf$/i.test(file.name) && String(file.type).toLowerCase() !== 'application/pdf') {
      return { valid: false, msg: 'Hanya format PDF (.pdf) yang diperbolehkan.' };
    }
    if (file.size > 5 * 1024 * 1024) {
      return { valid: false, msg: 'Ukuran berkas melebihi batas maksimal 5 MB.' };
    }
    return { valid: true };
  }

  /**
   * Ekstraksi cepat kandidat nomor surat di browser sebelum fallback ke OCR server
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
      if (text.trim().length < 25) return { isScan: true, candidates: [] };

      const seen = {};
      const out = [];
      const addHit = function (raw, tipe) {
        const clean = String(raw || '').trim().replace(/^[:.\-\s]+|[:.\-\s,;]+$/g, '');
        if (clean.length < 5 || clean.length > 75 || !/[0-9]/.test(clean)) return;
        const k = clean.toUpperCase();
        if (seen[k]) return;
        seen[k] = true;
        out.push({ nomor: clean, tipe: tipe });
      };

      const rx1 = /(?:Nomor|No\.?\s*(?:SK|Izin|PKS|MoU|Sertifikat|Surat|Reg)?)\s*[:=]\s*([A-Z0-9][A-Z0-9.\/\-_ ]{4,55})/gi;
      let m;
      while ((m = rx1.exec(text)) !== null) addHit(m[1], 'Berlabel');

      const rx2 = /\b\d{2,4}(?:\.\d{1,3}){0,4}\/[A-Z0-9.\-]{1,15}(?:\/[A-Z0-9.\-]{1,20}){1,4}\b/gi;
      while ((m = rx2.exec(text)) !== null) addHit(m[0], 'Nomor Dinas / Legal');

      return { isScan: false, candidates: out.slice(0, 12) };
    } catch (e) {
      return { isScan: true, candidates: [] };
    }
  }

  /**
   * ==========================================================================
   * HUB UTAMA BRANKAS DOKUMEN STATIS & BERITA ACARA ALIH MEDIA
   * ==========================================================================
   */
  async function loadVaultHub(subTab) {
    if (subTab) state.activeSubTab = subTab;
    const box = document.getElementById('adminVaultContainer');
    if (!box) return;

    box.innerHTML = [
      '<div class="detect-status detect-ok" style="margin-bottom:12px;">',
      '  🔐 <strong>Brankas Dokumen Statis &amp; Vital (Pendamping Non-SRIKANDI):</strong> Khusus penyimpanan dokumen legalitas permanen/periodik di luar surat-menyurat harian SRIKANDI, dilengkapi Berita Acara Alih Media sesuai kaidah kearsipan ANRI.',
      '</div>',
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'docs' ? 'btn-primary' : 'btn-outline') + '" data-vlt-sub="docs">🔐 1. Brankas Dokumen Statis</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'queue' ? 'btn-primary' : 'btn-outline') + '" data-vlt-sub="queue">📋 2. Antrean BA Alih Media</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'batches' ? 'btn-primary' : 'btn-outline') + '" data-vlt-sub="batches">📜 3. Arsip Berita Acara Terbit</button>',
      '</div>',
      '<div id="adminVaultSubBody"></div>'
    ].join('');

    box.querySelectorAll('button[data-vlt-sub]').forEach(function (b) {
      b.addEventListener('click', function () { loadVaultHub(b.dataset.vltSub); });
    });

    const subBody = box.querySelector('#adminVaultSubBody');
    if (state.activeSubTab === 'docs') await renderDocsSubTab(subBody);
    else if (state.activeSubTab === 'queue') await renderQueueSubTab(subBody);
    else await renderBatchesSubTab(subBody);
  }

  /**
   * ==========================================================================
   * SUB-TAB 1: DAFTAR & PENGELOLAAN DOKUMEN STATIS / VITAL
   * ==========================================================================
   */
  async function renderDocsSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat Brankas Dokumen Statis &amp; Vital...</div>';

    try {
      const res = await JDIH.API.call('list_vault_documents', {});
      state.docs = res.documents || [];

      let cntAktif = 0, cntExpSoon = 0, cntNeedBa = 0, cntSudahBa = 0;
      state.docs.forEach(function (d) {
        if (String(d.status_file || 'AKTIF').toUpperCase() === 'AKTIF') cntAktif++;
        if (d.expiring_soon || d.is_expired) cntExpSoon++;
        if (d.perlu_ba_alih_media === 'YA') {
          if (d.status_alih_media === 'SUDAH_BA') cntSudahBa++;
          else cntNeedBa++;
        }
      });

      const katOpts = '<option value="ALL">Semua Kategori Statis</option>' +
        KATEGORI_STATIS.map(function (k) {
          return '<option value="' + U.escapeHtml(k) + '">' + U.escapeHtml(k) + '</option>';
        }).join('');

      bodyEl.innerHTML = [
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + state.docs.length + '</div><div class="stat-lbl">Total Dokumen Brankas</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + cntAktif + '</div><div class="stat-lbl">Status AKTIF</div></div>',
        '  <div class="stat-card stat-red"><div class="stat-num">' + cntExpSoon + '</div><div class="stat-lbl">Kadaluarsa / &le;60 Hari</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + cntNeedBa + ' / ' + cntSudahBa + '</div><div class="stat-lbl">Antrean BA / Sudah BA</div></div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">🔐 Daftar Arsip Dokumen Statis &amp; Vital Puskesmas</h4><div class="form-hint">Berkas yang telah masuk Berita Acara Alih Media terlindungi dari penghapusan permanen (otomatis menjadi INAKTIF jika ditarik).</div></div>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        '      <button type="button" class="btn btn-accent btn-sm" id="btnVaultCsv">📊 Ekspor CSV</button>',
        '      <button type="button" class="btn btn-primary btn-sm" id="btnVaultAdd">➕ Unggah Dokumen Statis PDF</button>',
        '    </div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:12px;">',
        '      <input type="text" id="vltSearch" class="input" placeholder="Cari nomor, judul, penerbit, lokasi fisik...">',
        '      <select id="vltKatFilter" class="select">' + katOpts + '</select>',
        '      <select id="vltStatusFilter" class="select"><option value="ALL">Semua Status</option><option value="AKTIF">AKTIF</option><option value="INAKTIF">INAKTIF</option></select>',
        '      <select id="vltBaFilter" class="select"><option value="ALL">Semua Status Alih Media</option><option value="BELUM_BA">⏳ Antrean BA Alih Media</option><option value="SUDAH_BA">📜 Sudah Masuk BA</option></select>',
        '    </div>',
        '    <div class="table-wrap"><table class="data-table">',
        '      <thead><tr><th>Kategori &amp; Nomor</th><th>Judul, Penerbit &amp; Lokasi Fisik</th><th>Masa Berlaku &amp; BA</th><th>Status</th><th>Aksi</th></tr></thead>',
        '      <tbody id="vltDocsTbody"></tbody>',
        '    </table></div>',
        '  </div>',
        '</div>'
      ].join('');

      function paintDocs() {
        const q = (bodyEl.querySelector('#vltSearch')?.value || '').trim().toLowerCase();
        const kt = bodyEl.querySelector('#vltKatFilter')?.value || 'ALL';
        const st = bodyEl.querySelector('#vltStatusFilter')?.value || 'ALL';
        const ba = bodyEl.querySelector('#vltBaFilter')?.value || 'ALL';

        const list = state.docs.filter(function (d) {
          if (kt !== 'ALL' && d.kategori_statis !== kt) return false;
          if (st !== 'ALL' && String(d.status_file || 'AKTIF').toUpperCase() !== st) return false;
          if (ba === 'BELUM_BA' && !(d.perlu_ba_alih_media === 'YA' && d.status_alih_media !== 'SUDAH_BA')) return false;
          if (ba === 'SUDAH_BA' && d.status_alih_media !== 'SUDAH_BA') return false;
          if (q) {
            const hay = [d.nomor_dokumen, d.judul_dokumen, d.kategori_statis, d.instansi_penerbit, d.lokasi_fisik_asli, d.keterangan].join(' ').toLowerCase();
            if (hay.indexOf(q) === -1) return false;
          }
          return true;
        });

        const tbody = bodyEl.querySelector('#vltDocsTbody');
        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:22px;color:var(--text-muted);">Belum ada dokumen statis sesuai filter.</td></tr>';
          return;
        }

        tbody.innerHTML = list.map(function (d) {
          const stF = String(d.status_file || 'AKTIF').toUpperCase();
          const masaHtml = d.berlaku_seumur_hidup === 'YA'
            ? '<span class="badge badge-aktif">Permanen / Seumur Hidup</span>'
            : (d.tanggal_berlaku_sd
              ? 's.d. <strong>' + U.formatDateID(d.tanggal_berlaku_sd) + '</strong>' +
                (d.is_expired ? ' <span class="badge badge-kadaluarsa">Kadaluarsa</span>' : (d.expiring_soon ? ' <span class="badge badge-warning">Segera Habis</span>' : ''))
              : '-');

          const baHtml = d.perlu_ba_alih_media === 'YA'
            ? (d.status_alih_media === 'SUDAH_BA'
              ? '<div class="form-hint" style="color:var(--success);">📜 BA: <strong>' + U.escapeHtml(d.nomor_ba_alih_media) + '</strong></div>'
              : '<div class="form-hint" style="color:#b45309;">⏳ Antrean BA Alih Media</div>')
            : '<div class="form-hint">Dokumen Lahir Digital</div>';

          return '<tr>' +
            '<td><span class="badge badge-akred">' + U.escapeHtml(d.kategori_statis) + '</span>' +
            '<div class="doc-number" style="margin-top:4px;">' + U.escapeHtml(d.nomor_dokumen || '-') + '</div>' +
            '<div class="form-hint">' + U.escapeHtml(d.vault_doc_id) + ' • ' + U.formatSizeKB(d.ukuran_kb) + '</div></td>' +
            '<td><strong>' + U.escapeHtml(d.judul_dokumen) + '</strong>' +
            '<div class="form-hint">Penerbit: ' + U.escapeHtml(d.instansi_penerbit || '-') + ' • Thn ' + U.escapeHtml(d.tahun_dokumen || '-') + '</div>' +
            (d.lokasi_fisik_asli ? '<div class="form-hint">🗄️ Fisik: ' + U.escapeHtml(d.lokasi_fisik_asli) + '</div>' : '') + '</td>' +
            '<td>' + masaHtml + baHtml + '</td>' +
            '<td><span class="badge ' + (stF === 'AKTIF' ? 'badge-aktif' : 'badge-inaktif') + '">' + stF + '</span><div class="form-hint">' + U.escapeHtml(d.tingkat_akses || 'INTERNAL_ADMIN') + '</div></td>' +
            '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
            '  <button type="button" class="btn btn-primary btn-xs" data-vact="view" data-id="' + U.escapeHtml(d.vault_doc_id) + '">🛡️ WM+QR</button>' +
            '  <button type="button" class="btn btn-accent btn-xs" data-vact="raw" data-id="' + U.escapeHtml(d.vault_doc_id) + '">⬇️ Utuh</button>' +
            '  <button type="button" class="btn btn-outline btn-xs" data-vact="edit" data-id="' + U.escapeHtml(d.vault_doc_id) + '">✏️ Edit</button>' +
            '  <button type="button" class="btn btn-danger btn-xs" data-vact="del" data-id="' + U.escapeHtml(d.vault_doc_id) + '">🗑️</button>' +
            '</div></td>' +
            '</tr>';
        }).join('');

        tbody.querySelectorAll('button[data-vact]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const doc = state.docs.find(function (x) { return x.vault_doc_id === btn.dataset.id; });
            if (!doc) return;
            const act = btn.dataset.vact;
            if (act === 'view' || act === 'raw') openVaultPdf(doc, act);
            else if (act === 'edit') openVaultDocModal(doc, function () { renderDocsSubTab(bodyEl); });
            else if (act === 'del') handleDeleteVaultDoc(doc, bodyEl);
          });
        });
      }

      paintDocs();
      ['#vltSearch', '#vltKatFilter', '#vltStatusFilter', '#vltBaFilter'].forEach(function (sel) {
        const el = bodyEl.querySelector(sel);
        if (el) el.addEventListener(sel === '#vltSearch' ? 'input' : 'change', paintDocs);
      });

      bodyEl.querySelector('#btnVaultAdd').addEventListener('click', function () {
        openVaultDocModal(null, function () { renderDocsSubTab(bodyEl); });
      });

      bodyEl.querySelector('#btnVaultCsv').addEventListener('click', function () {
        if (JDIH.ExportV4 && JDIH.ExportV4.exportVaultCsv) {
          JDIH.ExportV4.exportVaultCsv(state.docs);
          return;
        }
        const cols = ['vault_doc_id', 'kategori_statis', 'nomor_dokumen', 'judul_dokumen', 'instansi_penerbit', 'tahun_dokumen', 'tanggal_terbit', 'tanggal_berlaku_sd', 'status_file', 'status_alih_media', 'nomor_ba_alih_media', 'lokasi_fisik_asli'];
        const lines = [cols.join(';')].concat(state.docs.map(function (d) {
          return cols.map(function (c) { return '"' + String(d[c] || '').replace(/"/g, '""') + '"'; }).join(';');
        }));
        const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Brankas_Dokumen_Statis_' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  async function openVaultPdf(doc, mode) {
    const U = JDIH.Utils;
    U.setLoading(true, mode === 'raw' ? 'Mengunduh PDF asli utuh...' : 'Menyiapkan pratinjau ber-Watermark & QR...');
    try {
      const st = await JDIH.API.call('stream_vault_document', {
        vault_doc_id: doc.vault_doc_id,
        intent: mode === 'raw' ? 'download' : 'view'
      });
      U.setLoading(false);
      if (mode === 'raw') {
        JDIH.Ecosystem.downloadOriginalPdf(st);
      } else {
        await JDIH.Ecosystem.openPrivatePdfViewer(st, {
          doc_id: doc.vault_doc_id,
          nomor_dokumen: doc.nomor_dokumen || doc.vault_doc_id,
          judul_dokumen: doc.judul_dokumen,
          status_file: doc.status_file || 'AKTIF',
          label_kategori: 'BRANKAS STATIS • ' + doc.kategori_statis,
          allow_original_download: true
        }, false);
      }
    } catch (err) {
      U.setLoading(false);
      U.showToast(err.message, 'error');
    }
  }

  async function handleDeleteVaultDoc(doc, bodyEl) {
    const U = JDIH.Utils;
    const isBaLocked = doc.status_alih_media === 'SUDAH_BA';
    const msg = isBaLocked
      ? 'Dokumen "' + doc.judul_dokumen + '" sudah tercatat dalam BA Alih Media (' + doc.nomor_ba_alih_media + ').\nSistem akan melindungi arsip dengan mengubah statusnya menjadi INAKTIF (bukan hapus permanen). Lanjutkan?'
      : 'Hapus dokumen statis "' + doc.judul_dokumen + '" dari Brankas?';
    if (!confirm(msg)) return;

    U.setLoading(true, 'Memproses penghapusan / penonaktifan berkas...');
    try {
      const res = await JDIH.API.call('delete_vault_document', { vault_doc_id: doc.vault_doc_id });
      if (res.action_taken === 'INACTIVATED_BA_GUARD') {
        U.showToast('BA Guard aktif: berkas diubah menjadi INAKTIF agar jejak Berita Acara Alih Media tetap utuh.', 'info');
      } else {
        U.showToast('Dokumen statis berhasil dihapus.', 'success');
      }
      await renderDocsSubTab(bodyEl);
    } catch (err) {
      U.showToast(err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  function openVaultDocModal(existing, onSaved) {
    const U = JDIH.Utils;
    const isEdit = Boolean(existing);
    let selectedFile = null;

    let modal = document.getElementById('adminVaultDocModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminVaultDocModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const katOpts = KATEGORI_STATIS.map(function (k) {
      const sel = existing && existing.kategori_statis === k ? ' selected' : '';
      return '<option value="' + U.escapeHtml(k) + '"' + sel + '>' + U.escapeHtml(k) + '</option>';
    }).join('');

    const curBa = existing ? existing.perlu_ba_alih_media === 'YA' : true;
    const baLocked = existing && existing.status_alih_media === 'SUDAH_BA';

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>' + (isEdit ? '✏️ Edit / Replace Dokumen Statis' : '➕ Unggah Dokumen Statis / Vital Baru (Wajib PDF)') + '</h3><button type="button" class="modal-close" id="closeVltM">&times;</button></div>',
      '  <form id="adminVaultDocForm"><div class="modal-body" style="max-height:74vh;overflow-y:auto;">',
      '    <div class="form-group">',
      '      <label class="form-label">Berkas PDF ' + (isEdit ? '(Kosongkan jika tidak mengganti file)' : '* (Wajib .pdf, Maks. 5 MB)') + '</label>',
      '      <input type="file" id="vmPdf" class="input" accept=".pdf,application/pdf"' + (isEdit ? '' : ' required') + '>',
      '      <div id="vmOcrBox" class="hidden" style="margin-top:8px;"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Kategori Dokumen Statis *</label><select id="vmKat" class="select" required>' + katOpts + '</select></div>',
      '      <div class="form-group"><label class="form-label">Nomor Surat / Sertifikat / Izin / PKS</label><input type="text" id="vmNomor" class="input" placeholder="Ketik atau klik kandidat OCR..." value="' + U.escapeHtml(existing ? existing.nomor_dokumen : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Judul Dokumen Vital / Statis *</label><input type="text" id="vmJudul" class="input" required placeholder="Misal: Sertifikat Akreditasi Paripurna 2024-2029" value="' + U.escapeHtml(existing ? existing.judul_dokumen : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Instansi Penerbit / Pihak Rekanan</label><input type="text" id="vmPenerbit" class="input" placeholder="Kemenkes / DPMPTSP / BPN / Dinkes" value="' + U.escapeHtml(existing ? existing.instansi_penerbit : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Tahun Dokumen</label><input type="number" id="vmTahun" class="input" value="' + U.escapeHtml(existing ? existing.tahun_dokumen : new Date().getFullYear()) + '"></div>',
      '      <div class="form-group"><label class="form-label">Tanggal Terbit</label><input type="date" id="vmTglTerbit" class="input" value="' + U.escapeHtml(existing ? existing.tanggal_terbit : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Berlaku Sampai</label><input type="date" id="vmExp" class="input" value="' + U.escapeHtml(existing ? existing.tanggal_berlaku_sd : '') + '"><label style="font-size:12px;margin-top:4px;display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="vmLife"' + (existing && existing.berlaku_seumur_hidup === 'YA' ? ' checked' : '') + '> Berlaku Permanen / Seumur Hidup</label></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Status File</label><select id="vmStatus" class="select"><option value="AKTIF"' + (!existing || existing.status_file === 'AKTIF' ? ' selected' : '') + '>AKTIF (Berlaku)</option><option value="INAKTIF"' + (existing && existing.status_file === 'INAKTIF' ? ' selected' : '') + '>INAKTIF (Arsip Historis)</option></select></div>',
      '      <div class="form-group"><label class="form-label">Tingkat Akses</label><select id="vmAkses" class="select"><option value="INTERNAL_ADMIN"' + (!existing || existing.tingkat_akses === 'INTERNAL_ADMIN' ? ' selected' : '') + '>Pengelola Brankas &amp; Super Admin</option><option value="RAHASIA_PIMPINAN"' + (existing && existing.tingkat_akses === 'RAHASIA_PIMPINAN' ? ' selected' : '') + '>Rahasia Pimpinan / Super Admin</option><option value="SELURUH_KARYAWAN"' + (existing && existing.tingkat_akses === 'SELURUH_KARYAWAN' ? ' selected' : '') + '>Dapat Dibaca Internal Karyawan</option></select></div>',
      '    </div>',
      '    <div style="padding:10px 12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);margin-bottom:10px;">',
      '      <label style="font-weight:700;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">',
      '        <input type="checkbox" id="vmPerluBa"' + (curBa ? ' checked' : '') + (baLocked ? ' disabled' : '') + '> 📜 Hasil scan alih media dari Hardcopy asli (masukkan ke antrean Berita Acara Alih Media ANRI)',
      '      </label>',
      (baLocked ? '<div class="form-hint" style="color:var(--success);">Terkunci dalam Berita Acara Alih Media: <strong>' + U.escapeHtml(existing.nomor_ba_alih_media) + '</strong></div>' : ''),
      '      <div id="vmBaDetail" class="' + (curBa ? '' : 'hidden') + '" style="margin-top:8px;">',
      '        <div class="form-grid-3">',
      '          <div class="form-group"><label class="form-label">Kondisi Fisik Asli</label><select id="vmKondisi" class="select"><option value="Baik"' + (!existing || existing.kondisi_fisik_asli === 'Baik' ? ' selected' : '') + '>Baik</option><option value="Cukup"' + (existing && existing.kondisi_fisik_asli === 'Cukup' ? ' selected' : '') + '>Cukup</option><option value="Rusak Ringan"' + (existing && existing.kondisi_fisik_asli === 'Rusak Ringan' ? ' selected' : '') + '>Rusak Ringan</option></select></div>',
      '          <div class="form-group"><label class="form-label">Lokasi Simpan Fisik Asli</label><input type="text" id="vmLokasi" class="input" placeholder="Brankas Besi TU / Map Vital" value="' + U.escapeHtml(existing ? existing.lokasi_fisik_asli : '') + '"></div>',
      '          <div class="form-group"><label class="form-label">Media Asli</label><input type="text" id="vmMedia" class="input" value="' + U.escapeHtml(existing && existing.media_asli ? existing.media_asli : 'Kertas Asli Berstempel Basah') + '"></div>',
      '        </div>',
      '      </div>',
      '    </div>',
      '    <div class="form-group"><label class="form-label">Keterangan / Ringkasan</label><textarea id="vmKet" class="textarea" rows="2">' + U.escapeHtml(existing ? existing.keterangan : '') + '</textarea></div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelVltM">Batal</button><button type="submit" class="btn btn-primary" id="saveVltBtn">💾 ' + (isEdit ? 'Simpan Perubahan' : 'Unggah ke Brankas') + '</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeVltM').addEventListener('click', closeFn);
    modal.querySelector('#cancelVltM').addEventListener('click', closeFn);

    const baChk = modal.querySelector('#vmPerluBa');
    baChk.addEventListener('change', function () {
      modal.querySelector('#vmBaDetail').classList.toggle('hidden', !baChk.checked);
    });

    const pdfInp = modal.querySelector('#vmPdf');
    const ocrBox = modal.querySelector('#vmOcrBox');
    const nomorInp = modal.querySelector('#vmNomor');

    function renderOcrCandidates(candidates, allowServerBtn, fileRef) {
      let html = '';
      if (candidates && candidates.length > 0) {
        html = '<div class="detect-status detect-ok" style="flex-direction:column;align-items:flex-start;gap:6px;">' +
          '<div>🔎 <strong>Kandidat Nomor Surat Terdeteksi</strong> (klik untuk mengisi):</div>' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
          candidates.map(function (c) {
            return '<button type="button" class="btn btn-outline btn-xs vlt-ocr-pick" data-num="' + U.escapeHtml(c.nomor) + '" style="background:#fff;"><code>' + U.escapeHtml(c.nomor) + '</code></button>';
          }).join('') + '</div></div>';
      } else if (allowServerBtn && fileRef) {
        html = '<div class="detect-status detect-warn"><span>📷 PDF berupa hasil scan gambar. Klik OCR Server untuk mendeteksi nomor dokumen:</span>' +
          '<button type="button" class="btn btn-primary btn-xs" id="btnVltServerOcr">🔍 Pindai Nomor (OCR)</button></div>';
      }
      if (!html) { ocrBox.classList.add('hidden'); return; }
      ocrBox.innerHTML = html;
      ocrBox.classList.remove('hidden');

      ocrBox.querySelectorAll('.vlt-ocr-pick').forEach(function (b) {
        b.addEventListener('click', function () {
          nomorInp.value = b.dataset.num;
          U.showToast('Nomor diterapkan: ' + b.dataset.num, 'success');
        });
      });

      const srvBtn = ocrBox.querySelector('#btnVltServerOcr');
      if (srvBtn && fileRef) {
        srvBtn.addEventListener('click', async function () {
          srvBtn.disabled = true;
          srvBtn.textContent = '⏳ Memindai OCR...';
          try {
            const b64 = await U.readFileAsBase64(fileRef);
            const r = await JDIH.API.call('ocr_extract_all_numbers', { base64: b64, file_name: fileRef.name }, { timeoutMs: 60000 });
            if (r.candidates && r.candidates.length > 0) {
              if (!nomorInp.value.trim()) nomorInp.value = r.candidates[0].nomor;
              renderOcrCandidates(r.candidates, false, null);
            } else {
              ocrBox.innerHTML = '<div class="detect-status detect-warn">ℹ️ Tidak ditemukan pola nomor otomatis. Silakan ketik manual.</div>';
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
      if (!chk.valid) { U.showToast(chk.msg, 'error'); pdfInp.value = ''; selectedFile = null; return; }
      selectedFile = f;
      const scan = await extractClientPdfNumbers(f);
      if (scan.candidates.length > 0 && !nomorInp.value.trim()) nomorInp.value = scan.candidates[0].nomor;
      renderOcrCandidates(scan.candidates, scan.isScan || scan.candidates.length === 0, f);
    });

    modal.querySelector('#adminVaultDocForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!isEdit && !selectedFile) {
        U.showToast('Pilih berkas PDF terlebih dahulu.', 'warning');
        return;
      }
      U.setLoading(true, isEdit ? 'Menyimpan pembaruan dokumen statis...' : 'Mengunggah dokumen PDF ke Brankas Statis...');
      try {
        const payload = {
          kategori_statis: modal.querySelector('#vmKat').value,
          nomor_dokumen: nomorInp.value.trim(),
          judul_dokumen: modal.querySelector('#vmJudul').value.trim(),
          instansi_penerbit: modal.querySelector('#vmPenerbit').value.trim(),
          tahun_dokumen: modal.querySelector('#vmTahun').value.trim(),
          tanggal_terbit: modal.querySelector('#vmTglTerbit').value,
          tanggal_berlaku_sd: modal.querySelector('#vmExp').value,
          berlaku_seumur_hidup: modal.querySelector('#vmLife').checked ? 'YA' : 'TIDAK',
          status_file: modal.querySelector('#vmStatus').value,
          tingkat_akses: modal.querySelector('#vmAkses').value,
          perlu_ba_alih_media: baChk.checked ? 'YA' : 'TIDAK',
          kondisi_fisik_asli: modal.querySelector('#vmKondisi').value,
          lokasi_fisik_asli: modal.querySelector('#vmLokasi').value.trim(),
          media_asli: modal.querySelector('#vmMedia').value.trim(),
          keterangan: modal.querySelector('#vmKet').value.trim()
        };

        if (selectedFile) {
          payload.file_pdf = {
            name: selectedFile.name,
            mimeType: 'application/pdf',
            base64: await U.readFileAsBase64(selectedFile)
          };
        }

        if (isEdit) {
          payload.vault_doc_id = existing.vault_doc_id;
          await JDIH.API.call('update_vault_document', payload, { timeoutMs: 90000 });
          U.showToast('Dokumen statis berhasil diperbarui!', 'success');
        } else {
          await JDIH.API.call('create_vault_document', payload, { timeoutMs: 90000 });
          U.showToast('Dokumen statis berhasil disimpan ke Brankas!', 'success');
        }
        closeFn();
        if (typeof onSaved === 'function') await onSaved();
      } catch (err) {
        U.showToast(err.message, 'error');
      } finally {
        U.setLoading(false);
      }
    });
  }

  /**
   * ==========================================================================
   * SUB-TAB 2: ANTREAN & PENERBITAN BATCH BERITA ACARA ALIH MEDIA (ANRI)
   * ==========================================================================
   */
  async function renderQueueSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat antrean berkas hasil scan Hardcopy→Softcopy...</div>';

    try {
      const res = await JDIH.API.call('list_alih_media_queue', {});
      state.queueItems = res.items || [];
      const me = JDIH.Auth.getUser();
      const today = new Date().toISOString().slice(0, 10);

      const rowsHtml = state.queueItems.length > 0 ? state.queueItems.map(function (it, idx) {
        const srcBadge = it.sumber_pilar === 'KEPEGAWAIAN'
          ? '<span class="badge badge-draf">👤 Kepegawaian</span>'
          : '<span class="badge badge-akred">🔐 Brankas Statis</span>';
        return '<tr>' +
          '<td style="text-align:center;"><input type="checkbox" class="ba-q-chk" data-idx="' + idx + '" checked></td>' +
          '<td>' + srcBadge + '<div class="form-hint"><code>' + U.escapeHtml(it.source_doc_id) + '</code></div></td>' +
          '<td><strong>' + U.escapeHtml(it.judul_berkas) + '</strong><div class="form-hint">No: ' + U.escapeHtml(it.nomor_dokumen || '-') + ' • ' + U.escapeHtml(it.kategori || '-') + '</div></td>' +
          '<td>' + U.escapeHtml(it.pemilik_atau_unit || '-') + '</td>' +
          '<td>' + U.escapeHtml(it.media_asli || 'Kertas Asli') + '<div class="form-hint">Kondisi: ' + U.escapeHtml(it.kondisi_fisik_asli || 'Baik') + ' • Lokasi: ' + U.escapeHtml(it.lokasi_fisik_asli || '-') + '</div></td>' +
          '</tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;padding:22px;color:var(--text-muted);">✅ Tidak ada antrean berkas alih media yang belum masuk Berita Acara.</td></tr>';

      bodyEl.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><div><h4 class="card-title">📋 Penerbitan Batch Berita Acara Alih Media Arsip (' + state.queueItems.length + ' Berkas dalam Antrean)</h4><div class="form-hint">Centang berkas yang telah selesai dipindai (Hardcopy→PDF) lalu terbitkan Berita Acara Alih Media. Setelah terbit, seluruh berkas terpilih otomatis terkunci (<code>SUDAH_BA</code>).</div></div></div>',
        '  <div class="card-body">',
        '    <form id="formCreateBaBatch">',
        '      <div class="form-grid-2">',
        '        <div class="form-group"><label class="form-label">Nomor Berita Acara Alih Media *</label><input type="text" id="baNomor" class="input" required placeholder="Misal: 000.5.6/01/BA-AM/430.10.2.15/2026"></div>',
        '        <div class="form-group"><label class="form-label">Tanggal Pelaksanaan Alih Media *</label><input type="date" id="baTgl" class="input" required value="' + today + '"></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Pelaksana Alih Media *</label><input type="text" id="baPelaksana" class="input" required value="' + U.escapeHtml(me ? me.nama_lengkap : '') + '"></div>',
        '        <div class="form-group"><label class="form-label">Pejabat Mengetahui (Kepala Puskesmas / KTU) *</label><input type="text" id="baPejabat" class="input" required placeholder="Kepala UPTD Puskesmas"></div>',
        '        <div class="form-group"><label class="form-label">Perangkat / Metode Scan</label><input type="text" id="baAlat" class="input" value="Scanner PDF 300 DPI (Format PDF/A)"></div>',
        '      </div>',
        '      <div class="form-group"><label class="form-label">Keterangan / Dasar Pelaksanaan</label><input type="text" id="baKet" class="input" value="Alih media arsip aktif/vital dari media kertas ke dokumen elektronik sesuai kaidah ANRI dan tata kelola akreditasi Puskesmas."></div>',
        '      <div class="table-wrap" style="margin-bottom:12px;"><table class="data-table">',
        '        <thead><tr><th style="width:40px;text-align:center;"><input type="checkbox" id="baChkAll" checked></th><th>Sumber Pilar</th><th>Judul &amp; Nomor Berkas</th><th>Pemilik / Unit</th><th>Fisik Asli &amp; Lokasi</th></tr></thead>',
        '        <tbody>' + rowsHtml + '</tbody>',
        '      </table></div>',
        '      <button type="submit" class="btn btn-primary" id="btnSubmitBaBatch"' + (state.queueItems.length === 0 ? ' disabled' : '') + '>📜 Terbitkan &amp; Kunci Batch Berita Acara Alih Media</button>',
        '    </form>',
        '  </div>',
        '</div>'
      ].join('');

      const chkAll = bodyEl.querySelector('#baChkAll');
      if (chkAll) {
        chkAll.addEventListener('change', function () {
          bodyEl.querySelectorAll('.ba-q-chk').forEach(function (c) { c.checked = chkAll.checked; });
        });
      }

      bodyEl.querySelector('#formCreateBaBatch').addEventListener('submit', async function (e) {
        e.preventDefault();
        const picked = [];
        bodyEl.querySelectorAll('.ba-q-chk:checked').forEach(function (c) {
          const item = state.queueItems[Number(c.dataset.idx)];
          if (item) picked.push({ sumber_pilar: item.sumber_pilar, source_doc_id: item.source_doc_id });
        });
        if (picked.length === 0) {
          U.showToast('Pilih minimal 1 berkas pada antrean untuk dimasukkan ke Berita Acara.', 'warning');
          return;
        }
        if (!confirm('Terbitkan Berita Acara Alih Media untuk ' + picked.length + ' berkas terpilih?\nBerkas akan terkunci permanen dari penghapusan.')) return;

        U.setLoading(true, 'Menerbitkan & mengunci Batch Berita Acara Alih Media...');
        try {
          await JDIH.API.call('create_alih_media_batch', {
            nomor_ba: bodyEl.querySelector('#baNomor').value.trim(),
            tanggal_ba: bodyEl.querySelector('#baTgl').value,
            pelaksana: bodyEl.querySelector('#baPelaksana').value.trim(),
            pejabat_mengetahui: bodyEl.querySelector('#baPejabat').value.trim(),
            perangkat_scan: bodyEl.querySelector('#baAlat').value.trim(),
            keterangan: bodyEl.querySelector('#baKet').value.trim(),
            items: picked
          });
          U.showToast('Batch Berita Acara Alih Media berhasil diterbitkan (' + picked.length + ' berkas terkunci)!', 'success');
          await loadVaultHub('batches');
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
   * SUB-TAB 3: ARSIP BERITA ACARA ALIH MEDIA TERBIT + UPLOAD PDF TTD SAH
   * ==========================================================================
   */
  async function renderBatchesSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat arsip Berita Acara Alih Media terbit...</div>';

    try {
      const res = await JDIH.API.call('list_alih_media_batches', {});
      state.batches = res.batches || [];

      const rowsHtml = state.batches.length > 0 ? state.batches.map(function (b) {
        const hasSigned = Boolean(b.id_file_ba_signed);
        return '<tr>' +
          '<td><div class="doc-number">' + U.escapeHtml(b.nomor_ba) + '</div><div class="form-hint">' + U.escapeHtml(b.ba_id) + ' • ' + U.formatDateID(b.tanggal_ba) + '</div></td>' +
          '<td><strong>' + (b.jumlah_berkas || (b.items ? b.items.length : 0)) + ' berkas</strong><div class="form-hint">Pelaksana: ' + U.escapeHtml(b.pelaksana || '-') + ' • Mengetahui: ' + U.escapeHtml(b.pejabat_mengetahui || '-') + '</div></td>' +
          '<td>' + (hasSigned ? '<span class="badge badge-aktif">✅ PDF BA SAH TERUNGGAH</span>' : '<span class="badge badge-warning">⏳ MENUNGGU UPLOAD TTD</span>') + '</td>' +
          '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
          '  <button type="button" class="btn btn-primary btn-xs" data-ba-print="' + U.escapeHtml(b.ba_id) + '">🖨️ Cetak Draft BA</button>' +
          '  <button type="button" class="btn btn-accent btn-xs" data-ba-upload="' + U.escapeHtml(b.ba_id) + '">📤 ' + (hasSigned ? 'Ganti PDF Sah' : 'Unggah PDF BA Sah') + '</button>' +
          (hasSigned ? '<button type="button" class="btn btn-outline btn-xs" data-ba-view="' + U.escapeHtml(b.ba_id) + '">👁️ Lihat BA Sah</button>' : '') +
          '</div></td>' +
          '</tr>';
      }).join('') : '<tr><td colspan="4" style="text-align:center;padding:22px;color:var(--text-muted);">Belum ada Berita Acara Alih Media yang diterbitkan.</td></tr>';

      bodyEl.innerHTML = [
        '<div class="card">',
        '  <div class="card-header"><div><h4 class="card-title">📜 Daftar Berita Acara Alih Media Arsip Terbit (' + state.batches.length + ' Batch)</h4><div class="form-hint">Cetak draf resmi beserta daftar lampiran berkas, bubuhkan tanda tangan basah/TTE, lalu unggah kembali PDF sahnya di sini.</div></div></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table">',
        '    <thead><tr><th>Nomor &amp; Tanggal BA</th><th>Jumlah Berkas &amp; Pejabat</th><th>Status Pengesahan</th><th>Aksi</th></tr></thead>',
        '    <tbody>' + rowsHtml + '</tbody>',
        '  </table></div></div>',
        '</div>'
      ].join('');

      bodyEl.querySelectorAll('button[data-ba-print]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const batch = state.batches.find(function (x) { return x.ba_id === btn.dataset.baPrint; });
          if (!batch) return;
          if (JDIH.ExportV4 && JDIH.ExportV4.printBeritaAcaraAlihMedia) {
            JDIH.ExportV4.printBeritaAcaraAlihMedia(batch);
          } else {
            U.showToast('Modul cetak Berita Acara lengkap (kop & lampiran) akan aktif setelah Tahap 7 selesai dipasang.', 'info');
          }
        });
      });

      bodyEl.querySelectorAll('button[data-ba-upload]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const batch = state.batches.find(function (x) { return x.ba_id === btn.dataset.baUpload; });
          if (!batch) return;
          triggerUploadSignedBa(batch, bodyEl);
        });
      });

      bodyEl.querySelectorAll('button[data-ba-view]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          const batch = state.batches.find(function (x) { return x.ba_id === btn.dataset.baView; });
          if (!batch) return;
          U.setLoading(true, 'Membuka PDF Berita Acara Alih Media sah...');
          try {
            const st = await JDIH.API.call('stream_signed_ba_alih_media', { ba_id: batch.ba_id });
            U.setLoading(false);
            await JDIH.Ecosystem.openPrivatePdfViewer(st, {
              doc_id: batch.ba_id,
              nomor_dokumen: batch.nomor_ba,
              judul_dokumen: 'Berita Acara Alih Media — ' + batch.nomor_ba,
              status_file: 'AKTIF',
              label_kategori: 'BERITA ACARA ALIH MEDIA SAH',
              allow_original_download: true
            }, false);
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

  function triggerUploadSignedBa(batch, bodyEl) {
    const U = JDIH.Utils;
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.pdf,application/pdf';
    inp.addEventListener('change', async function () {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const chk = isValidPdfFile(f);
      if (!chk.valid) { U.showToast(chk.msg, 'error'); return; }
      U.setLoading(true, 'Mengunggah PDF Berita Acara bertanda tangan sah...');
      try {
        await JDIH.API.call('upload_signed_ba_alih_media', {
          ba_id: batch.ba_id,
          file_pdf: { name: f.name, mimeType: 'application/pdf', base64: await U.readFileAsBase64(f) }
        }, { timeoutMs: 90000 });
        U.showToast('PDF Berita Acara Alih Media sah berhasil diunggah!', 'success');
        await renderBatchesSubTab(bodyEl);
      } catch (err) {
        U.showToast(err.message, 'error');
      } finally {
        U.setLoading(false);
      }
    });
    inp.click();
  }

  JDIH.AdminVault = {
    loadVaultHub: loadVaultHub
  };
})(window);
