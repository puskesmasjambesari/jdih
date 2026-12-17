/**
 * ============================================================================
 * FILE: js/admin-hr.js (Modul Baru v4.0 — Panel Pengelola SDM & Verifikator)
 * Akses Khusus: SUPER_ADMIN & Pemegang Flag flag_verifikator_sdm
 * Sub-Tab:
 *   1. Verifikasi Berkas & Peringatan Harian (STR/SIP < 6 Bln, KP, KGB, STNK)
 *   2. Profil Pegawai & Estimasi Karier (Manual Override Admin)
 *   3. Laporan Bulanan DUK (PNS / PPPK / Non-ASN)
 *   4. Laporan Kesesuaian Kompetensi, Pendidikan & Pelatihan + Master Standar
 *   5. Master Klasifikasi Berkas Kepegawaian (Khusus Super Admin)
 *   6. Operasional: Absensi Bulanan (Vision OCR), Cuti & Aset -> js/admin-hr-ops.js
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const state = {
    activeSubTab: 'verify', // 'verify' | 'profiles' | 'duk' | 'competency' | 'absensi' | 'cuti' | 'aset' | 'klasifikasi'
    klasifikasi: [],
    files: [],
    profiles: [],
    alerts: null,
    lastDuk: null,
    lastComp: null
  };

  function statusVerifBadge(st) {
    const s = String(st || 'MENUNGGU_VERIFIKASI').toUpperCase();
    if (s === 'TERVERIFIKASI') return '<span class="badge badge-aktif">✅ TERVERIFIKASI</span>';
    if (s === 'PERLU_PERBAIKAN') return '<span class="badge badge-kadaluarsa">⚠️ PERLU PERBAIKAN</span>';
    if (s === 'PENGAJUAN_HAPUS') return '<span class="badge badge-warning">📨 PENGAJUAN HAPUS</span>';
    return '<span class="badge badge-draf">⏳ MENUNGGU</span>';
  }

  function levelBadge(lvl, txt) {
    const l = String(lvl || '').toUpperCase();
    const cls = (l === 'LEWAT_BATAS' || l === 'KRITIS')
      ? 'badge-kadaluarsa'
      : (l === 'PERINGATAN' ? 'badge-warning' : (l === 'AMAN' ? 'badge-aktif' : 'badge-inaktif'));
    return '<span class="badge ' + cls + '">' + JDIH.Utils.escapeHtml(txt || '-') + '</span>';
  }

  function isValidPdfFile(file) {
    if (!file) return { valid: false, msg: 'Pilih berkas PDF terlebih dahulu.' };
    if (!/\.pdf$/i.test(file.name) && String(file.type).toLowerCase() !== 'application/pdf') {
      return { valid: false, msg: 'Jenis file ditolak. Wajib format PDF (.pdf).' };
    }
    if (file.size > 5 * 1024 * 1024) {
      return { valid: false, msg: 'Ukuran berkas melebihi batas 5 MB.' };
    }
    return { valid: true };
  }

  /**
   * ==========================================================================
   * HUB UTAMA PANEL ADMIN SDM (v4.0)
   * ==========================================================================
   */
  async function loadHrHub(subTab) {
    if (subTab) state.activeSubTab = subTab;
    const box = document.getElementById('adminHrContainer');
    if (!box) return;

    const isSuper = JDIH.Auth.isSuperAdmin();

    box.innerHTML = [
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'verify' ? 'btn-primary' : 'btn-outline') + '" data-ahr-sub="verify">✅ 1. Verifikasi &amp; Peringatan</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'profiles' ? 'btn-primary' : 'btn-outline') + '" data-ahr-sub="profiles">⏳ 2. Profil &amp; Estimasi Karier</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'duk' ? 'btn-primary' : 'btn-outline') + '" data-ahr-sub="duk">📋 3. Laporan DUK</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'competency' ? 'btn-primary' : 'btn-outline') + '" data-ahr-sub="competency">🎓 4. Kesesuaian Kompetensi</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'absensi' ? 'btn-primary' : 'btn-outline') + '" data-ahr-sub="absensi">🗓️ 5. Absensi &amp; Vision OCR</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'cuti' ? 'btn-primary' : 'btn-outline') + '" data-ahr-sub="cuti">🏖️ 6. Pemantauan Cuti</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'aset' ? 'btn-primary' : 'btn-outline') + '" data-ahr-sub="aset">🚗 7. Aset &amp; STNK Pegawai</button>',
      (isSuper ? '<button type="button" class="btn btn-sm ' + (state.activeSubTab === 'klasifikasi' ? 'btn-primary' : 'btn-outline') + '" data-ahr-sub="klasifikasi">⚙️ 8. Klasifikasi Berkas HR</button>' : ''),
      '</div>',
      '<div id="adminHrSubBody"></div>'
    ].join('');

    box.querySelectorAll('button[data-ahr-sub]').forEach(function (b) {
      b.addEventListener('click', function () { loadHrHub(b.dataset.ahrSub); });
    });

    const subBody = box.querySelector('#adminHrSubBody');
    if (state.activeSubTab === 'verify') await renderVerifySubTab(subBody);
    else if (state.activeSubTab === 'profiles') await renderProfilesSubTab(subBody);
    else if (state.activeSubTab === 'duk') await renderDukSubTab(subBody);
    else if (state.activeSubTab === 'competency') await renderCompetencySubTab(subBody);
    else if (state.activeSubTab === 'klasifikasi' && isSuper) await renderKlasifikasiSubTab(subBody);
    else if (JDIH.AdminHrOps) {
      if (state.activeSubTab === 'absensi') await JDIH.AdminHrOps.renderAbsensiSubTab(subBody);
      else if (state.activeSubTab === 'cuti') await JDIH.AdminHrOps.renderCutiSubTab(subBody);
      else if (state.activeSubTab === 'aset') await JDIH.AdminHrOps.renderAsetSubTab(subBody);
    }
  }

  /**
   * ==========================================================================
   * 1. ANTREAN VERIFIKASI BERKAS KEPEGAWAIAN + PAPAN PERINGATAN HARIAN
   * ==========================================================================
   */
  async function renderVerifySubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat antrean verifikasi SDM &amp; peringatan hitung mundur...</div>';

    try {
      const [alertsRes, klasRes, filesRes, profRes] = await Promise.all([
        JDIH.API.call('get_hr_alerts', { scope: 'all' }),
        JDIH.API.call('list_hr_klasifikasi', { include_inactive: false }),
        JDIH.API.call('list_hr_files', { scope: 'all' }),
        JDIH.API.call('list_hr_profiles', { scope: 'all', only_active: true })
      ]);

      state.alerts = alertsRes;
      state.klasifikasi = klasRes.items || [];
      state.files = filesRes.files || [];
      state.profiles = profRes.profiles || [];

      const al = alertsRes || {};
      const cutiCount = (al.cuti_hari_ini || []).length;

      // Bangun kotak peringatan cepat jika ada STR/SIP < 6 bulan, KP, Alih Kategori, KGB, atau STNK
      const alertLines = [];
      (al.str_expiring || []).slice(0, 4).forEach(function (x) {
        alertLines.push('🩺 <strong>STR ' + U.escapeHtml(x.nama_lengkap) + ':</strong> ' + U.escapeHtml(x.label) + ' (s.d. ' + U.formatDateID(x.target_date) + ')');
      });
      (al.sip_expiring || []).slice(0, 4).forEach(function (x) {
        alertLines.push('📜 <strong>SIP ' + U.escapeHtml(x.nama_lengkap) + ':</strong> ' + U.escapeHtml(x.label) + ' (s.d. ' + U.formatDateID(x.target_date) + ')');
      });
      (al.kp_upcoming || []).slice(0, 3).forEach(function (x) {
        alertLines.push('📈 <strong>Kenaikan Pangkat ' + U.escapeHtml(x.nama_lengkap) + ':</strong> ' + U.escapeHtml(x.label) + ' (' + U.formatDateID(x.effective_date) + ')');
      });
      (al.alih_kategori_ready || []).slice(0, 3).forEach(function (x) {
        alertLines.push('🎓 <strong>Alih Kategori ' + U.escapeHtml(x.nama_lengkap) + ':</strong> ' + U.escapeHtml(x.label));
      });
      (al.kgb_upcoming || []).slice(0, 3).forEach(function (x) {
        alertLines.push('💰 <strong>KGB ' + U.escapeHtml(x.nama_lengkap) + ':</strong> ' + U.escapeHtml(x.label) + ' (' + U.formatDateID(x.effective_date) + ')');
      });
      (al.stnk_pajak_expiring || []).slice(0, 3).forEach(function (a) {
        alertLines.push('🚗 <strong>Pajak STNK ' + U.escapeHtml(a.nama_aset) + ' [' + U.escapeHtml(a.nomor_polisi || '-') + ']:</strong> Pemegang ' + U.escapeHtml(a.nama_pemegang) + ' (Jatuh tempo: ' + U.formatDateID(a.tgl_pajak_tahunan) + ')');
      });

      const alertBoxHtml = alertLines.length > 0
        ? '<div class="detect-status detect-warn" style="flex-direction:column;align-items:flex-start;gap:4px;margin-bottom:14px;">' +
          '<strong>🔔 Peringatan Proaktif SDM &amp; Aset Hari Ini (' + U.formatDateID(al.today) + '):</strong>' +
          '<div style="font-size:12.5px;line-height:1.55;">' + alertLines.join('<br>') + '</div>' +
          '</div>'
        : '';

      const empOpts = '<option value="ALL">Semua Pegawai (' + state.profiles.length + ')</option>' +
        state.profiles.map(function (p) {
          return '<option value="' + U.escapeHtml(p.user_id) + '">' + U.escapeHtml(p.nama_lengkap + ' (' + p.username_nip + ')') + '</option>';
        }).join('');

      const klasOpts = '<option value="ALL">Semua Klasifikasi Berkas</option>' +
        state.klasifikasi.map(function (k) {
          return '<option value="' + U.escapeHtml(k.kode_klasifikasi) + '">' + U.escapeHtml(k.nama_klasifikasi) + '</option>';
        }).join('');

      bodyEl.innerHTML = [
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + (al.pending_verify_files || 0) + '</div><div class="stat-lbl">Menunggu Verifikasi</div></div>',
        '  <div class="stat-card stat-red"><div class="stat-num">' + (al.delete_request_files || 0) + '</div><div class="stat-lbl">Pengajuan Hapus</div></div>',
        '  <div class="stat-card stat-red"><div class="stat-num">' + ((al.str_expiring || []).length + (al.sip_expiring || []).length) + '</div><div class="stat-lbl">STR/SIP &lt; 6 Bulan</div></div>',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + ((al.kp_upcoming || []).length + (al.kgb_upcoming || []).length + (al.alih_kategori_ready || []).length) + '</div><div class="stat-lbl">Rencana KP/KGB/Alih</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + cutiCount + '</div><div class="stat-lbl">Sedang Cuti Hari Ini</div></div>',
        '</div>',
        alertBoxHtml,
        '<div class="card">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">✅ Kendali &amp; Verifikasi Berkas Kepegawaian Seluruh Pegawai (' + state.files.length + ' berkas)</h4>',
        '    <div class="form-hint">Periksa keterbacaan PDF, verifikasi berkas sah, minta perbaikan jika buram/salah, atau setujui pengajuan hapus pegawai.</div></div>',
        '    <button type="button" class="btn btn-primary btn-sm" id="btnAdminUploadHr">➕ Unggah Berkas Atas Nama Pegawai</button>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:12px;">',
        '      <input type="text" id="ahrSearch" class="input" placeholder="Cari nama, NIP, nomor, judul...">',
        '      <select id="ahrEmpFilter" class="select">' + empOpts + '</select>',
        '      <select id="ahrKlasFilter" class="select">' + klasOpts + '</select>',
        '      <select id="ahrVerifFilter" class="select">',
        '        <option value="ALL">Semua Status Verifikasi</option>',
        '        <option value="MENUNGGU_VERIFIKASI">⏳ Menunggu Verifikasi</option>',
        '        <option value="PENGAJUAN_HAPUS">📨 Pengajuan Hapus</option>',
        '        <option value="PERLU_PERBAIKAN">⚠️ Perlu Perbaikan</option>',
        '        <option value="TERVERIFIKASI">✅ Terverifikasi</option>',
        '      </select>',
        '      <select id="ahrStatusFilter" class="select"><option value="ALL">Semua Status File</option><option value="AKTIF">AKTIF</option><option value="INAKTIF">INAKTIF</option></select>',
        '    </div>',
        '    <div class="table-wrap"><table class="data-table">',
        '      <thead><tr><th>Pegawai</th><th>Klasifikasi &amp; Nomor</th><th>Judul &amp; Detail</th><th>Status</th><th>Aksi Verifikator SDM</th></tr></thead>',
        '      <tbody id="ahrFilesTbody"></tbody>',
        '    </table></div>',
        '  </div>',
        '</div>'
      ].join('');

      function paintTable() {
        const q = (bodyEl.querySelector('#ahrSearch')?.value || '').trim().toLowerCase();
        const emp = bodyEl.querySelector('#ahrEmpFilter')?.value || 'ALL';
        const kl = bodyEl.querySelector('#ahrKlasFilter')?.value || 'ALL';
        const sv = bodyEl.querySelector('#ahrVerifFilter')?.value || 'ALL';
        const sf = bodyEl.querySelector('#ahrStatusFilter')?.value || 'ALL';

        const list = state.files.filter(function (f) {
          if (emp !== 'ALL' && String(f.user_id) !== emp) return false;
          if (kl !== 'ALL' && f.kode_klasifikasi !== kl) return false;
          if (sv !== 'ALL' && String(f.status_verifikasi).toUpperCase() !== sv) return false;
          if (sf !== 'ALL' && String(f.status_file).toUpperCase() !== sf) return false;
          if (q) {
            const hay = [f.nama_pegawai, f.username_nip, f.nomor_dokumen, f.judul_berkas, f.nama_klasifikasi].join(' ').toLowerCase();
            if (hay.indexOf(q) === -1) return false;
          }
          return true;
        });

        const tbody = bodyEl.querySelector('#ahrFilesTbody');
        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:22px;color:var(--text-muted);">Tidak ada berkas kepegawaian sesuai filter.</td></tr>';
          return;
        }

        tbody.innerHTML = list.map(function (f) {
          const stV = String(f.status_verifikasi || 'MENUNGGU_VERIFIKASI').toUpperCase();
          const stF = String(f.status_file || 'AKTIF').toUpperCase();
          const reqDelNote = stV === 'PENGAJUAN_HAPUS'
            ? '<div style="margin-top:4px;padding:5px 7px;border-radius:6px;background:#fef3c7;font-size:11.5px;color:#92400e;"><strong>Alasan Hapus:</strong> ' + U.escapeHtml(f.alasan_pengajuan_hapus || '-') + '</div>'
            : '';
          const baTag = f.perlu_ba_alih_media === 'YA'
            ? '<div class="form-hint">' + (f.status_alih_media === 'SUDAH_BA' ? '📜 BA: ' + U.escapeHtml(f.nomor_ba_alih_media) : '⏳ Antrean BA Alih Media') + '</div>'
            : '';

          return '<tr' + (stV === 'PENGAJUAN_HAPUS' ? ' style="background:#fffbeb;"' : '') + '>' +
            '<td><strong>' + U.escapeHtml(f.nama_pegawai) + '</strong><div class="form-hint"><code>' + U.escapeHtml(f.username_nip) + '</code></div></td>' +
            '<td><span class="badge badge-akred">' + U.escapeHtml(f.nama_klasifikasi) + '</span><div class="doc-number" style="margin-top:3px;">' + U.escapeHtml(f.nomor_dokumen || '-') + '</div><div class="form-hint">v' + (f.versi_ke || 1) + ' • ' + U.formatSizeKB(f.ukuran_kb) + '</div></td>' +
            '<td><strong>' + U.escapeHtml(f.judul_berkas) + '</strong><div class="form-hint">Thn ' + U.escapeHtml(f.tahun_dokumen || '-') + (f.tanggal_berlaku_sd ? ' • Exp: ' + U.formatDateID(f.tanggal_berlaku_sd) : '') + (Number(f.jumlah_jp || 0) > 0 ? ' • ' + f.jumlah_jp + ' JP' : '') + '</div>' + baTag + reqDelNote + '</td>' +
            '<td><span class="badge ' + (stF === 'AKTIF' ? 'badge-aktif' : 'badge-inaktif') + '">' + stF + '</span><div style="margin-top:4px;">' + statusVerifBadge(stV) + '</div></td>' +
            '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
            '  <button type="button" class="btn btn-primary btn-xs" data-vact="view" data-id="' + U.escapeHtml(f.hr_doc_id) + '">🛡️ WM+QR</button>' +
            '  <button type="button" class="btn btn-accent btn-xs" data-vact="raw" data-id="' + U.escapeHtml(f.hr_doc_id) + '">⬇️ Utuh</button>' +
            (stV !== 'TERVERIFIKASI' && stV !== 'PENGAJUAN_HAPUS' ? '<button type="button" class="btn btn-success btn-xs" data-vact="VERIFY" data-id="' + U.escapeHtml(f.hr_doc_id) + '">✅ Verifikasi</button>' : '') +
            (stV === 'MENUNGGU_VERIFIKASI' ? '<button type="button" class="btn btn-warning btn-xs" data-vact="REJECT_REVISION" data-id="' + U.escapeHtml(f.hr_doc_id) + '">↩️ Perbaikan</button>' : '') +
            (stV === 'PENGAJUAN_HAPUS' ? '<button type="button" class="btn btn-danger btn-xs" data-vact="APPROVE_DELETE" data-id="' + U.escapeHtml(f.hr_doc_id) + '">✅ Setujui Hapus</button><button type="button" class="btn btn-outline btn-xs" data-vact="REJECT_DELETE" data-id="' + U.escapeHtml(f.hr_doc_id) + '">❌ Tolak Hapus</button>' : '') +
            '  <button type="button" class="btn btn-outline btn-xs" data-vact="TOGGLE_ACTIVE" data-id="' + U.escapeHtml(f.hr_doc_id) + '">' + (stF === 'AKTIF' ? 'Set Inaktif' : 'Set Aktif') + '</button>' +
            '</div></td>' +
            '</tr>';
        }).join('');

        tbody.querySelectorAll('button[data-vact]').forEach(function (b) {
          b.addEventListener('click', function () {
            const f = state.files.find(function (x) { return x.hr_doc_id === b.dataset.id; });
            if (!f) return;
            const act = b.dataset.vact;
            if (act === 'view' || act === 'raw') openHrPdfAdmin(f, act);
            else runVerifyDecision(f, act, bodyEl);
          });
        });
      }

      paintTable();
      ['#ahrSearch', '#ahrEmpFilter', '#ahrKlasFilter', '#ahrVerifFilter', '#ahrStatusFilter'].forEach(function (s) {
        const el = bodyEl.querySelector(s);
        if (el) el.addEventListener(s === '#ahrSearch' ? 'input' : 'change', paintTable);
      });

      bodyEl.querySelector('#btnAdminUploadHr').addEventListener('click', function () {
        openAdminUploadHrModal(function () { renderVerifySubTab(bodyEl); });
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  async function openHrPdfAdmin(f, mode) {
    const U = JDIH.Utils;
    U.setLoading(true, mode === 'raw' ? 'Mengunduh PDF asli utuh...' : 'Membuka PDF ber-Watermark & QR...');
    try {
      const st = await JDIH.API.call('stream_hr_file', { hr_doc_id: f.hr_doc_id, intent: mode === 'raw' ? 'download' : 'view' });
      U.setLoading(false);
      if (mode === 'raw') {
        JDIH.Ecosystem.downloadOriginalPdf(st);
      } else {
        await JDIH.Ecosystem.openPrivatePdfViewer(st, {
          doc_id: f.hr_doc_id,
          nomor_dokumen: f.nomor_dokumen || f.hr_doc_id,
          judul_dokumen: f.nama_pegawai + ' — ' + f.judul_berkas,
          status_file: f.status_file,
          status_verifikasi: f.status_verifikasi,
          label_kategori: 'KEPEGAWAIAN • ' + f.nama_klasifikasi,
          allow_original_download: true
        }, false);
      }
    } catch (err) {
      U.setLoading(false);
      U.showToast(err.message, 'error');
    }
  }

  async function runVerifyDecision(f, decision, bodyEl) {
    const U = JDIH.Utils;
    let catatan = '';
    if (decision === 'REJECT_REVISION') {
      catatan = prompt('Masukkan catatan kekurangan / perbaikan untuk "' + f.judul_berkas + '" (' + f.nama_pegawai + '):');
      if (catatan === null || !catatan.trim()) return;
    } else if (decision === 'APPROVE_DELETE') {
      if (!confirm('Setujui penghapusan berkas "' + f.judul_berkas + '" milik ' + f.nama_pegawai + '?')) return;
      catatan = 'Penghapusan disetujui Admin SDM';
    } else if (decision === 'REJECT_DELETE') {
      catatan = prompt('Alasan penolakan pengajuan hapus (opsional):', 'Berkas masih diperlukan untuk akreditasi');
      if (catatan === null) return;
    } else if (decision === 'VERIFY') {
      catatan = prompt('Verifikasi berkas "' + f.judul_berkas + '" milik ' + f.nama_pegawai + '?\nCatatan opsional:', 'Sesuai dan terbaca jelas');
      if (catatan === null) return;
    }

    U.setLoading(true, 'Memproses keputusan verifikasi SDM...');
    try {
      await JDIH.API.call('verify_hr_file', {
        hr_doc_id: f.hr_doc_id,
        decision: decision,
        catatan: catatan,
        status_file: f.status_file === 'AKTIF' ? 'INAKTIF' : 'AKTIF'
      });
      U.showToast('Status berkas kepegawaian berhasil diperbarui!', 'success');
      await renderVerifySubTab(bodyEl);
    } catch (err) {
      U.showToast(err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  function openAdminUploadHrModal(onDone) {
    const U = JDIH.Utils;
    let selectedFile = null;
    let modal = document.getElementById('adminUploadHrModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminUploadHrModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const empOpts = state.profiles.map(function (p) {
      return '<option value="' + U.escapeHtml(p.user_id) + '">' + U.escapeHtml(p.nama_lengkap + ' (' + p.username_nip + ')') + '</option>';
    }).join('');
    const klasOpts = state.klasifikasi.map(function (k) {
      return '<option value="' + U.escapeHtml(k.kode_klasifikasi) + '">' + U.escapeHtml(k.nama_klasifikasi) + '</option>';
    }).join('');

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>➕ Unggah Berkas PDF Atas Nama Pegawai (Verifikator SDM)</h3><button type="button" class="modal-close" id="closeAuhM">&times;</button></div>',
      '  <form id="adminUploadHrForm"><div class="modal-body" style="max-height:72vh;overflow-y:auto;">',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Pegawai Pemilik Berkas *</label><select id="auhEmp" class="select" required>' + empOpts + '</select></div>',
      '      <div class="form-group"><label class="form-label">Klasifikasi Berkas *</label><select id="auhKlas" class="select" required>' + klasOpts + '</select></div>',
      '    </div>',
      '    <div class="form-group"><label class="form-label">File PDF (Wajib .pdf, Maks. 5 MB) *</label><input type="file" id="auhPdf" class="input" accept=".pdf,application/pdf" required><div id="auhOcrArea" class="hidden" style="margin-top:6px;"></div></div>',
      '    <div class="form-grid-2">',
      '      <div class="form-group"><label class="form-label">Nomor Surat / SK / STR / SIP</label><input type="text" id="auhNomor" class="input" placeholder="Ketik manual atau klik hasil OCR"></div>',
      '      <div class="form-group"><label class="form-label">Judul Berkas *</label><input type="text" id="auhJudul" class="input" required placeholder="Misal: SK Kenaikan Pangkat III/c 2026"></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Tahun</label><input type="number" id="auhTahun" class="input" value="' + new Date().getFullYear() + '"></div>',
      '      <div class="form-group"><label class="form-label">Tgl Berlaku s.d. (Opsional)</label><input type="date" id="auhExp" class="input"></div>',
      '      <div class="form-group"><label class="form-label">JP Pelatihan &amp; Tag</label><div style="display:flex;gap:5px;"><input type="number" id="auhJp" class="input" style="width:72px;" value="0"><input type="text" id="auhTag" class="input" placeholder="BTCLS/PPI"></div></div>',
      '    </div>',
      '    <div style="display:flex;gap:16px;flex-wrap:wrap;margin:6px 0 10px 0;font-size:13px;">',
      '      <label style="cursor:pointer;"><input type="checkbox" id="auhAutoVerif" checked> ✅ Langsung setel <strong>TERVERIFIKASI</strong></label>',
      '      <label style="cursor:pointer;"><input type="checkbox" id="auhPerluBa"> 📜 Hasil scan Hardcopy (masuk antrean BA Alih Media)</label>',
      '    </div>',
      '    <div id="auhBaBox" class="hidden form-grid-2"><div class="form-group"><label class="form-label">Kondisi Fisik</label><select id="auhKondisi" class="select"><option value="Baik">Baik</option><option value="Cukup">Cukup</option><option value="Rusak Ringan">Rusak Ringan</option></select></div><div class="form-group"><label class="form-label">Lokasi Simpan Fisik Asli</label><input type="text" id="auhLokasi" class="input" placeholder="Lemari Arsip TU"></div></div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelAuhM">Batal</button><button type="submit" class="btn btn-primary" id="saveAuhBtn">💾 Unggah &amp; Simpan</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeAuhM').addEventListener('click', closeFn);
    modal.querySelector('#cancelAuhM').addEventListener('click', closeFn);

    const baChk = modal.querySelector('#auhPerluBa');
    baChk.addEventListener('change', function () { modal.querySelector('#auhBaBox').classList.toggle('hidden', !baChk.checked); });

    const pdfInp = modal.querySelector('#auhPdf');
    const ocrArea = modal.querySelector('#auhOcrArea');
    pdfInp.addEventListener('change', function () {
      const f = pdfInp.files && pdfInp.files[0];
      if (!f) { selectedFile = null; ocrArea.classList.add('hidden'); return; }
      const chk = isValidPdfFile(f);
      if (!chk.valid) { U.showToast(chk.msg, 'error'); pdfInp.value = ''; selectedFile = null; return; }
      selectedFile = f;
      ocrArea.innerHTML = '<button type="button" class="btn btn-outline btn-xs" id="btnAuhRunOcr">🔍 Pindai Semua Nomor Surat pada PDF (OCR)</button>';
      ocrArea.classList.remove('hidden');
      ocrArea.querySelector('#btnAuhRunOcr').addEventListener('click', async function () {
        this.disabled = true;
        this.textContent = '⏳ Memindai OCR...';
        try {
          const b64 = await U.readFileAsBase64(f);
          const res = await JDIH.API.call('ocr_extract_all_numbers', { base64: b64, file_name: f.name }, { timeoutMs: 60000 });
          if (res.candidates && res.candidates.length > 0) {
            if (!modal.querySelector('#auhNomor').value.trim()) modal.querySelector('#auhNomor').value = res.candidates[0].nomor;
            ocrArea.innerHTML = '<div style="display:flex;gap:4px;flex-wrap:wrap;">' + res.candidates.map(function (c) {
              return '<button type="button" class="btn btn-outline btn-xs auh-pick" data-num="' + U.escapeHtml(c.nomor) + '"><code>' + U.escapeHtml(c.nomor) + '</code></button>';
            }).join('') + '</div>';
            ocrArea.querySelectorAll('.auh-pick').forEach(function (b) {
              b.addEventListener('click', function () { modal.querySelector('#auhNomor').value = b.dataset.num; });
            });
          } else {
            ocrArea.innerHTML = '<span class="form-hint">Tidak ditemukan pola nomor otomatis.</span>';
          }
        } catch (err) {
          U.showToast(err.message, 'error');
        }
      });
    });

    modal.querySelector('#adminUploadHrForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!selectedFile) return;
      U.setLoading(true, 'Mengunggah berkas PDF ke folder pegawai...');
      try {
        await JDIH.API.call('upload_hr_file', {
          target_user_id: modal.querySelector('#auhEmp').value,
          kode_klasifikasi: modal.querySelector('#auhKlas').value,
          nomor_dokumen: modal.querySelector('#auhNomor').value.trim(),
          judul_berkas: modal.querySelector('#auhJudul').value.trim(),
          tahun_dokumen: modal.querySelector('#auhTahun').value.trim(),
          tanggal_berlaku_sd: modal.querySelector('#auhExp').value,
          jumlah_jp: Number(modal.querySelector('#auhJp').value || 0),
          jenis_pelatihan_tag: modal.querySelector('#auhTag').value.trim(),
          auto_verify: modal.querySelector('#auhAutoVerif').checked,
          perlu_ba_alih_media: baChk.checked ? 'YA' : 'TIDAK',
          kondisi_fisik_asli: modal.querySelector('#auhKondisi').value,
          lokasi_fisik_asli: modal.querySelector('#auhLokasi').value.trim(),
          file_pdf: { name: selectedFile.name, mimeType: 'application/pdf', base64: await U.readFileAsBase64(selectedFile) }
        }, { timeoutMs: 90000 });
        U.showToast('Berkas pegawai berhasil diunggah!', 'success');
        closeFn();
        if (typeof onDone === 'function') await onDone();
      } catch (err) {
        U.showToast(err.message, 'error');
      } finally {
        U.setLoading(false);
      }
    });
  }

  /**
   * ==========================================================================
   * 2. PROFIL PEGAWAI & ESTIMASI KARIER (STR/SIP/KP/JENJANG/ALIH/KGB + OVERRIDE)
   * ==========================================================================
   */
  async function renderProfilesSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Menghitung estimasi karier &amp; hitung mundur harian seluruh pegawai...</div>';
    try {
      const res = await JDIH.API.call('list_hr_profiles', { scope: 'all', only_active: true });
      state.profiles = res.profiles || [];

      bodyEl.innerHTML = [
        '<div class="card">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">⏳ Profil Kepegawaian, Hitung Mundur STR/SIP (&lt;6 Bln) &amp; Estimasi Karier (' + state.profiles.length + ' Pegawai)</h4>',
        '    <div class="form-hint">Estimasi KP (6 periode BKN), Jenjang/Ukom, Alih Kategori (Terampil→Ahli) &amp; KGB dihitung otomatis dan dapat di-<strong>override manual</strong> oleh Admin SDM.</div></div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:12px;">',
        '      <input type="text" id="profSearch" class="input" placeholder="Cari nama, NIP, profesi, golongan...">',
        '      <select id="profStatFilter" class="select"><option value="ALL">Semua Status (PNS/PPPK/Non-ASN)</option><option value="PNS">PNS</option><option value="PPPK">PPPK</option><option value="NON_ASN">Non-ASN / BLUD</option></select>',
        '      <select id="profAlertFilter" class="select"><option value="ALL">Semua Pegawai</option><option value="ALERT">🔔 Hanya yang Ada Peringatan Jatuh Tempo</option></select>',
        '    </div>',
        '    <div class="table-wrap"><table class="data-table">',
        '      <thead><tr><th>Pegawai &amp; Status</th><th>STR &amp; SIP (&lt;6 Bln)</th><th>Estimasi KP &amp; Jenjang</th><th>Alih Kategori &amp; KGB</th><th>Aksi</th></tr></thead>',
        '      <tbody id="profTbody"></tbody>',
        '    </table></div>',
        '  </div>',
        '</div>'
      ].join('');

      function paintProfiles() {
        const q = (bodyEl.querySelector('#profSearch')?.value || '').trim().toLowerCase();
        const st = bodyEl.querySelector('#profStatFilter')?.value || 'ALL';
        const af = bodyEl.querySelector('#profAlertFilter')?.value || 'ALL';

        const list = state.profiles.filter(function (p) {
          if (st !== 'ALL' && String(p.status_kepegawaian).toUpperCase() !== st) return false;
          if (af === 'ALERT' && !(p.estimates && p.estimates.has_any_alert)) return false;
          if (q) {
            const hay = [p.nama_lengkap, p.username_nip, p.profesi, p.pangkat_golongan, p.klaster_unit].join(' ').toLowerCase();
            if (hay.indexOf(q) === -1) return false;
          }
          return true;
        });

        const tbody = bodyEl.querySelector('#profTbody');
        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-muted);">Tidak ada profil sesuai filter.</td></tr>';
          return;
        }

        tbody.innerHTML = list.map(function (p) {
          const e = p.estimates || {};
          return '<tr>' +
            '<td><strong>' + U.escapeHtml(p.nama_lengkap) + '</strong><div class="form-hint"><code>' + U.escapeHtml(p.username_nip) + '</code> • <span class="badge badge-draf">' + U.escapeHtml(p.status_kepegawaian) + '</span> ' + U.escapeHtml(p.pangkat_golongan || '') + '</div><div class="form-hint">' + U.escapeHtml(p.profesi || p.jabatan || '-') + ' • ' + U.escapeHtml(p.klaster_unit || '-') + '</div></td>' +
            '<td><div>STR: ' + levelBadge(e.str && e.str.level, e.str && e.str.label) + '</div><div style="margin-top:4px;">SIP: ' + levelBadge(e.sip && e.sip.level, e.sip && e.sip.label) + '</div></td>' +
            '<td><div>KP: ' + levelBadge(e.kp && e.kp.level, (e.kp && e.kp.effective_date ? U.formatDateID(e.kp.effective_date) + ' (' + e.kp.label + ')' : '-')) + (e.kp && e.kp.is_override ? ' <small>✏️</small>' : '') + '</div>' +
            '<div style="margin-top:4px;">Jenjang: ' + levelBadge(e.jenjang && e.jenjang.level, e.jenjang && e.jenjang.label) + '</div></td>' +
            '<td><div>Alih: ' + (e.alih_kategori && e.alih_kategori.alert ? '<span class="badge badge-akred">' + U.escapeHtml(e.alih_kategori.label) + '</span>' : '<span class="form-hint">' + U.escapeHtml((e.alih_kategori && e.alih_kategori.label) || '-') + '</span>') + '</div>' +
            '<div style="margin-top:4px;">KGB: ' + levelBadge(e.kgb && e.kgb.level, (e.kgb && e.kgb.effective_date ? U.formatDateID(e.kgb.effective_date) + ' (' + e.kgb.label + ')' : '-')) + (e.kgb && e.kgb.is_override ? ' <small>✏️</small>' : '') + '</div></td>' +
            '<td><button type="button" class="btn btn-primary btn-xs" data-edit-prof="' + U.escapeHtml(p.user_id) + '">✏️ Edit &amp; Override</button></td>' +
            '</tr>';
        }).join('');

        tbody.querySelectorAll('button[data-edit-prof]').forEach(function (b) {
          b.addEventListener('click', function () {
            const p = state.profiles.find(function (x) { return x.user_id === b.dataset.editProf; });
            if (p) openProfileOverrideModal(p, function () { renderProfilesSubTab(bodyEl); });
          });
        });
      }

      paintProfiles();
      bodyEl.querySelector('#profSearch').addEventListener('input', paintProfiles);
      bodyEl.querySelector('#profStatFilter').addEventListener('change', paintProfiles);
      bodyEl.querySelector('#profAlertFilter').addEventListener('change', paintProfiles);
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  function openProfileOverrideModal(pr, onSaved) {
    const U = JDIH.Utils;
    const e = pr.estimates || {};
    let modal = document.getElementById('adminProfOverrideModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminProfOverrideModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const pendOpts = ['', 'SMA', 'SMK', 'D1', 'D2', 'D3', 'D4', 'S1', 'PROFESI', 'S2', 'S3'].map(function (ed) {
      const sel = String(pr.pendidikan_terakhir || '').toUpperCase() === ed ? ' selected' : '';
      return '<option value="' + ed + '"' + sel + '>' + (ed || '- Pilih -') + '</option>';
    }).join('');

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>✏️ Edit Profil &amp; Override Estimasi Karier — ' + U.escapeHtml(pr.nama_lengkap) + '</h3><button type="button" class="modal-close" id="closePoM">&times;</button></div>',
      '  <form id="adminProfOverrideForm"><div class="modal-body" style="max-height:74vh;overflow-y:auto;">',
      '    <div id="poSmartRuleBanner" class="detect-status detect-ok" style="margin-bottom:12px;font-size:12.5px;"></div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Status Kepegawaian *</label><select id="poStat" class="select"><option value="PNS"' + (pr.status_kepegawaian === 'PNS' ? ' selected' : '') + '>PNS</option><option value="PPPK"' + (pr.status_kepegawaian === 'PPPK' ? ' selected' : '') + '>PPPK</option><option value="NON_ASN"' + (pr.status_kepegawaian === 'NON_ASN' ? ' selected' : '') + '>Non-ASN / BLUD / Sukwan</option></select></div>',
      '      <div class="form-group"><label class="form-label">Jenis Tenaga *</label><select id="poTenaga" class="select"><option value="NAKES"' + (pr.jenis_tenaga !== 'NON_NAKES' ? ' selected' : '') + '>Tenaga Kesehatan (Nakes)</option><option value="NON_NAKES"' + (pr.jenis_tenaga === 'NON_NAKES' ? ' selected' : '') + '>Tenaga Non-Kesehatan</option></select></div>',
      '      <div class="form-group"><label class="form-label">Profesi / Jabatan</label><input type="text" id="poProfesi" class="input" value="' + U.escapeHtml(pr.profesi || pr.jabatan || '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label" id="poGolLbl">Pangkat / Golongan</label><input type="text" id="poGol" class="input" list="poGolDatalist" value="' + U.escapeHtml(pr.pangkat_golongan || '') + '"><datalist id="poGolDatalist"></datalist></div>',
      '      <div class="form-group"><label class="form-label" id="poTmtPLbl">TMT Pangkat Terakhir</label><input type="date" id="poTmtP" class="input" value="' + U.escapeHtml(pr.tmt_pangkat || '') + '"></div>',
      '      <div class="form-group"><label class="form-label">Kategori Jabatan Fungsional</label><select id="poJf" class="select"><option value="NON_JF"' + (pr.kategori_jf === 'NON_JF' ? ' selected' : '') + '>Pelaksana / Struktural / Non-JF</option><option value="KETERAMPILAN"' + (pr.kategori_jf === 'KETERAMPILAN' ? ' selected' : '') + '>JF Keterampilan (Terampil/Mahir/Penyelia)</option><option value="KEAHLIAN"' + (pr.kategori_jf === 'KEAHLIAN' ? ' selected' : '') + '>JF Keahlian (Ahli Pertama/Muda/Madya)</option></select></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">TMT Jabatan</label><input type="date" id="poTmtJ" class="input" value="' + U.escapeHtml(pr.tmt_jabatan || '') + '"></div>',
      '      <div class="form-group"><label class="form-label">MKG (Tahun / Bulan)</label><div style="display:flex;gap:6px;"><input type="number" id="poMkgT" min="0" class="input" value="' + Number(pr.mkg_tahun || 0) + '" placeholder="Thn"><input type="number" id="poMkgB" min="0" max="11" class="input" value="' + Number(pr.mkg_bulan || 0) + '" placeholder="Bln"></div></div>',
      '      <div class="form-group"><label class="form-label">TMT KGB Terakhir</label><input type="date" id="poTmtKgb" class="input" value="' + U.escapeHtml(pr.tmt_kgb_terakhir || '') + '"></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Pendidikan &amp; Jurusan</label><div style="display:flex;gap:5px;"><select id="poPend" class="select" style="width:98px;">' + pendOpts + '</select><input type="text" id="poJur" class="input" value="' + U.escapeHtml(pr.jurusan_pendidikan || '') + '" placeholder="Jurusan"></div></div>',
      '      <div class="form-group"><label class="form-label">SK Izin / Tugas Belajar</label><select id="poIbel" class="select"><option value="TIDAK"' + (pr.ada_sk_izin_tugas_belajar !== 'YA' ? ' selected' : '') + '>Tidak Ada</option><option value="YA"' + (pr.ada_sk_izin_tugas_belajar === 'YA' ? ' selected' : '') + '>Ada SK Ibel/Tubel</option></select></div>',
      '      <div class="form-group"><label class="form-label">Tanggal Lahir &amp; TMT Masuk</label><div style="display:flex;gap:5px;"><input type="date" id="poTglLahir" class="input" value="' + U.escapeHtml(pr.tanggal_lahir || '') + '" title="Tanggal Lahir"><input type="date" id="poTmtMasuk" class="input" value="' + U.escapeHtml(pr.tmt_masuk_kerja || '') + '" title="TMT Masuk Kerja"></div></div>',
      '    </div>',
      '    <div class="form-grid-3">',
      '      <div class="form-group"><label class="form-label">Mode Masa Berlaku STR</label><select id="poStrLife" class="select"><option value="YA"' + (pr.str_seumur_hidup === 'YA' ? ' selected' : '') + '>YA (e-STR Seumur Hidup)</option><option value="TIDAK"' + (pr.str_seumur_hidup !== 'YA' ? ' selected' : '') + '>TIDAK (Berbatas Tanggal)</option></select></div>',
      '      <div class="form-group"><label class="form-label">STR Berlaku s.d.</label><input type="date" id="poStrExp" class="input" value="' + U.escapeHtml(pr.str_berlaku_sd || '') + '"></div>',
      '      <div class="form-group"><label class="form-label">SIP Berlaku s.d.</label><input type="date" id="poSipExp" class="input" value="' + U.escapeHtml(pr.sip_berlaku_sd || '') + '"></div>',
      '    </div>',
      '    <div id="poOverrideBox" style="padding:12px;border-radius:8px;background:#f0f9ff;border:1px solid #bae6fd;margin-top:8px;">',
      '      <strong style="color:var(--primary);">🔧 Koreksi Manual / Override Estimasi Karier oleh Admin SDM</strong>',
      '      <div class="form-hint" id="poOverrideHint" style="margin-top:2px;">Kosongkan tanggal untuk memakai hitungan otomatis sistem. Field yang tidak berlaku otomatis dikunci.</div>',
      '      <div class="form-grid-2" style="margin-top:8px;">',
      '        <div class="form-group"><label class="form-label">Override Kenaikan Pangkat (Sistem: ' + U.formatDateID(e.kp && e.kp.system_date) + ')</label><input type="date" id="poKpOvr" class="input" value="' + U.escapeHtml(pr.kp_override_tgl || '') + '"></div>',
      '        <div class="form-group"><label class="form-label">Override Kenaikan Jenjang/Ukom (Sistem: ' + U.formatDateID(e.jenjang && e.jenjang.system_date) + ')</label><input type="date" id="poJenOvr" class="input" value="' + U.escapeHtml(pr.jenjang_override_tgl || '') + '"></div>',
      '        <div class="form-group"><label class="form-label">Override KGB Berikutnya (Sistem: ' + U.formatDateID(e.kgb && e.kgb.system_date) + ')</label><input type="date" id="poKgbOvr" class="input" value="' + U.escapeHtml(pr.kgb_override_tgl || '') + '"></div>',
      '        <div class="form-group"><label class="form-label">Status &amp; Target Alih Kategori (Terampil → Ahli)</label><div style="display:flex;gap:5px;"><select id="poAlihSt" class="select">' +
        ['AUTO', 'MEMENUHI_SYARAT', 'PROSES_UKOM', 'SELESAI', 'TIDAK_BERLAKU'].map(function (st) {
          return '<option value="' + st + '"' + (String(pr.alih_kategori_status || 'AUTO') === st ? ' selected' : '') + '>' + st.replace(/_/g, ' ') + '</option>';
        }).join('') + '</select><input type="date" id="poAlihTgl" class="input" value="' + U.escapeHtml(pr.alih_kategori_override_tgl || '') + '"></div></div>',
      '      </div>',
      '      <div class="form-group" style="margin-bottom:0;"><label class="form-label">Catatan SDM</label><input type="text" id="poCatatan" class="input" value="' + U.escapeHtml(pr.catatan_sdm || '') + '"></div>',
      '    </div>',
      '  </div><div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelPoM">Batal</button><button type="submit" class="btn btn-primary">💾 Simpan Profil &amp; Override</button></div></form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closePoM').addEventListener('click', closeFn);
    modal.querySelector('#cancelPoM').addEventListener('click', closeFn);

    const elStat = modal.querySelector('#poStat');
    const elTenaga = modal.querySelector('#poTenaga');
    const elGol = modal.querySelector('#poGol');
    const elGolLbl = modal.querySelector('#poGolLbl');
    const elGolList = modal.querySelector('#poGolDatalist');
    const elTmtP = modal.querySelector('#poTmtP');
    const elTmtPLbl = modal.querySelector('#poTmtPLbl');
    const elJf = modal.querySelector('#poJf');
    const elTmtJ = modal.querySelector('#poTmtJ');
    const elMkgT = modal.querySelector('#poMkgT');
    const elMkgB = modal.querySelector('#poMkgB');
    const elTmtKgb = modal.querySelector('#poTmtKgb');
    const elPend = modal.querySelector('#poPend');
    const elIbel = modal.querySelector('#poIbel');
    const elStrLife = modal.querySelector('#poStrLife');
    const elStrExp = modal.querySelector('#poStrExp');
    const elSipExp = modal.querySelector('#poSipExp');
    const elKpOvr = modal.querySelector('#poKpOvr');
    const elJenOvr = modal.querySelector('#poJenOvr');
    const elKgbOvr = modal.querySelector('#poKgbOvr');
    const elAlihSt = modal.querySelector('#poAlihSt');
    const elAlihTgl = modal.querySelector('#poAlihTgl');
    const banner = modal.querySelector('#poSmartRuleBanner');

    const PNS_GRADES = ['I/a', 'I/b', 'I/c', 'I/d', 'II/a', 'II/b', 'II/c', 'II/d', 'III/a', 'III/b', 'III/c', 'III/d', 'IV/a', 'IV/b', 'IV/c', 'IV/d', 'IV/e'];
    const PPPK_GRADES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII'];

    function setFieldLock(el, isLocked, resetVal) {
      if (!el) return;
      el.disabled = Boolean(isLocked);
      if (isLocked && resetVal !== undefined) {
        el.value = resetVal;
      }
    }

    function applySmartAdminProfileRules() {
      const st = elStat.value;
      const isPns = st === 'PNS';
      const isPppk = st === 'PPPK';
      const isNonAsn = st === 'NON_ASN';
      const isNakes = elTenaga.value !== 'NON_NAKES';

      // 1. Aturan Status Kepegawaian (PNS / PPPK / Non-ASN)
      if (isNonAsn) {
        elGolLbl.textContent = 'Golongan (Tidak Berlaku — Non-ASN)';
        elGol.placeholder = 'Tidak berlaku untuk Non-ASN';
        elGolList.innerHTML = '';
        elTmtPLbl.textContent = 'TMT Pangkat (Tidak Berlaku)';
        setFieldLock(elGol, true, '');
        setFieldLock(elTmtP, true, '');
        setFieldLock(elJf, true, 'NON_JF');
        setFieldLock(elTmtJ, true, '');
        setFieldLock(elMkgT, true, 0);
        setFieldLock(elMkgB, true, 0);
        setFieldLock(elTmtKgb, true, '');
        setFieldLock(elIbel, true, 'TIDAK');
      } else if (isPppk) {
        elGolLbl.textContent = 'Golongan PPPK (I s.d. XVII)';
        elGol.placeholder = 'Contoh: V / VII / IX / X';
        elGolList.innerHTML = PPPK_GRADES.map(function (g) { return '<option value="' + g + '">'; }).join('');
        elTmtPLbl.textContent = 'TMT Kontrak / Golongan PPPK';
        setFieldLock(elGol, false);
        setFieldLock(elTmtP, false);
        setFieldLock(elJf, false);
        setFieldLock(elTmtJ, false);
        setFieldLock(elMkgT, false);
        setFieldLock(elMkgB, false);
        setFieldLock(elTmtKgb, false);
        setFieldLock(elIbel, true, 'TIDAK');
      } else {
        elGolLbl.textContent = 'Pangkat / Golongan PNS (I/a s.d. IV/e)';
        elGol.placeholder = 'Contoh: II/d, III/a, III/b, IV/a';
        elGolList.innerHTML = PNS_GRADES.map(function (g) { return '<option value="' + g + '">'; }).join('');
        elTmtPLbl.textContent = 'TMT Pangkat Terakhir';
        setFieldLock(elGol, false);
        setFieldLock(elTmtP, false);
        setFieldLock(elJf, false);
        setFieldLock(elTmtJ, false);
        setFieldLock(elMkgT, false);
        setFieldLock(elMkgB, false);
        setFieldLock(elTmtKgb, false);
        setFieldLock(elIbel, false);
      }

      // 2. Aturan Jalur Karier & Override (KP, Jenjang, Alih Kategori, KGB)
      const jf = elJf.value;
      const canKp = isPns;
      const canKgb = isPns || isPppk;
      const canJenjang = isPns && (jf === 'KETERAMPILAN' || jf === 'KEAHLIAN');
      const canAlih = isPns && jf === 'KETERAMPILAN';

      setFieldLock(elKpOvr, !canKp, '');
      setFieldLock(elKgbOvr, !canKgb, '');
      setFieldLock(elJenOvr, !canJenjang, '');
      setFieldLock(elAlihSt, !canAlih, canAlih ? undefined : 'TIDAK_BERLAKU');
      setFieldLock(elAlihTgl, !canAlih, '');

      // 3. Aturan Jenis Tenaga (Nakes vs Non-Nakes) & STR Seumur Hidup
      if (!isNakes) {
        setFieldLock(elStrLife, true, 'TIDAK');
        setFieldLock(elStrExp, true, '');
        setFieldLock(elSipExp, true, '');
      } else {
        setFieldLock(elStrLife, false);
        setFieldLock(elSipExp, false);
        const isStrLifetime = elStrLife.value === 'YA';
        setFieldLock(elStrExp, isStrLifetime, '');
      }

      // 4. Banner Panduan Cerdas Real-Time
      const notes = [];
      if (isNonAsn) {
        notes.push('Mode <strong>Non-ASN / BLUD</strong>: Golongan, JF, Kenaikan Pangkat, Jenjang, Alih Kategori &amp; KGB otomatis dikunci (Tidak Berlaku).');
      } else if (isPppk) {
        notes.push('Mode <strong>PPPK</strong>: KGB 2 tahunan aktif. Kenaikan Pangkat PNS, Kenaikan Jenjang PNS &amp; Alih Kategori otomatis dikunci (Tidak Berlaku).');
      } else if (jf === 'NON_JF') {
        notes.push('Mode <strong>PNS Non-JF (Pelaksana/Struktural)</strong>: Kenaikan Pangkat Reguler (4 th) &amp; KGB aktif. Kenaikan Jenjang &amp; Alih Kategori otomatis dikunci.');
      } else if (jf === 'KEAHLIAN') {
        notes.push('Mode <strong>PNS JF Keahlian</strong>: KP (min. 2 th), Kenaikan Jenjang/Ukom &amp; KGB aktif. Alih Kategori Terampil→Ahli dikunci karena sudah di kategori Keahlian.');
      } else {
        const highEdu = ['D4', 'S1', 'PROFESI', 'S2', 'S3'].indexOf(elPend.value) !== -1;
        const ibelOk = elIbel.value === 'YA';
        notes.push('Mode <strong>PNS JF Keterampilan</strong>: KP, Jenjang, KGB &amp; Alih Kategori aktif.' +
          (highEdu && ibelOk ? ' <strong style="color:#15803d;">🎓 Memenuhi syarat Alih Kategori (Terampil → Ahli)!</strong>' : ' (Alih Kategori terdeteksi otomatis jika Pendidikan D4/S1/Profesi + SK Ibel/Tubel).'));
      }
      if (!isNakes) {
        notes.push('<strong>Non-Nakes</strong>: Kolom STR &amp; SIP otomatis dikunci.');
      } else if (elStrLife.value === 'YA') {
        notes.push('<strong>e-STR Seumur Hidup</strong>: Tanggal berakhir STR dikunci (tidak memicu peringatan kadaluarsa).');
      }
      banner.innerHTML = '🧠 ' + notes.join(' • ');
    }

    [elStat, elTenaga, elJf, elStrLife, elPend, elIbel].forEach(function (el) {
      el.addEventListener('change', applySmartAdminProfileRules);
    });
    applySmartAdminProfileRules();

    modal.querySelector('#adminProfOverrideForm').addEventListener('submit', async function (eEv) {
      eEv.preventDefault();
      U.setLoading(true, 'Menyimpan profil & override karier...');
      try {
        await JDIH.API.call('save_hr_profile', {
          user_id: pr.user_id,
          status_kepegawaian: elStat.value,
          jenis_tenaga: elTenaga.value,
          profesi: modal.querySelector('#poProfesi').value.trim(),
          jabatan: modal.querySelector('#poProfesi').value.trim(),
          pangkat_golongan: elGol.disabled ? '' : elGol.value.trim(),
          tmt_pangkat: elTmtP.disabled ? '' : elTmtP.value,
          kategori_jf: elJf.disabled ? 'NON_JF' : elJf.value,
          tmt_jabatan: elTmtJ.disabled ? '' : elTmtJ.value,
          mkg_tahun: elMkgT.disabled ? 0 : Number(elMkgT.value || 0),
          mkg_bulan: elMkgB.disabled ? 0 : Number(elMkgB.value || 0),
          tmt_kgb_terakhir: elTmtKgb.disabled ? '' : elTmtKgb.value,
          pendidikan_terakhir: elPend.value,
          jurusan_pendidikan: modal.querySelector('#poJur').value.trim(),
          ada_sk_izin_tugas_belajar: elIbel.disabled ? 'TIDAK' : elIbel.value,
          tanggal_lahir: modal.querySelector('#poTglLahir').value,
          tmt_masuk_kerja: modal.querySelector('#poTmtMasuk').value,
          str_seumur_hidup: elStrLife.disabled ? 'TIDAK' : elStrLife.value,
          str_berlaku_sd: elStrExp.disabled ? '' : elStrExp.value,
          sip_berlaku_sd: elSipExp.disabled ? '' : elSipExp.value,
          kp_override_tgl: elKpOvr.disabled ? '' : elKpOvr.value,
          jenjang_override_tgl: elJenOvr.disabled ? '' : elJenOvr.value,
          kgb_override_tgl: elKgbOvr.disabled ? '' : elKgbOvr.value,
          alih_kategori_status: elAlihSt.disabled ? 'TIDAK_BERLAKU' : elAlihSt.value,
          alih_kategori_override_tgl: elAlihTgl.disabled ? '' : elAlihTgl.value,
          catatan_sdm: modal.querySelector('#poCatatan').value.trim()
        });
        U.showToast('Profil & override estimasi karier tersimpan!', 'success');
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
   * 3. LAPORAN BULANAN DAFTAR URUT KEPANGKATAN (DUK: PNS, PPPK, NON-ASN)
   * ==========================================================================
   */
  async function renderDukSubTab(bodyEl) {
    const U = JDIH.Utils;
    const curMonth = new Date().toISOString().slice(0, 7);
    bodyEl.innerHTML = '<div class="empty-state">⏳ Menyusun Daftar Urut Kepangkatan (DUK) otomatis...</div>';

    try {
      const duk = await JDIH.API.call('get_duk_report', { periode_bulan: curMonth });
      state.lastDuk = duk;

      const buildGroupTable = function (title, list) {
        const rows = (list || []).length > 0 ? list.map(function (p, i) {
          const bukti = [
            p.bukti_sk_ok ? '<span class="badge badge-aktif">SK ✓</span>' : '<span class="badge badge-inaktif">SK -</span>',
            p.bukti_ijazah_ok ? '<span class="badge badge-aktif">Ijazah ✓</span>' : '<span class="badge badge-inaktif">Ijazah -</span>',
            p.jenis_tenaga !== 'NON_NAKES' ? (p.bukti_str_sip_ok ? '<span class="badge badge-aktif">STR/SIP ✓</span>' : '<span class="badge badge-warning">STR/SIP -</span>') : ''
          ].filter(Boolean).join(' ');
          return '<tr><td style="text-align:center;"><strong>' + (i + 1) + '</strong></td>' +
            '<td><strong>' + U.escapeHtml([p.gelar_depan, p.nama_lengkap, p.gelar_belakang].filter(Boolean).join(' ')) + '</strong><div class="form-hint"><code>' + U.escapeHtml(p.username_nip) + '</code> • Lahir: ' + U.formatDateID(p.tanggal_lahir) + '</div></td>' +
            '<td><strong>' + U.escapeHtml(p.pangkat_golongan || '-') + '</strong><div class="form-hint">TMT: ' + U.formatDateID(p.tmt_pangkat || p.tmt_masuk_kerja) + '</div></td>' +
            '<td>' + U.escapeHtml(p.jabatan || p.profesi || '-') + '<div class="form-hint">TMT: ' + U.formatDateID(p.tmt_jabatan) + '</div></td>' +
            '<td style="text-align:center;">' + (p.mkg_tahun || 0) + ' th ' + (p.mkg_bulan || 0) + ' bln</td>' +
            '<td>' + U.escapeHtml(p.pendidikan_terakhir || '-') + ' ' + U.escapeHtml(p.jurusan_pendidikan || '') + '<div class="form-hint">Lulus: ' + U.escapeHtml(p.tahun_lulus || '-') + '</div></td>' +
            '<td>' + bukti + '</td></tr>';
        }).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:14px;">Belum ada pegawai pada kelompok ini.</td></tr>';

        return '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">' + title + ' (' + (list ? list.length : 0) + ' Pegawai)</h4></div>' +
          '<div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th style="width:42px;">Urut</th><th>Nama &amp; NIP</th><th>Gol / TMT</th><th>Jabatan / TMT</th><th>MKG</th><th>Pendidikan</th><th>Validitas Bukti PDF</th></tr></thead><tbody>' + rows + '</tbody></table></div></div></div>';
      };

      bodyEl.innerHTML = [
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">',
        '  <div class="stats-row" style="flex:1;margin-bottom:0;">',
        '    <div class="stat-card stat-blue"><div class="stat-num">' + duk.total_pns + '</div><div class="stat-lbl">DUK PNS</div></div>',
        '    <div class="stat-card stat-green"><div class="stat-num">' + duk.total_pppk + '</div><div class="stat-lbl">DUK PPPK</div></div>',
        '    <div class="stat-card stat-amber"><div class="stat-num">' + duk.total_non_asn + '</div><div class="stat-lbl">Daftar Non-ASN / BLUD</div></div>',
        '  </div>',
        '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        '    <button type="button" class="btn btn-accent btn-sm" id="btnDukCsv">📊 Ekspor CSV DUK</button>',
        '    <button type="button" class="btn btn-primary btn-sm" id="btnDukPrint">🖨️ Cetak DUK Bulanan (Lanskap)</button>',
        '  </div>',
        '</div>',
        buildGroupTable('1. Daftar Urut Kepangkatan (DUK) — PNS', duk.pns),
        buildGroupTable('2. Daftar Urut — PPPK', duk.pppk),
        buildGroupTable('3. Daftar Tenaga — Non-ASN / BLUD / Sukwan', duk.non_asn)
      ].join('');

      bodyEl.querySelector('#btnDukCsv').addEventListener('click', function () {
        if (JDIH.ExportV4 && JDIH.ExportV4.exportDukCsv) JDIH.ExportV4.exportDukCsv(state.lastDuk);
        else U.showToast('Modul cetak v4.0 akan aktif setelah Tahap 7 selesai dipasang.', 'info');
      });
      bodyEl.querySelector('#btnDukPrint').addEventListener('click', function () {
        if (JDIH.ExportV4 && JDIH.ExportV4.printDukReport) JDIH.ExportV4.printDukReport(state.lastDuk);
        else U.showToast('Modul cetak v4.0 akan aktif setelah Tahap 7 selesai dipasang.', 'info');
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * ==========================================================================
   * 4. LAPORAN KESESUAIAN KOMPETENSI, PENDIDIKAN & PELATIHAN (BAB 1.3)
   * ==========================================================================
   */
  async function renderCompetencySubTab(bodyEl) {
    const U = JDIH.Utils;
    const curYear = new Date().getFullYear();
    bodyEl.innerHTML = '<div class="empty-state">⏳ Menganalisis kesesuaian kompetensi, pendidikan &amp; JP pelatihan...</div>';

    try {
      const [comp, stdRes] = await Promise.all([
        JDIH.API.call('get_competency_report', { tahun: curYear }),
        JDIH.API.call('list_standar_kompetensi', {})
      ]);
      state.lastComp = comp;
      const stdList = stdRes.items || [];

      const rowsHtml = (comp.items || []).map(function (c, i) {
        const ok = c.status_kesesuaian === 'SESUAI';
        return '<tr><td style="text-align:center;">' + (i + 1) + '</td>' +
          '<td><strong>' + U.escapeHtml(c.nama_lengkap) + '</strong><div class="form-hint">' + U.escapeHtml(c.profesi_jabatan) + ' • ' + U.escapeHtml(c.klaster_unit || '-') + '</div></td>' +
          '<td>' + U.escapeHtml(c.pendidikan_terakhir) + '<div class="form-hint">Standar: ' + U.escapeHtml(c.pendidikan_minimal) + '</div></td>' +
          '<td style="text-align:center;"><strong>' + c.jp_tahun_ini + ' / ' + c.target_jp + ' JP</strong><div class="form-hint">' + c.jumlah_sertifikat_terverifikasi + ' sertifikat verif</div></td>' +
          '<td>' + (c.pelatihan_belum_ada ? '<span class="badge badge-warning">' + U.escapeHtml(c.pelatihan_belum_ada) + '</span>' : '<span class="badge badge-aktif">Lengkap</span>') + '</td>' +
          '<td><span class="badge ' + (ok ? 'badge-aktif' : 'badge-kadaluarsa') + '">' + U.escapeHtml(c.status_kesesuaian.replace(/_/g, ' ')) + '</span><div class="form-hint">' + U.escapeHtml(c.rekomendasi) + '</div></td></tr>';
      }).join('');

      bodyEl.innerHTML = [
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + comp.total_pegawai + '</div><div class="stat-lbl">Pegawai Dianalisis (' + curYear + ')</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + comp.total_sesuai + ' (' + comp.persen_sesuai + '%)</div><div class="stat-lbl">Sesuai Standar Kompetensi</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + comp.total_gap + '</div><div class="stat-lbl">Perlu Usulan Diklat / JP</div></div>',
        '</div>',
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header">',
        '    <h4 class="card-title">🎓 Laporan Analisis Kesesuaian Kompetensi, Pendidikan &amp; Pelatihan (Bab 1.3)</h4>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        '      <button type="button" class="btn btn-accent btn-sm" id="btnCompExportCsv">📊 Ekspor CSV</button>',
        '      <button type="button" class="btn btn-primary btn-sm" id="btnCompPrintRep">🖨️ Cetak Laporan Kompetensi</button>',
        '    </div>',
        '  </div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>No</th><th>Pegawai &amp; Jabatan</th><th>Pendidikan</th><th>JP ' + curYear + '</th><th>Pelatihan Wajib Belum Ada</th><th>Status &amp; Usulan</th></tr></thead><tbody>' + (rowsHtml || '<tr><td colspan="6" style="text-align:center;">Belum ada data.</td></tr>') + '</tbody></table></div></div>',
        '</div>',
        '<div class="card">',
        '  <div class="card-header"><h4 class="card-title">⚙️ Master Standar Kompetensi per Profesi / Jabatan (' + stdList.length + ')</h4></div>',
        '  <div class="card-body">',
        '    <form id="formAddStdKomp" class="form-grid-3" style="margin-bottom:12px;padding:10px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);">',
        '      <div class="form-group"><label class="form-label">Jabatan / Profesi *</label><input type="text" id="skJab" class="input" required placeholder="Misal: Perawat / Bidan / Sanitarian"></div>',
        '      <div class="form-group"><label class="form-label">Pendidikan Minimal</label><input type="text" id="skPend" class="input" placeholder="D3 / S1 / Profesi"></div>',
        '      <div class="form-group"><label class="form-label">Target JP/Thn</label><input type="number" id="skJp" class="input" value="20"></div>',
        '      <div class="form-group" style="grid-column:span 2;"><label class="form-label">Pelatihan Wajib (pisah koma)</label><input type="text" id="skPel" class="input" placeholder="BTCLS, PPI, BHD, Keselamatan Pasien"></div>',
        '      <div class="form-group" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-primary" style="width:100%;">💾 Simpan Standar</button></div>',
        '    </form>',
        '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Profesi / Jabatan</th><th>Pendidikan Min.</th><th>Pelatihan Wajib</th><th>Target JP</th></tr></thead><tbody>',
        stdList.map(function (s) {
          return '<tr><td><strong>' + U.escapeHtml(s.jabatan_profesi) + '</strong></td><td>' + U.escapeHtml(s.pendidikan_minimal) + '</td><td>' + U.escapeHtml(s.pelatihan_wajib) + '</td><td>' + s.target_jp_tahunan + ' JP</td></tr>';
        }).join(''),
        '    </tbody></table></div>',
        '  </div>',
        '</div>'
      ].join('');

      bodyEl.querySelector('#btnCompExportCsv').addEventListener('click', function () {
        if (JDIH.ExportV4 && JDIH.ExportV4.exportCompetencyCsv) JDIH.ExportV4.exportCompetencyCsv(state.lastComp);
        else U.showToast('Modul cetak v4.0 akan aktif setelah Tahap 7 selesai dipasang.', 'info');
      });
      bodyEl.querySelector('#btnCompPrintRep').addEventListener('click', function () {
        if (JDIH.ExportV4 && JDIH.ExportV4.printCompetencyReport) JDIH.ExportV4.printCompetencyReport(state.lastComp);
        else U.showToast('Modul cetak v4.0 akan aktif setelah Tahap 7 selesai dipasang.', 'info');
      });

      bodyEl.querySelector('#formAddStdKomp').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan standar kompetensi...');
        try {
          await JDIH.API.call('upsert_standar_kompetensi', {
            jabatan_profesi: bodyEl.querySelector('#skJab').value.trim(),
            pendidikan_minimal: bodyEl.querySelector('#skPend').value.trim(),
            pelatihan_wajib: bodyEl.querySelector('#skPel').value.trim(),
            target_jp_tahunan: Number(bodyEl.querySelector('#skJp').value || 20)
          });
          U.showToast('Standar kompetensi profesi disimpan!', 'success');
          await renderCompetencySubTab(bodyEl);
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * ==========================================================================
   * 8. MASTER KLASIFIKASI BERKAS KEPEGAWAIAN (KHUSUS SUPER ADMIN)
   * ==========================================================================
   */
  async function renderKlasifikasiSubTab(bodyEl) {
    const U = JDIH.Utils;
    bodyEl.innerHTML = '<div class="empty-state">⏳ Memuat Master Klasifikasi File Kepegawaian...</div>';
    try {
      const res = await JDIH.API.call('list_hr_klasifikasi', { include_inactive: true });
      const items = res.items || [];

      bodyEl.innerHTML = [
        '<div class="card" style="margin-bottom:14px;"><div class="card-header"><h4 class="card-title">➕ Tambah / Edit Klasifikasi File Kepegawaian (Super Admin)</h4></div>',
        '<div class="card-body"><form id="formHrKlas" class="form-grid-3">',
        '  <div class="form-group"><label class="form-label">Kode Unik *</label><input type="text" id="hkKode" class="input" required placeholder="HR_SERKOM"></div>',
        '  <div class="form-group"><label class="form-label">Nama Klasifikasi *</label><input type="text" id="hkNama" class="input" required placeholder="Sertifikat Uji Kompetensi"></div>',
        '  <div class="form-group"><label class="form-label">Lingkup Wajib</label><select id="hkWajib" class="select"><option value="SEMUA_PEGAWAI">Wajib Semua Pegawai</option><option value="KHUSUS_NAKES">Wajib Khusus Nakes</option><option value="OPSIONAL">Opsional</option></select></div>',
        '  <div class="form-group" style="grid-column:span 2;"><label class="form-label">Deskripsi / Contoh Berkas</label><input type="text" id="hkDesc" class="input" placeholder="Penjelasan berkas yang diunggah pada klasifikasi ini..."></div>',
        '  <div class="form-group" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-primary" style="width:100%;">💾 Simpan Klasifikasi</button></div>',
        '</form></div></div>',
        '<div class="card"><div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th>Kode</th><th>Nama Klasifikasi</th><th>Wajib Untuk</th><th>EP Terkait</th><th>Aktif</th><th>Edit</th></tr></thead><tbody>',
        items.map(function (k, idx) {
          return '<tr><td><code>' + U.escapeHtml(k.kode_klasifikasi) + '</code></td><td><strong>' + U.escapeHtml(k.nama_klasifikasi) + '</strong><div class="form-hint">' + U.escapeHtml(k.deskripsi || '') + '</div></td>' +
            '<td><span class="badge badge-draf">' + U.escapeHtml(k.wajib_untuk) + '</span></td><td>' + U.escapeHtml(k.kode_ep_terkait || '-') + '</td><td>' + U.escapeHtml(k.aktif) + '</td>' +
            '<td><button type="button" class="btn btn-outline btn-xs" data-hk-edit="' + idx + '">✏️</button></td></tr>';
        }).join(''),
        '</tbody></table></div></div></div>'
      ].join('');

      bodyEl.querySelectorAll('button[data-hk-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          const it = items[Number(b.dataset.hkEdit)];
          if (!it) return;
          bodyEl.querySelector('#hkKode').value = it.kode_klasifikasi;
          bodyEl.querySelector('#hkNama').value = it.nama_klasifikasi;
          bodyEl.querySelector('#hkWajib').value = it.wajib_untuk;
          bodyEl.querySelector('#hkDesc').value = it.deskripsi || '';
        });
      });

      bodyEl.querySelector('#formHrKlas').addEventListener('submit', async function (e) {
        e.preventDefault();
        U.setLoading(true, 'Menyimpan klasifikasi file kepegawaian...');
        try {
          await JDIH.API.call('upsert_hr_klasifikasi', {
            kode_klasifikasi: bodyEl.querySelector('#hkKode').value.trim(),
            nama_klasifikasi: bodyEl.querySelector('#hkNama').value.trim(),
            wajib_untuk: bodyEl.querySelector('#hkWajib').value,
            deskripsi: bodyEl.querySelector('#hkDesc').value.trim(),
            aktif: 'YA'
          });
          U.showToast('Klasifikasi file kepegawaian diperbarui!', 'success');
          await renderKlasifikasiSubTab(bodyEl);
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      });
    } catch (err) {
      bodyEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  JDIH.AdminHR = {
    loadHrHub: loadHrHub
  };
})(window);
