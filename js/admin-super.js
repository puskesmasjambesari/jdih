/**
 * ============================================================================
 * FILE: js/admin-super.js (Versi Utuh v4.3 — Sinkron Code.gs + Snapshot 4 Lapis)
 * 1. Manajemen Pengguna: create_user, update_user, bulk_import_users
 *    + 3 Flag Granular Independen + Asset Clearance Guard
 * 2. Struktur Organisasi: list_org_structures, get_org_structure_admin,
 *    upsert_org_unit, delete_org_unit
 * 3. Referensi Master: list_referensi, upsert_referensi
 * 4. Audit Log: get_audit_logs (Global & Dokumen per Tahun)
 * 5. Pengaturan & Kesehatan Sistem: get_system_health, save_notification_settings,
 *    test_expiry_notification, test_drive_shard, save_drive_shard, clear_cache,
 *    rebuild_snapshots (v4.3 Hybrid CQRS + Purge Edge Cache Worker)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const state = {
    users: [],
    auditLogs: [],
    auditScope: 'global',
    orgStructures: [],
    activeOrgId: '',
    orgDetail: null,
    referensi: [],
    health: null
  };

  function flagBadgesHtml(u) {
    if (String(u.role || '').toUpperCase() === 'SUPER_ADMIN') {
      return '<span class="badge badge-akred">👑 Akses Penuh Semua Pilar</span>';
    }
    const chips = [];
    if (String(u.flag_verifikator_sdm).toUpperCase() === 'YA') {
      chips.push('<span class="badge badge-aktif">👤 Verifikator SDM</span>');
    }
    if (String(u.flag_brankas_statis).toUpperCase() === 'YA') {
      chips.push('<span class="badge badge-draf">🔐 Brankas Statis</span>');
    }
    if (String(u.flag_editor_data_dasar).toUpperCase() === 'YA') {
      chips.push('<span class="badge badge-warning">🏥 Editor Data Dasar</span>');
    }
    return chips.length > 0 ? chips.join(' ') : '<span class="form-hint">Standar sesuai Role</span>';
  }

  function roleBadgeHtml(role) {
    const r = String(role || 'KARYAWAN').toUpperCase();
    if (r === 'SUPER_ADMIN') return '<span class="badge badge-kadaluarsa">SUPER ADMIN</span>';
    if (r === 'ADMIN') return '<span class="badge badge-akred">ADMIN JDIH</span>';
    return '<span class="badge badge-draf">KARYAWAN</span>';
  }

  /* ==========================================================================
   * 1. MANAJEMEN PENGGUNA, 3 FLAG GRANULAR & ASSET CLEARANCE GUARD
   * ========================================================================== */
  async function loadUsers() {
    const box = document.getElementById('superUsersContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">⏳ Memuat daftar pengguna &amp; mandat flag granular...</div>';

    try {
      const res = await JDIH.API.call('list_users', {});
      state.users = res.users || [];

      let cntActive = 0, cntSdm = 0, cntVault = 0, cntDd = 0;
      state.users.forEach(function (u) {
        if (String(u.status_akun || 'AKTIF').toUpperCase() === 'AKTIF') cntActive++;
        if (String(u.flag_verifikator_sdm).toUpperCase() === 'YA' || u.role === 'SUPER_ADMIN') cntSdm++;
        if (String(u.flag_brankas_statis).toUpperCase() === 'YA' || u.role === 'SUPER_ADMIN') cntVault++;
        if (String(u.flag_editor_data_dasar).toUpperCase() === 'YA' || u.role === 'SUPER_ADMIN') cntDd++;
      });

      box.innerHTML = [
        '<div class="stats-row">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + cntActive + ' / ' + state.users.length + '</div><div class="stat-lbl">Akun Aktif / Total</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + cntSdm + '</div><div class="stat-lbl">Verifikator SDM</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + cntVault + '</div><div class="stat-lbl">Pengelola Brankas</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + cntDd + '</div><div class="stat-lbl">Editor Data Dasar</div></div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">🛡️ Manajemen Akun Terpadu SSO &amp; 3 Flag Granular Independen</h4>',
        '    <div class="form-hint">Sandi minimal 8 karakter. Penonaktifan pegawai yang masih memegang aset dinas aktif otomatis dijaga Asset Clearance Guard.</div></div>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        '      <button type="button" class="btn btn-outline btn-sm" id="btnDlUserCsvTpl">📄 Template CSV v4.0</button>',
        '      <button type="button" class="btn btn-accent btn-sm" id="btnImportUsersCsv">📥 Impor Pegawai CSV</button>',
        '      <button type="button" class="btn btn-primary btn-sm" id="btnAddUser">➕ Tambah Akun Pegawai</button>',
        '    </div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:12px;">',
        '      <input type="text" id="usrSearch" class="input" placeholder="Cari NIP, nama, jabatan, unit...">',
        '      <select id="usrRoleFilter" class="select"><option value="ALL">Semua Role Utama</option><option value="SUPER_ADMIN">SUPER_ADMIN</option><option value="ADMIN">ADMIN (JDIH)</option><option value="KARYAWAN">KARYAWAN</option></select>',
        '      <select id="usrFlagFilter" class="select"><option value="ALL">Semua Flag Mandat</option><option value="SDM">Flag Verifikator SDM</option><option value="VAULT">Flag Brankas Statis</option><option value="DD">Flag Editor Data Dasar</option></select>',
        '      <select id="usrActiveFilter" class="select"><option value="ALL">Semua Status</option><option value="AKTIF">AKTIF</option><option value="NONAKTIF">NONAKTIF</option></select>',
        '    </div>',
        '    <div class="table-wrap"><table class="data-table">',
        '      <thead><tr><th>Pegawai &amp; NIP/Username</th><th>Jabatan &amp; Unit</th><th>Role, Level Akses &amp; Flag</th><th>Status</th><th>Aksi</th></tr></thead>',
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
          const st = String(u.status_akun || 'AKTIF').toUpperCase();
          if (rf !== 'ALL' && String(u.role).toUpperCase() !== rf) return false;
          if (af !== 'ALL' && st !== af) return false;
          if (ff === 'SDM' && String(u.flag_verifikator_sdm).toUpperCase() !== 'YA' && u.role !== 'SUPER_ADMIN') return false;
          if (ff === 'VAULT' && String(u.flag_brankas_statis).toUpperCase() !== 'YA' && u.role !== 'SUPER_ADMIN') return false;
          if (ff === 'DD' && String(u.flag_editor_data_dasar).toUpperCase() !== 'YA' && u.role !== 'SUPER_ADMIN') return false;
          if (q) {
            const hay = [u.username_nip, u.nama_lengkap, u.jabatan, u.klaster_unit].join(' ').toLowerCase();
            if (hay.indexOf(q) === -1) return false;
          }
          return true;
        });

        const tbody = box.querySelector('#superUsersTbody');
        if (list.length === 0) {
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
            '<td>' + (isActive ? '<span class="badge badge-aktif">AKTIF</span>' : '<span class="badge badge-inaktif">NONAKTIF</span>') + '</td>' +
            '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
            '  <button type="button" class="btn btn-primary btn-xs" data-uact="edit" data-id="' + U.escapeHtml(u.user_id) + '">✏️ Edit &amp; Flag</button>' +
            '  <button type="button" class="btn btn-outline btn-xs" data-uact="pwd" data-id="' + U.escapeHtml(u.user_id) + '">🔑 Reset Sandi</button>' +
            (!isMe ? '<button type="button" class="btn ' + (isActive ? 'btn-danger' : 'btn-success') + ' btn-xs" data-uact="toggle" data-id="' + U.escapeHtml(u.user_id) + '">' + (isActive ? '🚫 Nonaktifkan' : '✅ Aktifkan') + '</button>' : '') +
            '</div></td>' +
            '</tr>';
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
    const U = JDIH.Utils;
    const isEdit = Boolean(existing);
    let modal = document.getElementById('superUserModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'superUserModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const level1Units = JDIH.API.getOrgLevel1List ? JDIH.API.getOrgLevel1List() : [];
    const unitDatalist = level1Units.map(function (u) {
      return '<option value="' + U.escapeHtml(u.nama_unit) + '">';
    }).join('');

    const curRole = existing ? String(existing.role || 'KARYAWAN').toUpperCase() : 'KARYAWAN';
    const curLevel = existing ? String(existing.level_akses || 'TERBATAS').toUpperCase() : 'TERBATAS';
    const curStatus = existing ? String(existing.status_akun || 'AKTIF').toUpperCase() : 'AKTIF';

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>' + (isEdit ? '✏️ Edit Akun &amp; Mandat Flag Granular' : '➕ Tambah Akun Pegawai Baru (SSO Terpadu)') + '</h3><button type="button" class="modal-close" id="closeUsrM">&times;</button></div>',
      '  <form id="superUserForm"><div class="modal-body" style="max-height:74vh;overflow-y:auto;">',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">NIP / Username Login *</label><input type="text" id="umNip" class="input" required' + (isEdit ? ' readonly style="background:#f1f5f9;"' : '') + ' value="' + U.escapeHtml(existing ? existing.username_nip : '') + '" placeholder="198501012010011001"></div>',
      '      <div class="form-group"><label class="form-label">Nama Lengkap *</label><input type="text" id="umNama" class="input" required value="' + U.escapeHtml(existing ? existing.nama_lengkap : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Jabatan / Profesi</label><input type="text" id="umJab" class="input" value="' + U.escapeHtml(existing ? existing.jabatan : '') + '" placeholder="Perawat / Bidan / Bendahara"></div>',
      '      <div class="form-group"><label class="form-label">Klaster / Bidang / Unit Kerja</label><input type="text" id="umUnit" class="input" list="umUnitList" value="' + U.escapeHtml(existing ? existing.klaster_unit : '') + '"><datalist id="umUnitList">' + unitDatalist + '</datalist></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Role Utama JDIH *</label><select id="umRole" class="select"><option value="KARYAWAN"' + (curRole === 'KARYAWAN' ? ' selected' : '') + '>KARYAWAN</option><option value="ADMIN"' + (curRole === 'ADMIN' ? ' selected' : '') + '>ADMIN (JDIH)</option><option value="SUPER_ADMIN"' + (curRole === 'SUPER_ADMIN' ? ' selected' : '') + '>SUPER_ADMIN</option></select></div>',
      '      <div class="form-group"><label class="form-label">Level Akses Dokumen *</label><select id="umLevel" class="select"><option value="BIASA"' + (curLevel === 'BIASA' ? ' selected' : '') + '>BIASA</option><option value="TERBATAS"' + (curLevel === 'TERBATAS' ? ' selected' : '') + '>TERBATAS</option><option value="RAHASIA"' + (curLevel === 'RAHASIA' ? ' selected' : '') + '>RAHASIA</option><option value="SANGAT_RAHASIA"' + (curLevel === 'SANGAT_RAHASIA' ? ' selected' : '') + '>SANGAT_RAHASIA</option></select></div>',
      '      <div class="form-group"><label class="form-label">Status Akun</label><select id="umStatus" class="select"><option value="AKTIF"' + (curStatus === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="NONAKTIF"' + (curStatus === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>',
      '    </div>',
      '    <div class="form-group"><label class="form-label">' + (isEdit ? 'Reset Kata Sandi Baru (Kosongkan jika tidak diubah, min. 8 karakter)' : 'Kata Sandi Awal * (Min. 8 karakter)') + '</label><input type="password" id="umPwd" class="input"' + (isEdit ? '' : ' required minlength="8"') + ' placeholder="Minimal 8 karakter"></div>',
      '    <div style="padding:12px 14px;border-radius:8px;background:#f0f9ff;border:1.5px solid #bae6fd;margin-top:6px;">',
      '      <div style="font-weight:800;color:var(--primary);margin-bottom:6px;">🛡️ 3 Mandat Flag Granular Independen</div>',
      '      <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">',
      '        <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;"><input type="checkbox" id="umFlagSdm"' + (existing && String(existing.flag_verifikator_sdm).toUpperCase() === 'YA' ? ' checked' : '') + ' style="margin-top:3px;"><span><strong>👤 Verifikator SDM (<code>flag_verifikator_sdm</code>)</strong> — Verifikasi berkas PDF kepegawaian, DUK, Kompetensi, Absensi Vision OCR, Cuti &amp; Aset Pegawai.</span></label>',
      '        <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;"><input type="checkbox" id="umFlagVault"' + (existing && String(existing.flag_brankas_statis).toUpperCase() === 'YA' ? ' checked' : '') + ' style="margin-top:3px;"><span><strong>🔐 Pengelola Brankas Statis (<code>flag_brankas_statis</code>)</strong> — Dokumen Statis Non-SRIKANDI &amp; Berita Acara Alih Media Batch.</span></label>',
      '        <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;"><input type="checkbox" id="umFlagDd"' + (existing && String(existing.flag_editor_data_dasar).toUpperCase() === 'YA' ? ' checked' : '') + ' style="margin-top:3px;"><span><strong>🏥 Editor Data Dasar Puskesmas (<code>flag_editor_data_dasar</code>)</strong> — Edit profil, wilayah desa, layanan, sarpras &amp; capaian kinerja.</span></label>',
      '      </div>',
      '    </div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelUsrM">Batal</button><button type="submit" class="btn btn-primary">💾 Simpan Akun</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeUsrM').addEventListener('click', closeFn);
    modal.querySelector('#cancelUsrM').addEventListener('click', closeFn);

    modal.querySelector('#superUserForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const pwd = modal.querySelector('#umPwd').value;
      if ((!isEdit && pwd.length < 8) || (isEdit && pwd.length > 0 && pwd.length < 8)) {
        U.showToast('Kata sandi minimal 8 karakter.', 'warning');
        return;
      }

      const payload = {
        username_nip: modal.querySelector('#umNip').value.trim(),
        nama_lengkap: modal.querySelector('#umNama').value.trim(),
        jabatan: modal.querySelector('#umJab').value.trim(),
        klaster_unit: modal.querySelector('#umUnit').value.trim(),
        role: modal.querySelector('#umRole').value,
        level_akses: modal.querySelector('#umLevel').value,
        status_akun: modal.querySelector('#umStatus').value,
        flag_verifikator_sdm: modal.querySelector('#umFlagSdm').checked ? 'YA' : 'TIDAK',
        flag_brankas_statis: modal.querySelector('#umFlagVault').checked ? 'YA' : 'TIDAK',
        flag_editor_data_dasar: modal.querySelector('#umFlagDd').checked ? 'YA' : 'TIDAK'
      };

      if (isEdit) {
        payload.user_id = existing.user_id;
        if (pwd) payload.new_password = pwd;
      } else {
        payload.password = pwd;
      }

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
        const allowForce = confirm(
          '🚨 ' + msg + '\n\n' +
          'Klik BATAL untuk menarik/mengalihkan aset terlebih dahulu di tab SDM -> Aset.\n' +
          'Klik OK hanya jika Anda sebagai Super Admin ingin MENONAKTIFKAN PAKSA.'
        );
        if (allowForce) {
          payload.force_deactivate_with_assets = true;
          await submitUserAction('update_user', payload, onSuccessClose);
        }
        return;
      }
      U.showToast(msg || 'Gagal menyimpan akun pengguna.', 'error');
    } finally {
      U.setLoading(false);
    }
  }

  async function handleToggleUserStatus(u) {
    const isActive = String(u.status_akun || 'AKTIF').toUpperCase() === 'AKTIF';
    const nextStatus = isActive ? 'NONAKTIF' : 'AKTIF';
    if (!confirm((isActive ? 'Nonaktifkan' : 'Aktifkan kembali') + ' akun "' + u.nama_lengkap + '"?')) return;
    await submitUserAction('update_user', { user_id: u.user_id, status_akun: nextStatus }, null);
  }

  async function handleResetPassword(u) {
    const U = JDIH.Utils;
    const newPwd = prompt('Masukkan kata sandi baru untuk ' + u.nama_lengkap + ' (minimal 8 karakter):');
    if (newPwd === null) return;
    if (newPwd.trim().length < 8) {
      U.showToast('Kata sandi reset minimal 8 karakter.', 'warning');
      return;
    }
    await submitUserAction('update_user', { user_id: u.user_id, new_password: newPwd.trim() }, null);
  }

  function downloadUsersCsvTemplate() {
    const csv = [
      'username_nip;nama_lengkap;jabatan;klaster_unit;role;level_akses;password;flag_verifikator_sdm;flag_brankas_statis;flag_editor_data_dasar',
      '198501012010011001;dr. Budi Santoso;Dokter Ahli Madya;Klaster 3 - Usia Dewasa dan Lansia;KARYAWAN;TERBATAS;Puskesmas#2026;TIDAK;TIDAK;TIDAK',
      '199005122015032002;Siti Aminah, S.KM;Pengelola SDM TU;Klaster 1 - Manajemen;KARYAWAN;TERBATAS;Puskesmas#2026;YA;YA;YA'
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Template_Impor_Pegawai_v4.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function openImportUsersCsvModal() {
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
        if (lines.length < 2) throw new Error('File CSV kosong.');
        const sep = lines[0].split(';').length > lines[0].split(',').length ? ';' : ',';
        const headers = lines[0].split(sep).map(function (h) {
          return h.replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim().toLowerCase();
        });

        const rows = lines.slice(1).map(function (ln) {
          const vals = ln.split(sep).map(function (v) { return v.replace(/^"|"$/g, '').trim(); });
          const o = {};
          headers.forEach(function (h, i) { o[h] = vals[i] || ''; });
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
            flag_editor_data_dasar: (o.flag_editor_data_dasar || 'TIDAK').toUpperCase() === 'YA' ? 'YA' : 'TIDAK'
          };
        }).filter(function (r) { return r.username_nip && r.nama_lengkap; });

        if (rows.length === 0) throw new Error('Tidak ada baris valid dengan username_nip dan nama_lengkap.');
        if (!confirm('Impor massal ' + rows.length + ' akun pegawai dari "' + f.name + '"?')) return;

        U.setLoading(true, 'Mengimpor ' + rows.length + ' akun pegawai...');
        const res = await JDIH.API.call('bulk_import_users', { users: rows, default_password: 'Puskesmas#2026' }, { timeoutMs: 90000 });
        U.showToast('Impor selesai! Ditambahkan: ' + (res.created_count || 0) + ', Dilewati duplikat: ' + (res.skipped_duplicates || 0), 'success');
        await loadUsers();
      } catch (err) {
        U.showToast('Gagal impor CSV: ' + err.message, 'error');
      } finally {
        U.setLoading(false);
      }
    });
    inp.click();
  }

  /* ==========================================================================
   * 2. STRUKTUR ORGANISASI (list_org_structures & get_org_structure_admin)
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

      const structOpts = state.orgStructures.map(function (s) {
        return '<option value="' + U.escapeHtml(s.org_structure_id) + '"' + (s.org_structure_id === curOrgId ? ' selected' : '') + '>' + U.escapeHtml(s.nama_struktur + ' (' + s.org_structure_id + ')') + '</option>';
      }).join('');

      const parentOpts = '<option value="">-- (Tingkat 1: ' + U.escapeHtml(detail.label_level_1 || 'Klaster') + ') --</option>' +
        level1.map(function (p) {
          return '<option value="' + U.escapeHtml(p.unit_id) + '">' + U.escapeHtml(p.nama_unit) + '</option>';
        }).join('');

      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🏛️ Struktur Organisasi Aktif &amp; Label Tingkat</h4>',
        '  <select id="orgStructPicker" class="select" style="width:auto;min-width:260px;">' + structOpts + '</select></div>',
        '  <div class="card-body">',
        '    <form id="superOrgForm" class="form-grid-3">',
        '      <input type="hidden" id="orgEditId" value="">',
        '      <div class="form-group"><label class="form-label">Induk Unit</label><select id="orgParentId" class="select">' + parentOpts + '</select></div>',
        '      <div class="form-group"><label class="form-label">Nama Unit / Sub-Unit *</label><input type="text" id="orgNama" class="input" required placeholder="Misal: Klaster 2 - Ibu dan Anak / Poli KIA"></div>',
        '      <div class="form-group"><label class="form-label">Kode &amp; Urutan</label><div style="display:flex;gap:6px;"><input type="text" id="orgKode" class="input" style="width:95px;" placeholder="K2 / KIA"><input type="number" id="orgUrut" class="input" style="width:70px;" value="10"><button type="submit" class="btn btn-primary" style="flex:1;">💾 Simpan</button></div></div>',
        '    </form>',
        '  </div>',
        '</div>',
        '<div class="card"><div class="card-body"><div class="table-wrap"><table class="data-table">',
        '  <thead><tr><th>Level</th><th>Kode</th><th>Nama Unit / Sub-Unit</th><th>Induk</th><th>Aktif</th><th>Aksi</th></tr></thead>',
        '  <tbody>',
        units.length > 0 ? units.map(function (u) {
          const parentObj = units.find(function (p) { return p.unit_id === u.parent_id; });
          const isL1 = Number(u.level) === 1;
          return '<tr><td><span class="badge ' + (isL1 ? 'badge-akred' : 'badge-draf') + '">Level ' + u.level + '</span></td>' +
            '<td><code>' + U.escapeHtml(u.kode_unit || '-') + '</code></td>' +
            '<td>' + (isL1 ? '<strong>' + U.escapeHtml(u.nama_unit) + '</strong>' : '↳ ' + U.escapeHtml(u.nama_unit)) + '</td>' +
            '<td>' + U.escapeHtml(parentObj ? parentObj.nama_unit : '-') + '</td>' +
            '<td>' + U.escapeHtml(u.aktif || 'YA') + '</td>' +
            '<td><button type="button" class="btn btn-outline btn-xs" data-org-edit="' + U.escapeHtml(u.unit_id) + '">✏️</button> <button type="button" class="btn btn-danger btn-xs" data-org-del="' + U.escapeHtml(u.unit_id) + '">🗑️</button></td></tr>';
        }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:18px;">Belum ada unit organisasi.</td></tr>',
        '  </tbody></table></div></div></div>'
      ].join('');

      box.querySelector('#orgStructPicker').addEventListener('change', function () {
        loadOrgTab(this.value);
      });

      box.querySelectorAll('button[data-org-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const u = units.find(function (x) { return x.unit_id === b.dataset.orgEdit; });
          if (!u) return;
          box.querySelector('#orgEditId').value = u.unit_id;
          box.querySelector('#orgParentId').value = u.parent_id || '';
          box.querySelector('#orgNama').value = u.nama_unit || '';
          box.querySelector('#orgKode').value = u.kode_unit || '';
          box.querySelector('#orgUrut').value = u.urutan || 10;
        });
      });

      box.querySelectorAll('button[data-org-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Hapus unit organisasi ini?')) return;
          U.setLoading(true, 'Menghapus unit organisasi...');
          try {
            await JDIH.API.call('delete_org_unit', { org_structure_id: curOrgId, unit_id: b.dataset.orgDel });
            JDIH.API.clearAllBrowserCaches();
            U.showToast('Unit organisasi dihapus.', 'success');
            await loadOrgTab(curOrgId);
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });

      box.querySelector('#superOrgForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        const pid = box.querySelector('#orgParentId').value;
        U.setLoading(true, 'Menyimpan unit organisasi...');
        try {
          await JDIH.API.call('upsert_org_unit', {
            org_structure_id: curOrgId,
            unit_id: box.querySelector('#orgEditId').value,
            parent_id: pid,
            level: pid ? 2 : 1,
            kode_unit: box.querySelector('#orgKode').value.trim(),
            nama_unit: box.querySelector('#orgNama').value.trim(),
            urutan: Number(box.querySelector('#orgUrut').value || 10),
            aktif: 'YA'
          });
          JDIH.API.clearAllBrowserCaches();
          U.showToast('Unit organisasi disimpan!', 'success');
          await loadOrgTab(curOrgId);
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /* ==========================================================================
   * 3. MASTER REFERENSI (list_referensi & upsert_referensi)
   * ========================================================================== */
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
        '    <div class="form-group"><label class="form-label">Kategori *</label><select id="refKat" class="select"><option value="JENIS_DOKUMEN">JENIS_DOKUMEN</option><option value="RUANGAN_DISTRIBUSI">RUANGAN_DISTRIBUSI</option><option value="ECOSYSTEM_APP">ECOSYSTEM_APP (Link Aplikasi)</option><option value="KODE_UNIT_SURAT">KODE_UNIT_SURAT</option></select></div>',
        '    <div class="form-group"><label class="form-label">Kode Unik *</label><input type="text" id="refKode" class="input" required placeholder="SOP / APP_GEN_SOP"></div>',
        '    <div class="form-group"><label class="form-label">Nilai / Label *</label><input type="text" id="refVal" class="input" required placeholder="Nama Jenis / Nama Aplikasi"></div>',
        '    <div class="form-group" style="grid-column:span 2;"><label class="form-label">Keterangan / URL (untuk ECOSYSTEM_APP isi URL https://...)</label><input type="text" id="refKet" class="input"></div>',
        '    <div class="form-group" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-primary" style="width:100%;">💾 Simpan Referensi</button></div>',
        '  </form></div>',
        '</div>',
        '<div class="card"><div class="card-body"><div class="table-wrap"><table class="data-table">',
        '  <thead><tr><th>Kategori</th><th>Kode</th><th>Nilai</th><th>Keterangan / URL</th><th>Aktif</th><th>Aksi</th></tr></thead>',
        '  <tbody>',
        state.referensi.map(function (r, idx) {
          const isAct = String(r.aktif || 'YA').toUpperCase() === 'YA';
          return '<tr><td><code>' + U.escapeHtml(r.kategori) + '</code></td><td><code>' + U.escapeHtml(r.kode) + '</code></td>' +
            '<td><strong>' + U.escapeHtml(r.nilai) + '</strong></td><td style="font-size:12px;">' + U.escapeHtml(r.keterangan || '-') + '</td>' +
            '<td><span class="badge ' + (isAct ? 'badge-aktif' : 'badge-inaktif') + '">' + (isAct ? 'YA' : 'TIDAK') + '</span></td>' +
            '<td><button type="button" class="btn btn-outline btn-xs" data-ref-edit="' + idx + '">✏️</button> <button type="button" class="btn btn-warning btn-xs" data-ref-tog="' + idx + '">' + (isAct ? 'Nonaktifkan' : 'Aktifkan') + '</button></td></tr>';
        }).join(''),
        '  </tbody></table></div></div></div>'
      ].join('');

      box.querySelectorAll('button[data-ref-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const r = state.referensi[Number(b.dataset.refEdit)];
          if (!r) return;
          box.querySelector('#refKat').value = r.kategori;
          box.querySelector('#refKode').value = r.kode;
          box.querySelector('#refVal').value = r.nilai;
          box.querySelector('#refKet').value = r.keterangan || '';
        });
      });

      box.querySelectorAll('button[data-ref-tog]').forEach(function (b) {
        b.addEventListener('click', async function () {
          const r = state.referensi[Number(b.dataset.refTog)];
          if (!r) return;
          const next = String(r.aktif || 'YA').toUpperCase() === 'YA' ? 'TIDAK' : 'YA';
          U.setLoading(true, 'Memperbarui status referensi...');
          try {
            await JDIH.API.call('upsert_referensi', { kategori: r.kategori, kode: r.kode, nilai: r.nilai, keterangan: r.keterangan || '', aktif: next, urutan: r.urutan });
            JDIH.API.clearAllBrowserCaches();
            await loadReferensi();
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });

      box.querySelector('#superRefForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan referensi...');
        try {
          await JDIH.API.call('upsert_referensi', {
            kategori: box.querySelector('#refKat').value,
            kode: box.querySelector('#refKode').value.trim(),
            nilai: box.querySelector('#refVal').value.trim(),
            keterangan: box.querySelector('#refKet').value.trim(),
            aktif: 'YA'
          });
          JDIH.API.clearAllBrowserCaches();
          U.showToast('Referensi berhasil disimpan!', 'success');
          await loadReferensi();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /* ==========================================================================
   * 4. LOG AUDIT GLOBAL & DOKUMEN (get_audit_logs)
   * ========================================================================== */
  async function loadAudit(scope) {
    const box = document.getElementById('superAuditContainer');
    if (!box) return;
    const U = JDIH.Utils;
    if (scope) state.auditScope = scope;

    box.innerHTML = '<div class="empty-state">⏳ Memuat log audit sistem...</div>';
    try {
      const res = await JDIH.API.call('get_audit_logs', {
        scope: state.auditScope,
        tahun: JDIH.State.activeYear || new Date().getFullYear(),
        limit: 200
      });
      state.auditLogs = res.logs || [];
      const isGlobal = state.auditScope === 'global';

      box.innerHTML = [
        '<div class="card">',
        '  <div class="card-header">',
        '    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">',
        '      <h4 class="card-title">📜 Log Audit Sistem (' + state.auditLogs.length + ' entri)</h4>',
        '      <button type="button" class="btn btn-xs ' + (isGlobal ? 'btn-primary' : 'btn-outline') + '" id="btnAuditGlobal">🌐 Audit Global (4 Pilar)</button>',
        '      <button type="button" class="btn btn-xs ' + (!isGlobal ? 'btn-primary' : 'btn-outline') + '" id="btnAuditDoc">📄 Audit Dokumen ' + (JDIH.State.activeYear || '') + '</button>',
        '    </div>',
        '    <input type="text" id="auditSearch" class="input" style="width:230px;" placeholder="Cari pelaku, aksi, target...">',
        '  </div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table">',
        '    <thead><tr><th>Waktu</th><th>Pelaku &amp; Role</th><th>Aksi</th><th>Target / Dokumen</th><th>Detail</th></tr></thead>',
        '    <tbody id="superAuditTbody"></tbody>',
        '  </table></div></div>',
        '</div>'
      ].join('');

      function paintAudit() {
        const q = (box.querySelector('#auditSearch')?.value || '').trim().toLowerCase();
        const list = state.auditLogs.filter(function (a) {
          if (!q) return true;
          return [a.timestamp, a.nama_user, a.role, a.aksi, a.target, a.doc_id, a.nomor_dokumen, a.detail, a.ringkasan_detail].join(' ').toLowerCase().indexOf(q) !== -1;
        });
        const tbody = box.querySelector('#superAuditTbody');
        tbody.innerHTML = list.length > 0 ? list.map(function (a) {
          const tgt = isGlobal ? (a.target || '-') : (a.nomor_dokumen || a.doc_id || '-');
          const det = isGlobal ? (a.detail || '-') : (a.ringkasan_detail || '-');
          return '<tr><td style="white-space:nowrap;font-size:12px;">' + U.escapeHtml(String(a.timestamp || '-').slice(0, 19).replace('T', ' ')) + '</td>' +
            '<td><strong>' + U.escapeHtml(a.nama_user || '-') + '</strong><div class="form-hint">' + U.escapeHtml(a.role || '') + '</div></td>' +
            '<td><code>' + U.escapeHtml(a.aksi || '-') + '</code></td>' +
            '<td><code>' + U.escapeHtml(tgt) + '</code></td>' +
            '<td style="font-size:12.5px;">' + U.escapeHtml(det) + '</td></tr>';
        }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px;">Belum ada log audit sesuai filter.</td></tr>';
      }

      paintAudit();
      box.querySelector('#auditSearch').addEventListener('input', paintAudit);
      box.querySelector('#btnAuditGlobal').addEventListener('click', function () { loadAudit('global'); });
      box.querySelector('#btnAuditDoc').addEventListener('click', function () { loadAudit('doc'); });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /* ==========================================================================
   * 5. PENGATURAN, NOTIFIKASI, SNAPSHOT JSON v4.3 & MULTI-DRIVE SHARDS
   * ========================================================================== */
  async function loadSettings() {
    const box = document.getElementById('adminSettingsContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">⏳ Memuat kesehatan sistem, notifikasi &amp; Multi-Drive Shards...</div>';

    try {
      const h = await JDIH.API.call('get_system_health', { tahun: JDIH.State.activeYear });
      state.health = h;
      const n = h.notification_settings || {};
      const dq = h.drive_quota || { used_gb: 0, limit_gb: 15, percent_used: 0 };
      const shards = h.drive_shards || [];
      const v4 = h.v4_modules_ready || {};

      box.innerHTML = [
        '<div class="stats-row">',
        '  <div class="stat-card stat-blue"><div class="stat-num">v' + U.escapeHtml(h.app_version || '4.3') + '</div><div class="stat-lbl">Versi Sistem Aktif</div></div>',
        '  <div class="stat-card ' + (dq.critical ? 'stat-red' : (dq.warning ? 'stat-amber' : 'stat-green')) + '"><div class="stat-num">' + dq.used_gb + ' / ' + dq.limit_gb + ' GB</div><div class="stat-lbl">Kuota Drive (' + dq.percent_used + '%)</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + (h.active_users || 0) + ' / ' + (h.total_users || 0) + '</div><div class="stat-lbl">Akun Pegawai Aktif</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + (v4.kepegawaian_db && v4.brankas_statis_db && v4.data_dasar_db ? '4 / 4 ✅' : 'Perlu Migrasi') + '</div><div class="stat-lbl">Database 4 Pilar v4.3</div></div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🔔 Pengaturan Notifikasi Otomatis &amp; Sinkronisasi Snapshot 4 Lapis (v4.3)</h4></div>',
        '  <div class="card-body"><form id="superNotifForm">',
        '    <div class="form-grid-3">',
        '      <div class="form-group"><label class="form-label">Status Notifikasi Otomatis</label><select id="nfAktif" class="select"><option value="YA"' + (n.notif_aktif === 'YA' ? ' selected' : '') + '>YA (Aktif)</option><option value="TIDAK"' + (n.notif_aktif !== 'YA' ? ' selected' : '') + '>TIDAK (Nonaktif)</option></select></div>',
        '      <div class="form-group"><label class="form-label">Ambang Peringatan Dokumen (Hari)</label><input type="number" id="nfHari" class="input" min="1" value="' + Number(n.hari_sebelum || 30) + '"></div>',
        '      <div class="form-group"><label class="form-label">Email PJ Mutu / SDM (pisah koma)</label><input type="text" id="nfEmail" class="input" value="' + U.escapeHtml(n.email_pj || '') + '" placeholder="mutu@puskesmas.id"></div>',
        '    </div>',
        '    <div class="form-grid-2">',
        '      <div class="form-group"><label class="form-label">Telegram Bot Token (Opsional)</label><input type="text" id="nfTgTok" class="input" value="' + U.escapeHtml(n.telegram_bot_token || '') + '"></div>',
        '      <div class="form-group"><label class="form-label">Telegram Chat ID (Opsional)</label><input type="text" id="nfTgChat" class="input" value="' + U.escapeHtml(n.telegram_chat_id || '') + '"></div>',
        '    </div>',
        '    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">',
        '      <button type="submit" class="btn btn-primary">💾 Simpan Pengaturan Notifikasi</button>',
        '      <button type="button" class="btn btn-accent" id="btnTestNotif">📨 Uji Kirim Ringkasan Notifikasi Sekarang</button>',
        '      <button type="button" class="btn btn-outline" id="btnClearServerCache">🧹 Bersihkan Cache Server &amp; Browser</button>',
        '      <button type="button" class="btn btn-outline" id="btnRebuildSnapshotsV43">⚡ Bangun Ulang Snapshot JSON (v4.3)</button>',
        '    </div>',
        '  </form></div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header"><div><h4 class="card-title">💾 Multi-Drive Storage Shards (' + shards.length + ')</h4><div class="form-hint">Email Sistem untuk Share Editor Folder Drive ke-2: <code>' + U.escapeHtml(h.system_email || '-') + '</code></div></div></div>',
        '  <div class="card-body">',
        '    <form id="superShardForm" class="form-grid-3" style="margin-bottom:12px;padding:10px;background:var(--bg-subtle);border:1px solid var(--border);border-radius:8px;">',
        '      <div class="form-group"><label class="form-label">Kode Shard *</label><input type="text" id="shKode" class="input" required placeholder="DRIVE_2"></div>',
        '      <div class="form-group"><label class="form-label">Nama Penyimpanan *</label><input type="text" id="shNama" class="input" required placeholder="Google Drive Cadangan 2027"></div>',
        '      <div class="form-group"><label class="form-label">URL / Folder ID Drive *</label><div style="display:flex;gap:5px;"><input type="text" id="shFolder" class="input" required placeholder="Tempel URL folder Drive"><button type="submit" class="btn btn-primary btn-sm">💾 Simpan</button></div></div>',
        '    </form>',
        '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Kode</th><th>Nama</th><th>Folder ID</th><th>Aktif</th><th>Tes Koneksi</th></tr></thead><tbody>',
        shards.map(function (sh) {
          return '<tr><td><code>' + U.escapeHtml(sh.kode) + '</code></td><td><strong>' + U.escapeHtml(sh.nama) + '</strong></td><td><code>' + U.escapeHtml(sh.folder_id || '-') + '</code></td><td>' + U.escapeHtml(sh.aktif || 'YA') + '</td>' +
            '<td><button type="button" class="btn btn-outline btn-xs" data-test-shard="' + U.escapeHtml(sh.folder_id || '') + '">🔌 Tes Akses</button></td></tr>';
        }).join(''),
        '    </tbody></table></div>',
        '  </div>',
        '</div>'
      ].join('');

      box.querySelector('#superNotifForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan pengaturan notifikasi...');
        try {
          await JDIH.API.call('save_notification_settings', {
            notif_aktif: box.querySelector('#nfAktif').value,
            hari_sebelum: Number(box.querySelector('#nfHari').value || 30),
            email_pj: box.querySelector('#nfEmail').value.trim(),
            telegram_bot_token: box.querySelector('#nfTgTok').value.trim(),
            telegram_chat_id: box.querySelector('#nfTgChat').value.trim()
          });
          U.showToast('Pengaturan notifikasi disimpan!', 'success');
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelector('#btnTestNotif').addEventListener('click', async function () {
        U.setLoading(true, 'Mengirim uji coba notifikasi ringkasan...');
        try {
          const r = await JDIH.API.call('test_expiry_notification', { tahun: JDIH.State.activeYear });
          U.showToast(
            r.sent
              ? 'Uji notifikasi terkirim! (Email: ' + r.email_sent + ', Telegram: ' + r.telegram_sent + ')'
              : ('Belum terkirim: ' + (r.errors && r.errors.length ? r.errors.join('; ') : 'Isi Email/Telegram terlebih dahulu.')),
            r.sent ? 'success' : 'warning'
          );
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelector('#btnClearServerCache').addEventListener('click', async function () {
        U.setLoading(true, 'Membersihkan seluruh cache server, Edge & browser...');
        try {
          await JDIH.API.call('clear_cache', {});
          JDIH.API.clearAllBrowserCaches();
          if (JDIH.Ecosystem && JDIH.Ecosystem.purgeWorkerEdgeCacheSilent) {
            JDIH.Ecosystem.purgeWorkerEdgeCacheSilent(JDIH.State.activeYear, 'all');
          }
          U.showToast('Seluruh cache server, Edge & browser berhasil dibersihkan!', 'success');
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelector('#btnRebuildSnapshotsV43').addEventListener('click', async function () {
        U.setLoading(true, 'Membangun ulang 4 Snapshot JSON (Publik & Privat) + sinkronisasi Cloudflare Edge...');
        try {
          const workerUrl = String((JDIH.CONFIG && JDIH.CONFIG.AI_WORKER_URL) || '').trim().replace(/\/+$/, '');
          const out = await JDIH.API.call('rebuild_snapshots', { worker_url: workerUrl }, { timeoutMs: 90000 });
          JDIH.API.clearAllBrowserCaches();
          if (JDIH.Ecosystem && JDIH.Ecosystem.purgeWorkerEdgeCacheSilent) {
            JDIH.Ecosystem.purgeWorkerEdgeCacheSilent(JDIH.State.activeYear, 'all');
          }
          U.showToast('Snapshot JSON 4 Lapis selesai dibangun dalam ' + (out.elapsed_ms || 0) + ' ms & URL Worker tersinkron!', 'success');
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelector('#superShardForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menguji & menyimpan Drive Shard...');
        try {
          await JDIH.API.call('save_drive_shard', {
            kode: box.querySelector('#shKode').value.trim(),
            nama: box.querySelector('#shNama').value.trim(),
            folder_id: box.querySelector('#shFolder').value.trim(),
            aktif: 'YA'
          });
          U.showToast('Drive Shard baru tersimpan & terverifikasi!', 'success');
          await loadSettings();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelectorAll('button[data-test-shard]').forEach(function (b) {
        b.addEventListener('click', async function () {
          U.setLoading(true, 'Menguji akses folder Drive...');
          try {
            const r = await JDIH.API.call('test_drive_shard', { folder_id: b.dataset.testShard });
            U.showToast(r.message || 'Koneksi Drive berhasil!', r.accessible && r.writable ? 'success' : 'warning');
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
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
