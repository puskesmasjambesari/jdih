/**
 * ============================================================================
 * FILE: js/admin-super.js (Versi Utuh v4.6.4 — 13 Slot SmartTools + Rollover)
 *   1. Manajemen Pengguna: 5 Role x 4 Flag Granular + berlaku_sd + Asset Clearance
 *   2. Struktur Organisasi: list_org_structures, get_org_structure_admin, CRUD
 *   3. Referensi Master: list_referensi, upsert_referensi
 *   4. Audit Log: get_audit_logs (Global & Dokumen per Tahun)
 *   5. Pengaturan & Pusat Rollover v4.6.4:
 *      - Kop Surat, Alamat, Email/Web, Kode 430.9.3.15 & Pejabat Default
 *      - Pusat 13 File CSV SmartTools (Slot #01-#12 Relasional + Slot #13 Matriks
 *        Dokumen Akreditasi ILP x SDCA-PDCA, Multi-File Auto-Deteksi + Auto-Unwrap)
 *      - Klasifikasi Nomor Surat Permendagri (Chunked 800 baris, siap 5.000+ kode)
 *      - Notifikasi Proaktif, Rebuild 7 Snapshot JSON & Multi-Drive Shards
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const SMARTTOOLS_SLOTS = [
    { slot: 1, id: 'ST_01', file: '00-master-relasional.csv', title: 'Master Relasional (63 Katalog)', kat: 'MASTER_RELASIONAL', kb: 'SEMUA_KLASTER_BAB' },
    { slot: 2, id: 'ST_02', file: '01-mapping-ilp-akreditasi.csv', title: 'Mapping ILP × Akreditasi (LP/LS)', kat: 'MAPPING_ILP_AKREDITASI', kb: 'LINTAS_BAB_LP_LS' },
    { slot: 3, id: 'ST_03', file: 'k1-klaster1-manajemen.csv', title: 'Klaster 1 — Manajemen', kat: 'DETAIL_KLASTER_ILP', kb: 'Klaster 1' },
    { slot: 4, id: 'ST_04', file: 'k2-klaster2-ibu-anak-remaja.csv', title: 'Klaster 2 — Ibu, Anak & Remaja', kat: 'DETAIL_KLASTER_ILP', kb: 'Klaster 2' },
    { slot: 5, id: 'ST_05', file: 'k3-klaster3-dewasa-lansia.csv', title: 'Klaster 3 — Dewasa & Lansia', kat: 'DETAIL_KLASTER_ILP', kb: 'Klaster 3' },
    { slot: 6, id: 'ST_06', file: 'k4-klaster4-p2m-kesling.csv', title: 'Klaster 4 — P2M & Kesling', kat: 'DETAIL_KLASTER_ILP', kb: 'Klaster 4' },
    { slot: 7, id: 'ST_07', file: 'k5-lintas-klaster-ukp.csv', title: 'Lintas Klaster — UKP & Penunjang', kat: 'DETAIL_KLASTER_ILP', kb: 'Lintas Klaster' },
    { slot: 8, id: 'ST_08', file: 'b1-bab1-kmp.csv', title: 'Bab I — KMP', kat: 'DETAIL_BAB_AKREDITASI', kb: 'Bab I' },
    { slot: 9, id: 'ST_09', file: 'b2-bab2-ukm-ckg.csv', title: 'Bab II — UKM & CKG', kat: 'DETAIL_BAB_AKREDITASI', kb: 'Bab II' },
    { slot: 10, id: 'ST_10', file: 'b3-bab3-ukp-lab-farmasi.csv', title: 'Bab III — UKP, Lab & Farmasi', kat: 'DETAIL_BAB_AKREDITASI', kb: 'Bab III' },
    { slot: 11, id: 'ST_11', file: 'b4-bab4-ppn.csv', title: 'Bab IV — PPN', kat: 'DETAIL_BAB_AKREDITASI', kb: 'Bab IV' },
    { slot: 12, id: 'ST_12', file: 'b5-bab5-pmp-mutu.csv', title: 'Bab V — PMP & Mutu', kat: 'DETAIL_BAB_AKREDITASI', kb: 'Bab V' },
    { slot: 13, id: 'ST_13', file: '13-matriks-terpadu-akreditasi-ilp-sdca-pdca.csv', title: 'Matriks Dokumen Akreditasi ILP × SDCA-PDCA (20 Kelompok)', kat: 'MATRIKS_DOKUMEN_AKREDITASI', kb: 'SEMUA_KLASTER_BAB' }
  ];

  const state = {
    users: [],
    auditLogs: [],
    auditScope: 'global',
    orgStructures: [],
    activeOrgId: '',
    orgDetail: null,
    referensi: [],
    health: null,
    kopBundle: null,
    klasBundle: null,
    stRegistry: null,
    parsedKlasCsvRows: [],
    queuedSmartToolsFiles: []
  };

  function isSurveyorReadMode() {
    return Boolean(JDIH.Auth && JDIH.Auth.isSurveyor && JDIH.Auth.isSurveyor());
  }

  function flagBadgesHtml(u) {
    const r = String(u.role || 'KARYAWAN').toUpperCase();
    if (r === 'SUPER_ADMIN') return '<span class="badge badge-akred">👑 Akses Penuh Semua Pilar</span>';
    if (r === 'SURVEYOR') return '<span class="badge badge-warning">🔎 Telusur Read-Only (Non-Rahasia)</span>';
    if (r === 'TAMU') return '<span class="badge badge-draf">🛡️ Sandbox Tanpa Data Internal</span>';
    const chips = [];
    if (String(u.flag_verifikator_sdm).toUpperCase() === 'YA') chips.push('<span class="badge badge-aktif">👤 Verifikator SDM</span>');
    if (String(u.flag_brankas_statis).toUpperCase() === 'YA') chips.push('<span class="badge badge-draf">🔐 Brankas Statis</span>');
    if (String(u.flag_editor_data_dasar).toUpperCase() === 'YA') chips.push('<span class="badge badge-warning">🏥 Editor Data Dasar</span>');
    if (String(u.flag_keuangan_anggaran).toUpperCase() === 'YA') chips.push('<span class="badge badge-akred">💰 Keuangan &amp; Anggaran</span>');
    return chips.length > 0 ? chips.join(' ') : '<span class="form-hint">Standar sesuai Role</span>';
  }

  function roleBadgeHtml(role) {
    const r = String(role || 'KARYAWAN').toUpperCase();
    if (r === 'SUPER_ADMIN') return '<span class="badge badge-kadaluarsa">SUPER ADMIN</span>';
    if (r === 'ADMIN') return '<span class="badge badge-akred">ADMIN JDIH</span>';
    if (r === 'SURVEYOR') return '<span class="badge badge-warning">SURVEYOR</span>';
    if (r === 'TAMU') return '<span class="badge badge-rdows">TAMU</span>';
    return '<span class="badge badge-draf">KARYAWAN</span>';
  }

  function expiryBadgeHtml(berlakuSd) {
    const s = String(berlakuSd || '').trim().slice(0, 10);
    if (!s) return '';
    const expired = new Date().toISOString().slice(0, 10) > s;
    return '<div style="margin-top:3px;"><span class="badge ' + (expired ? 'badge-kadaluarsa' : 'badge-warning') + '" style="font-size:10.5px;">' +
      (expired ? '⏰ Kedaluwarsa: ' : '📅 Berlaku s.d. ') + JDIH.Utils.escapeHtml(s) + '</span></div>';
  }

  function parseCsvMatrixRaw(text, forcedSep) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const firstLine = (clean.split(/\r?\n/)[0] || '');
    const sep = forcedSep || (firstLine.split(';').length > firstLine.split(',').length ? ';' : ',');
    const matrix = [];
    let row = [];
    let cur = '';
    let inQ = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQ) {
        if (ch === '"' && clean[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQ = false;
        else cur += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === sep) { row.push(cur.trim()); cur = ''; }
        else if (ch === '\r' || ch === '\n') {
          if (ch === '\r' && clean[i + 1] === '\n') i++;
          row.push(cur.trim());
          if (row.some(function (c) { return c !== ''; })) matrix.push(row);
          row = []; cur = '';
        } else cur += ch;
      }
    }
    if (cur.length > 0 || row.length > 0) {
      row.push(cur.trim());
      if (row.some(function (c) { return c !== ''; })) matrix.push(row);
    }
    return matrix;
  }

  /**
   * Parser CSV RFC-4180 + Auto-Unwrap jika seluruh baris terbungkus kutip ganda luar
   */
  function parseCsvObjects(rawText) {
    let matrix = parseCsvMatrixRaw(rawText, '');
    if (matrix.length >= 2 && matrix[0].length === 1 && /[,;]/.test(matrix[0][0])) {
      const unwrappedText = matrix.map(function (r) { return r.join(','); }).join('\n');
      const inner = parseCsvMatrixRaw(unwrappedText, '');
      if (inner.length >= 2 && inner[0].length > 1) matrix = inner;
    }
    if (matrix.length < 2) return { headers: [], rows: [] };
    const headers = matrix[0].map(function (h) { return h.trim(); });
    const rows = [];
    for (let r = 1; r < matrix.length; r++) {
      const obj = {};
      for (let c = 0; c < headers.length; c++) obj[headers[c]] = matrix[r][c] || '';
      rows.push(obj);
    }
    return { headers: headers, rows: rows };
  }

  function detectSmartToolsSlotMeta(fileName) {
    const fn = String(fileName || '').toLowerCase().trim();
    const exact = SMARTTOOLS_SLOTS.find(function (s) { return fn === s.file || fn.indexOf(s.file.replace('.csv', '')) !== -1; });
    if (exact) return exact;
    if (/00[-_]?master/.test(fn)) return SMARTTOOLS_SLOTS[0];
    if (/01[-_]?mapping/.test(fn)) return SMARTTOOLS_SLOTS[1];
    if (/k1[-_]|klaster1/.test(fn)) return SMARTTOOLS_SLOTS[2];
    if (/k2[-_]|klaster2/.test(fn)) return SMARTTOOLS_SLOTS[3];
    if (/k3[-_]|klaster3/.test(fn)) return SMARTTOOLS_SLOTS[4];
    if (/k4[-_]|klaster4/.test(fn)) return SMARTTOOLS_SLOTS[5];
    if (/k5[-_]|lintas/.test(fn)) return SMARTTOOLS_SLOTS[6];
    if (/b1[-_]|bab1/.test(fn)) return SMARTTOOLS_SLOTS[7];
    if (/b2[-_]|bab2/.test(fn)) return SMARTTOOLS_SLOTS[8];
    if (/b3[-_]|bab3/.test(fn)) return SMARTTOOLS_SLOTS[9];
    if (/b4[-_]|bab4/.test(fn)) return SMARTTOOLS_SLOTS[10];
    if (/b5[-_]|bab5/.test(fn)) return SMARTTOOLS_SLOTS[11];
    if (/13[-_]?matriks|matriks[-_]?terpadu|sdca|pdca/.test(fn)) return SMARTTOOLS_SLOTS[12];
    return null;
  }

  /* ==========================================================================
   * 1. MANAJEMEN PENGGUNA (5 ROLE x 4 FLAG GRANULAR + berlaku_sd)
   * ========================================================================== */
  async function loadUsers() {
    const box = document.getElementById('superUsersContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">⏳ Memuat daftar pengguna &amp; mandat 5 Role × 4 Flag Granular...</div>';

    try {
      const res = await JDIH.API.call('list_users', {});
      state.users = res.users || [];

      let cntActive = 0, cntSdm = 0, cntVault = 0, cntDd = 0, cntKeu = 0, cntExt = 0;
      state.users.forEach(function (u) {
        const r = String(u.role || '').toUpperCase();
        if (String(u.status_akun || 'AKTIF').toUpperCase() === 'AKTIF') cntActive++;
        if (String(u.flag_verifikator_sdm).toUpperCase() === 'YA' || r === 'SUPER_ADMIN') cntSdm++;
        if (String(u.flag_brankas_statis).toUpperCase() === 'YA' || r === 'SUPER_ADMIN') cntVault++;
        if (String(u.flag_editor_data_dasar).toUpperCase() === 'YA' || r === 'SUPER_ADMIN') cntDd++;
        if (String(u.flag_keuangan_anggaran).toUpperCase() === 'YA' || r === 'SUPER_ADMIN') cntKeu++;
        if (r === 'TAMU' || r === 'SURVEYOR') cntExt++;
      });

      box.innerHTML = [
        '<div class="stats-row">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + cntActive + ' / ' + state.users.length + '</div><div class="stat-lbl">Akun Aktif / Total</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + cntSdm + '</div><div class="stat-lbl">Verifikator SDM</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + cntVault + ' / ' + cntDd + '</div><div class="stat-lbl">Brankas / Data Dasar</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + cntKeu + '</div><div class="stat-lbl">Flag Keuangan &amp; DPA</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + cntExt + '</div><div class="stat-lbl">Akun Tamu / Surveyor</div></div>',
        '</div>',
        '<div class="card">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">🛡️ Manajemen Akun SSO (5 Role × 4 Flag Granular + Masa Berlaku)</h4>',
        '    <div class="form-hint">Mendukung akun temporer <strong>SURVEYOR</strong> (telusur read-only non-rahasia) &amp; <strong>TAMU</strong> (sandbox generator tanpa data internal).</div></div>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        '      <button type="button" class="btn btn-outline btn-sm" id="btnDlUserCsvTpl">📄 Template CSV v4.4</button>',
        '      <button type="button" class="btn btn-accent btn-sm" id="btnImportUsersCsv">📥 Impor Pegawai CSV</button>',
        '      <button type="button" class="btn btn-primary btn-sm" id="btnAddUser">➕ Tambah Akun</button>',
        '    </div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px;margin-bottom:12px;">',
        '      <input type="text" id="usrSearch" class="input" placeholder="Cari NIP, nama, jabatan, unit...">',
        '      <select id="usrRoleFilter" class="select"><option value="ALL">Semua Role (5)</option><option value="SUPER_ADMIN">SUPER_ADMIN</option><option value="ADMIN">ADMIN (JDIH)</option><option value="KARYAWAN">KARYAWAN</option><option value="SURVEYOR">SURVEYOR (Telusur)</option><option value="TAMU">TAMU (Sandbox)</option></select>',
        '      <select id="usrFlagFilter" class="select"><option value="ALL">Semua Flag (4)</option><option value="SDM">👤 Verifikator SDM</option><option value="VAULT">🔐 Brankas Statis</option><option value="DD">🏥 Editor Data Dasar</option><option value="KEU">💰 Keuangan &amp; Anggaran</option></select>',
        '      <select id="usrActiveFilter" class="select"><option value="ALL">Semua Status</option><option value="AKTIF">AKTIF</option><option value="NONAKTIF">NONAKTIF</option></select>',
        '    </div>',
        '    <div class="table-wrap"><table class="data-table">',
        '      <thead><tr><th>Pengguna &amp; NIP/Username</th><th>Jabatan &amp; Unit</th><th>Role, Level Akses &amp; 4 Flag</th><th>Status &amp; Masa Berlaku</th><th>Aksi</th></tr></thead>',
        '      <tbody id="superUsersTbody"></tbody>',
        '    </table></div>',
        '  </div>',
        '</div>'
      ].join('');

      function paintUsers() {
        const q = (box.querySelector('#usrSearch')?.value || '').trim().toLowerCase();
        const rf = box.querySelector('#usrRoleFilter')?.value || 'ALL';
        const ff = box.querySelector('#usrFlagFilter')?.value || 'ALL';
        const af = box.querySelector('#usrActiveFilter')?.value || 'ALL';

        const list = state.users.filter(function (u) {
          const r = String(u.role || 'KARYAWAN').toUpperCase();
          const st = String(u.status_akun || 'AKTIF').toUpperCase();
          if (rf !== 'ALL' && r !== rf) return false;
          if (af !== 'ALL' && st !== af) return false;
          if (ff === 'SDM' && String(u.flag_verifikator_sdm).toUpperCase() !== 'YA' && r !== 'SUPER_ADMIN') return false;
          if (ff === 'VAULT' && String(u.flag_brankas_statis).toUpperCase() !== 'YA' && r !== 'SUPER_ADMIN') return false;
          if (ff === 'DD' && String(u.flag_editor_data_dasar).toUpperCase() !== 'YA' && r !== 'SUPER_ADMIN') return false;
          if (ff === 'KEU' && String(u.flag_keuangan_anggaran).toUpperCase() !== 'YA' && r !== 'SUPER_ADMIN') return false;
          if (q && [u.username_nip, u.nama_lengkap, u.jabatan, u.klaster_unit, r].join(' ').toLowerCase().indexOf(q) === -1) return false;
          return true;
        });

        const tbody = box.querySelector('#superUsersTbody');
        if (!list.length) {
          tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:22px;color:var(--text-muted);">Tidak ada pengguna sesuai filter.</td></tr>';
          return;
        }
        const me = JDIH.Auth.getUser();
        tbody.innerHTML = list.map(function (u) {
          const isActive = String(u.status_akun || 'AKTIF').toUpperCase() === 'AKTIF';
          const isMe = me && me.user_id === u.user_id;
          return '<tr' + (!isActive ? ' style="opacity:0.7;background:#f8fafc;"' : '') + '>' +
            '<td><strong>' + U.escapeHtml(u.nama_lengkap) + '</strong>' + (isMe ? ' <span class="badge badge-aktif">Anda</span>' : '') +
            '<div class="form-hint"><code>' + U.escapeHtml(u.username_nip) + '</code>' + (u.last_login ? ' • Login: ' + U.escapeHtml(String(u.last_login).slice(0, 16).replace('T', ' ')) : '') + '</div></td>' +
            '<td>' + U.escapeHtml(u.jabatan || '-') + '<div class="form-hint">' + U.escapeHtml(u.klaster_unit || '-') + '</div></td>' +
            '<td>' + roleBadgeHtml(u.role) + ' <span class="badge badge-rdows">' + U.escapeHtml(u.level_akses || 'TERBATAS') + '</span><div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;">' + flagBadgesHtml(u) + '</div></td>' +
            '<td>' + (isActive ? '<span class="badge badge-aktif">AKTIF</span>' : '<span class="badge badge-inaktif">NONAKTIF</span>') + expiryBadgeHtml(u.berlaku_sd) + '</td>' +
            '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
            '  <button type="button" class="btn btn-primary btn-xs" data-uact="edit" data-id="' + U.escapeHtml(u.user_id) + '">✏️ Edit &amp; Flag</button>' +
            '  <button type="button" class="btn btn-outline btn-xs" data-uact="pwd" data-id="' + U.escapeHtml(u.user_id) + '">🔑 Reset Sandi</button>' +
            (!isMe ? '<button type="button" class="btn ' + (isActive ? 'btn-danger' : 'btn-success') + ' btn-xs" data-uact="toggle" data-id="' + U.escapeHtml(u.user_id) + '">' + (isActive ? '🚫 Nonaktifkan' : '✅ Aktifkan') + '</button>' : '') +
            '</div></td></tr>';
        }).join('');

        tbody.querySelectorAll('button[data-uact]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const u = state.users.find(function (x) { return x.user_id === btn.dataset.id; });
            if (!u) return;
            if (btn.dataset.uact === 'edit') openUserModal(u);
            else if (btn.dataset.uact === 'pwd') handleResetPassword(u);
            else if (btn.dataset.uact === 'toggle') handleToggleUserStatus(u);
          });
        });
      }

      paintUsers();
      ['#usrSearch', '#usrRoleFilter', '#usrFlagFilter', '#usrActiveFilter'].forEach(function (sel) {
        const el = box.querySelector(sel);
        if (el) el.addEventListener(sel === '#usrSearch' ? 'input' : 'change', paintUsers);
      });
      box.querySelector('#btnAddUser').addEventListener('click', function () { openUserModal(null); });
      box.querySelector('#btnDlUserCsvTpl').addEventListener('click', downloadUsersCsvTemplate);
      box.querySelector('#btnImportUsersCsv').addEventListener('click', openImportUsersCsvModal);
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  function openUserModal(existing) {
    if (isSurveyorReadMode()) return;
    const U = JDIH.Utils;
    const isEdit = Boolean(existing);
    let modal = document.getElementById('superUserModal');
    if (!modal) { modal = document.createElement('div'); modal.id = 'superUserModal'; modal.className = 'modal-backdrop'; document.body.appendChild(modal); }

    const unitDatalist = (JDIH.API.getOrgLevel1List ? JDIH.API.getOrgLevel1List() : []).map(function (u) { return '<option value="' + U.escapeHtml(u.nama_unit) + '">'; }).join('');
    const curRole = existing ? String(existing.role || 'KARYAWAN').toUpperCase() : 'KARYAWAN';
    const curLevel = existing ? String(existing.level_akses || 'TERBATAS').toUpperCase() : 'TERBATAS';
    const curStatus = existing ? String(existing.status_akun || 'AKTIF').toUpperCase() : 'AKTIF';
    const curExp = existing && existing.berlaku_sd ? String(existing.berlaku_sd).slice(0, 10) : '';

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>' + (isEdit ? '✏️ Edit Akun, 5 Role &amp; 4 Flag Granular' : '➕ Tambah Akun Baru (SSO Terpadu)') + '</h3><button type="button" class="modal-close" id="closeUsrM">&times;</button></div>',
      '  <form id="superUserForm"><div class="modal-body" style="max-height:76vh;overflow-y:auto;">',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">NIP / Username Login *</label><input type="text" id="umNip" class="input" required' + (isEdit ? ' readonly style="background:#f1f5f9;"' : '') + ' value="' + U.escapeHtml(existing ? existing.username_nip : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Nama Lengkap *</label><input type="text" id="umNama" class="input" required value="' + U.escapeHtml(existing ? existing.nama_lengkap : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Jabatan / Profesi / Instansi Asal</label><input type="text" id="umJab" class="input" value="' + U.escapeHtml(existing ? existing.jabatan : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Klaster / Bidang / Unit Kerja</label><input type="text" id="umUnit" class="input" list="umUnitList" value="' + U.escapeHtml(existing ? existing.klaster_unit : '') + '"><datalist id="umUnitList">' + unitDatalist + '</datalist></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Role Utama (5 Pilihan) *</label><select id="umRole" class="select"><option value="KARYAWAN"' + (curRole === 'KARYAWAN' ? ' selected' : '') + '>KARYAWAN</option><option value="ADMIN"' + (curRole === 'ADMIN' ? ' selected' : '') + '>ADMIN (JDIH)</option><option value="SUPER_ADMIN"' + (curRole === 'SUPER_ADMIN' ? ' selected' : '') + '>SUPER_ADMIN</option><option value="SURVEYOR"' + (curRole === 'SURVEYOR' ? ' selected' : '') + '>SURVEYOR (Telusur Read-Only)</option><option value="TAMU"' + (curRole === 'TAMU' ? ' selected' : '') + '>TAMU (Sandbox Generator)</option></select></div>',
      '      <div class="form-group"><label class="form-label">Level Akses Dokumen *</label><select id="umLevel" class="select"><option value="BIASA"' + (curLevel === 'BIASA' ? ' selected' : '') + '>BIASA</option><option value="TERBATAS"' + (curLevel === 'TERBATAS' ? ' selected' : '') + '>TERBATAS</option><option value="RAHASIA"' + (curLevel === 'RAHASIA' ? ' selected' : '') + '>RAHASIA</option><option value="SANGAT_RAHASIA"' + (curLevel === 'SANGAT_RAHASIA' ? ' selected' : '') + '>SANGAT_RAHASIA</option></select></div>',
      '      <div class="form-group"><label class="form-label">Status Akun</label><select id="umStatus" class="select"><option value="AKTIF"' + (curStatus === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="NONAKTIF"' + (curStatus === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">' + (isEdit ? 'Reset Sandi Baru (Opsional, min. 8 kar)' : 'Kata Sandi Awal * (Min. 8 karakter)') + '</label><input type="password" id="umPwd" class="input"' + (isEdit ? '' : ' required minlength="8"') + '></div>',
      '      <div class="form-group"><label class="form-label">📅 Akun Berlaku s.d. Tanggal (Opsional)</label><input type="date" id="umExp" class="input" value="' + U.escapeHtml(curExp) + '"></div>',
      '    </div>',
      '    <div id="umRoleInfoBox" class="hidden" style="padding:10px 12px;border-radius:8px;margin-bottom:10px;font-size:12.5px;"></div>',
      '    <div id="umFlagsBox" style="padding:12px 14px;border-radius:8px;background:#f0f9ff;border:1.5px solid #bae6fd;margin-top:6px;">',
      '      <div style="font-weight:800;color:var(--primary);margin-bottom:6px;">🛡️ 4 Mandat Flag Granular Independen</div>',
      '      <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">',
      '        <label style="display:flex;gap:8px;cursor:pointer;"><input type="checkbox" id="umFlagSdm"' + (existing && String(existing.flag_verifikator_sdm).toUpperCase() === 'YA' ? ' checked' : '') + '><span><strong>👤 Verifikator SDM</strong> (<code>flag_verifikator_sdm</code>)</span></label>',
      '        <label style="display:flex;gap:8px;cursor:pointer;"><input type="checkbox" id="umFlagVault"' + (existing && String(existing.flag_brankas_statis).toUpperCase() === 'YA' ? ' checked' : '') + '><span><strong>🔐 Pengelola Brankas Statis</strong> (<code>flag_brankas_statis</code>)</span></label>',
      '        <label style="display:flex;gap:8px;cursor:pointer;"><input type="checkbox" id="umFlagDd"' + (existing && String(existing.flag_editor_data_dasar).toUpperCase() === 'YA' ? ' checked' : '') + '><span><strong>🏥 Editor Data Dasar &amp; Kinerja</strong> (<code>flag_editor_data_dasar</code>)</span></label>',
      '        <label style="display:flex;gap:8px;cursor:pointer;"><input type="checkbox" id="umFlagKeu"' + (existing && String(existing.flag_keuangan_anggaran).toUpperCase() === 'YA' ? ' checked' : '') + '><span><strong>💰 Keuangan &amp; Anggaran (DPA/LRA)</strong> (<code>flag_keuangan_anggaran</code>)</span></label>',
      '      </div>',
      '    </div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelUsrM">Batal</button><button type="submit" class="btn btn-primary">💾 Simpan Akun</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeUsrM').addEventListener('click', closeFn);
    modal.querySelector('#cancelUsrM').addEventListener('click', closeFn);

    function syncRoleConstraints() {
      const r = modal.querySelector('#umRole').value;
      const lvlSel = modal.querySelector('#umLevel');
      const infoBox = modal.querySelector('#umRoleInfoBox');
      const flagInputs = modal.querySelectorAll('#umFlagsBox input[type="checkbox"]');
      if (r === 'TAMU') {
        lvlSel.value = 'BIASA'; lvlSel.disabled = true;
        flagInputs.forEach(function (cb) { cb.checked = false; cb.disabled = true; });
        infoBox.classList.remove('hidden'); infoBox.style.cssText = 'padding:10px;border-radius:8px;margin-bottom:10px;font-size:12.5px;background:#e0f2fe;border:1px solid #38bdf8;color:#0c4a6e;';
        infoBox.innerHTML = '🛡️ <strong>Role TAMU:</strong> Level terkunci <code>BIASA</code>, tanpa data internal Puskesmas.';
      } else if (r === 'SURVEYOR') {
        if (lvlSel.value === 'RAHASIA' || lvlSel.value === 'SANGAT_RAHASIA') lvlSel.value = 'TERBATAS';
        lvlSel.disabled = false;
        flagInputs.forEach(function (cb) { cb.checked = false; cb.disabled = true; });
        infoBox.classList.remove('hidden'); infoBox.style.cssText = 'padding:10px;border-radius:8px;margin-bottom:10px;font-size:12.5px;background:#fef3c7;border:1px solid #f59e0b;color:#78350f;';
        infoBox.innerHTML = '🔎 <strong>Role SURVEYOR:</strong> Telusur semua menu secara <strong>READ-ONLY</strong>; dokumen Rahasia &amp; PII UU PDP diblokir server.';
      } else if (r === 'SUPER_ADMIN') {
        lvlSel.value = 'SANGAT_RAHASIA'; lvlSel.disabled = true;
        flagInputs.forEach(function (cb) { cb.checked = true; cb.disabled = true; });
        infoBox.classList.add('hidden');
      } else {
        lvlSel.disabled = false; flagInputs.forEach(function (cb) { cb.disabled = false; }); infoBox.classList.add('hidden');
      }
    }
    modal.querySelector('#umRole').addEventListener('change', syncRoleConstraints);
    syncRoleConstraints();

    modal.querySelector('#superUserForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const pwd = modal.querySelector('#umPwd').value;
      if ((!isEdit && pwd.length < 8) || (isEdit && pwd.length > 0 && pwd.length < 8)) { U.showToast('Kata sandi minimal 8 karakter.', 'warning'); return; }
      const payload = {
        username_nip: modal.querySelector('#umNip').value.trim(),
        nama_lengkap: modal.querySelector('#umNama').value.trim(),
        jabatan: modal.querySelector('#umJab').value.trim(),
        klaster_unit: modal.querySelector('#umUnit').value.trim(),
        role: modal.querySelector('#umRole').value,
        level_akses: modal.querySelector('#umLevel').value,
        status_akun: modal.querySelector('#umStatus').value,
        berlaku_sd: modal.querySelector('#umExp').value.trim(),
        flag_verifikator_sdm: modal.querySelector('#umFlagSdm').checked ? 'YA' : 'TIDAK',
        flag_brankas_statis: modal.querySelector('#umFlagVault').checked ? 'YA' : 'TIDAK',
        flag_editor_data_dasar: modal.querySelector('#umFlagDd').checked ? 'YA' : 'TIDAK',
        flag_keuangan_anggaran: modal.querySelector('#umFlagKeu').checked ? 'YA' : 'TIDAK'
      };
      if (isEdit) { payload.user_id = existing.user_id; if (pwd) payload.new_password = pwd; } else payload.password = pwd;
      await submitUserAction(isEdit ? 'update_user' : 'create_user', payload, closeFn);
    });
  }

  async function submitUserAction(actionName, payload, onSuccessClose) {
    const U = JDIH.Utils;
    U.setLoading(true, 'Menyimpan akun pengguna...');
    try {
      await JDIH.API.call(actionName, payload);
      U.showToast('Akun pengguna berhasil disimpan!', 'success');
      if (typeof onSuccessClose === 'function') onSuccessClose();
      await loadUsers();
    } catch (err) {
      U.setLoading(false);
      const msg = String(err.message || '');
      if (actionName === 'update_user' && payload.status_akun === 'NONAKTIF' && /ASSET CLEARANCE|aset dinas aktif/i.test(msg)) {
        if (confirm('🚨 ' + msg + '\n\nKlik BATAL untuk menarik aset terlebih dahulu, atau OK untuk MENONAKTIFKAN PAKSA.')) {
          payload.force_deactivate_with_assets = true;
          await submitUserAction('update_user', payload, onSuccessClose);
        }
        return;
      }
      U.showToast(msg || 'Gagal menyimpan akun pengguna.', 'error');
    } finally { U.setLoading(false); }
  }

  async function handleToggleUserStatus(u) {
    const isActive = String(u.status_akun || 'AKTIF').toUpperCase() === 'AKTIF';
    if (!confirm((isActive ? 'Nonaktifkan' : 'Aktifkan kembali') + ' akun "' + u.nama_lengkap + '"?')) return;
    await submitUserAction('update_user', { user_id: u.user_id, status_akun: isActive ? 'NONAKTIF' : 'AKTIF' }, null);
  }

  async function handleResetPassword(u) {
    const newPwd = prompt('Masukkan kata sandi baru untuk ' + u.nama_lengkap + ' (minimal 8 karakter):');
    if (newPwd === null) return;
    if (newPwd.trim().length < 8) { JDIH.Utils.showToast('Kata sandi minimal 8 karakter.', 'warning'); return; }
    await submitUserAction('update_user', { user_id: u.user_id, new_password: newPwd.trim() }, null);
  }

  function downloadUsersCsvTemplate() {
    const csv = [
      'username_nip;nama_lengkap;jabatan;klaster_unit;role;level_akses;password;flag_verifikator_sdm;flag_brankas_statis;flag_editor_data_dasar;flag_keuangan_anggaran;berlaku_sd',
      '198501012010011001;dr. Budi Santoso;Dokter Ahli Madya;Klaster 3 - Usia Dewasa dan Lansia;KARYAWAN;TERBATAS;Puskesmas#2026;TIDAK;TIDAK;TIDAK;TIDAK;',
      '199005122015032002;Siti Aminah, S.KM;Bendahara BLUD;Klaster 1 - Manajemen;KARYAWAN;TERBATAS;Puskesmas#2026;TIDAK;TIDAK;TIDAK;YA;',
      'surveyor.akred;Tim Surveyor Akreditasi;Surveyor LAFKESPRI;Eksternal;SURVEYOR;TERBATAS;Surveyor#2026;TIDAK;TIDAK;TIDAK;TIDAK;2026-12-31',
      'tamu.demo;Tamu Kaji Banding;Puskesmas Mitra;Eksternal;TAMU;BIASA;TamuDemo#2026;TIDAK;TIDAK;TIDAK;TIDAK;2026-12-31'
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'Template_Impor_Pegawai_v44.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }

  function openImportUsersCsvModal() {
    const U = JDIH.Utils;
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.csv,text/csv';
    inp.addEventListener('change', async function () {
      const f = inp.files && inp.files[0];
      if (!f) return;
      try {
        const parsed = parseCsvObjects(await f.text());
        const rows = parsed.rows.map(function (raw) {
          const o = {};
          Object.keys(raw).forEach(function (k) { o[k.toLowerCase()] = raw[k]; });
          return {
            username_nip: o.username_nip || o.nip || o.username || '',
            nama_lengkap: o.nama_lengkap || o.nama || '',
            jabatan: o.jabatan || '',
            klaster_unit: o.klaster_unit || o.unit || '',
            role: (o.role || 'KARYAWAN').toUpperCase(),
            level_akses: (o.level_akses || 'TERBATAS').toUpperCase(),
            password: o.password || 'Puskesmas#2026',
            flag_verifikator_sdm: (o.flag_verifikator_sdm || 'TIDAK').toUpperCase() === 'YA' ? 'YA' : 'TIDAK',
            flag_brankas_statis: (o.flag_brankas_statis || 'TIDAK').toUpperCase() === 'YA' ? 'YA' : 'TIDAK',
            flag_editor_data_dasar: (o.flag_editor_data_dasar || 'TIDAK').toUpperCase() === 'YA' ? 'YA' : 'TIDAK',
            flag_keuangan_anggaran: (o.flag_keuangan_anggaran || 'TIDAK').toUpperCase() === 'YA' ? 'YA' : 'TIDAK',
            berlaku_sd: (o.berlaku_sd || '').trim()
          };
        }).filter(function (r) { return r.username_nip && r.nama_lengkap; });
        if (!rows.length) throw new Error('Tidak ada baris valid dengan username_nip & nama_lengkap.');
        if (!confirm('Impor massal ' + rows.length + ' akun dari "' + f.name + '"?')) return;
        U.setLoading(true, 'Mengimpor ' + rows.length + ' akun pengguna...');
        const res = await JDIH.API.call('bulk_import_users', { users: rows, default_password: 'Puskesmas#2026' }, { timeoutMs: 90000 });
        U.showToast('Impor selesai! Ditambahkan: ' + (res.created_count || 0) + ', Duplikat: ' + (res.skipped_duplicates || 0), 'success');
        await loadUsers();
      } catch (err) { U.showToast('Gagal impor CSV: ' + err.message, 'error'); } finally { U.setLoading(false); }
    });
    inp.click();
  }

  /* ==========================================================================
   * 2. STRUKTUR ORGANISASI, REFERENSI MASTER & LOG AUDIT
   * ========================================================================== */
  async function loadOrgTab(selectedOrgId) {
    const box = document.getElementById('superOrgContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">⏳ Memuat struktur organisasi...</div>';
    try {
      const listRes = await JDIH.API.call('list_org_structures', {});
      state.orgStructures = listRes.structures || [];
      const curOrgId = selectedOrgId || state.activeOrgId || (JDIH.State.activeOrgStructure && JDIH.State.activeOrgStructure.org_structure_id) || (state.orgStructures[0] && state.orgStructures[0].org_structure_id) || 'ORG_ILP_2023';
      state.activeOrgId = curOrgId;
      const detail = await JDIH.API.call('get_org_structure_admin', { org_structure_id: curOrgId });
      state.orgDetail = detail;
      const units = detail.units || [];
      const level1 = units.filter(function (u) { return Number(u.level) === 1; });

      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🏛️ Struktur Organisasi Aktif</h4>',
        '  <select id="orgStructPicker" class="select" style="width:auto;min-width:260px;">' + state.orgStructures.map(function (s) {
          return '<option value="' + U.escapeHtml(s.org_structure_id) + '"' + (s.org_structure_id === curOrgId ? ' selected' : '') + '>' + U.escapeHtml(s.nama_struktur + ' (' + s.org_structure_id + ')') + '</option>';
        }).join('') + '</select></div>',
        '  <div class="card-body"><form id="superOrgForm" class="form-grid-3">',
        '    <input type="hidden" id="orgEditId" value="">',
        '    <div class="form-group"><label class="form-label">Induk Unit</label><select id="orgParentId" class="select"><option value="">-- (Tingkat 1: ' + U.escapeHtml(detail.label_level_1 || 'Klaster') + ') --</option>' + level1.map(function (p) { return '<option value="' + U.escapeHtml(p.unit_id) + '">' + U.escapeHtml(p.nama_unit) + '</option>'; }).join('') + '</select></div>',
        '    <div class="form-group"><label class="form-label">Nama Unit / Sub-Unit *</label><input type="text" id="orgNama" class="input" required></div>',
        '    <div class="form-group"><label class="form-label">Kode &amp; Urutan</label><div style="display:flex;gap:6px;"><input type="text" id="orgKode" class="input" style="width:95px;"><input type="number" id="orgUrut" class="input" style="width:70px;" value="10"><button type="submit" class="btn btn-primary" style="flex:1;">💾 Simpan</button></div></div>',
        '  </form></div>',
        '</div>',
        '<div class="card"><div class="card-body"><div class="table-wrap"><table class="data-table">',
        '  <thead><tr><th>Level</th><th>Kode</th><th>Nama Unit / Sub-Unit</th><th>Induk</th><th>Aktif</th><th>Aksi</th></tr></thead>',
        '  <tbody>' + (units.length ? units.map(function (u) {
          const parentObj = units.find(function (p) { return p.unit_id === u.parent_id; });
          const isL1 = Number(u.level) === 1;
          return '<tr><td><span class="badge ' + (isL1 ? 'badge-akred' : 'badge-draf') + '">Level ' + u.level + '</span></td><td><code>' + U.escapeHtml(u.kode_unit || '-') + '</code></td><td>' + (isL1 ? '<strong>' + U.escapeHtml(u.nama_unit) + '</strong>' : '↳ ' + U.escapeHtml(u.nama_unit)) + '</td><td>' + U.escapeHtml(parentObj ? parentObj.nama_unit : '-') + '</td><td>' + U.escapeHtml(u.aktif || 'YA') + '</td><td><button type="button" class="btn btn-outline btn-xs" data-org-edit="' + U.escapeHtml(u.unit_id) + '">✏️</button> <button type="button" class="btn btn-danger btn-xs" data-org-del="' + U.escapeHtml(u.unit_id) + '">🗑️</button></td></tr>';
        }).join('') : '<tr><td colspan="6" style="text-align:center;padding:18px;">Belum ada unit.</td></tr>') + '</tbody></table></div></div></div>'
      ].join('');

      box.querySelector('#orgStructPicker').addEventListener('change', function () { loadOrgTab(this.value); });
      box.querySelectorAll('button[data-org-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const u = units.find(function (x) { return x.unit_id === b.dataset.orgEdit; });
          if (!u) return;
          box.querySelector('#orgEditId').value = u.unit_id; box.querySelector('#orgParentId').value = u.parent_id || '';
          box.querySelector('#orgNama').value = u.nama_unit || ''; box.querySelector('#orgKode').value = u.kode_unit || ''; box.querySelector('#orgUrut').value = u.urutan || 10;
        });
      });
      box.querySelectorAll('button[data-org-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Hapus unit organisasi ini?')) return;
          U.setLoading(true, 'Menghapus unit...');
          try { await JDIH.API.call('delete_org_unit', { org_structure_id: curOrgId, unit_id: b.dataset.orgDel }); JDIH.API.clearAllBrowserCaches(); await loadOrgTab(curOrgId); }
          catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });
      box.querySelector('#superOrgForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        const pid = box.querySelector('#orgParentId').value;
        U.setLoading(true, 'Menyimpan unit...');
        try {
          await JDIH.API.call('upsert_org_unit', { org_structure_id: curOrgId, unit_id: box.querySelector('#orgEditId').value, parent_id: pid, level: pid ? 2 : 1, kode_unit: box.querySelector('#orgKode').value.trim(), nama_unit: box.querySelector('#orgNama').value.trim(), urutan: Number(box.querySelector('#orgUrut').value || 10), aktif: 'YA' });
          JDIH.API.clearAllBrowserCaches(); U.showToast('Unit disimpan!', 'success'); await loadOrgTab(curOrgId);
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) { box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>'; }
  }

  async function loadReferensi() {
    const box = document.getElementById('superRefContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">⏳ Memuat Referensi Master...</div>';
    try {
      const res = await JDIH.API.call('list_referensi', {});
      state.referensi = res.items || [];
      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🏷️ Tambah / Edit Referensi Master &amp; Tautan Ekosistem</h4></div>',
        '  <div class="card-body"><form id="superRefForm" class="form-grid-3">',
        '    <div class="form-group"><label class="form-label">Kategori *</label><select id="refKat" class="select"><option value="JENIS_DOKUMEN">JENIS_DOKUMEN</option><option value="RUANGAN_DISTRIBUSI">RUANGAN_DISTRIBUSI</option><option value="ECOSYSTEM_APP">ECOSYSTEM_APP</option><option value="KODE_UNIT_SURAT">KODE_UNIT_SURAT</option></select></div>',
        '    <div class="form-group"><label class="form-label">Kode Unik *</label><input type="text" id="refKode" class="input" required></div>',
        '    <div class="form-group"><label class="form-label">Nilai / Label *</label><input type="text" id="refVal" class="input" required></div>',
        '    <div class="form-group" style="grid-column:span 2;"><label class="form-label">Keterangan / URL</label><input type="text" id="refKet" class="input"></div>',
        '    <div class="form-group" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-primary" style="width:100%;">💾 Simpan Referensi</button></div>',
        '  </form></div>',
        '</div>',
        '<div class="card"><div class="card-body"><div class="table-wrap"><table class="data-table">',
        '  <thead><tr><th>Kategori</th><th>Kode</th><th>Nilai</th><th>Keterangan / URL</th><th>Aktif</th><th>Aksi</th></tr></thead>',
        '  <tbody>' + state.referensi.map(function (r, idx) {
          const isAct = String(r.aktif || 'YA').toUpperCase() === 'YA';
          return '<tr><td><code>' + U.escapeHtml(r.kategori) + '</code></td><td><code>' + U.escapeHtml(r.kode) + '</code></td><td><strong>' + U.escapeHtml(r.nilai) + '</strong></td><td style="font-size:12px;">' + U.escapeHtml(r.keterangan || '-') + '</td><td><span class="badge ' + (isAct ? 'badge-aktif' : 'badge-inaktif') + '">' + (isAct ? 'YA' : 'TIDAK') + '</span></td><td><button type="button" class="btn btn-outline btn-xs" data-ref-edit="' + idx + '">✏️</button> <button type="button" class="btn btn-warning btn-xs" data-ref-tog="' + idx + '">' + (isAct ? 'Nonaktifkan' : 'Aktifkan') + '</button></td></tr>';
        }).join('') + '</tbody></table></div></div></div>'
      ].join('');

      box.querySelectorAll('button[data-ref-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const r = state.referensi[Number(b.dataset.refEdit)]; if (!r) return;
          box.querySelector('#refKat').value = r.kategori; box.querySelector('#refKode').value = r.kode; box.querySelector('#refVal').value = r.nilai; box.querySelector('#refKet').value = r.keterangan || '';
        });
      });
      box.querySelectorAll('button[data-ref-tog]').forEach(function (b) {
        b.addEventListener('click', async function () {
          const r = state.referensi[Number(b.dataset.refTog)]; if (!r) return;
          U.setLoading(true, 'Memperbarui referensi...');
          try { await JDIH.API.call('upsert_referensi', { kategori: r.kategori, kode: r.kode, nilai: r.nilai, keterangan: r.keterangan || '', aktif: String(r.aktif || 'YA').toUpperCase() === 'YA' ? 'TIDAK' : 'YA', urutan: r.urutan }); JDIH.API.clearAllBrowserCaches(); await loadReferensi(); }
          catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });
      box.querySelector('#superRefForm').addEventListener('submit', async function (e) {
        e.preventDefault(); U.setLoading(true, 'Menyimpan referensi...');
        try { await JDIH.API.call('upsert_referensi', { kategori: box.querySelector('#refKat').value, kode: box.querySelector('#refKode').value.trim(), nilai: box.querySelector('#refVal').value.trim(), keterangan: box.querySelector('#refKet').value.trim(), aktif: 'YA' }); JDIH.API.clearAllBrowserCaches(); U.showToast('Referensi disimpan!', 'success'); await loadReferensi(); }
        catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) { box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>'; }
  }

  async function loadAudit(scope) {
    const box = document.getElementById('superAuditContainer');
    if (!box) return;
    const U = JDIH.Utils;
    if (scope) state.auditScope = scope;
    box.innerHTML = '<div class="empty-state">⏳ Memuat log audit sistem...</div>';
    try {
      const res = await JDIH.API.call('get_audit_logs', { scope: state.auditScope, tahun: JDIH.State.activeYear || new Date().getFullYear(), limit: 200 });
      state.auditLogs = res.logs || [];
      const isGlobal = state.auditScope === 'global';
      box.innerHTML = [
        '<div class="card"><div class="card-header"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;"><h4 class="card-title">📜 Log Audit Sistem (' + state.auditLogs.length + ')</h4>',
        '<button type="button" class="btn btn-xs ' + (isGlobal ? 'btn-primary' : 'btn-outline') + '" id="btnAuditGlobal">🌐 Audit Global</button>',
        '<button type="button" class="btn btn-xs ' + (!isGlobal ? 'btn-primary' : 'btn-outline') + '" id="btnAuditDoc">📄 Audit Dokumen ' + (JDIH.State.activeYear || '') + '</button></div>',
        '<input type="text" id="auditSearch" class="input" style="width:230px;" placeholder="Cari pelaku, aksi, target..."></div>',
        '<div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Waktu</th><th>Pelaku &amp; Role</th><th>Aksi</th><th>Target</th><th>Detail</th></tr></thead><tbody id="superAuditTbody"></tbody></table></div></div></div>'
      ].join('');

      function paintAudit() {
        const q = (box.querySelector('#auditSearch')?.value || '').trim().toLowerCase();
        const list = state.auditLogs.filter(function (a) { return !q || [a.timestamp, a.nama_user, a.role, a.aksi, a.target, a.doc_id, a.nomor_dokumen, a.detail, a.ringkasan_detail].join(' ').toLowerCase().indexOf(q) !== -1; });
        box.querySelector('#superAuditTbody').innerHTML = list.length ? list.map(function (a) {
          return '<tr><td style="white-space:nowrap;font-size:12px;">' + U.escapeHtml(String(a.timestamp || '-').slice(0, 19).replace('T', ' ')) + '</td><td><strong>' + U.escapeHtml(a.nama_user || '-') + '</strong><div class="form-hint">' + U.escapeHtml(a.role || '') + '</div></td><td><code>' + U.escapeHtml(a.aksi || '-') + '</code></td><td><code>' + U.escapeHtml(isGlobal ? (a.target || '-') : (a.nomor_dokumen || a.doc_id || '-')) + '</code></td><td style="font-size:12.5px;">' + U.escapeHtml(isGlobal ? (a.detail || '-') : (a.ringkasan_detail || '-')) + '</td></tr>';
        }).join('') : '<tr><td colspan="5" style="text-align:center;padding:18px;">Tidak ada entri audit.</td></tr>';
      }
      paintAudit();
      box.querySelector('#auditSearch').addEventListener('input', paintAudit);
      box.querySelector('#btnAuditGlobal').addEventListener('click', function () { loadAudit('global'); });
      box.querySelector('#btnAuditDoc').addEventListener('click', function () { loadAudit('doc'); });
    } catch (err) { box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>'; }
  }

  /* ==========================================================================
   * 3. PENGATURAN, ROLLOVER KOP, KLASIFIKASI & PUSAT 13 CSV SMARTTOOLS (v4.6.4)
   * ========================================================================== */
  function downloadKlasifikasiCsvTemplate() {
    const csv = [
      'kode;parent_kode;level;uraian;kategori_urusan;keterangan_puskesmas',
      '000;;1;UMUM;FASILITATIF;Ketatausahaan, BMD, Kearsipan, Perencanaan & Ortala',
      '400.7.10.2;400.7.10;4;Pengukuran Indikator Mutu (INM, IMPP, IMPEL);SUBSTANTIF;Profil indikator, validasi & analisis PDSA'
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'Template_Klasifikasi_Surat_5Digit.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }

  async function loadSettings() {
    const box = document.getElementById('adminSettingsContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">⏳ Memuat kesehatan sistem, Pusat Rollover &amp; 13 Slot SmartTools v4.6.4...</div>';

    try {
      const [h, kopRes, klasRes, stRes] = await Promise.all([
        JDIH.API.call('get_system_health', { tahun: JDIH.State.activeYear }),
        JDIH.API.call('list_kop_versions', {}).catch(function () { return { active: null, versions: [] }; }),
        JDIH.API.call('get_public_klasifikasi_surat', {}).catch(function () { return { version: null, all_versions: [], total: 0 }; }),
        JDIH.API.call('list_smarttools_registry', {}).catch(function () { return { total_active: 0, tools: [] }; })
      ]);

      state.health = h; state.kopBundle = kopRes; state.klasBundle = klasRes; state.stRegistry = stRes;
      state.parsedKlasCsvRows = []; state.queuedSmartToolsFiles = [];

      const n = h.notification_settings || {};
      const dq = h.drive_quota || { used_gb: 0, limit_gb: 15, percent_used: 0 };
      const shards = h.drive_shards || [];
      const yrInfo = h.server_year_info || null;
      const ak = (kopRes && kopRes.active) || {};
      const kopVersions = (kopRes && kopRes.versions) || [];
      const klasVer = (klasRes && klasRes.version) || {};
      const klasVersions = (klasRes && klasRes.all_versions) || [];
      const stTools = (stRes && stRes.tools) || [];
      const stBySlot = {};
      stTools.forEach(function (t) { stBySlot[Number(t.slot_no)] = t; });

      const yearGuardBanner = (yrInfo && yrInfo.need_year_rollover)
        ? '<div class="detect-status detect-dup" style="margin-bottom:14px;">📅 <strong>Peringatan Awal Tahun Server (' + yrInfo.server_year + '):</strong> Database tahun ' + yrInfo.server_year + ' belum dibuat. Default pengaman aktif: <strong>' + yrInfo.resolved_default_year + '</strong>.</div>'
        : (yrInfo ? '<div class="detect-status detect-ok" style="margin-bottom:14px;">📅 <strong>Tahun Berjalan Server:</strong> ' + yrInfo.server_year + ' (aktif default: <strong>' + yrInfo.resolved_default_year + '</strong>).</div>' : '');

      box.innerHTML = [
        yearGuardBanner,
        '<div class="stats-row">',
        '  <div class="stat-card stat-blue"><div class="stat-num">v' + U.escapeHtml(h.app_version || '4.6.4') + '</div><div class="stat-lbl">Versi Sistem Aktif</div></div>',
        '  <div class="stat-card ' + (dq.critical ? 'stat-red' : (dq.warning ? 'stat-amber' : 'stat-green')) + '"><div class="stat-num">' + dq.used_gb + ' / ' + dq.limit_gb + ' GB</div><div class="stat-lbl">Kuota Drive (' + dq.percent_used + '%)</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + U.escapeHtml(ak.kode_instansi_surat || '430.9.3.15') + '</div><div class="stat-lbl">Kode Surat Aktif</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + Number(klasRes.total || 0).toLocaleString('id-ID') + '</div><div class="stat-lbl">Kode Klasifikasi Surat</div></div>',
        '  <div class="stat-card ' + ((stRes.total_active || 0) >= 13 ? 'stat-green' : 'stat-amber') + '"><div class="stat-num">' + (stRes.total_active || 0) + ' / 13</div><div class="stat-lbl">CSV SmartTools Aktif</div></div>',
        '</div>',

        /* KARTU 1: PUSAT ROLLOVER KOP SURAT */
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><div><h4 class="card-title">🔄 Pusat Rollover Kop Surat, Alamat, Email/Web, Kode Instansi &amp; Pimpinan</h4><div class="form-hint">Digunakan otomatis oleh JDIH &amp; 5 Subfolder Generator. NIP Pimpinan terlindung di Snapshot Privat (UU PDP).</div></div><span class="badge badge-aktif">' + U.escapeHtml(ak.versi_id || 'KOP_V1') + '</span></div>',
        '  <div class="card-body"><form id="superKopForm">',
        '    <div class="form-grid-3">',
        '      <div class="form-group"><label class="form-label">Pemerintah Daerah</label><input type="text" id="kopPemda" class="input" value="' + U.escapeHtml(ak.pemerintah_daerah || 'PEMERINTAH KABUPATEN BONDOWOSO') + '"></div>',
        '      <div class="form-group"><label class="form-label">Dinas Induk</label><input type="text" id="kopDinas" class="input" value="' + U.escapeHtml(ak.dinas_induk || 'DINAS KESEHATAN') + '"></div>',
        '      <div class="form-group"><label class="form-label">Nama Puskesmas *</label><input type="text" id="kopNamaPkm" class="input" required value="' + U.escapeHtml(ak.nama_puskesmas || 'UPTD PUSKESMAS JAMBESARI') + '"></div>',
        '    </div>',
        '    <div class="form-grid-3">',
        '      <div class="form-group" style="grid-column:span 2;"><label class="form-label">Alamat Kantor Lengkap</label><input type="text" id="kopAlamat" class="input" value="' + U.escapeHtml(ak.alamat_kantor || '') + '"></div>',
        '      <div class="form-group"><label class="form-label">Kecamatan / Kode Pos</label><div style="display:flex;gap:6px;"><input type="text" id="kopKec" class="input" value="' + U.escapeHtml(ak.kecamatan_kab || '') + '"><input type="text" id="kopPos" class="input" style="width:90px;" value="' + U.escapeHtml(ak.kode_pos || '68263') + '"></div></div>',
        '    </div>',
        '    <div class="form-grid-3">',
        '      <div class="form-group"><label class="form-label">Email Resmi</label><input type="email" id="kopEmail" class="input" value="' + U.escapeHtml(ak.email_resmi || '') + '"></div>',
        '      <div class="form-group"><label class="form-label">Website Resmi</label><input type="text" id="kopWeb" class="input" value="' + U.escapeHtml(ak.website_resmi || '') + '"></div>',
        '      <div class="form-group"><label class="form-label">Telepon / WA</label><input type="text" id="kopTelp" class="input" value="' + U.escapeHtml(ak.telepon || '') + '"></div>',
        '    </div>',
        '    <div class="form-grid-3">',
        '      <div class="form-group"><label class="form-label">Kode Instansi Surat *</label><input type="text" id="kopKodeSurat" class="input" required value="' + U.escapeHtml(ak.kode_instansi_surat || '430.9.3.15') + '"></div>',
        '      <div class="form-group"><label class="form-label">Pola Nomor Surat</label><input type="text" id="kopFormatNo" class="input" value="' + U.escapeHtml(ak.format_nomor_default || '{KODE_KLAS}/{NO_URUT}/{KODE_INSTANSI}/{TAHUN}') + '"></div>',
        '      <div class="form-group"><label class="form-label">Berlaku Mulai</label><input type="date" id="kopMulai" class="input" value="' + U.escapeHtml(String(ak.berlaku_mulai || new Date().toISOString().slice(0, 10)).slice(0, 10)) + '"></div>',
        '    </div>',
        '    <div class="form-grid-3">',
        '      <div class="form-group"><label class="form-label">Jabatan Kepala</label><input type="text" id="kopKapusJab" class="input" value="' + U.escapeHtml(ak.kepala_jabatan || 'Kepala UPTD Puskesmas Jambesari') + '"></div>',
        '      <div class="form-group"><label class="form-label">Nama Kepala + Gelar</label><input type="text" id="kopKapusNama" class="input" value="' + U.escapeHtml(ak.kepala_nama || '') + '"></div>',
        '      <div class="form-group"><label class="form-label">NIP Kepala</label><input type="text" id="kopKapusNip" class="input" value="' + U.escapeHtml(ak.kepala_nip || '') + '"></div>',
        '    </div>',
        '    <div class="form-grid-3">',
        '      <div class="form-group"><label class="form-label">Pangkat / Golongan Kepala</label><input type="text" id="kopKapusPangkat" class="input" value="' + U.escapeHtml(ak.kepala_pangkat || '') + '"></div>',
        '      <div class="form-group"><label class="form-label">Nama Kasubag TU</label><input type="text" id="kopKtuNama" class="input" value="' + U.escapeHtml(ak.kasubag_tu_nama || '') + '"></div>',
        '      <div class="form-group"><label class="form-label">NIP Kasubag TU</label><input type="text" id="kopKtuNip" class="input" value="' + U.escapeHtml(ak.kasubag_tu_nip || '') + '"></div>',
        '    </div>',
        '    <div class="form-group"><label class="form-label">Catatan Perubahan / Rollover</label><input type="text" id="kopCatatan" class="input"></div>',
        '    <div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-outline" id="btnKopEditCurrent">💾 Perbarui Versi Aktif</button><button type="submit" class="btn btn-primary">🔄 Rollover ke Versi Baru</button></div>',
        '  </form>' + (kopVersions.length ? '<div class="table-wrap" style="margin-top:10px;"><table class="data-table"><thead><tr><th>Versi</th><th>Status</th><th>Berlaku</th><th>Kode Surat</th><th>Kepala</th></tr></thead><tbody>' + kopVersions.map(function (v) { return '<tr><td><code>' + U.escapeHtml(v.versi_id) + '</code></td><td><span class="badge ' + (v.status === 'AKTIF' ? 'badge-aktif' : 'badge-inaktif') + '">' + U.escapeHtml(v.status) + '</span></td><td style="font-size:12px;">' + U.escapeHtml(v.berlaku_mulai || '-') + '</td><td><code>' + U.escapeHtml(v.kode_instansi_surat || '-') + '</code></td><td>' + U.escapeHtml(v.kepala_nama || '-') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') + '</div>',
        '</div>',

        /* KARTU 2: PUSAT 13 FILE CSV SMARTTOOLS (v4.6.4 — TERMASUK SLOT #13 MATRIKS DOKUMEN) */
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">🧩 Pusat 13 File CSV SmartTools (Relasional ILP × Akreditasi + Matriks Dokumen SDCA/PDCA)</h4>',
        '    <div class="form-hint">Pilih 1 atau seluruh <strong>13 file CSV sekaligus</strong> (<code>00-master-relasional.csv</code> s.d. <code>13-matriks-terpadu-akreditasi-ilp-sdca-pdca.csv</code>). Slot #1–#13 terdeteksi otomatis &amp; dipublikasikan ke Edge Cache Lapis 2 (~426 KB).</div></div>',
        '    <span class="badge ' + ((stRes.total_active || 0) >= 13 ? 'badge-aktif' : 'badge-warning') + '">' + (stRes.total_active || 0) + ' / 13 Slot Terisi</span>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="padding:12px 14px;background:#f0fdf4;border:1.5px dashed #16a34a;border-radius:10px;margin-bottom:12px;">',
        '      <div class="form-grid-2" style="align-items:end;">',
        '        <div class="form-group" style="margin-bottom:0;"><label class="form-label">Pilih 1 s.d. 13 File CSV SmartTools Sekaligus *</label><input type="file" id="stMultiFileInp" class="input" accept=".csv,text/csv" multiple></div>',
        '        <div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-primary" id="btnStUploadBatch">📤 Unggah Terpilih &amp; Publikasikan L2</button><button type="button" class="btn btn-outline btn-sm" id="btnStCheckEdge">🔌 Uji Endpoint L2</button></div>',
        '      </div>',
        '      <div class="form-hint" id="stBatchPreview" style="margin-top:8px;">Belum ada file dipilih. Slot #13 menerima file <code>13-matriks-terpadu-akreditasi-ilp-sdca-pdca.csv</code> maupun <code>matriks_terpadu_akreditasi_puskesmas_ilp_sdca_pdca.csv</code>.</div>',
        '    </div>',
        '    <div class="table-wrap"><table class="data-table">',
        '      <thead><tr><th style="width:65px;">Slot</th><th>File Baku &amp; Judul Modul</th><th>Kategori</th><th style="width:90px;">Baris</th><th>Status &amp; Terakhir Diperbarui</th><th style="width:85px;">Aksi</th></tr></thead>',
        '      <tbody>',
        SMARTTOOLS_SLOTS.map(function (s) {
          const cur = stBySlot[s.slot];
          return '<tr><td><code>#' + String(s.slot).padStart(2, '0') + '</code></td>' +
            '<td><strong>' + U.escapeHtml(s.title) + '</strong><div class="form-hint"><code>' + U.escapeHtml(cur ? cur.nama_file : s.file) + '</code></div></td>' +
            '<td><span class="badge ' + (s.slot === 13 ? 'badge-warning' : 'badge-draf') + '">' + U.escapeHtml(s.kb) + '</span></td>' +
            '<td><strong>' + (cur ? Number(cur.jumlah_baris || 0) : 0) + '</strong></td>' +
            '<td>' + (cur ? '<span class="badge badge-aktif">AKTIF</span><div class="form-hint">' + U.escapeHtml(String(cur.updated_at || '').slice(0, 16).replace('T', ' ')) + '</div>' : '<span class="badge badge-inaktif">Belum Diunggah</span>') + '</td>' +
            '<td>' + (cur ? '<button type="button" class="btn btn-danger btn-xs" data-st-del="' + U.escapeHtml(cur.tool_id) + '">🗑️</button>' : '-') + '</td></tr>';
        }).join(''),
        '      </tbody></table></div>',
        '  </div>',
        '</div>',

        /* KARTU 3: PUSAT ROLLOVER & LENGKAPI KLASIFIKASI SURAT */
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><div><h4 class="card-title">📑 Pusat Rollover &amp; Pemutakhiran Klasifikasi Nomor Surat (Siap 5.000+ Kode)</h4><div class="form-hint">Aktif: <strong>' + U.escapeHtml(klasVer.nomor_peraturan || 'Permendagri No. 83 Tahun 2022') + '</strong> (' + Number(klasRes.total || 0).toLocaleString('id-ID') + ' kode).</div></div>',
        '  <div style="display:flex;gap:6px;"><a href="./klasifikasi-surat.html" target="_blank" class="btn btn-outline btn-xs">🌐 Halaman Publik</a><button type="button" class="btn btn-outline btn-xs" id="btnDlKlasTpl">📄 Template CSV</button></div></div>',
        '  <div class="card-body"><form id="superKlasRolloverForm">',
        '    <div class="form-grid-3">',
        '      <div class="form-group"><label class="form-label">Mode Pembaruan *</label><select id="krUpdateMode" class="select"><option value="UPDATE_ACTIVE" selected>✏️ Lengkapi / Timpa Versi Aktif</option><option value="ROLLOVER_NEW">🔄 Rollover Peraturan Baru</option></select></div>',
        '      <div class="form-group"><label class="form-label">Nomor Peraturan *</label><input type="text" id="krNomor" class="input" required value="' + U.escapeHtml(klasVer.nomor_peraturan || 'Permendagri No. 83 Tahun 2022') + '"></div>',
        '      <div class="form-group"><label class="form-label">Tahun &amp; Berlaku Mulai</label><div style="display:flex;gap:6px;"><input type="number" id="krTahun" class="input" style="width:92px;" required value="' + Number(klasVer.tahun_peraturan || 2022) + '"><input type="date" id="krMulai" class="input" value="' + new Date().toISOString().slice(0, 10) + '"></div></div>',
        '    </div>',
        '    <div class="form-grid-2">',
        '      <div class="form-group"><label class="form-label">File CSV Klasifikasi (s.d. 5.000+ baris) *</label><input type="file" id="krCsvFile" class="input" accept=".csv,text/csv"><div class="form-hint" id="krCsvStatus">Kolom wajib: kode, uraian.</div></div>',
        '      <div class="form-group"><label class="form-label">Catatan Pembaruan</label><input type="text" id="krCatatan" class="input"></div>',
        '    </div>',
        '    <button type="submit" class="btn btn-primary">📤 Unggah CSV Klasifikasi &amp; Publikasikan L2</button>',
        '  </form>' + (klasVersions.length ? '<div class="table-wrap" style="margin-top:10px;"><table class="data-table"><thead><tr><th>Versi ID</th><th>Peraturan</th><th>Jumlah Kode</th><th>Status</th></tr></thead><tbody>' + klasVersions.map(function (v) { return '<tr><td><code>' + U.escapeHtml(v.versi_id) + '</code></td><td><strong>' + U.escapeHtml(v.nomor_peraturan || v.nama_peraturan) + '</strong></td><td>' + Number(v.jumlah_kode || 0).toLocaleString('id-ID') + '</td><td><span class="badge ' + (v.status === 'AKTIF' ? 'badge-aktif' : 'badge-inaktif') + '">' + U.escapeHtml(v.status) + '</span></td></tr>'; }).join('') + '</tbody></table></div>' : '') + '</div>',
        '</div>',

        /* KARTU 4: NOTIFIKASI & SNAPSHOT 4 LAPIS */
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🔔 Notifikasi Otomatis &amp; Sinkronisasi 7 Snapshot JSON (v4.6.4)</h4></div>',
        '  <div class="card-body"><form id="superNotifForm">',
        '    <div class="form-grid-3">',
        '      <div class="form-group"><label class="form-label">Status Notifikasi</label><select id="nfAktif" class="select"><option value="YA"' + (n.notif_aktif === 'YA' ? ' selected' : '') + '>YA</option><option value="TIDAK"' + (n.notif_aktif !== 'YA' ? ' selected' : '') + '>TIDAK</option></select></div>',
        '      <div class="form-group"><label class="form-label">Ambang H-N Hari</label><input type="number" id="nfHari" class="input" min="1" value="' + Number(n.hari_sebelum || 30) + '"></div>',
        '      <div class="form-group"><label class="form-label">Email PJ</label><input type="text" id="nfEmail" class="input" value="' + U.escapeHtml(n.email_pj || '') + '"></div>',
        '    </div>',
        '    <div class="form-grid-2">',
        '      <div class="form-group"><label class="form-label">Telegram Bot Token</label><input type="text" id="nfTgTok" class="input" value="' + U.escapeHtml(n.telegram_bot_token || '') + '"></div>',
        '      <div class="form-group"><label class="form-label">Telegram Chat ID</label><input type="text" id="nfTgChat" class="input" value="' + U.escapeHtml(n.telegram_chat_id || '') + '"></div>',
        '    </div>',
        '    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">',
        '      <button type="submit" class="btn btn-primary">💾 Simpan Notifikasi</button>',
        '      <button type="button" class="btn btn-accent" id="btnTestNotif">📨 Uji Kirim Notifikasi</button>',
        '      <button type="button" class="btn btn-outline" id="btnClearServerCache">🧹 Bersihkan Cache</button>',
        '      <button type="button" class="btn btn-outline" id="btnRebuildSnapshotsV43">⚡ Bangun Ulang 7 Snapshot</button>',
        '    </div>',
        '  </form></div>',
        '</div>',

        /* KARTU 5: MULTI-DRIVE STORAGE SHARDS */
        '<div class="card">',
        '  <div class="card-header"><div><h4 class="card-title">💾 Multi-Drive Storage Shards (' + shards.length + ')</h4><div class="form-hint">Email Sistem: <code>' + U.escapeHtml(h.system_email || '-') + '</code></div></div></div>',
        '  <div class="card-body">',
        '    <form id="superShardForm" class="form-grid-3" style="margin-bottom:12px;">',
        '      <div class="form-group"><label class="form-label">Kode Shard *</label><input type="text" id="shKode" class="input" required placeholder="DRIVE_2"></div>',
        '      <div class="form-group"><label class="form-label">Nama Penyimpanan *</label><input type="text" id="shNama" class="input" required></div>',
        '      <div class="form-group"><label class="form-label">URL / Folder ID *</label><div style="display:flex;gap:5px;"><input type="text" id="shFolder" class="input" required><button type="submit" class="btn btn-primary btn-sm">💾 Simpan</button></div></div>',
        '    </form>',
        '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Kode</th><th>Nama</th><th>Folder ID</th><th>Aktif</th><th>Tes</th></tr></thead><tbody>' + shards.map(function (sh) { return '<tr><td><code>' + U.escapeHtml(sh.kode) + '</code></td><td><strong>' + U.escapeHtml(sh.nama) + '</strong></td><td><code>' + U.escapeHtml(sh.folder_id || '-') + '</code></td><td>' + U.escapeHtml(sh.aktif || 'YA') + '</td><td><button type="button" class="btn btn-outline btn-xs" data-test-shard="' + U.escapeHtml(sh.folder_id || '') + '">🔌 Tes</button></td></tr>'; }).join('') + '</tbody></table></div>',
        '  </div>',
        '</div>'
      ].join('');

      /* ---- HANDLERS KARTU 1: KOP SURAT ---- */
      async function saveKop(mode) {
        const payload = {
          mode: mode,
          pemerintah_daerah: box.querySelector('#kopPemda').value.trim(),
          dinas_induk: box.querySelector('#kopDinas').value.trim(),
          nama_puskesmas: box.querySelector('#kopNamaPkm').value.trim(),
          alamat_kantor: box.querySelector('#kopAlamat').value.trim(),
          kecamatan_kab: box.querySelector('#kopKec').value.trim(),
          kode_pos: box.querySelector('#kopPos').value.trim(),
          email_resmi: box.querySelector('#kopEmail').value.trim(),
          website_resmi: box.querySelector('#kopWeb').value.trim(),
          telepon: box.querySelector('#kopTelp').value.trim(),
          kode_instansi_surat: box.querySelector('#kopKodeSurat').value.trim(),
          format_nomor_default: box.querySelector('#kopFormatNo').value.trim(),
          berlaku_mulai: box.querySelector('#kopMulai').value.trim(),
          kepala_jabatan: box.querySelector('#kopKapusJab').value.trim(),
          kepala_nama: box.querySelector('#kopKapusNama').value.trim(),
          kepala_nip: box.querySelector('#kopKapusNip').value.trim(),
          kepala_pangkat: box.querySelector('#kopKapusPangkat').value.trim(),
          kasubag_tu_nama: box.querySelector('#kopKtuNama').value.trim(),
          kasubag_tu_nip: box.querySelector('#kopKtuNip').value.trim(),
          catatan_rollover: box.querySelector('#kopCatatan').value.trim()
        };
        if (mode === 'ROLLOVER' && !confirm('Buat versi baru Kop Surat & arsipkan versi aktif saat ini?')) return;
        U.setLoading(true, 'Menyimpan Kop Surat & Snapshot L2...');
        try { const out = await JDIH.API.call('rollover_kop_instansi', payload); JDIH.API.clearAllBrowserCaches(); U.showToast('Kop Surat tersimpan (' + out.versi_id + ')!', 'success'); await loadSettings(); }
        catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      }
      box.querySelector('#btnKopEditCurrent').addEventListener('click', function () { saveKop('EDIT_CURRENT'); });
      box.querySelector('#superKopForm').addEventListener('submit', function (e) { e.preventDefault(); saveKop('ROLLOVER'); });

      /* ---- HANDLERS KARTU 2: 13 CSV SMARTTOOLS ---- */
      box.querySelector('#stMultiFileInp').addEventListener('change', async function () {
        const files = Array.from(this.files || []);
        const prev = box.querySelector('#stBatchPreview');
        state.queuedSmartToolsFiles = [];
        if (!files.length) { prev.textContent = 'Belum ada file dipilih.'; return; }

        const matched = [];
        const unmatched = [];
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          const meta = detectSmartToolsSlotMeta(f.name);
          const parsed = parseCsvObjects(await f.text());
          if (!parsed.rows.length) { unmatched.push(f.name + ' (kosong)'); continue; }
          if (meta) {
            matched.push({ file: f, meta: meta, headers: parsed.headers, rows: parsed.rows });
          } else {
            unmatched.push(f.name + ' (nama file tidak cocok pola 13 SmartTools)');
          }
        }
        matched.sort(function (a, b) { return a.meta.slot - b.meta.slot; });
        state.queuedSmartToolsFiles = matched;

        prev.innerHTML = (matched.length
          ? '<strong style="color:#15803d;">✅ Terdeteksi ' + matched.length + ' file siap unggah:</strong> ' + matched.map(function (m) { return '<code>#' + String(m.meta.slot).padStart(2, '0') + ' ' + U.escapeHtml(m.file.name) + ' (' + m.rows.length + ' brs, ' + m.headers.length + ' kol)</code>'; }).join(' ')
          : '<strong style="color:#b91c1c;">⛔ Belum ada file yang cocok pola 13 SmartTools.</strong>') +
          (unmatched.length ? '<div style="color:#b45309;margin-top:4px;">⚠️ Dilewati: ' + U.escapeHtml(unmatched.join(', ')) + '</div>' : '');
      });

      box.querySelector('#btnStUploadBatch').addEventListener('click', async function () {
        const queue = state.queuedSmartToolsFiles || [];
        if (!queue.length) { U.showToast('Pilih minimal 1 file CSV SmartTools terlebih dahulu.', 'warning'); return; }
        if (!confirm('Unggah ' + queue.length + ' file CSV SmartTools dan kompilasi public_smarttools_index.json ke Lapis 2?')) return;
        try {
          let totalRows = 0;
          for (let i = 0; i < queue.length; i++) {
            const q = queue[i];
            U.setLoading(true, 'Mengunggah SmartTools ' + (i + 1) + ' / ' + queue.length + ': ' + q.file.name + ' (' + q.rows.length + ' baris)...');
            await JDIH.API.call('upsert_smarttools_csv', {
              slot_no: q.meta.slot,
              tool_id: q.meta.id,
              nama_file: q.file.name,
              judul_tool: q.meta.title,
              kategori: q.meta.kat,
              klaster_bab: q.meta.kb,
              headers: q.headers,
              rows: q.rows
            }, { timeoutMs: 90000 });
            totalRows += q.rows.length;
          }
          JDIH.API.clearAllBrowserCaches();
          try { localStorage.removeItem('PKM_SMARTTOOLS_L2_V46'); } catch (e) {}
          if (JDIH.Ecosystem && JDIH.Ecosystem.purgeWorkerEdgeCacheSilent) JDIH.Ecosystem.purgeWorkerEdgeCacheSilent('', 'all');
          U.showToast('🎉 Berhasil mengunggah ' + queue.length + ' file SmartTools (' + totalRows + ' baris) & menerbitkan Lapis 2!', 'success');
          await loadSettings();
        } catch (err) {
          U.showToast('Gagal mengunggah SmartTools: ' + err.message, 'error');
        } finally { U.setLoading(false); }
      });

      box.querySelector('#btnStCheckEdge').addEventListener('click', async function () {
        const w = String((JDIH.CONFIG && JDIH.CONFIG.AI_WORKER_URL) || '').trim().replace(/\/+$/, '');
        if (!w) { U.showToast('AI_WORKER_URL belum diatur.', 'warning'); return; }
        U.setLoading(true, 'Menguji endpoint /public-smarttools-index...');
        try {
          const t0 = performance.now();
          const r = await fetch(w + '/public-smarttools-index?fresh=1');
          const j = await r.json();
          const ms = Math.round(performance.now() - t0);
          if (!r.ok || !j.ok || !j.data) throw new Error((j && j.message) || ('HTTP ' + r.status));
          U.showToast('✅ Edge OK (' + ms + ' ms | ' + (j.source || 'edge') + '): ' + j.data.total_modules + ' modul, ' + j.data.total_rows + ' baris!', 'success');
        } catch (err) { U.showToast('⛔ ' + err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelectorAll('button[data-st-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Hapus slot SmartTools ' + b.dataset.stDel + '?')) return;
          U.setLoading(true, 'Menghapus slot SmartTools...');
          try { await JDIH.API.call('delete_smarttools_slot', { tool_id: b.dataset.stDel }); JDIH.API.clearAllBrowserCaches(); try { localStorage.removeItem('PKM_SMARTTOOLS_L2_V46'); } catch (e) {} U.showToast('Slot dihapus.', 'success'); await loadSettings(); }
          catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });

      /* ---- HANDLERS KARTU 3: KLASIFIKASI SURAT CHUNKED ---- */
      box.querySelector('#btnDlKlasTpl').addEventListener('click', downloadKlasifikasiCsvTemplate);
      box.querySelector('#krCsvFile').addEventListener('change', async function () {
        const f = this.files && this.files[0];
        const st = box.querySelector('#krCsvStatus');
        state.parsedKlasCsvRows = [];
        if (!f) { st.textContent = 'Belum ada file dipilih.'; return; }
        try {
          const p = parseCsvObjects(await f.text());
          const rows = p.rows.map(function (raw) {
            const o = {}; Object.keys(raw).forEach(function (k) { o[k.toLowerCase()] = raw[k]; });
            const kode = String(o.kode || o.kode_klasifikasi || o.code || '').trim();
            const uraian = String(o.uraian || o.nama || o.judul || '').trim();
            if (!kode || !uraian) return null;
            return { kode: kode, parent_kode: o.parent_kode || o.induk || '', level: Number(o.level || 0) || Math.min(5, kode.split('.').length), uraian: uraian, kategori_urusan: (o.kategori_urusan || o.kategori || '').toUpperCase(), keterangan_puskesmas: o.keterangan_puskesmas || o.keterangan || '' };
          }).filter(Boolean);
          if (!rows.length) throw new Error('Tidak ditemukan kolom kode & uraian valid.');
          state.parsedKlasCsvRows = rows;
          st.innerHTML = '<strong style="color:#15803d;">✅ Siap diunggah: ' + rows.length.toLocaleString('id-ID') + ' kode.</strong>';
        } catch (err) { st.innerHTML = '<strong style="color:#b91c1c;">⛔ ' + U.escapeHtml(err.message) + '</strong>'; }
      });

      box.querySelector('#superKlasRolloverForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        const rows = state.parsedKlasCsvRows || [];
        if (!rows.length) { U.showToast('Pilih file CSV klasifikasi terlebih dahulu.', 'warning'); return; }
        const updateMode = box.querySelector('#krUpdateMode').value || 'UPDATE_ACTIVE';
        const nomorPer = box.querySelector('#krNomor').value.trim();
        const tahunPer = Number(box.querySelector('#krTahun').value || new Date().getFullYear());
        const berlakuMulai = box.querySelector('#krMulai').value.trim();
        const catatan = box.querySelector('#krCatatan').value.trim();
        if (!confirm('Unggah ' + rows.length.toLocaleString('id-ID') + ' kode untuk "' + nomorPer + '"?')) return;
        const CHUNK = 800;
        try {
          if (rows.length <= CHUNK) {
            U.setLoading(true, 'Mengunggah ' + rows.length + ' kode klasifikasi...');
            await JDIH.API.call('rollover_klasifikasi_surat', { chunk_mode: 'SINGLE', update_mode: updateMode, nomor_peraturan: nomorPer, tahun_peraturan: tahunPer, berlaku_mulai: berlakuMulai, catatan: catatan, items: rows }, { timeoutMs: 90000 });
          } else {
            const totB = Math.ceil(rows.length / CHUNK);
            U.setLoading(true, 'Batch 1/' + totB + '...');
            const sRes = await JDIH.API.call('rollover_klasifikasi_surat', { chunk_mode: 'START', update_mode: updateMode, nomor_peraturan: nomorPer, tahun_peraturan: tahunPer, berlaku_mulai: berlakuMulai, catatan: catatan, items: rows.slice(0, CHUNK) }, { timeoutMs: 90000 });
            for (let b = 1; b < totB; b++) {
              U.setLoading(true, 'Batch ' + (b + 1) + '/' + totB + '...');
              await JDIH.API.call('rollover_klasifikasi_surat', { chunk_mode: 'APPEND', versi_id: sRes.versi_id, items: rows.slice(b * CHUNK, (b + 1) * CHUNK) }, { timeoutMs: 90000 });
            }
            U.setLoading(true, 'Finalisasi Snapshot L2...');
            await JDIH.API.call('rollover_klasifikasi_surat', { chunk_mode: 'FINISH', versi_id: sRes.versi_id }, { timeoutMs: 90000 });
          }
          JDIH.API.clearAllBrowserCaches();
          try { localStorage.removeItem('PKM_KLAS_SURAT_L2_V46'); } catch (e) {}
          U.showToast('Klasifikasi surat diperbarui!', 'success');
          await loadSettings();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      /* ---- HANDLERS KARTU 4 & 5: NOTIFIKASI, SNAPSHOT & SHARDS ---- */
      box.querySelector('#superNotifForm').addEventListener('submit', async function (e) {
        e.preventDefault(); U.setLoading(true, 'Menyimpan notifikasi...');
        try { await JDIH.API.call('save_notification_settings', { notif_aktif: box.querySelector('#nfAktif').value, hari_sebelum: Number(box.querySelector('#nfHari').value || 30), email_pj: box.querySelector('#nfEmail').value.trim(), telegram_bot_token: box.querySelector('#nfTgTok').value.trim(), telegram_chat_id: box.querySelector('#nfTgChat').value.trim() }); U.showToast('Notifikasi disimpan!', 'success'); }
        catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
      box.querySelector('#btnTestNotif').addEventListener('click', async function () {
        U.setLoading(true, 'Mengirim uji notifikasi...');
        try { const r = await JDIH.API.call('test_expiry_notification', { tahun: JDIH.State.activeYear }); U.showToast(r.sent ? 'Uji notifikasi terkirim!' : 'Belum terkirim (cek email/Telegram).', r.sent ? 'success' : 'warning'); }
        catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
      box.querySelector('#btnClearServerCache').addEventListener('click', async function () {
        U.setLoading(true, 'Membersihkan cache...');
        try { await JDIH.API.call('clear_cache', {}); JDIH.API.clearAllBrowserCaches(); try { localStorage.removeItem('PKM_SMARTTOOLS_L2_V46'); localStorage.removeItem('PKM_KLAS_SURAT_L2_V46'); } catch (e) {} if (JDIH.Ecosystem && JDIH.Ecosystem.purgeWorkerEdgeCacheSilent) JDIH.Ecosystem.purgeWorkerEdgeCacheSilent(JDIH.State.activeYear, 'all'); U.showToast('Cache dibersihkan!', 'success'); }
        catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
      box.querySelector('#btnRebuildSnapshotsV43').addEventListener('click', async function () {
        U.setLoading(true, 'Membangun ulang 7 Snapshot JSON v4.6.4...');
        try { const w = String((JDIH.CONFIG && JDIH.CONFIG.AI_WORKER_URL) || '').trim().replace(/\/+$/, ''); const out = await JDIH.API.call('rebuild_snapshots', { worker_url: w }, { timeoutMs: 90000 }); JDIH.API.clearAllBrowserCaches(); U.showToast('7 Snapshot selesai dalam ' + (out.elapsed_ms || 0) + ' ms!', 'success'); await loadSettings(); }
        catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
      box.querySelector('#superShardForm').addEventListener('submit', async function (e) {
        e.preventDefault(); U.setLoading(true, 'Menyimpan Drive Shard...');
        try { await JDIH.API.call('save_drive_shard', { kode: box.querySelector('#shKode').value.trim(), nama: box.querySelector('#shNama').value.trim(), folder_id: box.querySelector('#shFolder').value.trim(), aktif: 'YA' }); U.showToast('Drive Shard disimpan!', 'success'); await loadSettings(); }
        catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
      box.querySelectorAll('button[data-test-shard]').forEach(function (b) {
        b.addEventListener('click', async function () {
          U.setLoading(true, 'Menguji koneksi Drive...');
          try { const r = await JDIH.API.call('test_drive_shard', { folder_id: b.dataset.testShard }); U.showToast(r.message || 'Sukses!', r.accessible && r.writable ? 'success' : 'warning'); }
          catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  JDIH.AdminSuper = {
    loadUsers: loadUsers,
    loadOrgTab: loadOrgTab,
    loadReferensi: loadReferensi,
    loadAudit: loadAudit,
    loadSettings: loadSettings
  };
})(window);
