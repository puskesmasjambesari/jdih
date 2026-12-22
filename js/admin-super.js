/**
 * ============================================================================
 * FILE: js/admin-super.js (Versi Utuh v4.6.11 — Pusat Rollover Tahun & Standar + Meja Surveior Drive LPA
 *       Akreditasi Selalu Tampil dengan Pengaman 4 Lapis + 13 Slot SmartTools)
 *   1. Manajemen Pengguna: 5 Role x 4 Flag Granular + berlaku_sd + Asset Clearance
 *   2. Struktur Organisasi: list_org_structures, get_org_structure_admin, CRUD
 *   3. Referensi Master: list_referensi, upsert_referensi
 *   4. Audit Log: get_audit_logs (Global & Dokumen per Tahun)
 *   5. Pusat Rollover Tahun Database & Standar Akreditasi (Selalu Tampil + 4 Lapis Pengaman):
 *      - Lapis 1: Hanya SUPER_ADMIN murni (Surveyor Read-Only)
 *      - Lapis 2: Gembok Eksekusi terkunci default (auto-lock 3 menit)
 *      - Lapis 3: Wajib Pratinjau/Simulasi Dampak (Dry-Run) sebelum eksekusi
 *      - Lapis 4: Modal Konfirmasi Frasa Wajib + Alasan Audit Log
 *      - Tersedia di Tab Pengaturan sekaligus ekspor loadYearsTab/loadYears & loadStandardsTab/loadStandards
 *   6. Pengaturan & Pusat Rollover lainnya (Kop Surat, 13 CSV SmartTools,
 *      Klasifikasi Surat Chunked, Notifikasi/7 Snapshot & Multi-Drive Shards)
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
    queuedSmartToolsFiles: [],
    yearsList: [],
    standardsList: [],
    crosswalkEntries: [],
    parsedStdCsvRows: [],
    yearRolloverPreview: null,
    rolloverUnlocked: false,
    rolloverUnlockTimer: null
  };

  function isSurveyorReadMode() {
    return Boolean(JDIH.Auth && JDIH.Auth.isSurveyor && JDIH.Auth.isSurveyor());
  }

  function isStrictSuperAdminMode() {
    if (JDIH.Auth && typeof JDIH.Auth.isStrictSuperAdmin === 'function') {
      return JDIH.Auth.isStrictSuperAdmin();
    }
    const u = JDIH.Auth && typeof JDIH.Auth.getUser === 'function' ? JDIH.Auth.getUser() : null;
    return Boolean(u && String(u.role || '').toUpperCase() === 'SUPER_ADMIN');
  }

  async function callFirstAction(actionNames, payload, opts) {
    let lastErr = null;
    for (let i = 0; i < actionNames.length; i++) {
      try {
        return await JDIH.API.call(actionNames[i], payload || {}, opts);
      } catch (err) {
        lastErr = err;
        const msg = String((err && err.message) || '');
        if (!/unknown action|tidak dikenali|tidak ditemukan|invalid action/i.test(msg)) {
          throw err;
        }
      }
    }
    throw lastErr || new Error('Aksi backend belum tersedia.');
  }

  function openRolloverGuardModal(cfg) {
    const U = JDIH.Utils;
    let modal = document.getElementById('superRolloverGuardModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'superRolloverGuardModal';
      modal.className = 'modal-backdrop';
      modal.style.zIndex = '2600';
      document.body.appendChild(modal);
    }

    const phrase = String(cfg.confirmPhrase || 'KONFIRMASI-ROLLOVER').toUpperCase();
    modal.innerHTML = [
      '<div class="modal-box">',
      '  <div class="modal-header" style="background:linear-gradient(135deg,#7f1d1d,#991b1b);color:#ffffff;">',
      '    <h3 style="margin:0;color:#ffffff;">🛡️ Pengaman Berlapis — ' + U.escapeHtml(cfg.title || 'Konfirmasi Rollover') + '</h3>',
      '    <button type="button" class="modal-close" id="rgClose" style="color:#ffffff;">&times;</button>',
      '  </div>',
      '  <form id="rgForm"><div class="modal-body">',
      '    <div class="detect-status detect-dup" style="margin-bottom:10px;">' + (cfg.summaryHtml || 'Tindakan ini akan membuat atau mengubah versi aktif pada database pusat.') + '</div>',
      '    <div class="form-group">',
      '      <label class="form-label">1. Alasan / Dasar Resmi Rollover * (Min. 10 karakter — tercatat di Audit Log)</label>',
      '      <textarea id="rgReason" class="textarea" rows="2" required minlength="10" placeholder="Misal: SK Kepala Puskesmas / Penetapan KMK Standar Akreditasi baru / Pergantian Tahun Anggaran..."></textarea>',
      '    </div>',
      '    <div class="form-group">',
      '      <label class="form-label">2. Ketik Frasa Konfirmasi Persis: <code style="color:#b91c1c;font-weight:800;">' + U.escapeHtml(phrase) + '</code></label>',
      '      <input type="text" id="rgPhrase" class="input" required autocomplete="off" placeholder="' + U.escapeHtml(phrase) + '">',
      '    </div>',
      '    <label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;background:#fffbeb;border:1px solid #fcd34d;padding:8px 10px;border-radius:8px;cursor:pointer;">',
      '      <input type="checkbox" id="rgAgree" required style="margin-top:2px;">',
      '      <span>Saya selaku <strong>SUPER ADMIN</strong> memahami dampak perubahan ini terhadap arsip tahunan/standar akreditasi dan bertanggung jawab atas eksekusi rollover.</span>',
      '    </label>',
      '  </div>',
      '  <div class="modal-footer">',
      '    <button type="button" class="btn btn-outline" id="rgCancel">Batal</button>',
      '    <button type="submit" class="btn btn-danger" id="rgSubmit" disabled>🔒 Eksekusi Rollover</button>',
      '  </div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#rgClose').addEventListener('click', closeFn);
    modal.querySelector('#rgCancel').addEventListener('click', closeFn);

    const inpReason = modal.querySelector('#rgReason');
    const inpPhrase = modal.querySelector('#rgPhrase');
    const chkAgree = modal.querySelector('#rgAgree');
    const btnSub = modal.querySelector('#rgSubmit');

    function validateGuard() {
      const okReason = inpReason.value.trim().length >= 10;
      const okPhrase = inpPhrase.value.trim().toUpperCase() === phrase;
      const okAgree = chkAgree.checked;
      btnSub.disabled = !(okReason && okPhrase && okAgree);
      btnSub.textContent = btnSub.disabled ? '🔒 Eksekusi Rollover' : '🚀 Ya, Jalankan Rollover Sekarang';
    }

    inpReason.addEventListener('input', validateGuard);
    inpPhrase.addEventListener('input', validateGuard);
    chkAgree.addEventListener('change', validateGuard);

    modal.querySelector('#rgForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (btnSub.disabled) return;
      const reason = inpReason.value.trim();
      closeFn();
      if (typeof cfg.onConfirm === 'function') {
        await cfg.onConfirm(reason);
      }
    });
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
   * 3. PUSAT ROLLOVER TAHUN DATABASE & STANDAR AKREDITASI (SELALU TAMPIL + 4 LAPIS PENGAMAN)
   *    Dipasang di Tab Pengaturan sekaligus tersedia di tab khusus Years & Standards
   * ========================================================================== */

  function downloadStandardCsvTemplate() {
    const csv = [
      'bab;standar;kriteria;ep_kode;uraian_ep;kode_rdows',
      'Bab I;1.1;1.1.1;1.1.1.a;Ditetapkan visi, misi, tujuan dan tata nilai Puskesmas;R, D, W',
      'Bab V;5.1;5.1.1;5.1.1.a;Ditetapkan tim mutu Puskesmas dan program peningkatan mutu;R, D, W'
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'Template_Standar_Akreditasi_Baru.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }

  async function fetchYearsAndStandardsData() {
    const [yrRes, stdRes, orgRes, cwRes] = await Promise.all([
      callFirstAction(['list_years', 'list_year_databases'], {}).catch(function () { return { years: [] }; }),
      callFirstAction(['list_standards', 'list_accreditation_standards'], {}).catch(function () { return { standards: [] }; }),
      JDIH.API.call('list_org_structures', {}).catch(function () { return { structures: [] }; }),
      callFirstAction(['list_crosswalk', 'list_crosswalk_entries'], {}).catch(function () { return { entries: [], items: [] }; })
    ]);

    let years = (yrRes && (yrRes.years || yrRes.items)) || [];
    if (!years.length && JDIH.State && Array.isArray(JDIH.State.availableYears)) {
      years = JDIH.State.availableYears.map(function (y) {
        return typeof y === 'object' ? y : { tahun: Number(y), status: 'AKTIF' };
      });
    }
    state.yearsList = years;
    state.standardsList = (stdRes && (stdRes.standards || stdRes.items)) || [];
    state.orgStructures = (orgRes && (orgRes.structures || orgRes.items)) || state.orgStructures || [];
    state.crosswalkEntries = (cwRes && (cwRes.entries || cwRes.items)) || [];
    return { years: state.yearsList, standards: state.standardsList, orgs: state.orgStructures, crosswalks: state.crosswalkEntries };
  }

  function renderRolloverCenterInto(targetEl, options) {
    if (!targetEl) return;
    const U = JDIH.Utils;
    const opts = options || {};
    const showYears = opts.showYears !== false;
    const showStandards = opts.showStandards !== false;
    const canExec = isStrictSuperAdminMode();
    const isUnlocked = Boolean(canExec && state.rolloverUnlocked);

    const years = state.yearsList || [];
    const stds = state.standardsList || [];
    const orgs = state.orgStructures || [];
    const cws = state.crosswalkEntries || [];

    const activeYearNum = Number((JDIH.State && JDIH.State.activeYear) || new Date().getFullYear());
    const maxYearNum = years.reduce(function (mx, y) { return Math.max(mx, Number(y.tahun || 0)); }, activeYearNum);
    const defaultTargetYear = maxYearNum + 1;

    const lockBannerHtml = canExec
      ? [
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;border-radius:10px;margin-bottom:12px;border:1.5px solid ' + (isUnlocked ? '#dc2626' : '#0284c7') + ';background:' + (isUnlocked ? '#fef2f2' : '#f0f9ff') + ';">',
          '  <div style="font-size:12.5px;line-height:1.45;color:' + (isUnlocked ? '#991b1b' : '#0c4a6e') + ';">',
          (isUnlocked
            ? '🔓 <strong>PENGAMAN ROLLOVER TERBUKA (SEMENTARA — AUTO-KUNCI 3 MENIT):</strong> Tombol simulasi &amp; eksekusi aktif. Setiap eksekusi tetap mewajibkan <strong>Simulasi Dry-Run + Frasa Konfirmasi + Alasan Audit Log</strong>.'
            : '🔒 <strong>MODE AMAN (TERKUNCI DEFAULT):</strong> Pusat Rollover Tahun &amp; Standar Akreditasi selalu tampil sepanjang tahun untuk pemantauan, namun seluruh tombol eksekusi dikunci agar tidak tertekan tidak sengaja.'),
          '  </div>',
          '  <label style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;padding:6px 10px;border-radius:8px;background:#ffffff;border:1px solid #cbd5e1;">',
          '    <input type="checkbox" class="js-rollover-unlock-toggle"' + (isUnlocked ? ' checked' : '') + '>',
          '    <span>' + (isUnlocked ? '🔒 Kunci Kembali' : '🔓 Buka Kunci Rollover') + '</span>',
          '  </label>',
          '</div>'
        ].join('')
      : '<div class="detect-status detect-ok" style="margin-bottom:12px;">👁️ <strong>Mode Baca (Read-Only):</strong> Hanya <strong>SUPER ADMIN</strong> yang dapat membuka kunci dan mengeksekusi Rollover Tahun maupun Standar Akreditasi.</div>';

    const yearsCardHtml = showYears
      ? [
          '<div class="card" style="margin-bottom:14px;border:1.5px solid #93c5fd;">',
          '  <div class="card-header">',
          '    <div><h4 class="card-title">📅 Pusat Rollover Tahun Database JDIH (Replikasi Tanpa Duplikasi File Drive)</h4>',
          '    <div class="form-hint">Tersedia sepanjang tahun (tidak menunggu pergantian tahun). Wajib jalankan <strong>Simulasi Pratinjau</strong> terlebih dahulu sebelum mengeksekusi.</div></div>',
          '    <span class="badge badge-akred">' + years.length + ' Tahun Terdaftar</span>',
          '  </div>',
          '  <div class="card-body">',
          '    <div class="table-wrap" style="margin-bottom:12px;"><table class="data-table">',
          '      <thead><tr><th>Tahun</th><th>Standar Akreditasi</th><th>Struktur Organisasi</th><th>Status &amp; Kunci Arsip</th><th style="width:150px;">Aksi Kunci</th></tr></thead>',
          '      <tbody>',
          (years.length ? years.map(function (y) {
            const locked = String(y.is_locked || y.kunci_arsip || 'TIDAK').toUpperCase() === 'YA' || String(y.status || '').toUpperCase() === 'TERKUNCI';
            return '<tr><td><strong>' + U.escapeHtml(y.tahun) + '</strong>' + (Number(y.tahun) === activeYearNum ? ' <span class="badge badge-aktif">Aktif</span>' : '') + '</td>' +
              '<td><code>' + U.escapeHtml(y.standard_id || y.standar_id || 'KMK_165_2023') + '</code></td>' +
              '<td><code>' + U.escapeHtml(y.org_structure_id || 'ORG_ILP_2023') + '</code></td>' +
              '<td>' + (locked ? '<span class="badge badge-kadaluarsa">🔒 ARSIP TERKUNCI</span>' : '<span class="badge badge-aktif">🔓 TERBUKA</span>') + '</td>' +
              '<td><button type="button" class="btn btn-outline btn-xs js-yr-lock" data-yr="' + U.escapeHtml(y.tahun) + '" data-locked="' + (locked ? '1' : '0') + '"' + (!isUnlocked ? ' disabled' : '') + '>' + (locked ? '🔓 Buka Arsip' : '🔒 Kunci Arsip') + '</button></td></tr>';
          }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">Belum ada daftar tahun terbaca dari server.</td></tr>'),
          '      </tbody></table></div>',
          '    <div style="padding:12px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;">',
          '      <div style="font-weight:800;color:var(--primary);margin-bottom:8px;">🔄 Siapkan &amp; Jalankan Rollover Tahun Baru</div>',
          '      <div class="form-grid-3">',
          '        <div class="form-group"><label class="form-label">Tahun Sumber *</label><select class="select js-yr-src">' +
                   (years.length ? years.map(function (y) { return '<option value="' + U.escapeHtml(y.tahun) + '"' + (Number(y.tahun) === activeYearNum ? ' selected' : '') + '>Tahun ' + U.escapeHtml(y.tahun) + '</option>'; }).join('') : '<option value="' + activeYearNum + '">Tahun ' + activeYearNum + '</option>') +
                 '</select></div>',
          '        <div class="form-group"><label class="form-label">Tahun Tujuan Baru *</label><input type="number" class="input js-yr-dst" min="2024" max="2045" value="' + defaultTargetYear + '"></div>',
          '        <div class="form-group"><label class="form-label">Standar Akreditasi Tujuan</label><select class="select js-yr-std">' +
                   (stds.length ? stds.map(function (s) { return '<option value="' + U.escapeHtml(s.standard_id || s.id) + '">' + U.escapeHtml((s.nama_standar || s.nama || s.standard_id) + ' (' + (s.standard_id || s.id) + ')') + '</option>'; }).join('') : '<option value="KMK_165_2023">KMK 165/2023 (Standar Aktif)</option>') +
                 '</select></div>',
          '      </div>',
          '      <div class="form-grid-2">',
          '        <div class="form-group"><label class="form-label">Struktur Organisasi Tujuan</label><select class="select js-yr-org">' +
                   (orgs.length ? orgs.map(function (o) { return '<option value="' + U.escapeHtml(o.org_structure_id) + '">' + U.escapeHtml(o.nama_struktur + ' (' + o.org_structure_id + ')') + '</option>'; }).join('') : '<option value="ORG_ILP_2023">ORG_ILP_2023 (ILP 5 Klaster)</option>') +
                 '</select></div>',
          '        <div class="form-group" style="display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap;padding-bottom:6px;">',
          '          <label style="display:inline-flex;gap:6px;font-size:12.5px;cursor:pointer;"><input type="checkbox" class="js-yr-copy-docs" checked><span>Replikasi Dokumen Aktif (Reference Guard)</span></label>',
          '          <label style="display:inline-flex;gap:6px;font-size:12.5px;cursor:pointer;"><input type="checkbox" class="js-yr-lock-src"><span>Kunci Tahun Sumber</span></label>',
          '        </div>',
          '      </div>',
          '      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">',
          '        <button type="button" class="btn btn-outline btn-sm js-btn-yr-preview"' + (!isUnlocked ? ' disabled' : '') + '>🔍 1. Simulasi / Pratinjau Dampak Rollover</button>',
          '        <button type="button" class="btn btn-danger btn-sm js-btn-yr-exec" disabled>🚀 2. Eksekusi Rollover Tahun (Wajib Simulasi Dulu)</button>',
          '      </div>',
          '      <div class="js-yr-preview-box" style="margin-top:10px;"></div>',
          '    </div>',
          '  </div>',
          '</div>'
        ].join('')
      : '';

    const stdsCardHtml = showStandards
      ? [
          '<div class="card" style="margin-bottom:14px;border:1.5px solid #86efac;">',
          '  <div class="card-header">',
          '    <div><h4 class="card-title">🏅 Pusat Standar Akreditasi Multi-Versi, Crosswalk EP &amp; Remap Dokumen</h4>',
          '    <div class="form-hint">Kelola standar akreditasi (misal KMK 165/2023 → standar Kemenkes baru), padanan kode EP (Crosswalk), serta pemetaan ulang dokumen secara aman.</div></div>',
          '    <div style="display:flex;gap:6px;align-items:center;"><span class="badge badge-aktif">' + stds.length + ' Standar</span><button type="button" class="btn btn-outline btn-xs js-btn-std-tpl">📄 Template CSV EP</button></div>',
          '  </div>',
          '  <div class="card-body">',
          '    <div class="table-wrap" style="margin-bottom:12px;"><table class="data-table">',
          '      <thead><tr><th>ID Standar</th><th>Nama Peraturan / Standar Akreditasi</th><th>Tahun</th><th>Jumlah EP</th><th>Status</th></tr></thead>',
          '      <tbody>',
          (stds.length ? stds.map(function (s) {
            const isAct = String(s.status || 'AKTIF').toUpperCase() === 'AKTIF';
            return '<tr><td><code>' + U.escapeHtml(s.standard_id || s.id || '-') + '</code></td><td><strong>' + U.escapeHtml(s.nama_standar || s.nama || '-') + '</strong><div class="form-hint">' + U.escapeHtml(s.nomor_regulasi || s.keterangan || '') + '</div></td><td>' + U.escapeHtml(s.tahun_terbit || s.tahun || '-') + '</td><td>' + Number(s.jumlah_ep || s.total_ep || 0) + '</td><td><span class="badge ' + (isAct ? 'badge-aktif' : 'badge-inaktif') + '">' + U.escapeHtml(s.status || 'AKTIF') + '</span></td></tr>';
          }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">Standar bawaan aktif: KMK HK.01.07/MENKES/165/2023.</td></tr>'),
          '      </tbody></table></div>',

          /* Sub-Blok A: Impor Standar Akreditasi Baru */
          '    <div style="padding:12px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac;margin-bottom:12px;">',
          '      <div style="font-weight:800;color:#166534;margin-bottom:6px;">📥 A. Rollover / Impor Standar Akreditasi Baru (CSV EP)</div>',
          '      <div class="form-grid-3">',
          '        <div class="form-group"><label class="form-label">ID Standar Baru *</label><input type="text" class="input js-std-id" placeholder="Misal: KMK_2027"></div>',
          '        <div class="form-group"><label class="form-label">Nama Peraturan Standar *</label><input type="text" class="input js-std-nama" placeholder="KMK Standar Akreditasi Puskesmas 2027"></div>',
          '        <div class="form-group"><label class="form-label">Tahun Terbit</label><input type="number" class="input js-std-tahun" value="' + (new Date().getFullYear() + 1) + '"></div>',
          '      </div>',
          '      <div class="form-grid-2" style="align-items:end;">',
          '        <div class="form-group" style="margin-bottom:0;"><label class="form-label">File CSV Daftar Bab/Standar/Kriteria/EP *</label><input type="file" class="input js-std-file" accept=".csv,text/csv"><div class="form-hint js-std-file-info">Kolom: bab, standar, kriteria, ep_kode, uraian_ep, kode_rdows.</div></div>',
          '        <div><button type="button" class="btn btn-primary btn-sm js-btn-std-import"' + (!isUnlocked ? ' disabled' : '') + '>🛡️ Rollover / Impor Standar Baru</button></div>',
          '      </div>',
          '    </div>',

          /* Sub-Blok B: Crosswalk EP & Bulk Remap Dokumen */
          '    <div style="padding:12px;border-radius:10px;background:#fffbeb;border:1px solid #fcd34d;">',
          '      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">',
          '        <strong style="color:#92400e;">🔀 B. Pemetaan Crosswalk EP Antar-Standar (' + cws.length + ' Padanan) &amp; Remap Massal Dokumen</strong>',
          '      </div>',
          '      <div class="form-grid-3">',
          '        <div class="form-group"><label class="form-label">Standar Asal</label><select class="select js-cw-from-std">' +
                   (stds.length ? stds.map(function (s) { return '<option value="' + U.escapeHtml(s.standard_id || s.id) + '">' + U.escapeHtml(s.standard_id || s.id) + '</option>'; }).join('') : '<option value="KMK_165_2023">KMK_165_2023</option>') +
                 '</select></div>',
          '        <div class="form-group"><label class="form-label">EP Lama *</label><input type="text" class="input js-cw-from-ep" placeholder="Misal: 1.1.1.a"></div>',
          '        <div class="form-group"><label class="form-label">Standar Tujuan &amp; EP Baru *</label><div style="display:flex;gap:5px;"><input type="text" class="input js-cw-to-std" placeholder="ID Std Baru" style="width:45%;"><input type="text" class="input js-cw-to-ep" placeholder="EP Baru" style="flex:1;"></div></div>',
          '      </div>',
          '      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">',
          '        <button type="button" class="btn btn-outline btn-sm js-btn-cw-save"' + (!isUnlocked ? ' disabled' : '') + '>💾 Tambah Padanan Crosswalk</button>',
          '        <button type="button" class="btn btn-danger btn-sm js-btn-cw-remap"' + (!isUnlocked ? ' disabled' : '') + '>⚡ Jalankan Remap Massal Dokumen Tahun ' + activeYearNum + '</button>',
          '      </div>',
          (cws.length ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>Standar &amp; EP Lama</th><th>Standar &amp; EP Baru</th><th>Catatan</th><th style="width:70px;">Hapus</th></tr></thead><tbody>' +
            cws.slice(0, 40).map(function (c) {
              const cid = c.crosswalk_id || c.id || '';
              return '<tr><td><code>' + U.escapeHtml((c.from_standard_id || c.standar_lama || '') + ' : ' + (c.from_ep || c.ep_lama || '-')) + '</code></td><td><code>' + U.escapeHtml((c.to_standard_id || c.standar_baru || '') + ' : ' + (c.to_ep || c.ep_baru || '-')) + '</code></td><td style="font-size:12px;">' + U.escapeHtml(c.catatan || '-') + '</td><td><button type="button" class="btn btn-danger btn-xs js-cw-del" data-cwid="' + U.escapeHtml(cid) + '"' + (!isUnlocked ? ' disabled' : '') + '>🗑️</button></td></tr>';
            }).join('') + '</tbody></table></div>' : '<div class="form-hint">Belum ada entri Crosswalk EP. Tambahkan padanan di atas bila terdapat perubahan standar akreditasi dari Kemenkes.</div>'),
          '    </div>',
          '  </div>',
          '</div>'
        ].join('')
      : '';

    targetEl.innerHTML = lockBannerHtml + yearsCardHtml + stdsCardHtml;

    /* ---- HANDLER GEMBOK PENGAMAN (AUTO-LOCK 3 MENIT) ---- */
    const lockChk = targetEl.querySelector('.js-rollover-unlock-toggle');
    if (lockChk) {
      lockChk.addEventListener('change', function () {
        state.rolloverUnlocked = Boolean(this.checked && isStrictSuperAdminMode());
        clearTimeout(state.rolloverUnlockTimer);
        if (state.rolloverUnlocked) {
          state.rolloverUnlockTimer = setTimeout(function () {
            state.rolloverUnlocked = false;
            state.yearRolloverPreview = null;
            renderRolloverCenterInto(targetEl, opts);
            U.showToast('🔒 Pengaman Rollover dikunci otomatis kembali setelah 3 menit.', 'info');
          }, 180000);
        } else {
          state.yearRolloverPreview = null;
        }
        renderRolloverCenterInto(targetEl, opts);
      });
    }

    /* ---- HANDLER KUNCI ARSIP TAHUN ---- */
    targetEl.querySelectorAll('.js-yr-lock').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!state.rolloverUnlocked) return;
        const yr = Number(btn.dataset.yr);
        const curLocked = btn.dataset.locked === '1';
        openRolloverGuardModal({
          title: (curLocked ? 'Buka Kunci Arsip Tahun ' : 'Kunci Arsip Tahun ') + yr,
          confirmPhrase: (curLocked ? 'BUKA-ARSIP-' : 'KUNCI-ARSIP-') + yr,
          summaryHtml: curLocked
            ? 'Anda akan <strong>MEMBUKA KEMBALI</strong> akses edit pada database Tahun <strong>' + yr + '</strong>.'
            : 'Anda akan <strong>MENGUNCI ARSIP</strong> database Tahun <strong>' + yr + '</strong> menjadi Read-Only agar integritas historis terjaga.',
          onConfirm: async function (reason) {
            U.setLoading(true, 'Memperbarui status kunci tahun ' + yr + '...');
            try {
              await JDIH.API.call('toggle_year_lock', { tahun: yr, lock: !curLocked, alasan: reason });
              JDIH.API.clearAllBrowserCaches();
              U.showToast('Status kunci Tahun ' + yr + ' diperbarui!', 'success');
              await fetchYearsAndStandardsData();
              renderRolloverCenterInto(targetEl, opts);
            } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
          }
        });
      });
    });

    /* ---- HANDLER SIMULASI & EKSEKUSI ROLLOVER TAHUN ---- */
    const btnYrPrev = targetEl.querySelector('.js-btn-yr-preview');
    const btnYrExec = targetEl.querySelector('.js-btn-yr-exec');
    const prevBox = targetEl.querySelector('.js-yr-preview-box');

    if (btnYrPrev && btnYrExec && prevBox) {
      btnYrPrev.addEventListener('click', async function () {
        const srcYr = Number(targetEl.querySelector('.js-yr-src').value);
        const dstYr = Number(targetEl.querySelector('.js-yr-dst').value);
        const dstStd = targetEl.querySelector('.js-yr-std').value;
        const dstOrg = targetEl.querySelector('.js-yr-org').value;
        const copyDocs = targetEl.querySelector('.js-yr-copy-docs').checked;

        if (!dstYr || dstYr <= srcYr) {
          U.showToast('Tahun tujuan harus lebih besar dari tahun sumber (' + srcYr + ').', 'warning');
          return;
        }
        const alreadyExists = years.some(function (y) { return Number(y.tahun) === dstYr; });
        if (alreadyExists) {
          prevBox.innerHTML = '<div class="detect-status detect-dup">⛔ <strong>Diblokir (Anti-Duplikasi):</strong> Database Tahun <strong>' + dstYr + '</strong> sudah terdaftar. Pilih tahun tujuan yang belum ada.</div>';
          btnYrExec.disabled = true;
          return;
        }

        U.setLoading(true, 'Menjalankan simulasi dampak rollover ' + srcYr + ' → ' + dstYr + '...');
        try {
          const sim = await JDIH.API.call('preview_year_rollover', {
            source_year: srcYr,
            target_year: dstYr,
            target_standard_id: dstStd,
            target_org_structure_id: dstOrg,
            replicate_active_docs: copyDocs
          });
          state.yearRolloverPreview = { source_year: srcYr, target_year: dstYr, target_standard_id: dstStd, target_org_structure_id: dstOrg, replicate_active_docs: copyDocs, sim: sim };
          const docCnt = Number(sim.active_docs_count || sim.documents_to_copy || sim.total_aktif || 0);
          prevBox.innerHTML = '<div class="detect-status detect-ok">✅ <strong>Simulasi Siap:</strong> Rollover Tahun <strong>' + srcYr + ' → ' + dstYr + '</strong> | Standar: <code>' + U.escapeHtml(dstStd) + '</code> | Struktur: <code>' + U.escapeHtml(dstOrg) + '</code> | Dokumen aktif direplikasi (tanpa duplikasi file Drive): <strong>' + docCnt + '</strong> dokumen.</div>';
          btnYrExec.disabled = !state.rolloverUnlocked;
          btnYrExec.textContent = '🚀 2. Eksekusi Rollover Tahun ' + dstYr;
        } catch (err) {
          state.yearRolloverPreview = null;
          btnYrExec.disabled = true;
          prevBox.innerHTML = '<div class="detect-status detect-dup">⛔ Simulasi gagal: ' + U.escapeHtml(err.message) + '</div>';
        } finally { U.setLoading(false); }
      });

      btnYrExec.addEventListener('click', function () {
        const pv = state.yearRolloverPreview;
        if (!state.rolloverUnlocked || !pv) { U.showToast('Jalankan Simulasi Pratinjau terlebih dahulu.', 'warning'); return; }
        const lockSrc = targetEl.querySelector('.js-yr-lock-src').checked;
        openRolloverGuardModal({
          title: 'Eksekusi Rollover Tahun ' + pv.source_year + ' → ' + pv.target_year,
          confirmPhrase: 'ROLLOVER-' + pv.target_year,
          summaryHtml: 'Database Tahun <strong>' + pv.target_year + '</strong> akan dibuat dengan standar <code>' + U.escapeHtml(pv.target_standard_id) + '</code> dan struktur <code>' + U.escapeHtml(pv.target_org_structure_id) + '</code>' + (lockSrc ? ', serta <strong>mengunci Tahun ' + pv.source_year + '</strong>.' : '.'),
          onConfirm: async function (reason) {
            U.setLoading(true, 'Mengeksekusi Rollover Tahun ' + pv.target_year + '...');
            try {
              await JDIH.API.call('execute_year_rollover', {
                source_year: pv.source_year,
                target_year: pv.target_year,
                target_standard_id: pv.target_standard_id,
                target_org_structure_id: pv.target_org_structure_id,
                replicate_active_docs: pv.replicate_active_docs,
                lock_source_year: lockSrc,
                alasan_rollover: reason
              }, { timeoutMs: 120000 });
              state.yearRolloverPreview = null;
              state.rolloverUnlocked = false;
              JDIH.API.clearAllBrowserCaches();
              if (JDIH.Ecosystem && JDIH.Ecosystem.purgeWorkerEdgeCacheSilent) JDIH.Ecosystem.purgeWorkerEdgeCacheSilent(pv.target_year, 'all');
              U.showToast('🎉 Rollover Tahun ' + pv.target_year + ' berhasil dijalankan!', 'success');
              await fetchYearsAndStandardsData();
              renderRolloverCenterInto(targetEl, opts);
            } catch (err) { U.showToast('Gagal Rollover Tahun: ' + err.message, 'error'); } finally { U.setLoading(false); }
          }
        });
      });
    }

    /* ---- HANDLER STANDAR AKREDITASI & CROSSWALK ---- */
    const btnStdTpl = targetEl.querySelector('.js-btn-std-tpl');
    if (btnStdTpl) btnStdTpl.addEventListener('click', downloadStandardCsvTemplate);

    const stdFileInp = targetEl.querySelector('.js-std-file');
    if (stdFileInp) {
      stdFileInp.addEventListener('change', async function () {
        const f = this.files && this.files[0];
        const info = targetEl.querySelector('.js-std-file-info');
        state.parsedStdCsvRows = [];
        if (!f) { info.textContent = 'Belum ada file dipilih.'; return; }
        try {
          const p = parseCsvObjects(await f.text());
          const rows = p.rows.map(function (raw) {
            const o = {}; Object.keys(raw).forEach(function (k) { o[k.toLowerCase()] = raw[k]; });
            const ep = String(o.ep_kode || o.kode_ep || o.ep || '').trim();
            if (!ep) return null;
            return { bab: o.bab || '', standar: o.standar || '', kriteria: o.kriteria || '', ep_kode: ep, uraian_ep: o.uraian_ep || o.uraian || '', kode_rdows: o.kode_rdows || o.rdows || 'R, D, W' };
          }).filter(Boolean);
          if (!rows.length) throw new Error('Tidak ditemukan kolom ep_kode yang valid.');
          state.parsedStdCsvRows = rows;
          info.innerHTML = '<strong style="color:#15803d;">✅ Siap impor: ' + rows.length + ' Elemen Penilaian (EP).</strong>';
        } catch (err) { info.innerHTML = '<strong style="color:#b91c1c;">⛔ ' + U.escapeHtml(err.message) + '</strong>'; }
      });
    }

    const btnStdImp = targetEl.querySelector('.js-btn-std-import');
    if (btnStdImp) {
      btnStdImp.addEventListener('click', function () {
        if (!state.rolloverUnlocked) return;
        const sid = (targetEl.querySelector('.js-std-id').value || '').trim().toUpperCase().replace(/\s+/g, '_');
        const snama = (targetEl.querySelector('.js-std-nama').value || '').trim();
        const sthn = Number(targetEl.querySelector('.js-std-tahun').value || new Date().getFullYear());
        const rows = state.parsedStdCsvRows || [];
        if (!sid || !snama) { U.showToast('Isi ID Standar Baru & Nama Peraturan Standar terlebih dahulu.', 'warning'); return; }
        if (!rows.length) { U.showToast('Pilih file CSV daftar EP standar akreditasi baru terlebih dahulu.', 'warning'); return; }

        openRolloverGuardModal({
          title: 'Rollover / Impor Standar Akreditasi ' + sid,
          confirmPhrase: 'STANDAR-' + sid,
          summaryHtml: 'Standar Akreditasi baru <strong>' + U.escapeHtml(snama) + ' (<code>' + U.escapeHtml(sid) + '</code>)</strong> berisi <strong>' + rows.length + ' EP</strong> akan didaftarkan ke sistem pusat.',
          onConfirm: async function (reason) {
            U.setLoading(true, 'Mengimpor Standar Akreditasi ' + sid + '...');
            try {
              await callFirstAction(['import_standard', 'import_new_accreditation_standard', 'create_standard'], {
                standard_id: sid,
                nama_standar: snama,
                tahun_terbit: sthn,
                catatan: reason,
                items: rows,
                ep_rows: rows
              }, { timeoutMs: 90000 });
              state.parsedStdCsvRows = [];
              state.rolloverUnlocked = false;
              JDIH.API.clearAllBrowserCaches();
              U.showToast('🎉 Standar Akreditasi ' + sid + ' berhasil diimpor!', 'success');
              await fetchYearsAndStandardsData();
              renderRolloverCenterInto(targetEl, opts);
            } catch (err) { U.showToast('Gagal impor standar: ' + err.message, 'error'); } finally { U.setLoading(false); }
          }
        });
      });
    }

    const btnCwSave = targetEl.querySelector('.js-btn-cw-save');
    if (btnCwSave) {
      btnCwSave.addEventListener('click', async function () {
        if (!state.rolloverUnlocked) return;
        const fStd = targetEl.querySelector('.js-cw-from-std').value;
        const fEp = targetEl.querySelector('.js-cw-from-ep').value.trim();
        const tStd = targetEl.querySelector('.js-cw-to-std').value.trim().toUpperCase();
        const tEp = targetEl.querySelector('.js-cw-to-ep').value.trim();
        if (!fEp || !tStd || !tEp) { U.showToast('Lengkapi EP Lama, ID Standar Baru, dan EP Baru.', 'warning'); return; }
        U.setLoading(true, 'Menyimpan padanan Crosswalk EP...');
        try {
          await callFirstAction(['save_crosswalk', 'save_crosswalk_entries', 'upsert_crosswalk'], {
            entries: [{ from_standard_id: fStd, from_ep: fEp, to_standard_id: tStd, to_ep: tEp }],
            from_standard_id: fStd, from_ep: fEp, to_standard_id: tStd, to_ep: tEp
          });
          U.showToast('Padanan Crosswalk EP tersimpan!', 'success');
          await fetchYearsAndStandardsData();
          renderRolloverCenterInto(targetEl, opts);
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    }

    targetEl.querySelectorAll('.js-cw-del').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!state.rolloverUnlocked || !confirm('Hapus padanan Crosswalk EP ini?')) return;
        U.setLoading(true, 'Menghapus padanan Crosswalk...');
        try {
          await callFirstAction(['delete_crosswalk', 'delete_crosswalk_entry'], { crosswalk_id: b.dataset.cwid, id: b.dataset.cwid });
          await fetchYearsAndStandardsData();
          renderRolloverCenterInto(targetEl, opts);
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    });

    const btnRemap = targetEl.querySelector('.js-btn-cw-remap');
    if (btnRemap) {
      btnRemap.addEventListener('click', function () {
        if (!state.rolloverUnlocked) return;
        const fStd = targetEl.querySelector('.js-cw-from-std').value;
        const tStd = (targetEl.querySelector('.js-cw-to-std').value || '').trim().toUpperCase();
        if (!tStd) { U.showToast('Isi ID Standar Tujuan terlebih dahulu pada kolom Crosswalk.', 'warning'); return; }
        openRolloverGuardModal({
          title: 'Remap Massal EP Dokumen Tahun ' + activeYearNum,
          confirmPhrase: 'REMAP-' + activeYearNum,
          summaryHtml: 'Seluruh dokumen aktif pada Tahun <strong>' + activeYearNum + '</strong> akan dipetakan ulang kode EP-nya dari <code>' + U.escapeHtml(fStd) + '</code> ke <code>' + U.escapeHtml(tStd) + '</code> berdasarkan tabel Crosswalk.',
          onConfirm: async function (reason) {
            U.setLoading(true, 'Menjalankan Remap Massal EP Akreditasi...');
            try {
              const out = await JDIH.API.call('bulk_remap_akreditasi', {
                tahun: activeYearNum,
                from_standard_id: fStd,
                to_standard_id: tStd,
                alasan: reason
              }, { timeoutMs: 120000 });
              state.rolloverUnlocked = false;
              JDIH.API.clearAllBrowserCaches();
              U.showToast('✅ Remap massal selesai! Diperbarui: ' + (out.remapped_count || out.updated_count || 0) + ' dokumen.', 'success');
              await fetchYearsAndStandardsData();
              renderRolloverCenterInto(targetEl, opts);
            } catch (err) { U.showToast('Gagal Remap Massal: ' + err.message, 'error'); } finally { U.setLoading(false); }
          }
        });
      });
    }
  }

  async function loadYearsTab() {
    const box = document.getElementById('superYearsContainer');
    if (!box) return;
    box.innerHTML = '<div class="empty-state">⏳ Memuat Manajemen Tahun &amp; Pusat Rollover Database...</div>';
    try {
      await fetchYearsAndStandardsData();
      renderRolloverCenterInto(box, { showYears: true, showStandards: false });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + JDIH.Utils.escapeHtml(err.message) + '</div>';
    }
  }

  async function loadStandardsTab() {
    const box = document.getElementById('superStandardsContainer');
    if (!box) return;
    box.innerHTML = '<div class="empty-state">⏳ Memuat Standar Akreditasi &amp; Crosswalk EP...</div>';
    try {
      await fetchYearsAndStandardsData();
      renderRolloverCenterInto(box, { showYears: false, showStandards: true });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + JDIH.Utils.escapeHtml(err.message) + '</div>';
    }
  }

  /* ==========================================================================
   * 4. PENGATURAN, ROLLOVER KOP, KLASIFIKASI & PUSAT 13 CSV SMARTTOOLS (v4.6.11)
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
    box.innerHTML = '<div class="empty-state">⏳ Memuat kesehatan sistem, Pusat Rollover &amp; 13 Slot SmartTools v4.6.11...</div>';

    try {
      const [h, kopRes, klasRes, stRes] = await Promise.all([
        JDIH.API.call('get_system_health', { tahun: JDIH.State.activeYear }),
        JDIH.API.call('list_kop_versions', {}).catch(function () { return { active: null, versions: [] }; }),
        JDIH.API.call('get_public_klasifikasi_surat', {}).catch(function () { return { version: null, all_versions: [], total: 0 }; }),
        JDIH.API.call('list_smarttools_registry', {}).catch(function () { return { total_active: 0, tools: [] }; }),
        fetchYearsAndStandardsData().catch(function () { return null; })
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
        ? '<div class="detect-status detect-dup" style="margin-bottom:14px;">📅 <strong>Peringatan Awal Tahun Server (' + yrInfo.server_year + '):</strong> Database tahun ' + yrInfo.server_year + ' belum dibuat. Default pengaman aktif: <strong>' + yrInfo.resolved_default_year + '</strong>. Gunakan Pusat Rollover Tahun di bawah.</div>'
        : (yrInfo ? '<div class="detect-status detect-ok" style="margin-bottom:14px;">📅 <strong>Tahun Berjalan Server:</strong> ' + yrInfo.server_year + ' (aktif default: <strong>' + yrInfo.resolved_default_year + '</strong>).</div>' : '');

      box.innerHTML = [
        yearGuardBanner,
        '<div class="stats-row">',
        '  <div class="stat-card stat-blue"><div class="stat-num">v' + U.escapeHtml(h.app_version || '4.6.11') + '</div><div class="stat-lbl">Versi Sistem Aktif</div></div>',
        '  <div class="stat-card ' + (dq.critical ? 'stat-red' : (dq.warning ? 'stat-amber' : 'stat-green')) + '"><div class="stat-num">' + dq.used_gb + ' / ' + dq.limit_gb + ' GB</div><div class="stat-lbl">Kuota Drive (' + dq.percent_used + '%)</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + U.escapeHtml(ak.kode_instansi_surat || '430.9.3.15') + '</div><div class="stat-lbl">Kode Surat Aktif</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + Number(klasRes.total || 0).toLocaleString('id-ID') + '</div><div class="stat-lbl">Kode Klasifikasi Surat</div></div>',
        '  <div class="stat-card ' + ((stRes.total_active || 0) >= 13 ? 'stat-green' : 'stat-amber') + '"><div class="stat-num">' + (stRes.total_active || 0) + ' / 13</div><div class="stat-lbl">CSV SmartTools Aktif</div></div>',
        '</div>',

        /* KARTU 0: PUSAT ROLLOVER TAHUN DATABASE & STANDAR AKREDITASI (SELALU TAMPIL + PENGAMAN 4 LAPIS) */
        '<div id="settingsRolloverCenterMount"></div>',
        /* KARTU 0B: MEJA SURVEIOR & KONEKSI GOOGLE DRIVE LEMBAGA AKREDITASI (LPA) — LANGSUNG DI PENGATURAN */
        '<div id="settingsSurveyorLpaMount" style="margin-bottom:14px;"></div>',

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

        /* KARTU 2: PUSAT 13 FILE CSV SMARTTOOLS */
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
        '  <div class="card-header"><h4 class="card-title">🔔 Notifikasi Otomatis &amp; Sinkronisasi 7 Snapshot JSON (v4.6.11)</h4></div>',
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

      /* Mount Pusat Rollover Tahun & Standar Akreditasi di dalam Pengaturan */
      renderRolloverCenterInto(box.querySelector('#settingsRolloverCenterMount'), { showYears: true, showStandards: true });
      /* Mount Meja Surveior & Koneksi Google Drive LPA langsung di Pengaturan + pastikan tab atas terpasang */
      ensureSurveyorTabMounted();
      loadSurveyorLpaTab(box.querySelector('#settingsSurveyorLpaMount'));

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
        U.setLoading(true, 'Membangun ulang 7 Snapshot JSON v4.6.11...');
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


  /* ==========================================================================
   * 5. MEJA SURVEIOR & KONEKSI GOOGLE DRIVE LEMBAGA AKREDITASI (LPA) — v4.6.11
   *    Perbaikan total tombol tab "🔎 Meja Surveior (Drive LPA)":
   *    - Deteksi panel parent akurat via Lowest Common Ancestor (LCA) kontainer tab
   *    - Event capture + stopImmediatePropagation() agar tidak bentrok dgn admin.js
   *    - Pemulihan otomatis inline style saat berpindah ke tab lain
   *    - Selektor berbasis class (tanpa duplikasi ID) agar berfungsi di Tab Meja
   *      Surveior maupun di Tab Pengaturan secara bersamaan
   * ========================================================================== */

  function extractDriveFolderId(rawInput) {
    const s = String(rawInput || '').trim();
    if (!s) return '';
    const m1 = s.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
    if (m1 && m1[1]) return m1[1];
    const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    if (m2 && m2[1]) return m2[1];
    if (/^[a-zA-Z0-9_-]{10,}$/.test(s)) return s;
    return s;
  }

  function buildDriveFolderUrl(folderIdOrUrl) {
    const raw = String(folderIdOrUrl || '').trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    return 'https://' + 'drive.google.com/drive/folders/' + encodeURIComponent(raw);
  }

  function getAncestorsList(el) {
    const out = [];
    let cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      out.push(cur);
      cur = cur.parentElement;
    }
    if (document.body) out.push(document.body);
    return out;
  }

  function findTabBarAndPanelsInAdmin() {
    let allBtns = Array.from(document.querySelectorAll('button[data-tab], .tab-btn, [data-admin-tab], .admin-tabs button, .nav-tabs button'));
    allBtns = allBtns.filter(function (b) {
      return b && b.tagName === 'BUTTON' &&
        !b.closest('#adminSettingsContainer') &&
        !b.closest('#superRolloverGuardModal') &&
        !b.closest('#tab-surveyor');
    });
    if (!allBtns.length) return null;

    const refBtn = allBtns.find(function (b) {
      const dt = String(b.getAttribute('data-tab') || b.getAttribute('data-admin-tab') || b.textContent || '').toLowerCase();
      return /settings|pengaturan|users|pengguna|audit/.test(dt);
    }) || allBtns[0];
    const tabBar = refBtn.parentElement;
    if (!tabBar) return null;

    // Deteksi panelParent & refPanel secara presisi via Lowest Common Ancestor (LCA) kontainer tab yang pasti ada
    const knownIds = ['adminSettingsContainer', 'superUsersContainer', 'superOrgContainer', 'superRefContainer', 'superAuditContainer'];
    const knownEls = knownIds.map(function (id) { return document.getElementById(id); }).filter(Boolean);

    let panelParent = null;
    let refPanel = null;
    let sharedPanelClasses = [];

    if (knownEls.length >= 2) {
      const ancA = getAncestorsList(knownEls[0]);
      const ancBSet = new Set(getAncestorsList(knownEls[1]));
      for (let i = 0; i < ancA.length; i++) {
        if (ancBSet.has(ancA[i])) {
          panelParent = ancA[i];
          break;
        }
      }
      if (panelParent) {
        const directChildOf = function (el) {
          let c = el;
          while (c && c.parentElement && c.parentElement !== panelParent) c = c.parentElement;
          return (c && c.parentElement === panelParent) ? c : null;
        };
        const p0 = directChildOf(knownEls[0]);
        const p1 = directChildOf(knownEls[1]);
        refPanel = p0 || p1;
        if (p0 && p1) {
          const c0 = Array.from(p0.classList).filter(function (cl) { return cl !== 'hidden' && cl !== 'active' && cl !== 'show'; });
          sharedPanelClasses = c0.filter(function (cl) { return p1.classList.contains(cl); });
        }
      }
    }

    if (!refPanel || !panelParent) {
      const settingsBox = document.getElementById('adminSettingsContainer');
      const usersBox = document.getElementById('superUsersContainer');
      refPanel =
        (settingsBox && settingsBox.closest('[id^="tab-"], [id^="tab"], [id^="panel"], [id^="sec"], .tab-panel, .tab-pane, .tab-section, section')) ||
        (usersBox && usersBox.closest('[id^="tab-"], [id^="tab"], [id^="panel"], [id^="sec"], .tab-panel, .tab-pane, .tab-section, section')) ||
        document.querySelector('[id^="tab-"], .tab-panel, .tab-pane, .tab-section');
      panelParent = refPanel ? refPanel.parentElement : null;
    }

    if (!refPanel || !panelParent) return null;
    return { tabBar: tabBar, refBtn: refBtn, refPanel: refPanel, panelParent: panelParent, sharedPanelClasses: sharedPanelClasses };
  }

  function getSiblingTabPanels(dom, tabPanel) {
    const children = Array.from(dom.panelParent.children);
    const knownContainerIds = ['adminSettingsContainer', 'superUsersContainer', 'superOrgContainer', 'superRefContainer', 'superAuditContainer'];

    return children.filter(function (ch) {
      if (!ch || ch === tabPanel) return false;
      if (ch === dom.tabBar || ch.contains(dom.tabBar)) return false;
      const tag = String(ch.tagName || '').toUpperCase();
      if (tag === 'HEADER' || tag === 'NAV' || tag === 'FOOTER' || tag === 'SCRIPT' || tag === 'STYLE') return false;
      if (ch.id === 'govRoleHighlightBanner' || ch.id === 'ddSubmoduleNavStrip') return false;

      if (dom.sharedPanelClasses && dom.sharedPanelClasses.length > 0) {
        const matchesAll = dom.sharedPanelClasses.every(function (cl) { return ch.classList.contains(cl); });
        if (matchesAll) return true;
      }
      if (knownContainerIds.some(function (id) { return ch.id === id || Boolean(ch.querySelector && ch.querySelector('#' + id)); })) {
        return true;
      }
      if (ch.classList.contains('tab-panel') || ch.classList.contains('tab-pane') || ch.classList.contains('tab-section') || ch.classList.contains('admin-panel')) {
        return true;
      }
      if (ch.hasAttribute('data-panel') || ch.hasAttribute('data-tab-panel')) {
        return true;
      }
      if (ch.tagName === dom.refPanel.tagName && /^(tab|panel|sec|pane)/i.test(String(ch.id || ''))) {
        return true;
      }
      return false;
    });
  }

  function activateSurveyorTabView(dom, tabBtn, tabPanel) {
    // 1. Update status tombol tab di tabBar
    Array.from(dom.tabBar.querySelectorAll('button')).forEach(function (b) {
      b.classList.toggle('active', b === tabBtn);
      b.setAttribute('aria-selected', b === tabBtn ? 'true' : 'false');
    });

    // 2. Sembunyikan seluruh panel tab saudara secara pasti
    const siblings = getSiblingTabPanels(dom, tabPanel);
    siblings.forEach(function (ch) {
      ch.classList.add('hidden');
      ch.classList.remove('active');
      ch.style.setProperty('display', 'none', 'important');
      ch.setAttribute('data-pkm-hidden-by-surveyor', '1');
    });

    // 3. Tampilkan panel Meja Surveior
    tabPanel.classList.remove('hidden');
    tabPanel.classList.add('active');
    tabPanel.style.setProperty('display', 'block', 'important');

    // 4. Muat konten Meja Surveior (Drive LPA)
    const inner = tabPanel.querySelector('#surveyorLpaContainer') || tabPanel;
    loadSurveyorLpaTab(inner);
  }

  function deactivateSurveyorTabView(dom, tabBtn, tabPanel) {
    if (tabBtn) {
      tabBtn.classList.remove('active');
      tabBtn.setAttribute('aria-selected', 'false');
    }
    if (tabPanel) {
      tabPanel.classList.add('hidden');
      tabPanel.classList.remove('active');
      tabPanel.style.setProperty('display', 'none', 'important');
    }
    // Kembalikan properti display panel saudara agar handler bawaan admin.js bisa menampilkannya normal
    if (dom && dom.panelParent) {
      Array.from(dom.panelParent.querySelectorAll('[data-pkm-hidden-by-surveyor="1"]')).forEach(function (ch) {
        ch.style.removeProperty('display');
        ch.removeAttribute('data-pkm-hidden-by-surveyor');
      });
    }
  }

  function ensureSurveyorTabMounted() {
    const pathLower = String(global.location.pathname || '').toLowerCase();
    if (pathLower.indexOf('admin.html') === -1) return false;
    if (JDIH.Auth && JDIH.Auth.isJdihAdmin && !JDIH.Auth.isJdihAdmin()) return false;

    const dom = findTabBarAndPanelsInAdmin();
    if (!dom) return false;

    // Cek apakah sudah ada tombol Meja Surveior di tabBar
    let tabBtn = dom.tabBar.querySelector('#tabBtnSurveyorLpa') || Array.from(dom.tabBar.querySelectorAll('button')).find(function (b) {
      const k = (String(b.getAttribute('data-tab') || '') + ' ' + String(b.id || '') + ' ' + String(b.textContent || '')).toLowerCase();
      return /surveior|surveyor/.test(k);
    });

    if (!tabBtn) {
      tabBtn = document.createElement('button');
      tabBtn.type = 'button';
      tabBtn.id = 'tabBtnSurveyorLpa';
      tabBtn.className = dom.refBtn.className.replace(/\bactive\b/g, '').replace(/\bhidden\b/g, '').trim() || 'tab-btn';
      tabBtn.setAttribute('data-pkm-custom-tab', 'surveyor');
      tabBtn.innerHTML = '🔎 Meja Surveior (Drive LPA)';
      const settingsBtn = Array.from(dom.tabBar.querySelectorAll('button')).find(function (b) {
        const dt = String(b.getAttribute('data-tab') || b.textContent || '').toLowerCase();
        return /settings|pengaturan/.test(dt);
      });
      if (settingsBtn) dom.tabBar.insertBefore(tabBtn, settingsBtn);
      else dom.tabBar.appendChild(tabBtn);
    } else {
      tabBtn.classList.remove('hidden');
      tabBtn.style.removeProperty('display');
      tabBtn.disabled = false;
      tabBtn.classList.remove('surveyor-locked-btn');
    }

    let tabPanel = document.getElementById('tab-surveyor');
    if (!tabPanel) {
      tabPanel = document.createElement(dom.refPanel.tagName.toLowerCase() === 'section' ? 'section' : 'div');
      tabPanel.id = 'tab-surveyor';
      const baseCls = dom.refPanel.className.replace(/\bactive\b/g, '').replace(/\bhidden\b/g, '').trim();
      tabPanel.className = (baseCls ? baseCls + ' ' : '') + 'hidden';
      tabPanel.style.setProperty('display', 'none', 'important');
      tabPanel.setAttribute('data-pkm-panel', 'surveyor');
      tabPanel.innerHTML = '<div id="surveyorLpaContainer"></div>';
      dom.panelParent.appendChild(tabPanel);
    } else if (!tabPanel.querySelector('#surveyorLpaContainer')) {
      const inner = document.createElement('div');
      inner.id = 'surveyorLpaContainer';
      tabPanel.appendChild(inner);
    }

    if (!tabBtn._pkmSurveyorBound) {
      // Gunakan capture phase + stopImmediatePropagation agar tidak tertimpa handler bawaan admin.js
      tabBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const freshDom = findTabBarAndPanelsInAdmin() || dom;
        activateSurveyorTabView(freshDom, tabBtn, tabPanel);
      }, true);
      tabBtn._pkmSurveyorBound = true;
    }

    if (!dom.tabBar._pkmSurveyorHideBound) {
      // Capture phase pada tabBar: jika user klik tab lain, segera rapikan tab Meja Surveior SEBELUM admin.js berjalan
      dom.tabBar.addEventListener('click', function (e) {
        const clicked = e.target && e.target.closest ? e.target.closest('button') : null;
        if (!clicked || clicked === tabBtn) return;
        const freshDom = findTabBarAndPanelsInAdmin() || dom;
        deactivateSurveyorTabView(freshDom, tabBtn, tabPanel);
      }, true);
      dom.tabBar._pkmSurveyorHideBound = true;
    }

    return true;
  }

  let surveyorMountSeq = 0;

  async function loadSurveyorLpaTab(explicitBox) {
    const box = explicitBox || document.getElementById('surveyorLpaContainer') || document.getElementById('settingsSurveyorLpaMount') || document.getElementById('surveyorContainer') || document.getElementById('ctrlSurveyorContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const activeYear = Number((JDIH.State && JDIH.State.activeYear) || new Date().getFullYear());
    const isReadOnly = isSurveyorReadMode();
    const uid = 'lpa' + (++surveyorMountSeq);

    box.innerHTML = '<div class="empty-state">⏳ Memuat Meja Surveior &amp; daftar koneksi Google Drive Lembaga Akreditasi (LPA)...</div>';

    try {
      const [pkgRes, healthRes, refRes] = await Promise.all([
        JDIH.API.call('list_surveyor_packages', { tahun: activeYear }).catch(function () { return { packages: [], items: [] }; }),
        (state.health ? Promise.resolve(state.health) : JDIH.API.call('get_system_health', { tahun: activeYear }).catch(function () { return {}; })),
        JDIH.API.call('list_referensi', {}).catch(function () { return { items: [] }; })
      ]);

      if (healthRes && healthRes.system_email) state.health = healthRes;
      const sysEmail = (healthRes && healthRes.system_email) || (state.health && state.health.system_email) || '';
      const packages = (pkgRes && (pkgRes.packages || pkgRes.items || pkgRes.data)) || [];
      const refItems = (refRes && refRes.items) || [];
      const lpaLinks = refItems.filter(function (r) {
        return String(r.kategori || '').toUpperCase() === 'LPA_DRIVE' && String(r.aktif || 'YA').toUpperCase() === 'YA';
      });

      const shareGuideHtml = sysEmail
        ? '<div class="detect-status detect-ok" style="margin-bottom:14px;">📧 <strong>Syarat Koneksi Google Drive LPA:</strong> Pastikan folder Google Drive tujuan dari Lembaga Akreditasi (LPA) sudah di-<em>Share</em> sebagai <strong>Editor</strong> ke akun sistem GAS: <code style="font-weight:800;">' + U.escapeHtml(sysEmail) + '</code> <button type="button" class="btn btn-outline btn-xs js-lpa-copy-email" style="margin-left:6px;">📋 Salin Email</button></div>'
        : '<div class="detect-status detect-ok" style="margin-bottom:14px;">📂 <strong>Koneksi Google Drive LPA:</strong> Pastikan folder Google Drive Lembaga Akreditasi tujuan telah dibagikan dengan hak akses <strong>Editor</strong> kepada akun pemilik Google Apps Script JDIH.</div>';

      const buildFormHtml = !isReadOnly
        ? [
            '<div class="card" style="margin-bottom:14px;border:1.5px solid #0284c7;">',
            '  <div class="card-header">',
            '    <div><h4 class="card-title">🔗 Hubungkan &amp; Bangun Paket Dokumen ke Google Drive Lembaga Akreditasi (LPA)</h4>',
            '    <div class="form-hint">Menyusun folder terstruktur (Bab I–V / EP / Klaster ILP) di Google Drive LPA menggunakan dokumen <strong>AKTIF non-rahasia</strong> (dokumen Rahasia/Sangat Rahasia otomatis dikecualikan sesuai UU PDP).</div></div>',
            '    <span class="badge badge-akred">Tahun ' + activeYear + '</span>',
            '  </div>',
            '  <div class="card-body"><form class="js-lpa-form">',
            '    <div class="form-grid-3">',
            '      <div class="form-group"><label class="form-label">Nama Paket / Kegiatan Survei *</label><input type="text" class="input js-lpa-pkg-nama" required placeholder="Misal: Paket Telusur Re-Akreditasi ' + activeYear + '"></div>',
            '      <div class="form-group"><label class="form-label">Lembaga Penyelenggara Akreditasi (LPA) *</label><input type="text" class="input js-lpa-nama" required list="' + uid + '_list" placeholder="LAFKESPRI / LASKESI / LAM-KPRS / LPA Lainnya"><datalist id="' + uid + '_list"><option value="LAFKESPRI"><option value="LASKESI"><option value="LAM-KPRS"><option value="LPAFKI"><option value="LPAKN"><option value="KARS / Dinkes"></datalist></div>',
            '      <div class="form-group"><label class="form-label">Tahun Database JDIH *</label><input type="number" class="input js-lpa-tahun" required value="' + activeYear + '"></div>',
            '    </div>',
            '    <div class="form-grid-2">',
            '      <div class="form-group"><label class="form-label">URL atau Folder ID Google Drive LPA Tujuan *</label><div style="display:flex;gap:6px;"><input type="text" class="input js-lpa-folder" required placeholder="Tempel link https://drive.google.com/drive/folders/... atau Folder ID"><button type="button" class="btn btn-outline btn-sm js-lpa-test-btn" style="white-space:nowrap;">🔌 Uji Akses</button></div><div class="form-hint js-lpa-folder-status">Folder ID akan diekstrak otomatis dari tautan Google Drive.</div></div>',
            '      <div class="form-group"><label class="form-label">Struktur Susunan Folder di Drive LPA</label><select class="select js-lpa-mode"><option value="BAB_EP">Per Bab Akreditasi → Standar → EP (Disarankan LPA)</option><option value="KLASTER_ILP">Per Klaster ILP (Klaster 1 s.d. Lintas Klaster)</option><option value="JENIS_DOKUMEN">Per Jenis Dokumen (SK, Pedoman, Panduan, SOP, KAK)</option></select></div>',
            '    </div>',
            '    <div class="form-group"><label class="form-label">Catatan Paket (Opsional)</label><input type="text" class="input js-lpa-catatan" placeholder="Misal: Dokumen aktif terverifikasi untuk telusur daring/luring tim surveior"></div>',
            '    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">',
            '      <button type="submit" class="btn btn-primary">🚀 Bangun &amp; Sinkronkan Paket ke Drive LPA</button>',
            '      <button type="button" class="btn btn-outline btn-sm js-lpa-save-link">🔖 Simpan Tautan Folder LPA Saja (Tanpa Build)</button>',
            '      <button type="button" class="btn btn-outline btn-sm js-lpa-reload">🔄 Segarkan Daftar</button>',
            '    </div>',
            '  </form></div>',
            '</div>'
          ].join('')
        : '<div class="detect-status detect-ok" style="margin-bottom:14px;">🔎 <strong>Meja Surveior (Mode Telusur Read-Only):</strong> Silakan klik tombol <strong>📂 Buka Drive LPA</strong> di bawah untuk menelusuri paket dokumen akreditasi terstruktur.</div>';

      const pkgRowsHtml = packages.length
        ? packages.map(function (p, i) {
            const fid = extractDriveFolderId(p.folder_id || p.target_folder_id || p.drive_folder_id || p.folder_url || p.drive_url || '');
            const url = buildDriveFolderUrl(p.folder_url || p.drive_url || p.url || fid);
            const nama = p.nama_paket || p.judul_paket || p.nama || ('Paket Surveior #' + (i + 1));
            const lpa = p.lembaga_akreditasi || p.lpa || p.nama_lpa || '-';
            const thn = p.tahun || activeYear;
            const jml = p.total_dokumen || p.jumlah_dokumen || p.total_files || '-';
            const tgl = String(p.updated_at || p.created_at || p.timestamp || '-').slice(0, 16).replace('T', ' ');
            const st = String(p.status || 'AKTIF').toUpperCase();
            return '<tr>' +
              '<td><strong>' + U.escapeHtml(nama) + '</strong><div class="form-hint">LPA: ' + U.escapeHtml(lpa) + (fid ? ' • ID: <code>' + U.escapeHtml(fid) + '</code>' : '') + '</div></td>' +
              '<td>' + U.escapeHtml(thn) + '</td>' +
              '<td><strong>' + U.escapeHtml(jml) + '</strong></td>' +
              '<td style="font-size:12px;">' + U.escapeHtml(tgl) + '</td>' +
              '<td><span class="badge ' + (st === 'AKTIF' || st === 'SELESAI' ? 'badge-aktif' : 'badge-draf') + '">' + U.escapeHtml(st) + '</span></td>' +
              '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
              (url ? '<a href="' + U.escapeHtml(url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-xs">📂 Buka Drive</a>' : '') +
              (url ? '<button type="button" class="btn btn-outline btn-xs js-lpa-copy" data-url="' + U.escapeHtml(url) + '">📋 Salin</button>' : '') +
              (!isReadOnly && fid ? '<button type="button" class="btn btn-outline btn-xs js-lpa-test" data-fid="' + U.escapeHtml(fid) + '">🔌 Tes</button>' : '') +
              '</div></td></tr>';
          }).join('')
        : '<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--text-muted);">Belum ada paket Google Drive LPA yang dibuat pada Tahun ' + activeYear + '.</td></tr>';

      const lpaBookmarkCardHtml = lpaLinks.length
        ? [
            '<div class="card" style="margin-top:14px;">',
            '  <div class="card-header"><h4 class="card-title">🔖 Tautan Folder Google Drive LPA Tersimpan (' + lpaLinks.length + ')</h4></div>',
            '  <div class="card-body"><div class="table-wrap"><table class="data-table">',
            '    <thead><tr><th>Kode</th><th>Nama Folder / Lembaga Akreditasi</th><th>Tautan Google Drive</th><th>Aksi</th></tr></thead>',
            '    <tbody>',
            lpaLinks.map(function (lk) {
              const url = buildDriveFolderUrl(lk.keterangan || '');
              const fid = extractDriveFolderId(lk.keterangan || '');
              return '<tr><td><code>' + U.escapeHtml(lk.kode) + '</code></td><td><strong>' + U.escapeHtml(lk.nilai) + '</strong></td><td style="font-size:12px;word-break:break-all;">' + U.escapeHtml(url) + '</td><td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
                '<a href="' + U.escapeHtml(url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-xs">📂 Buka</a>' +
                '<button type="button" class="btn btn-outline btn-xs js-lpa-copy" data-url="' + U.escapeHtml(url) + '">📋</button>' +
                (!isReadOnly && fid ? '<button type="button" class="btn btn-outline btn-xs js-lpa-test" data-fid="' + U.escapeHtml(fid) + '">🔌</button>' : '') +
                (!isReadOnly ? '<button type="button" class="btn btn-danger btn-xs js-lpa-del-link" data-kode="' + U.escapeHtml(lk.kode) + '" data-val="' + U.escapeHtml(lk.nilai) + '" data-ket="' + U.escapeHtml(lk.keterangan || '') + '">🗑️</button>' : '') +
                '</div></td></tr>';
            }).join(''),
            '    </tbody></table></div></div>',
            '</div>'
          ].join('')
        : '';

      box.innerHTML = [
        '<div class="stats-row">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + packages.length + '</div><div class="stat-lbl">Paket Drive LPA (' + activeYear + ')</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + lpaLinks.length + '</div><div class="stat-lbl">Tautan Folder LPA Aktif</div></div>',
        '  <div class="stat-card"><div class="stat-num">Non-Rahasia</div><div class="stat-lbl">Filter Keamanan UU PDP</div></div>',
        '</div>',
        shareGuideHtml,
        buildFormHtml,
        '<div class="card">',
        '  <div class="card-header"><h4 class="card-title">📦 Daftar Paket Google Drive Meja Surveior / LPA (' + packages.length + ')</h4></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table">',
        '    <thead><tr><th>Nama Paket &amp; Lembaga Akreditasi</th><th>Tahun</th><th>Jml Dokumen</th><th>Diperbarui</th><th>Status</th><th>Aksi</th></tr></thead>',
        '    <tbody>' + pkgRowsHtml + '</tbody>',
        '  </table></div></div>',
        '</div>',
        lpaBookmarkCardHtml
      ].join('');

      const btnCopyEmail = box.querySelector('.js-lpa-copy-email');
      if (btnCopyEmail && sysEmail) {
        btnCopyEmail.addEventListener('click', function () {
          if (navigator.clipboard) {
            navigator.clipboard.writeText(sysEmail).then(function () {
              U.showToast('Email sistem GAS disalin: ' + sysEmail, 'success');
            }).catch(function () { U.showToast(sysEmail, 'info'); });
          } else {
            U.showToast(sysEmail, 'info');
          }
        });
      }

      box.querySelectorAll('.js-lpa-copy').forEach(function (b) {
        b.addEventListener('click', function () {
          const url = b.dataset.url || '';
          if (navigator.clipboard) {
            navigator.clipboard.writeText(url).then(function () { U.showToast('Tautan Drive LPA disalin!', 'success'); });
          }
        });
      });

      async function runTestFolder(folderId, statusEl) {
        if (!folderId) { U.showToast('Masukkan URL atau Folder ID Google Drive LPA terlebih dahulu.', 'warning'); return; }
        U.setLoading(true, 'Menguji akses tulis ke Folder Google Drive LPA...');
        try {
          const r = await JDIH.API.call('test_drive_shard', { folder_id: folderId });
          const ok = Boolean(r && r.accessible && r.writable);
          const msg = (r && r.message) || (ok ? 'Folder Drive LPA dapat diakses & ditulis (Editor OK).' : 'Folder ditemukan tetapi belum memiliki akses Editor.');
          if (statusEl) {
            statusEl.innerHTML = ok
              ? '<strong style="color:#15803d;">✅ ' + U.escapeHtml(msg) + '</strong>'
              : '<strong style="color:#b45309;">⚠️ ' + U.escapeHtml(msg) + '</strong>';
          }
          U.showToast(msg, ok ? 'success' : 'warning');
        } catch (err) {
          if (statusEl) statusEl.innerHTML = '<strong style="color:#b91c1c;">⛔ ' + U.escapeHtml(err.message) + '</strong>';
          U.showToast('Gagal menguji folder Drive: ' + err.message, 'error');
        } finally { U.setLoading(false); }
      }

      box.querySelectorAll('.js-lpa-test').forEach(function (b) {
        b.addEventListener('click', function () { runTestFolder(b.dataset.fid, null); });
      });

      box.querySelectorAll('.js-lpa-del-link').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Nonaktifkan tautan folder Drive LPA "' + b.dataset.val + '"?')) return;
          U.setLoading(true, 'Menonaktifkan tautan LPA...');
          try {
            await JDIH.API.call('upsert_referensi', { kategori: 'LPA_DRIVE', kode: b.dataset.kode, nilai: b.dataset.val, keterangan: b.dataset.ket, aktif: 'TIDAK' });
            JDIH.API.clearAllBrowserCaches();
            await loadSurveyorLpaTab(box);
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });

      if (!isReadOnly) {
        const btnRel = box.querySelector('.js-lpa-reload');
        if (btnRel) btnRel.addEventListener('click', function () { loadSurveyorLpaTab(box); });

        const btnTestInp = box.querySelector('.js-lpa-test-btn');
        if (btnTestInp) {
          btnTestInp.addEventListener('click', function () {
            const fid = extractDriveFolderId(box.querySelector('.js-lpa-folder').value);
            runTestFolder(fid, box.querySelector('.js-lpa-folder-status'));
          });
        }

        const btnSaveLink = box.querySelector('.js-lpa-save-link');
        if (btnSaveLink) {
          btnSaveLink.addEventListener('click', async function () {
            const nama = (box.querySelector('.js-lpa-pkg-nama').value || '').trim();
            const lpa = (box.querySelector('.js-lpa-nama').value || '').trim();
            const rawF = (box.querySelector('.js-lpa-folder').value || '').trim();
            const fid = extractDriveFolderId(rawF);
            if (!fid) { U.showToast('Masukkan URL atau Folder ID Google Drive LPA terlebih dahulu.', 'warning'); return; }
            const label = [lpa, nama].filter(Boolean).join(' — ') || ('Folder Drive LPA ' + activeYear);
            const kode = 'LPA_' + activeYear + '_' + fid.slice(-6).toUpperCase();
            U.setLoading(true, 'Menyimpan tautan folder Google Drive LPA...');
            try {
              await JDIH.API.call('upsert_referensi', {
                kategori: 'LPA_DRIVE',
                kode: kode,
                nilai: label,
                keterangan: buildDriveFolderUrl(fid),
                aktif: 'YA'
              });
              JDIH.API.clearAllBrowserCaches();
              U.showToast('Tautan folder Google Drive LPA tersimpan!', 'success');
              await loadSurveyorLpaTab(box);
            } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
          });
        }

        const form = box.querySelector('.js-lpa-form');
        if (form) {
          form.addEventListener('submit', async function (e) {
            e.preventDefault();
            const nama = box.querySelector('.js-lpa-pkg-nama').value.trim();
            const lpa = box.querySelector('.js-lpa-nama').value.trim();
            const thn = Number(box.querySelector('.js-lpa-tahun').value || activeYear);
            const fid = extractDriveFolderId(box.querySelector('.js-lpa-folder').value);
            const modeStr = box.querySelector('.js-lpa-mode').value;
            const cat = box.querySelector('.js-lpa-catatan').value.trim();
            if (!fid) { U.showToast('URL atau Folder ID Google Drive LPA wajib diisi.', 'warning'); return; }
            if (!confirm('Bangun & sinkronkan paket dokumen aktif Tahun ' + thn + ' ke Folder Google Drive LPA (' + fid + ')?')) return;

            U.setLoading(true, 'Membangun struktur folder & menyinkronkan dokumen ke Google Drive LPA...');
            try {
              const out = await JDIH.API.call('build_surveyor_drive_package', {
                tahun: thn,
                nama_paket: nama,
                judul_paket: nama,
                lembaga_akreditasi: lpa,
                nama_lpa: lpa,
                target_folder_id: fid,
                folder_id: fid,
                drive_folder_id: fid,
                parent_folder_id: fid,
                mode_struktur: modeStr,
                include_status: 'AKTIF',
                exclude_rahasia: true,
                catatan: cat
              }, { timeoutMs: 120000 });
              JDIH.API.clearAllBrowserCaches();
              U.showToast('🎉 Paket Google Drive LPA berhasil dibangun!' + (out && out.total_dokumen ? (' (' + out.total_dokumen + ' dokumen)') : ''), 'success');
              await loadSurveyorLpaTab(box);
            } catch (err) {
              U.showToast('Gagal membangun paket Drive LPA: ' + err.message, 'error');
            } finally { U.setLoading(false); }
          });
        }
      }
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  function scheduleSurveyorTabAutoMount() {
    let attempts = 0;
    function tryMount() {
      attempts++;
      if (ensureSurveyorTabMounted() || attempts >= 16) return;
      setTimeout(tryMount, 400);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tryMount);
    else tryMount();
  }

  scheduleSurveyorTabAutoMount();

  JDIH.AdminSuper = {
    loadUsers: loadUsers,
    loadOrgTab: loadOrgTab,
    loadReferensi: loadReferensi,
    loadAudit: loadAudit,
    loadSettings: loadSettings,
    loadYearsTab: loadYearsTab,
    loadYears: loadYearsTab,
    loadStandardsTab: loadStandardsTab,
    loadStandards: loadStandardsTab,
    loadSurveyorLpaTab: loadSurveyorLpaTab,
    ensureSurveyorTabMounted: ensureSurveyorTabMounted
  };
})(window);
