/**
 * ============================================================================
 * FILE: js/admin-docs.js (Versi Utuh Patch 2D)
 * Modul Operasional Admin & Super Admin:
 * - CRUD 3 File + Auto-Nomor & OCR + Smart Picker Akreditasi
 * - Cascading Dropdown Bidang/Klaster -> Sub-Unit/Program (Label Dinamis)
 * - Dual Mode Koreksi/Replace vs Revisi Versi Baru + Quick Status + Pin
 * - Plafon Keamanan Klasifikasi Admin + Kunci Unduh + Soft Delete + Remap
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const ACCESS_RANK = {
    BIASA: 1,
    TERBATAS: 2,
    RAHASIA: 3,
    SANGAT_RAHASIA: 4
  };

  const state = {
    docs: [],
    onReloadCallback: null,
    selectedFiles: { csv: null, pdf_draft: null, pdf_sah: null },
    akredTags: []
  };

  function isYearLocked() {
    const entry = (JDIH.State.years || []).find(function (y) {
      return Number(y.tahun) === Number(JDIH.State.activeYear);
    });
    return Boolean(entry && entry.status_tahun === 'ARSIP_TERKUNCI');
  }

  function canCurrentAdminModifyDoc(doc) {
    const u = JDIH.Auth.getUser();
    if (!u) return false;
    if (u.role === 'SUPER_ADMIN') return true;
    const uRank = ACCESS_RANK[String(u.level_akses || 'TERBATAS').toUpperCase()] || 2;
    const dRank = ACCESS_RANK[String((doc && doc.klasifikasi_keamanan) || 'BIASA').toUpperCase()] || 1;
    return dRank <= uRank;
  }

  function buildAllowedKlasifikasiOptions(selectedVal) {
    const u = JDIH.Auth.getUser();
    const isSuper = u && u.role === 'SUPER_ADMIN';
    const maxRank = isSuper ? 4 : (ACCESS_RANK[String((u && u.level_akses) || 'TERBATAS').toUpperCase()] || 2);
    const allOpts = [
      { val: 'BIASA', rank: 1, label: 'Biasa (Publik / JDIH)' },
      { val: 'TERBATAS', rank: 2, label: 'Terbatas (Internal Karyawan)' },
      { val: 'RAHASIA', rank: 3, label: 'Rahasia (Streaming Privat)' },
      { val: 'SANGAT_RAHASIA', rank: 4, label: 'Sangat Rahasia (Pimpinan / Super Admin)' }
    ];
    return allOpts
      .filter(function (o) { return o.rank <= maxRank; })
      .map(function (o) {
        const sel = String(selectedVal || 'BIASA').toUpperCase() === o.val ? ' selected' : '';
        return '<option value="' + o.val + '"' + sel + '>' + o.label + '</option>';
      }).join('');
  }

  function init(docs, onReload) {
    state.docs = Array.isArray(docs) ? docs : [];
    state.onReloadCallback = onReload;
    renderStats();
    renderDocsTable();
    renderRemapPanel();
  }

  function renderStats() {
    const el = document.getElementById('adminStatsRow');
    if (!el) return;
    let aktif = 0, draf = 0, expiring = 0, arsip = 0, akred = 0;
    state.docs.forEach(function (d) {
      if (d.status_berkas === 'AKTIF') {
        aktif++;
        if (d.expiring_soon) expiring++;
      } else if (d.status_berkas === 'DRAF') draf++;
      else if (d.status_berkas === 'INAKTIF' || d.status_berkas === 'KADALUARSA') arsip++;
      if (d.is_akreditasi === 'YA') akred++;
    });

    el.innerHTML = [
      '<div class="stat-card stat-green"><div class="stat-num">' + aktif + '</div><div class="stat-lbl">Dokumen Aktif</div></div>',
      '<div class="stat-card stat-blue"><div class="stat-num">' + draf + '</div><div class="stat-lbl">Draf (Belum Sah)</div></div>',
      '<div class="stat-card stat-amber"><div class="stat-num">' + expiring + '</div><div class="stat-lbl">Mendekati Kadaluarsa (≤30 hr)</div></div>',
      '<div class="stat-card stat-red"><div class="stat-num">' + arsip + '</div><div class="stat-lbl">Inaktif / Kadaluarsa</div></div>',
      '<div class="stat-card"><div class="stat-num">' + akred + '</div><div class="stat-lbl">Dokumen Akreditasi</div></div>'
    ].join('');
  }

  function renderDocsTable() {
    const tbody = document.getElementById('adminDocsTbody');
    if (!tbody) return;
    const U = JDIH.Utils;
    const locked = isYearLocked();

    const q = (document.getElementById('adminSearchInput')?.value || '').trim().toLowerCase();
    const klaster = document.getElementById('adminFilterKlaster')?.value || 'ALL';
    const subUnit = document.getElementById('adminFilterSubUnit')?.value || 'ALL';
    const status = document.getElementById('adminFilterStatus')?.value || 'ALL';
    const klas = document.getElementById('adminFilterKlasifikasi')?.value || 'ALL';

    const list = state.docs.filter(function (d) {
      if (klaster !== 'ALL' && d.klaster !== klaster) return false;
      if (subUnit !== 'ALL' && String(d.sub_unit_program || '').trim() !== subUnit) return false;
      if (klas !== 'ALL' && d.klasifikasi_keamanan !== klas) return false;
      if (status !== 'ALL') {
        if (status === 'EXPIRING') { if (!d.expiring_soon) return false; }
        else if (d.status_berkas !== status) return false;
      }
      if (q) {
        const hay = [
          d.nomor_dokumen, d.judul_dokumen, d.jenis_dokumen,
          d.klaster, d.sub_unit_program, d.kode_akreditasi
        ].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    const countEl = document.getElementById('adminDocsCount');
    if (countEl) countEl.textContent = 'Menampilkan ' + list.length + ' dari ' + state.docs.length + ' dokumen tahun ' + JDIH.State.activeYear;

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-muted);">Belum ada dokumen sesuai filter.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (d) {
      const canModify = !locked && canCurrentAdminModifyDoc(d);

      const filesHtml = [
        d.has_csv ? '<button type="button" class="btn btn-outline btn-xs" data-act="dl-csv" data-id="' + U.escapeHtml(d.doc_id) + '" title="Unduh CSV untuk revisi di generator">CSV</button>' : '',
        d.has_pdf_draft ? '<button type="button" class="btn btn-outline btn-xs" data-act="view-draft" data-id="' + U.escapeHtml(d.doc_id) + '">Draf</button>' : '',
        d.has_pdf_sah ? '<button type="button" class="btn btn-primary btn-xs" data-act="view-sah" data-id="' + U.escapeHtml(d.doc_id) + '">PDF Sah</button>' : ''
      ].filter(Boolean).join(' ');

      const expTag = d.expiring_soon ? ' <span class="badge badge-warning">⏳ ' + d.days_to_expiry + 'h</span>' : '';
      const statusBadge = d.status_berkas === 'KADALUARSA'
        ? '<span class="badge badge-kadaluarsa">📌 KADALUARSA</span>'
        : (d.status_berkas === 'INAKTIF'
          ? '<span class="badge badge-inaktif">📌 INAKTIF</span>'
          : U.statusBadgeHtml(d.status_berkas));

      const lockDlBadge = d.izinkan_unduh_karyawan === 'TIDAK'
        ? ' <span class="badge badge-terbatas" title="Unduh dikunci bagi karyawan/publik">🔒 Cetak Saja</span>'
        : '';

      const akredTag = d.is_akreditasi === 'YA'
        ? '<div style="margin-top:4px;"><span class="badge badge-akred">' + U.escapeHtml(d.kode_akreditasi || 'Belum Dipetakan') + '</span> ' +
          (d.jenis_bukti_akreditasi ? '<span class="badge badge-rdows">' + U.escapeHtml(d.jenis_bukti_akreditasi) + '</span>' : '') + '</div>'
        : '';

      const shardTag = (d.drive_shard_key && d.drive_shard_key !== 'PRIMARY')
        ? '<div class="form-hint">🗄️ ' + U.escapeHtml(d.drive_shard_key) + '</div>'
        : '';

      return [
        '<tr>',
        '  <td><div class="doc-number">' + U.escapeHtml(d.nomor_dokumen || '-') + '</div><div class="form-hint">Rev. ' + U.escapeHtml(d.nomor_revisi) + '</div>' + shardTag + '</td>',
        '  <td><strong>' + U.escapeHtml(d.judul_dokumen) + '</strong><div class="form-hint">' + U.escapeHtml(d.jenis_dokumen) + '</div>' + akredTag + '</td>',
        '  <td>' + U.escapeHtml(d.klaster) + (d.sub_unit_program ? '<div class="form-hint">↳ ' + U.escapeHtml(d.sub_unit_program) + '</div>' : '') + '</td>',
        '  <td>' + statusBadge + expTag + '<div style="margin-top:4px;">' + U.klasifikasiBadgeHtml(d.klasifikasi_keamanan) + lockDlBadge + '</div></td>',
        '  <td><div class="form-hint">Terbit: ' + U.formatDateID(d.tanggal_terbit) + '</div><div class="form-hint">Exp: ' + U.formatDateID(d.tanggal_kadaluarsa) + '</div></td>',
        '  <td><div style="display:flex;gap:4px;flex-wrap:wrap;">' + (filesHtml || '-') + '</div></td>',
        '  <td>',
        '    <div style="display:flex;gap:4px;flex-wrap:wrap;">',
        '      <button type="button" class="btn btn-outline btn-xs" data-act="detail" data-id="' + U.escapeHtml(d.doc_id) + '">Detail</button>',
        '      <button type="button" class="btn btn-outline btn-xs" data-act="reads" data-id="' + U.escapeHtml(d.doc_id) + '" title="Lihat Rekap Konfirmasi Baca">Baca</button>',
        (canModify ? '<button type="button" class="btn btn-outline btn-xs" data-act="quick-status" data-id="' + U.escapeHtml(d.doc_id) + '" title="Ubah status (Aktif/Inaktif/Kadaluarsa) tanpa unggah file baru">📌 Status</button>' : ''),
        (canModify ? '<button type="button" class="btn btn-warning btn-xs" data-act="replace" data-id="' + U.escapeHtml(d.doc_id) + '" title="Mode 1: Koreksi / Ralat tanpa naik revisi">✏️ Koreksi</button>' : ''),
        (canModify ? '<button type="button" class="btn btn-accent btn-xs" data-act="revise" data-id="' + U.escapeHtml(d.doc_id) + '" title="Mode 2: Pembaruan Revisi Versi Baru">🔄 Revisi</button>' : ''),
        (canModify ? '<button type="button" class="btn btn-danger btn-xs" data-act="delete" data-id="' + U.escapeHtml(d.doc_id) + '" title="Pindah ke Kotak Sampah (Soft Delete)">🗑️</button>' : ''),
        '    </div>',
        '  </td>',
        '</tr>'
      ].join('');
    }).join('');

    tbody.querySelectorAll('button[data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const doc = state.docs.find(function (x) { return x.doc_id === btn.dataset.id; });
        if (!doc) return;
        const act = btn.dataset.act;
        if (act === 'dl-csv') JDIH.Viewer.downloadDirect(doc, 'csv');
        else if (act === 'view-draft') JDIH.Viewer.open(doc, 'pdf_draft', 'view');
        else if (act === 'view-sah') JDIH.Viewer.open(doc, 'pdf_sah', 'view');
        else if (act === 'detail') JDIH.Catalog.openDetailModal(doc.doc_id, JDIH.State.activeYear);
        else if (act === 'reads') openReadReceiptsModal(doc);
        else if (act === 'quick-status') openQuickStatusModal(doc);
        else if (act === 'replace') openDocumentModal('replace', doc);
        else if (act === 'revise') openDocumentModal('revise', doc);
        else if (act === 'delete') confirmSoftDelete(doc);
      });
    });
  }

  /**
   * Helper mengisi dropdown Level 2 (Sub-Unit/Program) secara dinamis mengikuti pilihan Level 1
   */
  function populateModalSubUnits(modal, level1Name, selectedSubUnit) {
    const U = JDIH.Utils;
    const subSel = modal.querySelector('#fSubUnit');
    if (!subSel) return;

    const orgMeta = JDIH.API.getOrgMeta();
    const subs = JDIH.API.getOrgSubUnits(level1Name);
    const curVal = String(selectedSubUnit || '').trim();

    let html = '<option value="">— Umum / Seluruh ' + U.escapeHtml(orgMeta.label1) + ' —</option>';
    let matched = !curVal;

    subs.forEach(function (s) {
      const sel = curVal && curVal === s.nama_unit ? ' selected' : '';
      if (sel) matched = true;
      html += '<option value="' + U.escapeHtml(s.nama_unit) + '"' + sel + '>' + U.escapeHtml(s.nama_unit) + '</option>';
    });

    // Pertahankan nilai sub-unit historis agar tidak hilang saat edit dokumen lama
    if (curVal && !matched) {
      html += '<option value="' + U.escapeHtml(curVal) + '" selected>' + U.escapeHtml(curVal) + ' (Data Historis)</option>';
    }

    subSel.innerHTML = html;
  }

  /**
   * Modal Universal: Tambah Baru | Mode 1 Koreksi/Replace | Mode 2 Revisi Versi Baru
   */
  function openDocumentModal(mode, doc) {
    if (isYearLocked()) {
      JDIH.Utils.showToast('Database tahun ini berstatus ARSIP TERKUNCI. Buka kunci di Manajemen Tahun (Super Admin).', 'warning');
      return;
    }
    if (doc && !canCurrentAdminModifyDoc(doc)) {
      JDIH.Utils.showToast('Akses ditolak: Klasifikasi dokumen ini melebihi level akses akun Anda.', 'error');
      return;
    }

    const U = JDIH.Utils;
    const refs = JDIH.State.referensi || {};
    const orgMeta = JDIH.API.getOrgMeta();
    const level1List = JDIH.API.getOrgLevel1List();

    state.selectedFiles = { csv: null, pdf_draft: null, pdf_sah: null };
    state.akredTags = doc && doc.kode_akreditasi ? JDIH.AkreditasiTree.splitCodes(doc.kode_akreditasi) : [];

    const isCreate = mode === 'create';
    const isReplace = mode === 'replace';
    const isRevise = mode === 'revise';

    const titleMap = {
      create: '➕ Unggah Dokumen Baru (3 Format)',
      replace: '✏️ Mode Koreksi / Ralat (Replace Tanpa Naik Revisi)',
      revise: '🔄 Mode Pembaruan / Revisi Versi Baru (Versi Lama Tetap Tersimpan)'
    };

    const bannerHtml = isReplace
      ? '<div class="detect-status detect-warn" style="margin-bottom:12px;"><strong>Mode 1 — Koreksi / Replace:</strong> Mengubah metadata atau menimpa berkas pada baris <code>' + U.escapeHtml(doc.doc_id) + '</code> (Rev. ' + U.escapeHtml(doc.nomor_revisi) + '). Berkas lama yang diganti otomatis diamankan di folder Karantina.</div>'
      : (isRevise
        ? '<div class="detect-status detect-ok" style="margin-bottom:12px;"><strong>Mode 2 — Pembaruan / Update Versi:</strong> Membuat baris versi baru (naik revisi dari Rev. ' + U.escapeHtml(doc.nomor_revisi) + '). Jika langsung disetel AKTIF, versi lama otomatis berubah menjadi <strong>INAKTIF</strong>.</div>'
        : '');

    const nextRevDefault = isRevise
      ? String((parseInt(doc.nomor_revisi || '0', 10) || 0) + 1).padStart(2, '0')
      : (doc ? String(doc.nomor_revisi || '00').padStart(2, '0') : '00');

    // Bangun pilihan Level 1 (Bidang / Klaster dinamis)
    const curKlaster = doc ? String(doc.klaster || '') : (level1List[0] ? level1List[0].nama_unit : '');
    let hasKlasterMatch = false;
    let klasterOpts = level1List.map(function (u) {
      const sel = curKlaster === u.nama_unit ? ' selected' : '';
      if (sel) hasKlasterMatch = true;
      return '<option value="' + U.escapeHtml(u.nama_unit) + '"' + sel + '>' + U.escapeHtml(u.nama_unit) + '</option>';
    }).join('');
    if (curKlaster && !hasKlasterMatch) {
      klasterOpts += '<option value="' + U.escapeHtml(curKlaster) + '" selected>' + U.escapeHtml(curKlaster) + ' (Data Historis)</option>';
    }

    const jenisOpts = (refs.JENIS_DOKUMEN || []).map(function (j) {
      const sel = (doc && doc.jenis_dokumen === j.nilai) ? ' selected' : '';
      return '<option value="' + U.escapeHtml(j.nilai) + '"' + sel + '>' + U.escapeHtml(j.nilai) + '</option>';
    }).join('');

    const activeShards = (refs.DRIVE_SHARD || []).filter(function (s) {
      return String(s.aktif || 'YA').toUpperCase() === 'YA';
    });
    const shardList = activeShards.length > 0 ? activeShards : [{ kode: 'PRIMARY', nilai: 'Drive Utama Sistem' }];
    const shardOpts = shardList.map(function (s) {
      const sel = (doc && doc.drive_shard_key === s.kode) ? ' selected' : '';
      return '<option value="' + U.escapeHtml(s.kode) + '"' + sel + '>' + U.escapeHtml(s.kode + ' - ' + s.nilai) + '</option>';
    }).join('');

    let modal = document.getElementById('adminDocModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminDocModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const stdName = (JDIH.State.activeStandard && JDIH.State.activeStandard.standard)
      ? JDIH.State.activeStandard.standard.nama_standar
      : 'Standar Akreditasi Aktif';

    const plafondHint = !JDIH.Auth.isSuperAdmin()
      ? '<div class="form-hint">Plafon akun Anda: maks. <strong>' + U.escapeHtml((JDIH.Auth.getUser() || {}).level_akses || 'TERBATAS') + '</strong></div>'
      : '';

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header">',
      '    <h3>' + titleMap[mode] + '</h3>',
      '    <button type="button" class="modal-close" id="closeAdminDocModal">&times;</button>',
      '  </div>',
      '  <form id="adminDocForm">',
      '    <div class="modal-body">',
      '      ' + bannerHtml,
      '      <div style="font-weight:700;color:var(--primary);margin-bottom:4px;">1. Unggah Berkas (Maks 5 MB per file — Pilih file lebih dulu agar Nomor Surat terdeteksi otomatis)</div>',
      '      <div class="upload-slots">',
      '        <div class="upload-slot" id="slotCsv">',
      '          <div class="upload-slot-title">📄 File CSV Master</div>',
      '          <div class="upload-slot-desc">Sumber data generator SOP/SK/Pedoman (.csv)</div>',
      '          <input type="file" id="inpFileCsv" accept=".csv,text/csv">',
      '          <div class="upload-file-info" id="infoCsv">' + (isReplace && doc.has_csv ? 'Tersimpan: ' + U.escapeHtml(doc.nama_file_csv) : '') + '</div>',
      '        </div>',
      '        <div class="upload-slot" id="slotDraft">',
      '          <div class="upload-slot-title">📝 PDF Draf (Sebelum Sah)</div>',
      '          <div class="upload-slot-desc">PDF hasil ekspor digital sebelum TTD (.pdf)</div>',
      '          <input type="file" id="inpFileDraft" accept=".pdf,application/pdf">',
      '          <div class="upload-file-info" id="infoDraft">' + (isReplace && doc.has_pdf_draft ? 'Tersimpan: ' + U.escapeHtml(doc.nama_file_pdf_draft) : '') + '</div>',
      '        </div>',
      '        <div class="upload-slot" id="slotSah">',
      '          <div class="upload-slot-title">📑 PDF Sah (Setelah Disahkan)</div>',
      '          <div class="upload-slot-desc">PDF bertanda tangan &amp; stempel resmi (.pdf)</div>',
      '          <input type="file" id="inpFileSah" accept=".pdf,application/pdf">',
      '          <div class="upload-file-info" id="infoSah">' + (isReplace && doc.has_pdf_sah ? 'Tersimpan: ' + U.escapeHtml(doc.nama_file_pdf_sah) : '') + '</div>',
      '        </div>',
      '      </div>',
      '      <div id="detectNumberBanner" class="detect-status hidden"></div>',
      '      <hr style="border:none;border-top:1px solid var(--border);margin:14px 0;">',
      '      <div style="font-weight:700;color:var(--primary);margin-bottom:8px;">2. Identitas &amp; Metadata Pengendalian Dokumen</div>',
      '      <div class="form-grid-2">',
      '        <div class="form-group">',
      '          <label class="form-label" for="fNomor">Nomor Surat / Dokumen (Otomatis terdeteksi &amp; tetap bisa diedit/diisi manual)</label>',
      '          <div style="display:flex;gap:6px;">',
      '            <input type="text" id="fNomor" class="input" placeholder="Contoh: 400.7.2/012/PKM/2026" value="' + U.escapeHtml(doc ? doc.nomor_dokumen : '') + '">',
      '            <button type="button" class="btn btn-outline btn-sm" id="btnCheckDup" title="Cek duplikasi nomor pada tahun ini">Cek</button>',
      '          </div>',
      '          <div id="dupCheckMsg" class="form-hint"></div>',
      '        </div>',
      '        <div class="form-group">',
      '          <label class="form-label" for="fRevisi">Nomor Revisi</label>',
      '          <input type="text" id="fRevisi" class="input" value="' + U.escapeHtml(nextRevDefault) + '" placeholder="00, 01, 02...">',
      '        </div>',
      '      </div>',
      '      <div class="form-group">',
      '        <label class="form-label" for="fJudul">Judul Dokumen *</label>',
      '        <input type="text" id="fJudul" class="input" required placeholder="Masukkan judul lengkap dokumen..." value="' + U.escapeHtml(doc ? doc.judul_dokumen : '') + '">',
      '      </div>',
      '      <div class="form-grid-3">',
      '        <div class="form-group"><label class="form-label" for="fJenis">Jenis Dokumen</label><select id="fJenis" class="select">' + jenisOpts + '</select></div>',
      '        <div class="form-group"><label class="form-label" for="fKlaster">' + U.escapeHtml(orgMeta.label1) + '</label><select id="fKlaster" class="select">' + klasterOpts + '</select></div>',
      '        <div class="form-group"><label class="form-label" for="fSubUnit">' + U.escapeHtml(orgMeta.label2) + '</label><select id="fSubUnit" class="select"></select></div>',
      '      </div>',
      '      <div class="form-grid-3">',
      '        <div class="form-group">',
      '          <label class="form-label" for="fStatus">Status Pemberkasan</label>',
      '          <select id="fStatus" class="select">',
      '            <option value="AKTIF"' + ((!doc || doc.status_berkas === 'AKTIF' || isRevise) ? ' selected' : '') + '>AKTIF (Berlaku)</option>',
      '            <option value="DRAF"' + (doc && doc.status_berkas === 'DRAF' && !isRevise ? ' selected' : '') + '>DRAF (Belum Disahkan)</option>',
      '            <option value="INAKTIF"' + (doc && doc.status_berkas === 'INAKTIF' && !isRevise ? ' selected' : '') + '>INAKTIF (Ditarik/Diganti)</option>',
      '            <option value="KADALUARSA"' + (doc && doc.status_berkas === 'KADALUARSA' && !isRevise ? ' selected' : '') + '>KADALUARSA</option>',
      '          </select>',
      '        </div>',
      '        <div class="form-group">',
      '          <label class="form-label" for="fKlasifikasi">Klasifikasi Keamanan</label>',
      '          <select id="fKlasifikasi" class="select">' + buildAllowedKlasifikasiOptions(doc ? doc.klasifikasi_keamanan : 'BIASA') + '</select>',
      '          ' + plafondHint,
      '        </div>',
      '        <div class="form-group"><label class="form-label" for="fAksesKhusus">Akses Khusus (NIP/Unit, pisah koma)</label><input type="text" id="fAksesKhusus" class="input" placeholder="Khusus Rahasia (opsional)" value="' + U.escapeHtml(doc ? doc.akses_khusus : '') + '"></div>',
      '      </div>',
      '      <div class="form-grid-3">',
      '        <div class="form-group"><label class="form-label" for="fTglTerbit">Tanggal Terbit</label><input type="date" id="fTglTerbit" class="input" value="' + U.escapeHtml(doc && !isRevise ? doc.tanggal_terbit : new Date().toISOString().slice(0, 10)) + '"></div>',
      '        <div class="form-group"><label class="form-label" for="fTglEfektif">Tanggal Efektif</label><input type="date" id="fTglEfektif" class="input" value="' + U.escapeHtml(doc && !isRevise ? doc.tanggal_efektif : new Date().toISOString().slice(0, 10)) + '"></div>',
      '        <div class="form-group"><label class="form-label" for="fTglExp">Tanggal Kadaluarsa / Tinjauan</label><input type="date" id="fTglExp" class="input" value="' + U.escapeHtml(doc && !isRevise ? doc.tanggal_kadaluarsa : '') + '"></div>',
      '      </div>',
      '      <div class="form-grid-3">',
      '        <div class="form-group"><label class="form-label" for="fIzinkanUnduh">Izinkan Karyawan/Publik Unduh PDF?</label><select id="fIzinkanUnduh" class="select"><option value="YA"' + (!doc || doc.izinkan_unduh_karyawan === 'YA' ? ' selected' : '') + '>YA (Boleh Unduh)</option><option value="TIDAK"' + (doc && doc.izinkan_unduh_karyawan === 'TIDAK' ? ' selected' : '') + '>TIDAK (Kunci View &amp; Cetak Ber-Watermark Saja)</option></select></div>',
      '        <div class="form-group"><label class="form-label" for="fWajibBaca">Wajib Konfirmasi Baca?</label><select id="fWajibBaca" class="select"><option value="TIDAK"' + (!doc || doc.wajib_konfirmasi_baca !== 'YA' ? ' selected' : '') + '>TIDAK</option><option value="YA"' + (doc && doc.wajib_konfirmasi_baca === 'YA' ? ' selected' : '') + '>YA (Rekap Bukti Sosialisasi)</option></select></div>',
      '        <div class="form-group' + (shardList.length <= 1 ? ' hidden' : '') + '"><label class="form-label" for="fShard">Lokasi Penyimpanan (Drive Shard)</label><select id="fShard" class="select">' + shardOpts + '</select></div>',
      '      </div>',
      '      <div class="akred-box">',
      '        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">',
      '          <label style="font-weight:700;color:var(--purple);display:inline-flex;align-items:center;gap:8px;cursor:pointer;">',
      '            <input type="checkbox" id="fIsAkred"' + (doc && doc.is_akreditasi === 'YA' ? ' checked' : '') + '> 🏅 Dokumen ini merupakan bagian dari Instrumen Akreditasi (' + U.escapeHtml(stdName) + ')',
      '          </label>',
      '          <select id="fJenisBukti" class="select" style="width:auto;">',
      '            <option value="R"' + (!doc || doc.jenis_bukti_akreditasi === 'R' ? ' selected' : '') + '>Regulasi (R)</option>',
      '            <option value="D"' + (doc && doc.jenis_bukti_akreditasi === 'D' ? ' selected' : '') + '>Dokumen Bukti (D)</option>',
      '            <option value="R+D"' + (doc && doc.jenis_bukti_akreditasi === 'R+D' ? ' selected' : '') + '>Regulasi + Bukti (R+D)</option>',
      '          </select>',
      '        </div>',
      '        <div id="akredInputArea" class="' + (doc && doc.is_akreditasi === 'YA' ? '' : 'hidden') + '" style="margin-top:10px;">',
      '          <div class="form-grid-2">',
      '            <div>',
      '              <label class="form-label">Cari Cepat Kode EP (Smart Picker):</label>',
      '              <input type="text" id="smartPickerSearch" class="input" placeholder="Ketik kode (misal 5.2.1.a) atau kata kunci (PPI, TB, MFK)...">',
      '              <div id="smartPickerResults" class="smart-picker-results hidden"></div>',
      '            </div>',
      '            <div>',
      '              <label class="form-label">Tambah Kode 4-5 Digit Manual (misal 5.2.1.a.1):</label>',
      '              <div style="display:flex;gap:6px;">',
      '                <input type="text" id="manualAkredCode" class="input" placeholder="Contoh: 5.2.1.a.1">',
      '                <button type="button" class="btn btn-primary btn-sm" id="btnAddAkredTag">+ Tambah</button>',
      '              </div>',
      '              <div class="form-hint">Satu dokumen boleh dipetakan ke beberapa kode EP sekaligus.</div>',
      '            </div>',
      '          </div>',
      '          <div id="akredTagsBox" class="tag-list"></div>',
      '        </div>',
      '      </div>',
      '      <div class="form-grid-2">',
      '        <div class="form-group"><label class="form-label" for="fRingkasan">Ringkasan Isi Dokumen</label><textarea id="fRingkasan" class="textarea" placeholder="Kata kunci / ringkasan singkat untuk memudahkan pencarian AI...">' + U.escapeHtml(doc ? doc.ringkasan_isi : '') + '</textarea></div>',
      '        <div class="form-group"><label class="form-label" for="fKetPerubahan">' + (isReplace ? 'Catatan Koreksi / Alasan Replace *' : (isRevise ? 'Ringkasan Perubahan Revisi *' : 'Keterangan Penerbitan')) + '</label><textarea id="fKetPerubahan" class="textarea" ' + (!isCreate ? 'required ' : '') + 'placeholder="Catat perubahan yang dilakukan untuk Audit Log...">' + U.escapeHtml(isCreate ? 'Penerbitan awal dokumen' : '') + '</textarea></div>',
      '      </div>',
      '      <div class="form-group"><label class="form-label" for="fLokasi">Lokasi Simpan Fisik (Opsional)</label><input type="text" id="fLokasi" class="input" placeholder="Misal: Lemari Arsip Mutu Rak 2 Ordner B" value="' + U.escapeHtml(doc ? doc.lokasi_simpan_fisik : '') + '"></div>',
      '    </div>',
      '    <div class="modal-footer">',
      '      <button type="button" class="btn btn-outline" id="cancelAdminDocModal">Batal</button>',
      '      <button type="submit" class="btn btn-primary" id="submitAdminDocBtn">💾 Simpan Dokumen</button>',
      '    </div>',
      '  </form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');

    // Inisialisasi Cascading Dropdown Bidang/Klaster -> Sub-Unit/Program
    const klasterSel = modal.querySelector('#fKlaster');
    populateModalSubUnits(modal, klasterSel.value, doc ? doc.sub_unit_program : '');
    klasterSel.addEventListener('change', function () {
      populateModalSubUnits(modal, klasterSel.value, '');
    });

    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeAdminDocModal').addEventListener('click', closeFn);
    modal.querySelector('#cancelAdminDocModal').addEventListener('click', closeFn);

    bindFileSlot(modal, '#inpFileCsv', '#slotCsv', '#infoCsv', 'csv');
    bindFileSlot(modal, '#inpFileDraft', '#slotDraft', '#infoDraft', 'pdf_draft');
    bindFileSlot(modal, '#inpFileSah', '#slotSah', '#infoSah', 'pdf_sah');

    modal.querySelector('#btnCheckDup').addEventListener('click', function () {
      runDuplicateCheck(modal, isReplace && doc ? doc.doc_id : '');
    });

    const chkAkred = modal.querySelector('#fIsAkred');
    const akredArea = modal.querySelector('#akredInputArea');
    chkAkred.addEventListener('change', function () {
      akredArea.classList.toggle('hidden', !chkAkred.checked);
    });

    renderAkredTags(modal);

    const pickerInput = modal.querySelector('#smartPickerSearch');
    const pickerRes = modal.querySelector('#smartPickerResults');
    pickerInput.addEventListener('input', function () {
      const kw = pickerInput.value.trim();
      if (!kw) { pickerRes.classList.add('hidden'); return; }
      const matches = JDIH.AkreditasiTree.searchInstrumentNodes(JDIH.State.activeStandard, kw, 18);
      if (matches.length === 0) {
        pickerRes.innerHTML = '<div style="padding:8px;font-size:12px;color:var(--text-muted);">Tidak ditemukan kode EP cocok.</div>';
      } else {
        pickerRes.innerHTML = matches.map(function (n) {
          return '<div class="smart-picker-item" data-pick="' + U.escapeHtml(n.node_code) + '">' +
            '<div><strong>' + U.escapeHtml(n.node_code.toUpperCase()) + '</strong> — ' + U.escapeHtml(n.judul_ringkas) + '</div>' +
            '<span class="badge badge-rdows">' + U.escapeHtml(n.metode_rdows || '-') + '</span></div>';
        }).join('');
        pickerRes.querySelectorAll('.smart-picker-item').forEach(function (it) {
          it.addEventListener('click', function () {
            addAkredTag(modal, it.dataset.pick);
            pickerInput.value = '';
            pickerRes.classList.add('hidden');
          });
        });
      }
      pickerRes.classList.remove('hidden');
    });

    modal.querySelector('#btnAddAkredTag').addEventListener('click', function () {
      const inp = modal.querySelector('#manualAkredCode');
      const val = inp.value.trim().toLowerCase();
      if (val) {
        val.split(/[,;\s]+/).forEach(function (c) { addAkredTag(modal, c); });
        inp.value = '';
      }
    });

    modal.querySelector('#adminDocForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = modal.querySelector('#submitAdminDocBtn');
      btn.disabled = true;
      U.setLoading(true, 'Mengunggah berkas & menyimpan ke Google Drive...');

      try {
        const payload = {
          tahun_dokumen: JDIH.State.activeYear,
          nomor_dokumen: modal.querySelector('#fNomor').value.trim(),
          nomor_revisi: modal.querySelector('#fRevisi').value.trim() || '00',
          judul_dokumen: modal.querySelector('#fJudul').value.trim(),
          jenis_dokumen: modal.querySelector('#fJenis').value,
          klaster: modal.querySelector('#fKlaster').value,
          sub_unit_program: modal.querySelector('#fSubUnit').value.trim(),
          status_berkas: modal.querySelector('#fStatus').value,
          klasifikasi_keamanan: modal.querySelector('#fKlasifikasi').value,
          akses_khusus: modal.querySelector('#fAksesKhusus').value.trim(),
          tanggal_terbit: modal.querySelector('#fTglTerbit').value,
          tanggal_efektif: modal.querySelector('#fTglEfektif').value,
          tanggal_kadaluarsa: modal.querySelector('#fTglExp').value,
          izinkan_unduh_karyawan: modal.querySelector('#fIzinkanUnduh').value,
          wajib_konfirmasi_baca: modal.querySelector('#fWajibBaca').value,
          drive_shard_key: modal.querySelector('#fShard').value || 'PRIMARY',
          is_akreditasi: chkAkred.checked ? 'YA' : 'TIDAK',
          kode_akreditasi: chkAkred.checked ? state.akredTags.join(', ') : '',
          jenis_bukti_akreditasi: modal.querySelector('#fJenisBukti').value,
          ringkasan_isi: modal.querySelector('#fRingkasan').value.trim(),
          keterangan_perubahan: modal.querySelector('#fKetPerubahan').value.trim(),
          lokasi_simpan_fisik: modal.querySelector('#fLokasi').value.trim()
        };

        if (state.selectedFiles.csv) {
          payload.file_csv = {
            name: state.selectedFiles.csv.name,
            mimeType: 'text/csv',
            base64: await U.readFileAsBase64(state.selectedFiles.csv)
          };
        }
        if (state.selectedFiles.pdf_draft) {
          payload.file_pdf_draft = {
            name: state.selectedFiles.pdf_draft.name,
            mimeType: 'application/pdf',
            base64: await U.readFileAsBase64(state.selectedFiles.pdf_draft)
          };
        }
        if (state.selectedFiles.pdf_sah) {
          payload.file_pdf_sah = {
            name: state.selectedFiles.pdf_sah.name,
            mimeType: 'application/pdf',
            base64: await U.readFileAsBase64(state.selectedFiles.pdf_sah)
          };
        }

        let actionName = 'create_document';
        if (isReplace) {
          actionName = 'replace_document';
          payload.doc_id = doc.doc_id;
        } else if (isRevise) {
          actionName = 'revise_document';
          payload.parent_doc_id = doc.doc_id;
        }

        await JDIH.API.call(actionName, payload, { timeoutMs: 90000 });
        U.showToast('Dokumen berhasil disimpan!', 'success');
        closeFn();
        if (typeof state.onReloadCallback === 'function') await state.onReloadCallback();
      } catch (err) {
        U.showToast(err.message || 'Gagal menyimpan dokumen.', 'error');
      } finally {
        U.setLoading(false);
        btn.disabled = false;
      }
    });
  }

  function bindFileSlot(modal, inputSel, slotSel, infoSel, role) {
    const inp = modal.querySelector(inputSel);
    const slot = modal.querySelector(slotSel);
    const info = modal.querySelector(infoSel);

    inp.addEventListener('change', async function () {
      const file = inp.files && inp.files[0];
      if (!file) {
        state.selectedFiles[role] = null;
        slot.classList.remove('has-file');
        return;
      }

      const check = JDIH.DocParser.validateUploadFile(file, role);
      if (!check.valid) {
        JDIH.Utils.showToast(check.message, 'error');
        inp.value = '';
        state.selectedFiles[role] = null;
        slot.classList.remove('has-file');
        return;
      }

      state.selectedFiles[role] = file;
      slot.classList.add('has-file');
      info.textContent = '✅ ' + file.name + ' (' + Math.round(file.size / 1024) + ' KB)';
      if (check.warning) JDIH.Utils.showToast(check.warning, 'warning');

      const banner = modal.querySelector('#detectNumberBanner');
      const nomorInput = modal.querySelector('#fNomor');
      const judulInput = modal.querySelector('#fJudul');

      let parsed = null;
      if (role === 'csv') {
        parsed = await JDIH.DocParser.parseCsvFile(file);
      } else {
        parsed = await JDIH.DocParser.parsePdfFile(file);
      }

      if (parsed && parsed.nomor) {
        if (!nomorInput.value.trim()) nomorInput.value = parsed.nomor;
        if (parsed.judulHint && !judulInput.value.trim()) judulInput.value = parsed.judulHint;
        banner.className = 'detect-status detect-ok';
        banner.innerHTML = '<span>🔎 Nomor dokumen terdeteksi otomatis dari <strong>' + parsed.source + '</strong>: <code>' +
          JDIH.Utils.escapeHtml(parsed.nomor) + '</code> (silakan periksa/edit bila perlu).</span>' +
          '<button type="button" class="btn btn-outline btn-xs" id="btnApplyDetectedNum">Gunakan Nomor Ini</button>';
        banner.classList.remove('hidden');
        banner.querySelector('#btnApplyDetectedNum').addEventListener('click', function () {
          nomorInput.value = parsed.nomor;
          runDuplicateCheck(modal, '');
        });
        runDuplicateCheck(modal, '');
      } else if (parsed && parsed.isScanPdf) {
        banner.className = 'detect-status detect-warn';
        banner.innerHTML = '<span>📷 PDF terdeteksi sebagai hasil pindai (scan gambar). Anda dapat mengisi nomor surat secara manual atau klik tombol OCR:</span>' +
          '<button type="button" class="btn btn-primary btn-xs" id="btnRunServerOcr">🔍 Pindai Nomor dari Gambar (OCR)</button>';
        banner.classList.remove('hidden');
        banner.querySelector('#btnRunServerOcr').addEventListener('click', async function () {
          const ocrBtn = banner.querySelector('#btnRunServerOcr');
          ocrBtn.disabled = true;
          ocrBtn.textContent = 'Memindai OCR...';
          try {
            const ocrRes = await JDIH.DocParser.runServerOcrOnPdf(file);
            if (ocrRes.nomor) {
              nomorInput.value = ocrRes.nomor;
              if (ocrRes.judulHint && !judulInput.value.trim()) judulInput.value = ocrRes.judulHint;
              banner.className = 'detect-status detect-ok';
              banner.innerHTML = '<span>✅ OCR berhasil mendeteksi nomor: <code>' + JDIH.Utils.escapeHtml(ocrRes.nomor) + '</code> (silakan verifikasi).</span>';
              runDuplicateCheck(modal, '');
            } else {
              banner.innerHTML = '<span>ℹ️ OCR selesai tetapi pola nomor surat tidak ditemukan otomatis. Silakan isi nomor surat secara manual.</span>';
            }
          } catch (err) {
            JDIH.Utils.showToast(err.message, 'error');
            ocrBtn.disabled = false;
            ocrBtn.textContent = '🔍 Coba OCR Lagi';
          }
        });
      } else {
        banner.className = 'detect-status detect-warn';
        banner.innerHTML = '<span>ℹ️ Nomor surat tidak terdeteksi otomatis dari berkas ini. Silakan ketik manual pada kolom Nomor Surat.</span>';
        banner.classList.remove('hidden');
      }
    });
  }

  async function runDuplicateCheck(modal, excludeId) {
    const nomor = modal.querySelector('#fNomor').value.trim();
    const msgEl = modal.querySelector('#dupCheckMsg');
    if (!nomor) { msgEl.textContent = ''; return; }
    try {
      const res = await JDIH.DocParser.checkDuplicateNumber(nomor, excludeId);
      if (res.exists) {
        msgEl.innerHTML = '<span style="color:var(--danger);font-weight:700;">⚠️ Peringatan: Nomor ini sudah terdaftar pada ' + res.matches.length + ' dokumen (' + JDIH.Utils.escapeHtml(res.matches[0].judul_dokumen) + ').</span>';
      } else {
        msgEl.innerHTML = '<span style="color:var(--success);font-weight:600;">✅ Nomor belum terpakai di tahun ' + JDIH.State.activeYear + '.</span>';
      }
    } catch (e) {}
  }

  function addAkredTag(modal, rawCode) {
    const code = String(rawCode || '').trim().toLowerCase();
    if (!code || state.akredTags.indexOf(code) !== -1) return;
    state.akredTags.push(code);
    renderAkredTags(modal);
  }

  function renderAkredTags(modal) {
    const box = modal.querySelector('#akredTagsBox');
    if (!box) return;
    if (state.akredTags.length === 0) {
      box.innerHTML = '<span class="form-hint">Belum ada kode instrumen dipilih.</span>';
      return;
    }
    box.innerHTML = state.akredTags.map(function (c) {
      return '<span class="code-tag">' + JDIH.Utils.escapeHtml(c.toUpperCase()) +
        ' <button type="button" data-rm-tag="' + JDIH.Utils.escapeHtml(c) + '">&times;</button></span>';
    }).join('');
    box.querySelectorAll('button[data-rm-tag]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.akredTags = state.akredTags.filter(function (x) { return x !== b.dataset.rmTag; });
        renderAkredTags(modal);
      });
    });
  }

  async function confirmSoftDelete(doc) {
    if (!canCurrentAdminModifyDoc(doc)) {
      JDIH.Utils.showToast('Klasifikasi dokumen melebihi plafon akses Anda.', 'error');
      return;
    }
    const alasan = prompt('Pindahkan dokumen "' + doc.judul_dokumen + '" ke Kotak Sampah (Soft Delete)?\nMasukkan alasan penghapusan:');
    if (alasan === null) return;
    JDIH.Utils.setLoading(true, 'Memindahkan ke Kotak Sampah...');
    try {
      await JDIH.API.call('soft_delete_document', { doc_id: doc.doc_id, alasan: alasan || 'Dihapus Admin' });
      JDIH.Utils.showToast('Dokumen dipindahkan ke Kotak Sampah (dapat dipulihkan Super Admin).', 'success');
      if (typeof state.onReloadCallback === 'function') await state.onReloadCallback();
    } catch (err) {
      JDIH.Utils.showToast(err.message, 'error');
    } finally {
      JDIH.Utils.setLoading(false);
    }
  }

  /**
   * Modal Quick Status: Tandai Kadaluarsa / Inaktif / Aktif / Draf tanpa unggah file baru
   */
  function openQuickStatusModal(doc) {
    const U = JDIH.Utils;
    if (isYearLocked()) {
      U.showToast('Tahun ini berstatus ARSIP TERKUNCI.', 'warning');
      return;
    }
    if (!canCurrentAdminModifyDoc(doc)) {
      U.showToast('Klasifikasi dokumen melebihi plafon akses Anda.', 'error');
      return;
    }

    let modal = document.getElementById('quickStatusModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'quickStatusModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    modal.innerHTML = [
      '<div class="modal-box" style="max-width:500px;">',
      '  <div class="modal-header">',
      '    <h3>📌 Ubah Status Dokumen (Tanpa Unggah File Baru)</h3>',
      '    <button type="button" class="modal-close" id="closeQsModal">&times;</button>',
      '  </div>',
      '  <form id="quickStatusForm">',
      '    <div class="modal-body">',
      '      <div style="margin-bottom:10px;">',
      '        <span class="doc-number">' + U.escapeHtml(doc.nomor_dokumen || 'Tanpa No.') + '</span>',
      '        <div style="font-weight:700;margin-top:4px;">' + U.escapeHtml(doc.judul_dokumen) + '</div>',
      '        <div class="form-hint">Status saat ini: <strong>' + U.escapeHtml(doc.status_berkas) + '</strong></div>',
      '      </div>',
      '      <div class="form-group">',
      '        <label class="form-label" for="qsNewStatus">Status Pemberkasan Baru *</label>',
      '        <select id="qsNewStatus" class="select" required>',
      '          <option value="KADALUARSA"' + (doc.status_berkas === 'KADALUARSA' ? ' selected' : '') + '>📌 KADALUARSA (Pasang Pin Merah + Watermark Tidak Berlaku)</option>',
      '          <option value="INAKTIF"' + (doc.status_berkas === 'INAKTIF' ? ' selected' : '') + '>📌 INAKTIF (Pasang Pin Arsip + Watermark Hanya Arsip)</option>',
      '          <option value="AKTIF"' + (doc.status_berkas === 'AKTIF' ? ' selected' : '') + '>✅ AKTIF (Berlaku untuk Pelayanan)</option>',
      '          <option value="DRAF"' + (doc.status_berkas === 'DRAF' ? ' selected' : '') + '>📝 DRAF (Belum Disahkan)</option>',
      '        </select>',
      '      </div>',
      '      <div class="form-group">',
      '        <label class="form-label" for="qsExpDate">Tanggal Kadaluarsa / Penarikan (Opsional)</label>',
      '        <input type="date" id="qsExpDate" class="input" value="' + U.escapeHtml(doc.tanggal_kadaluarsa || todayStr) + '">',
      '        <div class="form-hint">Saat diubah ke KADALUARSA/INAKTIF, akses publik Drive otomatis dicabut dan unduh mentah dikunci.</div>',
      '      </div>',
      '      <div class="form-group">',
      '        <label class="form-label" for="qsAlasan">Alasan / Catatan Perubahan Status *</label>',
      '        <textarea id="qsAlasan" class="textarea" required placeholder="Contoh: Masa berlaku habis, atau ditarik sesuai kebijakan baru..."></textarea>',
      '      </div>',
      '    </div>',
      '    <div class="modal-footer">',
      '      <button type="button" class="btn btn-outline" id="cancelQsBtn">Batal</button>',
      '      <button type="submit" class="btn btn-primary" id="saveQsBtn">💾 Terapkan Status</button>',
      '    </div>',
      '  </form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeQsModal').addEventListener('click', closeFn);
    modal.querySelector('#cancelQsBtn').addEventListener('click', closeFn);

    modal.querySelector('#quickStatusForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = modal.querySelector('#saveQsBtn');
      btn.disabled = true;
      U.setLoading(true, 'Memperbarui status & menyinkronkan keamanan Drive...');
      try {
        await JDIH.API.call('quick_change_status', {
          tahun_dokumen: JDIH.State.activeYear,
          doc_id: doc.doc_id,
          status_berkas: modal.querySelector('#qsNewStatus').value,
          tanggal_kadaluarsa: modal.querySelector('#qsExpDate').value,
          alasan: modal.querySelector('#qsAlasan').value.trim()
        });
        U.showToast('Status dokumen berhasil diperbarui!', 'success');
        closeFn();
        if (typeof state.onReloadCallback === 'function') await state.onReloadCallback();
      } catch (err) {
        U.showToast(err.message || 'Gagal mengubah status.', 'error');
      } finally {
        U.setLoading(false);
        btn.disabled = false;
      }
    });
  }

  async function openReadReceiptsModal(doc) {
    const U = JDIH.Utils;
    const orgMeta = JDIH.API.getOrgMeta();
    U.setLoading(true, 'Memuat rekap konfirmasi baca...');
    try {
      const res = await JDIH.API.call('get_read_receipts', { doc_id: doc.doc_id });
      const items = res.items || [];
      let modal = document.getElementById('readReceiptModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'readReceiptModal';
        modal.className = 'modal-backdrop';
        document.body.appendChild(modal);
      }
      const rows = items.length > 0 ? items.map(function (r, idx) {
        return '<tr><td>' + (idx + 1) + '</td><td>' + U.escapeHtml(r.nama_user) + '</td><td>' + U.escapeHtml(r.klaster_unit || '-') + '</td><td>' + U.formatDateTimeID(r.dibaca_pada) + '</td></tr>';
      }).join('') : '<tr><td colspan="4" style="text-align:center;">Belum ada karyawan yang mengonfirmasi baca.</td></tr>';

      modal.innerHTML = [
        '<div class="modal-box">',
        '  <div class="modal-header"><h3>✅ Rekap Bukti Baca: ' + U.escapeHtml(doc.nomor_dokumen || doc.judul_dokumen) + '</h3><button type="button" class="modal-close" id="closeRr">&times;</button></div>',
        '  <div class="modal-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>No</th><th>Nama Pegawai</th><th>' + U.escapeHtml(orgMeta.label1) + '/Unit</th><th>Waktu Konfirmasi</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>',
        '  <div class="modal-footer"><button type="button" class="btn btn-outline" id="closeRrFoot">Tutup</button></div>',
        '</div>'
      ].join('');
      modal.classList.remove('hidden');
      const closeFn = function () { modal.classList.add('hidden'); };
      modal.querySelector('#closeRr').addEventListener('click', closeFn);
      modal.querySelector('#closeRrFoot').addEventListener('click', closeFn);
    } catch (err) {
      U.showToast(err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  function renderRemapPanel() {
    const container = document.getElementById('adminRemapContainer');
    if (!container) return;
    const U = JDIH.Utils;
    const needRemap = state.docs.filter(function (d) {
      return d.is_akreditasi === 'YA' && (d.status_pemetaan === 'PERLU_PEMETAAN_ULANG' || !d.kode_akreditasi);
    });

    if (needRemap.length === 0) {
      container.innerHTML = '<div class="empty-state">✅ Seluruh dokumen akreditasi pada tahun ' + JDIH.State.activeYear + ' sudah terpetakan ke standar aktif.</div>';
      return;
    }

    const rows = needRemap.map(function (d) {
      return [
        '<tr>',
        '  <td><div class="doc-number">' + U.escapeHtml(d.nomor_dokumen || '-') + '</div><strong>' + U.escapeHtml(d.judul_dokumen) + '</strong></td>',
        '  <td><span class="form-hint">' + U.escapeHtml(d.riwayat_kode_standar_lama || '-') + '</span></td>',
        '  <td><input type="text" class="input remap-code-inp" data-doc="' + U.escapeHtml(d.doc_id) + '" placeholder="Misal: 5.2.1.a.1, 1.2.2.c" value="' + U.escapeHtml(d.kode_akreditasi || '') + '"></td>',
        '  <td><select class="select remap-type-sel" data-doc="' + U.escapeHtml(d.doc_id) + '"><option value="R">R</option><option value="D">D</option><option value="R+D">R+D</option></select></td>',
        '</tr>'
      ].join('');
    }).join('');

    container.innerHTML = [
      '<div class="detect-status detect-warn" style="margin-bottom:10px;">Terdapat <strong>' + needRemap.length + ' dokumen</strong> yang perlu dipetakan ke kode standar <strong>' + U.escapeHtml(JDIH.State.activeStandard?.standard?.standard_id || '') + '</strong>.</div>',
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Dokumen</th><th>Riwayat Kode Standar Lama</th><th>Kode Standar Baru (Pisah Koma)</th><th>Bukti</th></tr></thead><tbody>' + rows + '</tbody></table></div>',
      '<div style="margin-top:12px;text-align:right;"><button type="button" class="btn btn-primary" id="btnSaveBulkRemap">💾 Simpan Pemetaan Massal</button></div>'
    ].join('');

    container.querySelector('#btnSaveBulkRemap').addEventListener('click', async function () {
      const items = [];
      container.querySelectorAll('.remap-code-inp').forEach(function (inp) {
        const code = inp.value.trim();
        if (!code) return;
        const sel = container.querySelector('.remap-type-sel[data-doc="' + inp.dataset.doc + '"]');
        items.push({ doc_id: inp.dataset.doc, kode_akreditasi: code, jenis_bukti_akreditasi: sel ? sel.value : 'R' });
      });
      if (items.length === 0) {
        U.showToast('Isi minimal satu kode instrumen terlebih dahulu.', 'warning');
        return;
      }
      U.setLoading(true, 'Menyimpan pemetaan akreditasi massal...');
      try {
        const res = await JDIH.API.call('bulk_remap_akreditasi', { items: items });
        U.showToast('Berhasil memetakan ' + res.updated_count + ' dokumen.', 'success');
        if (typeof state.onReloadCallback === 'function') await state.onReloadCallback();
      } catch (err) {
        U.showToast(err.message, 'error');
      } finally {
        U.setLoading(false);
      }
    });
  }

  JDIH.AdminDocs = {
    init: init,
    renderDocsTable: renderDocsTable,
    openDocumentModal: openDocumentModal
  };
})(window);
