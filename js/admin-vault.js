/**
 * ============================================================================
 * FILE: js/admin-vault.js (Revisi Utuh v4.1 — Sinkron Penuh StaticVaultService.gs)
 * 1. Brankas Dokumen Statis Non-SRIKANDI (kode_kategori, pihak_penerbit,
 *    tanggal_dokumen, ringkasan, OCR multi-nomor, WM+QR vs Unduh Utuh)
 * 2. Antrean & Penerbitan Batch Berita Acara Alih Media (source, item_id, ba_batch_id)
 * 3. Arsip Berita Acara Alih Media Terbit + Unggah PDF Scan BA Bertanda Tangan
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const state = {
    activeSubTab: 'docs',
    categories: [],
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

  async function extractClientPdfNumbers(file) {
    if (!global.pdfjsLib) return { isScan: true, candidates: [] };
    try {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = JDIH.CONFIG.PDFJS_WORKER_SRC;
      const buf = await file.arrayBuffer();
      const pdf = await global.pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
      let text = '';
      for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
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
      while ((m = rx2.exec(text)) !== null) addHit(m[0], 'Nomor Legal/Dinas');
      return { isScan: false, candidates: out.slice(0, 12) };
    } catch (e) {
      return { isScan: true, candidates: [] };
    }
  }

  async function loadVaultHub(subTab) {
    if (subTab) state.activeSubTab = subTab;
    const box = document.getElementById('adminVaultContainer');
    if (!box) return;

    box.innerHTML = [
      '<div class="detect-status detect-ok" style="margin-bottom:12px;">',
      '  🔐 <strong>Brankas Dokumen Statis &amp; Vital (Pendamping Non-SRIKANDI):</strong> Penyimpanan dokumen vital/legalitas permanen Puskesmas beserta Berita Acara Alih Media (Hardcopy → Softcopy) per batch sesuai kaidah ANRI.',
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

  async function renderDocsSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat Brankas Dokumen Statis &amp; kategori...</div>';

    try {
      const [catRes, docsRes] = await Promise.all([
        JDIH.API.call('list_vault_categories', { include_inactive: false }),
        JDIH.API.call('list_vault_documents', {})
      ]);
      state.categories = catRes.items || [];
      state.docs = docsRes.documents || [];

      let cntAktif = 0, cntExpSoon = 0, cntNeedBa = 0, cntSudahBa = 0;
      state.docs.forEach(function (d) {
        if (String(d.status_file || 'AKTIF').toUpperCase() === 'AKTIF') cntAktif++;
        if (d.expiring_soon) cntExpSoon++;
        if (d.perlu_ba_alih_media === 'YA') {
          if (d.status_alih_media === 'SUDAH_BA') cntSudahBa++;
          else cntNeedBa++;
        }
      });

      const katOpts = '<option value="ALL">Semua Kategori Statis</option>' +
        state.categories.map(function (c) {
          return '<option value="' + U.escapeHtml(c.kode_kategori) + '">' + U.escapeHtml(c.nama_kategori) + '</option>';
        }).join('');

      bodyEl.innerHTML = [
        '<div class="stats-row">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + state.docs.length + '</div><div class="stat-lbl">Total Dokumen Brankas</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + cntAktif + '</div><div class="stat-lbl">Status AKTIF</div></div>',
        '  <div class="stat-card stat-red"><div class="stat-num">' + cntExpSoon + '</div><div class="stat-lbl">Mendekati Habis (&le;90 hr)</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + cntNeedBa + ' / ' + cntSudahBa + '</div><div class="stat-lbl">Antrean BA / Sudah BA</div></div>',
        '</div>',
        '<div class="card">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">🔐 Daftar Arsip Dokumen Statis &amp; Vital Puskesmas</h4></div>',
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
        '      <select id="vltBaFilter" class="select"><option value="ALL">Semua Alih Media</option><option value="BELUM_BA">⏳ Antrean BA</option><option value="SUDAH_BA">📜 Sudah BA</option></select>',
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
          if (kt !== 'ALL' && d.kode_kategori !== kt) return false;
          if (st !== 'ALL' && String(d.status_file || 'AKTIF').toUpperCase() !== st) return false;
          if (ba === 'BELUM_BA' && d.status_alih_media !== 'BELUM_BA') return false;
          if (ba === 'SUDAH_BA' && d.status_alih_media !== 'SUDAH_BA') return false;
          if (q) {
            const hay = [d.nomor_dokumen, d.judul_dokumen, d.nama_kategori, d.pihak_penerbit, d.lokasi_fisik_asli, d.ringkasan].join(' ').toLowerCase();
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
          const masaHtml = d.tanggal_berlaku_sd
            ? 's.d. <strong>' + U.formatDateID(d.tanggal_berlaku_sd) + '</strong>' + (d.expiring_soon ? ' <span class="badge badge-warning">H-' + d.days_to_expiry + '</span>' : '')
            : '<span class="badge badge-aktif">Permanen / Tanpa Batas</span>';
          const baHtml = d.perlu_ba_alih_media === 'YA'
            ? (d.status_alih_media === 'SUDAH_BA'
              ? '<div class="form-hint" style="color:var(--success);">📜 BA: <strong>' + U.escapeHtml(d.nomor_ba_alih_media) + '</strong></div>'
              : '<div class="form-hint" style="color:#b45309;">⏳ Antrean BA Alih Media</div>')
            : '<div class="form-hint">Dokumen Digital</div>';

          return '<tr>' +
            '<td><span class="badge badge-akred">' + U.escapeHtml(d.nama_kategori || d.kode_kategori) + '</span>' +
            '<div class="doc-number" style="margin-top:4px;">' + U.escapeHtml(d.nomor_dokumen || '-') + '</div>' +
            '<div class="form-hint">' + U.escapeHtml(d.vault_doc_id) + ' • ' + U.formatSizeKB(d.ukuran_kb) + '</div></td>' +
            '<td><strong>' + U.escapeHtml(d.judul_dokumen) + '</strong>' +
            '<div class="form-hint">Penerbit: ' + U.escapeHtml(d.pihak_penerbit || '-') + ' • Thn ' + U.escapeHtml(d.tahun_dokumen || '-') + '</div>' +
            (d.lokasi_fisik_asli ? '<div class="form-hint">🗄️ Fisik: ' + U.escapeHtml(d.lokasi_fisik_asli) + '</div>' : '') + '</td>' +
            '<td>' + masaHtml + baHtml + '</td>' +
            '<td><span class="badge ' + (stF === 'AKTIF' ? 'badge-aktif' : 'badge-inaktif') + '">' + stF + '</span>' + (d.kode_akreditasi ? '<div class="form-hint">EP: ' + U.escapeHtml(d.kode_akreditasi) + '</div>' : '') + '</td>' +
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
            if (btn.dataset.vact === 'view' || btn.dataset.vact === 'raw') openVaultPdf(doc, btn.dataset.vact);
            else if (btn.dataset.vact === 'edit') openVaultDocModal(doc, function () { renderDocsSubTab(bodyEl); });
            else if (btn.dataset.vact === 'del') handleDeleteVaultDoc(doc, bodyEl);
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
        if (JDIH.ExportV4 && JDIH.ExportV4.exportVaultCsv) JDIH.ExportV4.exportVaultCsv(state.docs);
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
      if (mode === 'raw') JDIH.Ecosystem.downloadOriginalPdf(st);
      else {
        await JDIH.Ecosystem.openPrivatePdfViewer(st, {
          doc_id: doc.vault_doc_id,
          nomor_dokumen: doc.nomor_dokumen || doc.vault_doc_id,
          judul_dokumen: doc.judul_dokumen,
          status_file: doc.status_file || 'AKTIF',
          label_kategori: 'BRANKAS STATIS • ' + (doc.nama_kategori || doc.kode_kategori),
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
    const isBa = doc.status_alih_media === 'SUDAH_BA';
    if (!confirm(isBa ? 'Dokumen sudah masuk BA Alih Media (' + doc.nomor_ba_alih_media + ') sehingga akan diubah menjadi INAKTIF. Lanjutkan?' : 'Hapus dokumen statis "' + doc.judul_dokumen + '"?')) return;
    U.setLoading(true, 'Memproses penghapusan...');
    try {
      const r = await JDIH.API.call('delete_vault_document', { vault_doc_id: doc.vault_doc_id });
      U.showToast(r.action_taken === 'INACTIVATED_BA_GUARD' ? 'BA Guard aktif: status diubah menjadi INAKTIF.' : 'Dokumen statis dihapus.', 'success');
      await renderDocsSubTab(bodyEl);
    } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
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

    const cats = state.categories.length > 0 ? state.categories : [
      { kode_kategori: 'STAT_LEGALITAS', nama_kategori: 'Legalitas & Perizinan Fasilitas (Vital)' },
      { kode_kategori: 'STAT_SARPRAS_MFK', nama_kategori: 'Sarana, Prasarana, MFK & Kalibrasi Alkes' },
      { kode_kategori: 'STAT_PKS_MOU', nama_kategori: 'Perjanjian Kerja Sama (MoU / PKS)' },
      { kode_kategori: 'STAT_AKRED_AUDIT', nama_kategori: 'Sertifikasi Akreditasi & Pengawasan Eksternal' },
      { kode_kategori: 'STAT_PROFIL_BLUD', nama_kategori: 'Profil, Renstra & Dokumen Statis BLUD' },
      { kode_kategori: 'STAT_ARSIP_HISTORIS', nama_kategori: 'Arsip Statis Historis & Hasil Alih Media Lama' }
    ];

    const katOpts = cats.map(function (c) {
      const sel = existing && existing.kode_kategori === c.kode_kategori ? ' selected' : '';
      return '<option value="' + U.escapeHtml(c.kode_kategori) + '"' + sel + '>' + U.escapeHtml(c.nama_kategori) + '</option>';
    }).join('');

    const curBa = existing ? existing.perlu_ba_alih_media === 'YA' : true;
    const baLocked = existing && existing.status_alih_media === 'SUDAH_BA';

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>' + (isEdit ? '✏️ Edit / Replace Dokumen Statis' : '➕ Unggah Dokumen Statis / Vital Baru (Wajib PDF)') + '</h3><button type="button" class="modal-close" id="closeVltM">&times;</button></div>',
      '  <form id="adminVaultDocForm"><div class="modal-body" style="max-height:74vh;overflow-y:auto;">',
      '    <div class="form-group"><label class="form-label">Berkas PDF ' + (isEdit ? '(Kosongkan jika tidak ganti file)' : '* (Wajib .pdf, Maks. 5 MB)') + '</label><input type="file" id="vmPdf" class="input" accept=".pdf,application/pdf"' + (isEdit ? '' : ' required') + '><div id="vmOcrBox" class="hidden" style="margin-top:8px;"></div></div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Kategori Brankas Statis *</label><select id="vmKat" class="select" required>' + katOpts + '</select></div>',
      '      <div class="form-group"><label class="form-label">Nomor Surat / Sertifikat / Izin / PKS</label><input type="text" id="vmNomor" class="input" value="' + U.escapeHtml(existing ? existing.nomor_dokumen : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Judul Dokumen Vital / Statis *</label><input type="text" id="vmJudul" class="input" required value="' + U.escapeHtml(existing ? existing.judul_dokumen : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Pihak Penerbit / Rekanan</label><input type="text" id="vmPenerbit" class="input" value="' + U.escapeHtml(existing ? existing.pihak_penerbit : '') + '" placeholder="Kemenkes / DPMPTSP / BPN / Dinkes"></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Tahun Dokumen</label><input type="number" id="vmTahun" class="input" value="' + U.escapeHtml(existing ? existing.tahun_dokumen : new Date().getFullYear()) + '"></div>',
      '      <div class="form-group"><label class="form-label">Tanggal Ditetapkan</label><input type="date" id="vmTglDok" class="input" value="' + U.escapeHtml(existing ? existing.tanggal_dokumen : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Berlaku Sampai (Kosongkan jika permanen)</label><input type="date" id="vmExp" class="input" value="' + U.escapeHtml(existing ? existing.tanggal_berlaku_sd : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Status File</label><select id="vmStatus" class="select"><option value="AKTIF"' + (!existing || existing.status_file === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="INAKTIF"' + (existing && existing.status_file === 'INAKTIF' ? ' selected' : '') + '>INAKTIF</option></select></div>',
      '      <div class="form-group"><label class="form-label">Kode EP Akreditasi Terkait (Opsional)</label><input type="text" id="vmEp" class="input" placeholder="Misal: 1.4.1, 1.4.2" value="' + U.escapeHtml(existing ? existing.kode_akreditasi : '') + '"></div>',
      '    </div>',
      '    <div style="padding:10px 12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);margin-bottom:10px;">',
      '      <label style="font-weight:700;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;"><input type="checkbox" id="vmPerluBa"' + (curBa ? ' checked' : '') + (baLocked ? ' disabled' : '') + '> 📜 Hasil scan Hardcopy (masukkan ke antrean Berita Acara Alih Media ANRI)</label>',
      '      <div id="vmBaDetail" class="' + (curBa ? '' : 'hidden') + '" style="margin-top:8px;"><div class="form-grid-3">',
      '        <div class="form-group"><label class="form-label">Kondisi Fisik Asli</label><select id="vmKondisi" class="select"><option value="Baik"' + (!existing || existing.kondisi_fisik_asli === 'Baik' ? ' selected' : '') + '>Baik</option><option value="Cukup"' + (existing && existing.kondisi_fisik_asli === 'Cukup' ? ' selected' : '') + '>Cukup</option><option value="Rusak Ringan"' + (existing && existing.kondisi_fisik_asli === 'Rusak Ringan' ? ' selected' : '') + '>Rusak Ringan</option></select></div>',
      '        <div class="form-group"><label class="form-label">Lokasi Simpan Fisik Asli</label><input type="text" id="vmLokasi" class="input" placeholder="Brankas Besi TU" value="' + U.escapeHtml(existing ? existing.lokasi_fisik_asli : '') + '"></div>',
      '        <div class="form-group"><label class="form-label">Media Asli</label><input type="text" id="vmMedia" class="input" value="' + U.escapeHtml(existing && existing.media_asli ? existing.media_asli : 'Kertas Asli / Sertifikat') + '"></div>',
      '      </div></div>',
      '    </div>',
      '    <div class="form-group"><label class="form-label">Ringkasan / Catatan</label><textarea id="vmRingkas" class="textarea" rows="2">' + U.escapeHtml(existing ? existing.ringkasan : '') + '</textarea></div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelVltM">Batal</button><button type="submit" class="btn btn-primary">💾 ' + (isEdit ? 'Simpan Perubahan' : 'Unggah ke Brankas') + '</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeVltM').addEventListener('click', closeFn);
    modal.querySelector('#cancelVltM').addEventListener('click', closeFn);

    const baChk = modal.querySelector('#vmPerluBa');
    baChk.addEventListener('change', function () { modal.querySelector('#vmBaDetail').classList.toggle('hidden', !baChk.checked); });

    const pdfInp = modal.querySelector('#vmPdf');
    const ocrBox = modal.querySelector('#vmOcrBox');
    const nomorInp = modal.querySelector('#vmNomor');

    function renderOcr(candidates, allowSrv, fileRef) {
      let html = '';
      if (candidates && candidates.length > 0) {
        html = '<div class="detect-status detect-ok" style="flex-direction:column;align-items:flex-start;gap:6px;"><div>🔎 <strong>Nomor terdeteksi</strong> (klik untuk mengisi):</div><div style="display:flex;gap:5px;flex-wrap:wrap;">' +
          candidates.map(function (c) { return '<button type="button" class="btn btn-outline btn-xs vlt-pick" data-num="' + U.escapeHtml(c.nomor) + '"><code>' + U.escapeHtml(c.nomor) + '</code></button>'; }).join('') + '</div></div>';
      } else if (allowSrv && fileRef) {
        html = '<div class="detect-status detect-warn"><span>📷 PDF scan gambar. Klik OCR Server untuk mendeteksi nomor:</span><button type="button" class="btn btn-primary btn-xs" id="btnVltSrvOcr">🔍 Pindai Nomor (OCR)</button></div>';
      }
      if (!html) { ocrBox.classList.add('hidden'); return; }
      ocrBox.innerHTML = html;
      ocrBox.classList.remove('hidden');
      ocrBox.querySelectorAll('.vlt-pick').forEach(function (b) {
        b.addEventListener('click', function () { nomorInp.value = b.dataset.num; });
      });
      const srv = ocrBox.querySelector('#btnVltSrvOcr');
      if (srv && fileRef) {
        srv.addEventListener('click', async function () {
          srv.disabled = true; srv.textContent = '⏳ Memindai...';
          try {
            const r = await JDIH.API.call('ocr_extract_all_numbers', { base64: await U.readFileAsBase64(fileRef), file_name: fileRef.name }, { timeoutMs: 60000 });
            if (r.candidates && r.candidates.length) {
              if (!nomorInp.value.trim()) nomorInp.value = r.candidates[0].nomor;
              renderOcr(r.candidates, false, null);
            } else ocrBox.innerHTML = '<span class="form-hint">Tidak ditemukan pola nomor otomatis.</span>';
          } catch (err) { U.showToast(err.message, 'error'); srv.disabled = false; srv.textContent = '🔍 Coba Lagi'; }
        });
      }
    }

    pdfInp.addEventListener('change', async function () {
      const f = pdfInp.files && pdfInp.files[0];
      if (!f) { selectedFile = null; ocrBox.classList.add('hidden'); return; }
      const chk = isValidPdfFile(f);
      if (!chk.valid) { U.showToast(chk.msg, 'error'); pdfInp.value = ''; selectedFile = null; return; }
      selectedFile = f;
      const sc = await extractClientPdfNumbers(f);
      if (sc.candidates.length && !nomorInp.value.trim()) nomorInp.value = sc.candidates[0].nomor;
      renderOcr(sc.candidates, sc.isScan || sc.candidates.length === 0, f);
    });

    modal.querySelector('#adminVaultDocForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!isEdit && !selectedFile) { U.showToast('Pilih berkas PDF terlebih dahulu.', 'warning'); return; }
      U.setLoading(true, isEdit ? 'Menyimpan pembaruan...' : 'Mengunggah PDF ke Brankas Statis...');
      try {
        const payload = {
          kode_kategori: modal.querySelector('#vmKat').value,
          nomor_dokumen: nomorInp.value.trim(),
          judul_dokumen: modal.querySelector('#vmJudul').value.trim(),
          pihak_penerbit: modal.querySelector('#vmPenerbit').value.trim(),
          tahun_dokumen: modal.querySelector('#vmTahun').value.trim(),
          tanggal_dokumen: modal.querySelector('#vmTglDok').value,
          tanggal_berlaku_sd: modal.querySelector('#vmExp').value,
          status_file: modal.querySelector('#vmStatus').value,
          kode_akreditasi: modal.querySelector('#vmEp').value.trim(),
          perlu_ba_alih_media: baChk.checked ? 'YA' : 'TIDAK',
          kondisi_fisik_asli: modal.querySelector('#vmKondisi').value,
          lokasi_fisik_asli: modal.querySelector('#vmLokasi').value.trim(),
          media_asli: modal.querySelector('#vmMedia').value.trim(),
          ringkasan: modal.querySelector('#vmRingkas').value.trim()
        };
        if (selectedFile) {
          payload.file_pdf = { name: selectedFile.name, mimeType: 'application/pdf', base64: await U.readFileAsBase64(selectedFile) };
        }
        if (isEdit) {
          payload.vault_doc_id = existing.vault_doc_id;
          await JDIH.API.call('update_vault_document', payload, { timeoutMs: 90000 });
          U.showToast('Dokumen statis diperbarui!', 'success');
        } else {
          await JDIH.API.call('create_vault_document', payload, { timeoutMs: 90000 });
          U.showToast('Dokumen statis berhasil diunggah ke Brankas!', 'success');
        }
        closeFn();
        if (typeof onSaved === 'function') await onSaved();
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });
  }

  async function renderQueueSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat antrean berkas alih media...</div>';
    try {
      const res = await JDIH.API.call('list_alih_media_queue', { source_filter: 'ALL' });
      state.queueItems = res.items || [];
      const me = JDIH.Auth.getUser();
      const today = new Date().toISOString().slice(0, 10);

      const rowsHtml = state.queueItems.length > 0 ? state.queueItems.map(function (it, idx) {
        const badge = it.source === 'KEPEGAWAIAN' ? '<span class="badge badge-draf">👤 Kepegawaian</span>' : '<span class="badge badge-akred">🔐 Brankas Statis</span>';
        return '<tr><td style="text-align:center;"><input type="checkbox" class="ba-q-chk" data-idx="' + idx + '" checked></td>' +
          '<td>' + badge + '<div class="form-hint"><code>' + U.escapeHtml(it.item_id) + '</code></div></td>' +
          '<td><strong>' + U.escapeHtml(it.uraian_berkas) + '</strong><div class="form-hint">No: ' + U.escapeHtml(it.nomor_dokumen || '-') + ' • ' + U.escapeHtml(it.nama_kategori || '-') + '</div></td>' +
          '<td>' + U.escapeHtml(it.pemilik_unit || '-') + '</td>' +
          '<td>' + U.escapeHtml(it.media_asli || 'Kertas Asli') + '<div class="form-hint">Kondisi: ' + U.escapeHtml(it.kondisi_fisik_asli || 'Baik') + ' • Lokasi: ' + U.escapeHtml(it.lokasi_fisik_asli || '-') + '</div></td></tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;padding:22px;color:var(--text-muted);">✅ Tidak ada antrean berkas alih media yang belum masuk Berita Acara.</td></tr>';

      bodyEl.innerHTML = [
        '<div class="card"><div class="card-header"><h4 class="card-title">📋 Penerbitan Batch Berita Acara Alih Media (' + state.queueItems.length + ' Berkas)</h4></div>',
        '<div class="card-body"><form id="formCreateBaBatch">',
        '  <div class="form-grid-3">',
        '    <div class="form-group"><label class="form-label">Nomor Berita Acara *</label><input type="text" id="baNomor" class="input" required placeholder="000.5.3/01/430.9.3.15/2026"></div>',
        '    <div class="form-group"><label class="form-label">Tanggal Pelaksanaan *</label><input type="date" id="baTgl" class="input" required value="' + today + '"></div>',
        '    <div class="form-group"><label class="form-label">Tempat Pelaksanaan</label><input type="text" id="baTempat" class="input" value="' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA || 'UPTD Puskesmas Jambesari') + '"></div>',
        '  </div>',
        '  <div class="form-grid-3">',
        '    <div class="form-group"><label class="form-label">Pelaksana Alih Media *</label><input type="text" id="baPelaksana" class="input" required value="' + U.escapeHtml(me ? me.nama_lengkap : '') + '"></div>',
        '    <div class="form-group"><label class="form-label">Saksi Alih Media</label><input type="text" id="baSaksi" class="input" placeholder="Nama Kasubag TU / Saksi"></div>',
        '    <div class="form-group"><label class="form-label">Kepala Puskesmas (Penandatangan)</label><input type="text" id="baKepala" class="input" placeholder="Nama Kepala Puskesmas"></div>',
        '  </div>',
        '  <div class="form-grid-2">',
        '    <div class="form-group"><label class="form-label">Alat Pemindai</label><input type="text" id="baAlat" class="input" value="Scanner Kantor"></div>',
        '    <div class="form-group"><label class="form-label">Spesifikasi Digital</label><input type="text" id="baSpek" class="input" value="Format PDF, 150-300 DPI, Warna/Abu-abu"></div>',
        '  </div>',
        '  <div class="table-wrap" style="margin-bottom:12px;"><table class="data-table"><thead><tr><th style="width:40px;text-align:center;"><input type="checkbox" id="baChkAll" checked></th><th>Sumber</th><th>Uraian &amp; Nomor</th><th>Pemilik/Unit</th><th>Fisik Asli</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>',
        '  <button type="submit" class="btn btn-primary"' + (state.queueItems.length === 0 ? ' disabled' : '') + '>📜 Kunci &amp; Terbitkan Batch BA Alih Media</button>',
        '</form></div></div>'
      ].join('');

      const chkAll = bodyEl.querySelector('#baChkAll');
      if (chkAll) chkAll.addEventListener('change', function () {
        bodyEl.querySelectorAll('.ba-q-chk').forEach(function (c) { c.checked = chkAll.checked; });
      });

      bodyEl.querySelector('#formCreateBaBatch').addEventListener('submit', async function (e) {
        e.preventDefault();
        const picked = [];
        bodyEl.querySelectorAll('.ba-q-chk:checked').forEach(function (c) {
          const it = state.queueItems[Number(c.dataset.idx)];
          if (it) picked.push({ source: it.source, item_id: it.item_id });
        });
        if (picked.length === 0) { U.showToast('Pilih minimal 1 berkas.', 'warning'); return; }
        if (!confirm('Kunci dan terbitkan BA Alih Media untuk ' + picked.length + ' berkas terpilih?')) return;

        U.setLoading(true, 'Mengunci Batch BA Alih Media...');
        try {
          await JDIH.API.call('create_alih_media_batch', {
            nomor_ba: bodyEl.querySelector('#baNomor').value.trim(),
            tanggal_ba: bodyEl.querySelector('#baTgl').value,
            tempat_pelaksanaan: bodyEl.querySelector('#baTempat').value.trim(),
            pelaksana_nama: bodyEl.querySelector('#baPelaksana').value.trim(),
            saksi_nama: bodyEl.querySelector('#baSaksi').value.trim(),
            kepala_nama: bodyEl.querySelector('#baKepala').value.trim(),
            alat_pemindai: bodyEl.querySelector('#baAlat').value.trim(),
            spesifikasi_digital: bodyEl.querySelector('#baSpek').value.trim(),
            items: picked
          });
          U.showToast('Batch BA Alih Media berhasil diterbitkan!', 'success');
          await loadVaultHub('batches');
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  async function renderBatchesSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat arsip BA Alih Media...</div>';
    try {
      const res = await JDIH.API.call('list_alih_media_batches', {});
      state.batches = res.batches || [];

      const rowsHtml = state.batches.length > 0 ? state.batches.map(function (b) {
        const hasSigned = Boolean(b.id_file_scan_ba);
        return '<tr>' +
          '<td><div class="doc-number">' + U.escapeHtml(b.nomor_ba) + '</div><div class="form-hint">' + U.escapeHtml(b.ba_batch_id) + ' • ' + U.formatDateID(b.tanggal_ba) + '</div></td>' +
          '<td><strong>' + (b.jumlah_berkas || 0) + ' berkas (' + U.escapeHtml(b.sumber_batch || '-') + ')</strong><div class="form-hint">Pelaksana: ' + U.escapeHtml(b.pelaksana_nama || '-') + ' • Kepala: ' + U.escapeHtml(b.kepala_nama || '-') + '</div></td>' +
          '<td>' + (hasSigned ? '<span class="badge badge-aktif">✅ PDF BA SAH TERUNGGAH</span>' : '<span class="badge badge-warning">⏳ MENUNGGU UPLOAD TTD</span>') + '</td>' +
          '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
          '  <button type="button" class="btn btn-primary btn-xs" data-ba-print="' + U.escapeHtml(b.ba_batch_id) + '">🖨️ Cetak Draft BA</button>' +
          '  <button type="button" class="btn btn-accent btn-xs" data-ba-upload="' + U.escapeHtml(b.ba_batch_id) + '">📤 ' + (hasSigned ? 'Ganti PDF Sah' : 'Unggah PDF BA Sah') + '</button>' +
          (hasSigned ? '<button type="button" class="btn btn-outline btn-xs" data-ba-view="' + U.escapeHtml(b.ba_batch_id) + '">👁️ Lihat BA Sah</button>' : '') +
          '</div></td></tr>';
      }).join('') : '<tr><td colspan="4" style="text-align:center;padding:22px;color:var(--text-muted);">Belum ada Berita Acara Alih Media terbit.</td></tr>';

      bodyEl.innerHTML = '<div class="card"><div class="card-header"><h4 class="card-title">📜 Daftar Berita Acara Alih Media Terbit (' + state.batches.length + ' Batch)</h4></div>' +
        '<div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Nomor &amp; Tanggal BA</th><th>Jumlah &amp; Pejabat</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div></div></div>';

      bodyEl.querySelectorAll('button[data-ba-print]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const b = state.batches.find(function (x) { return x.ba_batch_id === btn.dataset.baPrint; });
          if (!b || !JDIH.ExportV4) return;
          // Normalisasi nama properti untuk cetak resmi
          JDIH.ExportV4.printBeritaAcaraAlihMedia(Object.assign({}, b, {
            ba_id: b.ba_batch_id,
            pelaksana: b.pelaksana_nama,
            pejabat_mengetahui: b.kepala_nama,
            perangkat_scan: [b.alat_pemindai, b.spesifikasi_digital].filter(Boolean).join(' — '),
            items: (b.items || []).map(function (it) {
              return Object.assign({}, it, { sumber_pilar: it.source, source_doc_id: it.item_id, pemilik_atau_unit: it.pemilik_unit });
            })
          }));
        });
      });

      bodyEl.querySelectorAll('button[data-ba-upload]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = '.pdf,application/pdf';
          inp.addEventListener('change', async function () {
            const f = inp.files && inp.files[0];
            if (!f) return;
            const chk = isValidPdfFile(f);
            if (!chk.valid) { U.showToast(chk.msg, 'error'); return; }
            U.setLoading(true, 'Mengunggah PDF BA bertanda tangan...');
            try {
              await JDIH.API.call('upload_signed_ba_alih_media', {
                ba_batch_id: btn.dataset.baUpload,
                file_pdf: { name: f.name, mimeType: 'application/pdf', base64: await U.readFileAsBase64(f) }
              }, { timeoutMs: 90000 });
              U.showToast('Scan PDF BA sah berhasil diunggah!', 'success');
              await renderBatchesSubTab(bodyEl);
            } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
          });
          inp.click();
        });
      });

      bodyEl.querySelectorAll('button[data-ba-view]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          U.setLoading(true, 'Membuka PDF Berita Acara sah...');
          try {
            const st = await JDIH.API.call('stream_signed_ba_alih_media', { ba_batch_id: btn.dataset.baView });
            U.setLoading(false);
            await JDIH.Ecosystem.openPrivatePdfViewer(st, {
              doc_id: st.ba_batch_id,
              nomor_dokumen: st.nomor_ba,
              judul_dokumen: 'Berita Acara Alih Media — ' + st.nomor_ba,
              status_file: 'AKTIF',
              label_kategori: 'BERITA ACARA ALIH MEDIA SAH',
              allow_original_download: true
            }, false);
          } catch (err) { U.setLoading(false); U.showToast(err.message, 'error'); }
        });
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  JDIH.AdminVault = { loadVaultHub: loadVaultHub };
})(window);
