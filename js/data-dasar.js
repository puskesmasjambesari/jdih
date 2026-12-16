/**
 * ============================================================================
 * FILE: js/data-dasar.js (Modul Baru v4.0 — Pilar 4: Data Dasar Puskesmas)
 * Single Source of Truth Profil & Data Dasar Puskesmas (8 Blok Terstruktur):
 *   1. Identitas & Legalitas Dasar     5. Jejaring, Jaringan & UKBM
 *   2. Pimpinan & Struktur ILP         6. Sarana, Prasarana & Fasilitas (MFK)
 *   3. Wilayah Kerja & Demografi Desa  7. Rekapitulasi SDMK Agregat (Live)
 *   4. Jenis Layanan, Jadwal & Tarif   8. Data Keuangan & Capaian Kinerja
 *
 * Mendukung 3 Mode:
 *   - PUBLIK (Tanpa Login — otomatis tersaring sesuai UU KIP & UU PDP)
 *   - INTERNAL (Karyawan Login — tampil seluruh 8 blok termasuk NIP & Kinerja)
 *   - EDITOR (Flag flag_editor_data_dasar atau SUPER_ADMIN — CRUD penuh)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const TABLE_CONFIGS = {
    wilayah_desa: {
      title: '🗺️ 3. Wilayah Kerja & Demografi per Desa / Kelurahan',
      addLabel: '➕ Tambah Data Desa',
      fields: [
        { k: 'tahun_data', l: 'Tahun Data', type: 'number', def: new Date().getFullYear(), req: true },
        { k: 'nama_desa', l: 'Nama Desa / Kelurahan *', type: 'text', req: true },
        { k: 'luas_km2', l: 'Luas (km²)', type: 'number', step: '0.01' },
        { k: 'jumlah_dusun', l: 'Jml Dusun', type: 'number' },
        { k: 'jumlah_rw', l: 'Jml RW', type: 'number' },
        { k: 'jumlah_rt', l: 'Jml RT', type: 'number' },
        { k: 'penduduk_l', l: 'Penduduk Laki-laki', type: 'number' },
        { k: 'penduduk_p', l: 'Penduduk Perempuan', type: 'number' },
        { k: 'sasaran_bumil', l: 'Sasaran Ibu Hamil', type: 'number' },
        { k: 'sasaran_bayi', l: 'Sasaran Bayi', type: 'number' },
        { k: 'sasaran_balita', l: 'Sasaran Balita', type: 'number' },
        { k: 'sasaran_anak_remaja', l: 'Sasaran Anak/Remaja', type: 'number' },
        { k: 'sasaran_dewasa', l: 'Sasaran Usia Dewasa', type: 'number' },
        { k: 'sasaran_lansia', l: 'Sasaran Lansia', type: 'number' },
        { k: 'jarak_km', l: 'Jarak ke PKM (km)', type: 'number', step: '0.1' },
        { k: 'waktu_tempuh_menit', l: 'Waktu Tempuh (menit)', type: 'number' },
        { k: 'visibilitas', l: 'Visibilitas', type: 'vis', def: 'PUBLIK' }
      ]
    },
    layanan_tarif: {
      title: '🩺 4. Jenis Layanan, Jam Operasional & Ringkasan Tarif',
      addLabel: '➕ Tambah Layanan',
      fields: [
        { k: 'klaster_layanan', l: 'Klaster / Bidang Layanan *', type: 'text', req: true, ph: 'Klaster 2 / Klaster 3 / Lintas Klaster' },
        { k: 'nama_layanan', l: 'Nama Jenis Layanan *', type: 'text', req: true, ph: 'Poli Umum / UGD 24 Jam / Laboratorium' },
        { k: 'jadwal_hari_jam', l: 'Hari & Jam Pelayanan', type: 'text', ph: 'Senin-Kamis 07.30-14.00' },
        { k: 'ruang_lokasi', l: 'Lokasi Ruangan', type: 'text' },
        { k: 'ringkasan_tarif', l: 'Ringkasan Tarif / Retribusi', type: 'text', ph: 'Sesuai Perda / Gratis BPJS FKTP' },
        { k: 'alur_singkat', l: 'Alur Singkat Pelayanan', type: 'textarea' },
        { k: 'visibilitas', l: 'Visibilitas', type: 'vis', def: 'PUBLIK' }
      ]
    },
    jejaring_ukbm: {
      title: '🏡 5. Jaringan Pelayanan (Pustu/UPKD/K), Jejaring & UKBM',
      addLabel: '➕ Tambah Jaringan / UKBM',
      fields: [
        { k: 'jenis_fasilitas', l: 'Jenis Fasilitas *', type: 'select', opts: ['Pustu / UPKD/K', 'Ponkesdes / Polindes', 'Posyandu ILP', 'Klinik Pratama', 'Praktik Mandiri Dokter/Bidan', 'Apotek Jejaring', 'UKBM Lainnya'], req: true },
        { k: 'nama_fasilitas', l: 'Nama Fasilitas / Posyandu *', type: 'text', req: true },
        { k: 'desa_lokasi', l: 'Desa / Lokasi', type: 'text' },
        { k: 'jumlah_kader_sdm', l: 'Jumlah Kader / Nakes', type: 'text', ph: 'Misal: 5 Kader / 1 Bidan + 1 Perawat' },
        { k: 'kondisi_status', l: 'Status / Kondisi', type: 'text', ph: 'Aktif / Baik' },
        { k: 'keterangan', l: 'Keterangan', type: 'textarea' },
        { k: 'visibilitas', l: 'Visibilitas', type: 'vis', def: 'PUBLIK' }
      ]
    },
    sarpras_mfk: {
      title: '🏥 6. Sarana, Prasarana, Kendaraan & Fasilitas (MFK)',
      addLabel: '➕ Tambah Item Sarpras / MFK',
      fields: [
        { k: 'kelompok', l: 'Kelompok *', type: 'select', opts: ['Tanah & Bangunan', 'Ruangan & Tempat Tidur', 'Kendaraan Operasional', 'Utilitas (Listrik/Air/Genset)', 'Pengelolaan Limbah (IPAL/TPS B3)', 'Keselamatan & Kebakaran (APAR)', 'Alkes Utama'], req: true },
        { k: 'nama_item', l: 'Nama Sarana / Prasarana *', type: 'text', req: true },
        { k: 'jumlah_satuan', l: 'Jumlah / Luas', type: 'text', ph: 'Misal: 1 Unit / 1.250 m² / 10 TT' },
        { k: 'spesifikasi_kapasitas', l: 'Spesifikasi / Kapasitas', type: 'text' },
        { k: 'kondisi', l: 'Kondisi', type: 'select', opts: ['Baik', 'Rusak Ringan', 'Rusak Berat', 'Dalam Perbaikan'] },
        { k: 'keterangan', l: 'Keterangan / No. Legalitas', type: 'textarea' },
        { k: 'visibilitas', l: 'Visibilitas (Detail sensitif setel INTERNAL)', type: 'vis', def: 'PUBLIK' }
      ]
    },
    kinerja_keuangan: {
      title: '📊 8. Data Keuangan, Capaian Kinerja (PKP/SPM/INM) & IKM',
      addLabel: '➕ Tambah Data Kinerja / Keuangan',
      fields: [
        { k: 'tahun_data', l: 'Tahun Data', type: 'number', def: new Date().getFullYear(), req: true },
        { k: 'kategori', l: 'Kategori *', type: 'select', opts: ['Anggaran BLUD', 'Anggaran BOK', 'Anggaran JKN', 'APBD / Lainnya', 'Capaian PKP', 'Capaian SPM', 'Capaian INM', 'Skor IKM / SKM', 'Audit / Evaluasi'], req: true },
        { k: 'nama_indikator', l: 'Nama Indikator / Sumber Dana *', type: 'text', req: true },
        { k: 'target_pagu', l: 'Target / Pagu Anggaran', type: 'text' },
        { k: 'realisasi_capaian', l: 'Realisasi / Capaian', type: 'text' },
        { k: 'satuan', l: 'Satuan', type: 'text', ph: '% / Rp / Skor' },
        { k: 'catatan', l: 'Catatan Evaluasi', type: 'textarea' },
        { k: 'visibilitas', l: 'Visibilitas (Default INTERNAL; Skor IKM boleh PUBLIK)', type: 'vis', def: 'INTERNAL' }
      ]
    }
  };

  function fmtNum(n) {
    const v = Number(n || 0);
    return isNaN(v) ? '0' : v.toLocaleString('id-ID');
  }

  function visBadge(vis) {
    const isPub = String(vis || 'PUBLIK').toUpperCase() === 'PUBLIK';
    return '<span class="badge ' + (isPub ? 'badge-aktif' : 'badge-terbatas') + '" style="font-size:10.5px;">' + (isPub ? '🌐 Publik' : '🔐 Internal') + '</span>';
  }

  /**
   * Render antarmuka Data Dasar Puskesmas (Publik, Internal, maupun Mode Editor)
   */
  async function render(containerEl, opts) {
    if (!containerEl) return;
    const U = JDIH.Utils;
    const cfg = Object.assign({
      publicOnly: false,
      allowEdit: false,
      forceFresh: false
    }, opts || {});

    containerEl.innerHTML = '<div class="empty-state">⏳ Memuat Data Dasar &amp; Profil Puskesmas...</div>';

    try {
      const data = await JDIH.API.call('get_data_dasar', {
        public_only: Boolean(cfg.publicOnly),
        force_fresh: Boolean(cfg.forceFresh)
      });

      const canEdit = Boolean(cfg.allowEdit && data.can_edit);
      const isInternal = data.scope === 'INTERNAL';
      const idList = data.identitas_list || [];
      const demog = data.demografi_summary || {};
      const sdmk = data.sdmk_agregat || { total_aktif: 0, by_status: {}, by_jenis_tenaga: {}, by_profesi: [] };

      const blokIdentitas = idList.filter(function (x) { return String(x.blok).toUpperCase() === 'IDENTITAS'; });
      const blokPimpinan = idList.filter(function (x) { return String(x.blok).toUpperCase() === 'PIMPINAN'; });
      const blokWilayah = idList.filter(function (x) { return String(x.blok).toUpperCase() === 'WILAYAH'; });

      const scopeBanner = isInternal
        ? '<div class="detect-status detect-ok" style="margin-bottom:14px;">🔐 <strong>Mode Akses Internal Karyawan:</strong> Seluruh 8 blok Data Dasar tampil lengkap (termasuk NIP pimpinan, detail MFK, serta data keuangan &amp; capaian kinerja).' +
          (canEdit ? ' Anda memiliki <strong>Hak Editor Data Dasar</strong> untuk memperbarui data dan mengatur visibilitas Publik/Internal.' : '') + '</div>'
        : '<div class="detect-status detect-ok" style="margin-bottom:14px;">🌐 <strong>Mode Informasi Publik Resmi (UU No. 14/2008 KIP &amp; UU PDP):</strong> Menampilkan profil fasilitas, wilayah kerja, jadwal layanan, jejaring UKBM, dan rekapitulasi tenaga secara agregat tanpa data pribadi pegawai/pasien.</div>';

      const renderKvRows = function (items) {
        if (!items || items.length === 0) return '<tr><td colspan="3" style="text-align:center;color:var(--text-muted);">Belum diisi.</td></tr>';
        return items.map(function (it) {
          return '<tr>' +
            '<td style="width:260px;font-weight:700;background:#f8fafc;">' + U.escapeHtml(it.label) + '</td>' +
            '<td>' + (it.nilai ? U.escapeHtml(it.nilai).replace(/\n/g, '<br>') : '<span class="form-hint">— belum diisi —</span>') + '</td>' +
            (isInternal ? '<td style="width:92px;text-align:center;">' + visBadge(it.visibilitas) + '</td>' : '') +
            '</tr>';
        }).join('');
      };

      const renderTableCard = function (tableKey, rows) {
        const tc = TABLE_CONFIGS[tableKey];
        if (!tc) return '';
        if (!isInternal && tableKey === 'kinerja_keuangan' && (!rows || rows.length === 0)) return '';

        let headCols = '';
        let bodyRows = '';

        if (tableKey === 'wilayah_desa') {
          headCols = '<th>Thn</th><th>Desa / Kelurahan</th><th>Luas (km²)</th><th>Dusun/RW/RT</th><th>Penduduk (L/P/Total)</th><th>Sasaran ILP (Bumil/Bayi/Balita/Remaja/Dewasa/Lansia)</th><th>Jarak / Waktu</th>' + (isInternal ? '<th>Akses</th>' : '') + (canEdit ? '<th>Aksi</th>' : '');
          bodyRows = (rows || []).map(function (r) {
            const tot = Number(r.penduduk_l || 0) + Number(r.penduduk_p || 0);
            return '<tr>' +
              '<td>' + U.escapeHtml(r.tahun_data || '-') + '</td>' +
              '<td><strong>' + U.escapeHtml(r.nama_desa) + '</strong></td>' +
              '<td>' + U.escapeHtml(r.luas_km2 || '-') + '</td>' +
              '<td>' + U.escapeHtml((r.jumlah_dusun || 0) + ' / ' + (r.jumlah_rw || 0) + ' / ' + (r.jumlah_rt || 0)) + '</td>' +
              '<td>L: ' + fmtNum(r.penduduk_l) + ' | P: ' + fmtNum(r.penduduk_p) + '<br><strong>Total: ' + fmtNum(tot) + '</strong></td>' +
              '<td style="font-size:12px;">Bumil: ' + fmtNum(r.sasaran_bumil) + ', Bayi: ' + fmtNum(r.sasaran_bayi) + ', Balita: ' + fmtNum(r.sasaran_balita) + '<br>Remaja: ' + fmtNum(r.sasaran_anak_remaja) + ', Dewasa: ' + fmtNum(r.sasaran_dewasa) + ', Lansia: ' + fmtNum(r.sasaran_lansia) + '</td>' +
              '<td>' + U.escapeHtml((r.jarak_km || '-') + ' km / ' + (r.waktu_tempuh_menit || '-') + ' mnt') + '</td>' +
              (isInternal ? '<td>' + visBadge(r.visibilitas) + '</td>' : '') +
              (canEdit ? '<td><div style="display:flex;gap:4px;"><button type="button" class="btn btn-outline btn-xs" data-dd-edit="wilayah_desa" data-id="' + U.escapeHtml(r.row_id) + '">✏️</button><button type="button" class="btn btn-danger btn-xs" data-dd-del="wilayah_desa" data-id="' + U.escapeHtml(r.row_id) + '">🗑️</button></div></td>' : '') +
              '</tr>';
          }).join('');
        } else if (tableKey === 'layanan_tarif') {
          headCols = '<th>Klaster / Bidang</th><th>Jenis Layanan</th><th>Jadwal Hari &amp; Jam</th><th>Lokasi</th><th>Ringkasan Tarif</th><th>Alur Singkat</th>' + (isInternal ? '<th>Akses</th>' : '') + (canEdit ? '<th>Aksi</th>' : '');
          bodyRows = (rows || []).map(function (r) {
            return '<tr>' +
              '<td><span class="badge badge-draf">' + U.escapeHtml(r.klaster_layanan) + '</span></td>' +
              '<td><strong>' + U.escapeHtml(r.nama_layanan) + '</strong></td>' +
              '<td>' + U.escapeHtml(r.jadwal_hari_jam || '-') + '</td>' +
              '<td>' + U.escapeHtml(r.ruang_lokasi || '-') + '</td>' +
              '<td>' + U.escapeHtml(r.ringkasan_tarif || '-') + '</td>' +
              '<td style="font-size:12px;">' + U.escapeHtml(r.alur_singkat || '-') + '</td>' +
              (isInternal ? '<td>' + visBadge(r.visibilitas) + '</td>' : '') +
              (canEdit ? '<td><div style="display:flex;gap:4px;"><button type="button" class="btn btn-outline btn-xs" data-dd-edit="layanan_tarif" data-id="' + U.escapeHtml(r.row_id) + '">✏️</button><button type="button" class="btn btn-danger btn-xs" data-dd-del="layanan_tarif" data-id="' + U.escapeHtml(r.row_id) + '">🗑️</button></div></td>' : '') +
              '</tr>';
          }).join('');
        } else if (tableKey === 'jejaring_ukbm') {
          headCols = '<th>Jenis Fasilitas</th><th>Nama Fasilitas / Posyandu</th><th>Desa / Lokasi</th><th>Kader / Nakes</th><th>Status</th><th>Keterangan</th>' + (isInternal ? '<th>Akses</th>' : '') + (canEdit ? '<th>Aksi</th>' : '');
          bodyRows = (rows || []).map(function (r) {
            return '<tr>' +
              '<td><span class="badge badge-akred">' + U.escapeHtml(r.jenis_fasilitas) + '</span></td>' +
              '<td><strong>' + U.escapeHtml(r.nama_fasilitas) + '</strong></td>' +
              '<td>' + U.escapeHtml(r.desa_lokasi || '-') + '</td>' +
              '<td>' + U.escapeHtml(r.jumlah_kader_sdm || '-') + '</td>' +
              '<td>' + U.escapeHtml(r.kondisi_status || '-') + '</td>' +
              '<td style="font-size:12px;">' + U.escapeHtml(r.keterangan || '-') + '</td>' +
              (isInternal ? '<td>' + visBadge(r.visibilitas) + '</td>' : '') +
              (canEdit ? '<td><div style="display:flex;gap:4px;"><button type="button" class="btn btn-outline btn-xs" data-dd-edit="jejaring_ukbm" data-id="' + U.escapeHtml(r.row_id) + '">✏️</button><button type="button" class="btn btn-danger btn-xs" data-dd-del="jejaring_ukbm" data-id="' + U.escapeHtml(r.row_id) + '">🗑️</button></div></td>' : '') +
              '</tr>';
          }).join('');
        } else if (tableKey === 'sarpras_mfk') {
          headCols = '<th>Kelompok</th><th>Nama Sarana / Prasarana</th><th>Jumlah / Luas</th><th>Spesifikasi / Kapasitas</th><th>Kondisi</th><th>Keterangan</th>' + (isInternal ? '<th>Akses</th>' : '') + (canEdit ? '<th>Aksi</th>' : '');
          bodyRows = (rows || []).map(function (r) {
            return '<tr>' +
              '<td><span class="badge badge-rdows">' + U.escapeHtml(r.kelompok) + '</span></td>' +
              '<td><strong>' + U.escapeHtml(r.nama_item) + '</strong></td>' +
              '<td>' + U.escapeHtml(r.jumlah_satuan || '-') + '</td>' +
              '<td>' + U.escapeHtml(r.spesifikasi_kapasitas || '-') + '</td>' +
              '<td>' + U.escapeHtml(r.kondisi || '-') + '</td>' +
              '<td style="font-size:12px;">' + U.escapeHtml(r.keterangan || '-') + '</td>' +
              (isInternal ? '<td>' + visBadge(r.visibilitas) + '</td>' : '') +
              (canEdit ? '<td><div style="display:flex;gap:4px;"><button type="button" class="btn btn-outline btn-xs" data-dd-edit="sarpras_mfk" data-id="' + U.escapeHtml(r.row_id) + '">✏️</button><button type="button" class="btn btn-danger btn-xs" data-dd-del="sarpras_mfk" data-id="' + U.escapeHtml(r.row_id) + '">🗑️</button></div></td>' : '') +
              '</tr>';
          }).join('');
        } else if (tableKey === 'kinerja_keuangan') {
          headCols = '<th>Thn</th><th>Kategori</th><th>Indikator / Sumber Dana</th><th>Target / Pagu</th><th>Realisasi / Capaian</th><th>Satuan</th><th>Catatan</th>' + (isInternal ? '<th>Akses</th>' : '') + (canEdit ? '<th>Aksi</th>' : '');
          bodyRows = (rows || []).map(function (r) {
            return '<tr>' +
              '<td>' + U.escapeHtml(r.tahun_data || '-') + '</td>' +
              '<td><span class="badge badge-warning">' + U.escapeHtml(r.kategori) + '</span></td>' +
              '<td><strong>' + U.escapeHtml(r.nama_indikator) + '</strong></td>' +
              '<td>' + U.escapeHtml(r.target_pagu || '-') + '</td>' +
              '<td><strong>' + U.escapeHtml(r.realisasi_capaian || '-') + '</strong></td>' +
              '<td>' + U.escapeHtml(r.satuan || '-') + '</td>' +
              '<td style="font-size:12px;">' + U.escapeHtml(r.catatan || '-') + '</td>' +
              (isInternal ? '<td>' + visBadge(r.visibilitas) + '</td>' : '') +
              (canEdit ? '<td><div style="display:flex;gap:4px;"><button type="button" class="btn btn-outline btn-xs" data-dd-edit="kinerja_keuangan" data-id="' + U.escapeHtml(r.row_id) + '">✏️</button><button type="button" class="btn btn-danger btn-xs" data-dd-del="kinerja_keuangan" data-id="' + U.escapeHtml(r.row_id) + '">🗑️</button></div></td>' : '') +
              '</tr>';
          }).join('');
        }

        const colSpan = 9;
        return [
          '<div class="card" style="margin-bottom:14px;">',
          '  <div class="card-header">',
          '    <h4 class="card-title">' + tc.title + ' (' + (rows ? rows.length : 0) + ')</h4>',
          (canEdit ? '<button type="button" class="btn btn-primary btn-xs" data-dd-add="' + tableKey + '">' + tc.addLabel + '</button>' : ''),
          '  </div>',
          '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr>' + headCols + '</tr></thead><tbody>' +
            (bodyRows || '<tr><td colspan="' + colSpan + '" style="text-align:center;color:var(--text-muted);padding:16px;">Belum ada data pada blok ini.</td></tr>') +
          '</tbody></table></div></div>',
          '</div>'
        ].join('');
      };

      const sdmkRows = (sdmk.by_profesi || []).length > 0
        ? sdmk.by_profesi.map(function (p, i) {
            return '<tr><td style="text-align:center;">' + (i + 1) + '</td><td><strong>' + U.escapeHtml(p.profesi) + '</strong></td>' +
              '<td style="text-align:center;">' + p.PNS + '</td><td style="text-align:center;">' + p.PPPK + '</td>' +
              '<td style="text-align:center;">' + p.NON_ASN + '</td><td style="text-align:center;"><strong>' + p.total + '</strong></td></tr>';
          }).join('')
        : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">Belum ada data profil SDMK aktif.</td></tr>';

      containerEl.innerHTML = [
        scopeBanner,
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">',
        '  <div class="stats-row" style="flex:1;margin-bottom:0;">',
        '    <div class="stat-card stat-blue"><div class="stat-num">' + fmtNum(demog.jumlah_desa) + '</div><div class="stat-lbl">Desa Binaan (' + (demog.tahun_data || '-') + ')</div></div>',
        '    <div class="stat-card stat-green"><div class="stat-num">' + fmtNum(demog.total_penduduk) + '</div><div class="stat-lbl">Total Penduduk</div></div>',
        '    <div class="stat-card stat-amber"><div class="stat-num">' + fmtNum((data.layanan_tarif || []).length) + '</div><div class="stat-lbl">Jenis Layanan</div></div>',
        '    <div class="stat-card"><div class="stat-num">' + fmtNum(sdmk.total_aktif) + '</div><div class="stat-lbl">Total SDMK Aktif (Live)</div></div>',
        '  </div>',
        '</div>',

        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">',
        (canEdit ? '<button type="button" class="btn btn-primary btn-sm" id="btnDdEditIdentitas">✏️ Edit Identitas, Pimpinan &amp; Batas Wilayah</button>' : ''),
        '  <button type="button" class="btn btn-outline btn-sm" id="btnDdPrintProfil">🖨️ Cetak Profil &amp; Data Dasar (A4)</button>',
        '  <button type="button" class="btn btn-outline btn-sm" id="btnDdReload">🔄 Segarkan Data</button>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🏥 1. Identitas Umum &amp; Legalitas Dasar Puskesmas</h4></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><tbody>' + renderKvRows(blokIdentitas) + '</tbody></table></div></div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">👔 2. Pimpinan &amp; Penanggung Jawab Klaster (ILP)</h4></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><tbody>' + renderKvRows(blokPimpinan) + '</tbody></table></div></div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🧭 Ringkasan Geografis &amp; Batas Wilayah Kerja</h4></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><tbody>' + renderKvRows(blokWilayah) + '</tbody></table></div></div>',
        '</div>',

        renderTableCard('wilayah_desa', data.wilayah_desa),
        renderTableCard('layanan_tarif', data.layanan_tarif),
        renderTableCard('jejaring_ukbm', data.jejaring_ukbm),
        renderTableCard('sarpras_mfk', data.sarpras_mfk),

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">👥 7. Rekapitulasi SDMK Agregat (Tersinkron Otomatis dari Database Kepegawaian)</h4>',
        '    <div class="form-hint">PNS: <strong>' + (sdmk.by_status.PNS || 0) + '</strong> | PPPK: <strong>' + (sdmk.by_status.PPPK || 0) + '</strong> | Non-ASN/BLUD: <strong>' + (sdmk.by_status.NON_ASN || 0) + '</strong> • Nakes: <strong>' + (sdmk.by_jenis_tenaga.NAKES || 0) + '</strong> | Non-Nakes: <strong>' + (sdmk.by_jenis_tenaga.NON_NAKES || 0) + '</strong> (Tanpa data pribadi sesuai UU PDP)</div></div>',
        '  </div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th style="width:40px;">No</th><th>Jenis Profesi / Jabatan</th><th style="text-align:center;">PNS</th><th style="text-align:center;">PPPK</th><th style="text-align:center;">Non-ASN</th><th style="text-align:center;">Total</th></tr></thead><tbody>' + sdmkRows + '</tbody></table></div></div>',
        '</div>',

        renderTableCard('kinerja_keuangan', data.kinerja_keuangan)
      ].join('');

      containerEl.querySelector('#btnDdReload').addEventListener('click', function () {
        render(containerEl, Object.assign({}, cfg, { forceFresh: true }));
      });
      containerEl.querySelector('#btnDdPrintProfil').addEventListener('click', function () {
        printDataDasarProfile(data);
      });

      if (canEdit) {
        const editIdBtn = containerEl.querySelector('#btnDdEditIdentitas');
        if (editIdBtn) {
          editIdBtn.addEventListener('click', function () {
            openIdentitasEditorModal(idList, function () {
              render(containerEl, Object.assign({}, cfg, { forceFresh: true }));
            });
          });
        }

        containerEl.querySelectorAll('button[data-dd-add]').forEach(function (b) {
          b.addEventListener('click', function () {
            openRowEditorModal(b.dataset.ddAdd, null, function () {
              render(containerEl, Object.assign({}, cfg, { forceFresh: true }));
            });
          });
        });

        containerEl.querySelectorAll('button[data-dd-edit]').forEach(function (b) {
          b.addEventListener('click', function () {
            const tk = b.dataset.ddEdit;
            const list = data[tk] || [];
            const row = list.find(function (x) { return x.row_id === b.dataset.id; });
            if (row) {
              openRowEditorModal(tk, row, function () {
                render(containerEl, Object.assign({}, cfg, { forceFresh: true }));
              });
            }
          });
        });

        containerEl.querySelectorAll('button[data-dd-del]').forEach(function (b) {
          b.addEventListener('click', async function () {
            if (!confirm('Hapus baris data ini dari Data Dasar Puskesmas?')) return;
            U.setLoading(true, 'Menghapus baris Data Dasar...');
            try {
              await JDIH.API.call('delete_data_dasar_row', { table_key: b.dataset.ddDel, row_id: b.dataset.id });
              U.showToast('Baris data berhasil dihapus.', 'success');
              await render(containerEl, Object.assign({}, cfg, { forceFresh: true }));
            } catch (err) {
              U.showToast(err.message, 'error');
            } finally {
              U.setLoading(false);
            }
          });
        });
      }
    } catch (err) {
      containerEl.innerHTML = '<div class="detect-status detect-dup">⛔ ' + U.escapeHtml(err.message) + '</div>';
    }
  }

  function openIdentitasEditorModal(identitasList, onSaved) {
    const U = JDIH.Utils;
    let modal = document.getElementById('ddIdentitasModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ddIdentitasModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const rowsHtml = (identitasList || []).map(function (it, idx) {
      const isLong = ['alamat_lengkap', 'visi', 'misi', 'tata_nilai'].indexOf(it.kunci) !== -1;
      const inpHtml = isLong
        ? '<textarea class="textarea dd-id-val" data-idx="' + idx + '" rows="2">' + U.escapeHtml(it.nilai || '') + '</textarea>'
        : '<input type="text" class="input dd-id-val" data-idx="' + idx + '" value="' + U.escapeHtml(it.nilai || '') + '">';
      return '<tr>' +
        '<td style="width:220px;"><span class="badge badge-rdows">' + U.escapeHtml(it.blok) + '</span><div style="font-weight:700;font-size:12.5px;margin-top:2px;">' + U.escapeHtml(it.label) + '</div></td>' +
        '<td>' + inpHtml + '</td>' +
        '<td style="width:125px;"><select class="select dd-id-vis" data-idx="' + idx + '"><option value="PUBLIK"' + (it.visibilitas === 'PUBLIK' ? ' selected' : '') + '>🌐 Publik</option><option value="INTERNAL"' + (it.visibilitas === 'INTERNAL' ? ' selected' : '') + '>🔐 Internal</option></select></td>' +
        '</tr>';
    }).join('');

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>✏️ Edit Identitas Umum, Pimpinan &amp; Wilayah Puskesmas</h3><button type="button" class="modal-close" id="closeDdIdM">&times;</button></div>',
      '  <form id="ddIdentitasForm">',
      '    <div class="modal-body" style="max-height:70vh;overflow-y:auto;">',
      '      <div class="form-hint" style="margin-bottom:8px;">Atur visibilitas <strong>🌐 Publik</strong> untuk informasi yang terbuka sesuai UU KIP, dan <strong>🔐 Internal</strong> untuk NIP atau data khusus karyawan.</div>',
      '      <div class="table-wrap"><table class="data-table"><thead><tr><th>Field</th><th>Nilai Isian</th><th>Visibilitas</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>',
      '    </div>',
      '    <div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelDdIdM">Batal</button><button type="submit" class="btn btn-primary" id="saveDdIdBtn">💾 Simpan Seluruh Identitas</button></div>',
      '  </form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeDdIdM').addEventListener('click', closeFn);
    modal.querySelector('#cancelDdIdM').addEventListener('click', closeFn);

    modal.querySelector('#ddIdentitasForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const items = (identitasList || []).map(function (it, idx) {
        return {
          kunci: it.kunci,
          blok: it.blok,
          label: it.label,
          urutan: it.urutan,
          nilai: modal.querySelector('.dd-id-val[data-idx="' + idx + '"]').value.trim(),
          visibilitas: modal.querySelector('.dd-id-vis[data-idx="' + idx + '"]').value
        };
      });

      U.setLoading(true, 'Menyimpan Data Dasar Identitas Puskesmas...');
      try {
        await JDIH.API.call('save_data_dasar_identitas', { items: items });
        U.showToast('Identitas Data Dasar Puskesmas berhasil disimpan!', 'success');
        closeFn();
        if (typeof onSaved === 'function') await onSaved();
      } catch (err) {
        U.showToast(err.message, 'error');
      } finally {
        U.setLoading(false);
      }
    });
  }

  function openRowEditorModal(tableKey, existingRow, onSaved) {
    const U = JDIH.Utils;
    const tc = TABLE_CONFIGS[tableKey];
    if (!tc) return;

    let modal = document.getElementById('ddRowModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ddRowModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const fieldsHtml = tc.fields.map(function (f) {
      const val = existingRow && existingRow[f.k] !== undefined ? existingRow[f.k] : (f.def !== undefined ? f.def : '');
      const reqAttr = f.req ? ' required' : '';
      let control = '';
      if (f.type === 'vis') {
        control = '<select class="select dd-f" data-k="' + f.k + '"><option value="PUBLIK"' + (val === 'PUBLIK' ? ' selected' : '') + '>🌐 PUBLIK (Tampil ke Masyarakat &amp; Karyawan)</option><option value="INTERNAL"' + (val === 'INTERNAL' ? ' selected' : '') + '>🔐 INTERNAL (Khusus Karyawan Login)</option></select>';
      } else if (f.type === 'select') {
        control = '<select class="select dd-f" data-k="' + f.k + '"' + reqAttr + '>' +
          (f.opts || []).map(function (o) {
            return '<option value="' + U.escapeHtml(o) + '"' + (String(val) === o ? ' selected' : '') + '>' + U.escapeHtml(o) + '</option>';
          }).join('') + '</select>';
      } else if (f.type === 'textarea') {
        control = '<textarea class="textarea dd-f" data-k="' + f.k + '" rows="2"' + reqAttr + '>' + U.escapeHtml(val) + '</textarea>';
      } else {
        control = '<input type="' + (f.type || 'text') + '" class="input dd-f" data-k="' + f.k + '" value="' + U.escapeHtml(val) + '"' + (f.step ? ' step="' + f.step + '"' : '') + (f.ph ? ' placeholder="' + U.escapeHtml(f.ph) + '"' : '') + reqAttr + '>';
      }
      return '<div class="form-group"><label class="form-label">' + U.escapeHtml(f.l) + '</label>' + control + '</div>';
    }).join('');

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header"><h3>' + (existingRow ? '✏️ Edit Data' : tc.addLabel) + '</h3><button type="button" class="modal-close" id="closeDdRowM">&times;</button></div>',
      '  <form id="ddRowForm">',
      '    <div class="modal-body" style="max-height:72vh;overflow-y:auto;"><div class="form-grid-2">' + fieldsHtml + '</div></div>',
      '    <div class="modal-footer"><button type="button" class="btn btn-outline" id="cancelDdRowM">Batal</button><button type="submit" class="btn btn-primary">💾 Simpan Data</button></div>',
      '  </form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeDdRowM').addEventListener('click', closeFn);
    modal.querySelector('#cancelDdRowM').addEventListener('click', closeFn);

    modal.querySelector('#ddRowForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const rowPayload = existingRow ? { row_id: existingRow.row_id } : {};
      modal.querySelectorAll('.dd-f').forEach(function (el) {
        rowPayload[el.dataset.k] = el.value.trim();
      });

      U.setLoading(true, 'Menyimpan baris Data Dasar...');
      try {
        await JDIH.API.call('upsert_data_dasar_row', { table_key: tableKey, row: rowPayload });
        U.showToast('Data Dasar berhasil diperbarui!', 'success');
        closeFn();
        if (typeof onSaved === 'function') await onSaved();
      } catch (err) {
        U.showToast(err.message, 'error');
      } finally {
        U.setLoading(false);
      }
    });
  }

  function printDataDasarProfile(data) {
    const U = JDIH.Utils;
    let printRoot = document.getElementById('printAreaRoot');
    if (!printRoot) {
      printRoot = document.createElement('div');
      printRoot.id = 'printAreaRoot';
      document.body.appendChild(printRoot);
    }
    const idMap = data.identitas_map || {};
    const sdmk = data.sdmk_agregat || { total_aktif: 0, by_profesi: [] };
    const tglCetak = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });

    const kvRows = (data.identitas_list || []).map(function (it) {
      return '<tr><td style="width:32%;font-weight:700;">' + U.escapeHtml(it.label) + '</td><td>' + U.escapeHtml(it.nilai || '-') + '</td></tr>';
    }).join('');

    const desaRows = (data.wilayah_desa || []).map(function (w, i) {
      const tot = Number(w.penduduk_l || 0) + Number(w.penduduk_p || 0);
      return '<tr><td style="text-align:center;">' + (i + 1) + '</td><td>' + U.escapeHtml(w.nama_desa) + '</td><td style="text-align:center;">' + U.escapeHtml(w.luas_km2 || '-') + '</td><td style="text-align:right;">' + fmtNum(tot) + '</td><td style="text-align:center;">' + fmtNum(w.sasaran_bumil) + '/' + fmtNum(w.sasaran_balita) + '/' + fmtNum(w.sasaran_lansia) + '</td></tr>';
    }).join('');

    const sdmkRows = (sdmk.by_profesi || []).map(function (p, i) {
      return '<tr><td style="text-align:center;">' + (i + 1) + '</td><td>' + U.escapeHtml(p.profesi) + '</td><td style="text-align:center;">' + p.PNS + '</td><td style="text-align:center;">' + p.PPPK + '</td><td style="text-align:center;">' + p.NON_ASN + '</td><td style="text-align:center;"><strong>' + p.total + '</strong></td></tr>';
    }).join('');

    printRoot.innerHTML = [
      '<style>@page { size: A4 portrait; margin: 14mm; }</style>',
      '<div style="font-family:Arial,sans-serif;color:#000;font-size:9.5pt;">',
      '  <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:12px;">',
      '    <div style="font-size:11pt;font-weight:700;">' + U.escapeHtml(idMap.pemerintah_daerah || JDIH.CONFIG.INSTANSI_PEMDA).toUpperCase() + '</div>',
      '    <div style="font-size:13.5pt;font-weight:700;">' + U.escapeHtml(idMap.nama_puskesmas || JDIH.CONFIG.INSTANSI_NAMA).toUpperCase() + '</div>',
      '    <div style="font-size:10.5pt;font-weight:700;margin-top:4px;">PROFIL &amp; DATA DASAR PUSKESMAS (' + U.escapeHtml(data.scope) + ')</div>',
      '    <div style="font-size:8.5pt;">Dicetak pada: ' + tglCetak + '</div>',
      '  </div>',
      '  <h4 style="margin:8px 0 4px 0;">A. Identitas, Pimpinan &amp; Geografis</h4>',
      '  <table class="gap-print-table"><tbody>' + kvRows + '</tbody></table>',
      (desaRows ? '<h4 style="margin:10px 0 4px 0;">B. Wilayah Kerja &amp; Demografi per Desa</h4><table class="gap-print-table"><thead><tr><th>No</th><th>Desa</th><th>Luas (km²)</th><th>Penduduk</th><th>Bumil/Balita/Lansia</th></tr></thead><tbody>' + desaRows + '</tbody></table>' : ''),
      '  <h4 style="margin:10px 0 4px 0;">C. Rekapitulasi SDMK Aktif (' + sdmk.total_aktif + ' Orang)</h4>',
      '  <table class="gap-print-table"><thead><tr><th>No</th><th>Profesi</th><th>PNS</th><th>PPPK</th><th>Non-ASN</th><th>Total</th></tr></thead><tbody>' + (sdmkRows || '<tr><td colspan="6" style="text-align:center;">-</td></tr>') + '</tbody></table>',
      '</div>'
    ].join('');

    setTimeout(function () { window.print(); }, 220);
  }

  JDIH.DataDasar = {
    render: render,
    printDataDasarProfile: printDataDasarProfile
  };
})(window);
