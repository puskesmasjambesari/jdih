/**
 * ============================================================================
 * FILE: js/admin-super.js (Revisi Utuh v4.0 — Kendali Super Admin)
 * 1. Manajemen Pengguna + 3 Flag Granular Independen:
 *    - flag_verifikator_sdm (Verifikator SDM, DUK, Kompetensi, Absensi, Cuti, Aset)
 *    - flag_brankas_statis (Pengelola Brankas Statis Non-SRIKANDI & BA Alih Media)
 *    - flag_editor_data_dasar (Editor Profil & Data Dasar Puskesmas)
 *    + Asset Clearance Guard saat menonaktifkan akun pegawai
 *    + Impor Massal Pegawai CSV (Template v4.0)
 * 2. Struktur Organisasi 2-Tingkat Dinamis (Klaster/Bidang -> Sub-Unit/Program)
 * 3. Master Referensi Dokumen JDIH
 * 4. Log Audit Aktivitas Global (Lintas 4 Pilar)
 * 5. Pengaturan Instansi, Notifikasi Proaktif & Multi-Drive Storage Shards
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const state = {
    users: [],
    auditLogs: [],
    orgUnits: [],
    referensi: [],
    settings: {},
    shards: []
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
    return chips.length > 0
      ? chips.join(' ')
      : '<span class="form-hint">Standar sesuai Role</span>';
  }

  function roleBadgeHtml(role) {
    const r = String(role || 'KARYAWAN').toUpperCase();
    if (r === 'SUPER_ADMIN') return '<span class="badge badge-kadaluarsa">SUPER ADMIN</span>';
    if (r === 'ADMIN') return '<span class="badge badge-akred">ADMIN JDIH</span>';
    return '<span class="badge badge-draf">KARYAWAN</span>';
  }

  /**
   * ==========================================================================
   * 1. MANAJEMEN PENGGUNA, 3 FLAG GRANULAR & ASSET CLEARANCE GUARD
   * ==========================================================================
   */
  async function loadUsers() {
    const box = document.getElementById('superUsersContainer');
    if (!box) return;
    const U = JDIH.Utils;

    box.innerHTML = '<div class="empty-state">⏳ Memuat direktori akun pegawai &amp; mandat granular...</div>';
    try {
      const res = await JDIH.API.call('list_users', {});
      state.users = res.users || [];

      let cntActive = 0, cntSdm = 0, cntVault = 0, cntDd = 0;
      state.users.forEach(function (u) {
        if (String(u.status_aktif || 'YA').toUpperCase() === 'YA') cntActive++;
        if (String(u.flag_verifikator_sdm).toUpperCase() === 'YA' || u.role === 'SUPER_ADMIN') cntSdm++;
        if (String(u.flag_brankas_statis).toUpperCase() === 'YA' || u.role === 'SUPER_ADMIN') cntVault++;
        if (String(u.flag_editor_data_dasar).toUpperCase() === 'YA' || u.role === 'SUPER_ADMIN') cntDd++;
      });

      box.innerHTML = [
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + cntActive + ' / ' + state.users.length + '</div><div class="stat-lbl">Akun Aktif / Total</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + cntSdm + '</div><div class="stat-lbl">Verifikator SDM</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + cntVault + '</div><div class="stat-lbl">Pengelola Brankas</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + cntDd + '</div><div class="stat-lbl">Editor Data Dasar</div></div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header">',
        '    <div>',
        '      <h4 class="card-title">👥 Manajemen Akun Terpadu SSO &amp; 3 Flag Granular Independen</h4>',
        '      <div class="form-hint">Karyawan biasa dapat diberi mandat independen (Verifikator SDM, Brankas Statis, atau Editor Data Dasar) tanpa menjadi Admin JDIH/Super Admin.</div>',
        '    </div>',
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
        '      <select id="usrActiveFilter" class="select"><option value="ALL">Semua Status</option><option value="YA">Aktif</option><option value="TIDAK">Nonaktif</option></select>',
        '    </div>',
        '    <div class="table-wrap"><table class="data-table">',
        '      <thead><tr><th>Pegawai &amp; NIP/Username</th><th>Jabatan &amp; Unit</th><th>Role &amp; Flag Granular</th><th>Status</th><th>Aksi</th></tr></thead>',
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
          if (rf !== 'ALL' && String(u.role).toUpperCase() !== rf) return false;
          if (af !== 'ALL' && String(u.status_aktif || 'YA').toUpperCase() !== af) return false;
          if (ff === 'SDM' && String(u.flag_verifikator_sdm).toUpperCase() !== 'YA' && u.role !== 'SUPER_ADMIN') return false;
          if (ff === 'VAULT' && String(u.flag_brankas_statis).toUpperCase() !== 'YA' && u.role !== 'SUPER_ADMIN') return false;
          if (ff === 'DD' && String(u.flag_editor_data_dasar).toUpperCase() !== 'YA' && u.role !== 'SUPER_ADMIN') return false;
          if (q) {
            const hay = [u.username_nip, u.nama_lengkap, u.jabatan, u.klaster_unit, u.email].join(' ').toLowerCase();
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
          const isActive = String(u.status_aktif || 'YA').toUpperCase() === 'YA';
          const isMe = me && me.user_id === u.user_id;
          return '<tr' + (!isActive ? ' style="opacity:0.7;background:#f8fafc;"' : '') + '>' +
            '<td><strong>' + U.escapeHtml(u.nama_lengkap) + '</strong>' + (isMe ? ' <span class="badge badge-aktif">Anda</span>' : '') +
            '<div class="form-hint"><code>' + U.escapeHtml(u.username_nip) + '</code>' + (u.email ? ' • ' + U.escapeHtml(u.email) : '') + '</div></td>' +
            '<td>' + U.escapeHtml(u.jabatan || '-') + '<div class="form-hint">' + U.escapeHtml(u.klaster_unit || '-') + '</div></td>' +
            '<td>' + roleBadgeHtml(u.role) + '<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;">' + flagBadgesHtml(u) + '</div></td>' +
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
            const act = btn.dataset.uact;
            if (act === 'edit') openUserModal(u);
            else if (act === 'pwd') handleResetPassword(u);
            else if (act === 'toggle') handleToggleUserStatus(u);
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
    const unitListHtml = level1Units.map(function (u) {
      return '<option value="' + U.escapeHtml(u.nama_unit) + '">';
    }).join('');

    const curRole = existing ? String(existing.role || 'KARYAWAN').toUpperCase() : 'KARYAWAN';
    const curActive = existing ? String(existing.status_aktif || 'YA').toUpperCase() : 'YA';

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>' + (isEdit ? '✏️ Edit Akun &amp; Mandat Flag Granular' : '➕ Tambah Akun Pegawai Baru (SSO Terpadu)') + '</h3><button type="button" class="modal-close" id="closeUsrM">&times;</button></div>',
      '  <form id="superUserForm"><div class="modal-body" style="max-height:74vh;overflow-y:auto;">',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">NIP / Username Login *</label><input type="text" id="umNip" class="input" required value="' + U.escapeHtml(existing ? existing.username_nip : '') + '" placeholder="198501012010011001 / blud_nama"></div>',
      '      <div class="form-group"><label class="form-label">Nama Lengkap (tanpa/dengan gelar) *</label><input type="text" id="umNama" class="input" required value="' + U.escapeHtml(existing ? existing.nama_lengkap : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Jabatan / Profesi</label><input type="text" id="umJab" class="input" value="' + U.escapeHtml(existing ? existing.jabatan : '') + '" placeholder="Perawat Ahli Pertama / Bidan / Bendahara"></div>',
      '      <div class="form-group"><label class="form-label">Klaster / Bidang / Unit Kerja</label><input type="text" id="umUnit" class="input" list="umUnitDatalist" value="' + U.escapeHtml(existing ? existing.klaster_unit : '') + '" placeholder="Klaster 1 - Manajemen"><datalist id="umUnitDatalist">' + unitListHtml + '</datalist></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Role Utama JDIH *</label><select id="umRole" class="select"><option value="KARYAWAN"' + (curRole === 'KARYAWAN' ? ' selected' : '') + '>KARYAWAN (Portal Baca + HR Pribadi)</option><option value="ADMIN"' + (curRole === 'ADMIN' ? ' selected' : '') + '>ADMIN (Pengelola Dokumen JDIH)</option><option value="SUPER_ADMIN"' + (curRole === 'SUPER_ADMIN' ? ' selected' : '') + '>SUPER_ADMIN (Akses Penuh)</option></select></div>',
      '      <div class="form-group"><label class="form-label">Status Akun</label><select id="umStatus" class="select"><option value="YA"' + (curActive === 'YA' ? ' selected' : '') + '>AKTIF (Dapat Login)</option><option value="TIDAK"' + (curActive === 'TIDAK' ? ' selected' : '') + '>NONAKTIF (Mutasi/Pensiun)</option></select></div>',
      '      <div class="form-group"><label class="form-label">' + (isEdit ? 'Sandi Baru (Kosongkan jika tetap)' : 'Kata Sandi Awal *') + '</label><input type="password" id="umPwd" class="input"' + (isEdit ? '' : ' required') + ' placeholder="Min. 6 karakter"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Email (Opsional — untuk pengingat)</label><input type="email" id="umEmail" class="input" value="' + U.escapeHtml(existing ? existing.email : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">No. HP / WhatsApp (Opsional)</label><input type="text" id="umHp" class="input" value="' + U.escapeHtml(existing ? existing.no_hp : '') + '"></div>',
      '    </div>',

      '    <div style="padding:12px 14px;border-radius:8px;background:#f0f9ff;border:1.5px solid #bae6fd;margin-top:6px;">',
      '      <div style="font-weight:800;color:var(--primary);margin-bottom:6px;">🛡️ 3 Mandat Flag Granular Independen (Berlaku untuk KARYAWAN maupun ADMIN)</div>',
      '      <div class="form-hint" style="margin-bottom:10px;">Centang mandat spesifik yang diberikan kepada pegawai ini. Pemegang minimal 1 flag otomatis melihat tombol <strong>⚙️ Panel Pengelola</strong> hanya untuk tab yang menjadi tanggung jawabnya.</div>',
      '      <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">',
      '        <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;">',
      '          <input type="checkbox" id="umFlagSdm"' + (existing && String(existing.flag_verifikator_sdm).toUpperCase() === 'YA' ? ' checked' : '') + ' style="margin-top:3px;">',
      '          <span><strong>👤 Verifikator SDM (<code>flag_verifikator_sdm</code>)</strong><br><span class="form-hint">Akses verifikasi berkas PDF kepegawaian, persetujuan hapus, profil &amp; override karier, laporan DUK, kompetensi, Vision OCR absensi, pemantauan cuti, dan pengendalian aset pegawai.</span></span>',
      '        </label>',
      '        <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;">',
      '          <input type="checkbox" id="umFlagVault"' + (existing && String(existing.flag_brankas_statis).toUpperCase() === 'YA' ? ' checked' : '') + ' style="margin-top:3px;">',
      '          <span><strong>🔐 Pengelola Brankas Statis (<code>flag_brankas_statis</code>)</strong><br><span class="form-hint">Akses unggah &amp; kendali dokumen statis/vital Non-SRIKANDI (Izin Operasional, Sertifikat Tanah/PBG, PKS, Akreditasi, Kalibrasi) serta penerbitan Berita Acara Alih Media.</span></span>',
      '        </label>',
      '        <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;">',
      '          <input type="checkbox" id="umFlagDd"' + (existing && String(existing.flag_editor_data_dasar).toUpperCase() === 'YA' ? ' checked' : '') + ' style="margin-top:3px;">',
      '          <span><strong>🏥 Editor Data Dasar Puskesmas (<code>flag_editor_data_dasar</code>)</strong><br><span class="form-hint">Akses memutakhirkan profil institusi, wilayah kerja/desa, demografi, layanan/jam buka, dan indikator mutu pada halaman Data Dasar Puskesmas.</span></span>',
      '        </label>',
      '      </div>',
      '    </div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelUsrM">Batal</button><button type="submit" class="btn btn-primary" id="saveUsrBtn">💾 Simpan Akun</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeUsrM').addEventListener('click', closeFn);
    modal.querySelector('#cancelUsrM').addEventListener('click', closeFn);

    modal.querySelector('#superUserForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const payload = {
        user_id: existing ? existing.user_id : '',
        username_nip: modal.querySelector('#umNip').value.trim(),
        nama_lengkap: modal.querySelector('#umNama').value.trim(),
        jabatan: modal.querySelector('#umJab').value.trim(),
        klaster_unit: modal.querySelector('#umUnit').value.trim(),
        role: modal.querySelector('#umRole').value,
        status_aktif: modal.querySelector('#umStatus').value,
        email: modal.querySelector('#umEmail').value.trim(),
        no_hp: modal.querySelector('#umHp').value.trim(),
        flag_verifikator_sdm: modal.querySelector('#umFlagSdm').checked ? 'YA' : 'TIDAK',
        flag_brankas_statis: modal.querySelector('#umFlagVault').checked ? 'YA' : 'TIDAK',
        flag_editor_data_dasar: modal.querySelector('#umFlagDd').checked ? 'YA' : 'TIDAK'
      };
      const pwd = modal.querySelector('#umPwd').value;
      if (pwd) payload.password = pwd;

      await submitUserSaveWithAssetGuard(payload, closeFn);
    });
  }

  /**
   * Menyimpan perubahan akun + penanganan otomatis Asset Clearance Guard
   */
  async function submitUserSaveWithAssetGuard(payload, onSuccessClose) {
    const U = JDIH.Utils;
    U.setLoading(true, 'Menyimpan data akun pegawai...');
    try {
      await JDIH.API.call('upsert_user', payload);
      U.showToast('Data akun & mandat pegawai berhasil disimpan!', 'success');
      if (typeof onSuccessClose === 'function') onSuccessClose();
      await loadUsers();
    } catch (err) {
      U.setLoading(false);
      const msg = String(err.message || '');
      // Tangkap blokir Asset Clearance Guard saat menonaktifkan pegawai yang masih pegang aset DIPAKAI
      if (payload.status_aktif === 'TIDAK' && /aset|clearance|dipakai|inventaris/i.test(msg)) {
        const allowForce = confirm(
          '🚨 ASSET CLEARANCE GUARD (PENCEGAHAN ASET TERBAWA MUTASI/PENSIUN)\n\n' +
          msg + '\n\n' +
          'Disarankan: Klik BATAL lalu buka tab "SDM -> 7. Aset & STNK Pegawai" untuk mengembalikan/mengalihkan aset terlebih dahulu.\n\n' +
          'Klik OK hanya jika Anda sebagai Super Admin ingin MENONAKTIFKAN PAKSA (Override akan dicatat di Audit Log).'
        );
        if (allowForce) {
          payload.force_deactivate_with_assets = true;
          await submitUserSaveWithAssetGuard(payload, onSuccessClose);
        }
        return;
      }
      U.showToast(msg || 'Gagal menyimpan akun pengguna.', 'error');
    } finally {
      U.setLoading(false);
    }
  }

  async function handleToggleUserStatus(u) {
    const isActive = String(u.status_aktif || 'YA').toUpperCase() === 'YA';
    const nextStatus = isActive ? 'TIDAK' : 'YA';
    const verb = isActive ? 'nonaktifkan' : 'aktifkan kembali';
    if (!confirm('Anda yakin ingin me-' + verb + ' akun "' + u.nama_lengkap + '" (' + u.username_nip + ')?')) return;

    await submitUserSaveWithAssetGuard({
      user_id: u.user_id,
      username_nip: u.username_nip,
      nama_lengkap: u.nama_lengkap,
      jabatan: u.jabatan || '',
      klaster_unit: u.klaster_unit || '',
      role: u.role || 'KARYAWAN',
      status_aktif: nextStatus,
      email: u.email || '',
      no_hp: u.no_hp || '',
      flag_verifikator_sdm: u.flag_verifikator_sdm || 'TIDAK',
      flag_brankas_statis: u.flag_brankas_statis || 'TIDAK',
      flag_editor_data_dasar: u.flag_editor_data_dasar || 'TIDAK'
    }, null);
  }

  async function handleResetPassword(u) {
    const U = JDIH.Utils;
    const newPwd = prompt('Masukkan kata sandi baru untuk ' + u.nama_lengkap + ' (' + u.username_nip + ')\nMinimal 6 karakter:');
    if (newPwd === null) return;
    if (newPwd.trim().length < 6) {
      U.showToast('Kata sandi minimal 6 karakter.', 'warning');
      return;
    }
    U.setLoading(true, 'Mengatur ulang kata sandi...');
    try {
      await JDIH.API.call('upsert_user', {
        user_id: u.user_id,
        username_nip: u.username_nip,
        nama_lengkap: u.nama_lengkap,
        role: u.role,
        status_aktif: u.status_aktif || 'YA',
        password: newPwd.trim(),
        flag_verifikator_sdm: u.flag_verifikator_sdm || 'TIDAK',
        flag_brankas_statis: u.flag_brankas_statis || 'TIDAK',
        flag_editor_data_dasar: u.flag_editor_data_dasar || 'TIDAK'
      });
      U.showToast('Kata sandi ' + u.nama_lengkap + ' berhasil direset!', 'success');
    } catch (err) {
      U.showToast(err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  function downloadUsersCsvTemplate() {
    const csv = [
      'username_nip;nama_lengkap;jabatan;klaster_unit;role;password;email;no_hp;flag_verifikator_sdm;flag_brankas_statis;flag_editor_data_dasar',
      '198501012010011001;dr. Budi Santoso;Dokter Ahli Madya;Klaster 3 - Usia Dewasa dan Lansia;KARYAWAN;Puskesmas123!;budi@contoh.id;081234567890;TIDAK;TIDAK;TIDAK',
      '199005122015032002;Siti Aminah, S.KM;Pengelola Kepegawaian TU;Klaster 1 - Manajemen;KARYAWAN;Puskesmas123!;siti@contoh.id;081234567891;YA;YA;YA'
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Template_Impor_Pegawai_JDIH_v4.csv';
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
        if (lines.length < 2) throw new Error('File CSV kosong atau tidak memiliki baris data.');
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
            password: o.password || 'Puskesmas123!',
            email: o.email || '',
            no_hp: o.no_hp || '',
            flag_verifikator_sdm: (o.flag_verifikator_sdm || 'TIDAK').toUpperCase() === 'YA' ? 'YA' : 'TIDAK',
            flag_brankas_statis: (o.flag_brankas_statis || 'TIDAK').toUpperCase() === 'YA' ? 'YA' : 'TIDAK',
            flag_editor_data_dasar: (o.flag_editor_data_dasar || 'TIDAK').toUpperCase() === 'YA' ? 'YA' : 'TIDAK'
          };
        }).filter(function (r) { return r.username_nip && r.nama_lengkap; });

        if (rows.length === 0) throw new Error('Tidak ditemukan baris valid dengan kolom username_nip dan nama_lengkap.');
        if (!confirm('Impor massal ' + rows.length + ' akun pegawai dari file "' + f.name + '"?\nNIP yang sudah terdaftar akan dilewati / diperbarui sesuai aturan backend.')) return;

        U.setLoading(true, 'Mengimpor ' + rows.length + ' akun pegawai...');
        const res = await JDIH.API.call('import_users_batch', { users: rows }, { timeoutMs: 90000 });
        U.showToast('Impor selesai! Ditambahkan: ' + (res.created || 0) + ', Diperbarui: ' + (res.updated || 0) + ', Dilewati: ' + (res.skipped || 0), 'success');
        await loadUsers();
      } catch (err) {
        U.showToast('Gagal impor CSV: ' + err.message, 'error');
      } finally {
        U.setLoading(false);
      }
    });
    inp.click();
  }

  /**
   * ==========================================================================
   * 2. STRUKTUR ORGANISASI 2-TINGKAT DINAMIS (KLASTER/BIDANG -> SUB-UNIT)
   * ==========================================================================
   */
  async function loadOrgTab() {
    const box = document.getElementById('superOrgContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const yr = JDIH.State.activeYear || new Date().getFullYear();

    box.innerHTML = '<div class="empty-state">⏳ Memuat struktur organisasi tahun ' + yr + '...</div>';
    try {
      const res = await JDIH.API.call('list_org_units', { tahun: yr });
      state.orgUnits = res.units || [];
      const level1 = state.orgUnits.filter(function (u) { return Number(u.level) === 1; });

      const parentOpts = '<option value="">-- (Tingkat 1: Bidang / Klaster Utama) --</option>' +
        level1.map(function (p) {
          return '<option value="' + U.escapeHtml(p.unit_id) + '">' + U.escapeHtml(p.nama_unit) + '</option>';
        }).join('');

      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">➕ Tambah / Edit Unit Organisasi (Tahun ' + yr + ')</h4></div>',
        '  <div class="card-body">',
        '    <form id="superOrgForm" class="form-grid-3">',
        '      <input type="hidden" id="orgEditId" value="">',
        '      <div class="form-group"><label class="form-label">Induk Unit (Kosongkan untuk Level 1)</label><select id="orgParentId" class="select">' + parentOpts + '</select></div>',
        '      <div class="form-group"><label class="form-label">Nama Bidang/Klaster atau Sub-Unit *</label><input type="text" id="orgNama" class="input" required placeholder="Misal: Klaster 2 - Ibu dan Anak / Poli KIA"></div>',
        '      <div class="form-group"><label class="form-label">Urutan &amp; Simpan</label><div style="display:flex;gap:6px;"><input type="number" id="orgUrut" class="input" style="width:76px;" value="10"><button type="submit" class="btn btn-primary" style="flex:1;">💾 Simpan Unit</button></div></div>',
        '    </form>',
        '  </div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header"><h4 class="card-title">🏛️ Pohon Struktur Organisasi Aktif (' + state.orgUnits.length + ' Unit — Tahun ' + yr + ')</h4></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table">',
        '    <thead><tr><th>Tingkat</th><th>Nama Unit / Sub-Unit</th><th>Induk</th><th>Urutan</th><th>Aksi</th></tr></thead>',
        '    <tbody>',
        state.orgUnits.length > 0 ? state.orgUnits.map(function (u) {
          const parentObj = state.orgUnits.find(function (p) { return p.unit_id === u.parent_id; });
          const isL1 = Number(u.level) === 1;
          return '<tr><td><span class="badge ' + (isL1 ? 'badge-akred' : 'badge-draf') + '">Level ' + u.level + '</span></td>' +
            '<td>' + (isL1 ? '<strong>' + U.escapeHtml(u.nama_unit) + '</strong>' : '↳ ' + U.escapeHtml(u.nama_unit)) + '</td>' +
            '<td>' + U.escapeHtml(parentObj ? parentObj.nama_unit : '-') + '</td>' +
            '<td>' + (u.urutan || 0) + '</td>' +
            '<td><button type="button" class="btn btn-outline btn-xs" data-org-edit="' + U.escapeHtml(u.unit_id) + '">✏️</button> <button type="button" class="btn btn-danger btn-xs" data-org-del="' + U.escapeHtml(u.unit_id) + '">🗑️</button></td></tr>';
        }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px;">Belum ada unit organisasi.</td></tr>',
        '    </tbody>',
        '  </table></div></div>',
        '</div>'
      ].join('');

      box.querySelectorAll('button[data-org-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const u = state.orgUnits.find(function (x) { return x.unit_id === b.dataset.orgEdit; });
          if (!u) return;
          box.querySelector('#orgEditId').value = u.unit_id;
          box.querySelector('#orgParentId').value = u.parent_id || '';
          box.querySelector('#orgNama').value = u.nama_unit || '';
          box.querySelector('#orgUrut').value = u.urutan || 10;
        });
      });

      box.querySelectorAll('button[data-org-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Hapus unit organisasi ini?')) return;
          U.setLoading(true, 'Menghapus unit organisasi...');
          try {
            await JDIH.API.call('delete_org_unit', { unit_id: b.dataset.orgDel, tahun: yr });
            U.showToast('Unit organisasi dihapus.', 'success');
            JDIH.API.clearAllBrowserCaches();
            await loadOrgTab();
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });

      box.querySelector('#superOrgForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        const pid = box.querySelector('#orgParentId').value;
        U.setLoading(true, 'Menyimpan unit organisasi...');
        try {
          await JDIH.API.call('upsert_org_unit', {
            unit_id: box.querySelector('#orgEditId').value,
            parent_id: pid,
            level: pid ? 2 : 1,
            nama_unit: box.querySelector('#orgNama').value.trim(),
            urutan: Number(box.querySelector('#orgUrut').value || 10),
            tahun: yr
          });
          U.showToast('Struktur organisasi disimpan!', 'success');
          JDIH.API.clearAllBrowserCaches();
          await loadOrgTab();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * ==========================================================================
   * 3. MASTER REFERENSI DOKUMEN JDIH
   * ==========================================================================
   */
  async function loadReferensi() {
    const box = document.getElementById('superRefContainer');
    if (!box) return;
    const U = JDIH.Utils;

    box.innerHTML = '<div class="empty-state">⏳ Memuat master referensi dokumen...</div>';
    try {
      const res = await JDIH.API.call('list_referensi', {});
      state.referensi = res.items || [];

      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">➕ Tambah Item Referensi Master</h4></div>',
        '  <div class="card-body">',
        '    <form id="superRefForm" class="form-grid-3">',
        '      <div class="form-group"><label class="form-label">Kategori Referensi *</label><select id="refKat" class="select"><option value="JENIS_DOKUMEN">JENIS_DOKUMEN</option><option value="KATEGORI_PUBLIK">KATEGORI_PUBLIK</option><option value="LOKASI_SIMPAN">LOKASI_SIMPAN</option></select></div>',
        '      <div class="form-group"><label class="form-label">Nilai / Label *</label><input type="text" id="refVal" class="input" required placeholder="Misal: SOP / SK Kepala / Pedoman"></div>',
        '      <div class="form-group" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-primary" style="width:100%;">💾 Tambah Referensi</button></div>',
        '    </form>',
        '  </div>',
        '</div>',
        '<div class="card"><div class="card-body"><div class="table-wrap"><table class="data-table">',
        '  <thead><tr><th>Kategori</th><th>Nilai Referensi</th><th>Aktif</th><th>Hapus</th></tr></thead>',
        '  <tbody>',
        state.referensi.map(function (r) {
          return '<tr><td><code>' + U.escapeHtml(r.kategori) + '</code></td><td><strong>' + U.escapeHtml(r.nilai) + '</strong></td><td>' + U.escapeHtml(r.aktif || 'YA') + '</td>' +
            '<td><button type="button" class="btn btn-danger btn-xs" data-ref-del="' + U.escapeHtml(r.ref_id || r.nilai) + '" data-ref-kat="' + U.escapeHtml(r.kategori) + '">🗑️</button></td></tr>';
        }).join(''),
        '  </tbody></table></div></div></div>'
      ].join('');

      box.querySelector('#superRefForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan referensi...');
        try {
          await JDIH.API.call('upsert_referensi', {
            kategori: box.querySelector('#refKat').value,
            nilai: box.querySelector('#refVal').value.trim(),
            aktif: 'YA'
          });
          U.showToast('Referensi berhasil ditambahkan!', 'success');
          JDIH.API.clearAllBrowserCaches();
          await loadReferensi();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelectorAll('button[data-ref-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Hapus item referensi ini?')) return;
          U.setLoading(true, 'Menghapus referensi...');
          try {
            await JDIH.API.call('delete_referensi', { ref_id: b.dataset.refDel, kategori: b.dataset.refKat });
            U.showToast('Referensi dihapus.', 'success');
            JDIH.API.clearAllBrowserCaches();
            await loadReferensi();
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * ==========================================================================
   * 4. LOG AUDIT GLOBAL LINTAS 4 PILAR
   * ==========================================================================
   */
  async function loadAudit() {
    const box = document.getElementById('superAuditContainer');
    if (!box) return;
    const U = JDIH.Utils;

    box.innerHTML = '<div class="empty-state">⏳ Memuat jejak audit sistem lintas pilar...</div>';
    try {
      const res = await JDIH.API.call('list_audit_logs', { limit: 250 });
      state.auditLogs = res.logs || [];

      box.innerHTML = [
        '<div class="card">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">📜 Jejak Audit Keamanan &amp; Aktivitas Lintas Pilar (' + state.auditLogs.length + ' entri terbaru)</h4></div>',
        '    <div style="display:flex;gap:6px;"><input type="text" id="auditSearch" class="input" style="width:230px;" placeholder="Cari pelaku, aksi, ID dokumen..."><button type="button" class="btn btn-accent btn-sm" id="btnAuditCsv">📊 Ekspor CSV</button></div>',
        '  </div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table">',
        '    <thead><tr><th>Waktu</th><th>Pelaku &amp; Role</th><th>Aksi</th><th>Target / ID</th><th>Detail Keterangan</th></tr></thead>',
        '    <tbody id="superAuditTbody"></tbody>',
        '  </table></div></div>',
        '</div>'
      ].join('');

      function paintAudit() {
        const q = (box.querySelector('#auditSearch')?.value || '').trim().toLowerCase();
        const list = state.auditLogs.filter(function (a) {
          if (!q) return true;
          return [a.timestamp, a.actor_name, a.actor_nip, a.action, a.target_id, a.detail].join(' ').toLowerCase().indexOf(q) !== -1;
        });
        const tbody = box.querySelector('#superAuditTbody');
        tbody.innerHTML = list.length > 0 ? list.map(function (a) {
          return '<tr><td style="white-space:nowrap;font-size:12px;">' + U.escapeHtml(a.timestamp || '-') + '</td>' +
            '<td><strong>' + U.escapeHtml(a.actor_name || '-') + '</strong><div class="form-hint">' + U.escapeHtml(a.actor_nip || '') + ' • ' + U.escapeHtml(a.actor_role || '') + '</div></td>' +
            '<td><code>' + U.escapeHtml(a.action || '-') + '</code></td>' +
            '<td><code>' + U.escapeHtml(a.target_id || '-') + '</code></td>' +
            '<td style="font-size:12.5px;">' + U.escapeHtml(a.detail || '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px;">Tidak ada log audit sesuai filter.</td></tr>';
      }

      paintAudit();
      box.querySelector('#auditSearch').addEventListener('input', paintAudit);
      box.querySelector('#btnAuditCsv').addEventListener('click', function () {
        const header = ['timestamp', 'actor_nip', 'actor_name', 'actor_role', 'action', 'target_id', 'detail'];
        const lines = [header.join(';')].concat(state.auditLogs.map(function (a) {
          return header.map(function (k) { return '"' + String(a[k] || '').replace(/"/g, '""') + '"'; }).join(';');
        }));
        const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'Audit_Log_Puskesmas_' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(link);
        link.click();
        link.remove();
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * ==========================================================================
   * 5. PENGATURAN SISTEM, NOTIFIKASI PROAKTIF & MULTI-DRIVE SHARDS
   * ==========================================================================
   */
  async function loadSettings() {
    const box = document.getElementById('adminSettingsContainer');
    if (!box) return;
    const U = JDIH.Utils;

    box.innerHTML = '<div class="empty-state">⏳ Memuat pengaturan sistem &amp; penyimpanan Drive Shards...</div>';
    try {
      const [setRes, shardRes] = await Promise.all([
        JDIH.API.call('get_settings', {}),
        JDIH.API.call('list_drive_shards', {}).catch(function () { return { shards: [] }; })
      ]);
      state.settings = setRes.settings || {};
      state.shards = shardRes.shards || [];
      const s = state.settings;

      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">⚙️ Identitas Instansi &amp; Pengaturan Notifikasi Proaktif</h4></div>',
        '  <div class="card-body">',
        '    <form id="superSettingsForm">',
        '      <div class="form-grid-2">',
        '        <div class="form-group"><label class="form-label">Nama Instansi / Puskesmas</label><input type="text" id="stInstansi" class="input" value="' + U.escapeHtml(s.INSTANSI_NAMA || JDIH.CONFIG.INSTANSI_NAMA || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">Alamat Instansi</label><input type="text" id="stAlamat" class="input" value="' + U.escapeHtml(s.INSTANSI_ALAMAT || '') + '"></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Nama Kepala Puskesmas (untuk Kop/TTD)</label><input type="text" id="stKapusNama" class="input" value="' + U.escapeHtml(s.KAPUS_NAMA || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">NIP Kepala Puskesmas</label><input type="text" id="stKapusNip" class="input" value="' + U.escapeHtml(s.KAPUS_NIP || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">Email Pengingat Otomatis (pisah koma)</label><input type="text" id="stEmailNotif" class="input" value="' + U.escapeHtml(s.NOTIF_EMAILS || '') + '" placeholder="tu@puskesmas.id"></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Batas Peringatan Dokumen (Hari)</label><input type="number" id="stExpDays" class="input" value="' + Number(s.EXPIRY_WARNING_DAYS || 60) + '"></div>',
        '        <div class="form-group"><label class="form-label">Label Organisasi Tingkat 1</label><input type="text" id="stOrgL1" class="input" value="' + U.escapeHtml(s.ORG_LABEL_1 || 'Klaster') + '"></div>',
        '        <div class="form-group"><label class="form-label">Label Organisasi Tingkat 2</label><input type="text" id="stOrgL2" class="input" value="' + U.escapeHtml(s.ORG_LABEL_2 || 'Sub-Unit / Program') + '"></div>',
        '      </div>',
        '      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">',
        '        <button type="submit" class="btn btn-primary">💾 Simpan Pengaturan Sistem</button>',
        '        <button type="button" class="btn btn-outline" id="btnRunMaintNow">🔄 Jalankan Sinkronisasi &amp; Cek Peringatan Harian</button>',
        '      </div>',
        '    </form>',
        '  </div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header"><h4 class="card-title">💾 Konfigurasi Multi-Drive Storage Shards (' + state.shards.length + ')</h4></div>',
        '  <div class="card-body">',
        '    <div class="table-wrap"><table class="data-table">',
        '      <thead><tr><th>Shard / Tahun</th><th>Folder ID Google Drive</th><th>Status</th><th>Uji Koneksi</th></tr></thead>',
        '      <tbody>',
        state.shards.length > 0 ? state.shards.map(function (sh) {
          return '<tr><td><strong>' + U.escapeHtml(sh.shard_key || sh.tahun || '-') + '</strong></td>' +
            '<td><code>' + U.escapeHtml(sh.folder_id || '-') + '</code></td>' +
            '<td><span class="badge ' + (sh.aktif === 'YA' ? 'badge-aktif' : 'badge-inaktif') + '">' + U.escapeHtml(sh.aktif || 'YA') + '</span></td>' +
            '<td><button type="button" class="btn btn-outline btn-xs" data-test-shard="' + U.escapeHtml(sh.folder_id || '') + '">🔌 Tes Folder</button></td></tr>';
        }).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:14px;">Menggunakan Folder Drive Bawaan dari Script Properties.</td></tr>',
        '      </tbody>',
        '    </table></div>',
        '  </div>',
        '</div>'
      ].join('');

      box.querySelector('#superSettingsForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan pengaturan instansi...');
        try {
          await JDIH.API.call('save_settings', {
            settings: {
              INSTANSI_NAMA: box.querySelector('#stInstansi').value.trim(),
              INSTANSI_ALAMAT: box.querySelector('#stAlamat').value.trim(),
              KAPUS_NAMA: box.querySelector('#stKapusNama').value.trim(),
              KAPUS_NIP: box.querySelector('#stKapusNip').value.trim(),
              NOTIF_EMAILS: box.querySelector('#stEmailNotif').value.trim(),
              EXPIRY_WARNING_DAYS: Number(box.querySelector('#stExpDays').value || 60),
              ORG_LABEL_1: box.querySelector('#stOrgL1').value.trim() || 'Klaster',
              ORG_LABEL_2: box.querySelector('#stOrgL2').value.trim() || 'Sub-Unit / Program'
            }
          });
          JDIH.API.clearAllBrowserCaches();
          U.showToast('Pengaturan sistem berhasil disimpan!', 'success');
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelector('#btnRunMaintNow').addEventListener('click', async function () {
        U.setLoading(true, 'Menjalankan pemeriksaan harian & pembersihan cache...');
        try {
          await JDIH.API.call('run_daily_maintenance', {});
          JDIH.API.clearAllBrowserCaches();
          U.showToast('Sinkronisasi & pemeriksaan harian selesai dijalankan!', 'success');
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelectorAll('button[data-test-shard]').forEach(function (b) {
        b.addEventListener('click', async function () {
          U.setLoading(true, 'Menguji koneksi folder Drive...');
          try {
            const r = await JDIH.API.call('test_drive_shard', { folder_id: b.dataset.testShard });
            U.showToast('Koneksi Drive OK: ' + (r.folder_name || b.dataset.testShard), 'success');
          } catch (err) { U.showToast('Gagal akses Drive: ' + err.message, 'error'); } finally { U.setLoading(false); }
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
