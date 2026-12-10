/**
 * ============================================================================
 * FILE: js/admin-super.js
 * Panel Khusus Super Admin: Recycle Bin, Manajemen User, Rollover Multi-Tahun,
 * Impor Standar Akreditasi Baru, Referensi Master, Audit Log & System Health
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
            '<td><strong>' + U.escapeHtml(d.judul_dokumen) + '</strong><div class="form-hint">' + U.escapeHtml(d.klaster) + '</div></td>' +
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
   * 2. MANAJEMEN PENGGUNA (SUPER_ADMIN, ADMIN, KARYAWAN)
   */
  async function loadUsersTab() {
    const box = document.getElementById('superUsersContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">Memuat daftar pengguna...</div>';
    try {
      const res = await JDIH.API.call('list_users', {});
      const users = res.users || [];
      box.innerHTML = [
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">',
        '  <strong>Total Akun Terdaftar: ' + users.length + '</strong>',
        '  <button type="button" class="btn btn-primary btn-sm" id="btnAddUserModal">➕ Tambah Pengguna Baru</button>',
        '</div>',
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Username / NIP</th><th>Nama & Jabatan</th><th>Klaster/Unit</th><th>Role & Akses</th><th>Status</th><th>Login Terakhir</th><th>Aksi</th></tr></thead><tbody>',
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

  function openUserFormModal(user) {
    const U = JDIH.Utils;
    const isEdit = Boolean(user);
    const klasterOpts = (JDIH.State.referensi.KLASTER || []).map(function (k) {
      const sel = (user && user.klaster_unit === k.nilai) ? ' selected' : '';
      return '<option value="' + U.escapeHtml(k.nilai) + '"' + sel + '>' + U.escapeHtml(k.nilai) + '</option>';
    }).join('');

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
      '      <div class="form-group"><label class="form-label">Klaster / Unit</label><select id="uKlaster" class="select">' + klasterOpts + '</select></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Role</label><select id="uRole" class="select"><option value="KARYAWAN"' + (!user || user.role === 'KARYAWAN' ? ' selected' : '') + '>KARYAWAN</option><option value="ADMIN"' + (user && user.role === 'ADMIN' ? ' selected' : '') + '>ADMIN BIASA</option><option value="SUPER_ADMIN"' + (user && user.role === 'SUPER_ADMIN' ? ' selected' : '') + '>SUPER ADMIN</option></select></div>',
      '      <div class="form-group"><label class="form-label">Level Akses Dokumen</label><select id="uLevel" class="select"><option value="BIASA"' + (user && user.level_akses === 'BIASA' ? ' selected' : '') + '>BIASA</option><option value="TERBATAS"' + (!user || user.level_akses === 'TERBATAS' ? ' selected' : '') + '>TERBATAS</option><option value="RAHASIA"' + (user && user.level_akses === 'RAHASIA' ? ' selected' : '') + '>RAHASIA</option><option value="SANGAT_RAHASIA"' + (user && user.level_akses === 'SANGAT_RAHASIA' ? ' selected' : '') + '>SANGAT RAHASIA</option></select></div>',
      '      <div class="form-group"><label class="form-label">Status Akun</label><select id="uStatus" class="select"><option value="AKTIF"' + (!user || user.status_akun === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="NONAKTIF"' + (user && user.status_akun === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>',
      '    </div>',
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
   * 3. MANAJEMEN TAHUN & REPLIKASI ROLLOVER TAHUN BARU
   */
  function loadYearsTab() {
    const box = document.getElementById('superYearsContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const years = JDIH.State.years || [];
    const standards = JDIH.State.standards || [];

    const maxYear = years.length > 0 ? Math.max.apply(null, years.map(function (y) { return Number(y.tahun); })) : new Date().getFullYear();

    const yearRows = years.map(function (y) {
      const isLocked = y.status_tahun === 'ARSIP_TERKUNCI';
      return '<tr><td><strong>' + y.tahun + '</strong></td>' +
        '<td><code>' + U.escapeHtml(y.standard_id) + '</code></td>' +
        '<td>' + y.jumlah_dokumen + ' dokumen</td>' +
        '<td><span class="badge ' + (isLocked ? 'badge-inaktif' : 'badge-aktif') + '">' + U.escapeHtml(y.status_tahun) + '</span></td>' +
        '<td><button type="button" class="btn btn-outline btn-xs" data-lock-yr="' + y.tahun + '" data-next="' + (isLocked ? 'AKTIF' : 'ARSIP_TERKUNCI') + '">' +
        (isLocked ? '🔓 Buka Kunci' : '🔒 Kunci Arsip') + '</button></td></tr>';
    }).join('');

    const srcYearOpts = years.map(function (y) { return '<option value="' + y.tahun + '">' + y.tahun + ' (' + y.jumlah_dokumen + ' dok)</option>'; }).join('');
    const stdOpts = standards.map(function (s) { return '<option value="' + U.escapeHtml(s.standard_id) + '">' + U.escapeHtml(s.standard_id + ' — ' + s.nama_standar) + '</option>'; }).join('');

    box.innerHTML = [
      '<div class="card" style="margin-bottom:16px;"><div class="card-header"><h4 class="card-title">📅 Daftar Database Spreadsheet per Tahun</h4></div>',
      '<div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Tahun</th><th>Standar Akreditasi Terikat</th><th>Jumlah Dokumen</th><th>Status</th><th>Kontrol</th></tr></thead><tbody>' + yearRows + '</tbody></table></div></div></div>',
      '<div class="card"><div class="card-header"><h4 class="card-title">🚀 Replikasi / Rollover ke Tahun Baru (Filter Otomatis Non-Kadaluarsa • 0 MB Duplikasi Drive)</h4></div>',
      '<div class="card-body">',
      '  <div class="form-grid-3">',
      '    <div class="form-group"><label class="form-label">Tahun Sumber Replikasi</label><select id="roSourceYear" class="select">' + srcYearOpts + '</select></div>',
      '    <div class="form-group"><label class="form-label">Tahun Baru Tujuan</label><input type="number" id="roTargetYear" class="input" value="' + (maxYear + 1) + '"></div>',
      '    <div class="form-group"><label class="form-label">Standar Akreditasi Tahun Baru</label><select id="roTargetStd" class="select">' + stdOpts + '</select></div>',
      '  </div>',
      '  <div style="display:flex;gap:16px;flex-wrap:wrap;margin:8px 0 12px 0;">',
      '    <label style="cursor:pointer;"><input type="checkbox" id="roIncludeDrafts"> Ikut bawa dokumen berstatus DRAF</label>',
      '    <label style="cursor:pointer;"><input type="checkbox" id="roLockSource" checked> Kunci tahun sumber menjadi ARSIP_TERKUNCI setelah selesai</label>',
      '  </div>',
      '  <button type="button" class="btn btn-primary" id="btnPreviewRollover">🔍 Pratinjau Hasil Filter Replikasi</button>',
      '  <div id="rolloverPreviewArea" class="hidden"></div>',
      '</div></div>'
    ].join('');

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
          '  <li style="color:var(--success);"><strong>Akan direplikasi (Aktif & Tidak Kadaluarsa): ' + pv.will_carry_over + ' dokumen</strong> (termasuk Draf: ' + pv.drafts_carried + ')</li>',
          '  <li style="color:var(--danger);">Disaring keluar (Kadaluarsa / Habis sebelum 1 Jan ' + pv.target_year + '): ' + pv.excluded_expired + '</li>',
          '  <li>Disaring keluar (Inaktif / Dihapus / Draf): ' + (pv.excluded_inactive_or_deleted + pv.excluded_drafts) + '</li>',
          '  <li>Tambahan ruang Google Drive: <strong>0 MB</strong> (Zero File Duplication + Reference Guard aktif)</li>',
          (pv.is_standard_changed
            ? '<li style="color:var(--purple);"><strong>Pergantian Standar Terdeteksi:</strong> ' + U.escapeHtml(pv.source_standard_id) + ' → ' + U.escapeHtml(pv.target_standard_id) + ' (Auto-padanan Crosswalk: ' + pv.auto_mapped_crosswalk + ', Perlu pemetaan ulang: ' + pv.need_manual_remapping + ')</li>'
            : '<li>Standar Akreditasi tetap sama: <strong>' + U.escapeHtml(pv.target_standard_id) + '</strong></li>'),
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
   * 4. MANAJEMEN STANDAR AKREDITASI MULTI-VERSI & CROSSWALK
   */
  function loadStandardsTab() {
    const box = document.getElementById('superStandardsContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const standards = JDIH.State.standards || [];

    const rows = standards.map(function (s) {
      return '<tr><td><code>' + U.escapeHtml(s.standard_id) + '</code></td><td><strong>' + U.escapeHtml(s.nama_standar) + '</strong><div class="form-hint">' + U.escapeHtml(s.dasar_hukum) + '</div></td>' +
        '<td>' + U.escapeHtml((s.label_hirarki || []).join(' → ')) + '</td><td><span class="badge badge-aktif">' + U.escapeHtml(s.status_standar) + '</span></td></tr>';
    }).join('');

    box.innerHTML = [
      '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">🏅 Standar Akreditasi Terdaftar (Multi-Versi)</h4>',
      '<button type="button" class="btn btn-outline btn-sm" id="btnDlStdTemplate">⬇️ Unduh Template CSV Standar Baru</button></div>',
      '<div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>ID Standar</th><th>Nama & Dasar Hukum</th><th>Hirarki Level</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div></div></div>',
      '<div class="card"><div class="card-header"><h4 class="card-title">📥 Impor Standar Akreditasi Baru (Antisipasi KMK Masa Depan — Tanpa Ubah Kode)</h4></div>',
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
      '</form></div></div>'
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
        loadStandardsTab();
      } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
    });
  }

  /**
   * 5. MASTER REFERENSI (UBAH KLASTER / JENIS / IDENTITAS / SHARD TANPA EDIT KODE)
   */
  async function loadReferensiTab() {
    const box = document.getElementById('superRefContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">Memuat Referensi Master...</div>';
    try {
      const res = await JDIH.API.call('list_referensi', {});
      const items = res.items || [];
      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">⚙️ Tambah / Perbarui Item Referensi (Klaster, Jenis, Instansi, Drive Shard)</h4></div>',
        '<div class="card-body"><form id="formUpsertRef" class="form-grid-3">',
        '  <div class="form-group"><label class="form-label">Kategori</label><select id="refKat" class="select"><option value="INSTANSI">INSTANSI</option><option value="KLASTER">KLASTER</option><option value="JENIS_DOKUMEN">JENIS_DOKUMEN</option><option value="DRIVE_SHARD">DRIVE_SHARD</option></select></div>',
        '  <div class="form-group"><label class="form-label">Kode Unik *</label><input type="text" id="refKode" class="input" placeholder="Misal: NAMA_PUSKESMAS atau DRIVE_B" required></div>',
        '  <div class="form-group"><label class="form-label">Nilai *</label><input type="text" id="refNilai" class="input" placeholder="Teks tampilan" required></div>',
        '  <div class="form-group" style="grid-column:span 2;"><label class="form-label">Keterangan (Untuk DRIVE_SHARD: isi Folder ID Drive ke-2)</label><input type="text" id="refKet" class="input"></div>',
        '  <div class="form-group" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-primary" style="width:100%;">💾 Simpan Referensi</button></div>',
        '</form></div></div>',
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Kategori</th><th>Kode</th><th>Nilai</th><th>Keterangan</th><th>Aktif</th></tr></thead><tbody>',
        items.map(function (r) {
          return '<tr><td><span class="badge badge-draf">' + U.escapeHtml(r.kategori) + '</span></td><td><code>' + U.escapeHtml(r.kode) + '</code></td><td><strong>' + U.escapeHtml(r.nilai) + '</strong></td><td>' + U.escapeHtml(r.keterangan) + '</td><td>' + U.escapeHtml(r.aktif) + '</td></tr>';
        }).join(''),
        '</tbody></table></div>'
      ].join('');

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
          U.showToast('Referensi Master diperbarui.', 'success');
          await loadReferensiTab();
          if (typeof reloadGlobalCb === 'function') await reloadGlobalCb();
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) { box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>'; }
  }

  /**
   * 6. AUDIT LOG & 7. SYSTEM HEALTH (MONITOR KUOTA DRIVE 15 GB & TES KONEKSI)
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
        '  <button type="button" class="btn btn-sm ' + (sc === 'global' ? 'btn-primary' : 'btn-outline') + '" id="btnLogGlob">🌐 Audit Global (Login/User/Rollover)</button>',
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

  async function loadHealthTab() {
    const box = document.getElementById('superHealthContainer');
    if (!box) return;
    const U = JDIH.Utils;
    box.innerHTML = '<div class="empty-state">Memeriksa kesehatan sistem & kuota Google Drive...</div>';
    try {
      const [h, aiPing] = await Promise.all([
        JDIH.API.call('get_system_health', {}),
        JDIH.API.pingAIWorker()
      ]);
      const q = h.drive_quota || { used_gb: 0, limit_gb: 15, percent_used: 0 };
      const barCls = q.critical ? 'quota-danger' : (q.warning ? 'quota-warn' : '');

      box.innerHTML = [
        '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">💾 Monitor Kuota Penyimpanan Google Drive</h4>',
        '<button type="button" class="btn btn-outline btn-sm" id="btnClearCache">🧹 Segarkan Cache Server</button></div>',
        '<div class="card-body">',
        '  <div style="display:flex;justify-content:space-between;font-weight:700;"><span>Terpakai: ' + q.used_gb + ' GB dari ' + q.limit_gb + ' GB</span><span>' + q.percent_used + '%</span></div>',
        '  <div class="quota-bar-track"><div class="quota-bar-fill ' + barCls + '" style="width:' + Math.min(100, q.percent_used) + '%;"></div></div>',
        (q.warning ? '<div class="detect-status detect-warn">⚠️ Ruang Drive sudah mencapai ≥80%. Pertimbangkan menambah Multi-Drive Sharding di tab Referensi Master.</div>' : '<div class="form-hint">Kapasitas ruang penyimpanan dalam kondisi sehat.</div>'),
        '</div></div>',
        '<div class="form-grid-2">',
        '  <div class="card"><div class="card-header"><h4 class="card-title">🔌 Koneksi Backend & AI Worker</h4></div><div class="card-body">',
        '    <div>✅ <strong>Google Apps Script API:</strong> ONLINE (v' + U.escapeHtml(h.app_version) + ')</div>',
        '    <div style="margin-top:8px;">' + (aiPing.online ? '✅' : '⚠️') + ' <strong>Cloudflare Worker AI (Read-Only):</strong> ' + U.escapeHtml(aiPing.message) + '</div>',
        '    <div style="margin-top:8px;" class="form-hint">Total Tahun: ' + h.total_years + ' | Standar Akreditasi: ' + h.total_standards + ' | Pengguna Aktif: ' + h.active_users + '/' + h.total_users + '</div>',
        '  </div></div>',
        '  <div class="card"><div class="card-header"><h4 class="card-title">⏱️ Trigger Otomatis Terpasang (' + (h.active_triggers || []).length + ')</h4></div><div class="card-body">',
        ((h.active_triggers || []).length > 0
          ? '<ul style="margin:0 0 0 18px;padding:0;">' + h.active_triggers.map(function (t) { return '<li><code>' + U.escapeHtml(t.fn) + '</code> (' + U.escapeHtml(t.type) + ')</li>'; }).join('') + '</ul>'
          : '<div class="detect-status detect-warn">Belum ada trigger aktif. Jalankan <code>pasangTriggerOtomatis()</code> di editor Apps Script.</div>'),
        '  </div></div>',
        '</div>'
      ].join('');

      box.querySelector('#btnClearCache').addEventListener('click', async function () {
        U.setLoading(true, 'Membersihkan cache server...');
        try {
          const r = await JDIH.API.call('clear_cache', {});
          U.showToast('Cache dibersihkan (' + r.cleared_keys + ' kunci).', 'success');
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) { box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>'; }
  }

  function parseSimpleCsvToObjects(csvText) {
    const lines = String(csvText || '').split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
    if (lines.length < 2) throw new Error('File CSV minimal harus memiliki 1 baris header dan 1 baris data.');
    function splitRow(line) {
      const out = []; let cur = ''; let q = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
        else if (c === ',' && !q) { out.push(cur.trim()); cur = ''; }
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
    loadReferensiTab: loadReferensiTab,
    loadAuditTab: loadAuditTab,
    loadHealthTab: loadHealthTab
  };
})(window);
