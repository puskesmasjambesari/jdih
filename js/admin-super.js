/**
 * ============================================================================
 * FILE: js/admin-super.js (Versi Utuh v3.2 Final)
 * Panel Khusus Super Admin:
 * 1. Kotak Sampah (Restore & Hard Delete + Reference Guard)
 * 2. Manajemen Pengguna (RBAC + Impor Pegawai Massal via CSV)
 * 3. Manajemen Tahun & Rollover (Multi-Standar + Multi-Struktur Unit)
 * 4. Standar Akreditasi Multi-Versi & Pengelola Crosswalk Standar (CRUD + CSV)
 * 5. Struktur Bidang/Klaster & Sub-Unit/Program Hirarkis Multi-Tahun
 * 6. Referensi Master + Pengelola Kode Klasifikasi Permendagri 83/2022 & Kode Unit
 * 7. Audit Log (Dokumen & Global)
 * 8. Kesehatan Sistem + Notifikasi Proaktif H-30 (Email/Telegram) + Multi-Drive Shard
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;
  let reloadGlobalCb = null;

  function setReloadCallback(cb) {
    reloadGlobalCb = cb;
  }

  /**
   * 1. KOTAK SAMPAH (RECYCLE BIN: RESTORE & HARD DELETE)
   */
  async function loadTrashTab() {
    const box = document.getElementById('superTrashContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">Memuat Kotak Sampah tahun ' + JDIH.State.activeYear + '...</div>';
    try {
      const res = await JDIH.API.call('list_documents', { mode: 'trash' });
      const items = res.documents || [];
      if (items.length === 0) {
        box.innerHTML = '<div class="empty-state">🗑️ Kotak Sampah tahun ' + JDIH.State.activeYear + ' kosong.</div>';
        return;
      }
      box.innerHTML = '<div class="table-wrap"><table class="data-table"><thead><tr><th>Nomor</th><th>Judul</th><th>Dihapus Oleh / Waktu</th><th>Catatan</th><th>Aksi Super Admin</th></tr></thead><tbody>' +
        items.map(function (d) {
          return '<tr><td><span class="doc-number">' + U.escapeHtml(d.nomor_dokumen || '-') + '</span></td>' +
            '<td><strong>' + U.escapeHtml(d.judul_dokumen) + '</strong><div class="form-hint">' + U.escapeHtml(d.klaster) + (d.sub_unit_program ? ' › ' + U.escapeHtml(d.sub_unit_program) : '') + '</div></td>' +
            '<td>' + U.escapeHtml(d.deleted_by || '-') + '<div class="form-hint">' + U.formatDateTimeID(d.deleted_at) + '</div></td>' +
            '<td>' + U.escapeHtml(d.keterangan_perubahan || '-') + '</td>' +
            '<td><div style="display:flex;gap:5px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-success btn-xs" data-tr="restore" data-id="' + U.escapeHtml(d.doc_id) + '">♻️ Pulihkan</button>' +
            '<button type="button" class="btn btn-danger btn-xs" data-tr="hard" data-id="' + U.escapeHtml(d.doc_id) + '">🔥 Hapus Permanen</button>' +
            '</div></td></tr>';
        }).join('') + '</tbody></table></div>';

      box.querySelectorAll('button[data-tr]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          const act = btn.dataset.tr;
          const id = btn.dataset.id;
          if (act === 'hard' && !confirm('PERINGATAN: Hapus permanen baris dokumen ini? (File Drive tetap dilindungi Reference Guard jika masih dipakai tahun lain).')) return;
          U.setLoading(true, act === 'restore' ? 'Memulihkan dokumen...' : 'Menghapus permanen...');
          try {
            await JDIH.API.call(act === 'restore' ? 'restore_document' : 'hard_delete_document', { doc_id: id });
            U.showToast(act === 'restore' ? 'Dokumen berhasil dipulihkan.' : 'Dokumen dihapus permanen.', 'success');
            await loadTrashTab();
            if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * 2. MANAJEMEN PENGGUNA (RBAC + IMPOR PEGAWAI MASSAL CSV)
   */
  async function loadUsersTab() {
    const box = document.getElementById('superUsersContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const orgMeta = JDIH.API.getOrgMeta();
    box.innerHTML = '<div class="empty-state">Memuat daftar pengguna...</div>';
    try {
      const res = await JDIH.API.call('list_users', {});
      const users = res.users || [];
      box.innerHTML = [
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">',
        '  <strong>Total Akun Terdaftar: ' + users.length + '</strong>',
        '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        '    <button type="button" class="btn btn-accent btn-sm" id="btnBulkImportUsersModal">📥 Impor Pegawai Massal (CSV)</button>',
        '    <button type="button" class="btn btn-primary btn-sm" id="btnAddUserModal">➕ Tambah Pengguna Baru</button>',
        '  </div>',
        '</div>',
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Username / NIP</th><th>Nama &amp; Jabatan</th><th>' + U.escapeHtml(orgMeta.label1) + '/Unit</th><th>Role &amp; Plafon Akses</th><th>Status</th><th>Login Terakhir</th><th>Aksi</th></tr></thead><tbody>',
        users.map(function (u) {
          return '<tr><td><code>' + U.escapeHtml(u.username_nip) + '</code></td>' +
            '<td><strong>' + U.escapeHtml(u.nama_lengkap) + '</strong><div class="form-hint">' + U.escapeHtml(u.jabatan || '-') + '</div></td>' +
            '<td>' + U.escapeHtml(u.klaster_unit || '-') + '</td>' +
            '<td><span class="badge ' + (u.role === 'SUPER_ADMIN' ? 'badge-akred' : (u.role === 'ADMIN' ? 'badge-draf' : 'badge-inaktif')) + '">' + U.escapeHtml(u.role) + '</span> ' +
            '<span class="badge badge-rdows">' + U.escapeHtml(u.level_akses) + '</span></td>' +
            '<td><span class="badge ' + (u.status_akun === 'AKTIF' ? 'badge-aktif' : 'badge-kadaluarsa') + '">' + U.escapeHtml(u.status_akun) + '</span></td>' +
            '<td><span class="form-hint">' + U.formatDateTimeID(u.last_login) + '</span></td>' +
            '<td><button type="button" class="btn btn-outline btn-xs" data-edit-usr="' + U.escapeHtml(u.user_id) + '">✏️ Edit / Reset Sandi</button></td></tr>';
        }).join(''),
        '</tbody></table></div>'
      ].join('');

      box.querySelector('#btnAddUserModal').addEventListener('click', function () { openUserFormModal(null); });
      box.querySelector('#btnBulkImportUsersModal').addEventListener('click', openBulkImportUsersModal);
      box.querySelectorAll('button[data-edit-usr]').forEach(function (b) {
        b.addEventListener('click', function () {
          const usr = users.find(function (x) { return x.user_id === b.dataset.editUsr; });
          if (usr) openUserFormModal(usr);
        });
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>';
    }
  }

  function openBulkImportUsersModal() {
    const U = JDIH.Utils;
    const orgMeta = JDIH.API.getOrgMeta();
    const firstUnit = (JDIH.API.getOrgLevel1List()[0] || {}).nama_unit || 'Klaster 1 - Manajemen';

    let modal = document.getElementById('superBulkUserModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'superBulkUserModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    modal.innerHTML = [
      '<div class="modal-box" style="max-width:620px;">',
      '  <div class="modal-header"><h3>📥 Impor Akun Pegawai Massal via CSV (Maks. 300 baris)</h3><button type="button" class="modal-close" id="closeBuM">&times;</button></div>',
      '  <form id="superBulkUserForm">',
      '    <div class="modal-body">',
      '      <div style="padding:10px 12px;border-radius:8px;background:#f0f9ff;border:1px solid #bae6fd;margin-bottom:12px;font-size:12.5px;line-height:1.55;">',
      '        <strong>Format Kolom CSV:</strong> <code>username_nip, nama_lengkap, jabatan, klaster_unit, role, level_akses, password</code><br>',
      '        • <code>role</code>: <code>KARYAWAN</code>, <code>ADMIN</code>, atau <code>SUPER_ADMIN</code> (default: KARYAWAN).<br>',
      '        • <code>level_akses</code>: <code>BIASA</code>, <code>TERBATAS</code>, <code>RAHASIA</code>, atau <code>SANGAT_RAHASIA</code>.<br>',
      '        • Username/NIP yang sudah terdaftar otomatis <strong>dilewati</strong> (tidak menimpa akun lama).<br>',
      '        <button type="button" class="btn btn-outline btn-xs" id="btnDlUserCsvTpl" style="margin-top:6px;">⬇️ Unduh Template CSV Pegawai</button>',
      '      </div>',
      '      <div class="form-group">',
      '        <label class="form-label">Sandi Bawaan (Jika kolom password di CSV dikosongkan — min. 8 karakter)</label>',
      '        <input type="text" id="buDefaultPwd" class="input" placeholder="Misal: Puskesmas#2026" value="Puskesmas#2026">',
      '      </div>',
      '      <div class="form-group">',
      '        <label class="form-label">Pilih File CSV Daftar Pegawai *</label>',
      '        <input type="file" id="buCsvFile" class="input" accept=".csv,text/csv" required>',
      '        <div id="buPreviewHint" class="form-hint"></div>',
      '      </div>',
      '      <div id="buResultArea" class="hidden"></div>',
      '    </div>',
      '    <div class="modal-footer">',
      '      <button type="button" class="btn btn-outline" id="cancelBuM">Tutup</button>',
      '      <button type="submit" class="btn btn-primary" id="btnSubmitBuM">📤 Impor Pegawai Sekarang</button>',
      '    </div>',
      '  </form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    let parsedRows = [];

    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeBuM').addEventListener('click', closeFn);
    modal.querySelector('#cancelBuM').addEventListener('click', closeFn);

    modal.querySelector('#btnDlUserCsvTpl').addEventListener('click', function () {
      const tpl = [
        'username_nip,nama_lengkap,jabatan,klaster_unit,role,level_akses,password',
        '199001012020011001,dr. Budi Santoso,Dokter Umum,' + firstUnit + ',KARYAWAN,TERBATAS,Puskesmas#2026',
        '199205122021022002,Siti Aminah A.Md.Keb,Bidan Pelaksana,' + firstUnit + ',KARYAWAN,TERBATAS,',
        '198807152019031003,Ahmad Fauzi S.KM,PJ Mutu ' + orgMeta.label1 + ',' + firstUnit + ',ADMIN,TERBATAS,AdminMutu#2026'
      ].join('\r\n');
      const blob = new Blob(['\uFEFF' + tpl], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'Template_Impor_Pegawai_JDIH.csv';
      a.click();
    });

    modal.querySelector('#buCsvFile').addEventListener('change', async function () {
      const file = this.files && this.files[0];
      const hintEl = modal.querySelector('#buPreviewHint');
      parsedRows = [];
      if (!file) { hintEl.textContent = ''; return; }
      try {
        const text = await file.text();
        parsedRows = parseSimpleCsvToObjects(text);
        hintEl.innerHTML = '<span style="color:var(--success);font-weight:700;">✅ Terbaca ' + parsedRows.length + ' baris calon pegawai dari file CSV.</span>';
      } catch (err) {
        hintEl.innerHTML = '<span style="color:var(--danger);font-weight:700;">⛔ ' + U.escapeHtml(err.message) + '</span>';
      }
    });

    modal.querySelector('#superBulkUserForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (parsedRows.length === 0) {
        U.showToast('Pilih file CSV yang berisi minimal 1 baris data pegawai.', 'warning');
        return;
      }
      const btn = modal.querySelector('#btnSubmitBuM');
      btn.disabled = true;
      U.setLoading(true, 'Mengimpor ' + parsedRows.length + ' akun pegawai ke database...');
      try {
        const res = await JDIH.API.call('bulk_import_users', {
          users: parsedRows,
          default_password: modal.querySelector('#buDefaultPwd').value.trim()
        }, { timeoutMs: 90000 });

        const area = modal.querySelector('#buResultArea');
        area.className = res.error_count > 0 ? 'detect-status detect-warn' : 'detect-status detect-ok';
        area.innerHTML = '<div><strong>Hasil Impor Massal:</strong> ✅ Ditambahkan: <strong>' + res.created_count + '</strong> | ⏭️ Dilewati (Duplikat): <strong>' + res.skipped_duplicates + '</strong> | ⚠️ Gagal Validasi: <strong>' + res.error_count + '</strong>' +
          ((res.errors && res.errors.length > 0) ? '<div style="margin-top:6px;font-size:12px;">' + res.errors.map(U.escapeHtml).join('<br>') + '</div>' : '') + '</div>';
        area.classList.remove('hidden');

        U.showToast('Impor selesai: ' + res.created_count + ' akun baru dibuat.', 'success');
        await loadUsersTab();
      } catch (err) {
        U.showToast(err.message || 'Gagal mengimpor pegawai.', 'error');
      } finally {
        U.setLoading(false);
        btn.disabled = false;
      }
    });
  }

  function openUserFormModal(user) {
    const U = JDIH.Utils;
    const isEdit = Boolean(user);
    const orgMeta = JDIH.API.getOrgMeta();
    const level1List = JDIH.API.getOrgLevel1List();

    const curUnit = user ? String(user.klaster_unit || '') : '';
    let matchedUnit = false;
    let klasterOpts = level1List.map(function (k) {
      const sel = curUnit === k.nama_unit ? ' selected' : '';
      if (sel) matchedUnit = true;
      return '<option value="' + U.escapeHtml(k.nama_unit) + '"' + sel + '>' + U.escapeHtml(k.nama_unit) + '</option>';
    }).join('');
    if (curUnit && !matchedUnit) {
      klasterOpts += '<option value="' + U.escapeHtml(curUnit) + '" selected>' + U.escapeHtml(curUnit) + '</option>';
    }

    let modal = document.getElementById('superUserModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'superUserModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    modal.innerHTML = [
      '<div class="modal-box">',
      '  <div class="modal-header"><h3>' + (isEdit ? '✏️ Edit Pengguna' : '➕ Tambah Pengguna Baru') + '</h3><button type="button" class="modal-close" id="closeUsrM">&times;</button></div>',
      '  <form id="superUserForm"><div class="modal-body">',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Username / NIP *</label><input type="text" id="uNip" class="input" required ' + (isEdit ? 'disabled ' : '') + 'value="' + U.escapeHtml(user ? user.username_nip : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Nama Lengkap *</label><input type="text" id="uNama" class="input" required value="' + U.escapeHtml(user ? user.nama_lengkap : '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Jabatan</label><input type="text" id="uJabatan" class="input" value="' + U.escapeHtml(user ? user.jabatan : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">' + U.escapeHtml(orgMeta.label1) + ' / Unit</label><select id="uKlaster" class="select">' + klasterOpts + '</select></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Role</label><select id="uRole" class="select"><option value="KARYAWAN"' + (!user || user.role === 'KARYAWAN' ? ' selected' : '') + '>KARYAWAN</option><option value="ADMIN"' + (user && user.role === 'ADMIN' ? ' selected' : '') + '>ADMIN BIASA</option><option value="SUPER_ADMIN"' + (user && user.role === 'SUPER_ADMIN' ? ' selected' : '') + '>SUPER ADMIN</option></select></div>',
      '      <div class="form-group"><label class="form-label">Plafon Level Akses</label><select id="uLevel" class="select"><option value="BIASA"' + (user && user.level_akses === 'BIASA' ? ' selected' : '') + '>BIASA</option><option value="TERBATAS"' + (!user || user.level_akses === 'TERBATAS' ? ' selected' : '') + '>TERBATAS</option><option value="RAHASIA"' + (user && user.level_akses === 'RAHASIA' ? ' selected' : '') + '>RAHASIA</option><option value="SANGAT_RAHASIA"' + (user && user.level_akses === 'SANGAT_RAHASIA' ? ' selected' : '') + '>SANGAT RAHASIA</option></select></div>',
      '      <div class="form-group"><label class="form-label">Status Akun</label><select id="uStatus" class="select"><option value="AKTIF"' + (!user || user.status_akun === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="NONAKTIF"' + (user && user.status_akun === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>',
      '    </div>',
      '    <div class="form-hint" style="margin-bottom:10px;">Catatan keamanan: Admin Biasa hanya dapat membuat/mengubah dokumen maksimal setara <strong>Plafon Level Akses</strong> miliknya.</div>',
      '    <div class="form-group"><label class="form-label">' + (isEdit ? 'Reset Kata Sandi (Kosongkan jika tidak diubah, min. 8 karakter)' : 'Kata Sandi Awal (min. 8 karakter) *') + '</label><input type="password" id="uPwd" class="input" ' + (isEdit ? '' : 'required minlength="8"') + '></div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelUsrM">Batal</button><button type="submit" class="btn btn-primary">💾 Simpan Pengguna</button></div></form>',
      '</div>'
    ].join('');
    modal.classList.remove('hidden');

    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeUsrM').addEventListener('click', closeFn);
    modal.querySelector('#cancelUsrM').addEventListener('click', closeFn);

    modal.querySelector('#superUserForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      U.setLoading(true, 'Menyimpan data pengguna...');
      try {
        const pwd = modal.querySelector('#uPwd').value;
        const payload = {
          username_nip: modal.querySelector('#uNip').value.trim(),
          nama_lengkap: modal.querySelector('#uNama').value.trim(),
          jabatan: modal.querySelector('#uJabatan').value.trim(),
          klaster_unit: modal.querySelector('#uKlaster').value,
          role: modal.querySelector('#uRole').value,
          level_akses: modal.querySelector('#uLevel').value,
          status_akun: modal.querySelector('#uStatus').value
        };
        if (isEdit) {
          payload.user_id = user.user_id;
          if (pwd) payload.new_password = pwd;
          await JDIH.API.call('update_user', payload);
        } else {
          payload.password = pwd;
          await JDIH.API.call('create_user', payload);
        }
        U.showToast('Data pengguna tersimpan.', 'success');
        closeFn();
        await loadUsersTab();
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });
  }

  /**
   * 3. MANAJEMEN TAHUN & REPLIKASI ROLLOVER (MULTI-STANDAR & MULTI-STRUKTUR UNIT)
   */
  function loadYearsTab() {
    const box = document.getElementById('superYearsContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const years = JDIH.State.years || [];
    const standards = JDIH.State.standards || [];
    const orgs = (JDIH.State.orgStructures && JDIH.State.orgStructures.length > 0)
      ? JDIH.State.orgStructures
      : [{ org_structure_id: 'ORG_ILP_2023', nama_struktur: 'Struktur Klaster ILP (Default)', label_level_1: 'Klaster' }];

    const maxYear = years.length > 0 ? Math.max.apply(null, years.map(function (y) { return Number(y.tahun); })) : new Date().getFullYear();

    const yearRows = years.map(function (y) {
      const isLocked = y.status_tahun === 'ARSIP_TERKUNCI';
      const curOrgId = y.org_structure_id || 'ORG_ILP_2023';
      const orgSelectHtml = '<div style="display:flex;gap:4px;align-items:center;">' +
        '<select class="select yr-org-sel" data-yr="' + y.tahun + '" style="padding:4px 6px;font-size:12px;"' + (isLocked ? ' disabled' : '') + '>' +
        orgs.map(function (o) {
          const sel = o.org_structure_id === curOrgId ? ' selected' : '';
          return '<option value="' + U.escapeHtml(o.org_structure_id) + '"' + sel + '>' + U.escapeHtml(o.org_structure_id + ' (' + o.label_level_1 + ')') + '</option>';
        }).join('') +
        '</select>' +
        (!isLocked ? '<button type="button" class="btn btn-outline btn-xs" data-bind-org="' + y.tahun + '" title="Simpan perubahan struktur unit tahun ini">💾</button>' : '') +
        '</div>';

      return '<tr><td><strong>' + y.tahun + '</strong></td>' +
        '<td><code>' + U.escapeHtml(y.standard_id) + '</code></td>' +
        '<td>' + orgSelectHtml + '</td>' +
        '<td>' + y.jumlah_dokumen + ' dokumen</td>' +
        '<td><span class="badge ' + (isLocked ? 'badge-inaktif' : 'badge-aktif') + '">' + U.escapeHtml(y.status_tahun) + '</span></td>' +
        '<td><button type="button" class="btn btn-outline btn-xs" data-lock-yr="' + y.tahun + '" data-next="' + (isLocked ? 'AKTIF' : 'ARSIP_TERKUNCI') + '">' +
        (isLocked ? '🔓 Buka Kunci' : '🔒 Kunci Arsip') + '</button></td></tr>';
    }).join('');

    const srcYearOpts = years.map(function (y) { return '<option value="' + y.tahun + '">' + y.tahun + ' (' + y.jumlah_dokumen + ' dok)</option>'; }).join('');
    const stdOpts = standards.map(function (s) { return '<option value="' + U.escapeHtml(s.standard_id) + '">' + U.escapeHtml(s.standard_id + ' — ' + s.nama_standar) + '</option>'; }).join('');
    const orgOpts = orgs.map(function (o) { return '<option value="' + U.escapeHtml(o.org_structure_id) + '">' + U.escapeHtml(o.org_structure_id + ' — ' + o.nama_struktur + ' (' + o.label_level_1 + ')') + '</option>'; }).join('');

    box.innerHTML = [
      '<div class="card" style="margin-bottom:16px;"><div class="card-header"><h4 class="card-title">📅 Daftar Database Spreadsheet per Tahun</h4></div>',
      '<div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Tahun</th><th>Standar Akreditasi</th><th>Struktur Bidang/Klaster</th><th>Dokumen</th><th>Status</th><th>Kontrol</th></tr></thead><tbody>' + yearRows + '</tbody></table></div></div></div>',
      '<div class="card"><div class="card-header"><h4 class="card-title">🚀 Replikasi / Rollover ke Tahun Baru (Filter Otomatis Non-Kadaluarsa • 0 MB Duplikasi Drive)</h4></div>',
      '<div class="card-body">',
      '  <div class="form-grid-2">',
      '    <div class="form-group"><label class="form-label">Tahun Sumber Replikasi</label><select id="roSourceYear" class="select">' + srcYearOpts + '</select></div>',
      '    <div class="form-group"><label class="form-label">Tahun Baru Tujuan</label><input type="number" id="roTargetYear" class="input" value="' + (maxYear + 1) + '"></div>',
      '  </div>',
      '  <div class="form-grid-2">',
      '    <div class="form-group"><label class="form-label">Standar Akreditasi Tahun Baru</label><select id="roTargetStd" class="select">' + stdOpts + '</select></div>',
      '    <div class="form-group"><label class="form-label">Struktur Bidang/Klaster Tahun Baru</label><select id="roTargetOrg" class="select">' + orgOpts + '</select></div>',
      '  </div>',
      '  <div style="display:flex;gap:16px;flex-wrap:wrap;margin:8px 0 12px 0;">',
      '    <label style="cursor:pointer;"><input type="checkbox" id="roIncludeDrafts"> Ikut bawa dokumen berstatus DRAF</label>',
      '    <label style="cursor:pointer;"><input type="checkbox" id="roLockSource" checked> Kunci tahun sumber menjadi ARSIP_TERKUNCI setelah selesai</label>',
      '  </div>',
      '  <button type="button" class="btn btn-primary" id="btnPreviewRollover">🔍 Pratinjau Hasil Filter Replikasi</button>',
      '  <div id="rolloverPreviewArea" class="hidden"></div>',
      '</div></div>'
    ].join('');

    box.querySelectorAll('button[data-bind-org]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const yr = Number(b.dataset.bindOrg);
        const sel = box.querySelector('.yr-org-sel[data-yr="' + yr + '"]');
        if (!sel) return;
        U.setLoading(true, 'Menyimpan struktur unit untuk tahun ' + yr + '...');
        try {
          await JDIH.API.call('bind_year_org_structure', { tahun: yr, org_structure_id: sel.value });
          U.showToast('Struktur unit tahun ' + yr + ' diperbarui menjadi ' + sel.value, 'success');
          if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
          loadYearsTab();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    });

    box.querySelectorAll('button[data-lock-yr]').forEach(function (b) {
      b.addEventListener('click', async function () {
        U.setLoading(true, 'Memperbarui status kunci tahun...');
        try {
          await JDIH.API.call('toggle_year_lock', { tahun: Number(b.dataset.lockYr), status_tahun: b.dataset.next });
          U.showToast('Status tahun ' + b.dataset.lockYr + ' diubah menjadi ' + b.dataset.next, 'success');
          if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
          loadYearsTab();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    });

    box.querySelector('#btnPreviewRollover').addEventListener('click', async function () {
      const payload = {
        source_year: Number(box.querySelector('#roSourceYear').value),
        target_year: Number(box.querySelector('#roTargetYear').value),
        target_standard_id: box.querySelector('#roTargetStd').value,
        target_org_structure_id: box.querySelector('#roTargetOrg').value,
        include_drafts: box.querySelector('#roIncludeDrafts').checked,
        lock_source_year: box.querySelector('#roLockSource').checked
      };
      U.setLoading(true, 'Menghitung pratinjau replikasi...');
      try {
        const pv = await JDIH.API.call('preview_year_rollover', payload);
        const pvBox = box.querySelector('#rolloverPreviewArea');
        pvBox.className = 'rollover-preview-box';
        pvBox.innerHTML = [
          '<h4 style="margin:0 0 8px 0;color:var(--primary);">📊 Hasil Pratinjau Rollover ' + pv.source_year + ' → ' + pv.target_year + '</h4>',
          '<ul style="margin:0 0 12px 18px;padding:0;line-height:1.7;">',
          '  <li>Total dokumen di tahun sumber: <strong>' + pv.total_source_docs + '</strong></li>',
          '  <li style="color:var(--success);"><strong>Akan direplikasi (Aktif &amp; Tidak Kadaluarsa): ' + pv.will_carry_over + ' dokumen</strong> (termasuk Draf: ' + pv.drafts_carried + ')</li>',
          '  <li style="color:var(--danger);">Disaring keluar (Kadaluarsa / Habis sebelum 1 Jan ' + pv.target_year + '): ' + pv.excluded_expired + '</li>',
          '  <li>Disaring keluar (Inaktif / Dihapus / Draf): ' + (pv.excluded_inactive_or_deleted + pv.excluded_drafts) + '</li>',
          '  <li>Tambahan ruang Google Drive: <strong>0 MB</strong> (Zero File Duplication + Reference Guard aktif)</li>',
          (pv.is_standard_changed
            ? '<li style="color:var(--purple);"><strong>Pergantian Standar Akreditasi:</strong> ' + U.escapeHtml(pv.source_standard_id) + ' → ' + U.escapeHtml(pv.target_standard_id) + ' (Auto-padanan Crosswalk: ' + pv.auto_mapped_crosswalk + ', Perlu pemetaan ulang: ' + pv.need_manual_remapping + ')</li>'
            : '<li>Standar Akreditasi tetap: <strong>' + U.escapeHtml(pv.target_standard_id) + '</strong></li>'),
          (pv.is_org_structure_changed
            ? '<li style="color:var(--primary);"><strong>Pergantian Struktur Bidang/Klaster:</strong> ' + U.escapeHtml(pv.source_org_structure_id) + ' → ' + U.escapeHtml(pv.target_org_structure_id) + ' (data tahun lama tetap utuh sesuai struktur lama).</li>'
            : '<li>Struktur Bidang/Klaster tetap: <strong>' + U.escapeHtml(pv.target_org_structure_id) + '</strong></li>'),
          '</ul>',
          '<button type="button" class="btn btn-success" id="btnExecRollover">✅ Eksekusi Replikasi Tahun ' + pv.target_year + ' Sekarang</button>'
        ].join('');

        pvBox.querySelector('#btnExecRollover').addEventListener('click', async function () {
          if (!confirm('Buat database Spreadsheet baru DB_DOKUMEN_' + pv.target_year + ' dengan ' + pv.will_carry_over + ' dokumen?')) return;
          U.setLoading(true, 'Membuat Spreadsheet tahun ' + pv.target_year + ' & menyalin data...');
          try {
            const done = await JDIH.API.call('execute_year_rollover', payload, { timeoutMs: 90000 });
            U.showToast('Rollover tahun ' + done.target_year + ' berhasil (' + done.replicated_docs + ' dokumen)!', 'success');
            JDIH.API.setSelectedYear(done.target_year);
            if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
            loadYearsTab();
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });
  }

  /**
   * 4. MANAJEMEN STANDAR AKREDITASI MULTI-VERSI & PENGELOLA CROSSWALK
   */
  async function loadStandardsTab() {
    const box = document.getElementById('superStandardsContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const standards = JDIH.State.standards || [];

    box.innerHTML = '<div class="empty-state">Memuat Standar Akreditasi &amp; Tabel Crosswalk...</div>';

    let crosswalkEntries = [];
    try {
      const cwRes = await JDIH.API.call('list_crosswalk', {});
      crosswalkEntries = cwRes.entries || [];
    } catch (e) {}

    const rows = standards.map(function (s) {
      return '<tr><td><code>' + U.escapeHtml(s.standard_id) + '</code></td><td><strong>' + U.escapeHtml(s.nama_standar) + '</strong><div class="form-hint">' + U.escapeHtml(s.dasar_hukum) + '</div></td>' +
        '<td>' + U.escapeHtml((s.label_hirarki || []).join(' → ')) + '</td><td><span class="badge badge-aktif">' + U.escapeHtml(s.status_standar) + '</span></td></tr>';
    }).join('');

    const stdOptionsHtml = standards.map(function (s) {
      return '<option value="' + U.escapeHtml(s.standard_id) + '">' + U.escapeHtml(s.standard_id) + '</option>';
    }).join('');

    const cwRows = crosswalkEntries.length > 0 ? crosswalkEntries.map(function (c, i) {
      return '<tr>' +
        '<td><code>' + U.escapeHtml(c.from_standard_id) + '</code></td>' +
        '<td><span class="badge badge-inaktif">' + U.escapeHtml(c.from_code.toUpperCase()) + '</span></td>' +
        '<td style="text-align:center;">→</td>' +
        '<td><code>' + U.escapeHtml(c.to_standard_id) + '</code></td>' +
        '<td><span class="badge badge-akred">' + U.escapeHtml(c.to_code.toUpperCase()) + '</span></td>' +
        '<td>' + U.escapeHtml(c.catatan_padanan || '-') + '</td>' +
        '<td><button type="button" class="btn btn-danger btn-xs" data-cw-del="' + i + '">🗑️</button></td>' +
        '</tr>';
    }).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">Belum ada padanan kode (Crosswalk) antar-standar.</td></tr>';

    box.innerHTML = [
      '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">🏅 Standar Akreditasi Terdaftar (Multi-Versi)</h4>',
      '<button type="button" class="btn btn-outline btn-sm" id="btnDlStdTemplate">⬇️ Unduh Template CSV Standar Baru</button></div>',
      '<div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>ID Standar</th><th>Nama &amp; Dasar Hukum</th><th>Hirarki Level</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div></div></div>',

      '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">📥 Impor Standar Akreditasi Baru (Antisipasi KMK Masa Depan — Tanpa Ubah Kode)</h4></div>',
      '<div class="card-body"><form id="formImportStd">',
      '  <div class="form-grid-3">',
      '    <div class="form-group"><label class="form-label">ID Standar Baru *</label><input type="text" id="stdIdNew" class="input" placeholder="Misal: STD_KMK_2028_ILP" required></div>',
      '    <div class="form-group"><label class="form-label">Nama Standar *</label><input type="text" id="stdNamaNew" class="input" placeholder="Standar Akreditasi Puskesmas ILP 2028" required></div>',
      '    <div class="form-group"><label class="form-label">Dasar Hukum</label><input type="text" id="stdHukumNew" class="input" placeholder="KMK Nomor ..."></div>',
      '  </div>',
      '  <div class="form-grid-2">',
      '    <div class="form-group"><label class="form-label">Label 5 Level Hirarki (pisah koma)</label><input type="text" id="stdLabelsNew" class="input" value="Bab, Standar, Kriteria, Elemen Penilaian, Sub-Bukti"></div>',
      '    <div class="form-group"><label class="form-label">File CSV Master Instrumen *</label><input type="file" id="stdCsvFile" class="input" accept=".csv" required></div>',
      '  </div>',
      '  <button type="submit" class="btn btn-primary">📤 Impor Standar Baru ke Database</button>',
      '</form></div></div>',

      '<div class="card"><div class="card-header"><div><h4 class="card-title">🔀 Pengelola Crosswalk Standar (Padanan Otomatis Kode EP Saat Ganti Standar)</h4><div class="form-hint">Saat Rollover berganti standar akreditasi, dokumen yang kodenya tercantum di tabel ini akan otomatis dipetakan ke kode standar baru.</div></div>',
      '<button type="button" class="btn btn-outline btn-sm" id="btnDlCwTemplate">⬇️ Template CSV Crosswalk</button></div>',
      '<div class="card-body">',
      '  <form id="formAddCrosswalk" style="padding:12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);margin-bottom:14px;">',
      '    <div style="font-weight:700;color:var(--primary);margin-bottom:8px;">Tambah 1 Padanan Kode Crosswalk</div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Dari Standar Lama</label><select id="cwFromStd" class="select">' + stdOptionsHtml + '</select></div>',
      '      <div class="form-group"><label class="form-label">Kode EP Lama *</label><input type="text" id="cwFromCode" class="input" required placeholder="Misal: 5.2.1.a"></div>',
      '      <div class="form-group"><label class="form-label">Ke Standar Baru</label><select id="cwToStd" class="select">' + stdOptionsHtml + '</select></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Kode EP Baru *</label><input type="text" id="cwToCode" class="input" required placeholder="Misal: 4.1.2.b"></div>',
      '      <div class="form-group"><label class="form-label">Catatan Padanan</label><input type="text" id="cwNote" class="input" placeholder="Opsional..."></div>',
      '      <div class="form-group" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-primary" style="width:100%;">➕ Tambah Padanan</button></div>',
      '    </div>',
      '  </form>',
      '  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:12px;">',
      '    <strong style="font-size:13px;">Atau Impor Massal CSV Crosswalk:</strong>',
      '    <input type="file" id="cwCsvFile" class="input" accept=".csv" style="width:auto;">',
      '    <button type="button" class="btn btn-accent btn-sm" id="btnImportCwCsv">📤 Impor CSV Crosswalk</button>',
      '  </div>',
      '  <div class="table-wrap"><table class="data-table"><thead><tr><th>Standar Lama</th><th>Kode Lama</th><th></th><th>Standar Baru</th><th>Kode Baru</th><th>Catatan</th><th>Hapus</th></tr></thead><tbody>' + cwRows + '</tbody></table></div>',
      '</div></div>'
    ].join('');

    box.querySelector('#btnDlStdTemplate').addEventListener('click', function () {
      const tpl = [
        'node_code,parent_code,level,sort_order,judul_ringkas,uraian_lengkap,metode_rdows,klaster_rekomendasi',
        '1,,1,10,BAB I - Contoh Bab Baru,Uraian Bab I,,Klaster 1 - Manajemen',
        '1.1,1,2,20,Standar 1.1 Contoh Standar,Uraian Standar 1.1,,Klaster 1 - Manajemen',
        '1.1.1,1.1,3,30,Kriteria 1.1.1 Contoh Kriteria,Uraian Kriteria 1.1.1,,Klaster 1 - Manajemen',
        '1.1.1.a,1.1.1,4,40,EP 1.1.1.a Contoh Elemen Penilaian,"Ditetapkan kebijakan ...","R, D, W",Klaster 1 - Manajemen'
      ].join('\r\n');
      const blob = new Blob(['\uFEFF' + tpl], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'Template_Master_Standar_Akreditasi.csv';
      a.click();
    });

    box.querySelector('#btnDlCwTemplate').addEventListener('click', function () {
      const tpl = [
        'from_standard_id,from_code,to_standard_id,to_code,catatan_padanan',
        'STD_KMK_165_2023,1.2.2.c,STD_KMK_2028_ILP,1.1.3.a,Pengendalian dokumen tetap setara',
        'STD_KMK_165_2023,5.5.1.a,STD_KMK_2028_ILP,5.3.1.a,Program PPI setara'
      ].join('\r\n');
      const blob = new Blob(['\uFEFF' + tpl], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'Template_Crosswalk_Standar.csv';
      a.click();
    });

    box.querySelector('#formImportStd').addEventListener('submit', async function (e) {
      e.preventDefault();
      const file = box.querySelector('#stdCsvFile').files[0];
      if (!file) return;
      U.setLoading(true, 'Memparsing CSV & mengimpor standar baru...');
      try {
        const text = await file.text();
        const nodes = parseSimpleCsvToObjects(text);
        const res = await JDIH.API.call('import_standard', {
          standard_id: box.querySelector('#stdIdNew').value.trim(),
          nama_standar: box.querySelector('#stdNamaNew').value.trim(),
          dasar_hukum: box.querySelector('#stdHukumNew').value.trim(),
          label_hirarki: box.querySelector('#stdLabelsNew').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean),
          nodes: nodes
        }, { timeoutMs: 90000 });
        U.showToast('Berhasil mengimpor standar ' + res.standard_id + ' (' + res.imported_nodes + ' node)!', 'success');
        if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
        await loadStandardsTab();
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });

    box.querySelector('#formAddCrosswalk').addEventListener('submit', async function (e) {
      e.preventDefault();
      U.setLoading(true, 'Menyimpan padanan Crosswalk...');
      try {
        await JDIH.API.call('save_crosswalk', {
          entries: [{
            from_standard_id: box.querySelector('#cwFromStd').value,
            from_code: box.querySelector('#cwFromCode').value.trim(),
            to_standard_id: box.querySelector('#cwToStd').value,
            to_code: box.querySelector('#cwToCode').value.trim(),
            catatan_padanan: box.querySelector('#cwNote').value.trim()
          }]
        });
        U.showToast('Padanan Crosswalk berhasil ditambahkan.', 'success');
        await loadStandardsTab();
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });

    box.querySelector('#btnImportCwCsv').addEventListener('click', async function () {
      const file = box.querySelector('#cwCsvFile').files[0];
      if (!file) { U.showToast('Pilih file CSV Crosswalk terlebih dahulu.', 'warning'); return; }
      U.setLoading(true, 'Mengimpor CSV Crosswalk...');
      try {
        const text = await file.text();
        const entries = parseSimpleCsvToObjects(text);
        const res = await JDIH.API.call('save_crosswalk', { entries: entries });
        U.showToast('Berhasil mengimpor ' + res.inserted + ' baris Crosswalk.', 'success');
        await loadStandardsTab();
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });

    box.querySelectorAll('button[data-cw-del]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const entry = crosswalkEntries[Number(b.dataset.cwDel)];
        if (!entry || !confirm('Hapus padanan ' + entry.from_code + ' → ' + entry.to_code + '?')) return;
        U.setLoading(true, 'Menghapus padanan Crosswalk...');
        try {
          await JDIH.API.call('delete_crosswalk', {
            from_standard_id: entry.from_standard_id,
            from_code: entry.from_code,
            to_standard_id: entry.to_standard_id,
            to_code: entry.to_code
          });
          U.showToast('Padanan Crosswalk dihapus.', 'success');
          await loadStandardsTab();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    });
  }

  /**
   * 5. STRUKTUR BIDANG / KLASTER & SUB-UNIT / PROGRAM (HIRARKIS MULTI-TAHUN)
   */
  async function loadOrgTab(selectedOrgId) {
    const box = document.getElementById('superOrgContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">Memuat Struktur Bidang/Klaster &amp; Sub-Unit/Program...</div>';

    try {
      const listRes = await JDIH.API.call('list_org_structures', {});
      const structures = listRes.structures || [];
      JDIH.State.orgStructures = structures;

      if (structures.length === 0) {
        box.innerHTML = '<div class="detect-status detect-warn">Belum ada Struktur Organisasi terdaftar. Jalankan <code>jalankanMigrasiPatch2()</code> di Google Apps Script terlebih dahulu.</div>';
        return;
      }

      const activeOrgMeta = JDIH.API.getOrgMeta();
      const targetSid = selectedOrgId || activeOrgMeta.org_structure_id || structures[0].org_structure_id;
      const treeRes = await JDIH.API.call('get_org_structure_admin', { org_structure_id: targetSid });
      const meta = treeRes.structure || structures[0];
      const level1List = treeRes.level1 || [];
      const lbl1 = meta.label_level_1 || 'Klaster';
      const lbl2 = meta.label_level_2 || 'Sub Unit / Program';

      const structOpts = structures.map(function (s) {
        const sel = s.org_structure_id === meta.org_structure_id ? ' selected' : '';
        return '<option value="' + U.escapeHtml(s.org_structure_id) + '"' + sel + '>' +
          U.escapeHtml(s.org_structure_id + ' — ' + s.nama_struktur + ' [' + s.label_level_1 + ' › ' + s.label_level_2 + ']') + '</option>';
      }).join('');

      const treeCardsHtml = level1List.length > 0 ? level1List.map(function (u1) {
        const subs = u1.sub_units || [];
        const subRows = subs.length > 0 ? subs.map(function (u2) {
          return '<tr>' +
            '<td style="width:110px;"><code>' + U.escapeHtml(u2.kode_unit) + '</code></td>' +
            '<td><strong>' + U.escapeHtml(u2.nama_unit) + '</strong>' + (u2.keterangan ? '<div class="form-hint">' + U.escapeHtml(u2.keterangan) + '</div>' : '') + '</td>' +
            '<td style="width:70px;text-align:center;">' + u2.urutan + '</td>' +
            '<td style="width:90px;"><span class="badge ' + (u2.aktif === 'YA' ? 'badge-aktif' : 'badge-inaktif') + '">' + (u2.aktif === 'YA' ? 'AKTIF' : 'NONAKTIF') + '</span></td>' +
            '<td style="width:155px;"><div style="display:flex;gap:4px;">' +
            '<button type="button" class="btn btn-outline btn-xs" data-org-edit="' + U.escapeHtml(u2.unit_id) + '">✏️ Edit</button>' +
            '<button type="button" class="btn btn-danger btn-xs" data-org-del="' + U.escapeHtml(u2.unit_id) + '" data-org-lvl="2">🗑️ Hapus</button>' +
            '</div></td></tr>';
        }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);font-size:12.5px;">Belum ada ' + U.escapeHtml(lbl2) + ' di bawah ' + U.escapeHtml(u1.nama_unit) + '.</td></tr>';

        return [
          '<div class="card" style="margin-bottom:12px;border-left:4px solid var(--primary);">',
          '  <div class="card-header" style="background:var(--bg-subtle);">',
          '    <div>',
          '      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">',
          '        <code>' + U.escapeHtml(u1.kode_unit) + '</code>',
          '        <strong style="font-size:14.5px;color:var(--primary);">' + U.escapeHtml(u1.nama_unit) + '</strong>',
          '        <span class="badge ' + (u1.aktif === 'YA' ? 'badge-aktif' : 'badge-inaktif') + '">' + (u1.aktif === 'YA' ? 'AKTIF' : 'NONAKTIF') + '</span>',
          '        <span class="badge badge-rdows">' + subs.length + ' ' + U.escapeHtml(lbl2) + '</span>',
          '      </div>',
          (u1.keterangan ? '<div class="form-hint" style="margin-top:2px;">' + U.escapeHtml(u1.keterangan) + '</div>' : ''),
          '    </div>',
          '    <div style="display:flex;gap:5px;flex-wrap:wrap;">',
          '      <button type="button" class="btn btn-accent btn-xs" data-org-addsub="' + U.escapeHtml(u1.unit_id) + '">➕ Tambah ' + U.escapeHtml(lbl2) + '</button>',
          '      <button type="button" class="btn btn-outline btn-xs" data-org-edit="' + U.escapeHtml(u1.unit_id) + '">✏️ Edit</button>',
          '      <button type="button" class="btn btn-danger btn-xs" data-org-del="' + U.escapeHtml(u1.unit_id) + '" data-org-lvl="1" data-sub-cnt="' + subs.length + '">🗑️ Hapus</button>',
          '    </div>',
          '  </div>',
          '  <div class="card-body" style="padding:10px 14px;">',
          '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Kode</th><th>Nama ' + U.escapeHtml(lbl2) + '</th><th>Urut</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' + subRows + '</tbody></table></div>',
          '  </div>',
          '</div>'
        ].join('');
      }).join('') : '<div class="empty-state">Belum ada ' + U.escapeHtml(lbl1) + ' pada versi struktur ini. Klik tombol tambah di atas.</div>';

      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">🏛️ Kelola Struktur Bidang / Klaster &amp; Sub-Unit Multi-Tahun</h4><div class="form-hint">Sifatnya sama seperti Standar Akreditasi: dapat diubah labelnya atau dibuat versi struktur baru bila kebijakan berubah di tahun mendatang.</div></div>',
        '    <button type="button" class="btn btn-primary btn-sm" id="btnNewOrgVersion">➕ Buat Versi Struktur Baru</button>',
        '  </div>',
        '  <div class="card-body">',
        '    <div class="form-group" style="margin-bottom:14px;">',
        '      <label class="form-label">Pilih Versi Struktur yang Dikelola:</label>',
        '      <select id="selOrgStructureVer" class="select">' + structOpts + '</select>',
        '    </div>',
        '    <form id="formOrgMeta" style="padding:12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);">',
        '      <div style="font-weight:700;color:var(--primary);margin-bottom:8px;">Pengaturan Label Dinamis — <code>' + U.escapeHtml(meta.org_structure_id) + '</code></div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Nama Struktur *</label><input type="text" id="orgMetaNama" class="input" required value="' + U.escapeHtml(meta.nama_struktur) + '"></div>',
        '        <div class="form-group"><label class="form-label">Label Level 1 (Induk) *</label><input type="text" id="orgMetaLbl1" class="input" required placeholder="Contoh: Klaster atau Bidang" value="' + U.escapeHtml(lbl1) + '"></div>',
        '        <div class="form-group"><label class="form-label">Label Level 2 (Anak) *</label><input type="text" id="orgMetaLbl2" class="input" required placeholder="Contoh: Sub Unit / Program" value="' + U.escapeHtml(lbl2) + '"></div>',
        '      </div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group" style="grid-column:span 2;"><label class="form-label">Keterangan</label><input type="text" id="orgMetaKet" class="input" value="' + U.escapeHtml(meta.keterangan || '') + '"></div>',
        '        <div class="form-group" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-primary" style="width:100%;">💾 Simpan Label &amp; Info</button></div>',
        '      </div>',
        '      <div class="form-hint">Tip: Mengubah Label Level 1 dari <strong>Klaster</strong> menjadi <strong>Bidang</strong> otomatis memperbarui judul tombol filter, formulir unggah, Pohon Akreditasi, AI Assistant, dan kop Daftar Induk Dokumen (DID).</div>',
        '    </form>',
        '  </div>',
        '</div>',
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">',
        '  <h4 style="margin:0;color:var(--primary);">Daftar Hirarki ' + U.escapeHtml(lbl1) + ' &amp; ' + U.escapeHtml(lbl2) + ' (' + level1List.length + ' ' + U.escapeHtml(lbl1) + ')</h4>',
        '  <button type="button" class="btn btn-primary btn-sm" id="btnAddOrgLevel1">➕ Tambah ' + U.escapeHtml(lbl1) + ' Baru</button>',
        '</div>',
        treeCardsHtml
      ].join('');

      box.querySelector('#selOrgStructureVer').addEventListener('change', function (e) { loadOrgTab(e.target.value); });
      box.querySelector('#btnNewOrgVersion').addEventListener('click', function () { openCreateOrgStructureModal(structures); });

      box.querySelector('#formOrgMeta').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan perubahan label struktur...');
        try {
          await JDIH.API.call('update_org_structure_meta', {
            org_structure_id: meta.org_structure_id,
            nama_struktur: box.querySelector('#orgMetaNama').value.trim(),
            label_level_1: box.querySelector('#orgMetaLbl1').value.trim(),
            label_level_2: box.querySelector('#orgMetaLbl2').value.trim(),
            keterangan: box.querySelector('#orgMetaKet').value.trim()
          });
          U.showToast('Label struktur berhasil diperbarui!', 'success');
          if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
          await loadOrgTab(meta.org_structure_id);
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelector('#btnAddOrgLevel1').addEventListener('click', function () { openOrgUnitModal(meta, 1, null, null); });

      box.querySelectorAll('button[data-org-addsub]').forEach(function (b) {
        b.addEventListener('click', function () {
          const parentUnit = level1List.find(function (x) { return x.unit_id === b.dataset.orgAddsub; });
          if (parentUnit) openOrgUnitModal(meta, 2, null, parentUnit);
        });
      });

      box.querySelectorAll('button[data-org-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const unit = (treeRes.units || []).find(function (x) { return x.unit_id === b.dataset.orgEdit; });
          if (!unit) return;
          const parentUnit = unit.level === 2
            ? level1List.find(function (x) { return x.unit_id === unit.parent_id; })
            : null;
          openOrgUnitModal(meta, unit.level, unit, parentUnit);
        });
      });

      box.querySelectorAll('button[data-org-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          const uid = b.dataset.orgDel;
          const lvl = Number(b.dataset.orgLvl || 1);
          const subCnt = Number(b.dataset.subCnt || 0);
          const unit = (treeRes.units || []).find(function (x) { return x.unit_id === uid; });
          const msg = lvl === 1 && subCnt > 0
            ? 'Hapus ' + lbl1 + ' "' + (unit ? unit.nama_unit : uid) + '" beserta seluruh ' + subCnt + ' ' + lbl2 + ' di bawahnya?\n(Dokumen yang sudah terlanjur memakai nama ini tetap aman sebagai data historis).'
            : 'Hapus "' + (unit ? unit.nama_unit : uid) + '"?';
          if (!confirm(msg)) return;
          U.setLoading(true, 'Menghapus unit...');
          try {
            await JDIH.API.call('delete_org_unit', {
              org_structure_id: meta.org_structure_id,
              unit_id: uid,
              cascade: lvl === 1
            });
            U.showToast('Unit berhasil dihapus.', 'success');
            if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
            await loadOrgTab(meta.org_structure_id);
          } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
        });
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>';
    }
  }

  function openOrgUnitModal(meta, level, unit, parentUnit) {
    const U = JDIH.Utils;
    const isEdit = Boolean(unit);
    const lbl1 = meta.label_level_1 || 'Klaster';
    const lbl2 = meta.label_level_2 || 'Sub Unit / Program';
    const typeLabel = level === 1 ? lbl1 : lbl2;

    let modal = document.getElementById('superOrgUnitModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'superOrgUnitModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    modal.innerHTML = [
      '<div class="modal-box" style="max-width:520px;">',
      '  <div class="modal-header"><h3>' + (isEdit ? '✏️ Edit ' : '➕ Tambah ') + U.escapeHtml(typeLabel) + '</h3><button type="button" class="modal-close" id="closeOrgUM">&times;</button></div>',
      '  <form id="superOrgUnitForm"><div class="modal-body">',
      (level === 2 && parentUnit
        ? '<div class="detect-status detect-ok" style="margin-bottom:10px;">Induk ' + U.escapeHtml(lbl1) + ': <strong>' + U.escapeHtml(parentUnit.nama_unit) + '</strong></div>'
        : ''),
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Kode Singkat *</label><input type="text" id="ouKode" class="input" required placeholder="Misal: B1 atau B1-MUTU" value="' + U.escapeHtml(unit ? unit.kode_unit : '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Urutan Tampil</label><input type="number" id="ouUrut" class="input" value="' + (unit ? unit.urutan : (level === 1 ? 700 : 10)) + '"></div>',
      '    </div>',
      '    <div class="form-group"><label class="form-label">Nama ' + U.escapeHtml(typeLabel) + ' *</label><input type="text" id="ouNama" class="input" required placeholder="Masukkan nama lengkap..." value="' + U.escapeHtml(unit ? unit.nama_unit : '') + '"></div>',
      '    <div class="form-group"><label class="form-label">Keterangan / Lingkup Tugas</label><textarea id="ouKet" class="textarea" placeholder="Opsional...">' + U.escapeHtml(unit ? unit.keterangan : '') + '</textarea></div>',
      '    <div class="form-group"><label class="form-label">Status</label><select id="ouAktif" class="select"><option value="YA"' + (!unit || unit.aktif === 'YA' ? ' selected' : '') + '>AKTIF (Tampil di pilihan)</option><option value="TIDAK"' + (unit && unit.aktif === 'TIDAK' ? ' selected' : '') + '>NONAKTIF (Disembunyikan)</option></select></div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelOrgUM">Batal</button><button type="submit" class="btn btn-primary">💾 Simpan ' + U.escapeHtml(typeLabel) + '</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeOrgUM').addEventListener('click', closeFn);
    modal.querySelector('#cancelOrgUM').addEventListener('click', closeFn);

    modal.querySelector('#superOrgUnitForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      U.setLoading(true, 'Menyimpan unit...');
      try {
        await JDIH.API.call('upsert_org_unit', {
          org_structure_id: meta.org_structure_id,
          unit_id: unit ? unit.unit_id : '',
          parent_id: level === 2 && parentUnit ? parentUnit.unit_id : '',
          level: level,
          kode_unit: modal.querySelector('#ouKode').value.trim(),
          nama_unit: modal.querySelector('#ouNama').value.trim(),
          keterangan: modal.querySelector('#ouKet').value.trim(),
          aktif: modal.querySelector('#ouAktif').value,
          urutan: Number(modal.querySelector('#ouUrut').value || 10)
        });
        U.showToast(typeLabel + ' berhasil disimpan.', 'success');
        closeFn();
        if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
        await loadOrgTab(meta.org_structure_id);
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });
  }

  function openCreateOrgStructureModal(existingStructures) {
    const U = JDIH.Utils;
    let modal = document.getElementById('superOrgCreateModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'superOrgCreateModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const cloneOpts = '<option value="">— Mulai Kosong (Susun dari Awal) —</option>' +
      (existingStructures || []).map(function (s) {
        return '<option value="' + U.escapeHtml(s.org_structure_id) + '">Salin dari: ' + U.escapeHtml(s.org_structure_id + ' (' + s.nama_struktur + ')') + '</option>';
      }).join('');

    modal.innerHTML = [
      '<div class="modal-box" style="max-width:540px;">',
      '  <div class="modal-header"><h3>➕ Buat Versi Struktur Organisasi Baru</h3><button type="button" class="modal-close" id="closeOrgCM">&times;</button></div>',
      '  <form id="superOrgCreateForm"><div class="modal-body">',
      '    <div class="form-group"><label class="form-label">ID Struktur Baru *</label><input type="text" id="ocId" class="input" required placeholder="Misal: ORG_BIDANG_2028"></div>',
      '    <div class="form-group"><label class="form-label">Nama Struktur *</label><input type="text" id="ocNama" class="input" required placeholder="Misal: Struktur Bidang Puskesmas 2028"></div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Label Level 1 *</label><input type="text" id="ocLbl1" class="input" required value="Bidang" placeholder="Bidang / Klaster / Bagian"></div>',
      '      <div class="form-group"><label class="form-label">Label Level 2 *</label><input type="text" id="ocLbl2" class="input" required value="Sub Unit / Program" placeholder="Sub Bidang / Program / Poli"></div>',
      '    </div>',
      '    <div class="form-group"><label class="form-label">Salin Isi Unit Awal (Opsional)</label><select id="ocClone" class="select">' + cloneOpts + '</select></div>',
      '    <div class="form-group"><label class="form-label">Keterangan</label><textarea id="ocKet" class="textarea" placeholder="Dasar regulasi / catatan perubahan kebijakan..."></textarea></div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelOrgCM">Batal</button><button type="submit" class="btn btn-primary">💾 Buat Versi Struktur</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeOrgCM').addEventListener('click', closeFn);
    modal.querySelector('#cancelOrgCM').addEventListener('click', closeFn);

    modal.querySelector('#superOrgCreateForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      U.setLoading(true, 'Membuat versi struktur organisasi baru...');
      try {
        const res = await JDIH.API.call('create_org_structure', {
          org_structure_id: modal.querySelector('#ocId').value.trim(),
          nama_struktur: modal.querySelector('#ocNama').value.trim(),
          label_level_1: modal.querySelector('#ocLbl1').value.trim(),
          label_level_2: modal.querySelector('#ocLbl2').value.trim(),
          clone_from_id: modal.querySelector('#ocClone').value,
          keterangan: modal.querySelector('#ocKet').value.trim()
        });
        const newId = res && res.structure ? res.structure.org_structure_id : '';
        U.showToast('Versi struktur "' + newId + '" berhasil dibuat! Silakan kelola unitnya atau kaitkan pada tahun di tab Tahun & Rollover.', 'success');
        closeFn();
        if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
        await loadOrgTab(newId);
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });
  }

  /**
   * 6. MASTER REFERENSI + PENGELOLA KLASIFIKASI PERMENDAGRI 83/2022 & KODE UNIT SURAT (v3.2)
   */
  async function loadReferensiTab() {
    const box = document.getElementById('superRefContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">Memuat Referensi Master &amp; Katalog Klasifikasi Surat...</div>';
    try {
      const [res, klasCatalog] = await Promise.all([
        JDIH.API.call('list_referensi', {}),
        JDIH.Klasifikasi ? JDIH.Klasifikasi.loadCatalog(true) : Promise.resolve({ source: 'CSV_DEFAULT', kode_unit_surat: '430.9.3.15', total: 0 })
      ]);

      const items = (res.items || []).filter(function (r) {
        return String(r.kategori).toUpperCase() !== 'NOTIFIKASI';
      });
      const kodeUnitCur = (klasCatalog && klasCatalog.kode_unit_surat) || '430.9.3.15';
      const klasSrcLabel = (klasCatalog && klasCatalog.source === 'DATABASE_SHEET')
        ? 'Spreadsheet Master_Klasifikasi_Surat (' + klasCatalog.total + ' kode)'
        : 'CSV Bawaan Permendagri 83/2022 (' + (klasCatalog ? klasCatalog.total : 0) + ' kode)';

      box.innerHTML = [
        '<div class="detect-status detect-ok" style="margin-bottom:12px;">ℹ️ Kelola <strong>Bidang/Klaster &amp; Sub-Unit</strong> di tab <strong>🏛️ Bidang &amp; Sub-Unit</strong>; kelola <strong>Multi-Drive Shard &amp; Notifikasi H-30</strong> di tab <strong>💚 Kesehatan Sistem</strong>.</div>',

        /* PANEL KHUSUS v3.2: KLASIFIKASI SURAT PERMENDAGRI 83/2022 & KODE UNIT 430.9.3.15 */
        '<div class="card" style="margin-bottom:14px;border-left:4px solid #0d9488;">',
        '  <div class="card-header">',
        '    <div>',
        '      <h4 class="card-title">🏷️ Referensi Klasifikasi Surat Permendagri 83/2022 &amp; Kode Unit Surat</h4>',
        '      <div class="form-hint">Format fallback dokumen tanpa nomor bawaan: <code>{Klasifikasi Permendagri}/{Nomor Urut}/' + U.escapeHtml(kodeUnitCur) + '/' + JDIH.State.activeYear + '</code> • Aktif: <strong>' + U.escapeHtml(klasSrcLabel) + '</strong></div>',
        '    </div>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        '      <button type="button" class="btn btn-outline btn-xs" id="btnDlKlasTpl">⬇️ Template CSV Klasifikasi</button>',
        '      <button type="button" class="btn btn-accent btn-xs" id="btnTestKlasAiPicker">✨ Uji Pencari AI Klasifikasi</button>',
        '    </div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div class="form-grid-2" style="margin-bottom:12px;">',
        '      <form id="formKodeUnitSurat" style="padding:10px 12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);">',
        '        <label class="form-label">Kode Unit Kerja pada Nomor Surat (Default: 430.9.3.15)</label>',
        '        <div style="display:flex;gap:6px;">',
        '          <input type="text" id="inpKodeUnitSurat" class="input" required value="' + U.escapeHtml(kodeUnitCur) + '" placeholder="430.9.3.15">',
        '          <button type="submit" class="btn btn-primary btn-sm" style="white-space:nowrap;">💾 Simpan Kode</button>',
        '        </div>',
        '        <div class="form-hint">Contoh hasil: <code>400.7.14.3/001/' + U.escapeHtml(kodeUnitCur) + '/' + JDIH.State.activeYear + '</code></div>',
        '      </form>',
        '      <form id="formImportKlasCsv" style="padding:10px 12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);">',
        '        <label class="form-label">Impor / Perbarui Daftar Kode Klasifikasi Permendagri (CSV)</label>',
        '        <div style="display:flex;gap:6px;align-items:center;">',
        '          <input type="file" id="inpKlasCsvFile" class="input" accept=".csv,text/csv" required>',
        '          <button type="submit" class="btn btn-accent btn-sm" style="white-space:nowrap;">📤 Impor CSV</button>',
        '        </div>',
        '        <div style="margin-top:4px;font-size:12px;"><label style="cursor:pointer;"><input type="checkbox" id="chkKlasReplace" checked> Ganti seluruh isi sheet <code>Master_Klasifikasi_Surat</code></label></div>',
        '      </form>',
        '    </div>',
        '  </div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">⚙️ Tambah / Perbarui Referensi (Instansi, Jenis Dokumen, Ruangan &amp; Tautan Generator)</h4></div>',
        '<div class="card-body"><form id="formUpsertRef" class="form-grid-3">',
        '  <div class="form-group"><label class="form-label">Kategori</label><select id="refKat" class="select"><option value="INSTANSI">INSTANSI</option><option value="JENIS_DOKUMEN">JENIS_DOKUMEN</option><option value="RUANGAN_DISTRIBUSI">RUANGAN_DISTRIBUSI (Distribusi Fisik)</option><option value="GENERATOR_LINK">GENERATOR_LINK (Pintasan Revisi CSV)</option><option value="PENGATURAN">PENGATURAN</option></select></div>',
        '  <div class="form-group"><label class="form-label">Kode Unik *</label><input type="text" id="refKode" class="input" placeholder="Misal: GEN_SOP atau RUANG_GIZI" required></div>',
        '  <div class="form-group"><label class="form-label">Nama / Nilai *</label><input type="text" id="refNilai" class="input" placeholder="Misal: Generator SOP AP" required></div>',
        '  <div class="form-group" style="grid-column:span 2;"><label class="form-label">Keterangan (Untuk GENERATOR_LINK: isi URL lengkap https://...)</label><input type="text" id="refKet" class="input" placeholder="Contoh: https://puskesmasjambesari.github.io/sop/"></div>',
        '  <div class="form-group" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-primary" style="width:100%;">💾 Simpan Referensi</button></div>',
        '</form></div></div>',
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Kategori</th><th>Kode</th><th>Nilai</th><th>Keterangan / URL</th><th>Aktif</th><th>Edit</th></tr></thead><tbody>',
        items.map(function (r, idx) {
          return '<tr><td><span class="badge badge-draf">' + U.escapeHtml(r.kategori) + '</span></td><td><code>' + U.escapeHtml(r.kode) + '</code></td><td><strong>' + U.escapeHtml(r.nilai) + '</strong></td><td>' + U.escapeHtml(r.keterangan) + '</td><td>' + U.escapeHtml(r.aktif) + '</td>' +
            '<td><button type="button" class="btn btn-outline btn-xs" data-ref-edit="' + idx + '">✏️</button></td></tr>';
        }).join(''),
        '</tbody></table></div>'
      ].join('');

      // Handler Panel Klasifikasi Permendagri 83/2022
      box.querySelector('#btnDlKlasTpl').addEventListener('click', function () {
        const tpl = [
          'kode,uraian,kelompok,kata_kunci',
          '400.7.14.1,Akreditasi Puskesmas dan Tata Kelola Mutu,400.7 - Kesehatan (Mutu & Akreditasi),akreditasi ilp mutu',
          '400.7.14.3,Pencegahan dan Pengendalian Infeksi (PPI),400.7 - Kesehatan (Mutu & Akreditasi),ppi cuci tangan apd',
          '100.3.3,Keputusan / Penetapan Kepala Puskesmas,100 - Hukum & Regulasi,sk keputusan tim'
        ].join('\r\n');
        const blob = new Blob(['\uFEFF' + tpl], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Template_Klasifikasi_Permendagri_83_2022.csv';
        a.click();
      });

      box.querySelector('#btnTestKlasAiPicker').addEventListener('click', function () {
        if (!JDIH.Klasifikasi) return;
        JDIH.Klasifikasi.openPickerModal({
          judul: '',
          jenis: 'SOP',
          tahun: JDIH.State.activeYear,
          onApply: function (r) {
            U.showToast('Hasil uji nomor fallback: ' + r.fallback_number, 'success');
          }
        });
      });

      box.querySelector('#formKodeUnitSurat').addEventListener('submit', async function (e) {
        e.preventDefault();
        const newCode = box.querySelector('#inpKodeUnitSurat').value.trim();
        if (!newCode) return;
        U.setLoading(true, 'Menyimpan Kode Unit Surat...');
        try {
          await JDIH.API.call('upsert_referensi', {
            kategori: 'INSTANSI',
            kode: 'KODE_UNIT_SURAT',
            nilai: newCode,
            keterangan: 'Kode unit kerja baku pada format nomor surat {Klasifikasi}/{NoUrut}/{KodeUnit}/{Tahun}',
            aktif: 'YA',
            urutan: 15
          });
          if (JDIH.Klasifikasi) JDIH.Klasifikasi.clearCache();
          U.showToast('Kode Unit Surat diperbarui menjadi ' + newCode, 'success');
          if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
          await loadReferensiTab();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelector('#formImportKlasCsv').addEventListener('submit', async function (e) {
        e.preventDefault();
        const file = box.querySelector('#inpKlasCsvFile').files[0];
        if (!file) return;
        U.setLoading(true, 'Memparsing CSV & menyimpan ke Master_Klasifikasi_Surat...');
        try {
          const text = await file.text();
          const parsed = parseSimpleCsvToObjects(text);
          const resImp = await JDIH.API.call('import_klasifikasi_surat', {
            items: parsed,
            replace_all: box.querySelector('#chkKlasReplace').checked
          }, { timeoutMs: 90000 });
          if (JDIH.Klasifikasi) JDIH.Klasifikasi.clearCache();
          U.showToast('Berhasil mengimpor ' + resImp.imported_count + ' kode klasifikasi surat!', 'success');
          await loadReferensiTab();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelectorAll('button[data-ref-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const item = items[Number(b.dataset.refEdit)];
          if (!item) return;
          const katSel = box.querySelector('#refKat');
          if (!Array.from(katSel.options).some(function (o) { return o.value === item.kategori; })) {
            const opt = document.createElement('option');
            opt.value = item.kategori;
            opt.textContent = item.kategori;
            katSel.appendChild(opt);
          }
          katSel.value = item.kategori;
          box.querySelector('#refKode').value = item.kode;
          box.querySelector('#refNilai').value = item.nilai;
          box.querySelector('#refKet').value = item.keterangan || '';
          box.querySelector('#refNilai').focus();
        });
      });

      box.querySelector('#formUpsertRef').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan referensi...');
        try {
          await JDIH.API.call('upsert_referensi', {
            kategori: box.querySelector('#refKat').value,
            kode: box.querySelector('#refKode').value.trim(),
            nilai: box.querySelector('#refNilai').value.trim(),
            keterangan: box.querySelector('#refKet').value.trim(),
            aktif: 'YA'
          });
          if (JDIH.Klasifikasi) JDIH.Klasifikasi.clearCache();
          U.showToast('Referensi Master diperbarui.', 'success');
          await loadReferensiTab();
          if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) { box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>'; }
  }

  /**
   * 7. AUDIT LOG
   */
  async function loadAuditTab(scope) {
    const box = document.getElementById('superAuditContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const sc = scope || 'doc';
    box.innerHTML = '<div class="empty-state">Memuat log audit...</div>';
    try {
      const res = await JDIH.API.call('get_audit_logs', { scope: sc, limit: 150 });
      const logs = res.logs || [];
      box.innerHTML = [
        '<div style="display:flex;gap:8px;margin-bottom:10px;">',
        '  <button type="button" class="btn btn-sm ' + (sc === 'doc' ? 'btn-primary' : 'btn-outline') + '" id="btnLogDoc">📄 Audit Dokumen (' + JDIH.State.activeYear + ')</button>',
        '  <button type="button" class="btn btn-sm ' + (sc === 'global' ? 'btn-primary' : 'btn-outline') + '" id="btnLogGlob">🌐 Audit Global (Login/User/Rollover/Notif)</button>',
        '</div>',
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Target / Nomor</th><th>Rincian</th></tr></thead><tbody>',
        logs.map(function (l) {
          return '<tr><td><span class="form-hint">' + U.formatDateTimeID(l.timestamp) + '</span></td>' +
            '<td><strong>' + U.escapeHtml(l.nama_user) + '</strong> <span class="badge badge-rdows">' + U.escapeHtml(l.role) + '</span></td>' +
            '<td><code>' + U.escapeHtml(l.aksi) + '</code></td>' +
            '<td>' + U.escapeHtml(l.nomor_dokumen || l.target || '-') + '</td>' +
            '<td>' + U.escapeHtml(l.ringkasan_detail || l.detail || '-') + '</td></tr>';
        }).join(''),
        '</tbody></table></div>'
      ].join('');
      box.querySelector('#btnLogDoc').addEventListener('click', function () { loadAuditTab('doc'); });
      box.querySelector('#btnLogGlob').addEventListener('click', function () { loadAuditTab('global'); });
    } catch (err) { box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>'; }
  }

  /**
   * 8. SYSTEM HEALTH + NOTIFIKASI PROAKTIF H-30 (EMAIL/TELEGRAM) + MULTI-DRIVE SHARDING
   */
  async function loadHealthTab() {
    const box = document.getElementById('superHealthContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">Memeriksa kesehatan sistem, kuota Google Drive, Notifikasi H-30 &amp; Drive Shard...</div>';
    try {
      const [h, aiPing] = await Promise.all([
        JDIH.API.call('get_system_health', {}),
        JDIH.API.pingAIWorker()
      ]);
      const q = h.drive_quota || { used_gb: 0, limit_gb: 15, percent_used: 0 };
      const barCls = q.critical ? 'quota-danger' : (q.warning ? 'quota-warn' : '');
      const shards = h.drive_shards || [];
      const sysEmail = h.system_email || '(akun pemilik Apps Script)';
      const nf = h.notification_settings || { notif_aktif: 'TIDAK', hari_sebelum: 30, email_pj: '', telegram_bot_token: '', telegram_chat_id: '' };

      const shardRows = shards.map(function (s) {
        return '<tr>' +
          '<td><code>' + U.escapeHtml(s.kode) + '</code>' + (s.is_primary ? ' <span class="badge badge-draf">Utama</span>' : '') + '</td>' +
          '<td><strong>' + U.escapeHtml(s.nama) + '</strong></td>' +
          '<td><code style="font-size:11.5px;">' + U.escapeHtml(s.folder_id || '-') + '</code></td>' +
          '<td><span class="badge ' + (s.aktif === 'YA' ? 'badge-aktif' : 'badge-inaktif') + '">' + (s.aktif === 'YA' ? 'AKTIF' : 'NONAKTIF') + '</span></td>' +
          '<td><div style="display:flex;gap:4px;">' +
          (!s.is_primary ? '<button type="button" class="btn btn-outline btn-xs" data-sh-test="' + U.escapeHtml(s.folder_id) + '">🔍 Tes</button>' : '<span class="form-hint">Bawaan</span>') +
          (!s.is_primary ? '<button type="button" class="btn btn-outline btn-xs" data-sh-edit="' + U.escapeHtml(s.kode) + '">✏️ Edit</button>' : '') +
          '</div></td></tr>';
      }).join('');

      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">💾 Monitor Kuota Penyimpanan Google Drive Utama</h4>',
        '<button type="button" class="btn btn-outline btn-sm" id="btnClearCache">🧹 Segarkan Cache Server &amp; Browser</button></div>',
        '<div class="card-body">',
        '  <div style="display:flex;justify-content:space-between;font-weight:700;"><span>Terpakai: ' + q.used_gb + ' GB dari ' + q.limit_gb + ' GB</span><span>' + q.percent_used + '%</span></div>',
        '  <div class="quota-bar-track"><div class="quota-bar-fill ' + barCls + '" style="width:' + Math.min(100, q.percent_used) + '%;"></div></div>',
        (q.warning
          ? '<div class="detect-status detect-warn">⚠️ Ruang Drive Utama sudah mencapai ≥80%. Gunakan panel Multi-Drive Storage di bawah untuk menambah penyimpanan Google Drive tambahan.</div>'
          : '<div class="form-hint">Kapasitas ruang penyimpanan dalam kondisi sehat.</div>'),
        '</div></div>',

        '<div class="form-grid-2" style="margin-bottom:14px;">',
        '  <div class="card"><div class="card-header"><h4 class="card-title">🔌 Koneksi Backend &amp; AI Worker</h4></div><div class="card-body">',
        '    <div>✅ <strong>Google Apps Script API:</strong> ONLINE (v' + U.escapeHtml(h.app_version) + ')</div>',
        '    <div style="margin-top:8px;">' + (aiPing.online ? '✅' : '⚠️') + ' <strong>Cloudflare Worker:</strong> ' + U.escapeHtml(aiPing.message) + '</div>',
        '    <div style="margin-top:8px;" class="form-hint">Tahun: ' + h.total_years + ' | Standar Akreditasi: ' + h.total_standards + ' | Struktur Unit: ' + (h.total_org_structures || 1) + ' | Pengguna Aktif: ' + h.active_users + '/' + h.total_users + '</div>',
        '  </div></div>',
        '  <div class="card"><div class="card-header"><h4 class="card-title">⏱️ Trigger Otomatis Terpasang (' + (h.active_triggers || []).length + ')</h4></div><div class="card-body">',
        ((h.active_triggers || []).length > 0
          ? '<ul style="margin:0 0 0 18px;padding:0;">' + h.active_triggers.map(function (t) { return '<li><code>' + U.escapeHtml(t.fn) + '</code> (' + U.escapeHtml(t.type) + ')</li>'; }).join('') + '</ul>'
          : '<div class="detect-status detect-warn">Belum ada trigger aktif. Jalankan <code>pasangTriggerOtomatis()</code> di editor Apps Script.</div>'),
        '  </div></div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><div><h4 class="card-title">🔔 Notifikasi Proaktif H-30 Kadaluarsa (Email PJ Mutu &amp; Bot Telegram)</h4><div class="form-hint">Trigger harian otomatis mengirim ringkasan dokumen mendekati kadaluarsa setiap hari Senin atau saat ada dokumen baru berstatus kadaluarsa.</div></div></div>',
        '  <div class="card-body">',
        '    <form id="formNotifSettings">',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Status Notifikasi Otomatis</label><select id="nfAktif" class="select"><option value="YA"' + (nf.notif_aktif === 'YA' ? ' selected' : '') + '>YA (Aktif Otomatis)</option><option value="TIDAK"' + (nf.notif_aktif !== 'YA' ? ' selected' : '') + '>TIDAK (Nonaktif)</option></select></div>',
        '        <div class="form-group"><label class="form-label">Peringatan H-N Hari Sebelum Habis</label><input type="number" id="nfHari" class="input" min="1" max="180" value="' + Number(nf.hari_sebelum || 30) + '"></div>',
        '        <div class="form-group"><label class="form-label">Email PJ Mutu / Admin (pisah koma)</label><input type="text" id="nfEmail" class="input" placeholder="mutu@puskesmas.go.id, admin@gmail.com" value="' + U.escapeHtml(nf.email_pj || '') + '"></div>',
        '      </div>',
        '      <div class="form-grid-2">',
        '        <div class="form-group"><label class="form-label">Telegram Bot Token (Opsional — dari @BotFather)</label><input type="password" id="nfTgToken" class="input" placeholder="123456789:AAH..." value="' + U.escapeHtml(nf.telegram_bot_token || '') + '"></div>',
        '        <div class="form-group"><label class="form-label">Telegram Chat ID Grup / Pribadi (Opsional)</label><input type="text" id="nfTgChat" class="input" placeholder="Misal: -1001234567890" value="' + U.escapeHtml(nf.telegram_chat_id || '') + '"></div>',
        '      </div>',
        '      <div id="notifTestResult" class="hidden" style="margin-bottom:10px;"></div>',
        '      <div style="display:flex;gap:8px;flex-wrap:wrap;">',
        '        <button type="submit" class="btn btn-primary">💾 Simpan Pengaturan Notifikasi</button>',
        '        <button type="button" class="btn btn-accent" id="btnTestNotifNow">📨 Kirim Uji Coba Notifikasi Sekarang</button>',
        '      </div>',
        '    </form>',
        '  </div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header"><div><h4 class="card-title">🗄️ Manajemen Multi-Drive Storage (Sharding — Ekspansi Ruang Google Drive)</h4><div class="form-hint">Jika Google Drive utama mulai penuh, hubungkan folder dari akun Google ke-2/ke-3 agar dokumen baru disimpan di akun tambahan tersebut.</div></div></div>',
        '  <div class="card-body">',
        '    <div style="padding:10px 12px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;margin-bottom:14px;font-size:12.5px;line-height:1.6;">',
        '      <strong>Panduan 3 Langkah Menambah Drive Tambahan:</strong><br>',
        '      1. Login ke akun Google kedua dan buat satu folder kosong (misal: <code>JDIH_STORAGE_2</code>).<br>',
        '      2. Bagikan (<em>Share</em>) folder tersebut dengan hak akses <strong>Editor</strong> ke alamat email sistem ini: <code>' + U.escapeHtml(sysEmail) + '</code> <button type="button" class="btn btn-outline btn-xs" id="btnCopySysEmail">📋 Salin Email</button><br>',
        '      3. Salin URL folder atau Folder ID tersebut ke form di bawah, klik <strong>🔍 Tes Koneksi</strong>, lalu klik <strong>💾 Simpan Drive Shard</strong>.',
        '    </div>',
        '    <div class="table-wrap" style="margin-bottom:16px;"><table class="data-table"><thead><tr><th>Kode Shard</th><th>Nama Penyimpanan</th><th>Folder ID</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' + shardRows + '</tbody></table></div>',
        '    <form id="formDriveShard" style="padding:12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);">',
        '      <div style="font-weight:700;color:var(--primary);margin-bottom:8px;">Tambah / Edit Penyimpanan Drive Tambahan</div>',
        '      <div class="form-grid-3">',
        '        <div class="form-group"><label class="form-label">Kode Unik Shard *</label><input type="text" id="shKode" class="input" required placeholder="Misal: DRIVE_B"></div>',
        '        <div class="form-group"><label class="form-label">Nama Penyimpanan *</label><input type="text" id="shNama" class="input" required placeholder="Misal: Google Drive Cadangan 2"></div>',
        '        <div class="form-group"><label class="form-label">Status</label><select id="shAktif" class="select"><option value="YA">AKTIF (Bisa dipilih saat unggah)</option><option value="TIDAK">NONAKTIF (Hanya baca arsip lama)</option></select></div>',
        '      </div>',
        '      <div class="form-group">',
        '        <label class="form-label">URL Folder Google Drive atau Folder ID *</label>',
        '        <input type="text" id="shFolderId" class="input" required placeholder="Tempel URL https://drive.google.com/drive/folders/... atau ID foldernya">',
        '      </div>',
        '      <div id="shardTestResult" class="hidden" style="margin-bottom:10px;"></div>',
        '      <div style="display:flex;gap:8px;flex-wrap:wrap;">',
        '        <button type="button" class="btn btn-outline" id="btnTestShardForm">🔍 Tes Koneksi &amp; Izin Editor</button>',
        '        <button type="submit" class="btn btn-primary" id="btnSaveShardForm">💾 Simpan Drive Shard</button>',
        '      </div>',
        '    </form>',
        '  </div>',
        '</div>'
      ].join('');

      box.querySelector('#btnClearCache').addEventListener('click', async function () {
        U.setLoading(true, 'Membersihkan cache server & browser...');
        try {
          const r = await JDIH.API.call('clear_cache', {});
          JDIH.API.clearAllBrowserCaches();
          if (JDIH.Klasifikasi) JDIH.Klasifikasi.clearCache();
          U.showToast('Cache dibersihkan (' + r.cleared_keys + ' kunci server + cache browser).', 'success');
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelector('#formNotifSettings').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan pengaturan notifikasi H-30...');
        try {
          await JDIH.API.call('save_notification_settings', {
            notif_aktif: box.querySelector('#nfAktif').value,
            hari_sebelum: Number(box.querySelector('#nfHari').value || 30),
            email_pj: box.querySelector('#nfEmail').value.trim(),
            telegram_bot_token: box.querySelector('#nfTgToken').value.trim(),
            telegram_chat_id: box.querySelector('#nfTgChat').value.trim()
          });
          U.showToast('Pengaturan notifikasi H-30 berhasil disimpan.', 'success');
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });

      box.querySelector('#btnTestNotifNow').addEventListener('click', async function () {
        const resEl = box.querySelector('#notifTestResult');
        U.setLoading(true, 'Menyimpan & mengirim uji coba notifikasi H-30...');
        try {
          await JDIH.API.call('save_notification_settings', {
            notif_aktif: box.querySelector('#nfAktif').value,
            hari_sebelum: Number(box.querySelector('#nfHari').value || 30),
            email_pj: box.querySelector('#nfEmail').value.trim(),
            telegram_bot_token: box.querySelector('#nfTgToken').value.trim(),
            telegram_chat_id: box.querySelector('#nfTgChat').value.trim()
          });
          const res = await JDIH.API.call('test_expiry_notification', { tahun: JDIH.State.activeYear });
          resEl.className = res.sent ? 'detect-status detect-ok' : 'detect-status detect-warn';
          resEl.innerHTML = '<span>' + (res.sent ? '✅' : '⚠️') + ' Uji Notifikasi selesai — Email: <strong>' +
            (res.email_sent ? 'TERKIRIM' : 'Tidak') + '</strong> | Telegram: <strong>' +
            (res.telegram_sent ? 'TERKIRIM' : 'Tidak') + '</strong> | Dokumen H-N: ' + res.expiring_count +
            ', Lewat batas: ' + res.overdue_count +
            ((res.errors && res.errors.length) ? '<br>Catatan: ' + U.escapeHtml(res.errors.join('; ')) : '') + '</span>';
          resEl.classList.remove('hidden');
        } catch (err) {
          resEl.className = 'detect-status detect-dup';
          resEl.textContent = '⛔ ' + err.message;
          resEl.classList.remove('hidden');
        } finally { U.setLoading(false); }
      });

      const copyEmailBtn = box.querySelector('#btnCopySysEmail');
      if (copyEmailBtn) {
        copyEmailBtn.addEventListener('click', function () {
          navigator.clipboard.writeText(sysEmail).then(function () {
            U.showToast('Email sistem disalin: ' + sysEmail, 'success');
          });
        });
      }

      async function runShardProbe(folderVal) {
        const resEl = box.querySelector('#shardTestResult');
        if (!folderVal) { U.showToast('Masukkan URL folder atau Folder ID terlebih dahulu.', 'warning'); return; }
        resEl.className = 'detect-status detect-warn';
        resEl.textContent = '⏳ Sedang menguji akses baca & tulis (Editor) ke folder Google Drive...';
        resEl.classList.remove('hidden');
        try {
          const probe = await JDIH.API.call('test_drive_shard', { folder_id: folderVal });
          if (probe.accessible && probe.writable) {
            resEl.className = 'detect-status detect-ok';
            resEl.innerHTML = '<span>✅ ' + U.escapeHtml(probe.message) + ' (Folder ID: <code>' + U.escapeHtml(probe.folder_id) + '</code>)</span>';
          } else {
            resEl.className = 'detect-status detect-dup';
            resEl.innerHTML = '<span>⛔ ' + U.escapeHtml(probe.message) + '</span>';
          }
        } catch (err) {
          resEl.className = 'detect-status detect-dup';
          resEl.textContent = '⛔ ' + err.message;
        }
      }

      box.querySelector('#btnTestShardForm').addEventListener('click', function () {
        runShardProbe(box.querySelector('#shFolderId').value.trim());
      });

      box.querySelectorAll('button[data-sh-test]').forEach(function (b) {
        b.addEventListener('click', function () { runShardProbe(b.dataset.shTest); });
      });

      box.querySelectorAll('button[data-sh-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const sh = shards.find(function (x) { return x.kode === b.dataset.shEdit; });
          if (!sh) return;
          box.querySelector('#shKode').value = sh.kode;
          box.querySelector('#shNama').value = sh.nama;
          box.querySelector('#shFolderId').value = sh.folder_id;
          box.querySelector('#shAktif').value = sh.aktif;
          box.querySelector('#shNama').focus();
          U.showToast('Data shard ' + sh.kode + ' dimuat ke formulir di bawah.', 'info');
        });
      });

      box.querySelector('#formDriveShard').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Memverifikasi izin Editor & menyimpan Drive Shard...');
        try {
          await JDIH.API.call('save_drive_shard', {
            kode: box.querySelector('#shKode').value.trim(),
            nama: box.querySelector('#shNama').value.trim(),
            folder_id: box.querySelector('#shFolderId').value.trim(),
            aktif: box.querySelector('#shAktif').value
          });
          U.showToast('Drive Shard berhasil disimpan!', 'success');
          if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
          await loadHealthTab();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * Parser CSV cerdas: otomatis mendeteksi pemisah koma (,) atau titik koma (;) dari Excel
   */
  function parseSimpleCsvToObjects(csvText) {
    const lines = String(csvText || '').split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
    if (lines.length < 2) throw new Error('File CSV minimal harus memiliki 1 baris header dan 1 baris data.');
    const firstLine = lines[0];
    const sep = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';

    function splitRow(line) {
      const out = []; let cur = ''; let q = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
        else if (c === sep && !q) { out.push(cur.trim()); cur = ''; }
        else cur += c;
      }
      out.push(cur.trim());
      return out;
    }

    const headers = splitRow(lines[0]).map(function (h) { return h.replace(/^\uFEFF/, '').trim(); });
    return lines.slice(1).map(function (ln) {
      const vals = splitRow(ln);
      const obj = {};
      headers.forEach(function (h, i) { obj[h] = vals[i] || ''; });
      return obj;
    });
  }

  JDIH.AdminSuper = {
    setReloadCallback: setReloadCallback,
    loadTrashTab: loadTrashTab,
    loadUsersTab: loadUsersTab,
    loadYearsTab: loadYearsTab,
    loadStandardsTab: loadStandardsTab,
    loadOrgTab: loadOrgTab,
    loadReferensiTab: loadReferensiTab,
    loadAuditTab: loadAuditTab,
    loadHealthTab: loadHealthTab
  };
})(window);
