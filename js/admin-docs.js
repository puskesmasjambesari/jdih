/**
 * ============================================================================
 * FILE: js/admin-docs.js (Versi Utuh v3.2)
 * Modul Operasional Admin & Super Admin:
 * - CRUD 3 File + Auto-Nomor & OCR + Fallback Baku Permendagri 83/2022 (AI)
 * - Cascading Dropdown Bidang/Klaster -> Sub-Unit/Program (Label Dinamis)
 * - Dual Mode Koreksi/Replace vs Revisi Versi Baru + Jembatan Generator CSV
 * - Quick Status + Pin, Tombol Cepat Tinjau Berkala & Distribusi Fisik Ruangan
 * - Tab Matriks Kepatuhan Baca + Panel Stiker QR Massal A4 & Berita Acara (Rata Kiri)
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
    akredTags: [],
    lastComplianceData: null,
    complianceSubTab: 'docs',
    baTrashCache: []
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
    renderDidExtras();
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

      const wajibBacaBadge = d.wajib_konfirmasi_baca === 'YA'
        ? ' <span class="badge badge-warning" title="Wajib konfirmasi baca karyawan">🔔 Wajib Baca</span>'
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
        '  <td>' + statusBadge + expTag + '<div style="margin-top:4px;">' + U.klasifikasiBadgeHtml(d.klasifikasi_keamanan) + lockDlBadge + wajibBacaBadge + '</div></td>',
        '  <td><div class="form-hint">Terbit: ' + U.formatDateID(d.tanggal_terbit) + '</div><div class="form-hint">Exp: ' + U.formatDateID(d.tanggal_kadaluarsa) + '</div></td>',
        '  <td><div style="display:flex;gap:4px;flex-wrap:wrap;">' + (filesHtml || '-') + '</div></td>',
        '  <td>',
        '    <div style="display:flex;gap:4px;flex-wrap:wrap;">',
        '      <button type="button" class="btn btn-outline btn-xs" data-act="detail" data-id="' + U.escapeHtml(d.doc_id) + '">Detail</button>',
        '      <button type="button" class="btn btn-outline btn-xs" data-act="reads" data-id="' + U.escapeHtml(d.doc_id) + '" title="Lihat Rekap Konfirmasi Baca">Baca</button>',
        (canModify ? '<button type="button" class="btn btn-outline btn-xs" data-act="review" data-id="' + U.escapeHtml(d.doc_id) + '" title="Catat Evaluasi / Tinjauan Berkala (EP 1.2.2)">📅 Tinjau</button>' : ''),
        (canModify ? '<button type="button" class="btn btn-outline btn-xs" data-act="physical" data-id="' + U.escapeHtml(d.doc_id) + '" title="Kelola Distribusi Salinan Cetak Fisik per Ruangan">📍 Fisik</button>' : ''),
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
        else if (act === 'review' && JDIH.AdminControl) JDIH.AdminControl.openReviewModal(doc);
        else if (act === 'physical' && JDIH.AdminControl) JDIH.AdminControl.openDistributionModal(doc);
        else if (act === 'quick-status') openQuickStatusModal(doc);
        else if (act === 'replace') openDocumentModal('replace', doc);
        else if (act === 'revise') openDocumentModal('revise', doc);
        else if (act === 'delete') confirmSoftDelete(doc);
      });
    });
  }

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

    if (curVal && !matched) {
      html += '<option value="' + U.escapeHtml(curVal) + '" selected>' + U.escapeHtml(curVal) + ' (Data Historis)</option>';
    }

    subSel.innerHTML = html;
  }

  function buildGeneratorBridgeHtml(mode, doc) {
    const U = JDIH.Utils;
    const genLinks = (JDIH.API && typeof JDIH.API.getGeneratorLinks === 'function')
      ? JDIH.API.getGeneratorLinks()
      : [];
    const hasOldCsv = Boolean(mode === 'revise' && doc && doc.has_csv);

    if (!hasOldCsv && genLinks.length === 0) return '';

    const linksHtml = genLinks.map(function (g) {
      return '<a href="' + U.escapeHtml(g.url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-xs">🔗 ' + U.escapeHtml(g.nama) + '</a>';
    }).join(' ');

    return [
      '<div class="generator-bridge-box">',
      '  <strong style="color:var(--primary);">⚡ Alur Cepat Revisi dengan Generator:</strong>',
      (hasOldCsv ? '<button type="button" class="btn btn-primary btn-xs" id="btnBridgeDlOldCsv">1. Unduh CSV Lama (' + U.escapeHtml(doc.nama_file_csv || 'CSV') + ')</button>' : ''),
      (linksHtml ? '<span>' + (hasOldCsv ? '2. Edit di Generator:' : 'Buka Generator:') + '</span>' + linksHtml : ''),
      (hasOldCsv ? '<span class="form-hint">→ 3. Unggah hasil revisi CSV &amp; PDF baru pada slot di bawah.</span>' : ''),
      '</div>'
    ].join('');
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
        ? '<div class="detect-status detect-ok" style="margin-bottom:12px;"><strong>Mode 2 — Pembaruan / Update Versi:</strong> Membuat baris versi baru (naik revisi dari Rev. ' + U.escapeHtml(doc.nomor_revisi) + '). Jika langsung disetel AKTIF, versi lama otomatis berubah menjadi <strong>INAKTIF</strong> dan salinan fisiknya di ruangan ditandai <strong>PERLU DITARIK</strong>.</div>'
        : '');

    const bridgeHtml = buildGeneratorBridgeHtml(mode, doc);

    const nextRevDefault = isRevise
      ? String((parseInt(doc.nomor_revisi || '0', 10) || 0) + 1).padStart(2, '0')
      : (doc ? String(doc.nomor_revisi || '00').padStart(2, '0') : '00');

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
      '      ' + bridgeHtml,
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
      '          <label class="form-label" for="fNomor">Nomor Surat / Dokumen (Gunakan nomor bawaan; otomatis tercatat di Buku Register)</label>',
      '          <div style="display:flex;gap:5px;">',
      '            <input type="text" id="fNomor" class="input" placeholder="Contoh: 400.7.2/012/430.9.3.15/2026" value="' + U.escapeHtml(doc ? doc.nomor_dokumen : '') + '">',
      '            <button type="button" class="btn btn-outline btn-sm" id="btnCheckDup" title="Cek duplikasi nomor pada tahun ini">Cek</button>',
      '            <button type="button" class="btn btn-accent btn-sm" id="btnGenFallbackNum" style="white-space:nowrap;" title="Pilih Kode Klasifikasi Permendagri 83/2022 + AI jika dokumen belum memiliki nomor bawaan">🏷️ Fallback AI</button>',
      '          </div>',
      '          <div class="form-hint">Klik <strong>🏷️ Fallback AI</strong> jika dokumen tidak punya nomor bawaan untuk membuat format <code>{Klasifikasi}/{NoUrut}/430.9.3.15/' + JDIH.State.activeYear + '</code>.</div>',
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
      '        <div class="form-group"><label class="form-label" for="fIzinkanUnduh">Izinkan Karyawan/Publik Unduh PDF?</label><select id="fIzinkanUnduh" class="select"><option value="YA"' + (!doc || doc.izinkan_unduh_karyawan === 'YA' ? ' selected' : '') + '>YA (Boleh Unduh)</option><option value="TIDAK"' + (doc && doc.izinkan_unduh_karyawan === 'TIDAK' ? ' selected' : '') + '>TIDAK (Kunci View &amp; Cetak Ber-Watermark &amp; QR Saja)</option></select></div>',
      '        <div class="form-group"><label class="form-label" for="fWajibBaca">Wajib Konfirmasi Baca?</label><select id="fWajibBaca" class="select"><option value="TIDAK"' + (!doc || doc.wajib_konfirmasi_baca !== 'YA' ? ' selected' : '') + '>TIDAK</option><option value="YA"' + (doc && doc.wajib_konfirmasi_baca === 'YA' ? ' selected' : '') + '>YA (Tampil di Papan Wajib Baca &amp; Matriks)</option></select></div>',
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

    const bridgeDlBtn = modal.querySelector('#btnBridgeDlOldCsv');
    if (bridgeDlBtn && doc) {
      bridgeDlBtn.addEventListener('click', function () {
        JDIH.Viewer.downloadDirect(doc, 'csv');
      });
    }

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

    // v3.2: Tombol Fallback AI -> Membuka Modal Kode Klasifikasi Permendagri 83/2022 + Asisten AI
    modal.querySelector('#btnGenFallbackNum').addEventListener('click', async function () {
      const numInp = modal.querySelector('#fNomor');
      if (numInp.value.trim() && !confirm('Kolom nomor sudah terisi ("' + numInp.value.trim() + '"). Buka Pemilih Kode Klasifikasi Permendagri untuk menggantinya?')) {
        return;
      }

      if (JDIH.Klasifikasi && typeof JDIH.Klasifikasi.openPickerModal === 'function') {
        JDIH.Klasifikasi.openPickerModal({
          judul: modal.querySelector('#fJudul').value.trim(),
          jenis: modal.querySelector('#fJenis').value,
          klaster: modal.querySelector('#fKlaster').value,
          subUnit: modal.querySelector('#fSubUnit').value,
          tahun: JDIH.State.activeYear,
          onApply: function (res) {
            if (res && res.fallback_number) {
              numInp.value = res.fallback_number;
              U.showToast('Nomor fallback Permendagri diterapkan: ' + res.fallback_number, 'success');
              runDuplicateCheck(modal, isReplace && doc ? doc.doc_id : '');
            }
          }
        });
        return;
      }

      // Cadangan bila modul klasifikasi-helper belum termuat
      const btn = this;
      btn.disabled = true;
      try {
        const res = await JDIH.API.call('generate_fallback_number', {
          jenis_dokumen: modal.querySelector('#fJenis').value
        });
        numInp.value = res.fallback_number;
        U.showToast('Nomor fallback dibuat: ' + res.fallback_number, 'info');
        runDuplicateCheck(modal, isReplace && doc ? doc.doc_id : '');
      } catch (err) {
        U.showToast(err.message || 'Gagal membuat nomor fallback.', 'error');
      } finally {
        btn.disabled = false;
      }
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
      U.setLoading(true, 'Mengunggah berkas & mencatat ke Buku Register...');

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

        const saved = await JDIH.API.call(actionName, payload, { timeoutMs: 90000 });
        U.showToast('Dokumen tersimpan' + (saved && saved.nomor_register ? ' (Buku Register: ' + saved.nomor_register + ')' : '!'), 'success');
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
              banner.innerHTML = '<span>ℹ️ OCR selesai tetapi pola nomor surat tidak ditemukan otomatis. Silakan ketik manual atau klik <strong>🏷️ Fallback AI</strong>.</span>';
            }
          } catch (err) {
            JDIH.Utils.showToast(err.message, 'error');
            ocrBtn.disabled = false;
            ocrBtn.textContent = '🔍 Coba OCR Lagi';
          }
        });
      } else {
        banner.className = 'detect-status detect-warn';
        banner.innerHTML = '<span>ℹ️ Nomor surat tidak terdeteksi otomatis dari berkas ini. Ketik nomor bawaan secara manual atau klik <strong>🏷️ Fallback AI</strong> (Permendagri 83/2022) jika dokumen belum bernomor.</span>';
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
      JDIH.Utils.showToast('Dokumen dipindahkan ke Kotak Sampah (salinan fisiknya ditandai Perlu Ditarik).', 'success');
      if (typeof state.onReloadCallback === 'function') await state.onReloadCallback();
    } catch (err) {
      JDIH.Utils.showToast(err.message, 'error');
    } finally {
      JDIH.Utils.setLoading(false);
    }
  }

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
      '          <option value="KADALUARSA"' + (doc.status_berkas === 'KADALUARSA' ? ' selected' : '') + '>📌 KADALUARSA (Pasang Pin Merah + Tandai Penarikan Fisik)</option>',
      '          <option value="INAKTIF"' + (doc.status_berkas === 'INAKTIF' ? ' selected' : '') + '>📌 INAKTIF (Pasang Pin Arsip + Tandai Penarikan Fisik)</option>',
      '          <option value="AKTIF"' + (doc.status_berkas === 'AKTIF' ? ' selected' : '') + '>✅ AKTIF (Berlaku untuk Pelayanan)</option>',
      '          <option value="DRAF"' + (doc.status_berkas === 'DRAF' ? ' selected' : '') + '>📝 DRAF (Belum Disahkan)</option>',
      '        </select>',
      '      </div>',
      '      <div class="form-group">',
      '        <label class="form-label" for="qsExpDate">Tanggal Kadaluarsa / Penarikan (Opsional)</label>',
      '        <input type="date" id="qsExpDate" class="input" value="' + U.escapeHtml(doc.tanggal_kadaluarsa || todayStr) + '">',
      '        <div class="form-hint">Saat diubah ke KADALUARSA/INAKTIF, akses publik dicabut &amp; salinan cetak di ruangan otomatis masuk daftar Penarikan Fisik.</div>',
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

  /**
   * TAB MATRIKS KEPATUHAN BACA / BUKTI SOSIALISASI
   */
  async function loadComplianceTab(opts) {
    const box = document.getElementById('adminComplianceContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const orgMeta = JDIH.API.getOrgMeta();
    const level1List = JDIH.API.getOrgLevel1List();

    const filterKlaster = (opts && opts.klaster !== undefined)
      ? opts.klaster
      : (document.getElementById('compKlasterFilter')?.value || 'ALL');
    const includeAll = (opts && opts.includeAll !== undefined)
      ? opts.includeAll
      : Boolean(document.getElementById('compIncludeAllChk')?.checked);

    box.innerHTML = '<div class="empty-state">⏳ Menghitung Matriks Kepatuhan Baca tahun ' + JDIH.State.activeYear + '...</div>';

    try {
      const data = await JDIH.API.call('get_read_compliance_matrix', {
        klaster: filterKlaster,
        include_all_active: includeAll
      });
      state.lastComplianceData = data;

      const klOpts = '<option value="ALL">Semua ' + U.escapeHtml(orgMeta.label1) + '</option>' +
        level1List.map(function (u) {
          const sel = filterKlaster === u.nama_unit ? ' selected' : '';
          return '<option value="' + U.escapeHtml(u.nama_unit) + '"' + sel + '>' + U.escapeHtml(u.nama_unit) + '</option>';
        }).join('');

      const rateCls = data.overall_rate_pct >= 80 ? 'is-high' : (data.overall_rate_pct >= 50 ? 'is-mid' : 'is-low');

      const docsTableHtml = (data.documents && data.documents.length > 0) ? [
        '<div class="table-wrap"><table class="data-table">',
        '<thead><tr><th>Nomor &amp; Judul Dokumen</th><th>' + U.escapeHtml(orgMeta.label1) + '</th><th style="width:155px;">Capaian Baca</th><th>Sudah Konfirmasi</th><th>Belum Konfirmasi</th></tr></thead>',
        '<tbody>',
        data.documents.map(function (d) {
          const cls = d.percent >= 80 ? 'is-high' : (d.percent >= 50 ? 'is-mid' : 'is-low');
          const sudahList = (d.readers || []).slice(0, 6).map(function (r) {
            return '<span class="badge badge-aktif" style="margin:1px;">' + U.escapeHtml(r.nama_lengkap) + '</span>';
          }).join(' ') + ((d.readers || []).length > 6 ? ' <span class="form-hint">+' + (d.readers.length - 6) + ' lainnya</span>' : '');

          const belumList = (d.unread_users || []).slice(0, 6).map(function (u) {
            return '<span class="badge badge-kadaluarsa" style="margin:1px;">' + U.escapeHtml(u.nama_lengkap) + '</span>';
          }).join(' ') + ((d.unread_users || []).length > 6 ? ' <span class="form-hint">+' + (d.unread_users.length - 6) + ' lainnya</span>' : '');

          return '<tr>' +
            '<td><span class="doc-number">' + U.escapeHtml(d.nomor_dokumen || '-') + '</span> <span class="badge badge-rdows">Rev.' + U.escapeHtml(d.nomor_revisi) + '</span>' +
            '<div style="font-weight:700;margin-top:3px;">' + U.escapeHtml(d.judul_dokumen) + '</div></td>' +
            '<td>' + U.escapeHtml(d.klaster) + (d.sub_unit_program ? '<div class="form-hint">' + U.escapeHtml(d.sub_unit_program) + '</div>' : '') + '</td>' +
            '<td><strong>' + d.read_count + ' / ' + d.target_count + ' (' + d.percent + '%)</strong><div class="compliance-bar-track"><div class="compliance-bar-fill ' + cls + '" style="width:' + d.percent + '%;"></div></div></td>' +
            '<td>' + (sudahList || '<span class="form-hint">Belum ada</span>') + '</td>' +
            '<td>' + (belumList || '<span class="badge badge-aktif">✅ Lengkap 100%</span>') + '</td>' +
            '</tr>';
        }).join(''),
        '</tbody></table></div>'
      ].join('') : '<div class="empty-state">Belum ada dokumen berstatus <strong>Wajib Konfirmasi Baca</strong> sesuai filter. Centang opsi di atas untuk melihat seluruh dokumen aktif, atau aktifkan "Wajib Konfirmasi Baca = YA" saat mengedit dokumen.</div>';

      const usersTableHtml = (data.users_summary && data.users_summary.length > 0) ? [
        '<div class="table-wrap"><table class="data-table">',
        '<thead><tr><th>Nama Pegawai &amp; NIP</th><th>' + U.escapeHtml(orgMeta.label1) + '/Unit</th><th style="width:155px;">Kepatuhan Baca</th><th>Dokumen Belum Dikonfirmasi</th></tr></thead>',
        '<tbody>',
        data.users_summary.map(function (u) {
          const cls = u.percent >= 80 ? 'is-high' : (u.percent >= 50 ? 'is-mid' : 'is-low');
          const pendHtml = (u.pending_docs || []).slice(0, 5).map(function (p) {
            return '<div class="form-hint">• <strong>' + U.escapeHtml(p.nomor_dokumen) + '</strong> — ' + U.escapeHtml(p.judul_dokumen) + '</div>';
          }).join('') + ((u.pending_docs || []).length > 5 ? '<div class="form-hint">... +' + (u.pending_docs.length - 5) + ' dokumen lainnya</div>' : '');

          return '<tr>' +
            '<td><strong>' + U.escapeHtml(u.nama_lengkap) + '</strong><div class="form-hint"><code>' + U.escapeHtml(u.username_nip) + '</code> • ' + U.escapeHtml(u.jabatan || u.role) + '</div></td>' +
            '<td>' + U.escapeHtml(u.klaster_unit || '-') + '</td>' +
            '<td><strong>' + u.read_count + ' / ' + u.target_count + ' (' + u.percent + '%)</strong><div class="compliance-bar-track"><div class="compliance-bar-fill ' + cls + '" style="width:' + u.percent + '%;"></div></div></td>' +
            '<td>' + (u.pending_count === 0 ? '<span class="badge badge-aktif">✅ Selesai 100%</span>' : pendHtml) + '</td>' +
            '</tr>';
        }).join(''),
        '</tbody></table></div>'
      ].join('') : '<div class="empty-state">Belum ada data pegawai aktif.</div>';

      box.innerHTML = [
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + data.total_target_docs + '</div><div class="stat-lbl">Dokumen Target Baca</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + data.total_active_users + '</div><div class="stat-lbl">Pegawai Aktif</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + data.overall_rate_pct + '%</div><div class="stat-lbl">Tingkat Kepatuhan Global</div></div>',
        '</div>',
        '<div class="compliance-bar-track" style="margin-bottom:14px;"><div class="compliance-bar-fill ' + rateCls + '" style="width:' + data.overall_rate_pct + '%;"></div></div>',
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">',
        '  <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">',
        '    <select id="compKlasterFilter" class="select" style="width:auto;">' + klOpts + '</select>',
        '    <label style="cursor:pointer;font-size:13px;"><input type="checkbox" id="compIncludeAllChk"' + (includeAll ? ' checked' : '') + '> Sertakan seluruh dokumen AKTIF</label>',
        '    <button type="button" class="btn btn-outline btn-sm" id="btnCompReload">🔄 Muat Ulang</button>',
        '  </div>',
        '  <div style="display:flex;flex-wrap:wrap;gap:6px;">',
        '    <button type="button" class="btn btn-accent btn-sm" id="btnCompCsv">📊 Ekspor CSV</button>',
        '    <button type="button" class="btn btn-primary btn-sm" id="btnCompPrint">🖨️ Cetak Bukti Sosialisasi</button>',
        '  </div>',
        '</div>',
        '<div style="display:flex;gap:6px;margin-bottom:10px;">',
        '  <button type="button" class="btn btn-sm ' + (state.complianceSubTab === 'docs' ? 'btn-primary' : 'btn-outline') + '" id="btnCompViewDocs">📄 Rekap per Dokumen (' + data.total_target_docs + ')</button>',
        '  <button type="button" class="btn btn-sm ' + (state.complianceSubTab === 'users' ? 'btn-primary' : 'btn-outline') + '" id="btnCompViewUsers">👤 Rekap per Pegawai (' + data.total_active_users + ')</button>',
        '</div>',
        (state.complianceSubTab === 'docs' ? docsTableHtml : usersTableHtml)
      ].join('');

      box.querySelector('#compKlasterFilter').addEventListener('change', function () {
        loadComplianceTab({ klaster: this.value, includeAll: box.querySelector('#compIncludeAllChk').checked });
      });
      box.querySelector('#compIncludeAllChk').addEventListener('change', function () {
        loadComplianceTab({ klaster: box.querySelector('#compKlasterFilter').value, includeAll: this.checked });
      });
      box.querySelector('#btnCompReload').addEventListener('click', function () {
        loadComplianceTab({ klaster: box.querySelector('#compKlasterFilter').value, includeAll: box.querySelector('#compIncludeAllChk').checked });
      });
      box.querySelector('#btnCompCsv').addEventListener('click', function () {
        JDIH.ExportDID.exportReadComplianceCsv(state.lastComplianceData);
      });
      box.querySelector('#btnCompPrint').addEventListener('click', function () {
        JDIH.ExportDID.printReadComplianceReport(state.lastComplianceData);
      });
      box.querySelector('#btnCompViewDocs').addEventListener('click', function () {
        state.complianceSubTab = 'docs';
        loadComplianceTab({ klaster: filterKlaster, includeAll: includeAll });
      });
      box.querySelector('#btnCompViewUsers').addEventListener('click', function () {
        state.complianceSubTab = 'users';
        loadComplianceTab({ klaster: filterKlaster, includeAll: includeAll });
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * PANEL STIKER QR MASSAL A4 & BERITA ACARA PENARIKAN / PEMUSNAHAN (TOMBOL RATA KIRI)
   */
  function renderDidExtras() {
    renderQrStickerBuilder();
    renderBeritaAcaraBuilder();
  }

  function renderQrStickerBuilder() {
    const box = document.getElementById('adminQrStickerContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const orgMeta = JDIH.API.getOrgMeta();
    const level1List = JDIH.API.getOrgLevel1List();

    const klOpts = '<option value="ALL">Semua ' + U.escapeHtml(orgMeta.label1) + '</option>' +
      level1List.map(function (u) {
        return '<option value="' + U.escapeHtml(u.nama_unit) + '">' + U.escapeHtml(u.nama_unit) + '</option>';
      }).join('');

    box.innerHTML = [
      '<div class="form-grid-3" style="margin-bottom:10px;">',
      '  <div class="form-group"><label class="form-label">Filter ' + U.escapeHtml(orgMeta.label1) + '</label><select id="qrKlasterSel" class="select">' + klOpts + '</select></div>',
      '  <div class="form-group"><label class="form-label">Tata Letak Lembar A4</label><select id="qrColsSel" class="select"><option value="3">3 Kolom (12 Stiker / Halaman — Besar)</option><option value="4">4 Kolom (16 Stiker / Halaman — Ringkas)</option></select></div>',
      '  <div class="form-group"><label class="form-label">Cari Cepat Dokumen</label><input type="text" id="qrSearchInp" class="input" placeholder="Ketik nomor atau judul..."></div>',
      '</div>',
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">',
      '  <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">',
      '    <button type="button" class="btn btn-outline btn-xs" id="btnQrSelAll">☑️ Pilih Semua Terfilter</button>',
      '    <button type="button" class="btn btn-outline btn-xs" id="btnQrSelNone">⬜ Kosongkan</button>',
      '    <label style="font-size:12.5px;cursor:pointer;margin-left:6px;"><input type="checkbox" id="qrIncludeEp" checked> Sertakan Kode EP di Stiker</label>',
      '  </div>',
      '  <span class="badge badge-draf" id="qrSelectedCount">0 dipilih</span>',
      '</div>',
      '<div id="qrCheckList" class="bulk-check-list"></div>',
      '<div style="margin-top:12px;display:flex;justify-content:flex-start;">',
      '  <button type="button" class="btn btn-primary" id="btnPrintQrMassal">🖨️ Cetak Lembar Stiker QR (A4)</button>',
      '</div>'
    ].join('');

    const selectedIds = new Set();

    function getFilteredActiveDocs() {
      const kl = box.querySelector('#qrKlasterSel').value;
      const q = box.querySelector('#qrSearchInp').value.trim().toLowerCase();
      return state.docs.filter(function (d) {
        if (String(d.status_berkas).toUpperCase() !== 'AKTIF') return false;
        if (kl !== 'ALL' && d.klaster !== kl) return false;
        if (q) {
          const hay = (d.nomor_dokumen + ' ' + d.judul_dokumen + ' ' + d.kode_akreditasi).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
    }

    function paintList() {
      const list = getFilteredActiveDocs();
      const listEl = box.querySelector('#qrCheckList');
      if (list.length === 0) {
        listEl.innerHTML = '<div style="padding:18px;text-align:center;color:var(--text-muted);font-size:13px;">Tidak ada dokumen AKTIF sesuai filter.</div>';
      } else {
        listEl.innerHTML = list.map(function (d) {
          const chk = selectedIds.has(d.doc_id) ? ' checked' : '';
          return '<label class="bulk-check-row">' +
            '<input type="checkbox" class="qr-doc-chk" value="' + U.escapeHtml(d.doc_id) + '"' + chk + '>' +
            '<div><span class="doc-number">' + U.escapeHtml(d.nomor_dokumen || '-') + '</span> <strong>' + U.escapeHtml(d.judul_dokumen) + '</strong>' +
            '<div class="form-hint">' + U.escapeHtml(d.klaster) + (d.kode_akreditasi ? ' • EP: ' + U.escapeHtml(d.kode_akreditasi) : '') + '</div></div>' +
            '</label>';
        }).join('');

        listEl.querySelectorAll('.qr-doc-chk').forEach(function (c) {
          c.addEventListener('change', function () {
            if (c.checked) selectedIds.add(c.value);
            else selectedIds.delete(c.value);
            updateCount();
          });
        });
      }
      updateCount();
    }

    function updateCount() {
      box.querySelector('#qrSelectedCount').textContent = selectedIds.size + ' dokumen dipilih';
    }

    box.querySelector('#qrKlasterSel').addEventListener('change', paintList);
    box.querySelector('#qrSearchInp').addEventListener('input', paintList);
    box.querySelector('#btnQrSelAll').addEventListener('click', function () {
      getFilteredActiveDocs().forEach(function (d) { selectedIds.add(d.doc_id); });
      paintList();
    });
    box.querySelector('#btnQrSelNone').addEventListener('click', function () {
      selectedIds.clear();
      paintList();
    });
    box.querySelector('#btnPrintQrMassal').addEventListener('click', function () {
      const chosen = state.docs.filter(function (d) { return selectedIds.has(d.doc_id); });
      JDIH.ExportDID.printQrStickerSheet(chosen, {
        cols: Number(box.querySelector('#qrColsSel').value || 3),
        includeEp: box.querySelector('#qrIncludeEp').checked
      });
    });

    paintList();
  }

  function renderBeritaAcaraBuilder() {
    const box = document.getElementById('adminBeritaAcaraContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const user = JDIH.Auth.getUser();
    const isSuper = JDIH.Auth.isSuperAdmin();
    const todayStr = new Date().toISOString().slice(0, 10);

    box.innerHTML = [
      '<div class="form-grid-3">',
      '  <div class="form-group"><label class="form-label">Jenis Berita Acara</label><select id="baJenis" class="select"><option value="PENARIKAN">Berita Acara Penarikan Dokumen Tidak Berlaku</option><option value="PEMUSNAHAN">Berita Acara Pemusnahan Dokumen Tidak Berlaku</option></select></div>',
      '  <div class="form-group"><label class="form-label">Nomor Berita Acara</label><input type="text" id="baNomor" class="input" placeholder="Misal: 000.5.6/015/430.9.3.15/2026"></div>',
      '  <div class="form-group"><label class="form-label">Tanggal Pelaksanaan</label><input type="date" id="baTanggal" class="input" value="' + todayStr + '"></div>',
      '</div>',
      '<div class="form-group"><label class="form-label">Dasar Pelaksanaan (Opsional)</label><input type="text" id="baDasar" class="input" placeholder="Misal: Hasil Rapat Tinjauan Manajemen / Pembaruan Revisi SOP Triwulan IV"></div>',
      '<div class="form-grid-3">',
      '  <div class="form-group"><label class="form-label">Nama Kepala Puskesmas</label><input type="text" id="baKepala" class="input" placeholder="(Opsional, bisa dikosongkan)"></div>',
      '  <div class="form-group"><label class="form-label">Nama Saksi / Tim Mutu</label><input type="text" id="baSaksi" class="input" placeholder="(Opsional)"></div>',
      '  <div class="form-group"><label class="form-label">Nama PJ Pengendali Dokumen</label><input type="text" id="baPj" class="input" value="' + U.escapeHtml(user ? user.nama_lengkap : '') + '"></div>',
      '</div>',
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">',
      '    <button type="button" class="btn btn-outline btn-xs" id="btnBaSelAll">☑️ Pilih Semua</button>',
      '    <button type="button" class="btn btn-outline btn-xs" id="btnBaSelNone">⬜ Kosongkan</button>',
      (isSuper ? '<button type="button" class="btn btn-outline btn-xs" id="btnBaLoadTrash">🗑️ Sertakan Isi Kotak Sampah</button>' : ''),
      '  </div>',
      '  <span class="badge badge-kadaluarsa" id="baSelectedCount">0 dipilih</span>',
      '</div>',
      '<div id="baCheckList" class="bulk-check-list"></div>',
      '<div style="margin-top:12px;display:flex;justify-content:flex-start;">',
      '  <button type="button" class="btn btn-primary" id="btnPrintBA">🖨️ Cetak Berita Acara (A4)</button>',
      '</div>'
    ].join('');

    const selectedBaIds = new Set();

    function getCandidateDocs() {
      const inactiveDocs = state.docs.filter(function (d) {
        const st = String(d.status_berkas).toUpperCase();
        return st === 'INAKTIF' || st === 'KADALUARSA';
      });
      const seen = new Set(inactiveDocs.map(function (d) { return d.doc_id; }));
      const extraTrash = (state.baTrashCache || []).filter(function (t) { return !seen.has(t.doc_id); });
      return inactiveDocs.concat(extraTrash);
    }

    function paintBaList() {
      const list = getCandidateDocs();
      const listEl = box.querySelector('#baCheckList');
      if (list.length === 0) {
        listEl.innerHTML = '<div style="padding:18px;text-align:center;color:var(--text-muted);font-size:13px;">Belum ada dokumen berstatus INAKTIF atau KADALUARSA pada tahun ' + JDIH.State.activeYear + '.</div>';
      } else {
        listEl.innerHTML = list.map(function (d) {
          const chk = selectedBaIds.has(d.doc_id) ? ' checked' : '';
          return '<label class="bulk-check-row">' +
            '<input type="checkbox" class="ba-doc-chk" value="' + U.escapeHtml(d.doc_id) + '"' + chk + '>' +
            '<div>' + U.statusBadgeHtml(d.status_berkas) + ' <span class="doc-number">' + U.escapeHtml(d.nomor_dokumen || '-') + '</span> <strong>' + U.escapeHtml(d.judul_dokumen) + '</strong>' +
            '<div class="form-hint">' + U.escapeHtml(d.klaster) + ' • Rev.' + U.escapeHtml(d.nomor_revisi || '00') + ' • ' + U.escapeHtml(d.keterangan_perubahan || '-') + '</div></div>' +
            '</label>';
        }).join('');

        listEl.querySelectorAll('.ba-doc-chk').forEach(function (c) {
          c.addEventListener('change', function () {
            if (c.checked) selectedBaIds.add(c.value);
            else selectedBaIds.delete(c.value);
            box.querySelector('#baSelectedCount').textContent = selectedBaIds.size + ' dokumen dipilih';
          });
        });
      }
      box.querySelector('#baSelectedCount').textContent = selectedBaIds.size + ' dokumen dipilih';
    }

    box.querySelector('#btnBaSelAll').addEventListener('click', function () {
      getCandidateDocs().forEach(function (d) { selectedBaIds.add(d.doc_id); });
      paintBaList();
    });
    box.querySelector('#btnBaSelNone').addEventListener('click', function () {
      selectedBaIds.clear();
      paintBaList();
    });

    const btnTrash = box.querySelector('#btnBaLoadTrash');
    if (btnTrash) {
      btnTrash.addEventListener('click', async function () {
        btnTrash.disabled = true;
        try {
          const res = await JDIH.API.call('list_documents', { mode: 'trash' });
          state.baTrashCache = res.documents || [];
          U.showToast('Memuat ' + state.baTrashCache.length + ' dokumen dari Kotak Sampah.', 'info');
          paintBaList();
        } catch (err) {
          U.showToast(err.message, 'error');
        } finally {
          btnTrash.disabled = false;
        }
      });
    }

    box.querySelector('#btnPrintBA').addEventListener('click', function () {
      const chosen = getCandidateDocs().filter(function (d) { return selectedBaIds.has(d.doc_id); });
      JDIH.ExportDID.printBeritaAcara(chosen, {
        jenisBA: box.querySelector('#baJenis').value,
        nomorBA: box.querySelector('#baNomor').value.trim(),
        tanggalBA: box.querySelector('#baTanggal').value,
        dasar: box.querySelector('#baDasar').value.trim(),
        kepalaNama: box.querySelector('#baKepala').value.trim(),
        saksiNama: box.querySelector('#baSaksi').value.trim(),
        pjNama: box.querySelector('#baPj').value.trim()
      });
    });

    paintBaList();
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
    openDocumentModal: openDocumentModal,
    loadComplianceTab: loadComplianceTab,
    renderDidExtras: renderDidExtras
  };
})(window);
