/**
 * ============================================================================
 * FILE: js/export-v4.js (Modul Baru v4.0 — Mesin Cetak Resmi & Ekspor CSV)
 * Menyediakan format cetak resmi ber-kop Puskesmas dan ekspor CSV (UTF-8 BOM)
 * untuk seluruh modul v4.0:
 *   1. Laporan Bulanan Daftar Urut Kepangkatan (DUK) — PNS / PPPK / Non-ASN
 *   2. Laporan Analisis Kesesuaian Kompetensi, Pendidikan & Pelatihan (Bab 1.3)
 *   3. Laporan Rekapitulasi Absensi Bulanan Puskesmas (7 Kolom)
 *   4. Berita Acara Serah Terima (BAST) Aset Dinas Pegawai & CSV Aset
 *   5. Berita Acara Alih Media Arsip (ANRI) + Lampiran & CSV Brankas Statis
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  function esc(v) {
    return JDIH.Utils ? JDIH.Utils.escapeHtml(String(v === undefined || v === null ? '' : v)) : String(v || '');
  }

  function fmtDate(d) {
    if (!d) return '-';
    return JDIH.Utils && JDIH.Utils.formatDateID ? JDIH.Utils.formatDateID(d) : String(d);
  }

  function getInstansiMeta() {
    const s = (JDIH.State && JDIH.State.settings) || {};
    const cfg = JDIH.CONFIG || {};
    return {
      nama: s.INSTANSI_NAMA || cfg.INSTANSI_NAMA || 'UPTD PUSKESMAS JAMBESARI',
      alamat: s.INSTANSI_ALAMAT || cfg.INSTANSI_ALAMAT || 'Jl. KH. Abdurrahman Wahid, Jambesari Darussholah, Bondowoso, Jawa Timur',
      kabupaten: s.INSTANSI_KABUPATEN || 'PEMERINTAH KABUPATEN BONDOWOSO',
      dinas: s.INSTANSI_DINAS || 'DINAS KESEHATAN',
      kota: s.INSTANSI_KOTA || 'Bondowoso',
      kapusNama: s.KAPUS_NAMA || '..................................................',
      kapusNip: s.KAPUS_NIP || '........................................'
    };
  }

  function downloadCsvFile(filename, headers, rows) {
    const csvLines = [headers.join(';')].concat(
      (rows || []).map(function (r) {
        return r.map(function (cell) {
          return '"' + String(cell === undefined || cell === null ? '' : cell).replace(/"/g, '""') + '"';
        }).join(';');
      })
    );
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      a.remove();
      URL.revokeObjectURL(url);
    }, 300);
  }

  function buildKopHtml(meta) {
    return [
      '<div class="kop-wrap">',
      '  <div class="kop-line1">' + esc(meta.kabupaten) + '</div>',
      '  <div class="kop-line2">' + esc(meta.dinas) + '</div>',
      '  <div class="kop-line3">' + esc(meta.nama).toUpperCase() + '</div>',
      '  <div class="kop-addr">' + esc(meta.alamat) + '</div>',
      '</div>',
      '<div class="kop-divider"></div>'
    ].join('');
  }

  function openPrintWindow(title, bodyHtml, orientation) {
    const isLand = orientation === 'landscape';
    const w = global.open('', '_blank', 'width=1080,height=760');
    if (!w) {
      if (JDIH.Utils) JDIH.Utils.showToast('Popup diblokir browser. Izinkan popup untuk mencetak laporan.', 'warning');
      return;
    }

    const html = [
      '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">',
      '<title>' + esc(title) + '</title>',
      '<style>',
      '  @page { size: A4 ' + (isLand ? 'landscape' : 'portrait') + '; margin: 12mm 14mm; }',
      '  * { box-sizing: border-box; }',
      '  body { font-family: "Times New Roman", Georgia, serif; color: #111827; font-size: 11pt; line-height: 1.4; margin: 0; padding: 16px; background: #fff; }',
      '  .no-print { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px dashed #cbd5e1; font-family: system-ui, sans-serif; }',
      '  .no-print button { padding: 7px 14px; border-radius: 6px; border: 1px solid #0f4c5c; background: #0f4c5c; color: #fff; font-weight: 700; cursor: pointer; font-size: 13px; }',
      '  .no-print button.btn-sec { background: #fff; color: #0f4c5c; }',
      '  .kop-wrap { text-align: center; margin-bottom: 6px; }',
      '  .kop-line1 { font-size: 12pt; font-weight: 700; letter-spacing: 0.5px; }',
      '  .kop-line2 { font-size: 13pt; font-weight: 700; }',
      '  .kop-line3 { font-size: 15pt; font-weight: 800; letter-spacing: 0.4px; }',
      '  .kop-addr { font-size: 9.5pt; font-style: italic; margin-top: 2px; }',
      '  .kop-divider { border-top: 3px solid #111; border-bottom: 1px solid #111; height: 5px; margin-bottom: 14px; }',
      '  .doc-title { text-align: center; font-size: 12.5pt; font-weight: 700; text-transform: uppercase; margin: 4px 0 2px 0; }',
      '  .doc-sub { text-align: center; font-size: 10.5pt; margin-bottom: 14px; }',
      '  .section-hdr { font-size: 11pt; font-weight: 700; margin: 14px 0 6px 0; padding: 4px 8px; background: #f1f5f9; border-left: 4px solid #0f4c5c; }',
      '  table.rpt { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: ' + (isLand ? '9.2pt' : '10pt') + '; }',
      '  table.rpt th, table.rpt td { border: 1px solid #334155; padding: 5px 6px; vertical-align: top; }',
      '  table.rpt th { background: #e2e8f0; text-align: center; font-weight: 700; }',
      '  table.meta-tbl { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5pt; }',
      '  table.meta-tbl td { padding: 3px 6px; vertical-align: top; }',
      '  .tc { text-align: center; } .tr { text-align: right; } .fw { font-weight: 700; }',
      '  .ttd-grid { display: flex; justify-content: space-between; margin-top: 24px; page-break-inside: avoid; }',
      '  .ttd-box { width: 42%; text-align: center; }',
      '  .ttd-space { height: 68px; }',
      '  .ttd-name { font-weight: 700; text-decoration: underline; }',
      '  .p-justify { text-align: justify; margin: 8px 0; }',
      '  .page-break { page-break-before: always; }',
      '  @media print { .no-print { display: none !important; } body { padding: 0; } }',
      '</style></head><body>',
      '<div class="no-print"><button type="button" onclick="window.print()">🖨️ Cetak / Simpan PDF</button><button type="button" class="btn-sec" onclick="window.close()">Tutup</button></div>',
      bodyHtml,
      '</body></html>'
    ].join('');

    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  /**
   * ==========================================================================
   * 1. LAPORAN BULANAN DUK (PNS / PPPK / NON-ASN) — CSV & CETAK LANSKAP
   * ==========================================================================
   */
  function exportDukCsv(duk) {
    if (!duk) return;
    const headers = [
      'Kelompok', 'No_Urut', 'NIP_Username', 'Nama_Lengkap', 'Status_Kepegawaian',
      'Pangkat_Golongan', 'TMT_Pangkat', 'Jabatan_Profesi', 'TMT_Jabatan',
      'MKG_Tahun', 'MKG_Bulan', 'Pendidikan', 'Jurusan', 'Tahun_Lulus',
      'Tanggal_Lahir', 'Klaster_Unit', 'Bukti_SK', 'Bukti_Ijazah', 'Bukti_STR_SIP'
    ];
    const rows = [];
    const pushGroup = function (label, arr) {
      (arr || []).forEach(function (p, i) {
        const namaFull = [p.gelar_depan, p.nama_lengkap, p.gelar_belakang].filter(Boolean).join(' ');
        rows.push([
          label, i + 1, p.username_nip, namaFull, p.status_kepegawaian,
          p.pangkat_golongan || '-', p.tmt_pangkat || p.tmt_masuk_kerja || '-',
          p.jabatan || p.profesi || '-', p.tmt_jabatan || '-',
          p.mkg_tahun || 0, p.mkg_bulan || 0, p.pendidikan_terakhir || '-',
          p.jurusan_pendidikan || '-', p.tahun_lulus || '-', p.tanggal_lahir || '-',
          p.klaster_unit || '-', p.bukti_sk_ok ? 'YA' : 'BELUM',
          p.bukti_ijazah_ok ? 'YA' : 'BELUM', p.bukti_str_sip_ok ? 'YA' : 'BELUM'
        ]);
      });
    };
    pushGroup('PNS', duk.pns);
    pushGroup('PPPK', duk.pppk);
    pushGroup('NON_ASN', duk.non_asn);

    downloadCsvFile('DUK_Puskesmas_' + (duk.periode_bulan || new Date().toISOString().slice(0, 7)) + '.csv', headers, rows);
  }

  function printDukReport(duk) {
    if (!duk) return;
    const meta = getInstansiMeta();
    const todayStr = fmtDate(new Date().toISOString().slice(0, 10));

    const buildTbl = function (title, arr) {
      const body = (arr && arr.length > 0) ? arr.map(function (p, i) {
        const namaFull = [p.gelar_depan, p.nama_lengkap, p.gelar_belakang].filter(Boolean).join(' ');
        const bukti = [
          p.bukti_sk_ok ? 'SK:Ada' : 'SK:-',
          p.bukti_ijazah_ok ? 'Ijazah:Ada' : 'Ijazah:-',
          p.jenis_tenaga !== 'NON_NAKES' ? (p.bukti_str_sip_ok ? 'STR/SIP:Ada' : 'STR/SIP:-') : ''
        ].filter(Boolean).join(' | ');
        return '<tr>' +
          '<td class="tc">' + (i + 1) + '</td>' +
          '<td><strong>' + esc(namaFull) + '</strong><br><small>NIP/ID: ' + esc(p.username_nip) + '</small></td>' +
          '<td class="tc">' + esc(p.pangkat_golongan || '-') + '<br><small>' + fmtDate(p.tmt_pangkat || p.tmt_masuk_kerja) + '</small></td>' +
          '<td>' + esc(p.jabatan || p.profesi || '-') + '<br><small>TMT: ' + fmtDate(p.tmt_jabatan) + '</small></td>' +
          '<td class="tc">' + (p.mkg_tahun || 0) + ' th ' + (p.mkg_bulan || 0) + ' bl</td>' +
          '<td>' + esc(p.pendidikan_terakhir || '-') + ' ' + esc(p.jurusan_pendidikan || '') + '<br><small>Lulus: ' + esc(p.tahun_lulus || '-') + '</small></td>' +
          '<td class="tc">' + fmtDate(p.tanggal_lahir) + '</td>' +
          '<td>' + esc(p.klaster_unit || '-') + '</td>' +
          '<td class="tc"><small>' + esc(bukti) + '</small></td>' +
          '</tr>';
      }).join('') : '<tr><td colspan="9" class="tc">Tidak ada data pegawai pada kelompok ini.</td></tr>';

      return '<div class="section-hdr">' + esc(title) + ' (' + (arr ? arr.length : 0) + ' Orang)</div>' +
        '<table class="rpt"><thead><tr>' +
        '<th style="width:30px;">No</th><th>Nama Lengkap &amp; NIP</th><th>Gol / TMT</th><th>Jabatan / TMT</th><th>MKG</th><th>Pendidikan Terakhir</th><th>Tgl Lahir</th><th>Klaster / Unit</th><th>Bukti PDF</th>' +
        '</tr></thead><tbody>' + body + '</tbody></table>';
    };

    const bodyHtml = [
      buildKopHtml(meta),
      '<div class="doc-title">DAFTAR URUT KEPANGKATAN (DUK) &amp; KETENAGAAN PUSKESMAS</div>',
      '<div class="doc-sub">Periode Bulan: <strong>' + esc(duk.periode_bulan || '-') + '</strong> • Total: ' + ((duk.total_pns || 0) + (duk.total_pppk || 0) + (duk.total_non_asn || 0)) + ' Pegawai (PNS: ' + (duk.total_pns || 0) + ', PPPK: ' + (duk.total_pppk || 0) + ', Non-ASN: ' + (duk.total_non_asn || 0) + ')</div>',
      buildTbl('I. Pegawai Negeri Sipil (PNS)', duk.pns),
      buildTbl('II. Pegawai Pemerintah dengan Perjanjian Kerja (PPPK)', duk.pppk),
      buildTbl('III. Tenaga Non-ASN / BLUD / Kontrak', duk.non_asn),
      '<div class="ttd-grid">',
      '  <div class="ttd-box"><div>Mengetahui,</div><div>Kepala Sub Bagian Tata Usaha</div><div class="ttd-space"></div><div class="ttd-name">..................................................</div><div>NIP. ........................................</div></div>',
      '  <div class="ttd-box"><div>' + esc(meta.kota) + ', ' + todayStr + '</div><div>Kepala ' + esc(meta.nama) + '</div><div class="ttd-space"></div><div class="ttd-name">' + esc(meta.kapusNama) + '</div><div>NIP. ' + esc(meta.kapusNip) + '</div></div>',
      '</div>'
    ].join('');

    openPrintWindow('DUK Bulanan ' + (duk.periode_bulan || ''), bodyHtml, 'landscape');
  }

  /**
   * ==========================================================================
   * 2. LAPORAN KESESUAIAN KOMPETENSI, PENDIDIKAN & PELATIHAN (BAB 1.3)
   * ==========================================================================
   */
  function exportCompetencyCsv(comp) {
    if (!comp) return;
    const headers = [
      'No', 'Nama_Lengkap', 'NIP_Username', 'Profesi_Jabatan', 'Klaster_Unit',
      'Pendidikan_Terakhir', 'Standar_Pendidikan', 'JP_Tercapai', 'Target_JP',
      'Sertifikat_Verif', 'Pelatihan_Wajib_Belum_Ada', 'Status_Kesesuaian', 'Rekomendasi'
    ];
    const rows = (comp.items || []).map(function (c, i) {
      return [
        i + 1, c.nama_lengkap, c.username_nip || '', c.profesi_jabatan, c.klaster_unit || '-',
        c.pendidikan_terakhir, c.pendidikan_minimal, c.jp_tahun_ini, c.target_jp,
        c.jumlah_sertifikat_terverifikasi, c.pelatihan_belum_ada || 'Lengkap',
        c.status_kesesuaian, c.rekomendasi || '-'
      ];
    });
    downloadCsvFile('Laporan_Kompetensi_SDM_' + (comp.tahun || new Date().getFullYear()) + '.csv', headers, rows);
  }

  function printCompetencyReport(comp) {
    if (!comp) return;
    const meta = getInstansiMeta();
    const todayStr = fmtDate(new Date().toISOString().slice(0, 10));

    const rowsHtml = (comp.items || []).map(function (c, i) {
      return '<tr>' +
        '<td class="tc">' + (i + 1) + '</td>' +
        '<td><strong>' + esc(c.nama_lengkap) + '</strong><br><small>' + esc(c.profesi_jabatan) + ' (' + esc(c.klaster_unit || '-') + ')</small></td>' +
        '<td>' + esc(c.pendidikan_terakhir) + '<br><small>Standar: ' + esc(c.pendidikan_minimal) + '</small></td>' +
        '<td class="tc"><strong>' + c.jp_tahun_ini + ' / ' + c.target_jp + ' JP</strong><br><small>' + c.jumlah_sertifikat_terverifikasi + ' sertifikat</small></td>' +
        '<td>' + esc(c.pelatihan_belum_ada || 'Memenuhi') + '</td>' +
        '<td class="tc"><strong>' + esc(String(c.status_kesesuaian || '').replace(/_/g, ' ')) + '</strong></td>' +
        '<td>' + esc(c.rekomendasi || '-') + '</td>' +
        '</tr>';
    }).join('');

    const bodyHtml = [
      buildKopHtml(meta),
      '<div class="doc-title">LAPORAN ANALISIS KESESUAIAN KOMPETENSI, PENDIDIKAN &amp; PELATIHAN PEGAWAI</div>',
      '<div class="doc-sub">Tahun Penilaian: <strong>' + esc(comp.tahun || new Date().getFullYear()) + '</strong> • Sesuai Standar: <strong>' + (comp.total_sesuai || 0) + ' / ' + (comp.total_pegawai || 0) + ' (' + (comp.persen_sesuai || 0) + '%)</strong> • Perlu Peningkatan: <strong>' + (comp.total_gap || 0) + ' Pegawai</strong></div>',
      '<table class="rpt"><thead><tr>',
      '<th style="width:30px;">No</th><th>Nama, Profesi &amp; Unit</th><th>Pendidikan vs Standar</th><th>Capaian JP</th><th>Gap Pelatihan Wajib</th><th>Status</th><th>Usulan / Tindak Lanjut</th>',
      '</tr></thead><tbody>' + (rowsHtml || '<tr><td colspan="7" class="tc">Belum ada data kompetensi.</td></tr>') + '</tbody></table>',
      '<div class="ttd-grid">',
      '  <div class="ttd-box"><div>Tim Penilai / Koordinator Kepegawaian</div><div class="ttd-space"></div><div class="ttd-name">..................................................</div><div>NIP. ........................................</div></div>',
      '  <div class="ttd-box"><div>' + esc(meta.kota) + ', ' + todayStr + '</div><div>Kepala ' + esc(meta.nama) + '</div><div class="ttd-space"></div><div class="ttd-name">' + esc(meta.kapusNama) + '</div><div>NIP. ' + esc(meta.kapusNip) + '</div></div>',
      '</div>'
    ].join('');

    openPrintWindow('Laporan Kompetensi SDM ' + (comp.tahun || ''), bodyHtml, 'landscape');
  }

  /**
   * ==========================================================================
   * 3. LAPORAN REKAPITULASI ABSENSI BULANAN PUSKESMAS (7 KOLOM)
   * ==========================================================================
   */
  function exportAbsensiCsv(rekap) {
    if (!rekap) return;
    const headers = [
      'No', 'Periode_Bulan', 'NIP_Username', 'Nama_Lengkap', 'Status_Kepegawaian', 'Klaster_Unit',
      'Hari_Kerja_Efektif', 'Masuk', 'Ijin', 'Sakit', 'Cuti', 'Alpa', 'Dinas_Luar_Pelatihan',
      'Absen_Lain', 'Keterangan_Lain', 'Persen_Kehadiran'
    ];
    const rows = (rekap.items || []).map(function (r, i) {
      return [
        i + 1, rekap.periode_bulan || r.periode_bulan, r.username_nip || '', r.nama_lengkap,
        r.status_kepegawaian, r.klaster_unit || '-', r.hari_kerja_efektif || 0,
        r.jml_masuk || 0, r.jml_ijin || 0, r.jml_sakit || 0, r.jml_cuti || 0,
        r.jml_alpa || 0, r.jml_dinas_luar || 0, r.jml_lain || 0,
        r.keterangan_lain || '', (r.persen_kehadiran || 0) + '%'
      ];
    });
    downloadCsvFile('Rekap_Absensi_Puskesmas_' + (rekap.periode_bulan || new Date().toISOString().slice(0, 7)) + '.csv', headers, rows);
  }

  function printAbsensiReport(rekap) {
    if (!rekap) return;
    const meta = getInstansiMeta();
    const todayStr = fmtDate(new Date().toISOString().slice(0, 10));
    const tot = rekap.puskesmas_totals || {};

    const grpRows = (rekap.by_kelompok || []).map(function (g) {
      return '<tr><td><strong>' + esc(g.kelompok) + '</strong></td><td class="tc">' + g.pegawai + '</td><td class="tc">' + g.masuk + '</td><td class="tc">' + g.ijin + '</td><td class="tc">' + g.sakit + '</td><td class="tc">' + g.cuti + '</td><td class="tc">' + g.alpa + '</td><td class="tc">' + g.dinas_luar + '</td><td class="tc">' + g.lain + '</td></tr>';
    }).join('');

    const itemRows = (rekap.items || []).map(function (r, i) {
      return '<tr>' +
        '<td class="tc">' + (i + 1) + '</td>' +
        '<td><strong>' + esc(r.nama_lengkap) + '</strong><br><small>' + esc(r.username_nip || '-') + '</small></td>' +
        '<td class="tc">' + esc(r.status_kepegawaian) + '</td>' +
        '<td>' + esc(r.klaster_unit || '-') + '</td>' +
        '<td class="tc fw">' + (r.jml_masuk || 0) + '</td>' +
        '<td class="tc">' + (r.jml_ijin || 0) + '</td>' +
        '<td class="tc">' + (r.jml_sakit || 0) + '</td>' +
        '<td class="tc">' + (r.jml_cuti || 0) + '</td>' +
        '<td class="tc">' + (r.jml_alpa || 0) + '</td>' +
        '<td class="tc">' + (r.jml_dinas_luar || 0) + '</td>' +
        '<td class="tc">' + (r.jml_lain || 0) + '</td>' +
        '<td class="tc fw">' + (r.persen_kehadiran || 0) + '%</td>' +
        '<td><small>' + esc(r.keterangan_lain || '') + '</small></td>' +
        '</tr>';
    }).join('');

    const bodyHtml = [
      buildKopHtml(meta),
      '<div class="doc-title">LAPORAN REKAPITULASI KEHADIRAN / ABSENSI PEGAWAI BULANAN</div>',
      '<div class="doc-sub">Periode Bulan: <strong>' + esc(rekap.periode_bulan || '-') + '</strong> • Total Pegawai: <strong>' + (tot.total_pegawai || 0) + '</strong> • Tingkat Kehadiran Efektif Puskesmas: <strong>' + (tot.persen_kehadiran_efektif || 0) + '%</strong></div>',
      '<div class="section-hdr">I. Ringkasan Rekapitulasi Tingkat Puskesmas per Kelompok Status</div>',
      '<table class="rpt"><thead><tr><th>Kelompok Pegawai</th><th>Jml Pegawai</th><th>Masuk</th><th>Ijin</th><th>Sakit</th><th>Cuti</th><th>Alpa</th><th>DL / Latih</th><th>Lain</th></tr></thead><tbody>',
      (grpRows || '<tr><td colspan="9" class="tc">Belum ada data.</td></tr>'),
      '<tr style="background:#f1f5f9;font-weight:700;"><td>TOTAL PUSKESMAS</td><td class="tc">' + (tot.total_pegawai || 0) + '</td><td class="tc">' + (tot.jml_masuk || 0) + '</td><td class="tc">' + (tot.jml_ijin || 0) + '</td><td class="tc">' + (tot.jml_sakit || 0) + '</td><td class="tc">' + (tot.jml_cuti || 0) + '</td><td class="tc">' + (tot.jml_alpa || 0) + '</td><td class="tc">' + (tot.jml_dinas_luar || 0) + '</td><td class="tc">' + (tot.jml_lain || 0) + '</td></tr>',
      '</tbody></table>',
      '<div class="section-hdr">II. Rincian Rekapitulasi Kehadiran Per Pegawai</div>',
      '<table class="rpt"><thead><tr><th style="width:28px;">No</th><th>Nama &amp; NIP</th><th>Status</th><th>Klaster / Unit</th><th>M</th><th>I</th><th>S</th><th>C</th><th>A</th><th>DL</th><th>Lain</th><th>% Hadir</th><th>Keterangan</th></tr></thead><tbody>',
      (itemRows || '<tr><td colspan="13" class="tc">Belum ada rincian absensi.</td></tr>'),
      '</tbody></table>',
      '<div style="font-size:8.8pt;margin-bottom:8px;"><em>Keterangan Singkatan: M = Masuk, I = Ijin, S = Sakit, C = Cuti, A = Alpa (Tanpa Keterangan), DL = Dinas Luar / Pelatihan.</em></div>',
      '<div class="ttd-grid">',
      '  <div class="ttd-box"><div>Verifikator Absensi / Kepegawaian</div><div class="ttd-space"></div><div class="ttd-name">..................................................</div><div>NIP. ........................................</div></div>',
      '  <div class="ttd-box"><div>' + esc(meta.kota) + ', ' + todayStr + '</div><div>Kepala ' + esc(meta.nama) + '</div><div class="ttd-space"></div><div class="ttd-name">' + esc(meta.kapusNama) + '</div><div>NIP. ' + esc(meta.kapusNip) + '</div></div>',
      '</div>'
    ].join('');

    openPrintWindow('Laporan Absensi Bulanan ' + (rekap.periode_bulan || ''), bodyHtml, 'landscape');
  }

  /**
   * ==========================================================================
   * 4. BERITA ACARA SERAH TERIMA (BAST) ASET DINAS PEGAWAI & CSV ASET
   * ==========================================================================
   */
  function exportAsetCsv(items) {
    const headers = [
      'Aset_ID', 'Kategori_Aset', 'Nama_Aset', 'Merk_Tipe', 'No_Seri_IMEI',
      'Kode_Barang_NUP', 'Tahun_Perolehan', 'Nomor_Polisi', 'Nomor_STNK',
      'Tgl_Pajak_Tahunan', 'Tgl_STNK_5Tahunan', 'Pemegang', 'Klaster_Unit',
      'Tgl_Serah_Terima', 'Kondisi', 'Status', 'Catatan'
    ];
    const rows = (items || []).map(function (a) {
      return [
        a.aset_id, a.kategori_aset, a.nama_aset, a.merk_tipe || '-', a.nomor_seri_imei || '-',
        a.kode_barang_nup || '-', a.tahun_perolehan || '-', a.nomor_polisi || '-', a.nomor_stnk || '-',
        a.tgl_pajak_tahunan || '-', a.tgl_stnk_5tahunan || '-', a.nama_pemegang, a.klaster_unit || '-',
        a.tgl_serah_terima || '-', a.kondisi_aset, a.status_aset, a.catatan || ''
      ];
    });
    downloadCsvFile('Pengendalian_Aset_Pegawai_' + new Date().toISOString().slice(0, 10) + '.csv', headers, rows);
  }

  function printBastAset(a) {
    if (!a) return;
    const meta = getInstansiMeta();
    const tglSt = fmtDate(a.tgl_serah_terima || new Date().toISOString().slice(0, 10));
    const isKendaraan = Boolean(a.nomor_polisi || a.nomor_stnk || /kendaraan/i.test(a.kategori_aset || ''));

    const bodyHtml = [
      buildKopHtml(meta),
      '<div class="doc-title">BERITA ACARA SERAH TERIMA PENGGUNAAN BARANG MILIK DAERAH (BMD)</div>',
      '<div class="doc-sub">Nomor Register Aset: <strong>' + esc(a.aset_id || '-') + '</strong></div>',
      '<p class="p-justify">Pada hari ini, tanggal <strong>' + tglSt + '</strong>, bertempat di <strong>' + esc(meta.nama) + '</strong>, kami yang bertanda tangan di bawah ini:</p>',
      '<table class="meta-tbl">',
      '  <tr><td style="width:28px;">1.</td><td style="width:170px;">Nama / Jabatan</td><td>: Pengurus Barang / Kepala Sub Bagian Tata Usaha ' + esc(meta.nama) + ' (selanjutnya disebut <strong>PIHAK PERTAMA</strong>)</td></tr>',
      '  <tr><td>2.</td><td>Nama Pemegang</td><td>: <strong>' + esc(a.nama_pemegang || '-') + '</strong></td></tr>',
      '  <tr><td></td><td>Unit / Klaster</td><td>: ' + esc(a.klaster_unit || '-') + ' (selanjutnya disebut <strong>PIHAK KEDUA</strong>)</td></tr>',
      '</table>',
      '<p class="p-justify">PIHAK PERTAMA menyerahkan kepada PIHAK KEDUA barang inventaris/aset dinas untuk dipergunakan dalam menunjang pelaksanaan tugas kedinasan dengan rincian sebagai berikut:</p>',
      '<table class="rpt"><tbody>',
      '  <tr><th style="width:32%;text-align:left;">Kategori Aset</th><td>' + esc(a.kategori_aset || '-') + '</td></tr>',
      '  <tr><th style="text-align:left;">Nama Barang &amp; Merk/Tipe</th><td><strong>' + esc(a.nama_aset || '-') + '</strong> (' + esc(a.merk_tipe || '-') + ')</td></tr>',
      '  <tr><th style="text-align:left;">Kode Barang / NUP / Tahun</th><td>' + esc(a.kode_barang_nup || '-') + ' / Tahun ' + esc(a.tahun_perolehan || '-') + '</td></tr>',
      '  <tr><th style="text-align:left;">Nomor Seri / IMEI / Rangka</th><td><code>' + esc(a.nomor_seri_imei || '-') + '</code></td></tr>',
      (isKendaraan ? '  <tr><th style="text-align:left;">Nomor Polisi / Nomor STNK</th><td><strong>' + esc(a.nomor_polisi || '-') + '</strong> / STNK: ' + esc(a.nomor_stnk || '-') + '</td></tr>' : ''),
      (isKendaraan ? '  <tr><th style="text-align:left;">Masa Berlaku Pajak / STNK 5 Th</th><td>Pajak Tahunan: ' + fmtDate(a.tgl_pajak_tahunan) + ' | STNK 5 Th: ' + fmtDate(a.tgl_stnk_5tahunan) + '</td></tr>' : ''),
      '  <tr><th style="text-align:left;">Kondisi Saat Penyerahan</th><td><strong>' + esc(a.kondisi_aset || 'BAIK') + '</strong> (Status: ' + esc(a.status_aset || 'DIPAKAI') + ')</td></tr>',
      '  <tr><th style="text-align:left;">Catatan Tambahan</th><td>' + esc(a.catatan || '-') + '</td></tr>',
      '</tbody></table>',
      '<p class="p-justify"><strong>Kewajiban PIHAK KEDUA:</strong></p>',
      '<ol style="margin-top:0;padding-left:20px;">',
      '  <li>Menggunakan dan memelihara aset dinas tersebut dengan penuh tanggung jawab semata-mata untuk kepentingan dinas.</li>',
      '  <li>Tidak memindahtangankan, meminjamkan kepada pihak luar, atau mengubah bentuk/spesifikasi barang tanpa persetujuan tertulis Kepala Puskesmas.</li>',
      '  <li>Wajib mengembalikan barang tersebut kepada PIHAK PERTAMA dalam kondisi terawat apabila PIHAK KEDUA mengalami mutasi, alih tugas, pensiun, atau berhenti bekerja (syarat wajib <em>Asset Clearance</em>).</li>',
      '</ol>',
      '<p class="p-justify">Demikian Berita Acara Serah Terima ini dibuat untuk dipergunakan sebagaimana mestinya.</p>',
      '<div class="ttd-grid">',
      '  <div class="ttd-box"><div>PIHAK KEDUA (Penerima),</div><div class="ttd-space"></div><div class="ttd-name">' + esc(a.nama_pemegang || '............................') + '</div><div>Pemegang Aset Dinas</div></div>',
      '  <div class="ttd-box"><div>' + esc(meta.kota) + ', ' + tglSt + '</div><div>PIHAK PERTAMA (Yang Menyerahkan),</div><div class="ttd-space"></div><div class="ttd-name">..................................................</div><div>Pengurus Barang / KTU</div></div>',
      '</div>',
      '<div style="text-align:center;margin-top:20px;page-break-inside:avoid;">',
      '  <div>Mengetahui,</div><div>Kepala ' + esc(meta.nama) + '</div><div class="ttd-space"></div>',
      '  <div class="ttd-name">' + esc(meta.kapusNama) + '</div><div>NIP. ' + esc(meta.kapusNip) + '</div>',
      '</div>'
    ].join('');

    openPrintWindow('BAST Aset ' + (a.nama_aset || ''), bodyHtml, 'portrait');
  }

  /**
   * ==========================================================================
   * 5. BERITA ACARA ALIH MEDIA ARSIP (ANRI) + LAMPIRAN & CSV BRANKAS STATIS
   * ==========================================================================
   */
  function exportVaultCsv(docs) {
    const headers = [
      'Vault_ID', 'Kategori_Statis', 'Nomor_Dokumen', 'Judul_Dokumen', 'Instansi_Penerbit',
      'Tahun', 'Tanggal_Terbit', 'Berlaku_SD', 'Permanen', 'Status_File',
      'Tingkat_Akses', 'Status_Alih_Media', 'Nomor_BA_Alih_Media', 'Lokasi_Fisik_Asli'
    ];
    const rows = (docs || []).map(function (d) {
      return [
        d.vault_doc_id, d.kategori_statis, d.nomor_dokumen || '-', d.judul_dokumen,
        d.instansi_penerbit || '-', d.tahun_dokumen || '-', d.tanggal_terbit || '-',
        d.tanggal_berlaku_sd || '-', d.berlaku_seumur_hidup || 'TIDAK', d.status_file || 'AKTIF',
        d.tingkat_akses || 'INTERNAL_ADMIN', d.status_alih_media || '-',
        d.nomor_ba_alih_media || '-', d.lokasi_fisik_asli || '-'
      ];
    });
    downloadCsvFile('Brankas_Dokumen_Statis_' + new Date().toISOString().slice(0, 10) + '.csv', headers, rows);
  }

  function printBeritaAcaraAlihMedia(batch) {
    if (!batch) return;
    const meta = getInstansiMeta();
    const tglBa = fmtDate(batch.tanggal_ba || new Date().toISOString().slice(0, 10));
    const items = batch.items || [];

    const lampiranRows = items.length > 0 ? items.map(function (it, i) {
      return '<tr>' +
        '<td class="tc">' + (i + 1) + '</td>' +
        '<td>' + esc(it.sumber_pilar || '-') + '<br><small>' + esc(it.source_doc_id || '') + '</small></td>' +
        '<td><strong>' + esc(it.judul_berkas || it.judul_dokumen || '-') + '</strong><br><small>No: ' + esc(it.nomor_dokumen || '-') + '</small></td>' +
        '<td>' + esc(it.pemilik_atau_unit || it.kategori || '-') + '</td>' +
        '<td>' + esc(it.media_asli || 'Kertas Asli') + ' → PDF Digital</td>' +
        '<td class="tc">' + esc(it.kondisi_fisik_asli || 'Baik') + '</td>' +
        '<td>' + esc(it.lokasi_fisik_asli || '-') + '</td>' +
        '</tr>';
    }).join('') : '<tr><td colspan="7" class="tc">Daftar rincian berkas tersimpan pada indeks Batch ' + esc(batch.ba_id) + '.</td></tr>';

    const bodyHtml = [
      buildKopHtml(meta),
      '<div class="doc-title">BERITA ACARA ALIH MEDIA ARSIP</div>',
      '<div class="doc-sub">Nomor: <strong>' + esc(batch.nomor_ba || '-') + '</strong></div>',
      '<p class="p-justify">Pada hari ini, tanggal <strong>' + tglBa + '</strong>, bertempat di <strong>' + esc(meta.nama) + '</strong>, telah dilaksanakan kegiatan alih media arsip dari media kertas (<em>hardcopy</em>) ke dalam bentuk dokumen elektronik berformat PDF sesuai kaidah kearsipan Arsip Nasional Republik Indonesia (ANRI), dengan rincian pelaksanaan sebagai berikut:</p>',
      '<table class="meta-tbl">',
      '  <tr><td style="width:190px;">Kode Batch Sistem</td><td>: <code>' + esc(batch.ba_id || '-') + '</code></td></tr>',
      '  <tr><td>Pelaksana Alih Media</td><td>: <strong>' + esc(batch.pelaksana || '-') + '</strong></td></tr>',
      '  <tr><td>Pejabat Mengetahui</td><td>: <strong>' + esc(batch.pejabat_mengetahui || '-') + '</strong></td></tr>',
      '  <tr><td>Perangkat / Metode Scan</td><td>: ' + esc(batch.perangkat_scan || 'Scanner PDF 300 DPI') + '</td></tr>',
      '  <tr><td>Jumlah Berkas Dialihmedia</td><td>: <strong>' + (batch.jumlah_berkas || items.length) + ' berkas</strong> (terlampir)</td></tr>',
      '  <tr><td>Dasar / Keterangan</td><td>: ' + esc(batch.keterangan || '-') + '</td></tr>',
      '</table>',
      '<p class="p-justify">Seluruh arsip elektronik hasil alih media tersebut telah diperiksa kesesuaian isi, kelengkapan halaman, serta keterbacaannya dengan arsip fisik asli, dan telah diunggah serta dikunci pada sistem kearsipan elektronik <strong>' + esc(meta.nama) + '</strong>. Arsip fisik asli tetap disimpan dan dipelihara pada lokasi simpan masing-masing sesuai jadwal retensi arsip.</p>',
      '<p class="p-justify">Demikian Berita Acara Alih Media Arsip ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagai bukti autentikasi dan legalitas alih media arsip.</p>',
      '<div class="ttd-grid">',
      '  <div class="ttd-box"><div>Pelaksana Alih Media,</div><div class="ttd-space"></div><div class="ttd-name">' + esc(batch.pelaksana || '............................') + '</div><div>Pengelola Arsip / Brankas</div></div>',
      '  <div class="ttd-box"><div>' + esc(meta.kota) + ', ' + tglBa + '</div><div>Mengetahui,</div><div>' + esc(batch.pejabat_mengetahui || ('Kepala ' + meta.nama)) + '</div><div class="ttd-space"></div><div class="ttd-name">' + esc(meta.kapusNama) + '</div><div>NIP. ' + esc(meta.kapusNip) + '</div></div>',
      '</div>',

      '<div class="page-break"></div>',
      buildKopHtml(meta),
      '<div class="doc-title">LAMPIRAN DAFTAR ARSIP ALIH MEDIA</div>',
      '<div class="doc-sub">Lampiran Berita Acara Nomor: <strong>' + esc(batch.nomor_ba || '-') + '</strong> • Tanggal: ' + tglBa + '</div>',
      '<table class="rpt"><thead><tr>',
      '<th style="width:28px;">No</th><th>Pilar / ID</th><th>Judul &amp; Nomor Dokumen</th><th>Unit / Pemilik</th><th>Media Alih</th><th>Kondisi Fisik</th><th>Lokasi Simpan Fisik</th>',
      '</tr></thead><tbody>' + lampiranRows + '</tbody></table>'
    ].join('');

    openPrintWindow('BA Alih Media ' + (batch.nomor_ba || batch.ba_id), bodyHtml, 'portrait');
  }

  JDIH.ExportV4 = {
    exportDukCsv: exportDukCsv,
    printDukReport: printDukReport,
    exportCompetencyCsv: exportCompetencyCsv,
    printCompetencyReport: printCompetencyReport,
    exportAbsensiCsv: exportAbsensiCsv,
    printAbsensiReport: printAbsensiReport,
    exportAsetCsv: exportAsetCsv,
    printBastAset: printBastAset,
    exportVaultCsv: exportVaultCsv,
    printBeritaAcaraAlihMedia: printBeritaAcaraAlihMedia
  };
})(window);
