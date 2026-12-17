/**
 * ============================================================================
 * FILE: js/data-dasar.js (Revisi Utuh v4.2 — Cetak Per Bagian & Keseluruhan 8 Blok)
 * Single Source of Truth Profil & Data Dasar Puskesmas (8 Blok Terstruktur):
 *   1. Identitas & Legalitas Dasar     5. Jejaring, Jaringan & UKBM
 *   2. Pimpinan & Struktur ILP         6. Sarana, Prasarana & Fasilitas (MFK)
 *   3. Wilayah Kerja & Demografi Desa  7. Rekapitulasi SDMK Agregat (Live)
 *   4. Jenis Layanan, Jadwal & Tarif   8. Data Keuangan & Capaian Kinerja
 *
 * Fitur v4.2:
 *   - Tombol "🖨️ Cetak Bagian" pada setiap blok secara terpisah
 *   - Tombol "🖨️ Cetak Keseluruhan (8 Blok)" yang memecah rapi per bagian/tabel
 *     dengan Kop Surat resmi Puskesmas & blok tanda tangan
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const TABLE_CONFIGS = {
    wilayah_desa: {
      title: '🗺️ 3. Wilayah Kerja & Demografi per Desa / Kelurahan',
      printTitle: 'WILAYAH KERJA & DEMOGRAFI PER DESA / KELURAHAN',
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
      printTitle: 'JENIS LAYANAN, JAM OPERASIONAL & RINGKASAN TARIF',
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
      printTitle: 'JARINGAN PELAYANAN (PUSTU/UPKD/K), JEJARING & UKBM',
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
      printTitle: 'SARANA, PRASARANA, KENDARAAN & FASILITAS (MFK)',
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
      printTitle: 'DATA KEUANGAN, CAPAIAN KINERJA (PKP/SPM/INM) & IKM',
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

        return [
          '<div class="card" style="margin-bottom:14px;">',
          '  <div class="card-header">',
          '    <h4 class="card-title">' + tc.title + ' (' + (rows ? rows.length : 0) + ')</h4>',
          '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
          '      <button type="button" class="btn btn-outline btn-xs" data-dd-print-sec="' + tableKey + '">🖨️ Cetak Bagian</button>',
          (canEdit ? '<button type="button" class="btn btn-primary btn-xs" data-dd-add="' + tableKey + '">' + tc.addLabel + '</button>' : ''),
          '    </div>',
          '  </div>',
          '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr>' + headCols + '</tr></thead><tbody>' +
            (bodyRows || '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:16px;">Belum ada data pada blok ini.</td></tr>') +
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
        '<div class="stats-row">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + fmtNum(demog.jumlah_desa) + '</div><div class="stat-lbl">Desa Binaan (' + (demog.tahun_data || '-') + ')</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + fmtNum(demog.total_penduduk) + '</div><div class="stat-lbl">Total Penduduk</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + fmtNum((data.layanan_tarif || []).length) + '</div><div class="stat-lbl">Jenis Layanan</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + fmtNum(sdmk.total_aktif) + '</div><div class="stat-lbl">Total SDMK Aktif (Live)</div></div>',
        '</div>',

        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">',
        (canEdit ? '<button type="button" class="btn btn-primary btn-sm" id="btnDdEditIdentitas">✏️ Edit Identitas, Pimpinan &amp; Batas Wilayah</button>' : ''),
        '  <button type="button" class="btn btn-accent btn-sm" id="btnDdPrintProfil">🖨️ Cetak Keseluruhan (Terpecah 8 Bagian)</button>',
        '  <button type="button" class="btn btn-outline btn-sm" id="btnDdReload">🔄 Segarkan Data</button>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🏥 1. Identitas Umum &amp; Legalitas Dasar Puskesmas</h4><button type="button" class="btn btn-outline btn-xs" data-dd-print-sec="identitas">🖨️ Cetak Bagian</button></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><tbody>' + renderKvRows(blokIdentitas) + '</tbody></table></div></div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">👔 2. Pimpinan &amp; Penanggung Jawab Klaster (ILP)</h4><button type="button" class="btn btn-outline btn-xs" data-dd-print-sec="pimpinan">🖨️ Cetak Bagian</button></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><tbody>' + renderKvRows(blokPimpinan) + '</tbody></table></div></div>',
        '</div>',

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header"><h4 class="card-title">🧭 Ringkasan Geografis &amp; Batas Wilayah Kerja</h4><button type="button" class="btn btn-outline btn-xs" data-dd-print-sec="wilayah_ringkas">🖨️ Cetak Bagian</button></div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><tbody>' + renderKvRows(blokWilayah) + '</tbody></table></div></div>',
        '</div>',

        renderTableCard('wilayah_desa', data.wilayah_desa),
        renderTableCard('layanan_tarif', data.layanan_tarif),
        renderTableCard('jejaring_ukbm', data.jejaring_ukbm),
        renderTableCard('sarpras_mfk', data.sarpras_mfk),

        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">👥 7. Rekapitulasi SDMK Agregat (Tersinkron Otomatis dari Database Kepegawaian)</h4>',
        '    <div class="form-hint">PNS: <strong>' + (sdmk.by_status.PNS || 0) + '</strong> | PPPK: <strong>' + (sdmk.by_status.PPPK || 0) + '</strong> | Non-ASN/BLUD: <strong>' + (sdmk.by_status.NON_ASN || 0) + '</strong> • Nakes: <strong>' + (sdmk.by_jenis_tenaga.NAKES || 0) + '</strong> | Non-Nakes: <strong>' + (sdmk.by_jenis_tenaga.NON_NAKES || 0) + '</strong></div></div>',
        '    <button type="button" class="btn btn-outline btn-xs" data-dd-print-sec="sdmk">🖨️ Cetak Bagian</button>',
        '  </div>',
        '  <div class="card-body"><div class="table-wrap"><table class="data-table"><thead><tr><th style="width:40px;">No</th><th>Jenis Profesi / Jabatan</th><th style="text-align:center;">PNS</th><th style="text-align:center;">PPPK</th><th style="text-align:center;">Non-ASN</th><th style="text-align:center;">Total</th></tr></thead><tbody>' + sdmkRows + '</tbody></table></div></div>',
        '</div>',

        renderTableCard('kinerja_keuangan', data.kinerja_keuangan)
      ].join('');

      containerEl.querySelector('#btnDdReload').addEventListener('click', function () {
        render(containerEl, Object.assign({}, cfg, { forceFresh: true }));
      });
      containerEl.querySelector('#btnDdPrintProfil').addEventListener('click', function () {
        printDataDasarProfile(data, 'ALL');
      });
      containerEl.querySelectorAll('button[data-dd-print-sec]').forEach(function (b) {
        b.addEventListener('click', function () {
          printDataDasarProfile(data, b.dataset.ddPrintSec);
        });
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
        control = '<select class="select dd-f" data-k="' + f.k + '"><option value="PUBLIK"' + (val === 'PUBLIK' ? ' selected' : '') + '>🌐 PUBLIK (Masyarakat &amp; Karyawan)</option><option value="INTERNAL"' + (val === 'INTERNAL' ? ' selected' : '') + '>🔐 INTERNAL (Khusus Karyawan)</option></select>';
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

  /* ==========================================================================
   * MESIN CETAK DATA DASAR (PER BAGIAN MAUPUN KESELURUHAN TERPECAH 8 BLOK)
   * ========================================================================== */
  function printDataDasarProfile(data, sectionKey) {
    const U = JDIH.Utils;
    const sec = String(sectionKey || 'ALL').toLowerCase();
    const idMap = data.identitas_map || {};
    const idList = data.identitas_list || [];
    const sdmk = data.sdmk_agregat || { total_aktif: 0, by_status: {}, by_jenis_tenaga: {}, by_profesi: [] };
    const demog = data.demografi_summary || {};
    const tglCetak = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });

    const blokIdentitas = idList.filter(function (x) { return String(x.blok).toUpperCase() === 'IDENTITAS'; });
    const blokPimpinan = idList.filter(function (x) { return String(x.blok).toUpperCase() === 'PIMPINAN'; });
    const blokWilayah = idList.filter(function (x) { return String(x.blok).toUpperCase() === 'WILAYAH'; });

    const esc = U.escapeHtml;
    const kvTable = function (items) {
      if (!items || items.length === 0) return '<p class="empty-p">Belum ada data pada bagian ini.</p>';
      return '<table class="rpt"><tbody>' + items.map(function (it) {
        return '<tr><th style="width:34%;text-align:left;background:#f8fafc;">' + esc(it.label) + '</th><td>' + (it.nilai ? esc(it.nilai).replace(/\n/g, '<br>') : '-') + '</td></tr>';
      }).join('') + '</tbody></table>';
    };

    const buildSectionHtml = {
      identitas: function () {
        return '<div class="sec-block"><div class="sec-hdr">1. IDENTITAS UMUM &amp; LEGALITAS DASAR PUSKESMAS</div>' + kvTable(blokIdentitas) + '</div>';
      },
      pimpinan: function () {
        return '<div class="sec-block"><div class="sec-hdr">2. PIMPINAN &amp; PENANGGUNG JAWAB KLASTER (ILP)</div>' + kvTable(blokPimpinan) + '</div>';
      },
      wilayah_ringkas: function () {
        return '<div class="sec-block"><div class="sec-hdr">RINGKASAN GEOGRAFIS &amp; BATAS WILAYAH KERJA</div>' + kvTable(blokWilayah) + '</div>';
      },
      wilayah_desa: function () {
        const rows = data.wilayah_desa || [];
        const body = rows.length > 0 ? rows.map(function (w, i) {
          const tot = Number(w.penduduk_l || 0) + Number(w.penduduk_p || 0);
          return '<tr><td class="tc">' + (i + 1) + '</td><td class="tc">' + esc(w.tahun_data || '-') + '</td><td><strong>' + esc(w.nama_desa) + '</strong></td>' +
            '<td class="tr">' + esc(w.luas_km2 || '-') + '</td><td class="tc">' + (w.jumlah_dusun || 0) + '/' + (w.jumlah_rw || 0) + '/' + (w.jumlah_rt || 0) + '</td>' +
            '<td class="tr">' + fmtNum(w.penduduk_l) + ' / ' + fmtNum(w.penduduk_p) + '<br><strong>' + fmtNum(tot) + '</strong></td>' +
            '<td style="font-size:8.5pt;">Bumil:' + fmtNum(w.sasaran_bumil) + ', Bayi:' + fmtNum(w.sasaran_bayi) + ', Balita:' + fmtNum(w.sasaran_balita) + ', Remaja:' + fmtNum(w.sasaran_anak_remaja) + ', Dewasa:' + fmtNum(w.sasaran_dewasa) + ', Lansia:' + fmtNum(w.sasaran_lansia) + '</td>' +
            '<td class="tc">' + esc((w.jarak_km || '-') + ' km / ' + (w.waktu_tempuh_menit || '-') + ' mnt') + '</td></tr>';
        }).join('') : '<tr><td colspan="8" class="tc">Belum ada data wilayah desa.</td></tr>';
        return '<div class="sec-block"><div class="sec-hdr">3. WILAYAH KERJA &amp; DEMOGRAFI PER DESA / KELURAHAN (Total: ' + fmtNum(demog.jumlah_desa) + ' Desa, ' + fmtNum(demog.total_penduduk) + ' Jiwa)</div>' +
          '<table class="rpt"><thead><tr><th>No</th><th>Thn</th><th>Desa / Kelurahan</th><th>Luas (km²)</th><th>Dsn/RW/RT</th><th>Penduduk (L/P/Tot)</th><th>Sasaran ILP</th><th>Jarak/Waktu</th></tr></thead><tbody>' + body + '</tbody></table></div>';
      },
      layanan_tarif: function () {
        const rows = data.layanan_tarif || [];
        const body = rows.length > 0 ? rows.map(function (r, i) {
          return '<tr><td class="tc">' + (i + 1) + '</td><td>' + esc(r.klaster_layanan) + '</td><td><strong>' + esc(r.nama_layanan) + '</strong></td><td>' + esc(r.jadwal_hari_jam || '-') + '</td><td>' + esc(r.ruang_lokasi || '-') + '</td><td>' + esc(r.ringkasan_tarif || '-') + '</td><td>' + esc(r.alur_singkat || '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="7" class="tc">Belum ada data layanan.</td></tr>';
        return '<div class="sec-block"><div class="sec-hdr">4. JENIS LAYANAN, JAM OPERASIONAL &amp; RINGKASAN TARIF (' + rows.length + ' Layanan)</div>' +
          '<table class="rpt"><thead><tr><th>No</th><th>Klaster</th><th>Jenis Layanan</th><th>Jadwal</th><th>Lokasi</th><th>Tarif</th><th>Alur Singkat</th></tr></thead><tbody>' + body + '</tbody></table></div>';
      },
      jejaring_ukbm: function () {
        const rows = data.jejaring_ukbm || [];
        const body = rows.length > 0 ? rows.map(function (r, i) {
          return '<tr><td class="tc">' + (i + 1) + '</td><td>' + esc(r.jenis_fasilitas) + '</td><td><strong>' + esc(r.nama_fasilitas) + '</strong></td><td>' + esc(r.desa_lokasi || '-') + '</td><td>' + esc(r.jumlah_kader_sdm || '-') + '</td><td>' + esc(r.kondisi_status || '-') + '</td><td>' + esc(r.keterangan || '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="7" class="tc">Belum ada data jaringan/UKBM.</td></tr>';
        return '<div class="sec-block"><div class="sec-hdr">5. JARINGAN PELAYANAN (PUSTU/UPKD/K), JEJARING &amp; UKBM (' + rows.length + ' Unit)</div>' +
          '<table class="rpt"><thead><tr><th>No</th><th>Jenis</th><th>Nama Fasilitas</th><th>Desa / Lokasi</th><th>Kader / Nakes</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>' + body + '</tbody></table></div>';
      },
      sarpras_mfk: function () {
        const rows = data.sarpras_mfk || [];
        const body = rows.length > 0 ? rows.map(function (r, i) {
          return '<tr><td class="tc">' + (i + 1) + '</td><td>' + esc(r.kelompok) + '</td><td><strong>' + esc(r.nama_item) + '</strong></td><td>' + esc(r.jumlah_satuan || '-') + '</td><td>' + esc(r.spesifikasi_kapasitas || '-') + '</td><td>' + esc(r.kondisi || '-') + '</td><td>' + esc(r.keterangan || '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="7" class="tc">Belum ada data sarana &amp; prasarana.</td></tr>';
        return '<div class="sec-block"><div class="sec-hdr">6. SARANA, PRASARANA, KENDARAAN &amp; FASILITAS MFK (' + rows.length + ' Item)</div>' +
          '<table class="rpt"><thead><tr><th>No</th><th>Kelompok</th><th>Nama Item</th><th>Jumlah/Luas</th><th>Spesifikasi</th><th>Kondisi</th><th>Keterangan</th></tr></thead><tbody>' + body + '</tbody></table></div>';
      },
      sdmk: function () {
        const list = sdmk.by_profesi || [];
        const body = list.length > 0 ? list.map(function (p, i) {
          return '<tr><td class="tc">' + (i + 1) + '</td><td><strong>' + esc(p.profesi) + '</strong></td><td class="tc">' + p.PNS + '</td><td class="tc">' + p.PPPK + '</td><td class="tc">' + p.NON_ASN + '</td><td class="tc"><strong>' + p.total + '</strong></td></tr>';
        }).join('') : '<tr><td colspan="6" class="tc">Belum ada data SDMK aktif.</td></tr>';
        return '<div class="sec-block"><div class="sec-hdr">7. REKAPITULASI SDMK AGREGAT (Total Aktif: ' + sdmk.total_aktif + ' Orang — PNS: ' + (sdmk.by_status.PNS || 0) + ', PPPK: ' + (sdmk.by_status.PPPK || 0) + ', Non-ASN: ' + (sdmk.by_status.NON_ASN || 0) + ')</div>' +
          '<table class="rpt"><thead><tr><th style="width:32px;">No</th><th>Jenis Profesi / Jabatan</th><th>PNS</th><th>PPPK</th><th>Non-ASN</th><th>Total</th></tr></thead><tbody>' + body + '</tbody></table></div>';
      },
      kinerja_keuangan: function () {
        const rows = data.kinerja_keuangan || [];
        if (data.scope !== 'INTERNAL' && rows.length === 0) return '';
        const body = rows.length > 0 ? rows.map(function (r, i) {
          return '<tr><td class="tc">' + (i + 1) + '</td><td class="tc">' + esc(r.tahun_data || '-') + '</td><td>' + esc(r.kategori) + '</td><td><strong>' + esc(r.nama_indikator) + '</strong></td><td>' + esc(r.target_pagu || '-') + '</td><td><strong>' + esc(r.realisasi_capaian || '-') + '</strong></td><td>' + esc(r.satuan || '-') + '</td><td>' + esc(r.catatan || '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="8" class="tc">Belum ada data kinerja / keuangan.</td></tr>';
        return '<div class="sec-block"><div class="sec-hdr">8. DATA KEUANGAN, CAPAIAN KINERJA (PKP/SPM/INM) &amp; IKM (' + rows.length + ' Indikator)</div>' +
          '<table class="rpt"><thead><tr><th>No</th><th>Thn</th><th>Kategori</th><th>Indikator / Sumber Dana</th><th>Target / Pagu</th><th>Realisasi</th><th>Satuan</th><th>Catatan</th></tr></thead><tbody>' + body + '</tbody></table></div>';
      }
    };

    const titlesMap = {
      all: 'PROFIL & DATA DASAR PUSKESMAS LENGKAP (8 BAGIAN)',
      identitas: 'DATA DASAR — IDENTITAS UMUM & LEGALITAS PUSKESMAS',
      pimpinan: 'DATA DASAR — PIMPINAN & PENANGGUNG JAWAB KLASTER (ILP)',
      wilayah_ringkas: 'DATA DASAR — RINGKASAN GEOGRAFIS & BATAS WILAYAH',
      wilayah_desa: TABLE_CONFIGS.wilayah_desa.printTitle,
      layanan_tarif: TABLE_CONFIGS.layanan_tarif.printTitle,
      jejaring_ukbm: TABLE_CONFIGS.jejaring_ukbm.printTitle,
      sarpras_mfk: TABLE_CONFIGS.sarpras_mfk.printTitle,
      sdmk: 'DATA DASAR — REKAPITULASI SDMK AGREGAT',
      kinerja_keuangan: TABLE_CONFIGS.kinerja_keuangan.printTitle
    };

    let contentHtml = '';
    if (sec === 'all') {
      const order = ['identitas', 'pimpinan', 'wilayah_ringkas', 'wilayah_desa', 'layanan_tarif', 'jejaring_ukbm', 'sarpras_mfk', 'sdmk', 'kinerja_keuangan'];
      contentHtml = order.map(function (k, idx) {
        const part = buildSectionHtml[k]();
        if (!part) return '';
        const needBreak = (k === 'wilayah_desa' || k === 'layanan_tarif' || k === 'sarpras_mfk' || k === 'sdmk' || k === 'kinerja_keuangan');
        return (needBreak && idx > 0 ? '<div class="sec-break"></div>' : '') + part;
      }).join('');
    } else if (buildSectionHtml[sec]) {
      contentHtml = buildSectionHtml[sec]();
    } else {
      return;
    }

    const isLandscape = (sec === 'wilayah_desa' || sec === 'kinerja_keuangan');
    const pemda = idMap.pemerintah_daerah || JDIH.CONFIG.INSTANSI_PEMDA || 'PEMERINTAH KABUPATEN BONDOWOSO';
    const dinas = idMap.dinas_induk || 'DINAS KESEHATAN KABUPATEN BONDOWOSO';
    const namaPkm = idMap.nama_puskesmas || JDIH.CONFIG.INSTANSI_NAMA || 'UPTD PUSKESMAS JAMBESARI';
    const alamat = idMap.alamat_lengkap || '';
    const kapusNama = idMap.kepala_nama || '..................................................';
    const kapusNip = idMap.kepala_nip || '........................................';
    const ktuNama = idMap.kasubag_tu_nama || '..................................................';
    const ktuNip = idMap.kasubag_tu_nip || '........................................';

    const w = global.open('', '_blank', 'width=1060,height=760');
    if (!w) {
      U.showToast('Popup diblokir browser. Izinkan popup untuk mencetak Data Dasar.', 'warning');
      return;
    }

    w.document.open();
    w.document.write([
      '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>' + esc(titlesMap[sec] || 'Data Dasar Puskesmas') + '</title>',
      '<style>',
      '  @page { size: A4 ' + (isLandscape ? 'landscape' : 'portrait') + '; margin: 12mm 14mm; }',
      '  * { box-sizing: border-box; }',
      '  body { font-family: "Times New Roman", Georgia, serif; color: #111827; font-size: 10pt; line-height: 1.38; margin: 0; padding: 16px; background: #fff; }',
      '  .no-print { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px dashed #cbd5e1; font-family: system-ui, sans-serif; }',
      '  .no-print button { padding: 7px 14px; border-radius: 6px; border: 1px solid #0f4c5c; background: #0f4c5c; color: #fff; font-weight: 700; cursor: pointer; font-size: 13px; }',
      '  .no-print button.btn-sec { background: #fff; color: #0f4c5c; }',
      '  .kop { text-align: center; margin-bottom: 6px; }',
      '  .kop-1 { font-size: 11.5pt; font-weight: 700; }',
      '  .kop-2 { font-size: 12.5pt; font-weight: 700; }',
      '  .kop-3 { font-size: 14.5pt; font-weight: 800; }',
      '  .kop-addr { font-size: 9pt; font-style: italic; margin-top: 2px; }',
      '  .kop-line { border-top: 3px solid #000; border-bottom: 1px solid #000; height: 5px; margin-bottom: 12px; }',
      '  .doc-title { text-align: center; font-size: 12pt; font-weight: 700; text-transform: uppercase; margin: 4px 0 2px 0; }',
      '  .doc-sub { text-align: center; font-size: 9.5pt; margin-bottom: 14px; color: #334155; }',
      '  .sec-block { margin-bottom: 14px; }',
      '  .sec-break { page-break-before: always; }',
      '  .sec-hdr { font-size: 10.5pt; font-weight: 700; padding: 5px 8px; background: #e2e8f0; border-left: 4px solid #0f4c5c; margin: 10px 0 6px 0; page-break-after: avoid; }',
      '  table.rpt { width: 100%; border-collapse: collapse; font-size: 9pt; margin-bottom: 8px; }',
      '  table.rpt th, table.rpt td { border: 1px solid #334155; padding: 4px 6px; vertical-align: top; }',
      '  table.rpt th { background: #f1f5f9; font-weight: 700; text-align: center; }',
      '  .tc { text-align: center; } .tr { text-align: right; }',
      '  .empty-p { font-style: italic; color: #64748b; }',
      '  .ttd-grid { display: flex; justify-content: space-between; margin-top: 24px; page-break-inside: avoid; }',
      '  .ttd-box { width: 42%; text-align: center; }',
      '  .ttd-sp { height: 64px; }',
      '  .ttd-nm { font-weight: 700; text-decoration: underline; }',
      '  @media print { .no-print { display: none !important; } body { padding: 0; } }',
      '</style></head><body>',
      '<div class="no-print"><button type="button" onclick="window.print()">🖨️ Cetak / Simpan PDF</button><button type="button" class="btn-sec" onclick="window.close()">Tutup</button></div>',
      '<div class="kop"><div class="kop-1">' + esc(pemda).toUpperCase() + '</div><div class="kop-2">' + esc(dinas).toUpperCase() + '</div><div class="kop-3">' + esc(namaPkm).toUpperCase() + '</div><div class="kop-addr">' + esc(alamat) + '</div></div><div class="kop-line"></div>',
      '<div class="doc-title">' + esc(titlesMap[sec] || 'DATA DASAR PUSKESMAS') + '</div>',
      '<div class="doc-sub">Cakupan Akses: <strong>' + esc(data.scope) + '</strong> • Tanggal Cetak: ' + tglCetak + '</div>',
      contentHtml,
      '<div class="ttd-grid">',
      '  <div class="ttd-box"><div>Mengetahui,</div><div>Kepala Sub Bagian Tata Usaha</div><div class="ttd-sp"></div><div class="ttd-nm">' + esc(ktuNama) + '</div><div>NIP. ' + esc(ktuNip) + '</div></div>',
      '  <div class="ttd-box"><div>Bondowoso, ' + tglCetak + '</div><div>Kepala ' + esc(namaPkm) + '</div><div class="ttd-sp"></div><div class="ttd-nm">' + esc(kapusNama) + '</div><div>NIP. ' + esc(kapusNip) + '</div></div>',
      '</div>',
      '</body></html>'
    ].join(''));
    w.document.close();
  }

  JDIH.DataDasar = {
    render: render,
    printDataDasarProfile: printDataDasarProfile
  };
})(window);
