/**
 * ============================================================================
 * FILE: js/export-did.js (Versi Utuh v3.0)
 * 1. Ekspor & Cetak Daftar Induk Dokumen (DID) dengan Label Dinamis Bidang/Klaster
 * 2. Cetak Massal Stiker QR Code (Lembar A4 — 12 atau 16 Stiker per Halaman)
 * 3. Cetak Berita Acara Penarikan / Pemusnahan Dokumen Tidak Berlaku
 * 4. Ekspor CSV & Cetak Bukti Distribusi / Matriks Kepatuhan Wajib Baca
 * 5. Ekspor CSV & Cetak Laporan Gap Analysis Akreditasi untuk Bahan RTM
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  function getOrgMetaSafe() {
    if (JDIH.API && typeof JDIH.API.getOrgMeta === 'function') {
      return JDIH.API.getOrgMeta();
    }
    return { label1: 'Klaster', label2: 'Sub Unit / Program', nama_struktur: 'Struktur Organisasi' };
  }

  function ensurePrintRoot() {
    let printRoot = document.getElementById('printAreaRoot');
    if (!printRoot) {
      printRoot = document.createElement('div');
      printRoot.id = 'printAreaRoot';
      document.body.appendChild(printRoot);
    }
    return printRoot;
  }

  function csvEscape(val) {
    const s = String(val === null || val === undefined ? '' : val).replace(/"/g, '""');
    return '"' + s + '"';
  }

  function downloadCsvBlob(lines, fileName) {
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
  }

  function waitImagesInContainer(container, maxWaitMs) {
    const imgs = Array.from(container.querySelectorAll('img'));
    if (imgs.length === 0) return Promise.resolve();
    return new Promise(function (resolve) {
      let done = false;
      const finish = function () {
        if (done) return;
        done = true;
        resolve();
      };
      const timer = setTimeout(finish, maxWaitMs || 4500);
      let loaded = 0;
      const onOne = function () {
        loaded++;
        if (loaded >= imgs.length) {
          clearTimeout(timer);
          finish();
        }
      };
      imgs.forEach(function (img) {
        if (img.complete) onOne();
        else {
          img.addEventListener('load', onOne, { once: true });
          img.addEventListener('error', onOne, { once: true });
        }
      });
    });
  }

  /* ==========================================================================
   * 1. DAFTAR INDUK DOKUMEN (DID) — CSV & CETAK LANSKAP
   * ========================================================================== */
  function filterDocsForDID(docs, opts) {
    const o = opts || {};
    return (docs || []).filter(function (d) {
      if (String(d.status_berkas).toUpperCase() === 'DIHAPUS') return false;
      if (o.klaster && o.klaster !== 'ALL' && d.klaster !== o.klaster) return false;
      if (o.subUnit && o.subUnit !== 'ALL' && String(d.sub_unit_program || '').trim() !== o.subUnit) return false;
      if (o.status && o.status !== 'ALL' && String(d.status_berkas).toUpperCase() !== o.status) return false;
      if (o.akreditasiOnly && String(d.is_akreditasi).toUpperCase() !== 'YA') return false;
      return true;
    }).sort(function (a, b) {
      return String(a.klaster).localeCompare(String(b.klaster)) ||
             String(a.sub_unit_program || '').localeCompare(String(b.sub_unit_program || '')) ||
             String(a.jenis_dokumen).localeCompare(String(b.jenis_dokumen)) ||
             String(a.nomor_dokumen).localeCompare(String(b.nomor_dokumen));
    });
  }

  function exportCsv(docs, opts) {
    const rows = filterDocsForDID(docs, opts);
    if (rows.length === 0) {
      JDIH.Utils.showToast('Tidak ada dokumen untuk diekspor sesuai filter.', 'warning');
      return;
    }

    const orgMeta = getOrgMetaSafe();
    const headers = [
      'No', 'Nomor Dokumen', 'Judul Dokumen', 'Jenis Dokumen', 'Revisi',
      orgMeta.label1, orgMeta.label2, 'Klasifikasi', 'Status',
      'Tanggal Terbit', 'Tanggal Efektif', 'Tanggal Kadaluarsa',
      'Akreditasi', 'Kode Instrumen', 'Jenis Bukti', 'Lokasi Simpan', 'Format Tersedia'
    ];

    const lines = [headers.map(csvEscape).join(',')];
    rows.forEach(function (d, idx) {
      const fmts = [
        d.has_csv ? 'CSV' : '',
        d.has_pdf_draft ? 'PDF-Draf' : '',
        d.has_pdf_sah ? 'PDF-Sah' : ''
      ].filter(Boolean).join('+');

      lines.push([
        idx + 1, d.nomor_dokumen, d.judul_dokumen, d.jenis_dokumen, 'Rev.' + d.nomor_revisi,
        d.klaster, d.sub_unit_program, d.klasifikasi_keamanan, d.status_berkas,
        d.tanggal_terbit, d.tanggal_efektif, d.tanggal_kadaluarsa,
        d.is_akreditasi, d.kode_akreditasi, d.jenis_bukti_akreditasi,
        d.lokasi_simpan_fisik || 'Google Drive', fmts
      ].map(csvEscape).join(','));
    });

    downloadCsvBlob(lines, 'Daftar_Induk_Dokumen_' + (JDIH.State.activeYear || '') + '.csv');
    JDIH.Utils.showToast('Berhasil mengekspor ' + rows.length + ' dokumen ke CSV.', 'success');
  }

  function printDID(docs, opts) {
    const U = JDIH.Utils;
    const rows = filterDocsForDID(docs, opts);
    if (rows.length === 0) {
      U.showToast('Tidak ada dokumen untuk dicetak sesuai filter.', 'warning');
      return;
    }

    const printRoot = ensurePrintRoot();
    const orgMeta = getOrgMetaSafe();
    const tahun = JDIH.State.activeYear || new Date().getFullYear();
    let scopeLabel = (opts && opts.klaster && opts.klaster !== 'ALL')
      ? opts.klaster
      : ('Seluruh ' + orgMeta.label1);
    if (opts && opts.subUnit && opts.subUnit !== 'ALL') {
      scopeLabel += ' › ' + opts.subUnit;
    }

    const user = JDIH.Auth.getUser();
    const tglCetak = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });

    const bodyRows = rows.map(function (d, i) {
      return [
        '<tr>',
        '  <td style="text-align:center;">' + (i + 1) + '</td>',
        '  <td>' + U.escapeHtml(d.nomor_dokumen || '-') + '</td>',
        '  <td><strong>' + U.escapeHtml(d.judul_dokumen) + '</strong></td>',
        '  <td>' + U.escapeHtml(d.jenis_dokumen) + '</td>',
        '  <td style="text-align:center;">' + U.escapeHtml(d.nomor_revisi) + '</td>',
        '  <td>' + U.escapeHtml(d.klaster) + (d.sub_unit_program ? '<br><small>' + U.escapeHtml(d.sub_unit_program) + '</small>' : '') + '</td>',
        '  <td style="text-align:center;">' + U.escapeHtml(d.klasifikasi_keamanan) + '</td>',
        '  <td style="text-align:center;">' + U.escapeHtml(d.status_berkas) + '</td>',
        '  <td style="text-align:center;">' + U.formatDateID(d.tanggal_terbit) + '</td>',
        '  <td style="text-align:center;">' + U.formatDateID(d.tanggal_kadaluarsa) + '</td>',
        '  <td>' + U.escapeHtml(d.kode_akreditasi || '-') + '</td>',
        '</tr>'
      ].join('');
    }).join('');

    printRoot.innerHTML = [
      '<style>@page { size: landscape; margin: 12mm; }</style>',
      '<div style="font-family:Arial,sans-serif;color:#000;">',
      '  <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:12px;">',
      '    <div style="font-size:12pt;font-weight:bold;">' + U.escapeHtml(JDIH.CONFIG.INSTANSI_PEMDA).toUpperCase() + '</div>',
      '    <div style="font-size:14pt;font-weight:bold;">' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA).toUpperCase() + '</div>',
      '    <div style="font-size:11pt;font-weight:bold;margin-top:4px;">DAFTAR INDUK DOKUMEN (DID) — TAHUN ' + tahun + '</div>',
      '    <div style="font-size:9pt;">Lingkup: ' + U.escapeHtml(scopeLabel) + ' | Total: ' + rows.length + ' Dokumen | Dicetak: ' + tglCetak + '</div>',
      '  </div>',
      '  <table class="did-print-table">',
      '    <thead>',
      '      <tr>',
      '        <th style="width:28px;">No</th><th>Nomor Dokumen</th><th>Judul Dokumen</th><th>Jenis</th>',
      '        <th>Rev</th><th>' + U.escapeHtml(orgMeta.label1) + ' / ' + U.escapeHtml(orgMeta.label2) + '</th><th>Klasifikasi</th><th>Status</th>',
      '        <th>Terbit</th><th>Kadaluarsa</th><th>Kode EP</th>',
      '      </tr>',
      '    </thead>',
      '    <tbody>' + bodyRows + '</tbody>',
      '  </table>',
      '  <div style="margin-top:24px;display:flex;justify-content:space-between;font-size:10pt;">',
      '    <div>Mengetahui,<br>Kepala ' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA) + '<br><br><br><br>(...................................................)</div>',
      '    <div>Penanggung Jawab Pengendalian Dokumen<br>Dicetak oleh: ' + U.escapeHtml(user ? user.nama_lengkap : 'Admin') + '<br><br><br><br>(...................................................)</div>',
      '  </div>',
      '</div>'
    ].join('');

    setTimeout(function () { window.print(); }, 220);
  }

  /* ==========================================================================
   * 2. CETAK STIKER QR CODE MASSAL (LEMBAR A4 — 12 / 16 STIKER PER HALAMAN)
   * ========================================================================== */
  async function printQrStickerSheet(docs, opts) {
    const U = JDIH.Utils;
    const list = Array.isArray(docs) ? docs : [];
    if (list.length === 0) {
      U.showToast('Pilih minimal satu dokumen untuk mencetak Stiker QR.', 'warning');
      return;
    }

    const o = opts || {};
    const cols = Number(o.cols) === 4 ? 4 : 3;
    const tahun = JDIH.State.activeYear || new Date().getFullYear();
    const printRoot = ensurePrintRoot();

    U.setLoading(true, 'Menyiapkan ' + list.length + ' Stiker QR Code untuk cetak A4...');

    const cardsHtml = list.map(function (d) {
      const verifyUrl = U.buildVerifyUrl(tahun, d.doc_id);
      const qrSrc = U.buildQrImageUrl(verifyUrl);
      const epStr = (o.includeEp !== false && d.is_akreditasi === 'YA' && d.kode_akreditasi)
        ? ' • EP: ' + d.kode_akreditasi
        : '';
      return [
        '<div class="qr-sticker-card">',
        '  <div class="qr-sticker-inst">' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA) + '</div>',
        '  <img class="qr-sticker-img" src="' + U.escapeHtml(qrSrc) + '" alt="QR">',
        '  <div class="qr-sticker-num">' + U.escapeHtml(d.nomor_dokumen || d.doc_id) + '</div>',
        '  <div class="qr-sticker-title">' + U.escapeHtml(d.judul_dokumen) + '</div>',
        '  <div class="qr-sticker-meta">Rev.' + U.escapeHtml(d.nomor_revisi || '00') + ' | Th.' + tahun + U.escapeHtml(epStr) + '<br><em>Pindai untuk cek status berlaku</em></div>',
        '</div>'
      ].join('');
    }).join('');

    printRoot.innerHTML = [
      '<style>@page { size: A4 portrait; margin: 10mm; }</style>',
      '<div class="qr-sticker-sheet">',
      '  <div class="qr-sticker-header">',
      '    <div style="font-size:11pt;font-weight:700;">LEMBAR STIKER QR VERIFIKASI DOKUMEN TERKENDALI — ' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA).toUpperCase() + '</div>',
      '    <div style="font-size:8.5pt;">Tahun ' + tahun + ' | Total ' + list.length + ' Stiker (' + (cols === 4 ? '16' : '12') + ' kotak/halaman A4) — Gunting mengikuti garis putus-putus</div>',
      '  </div>',
      '  <div class="qr-sticker-grid cols-' + cols + '">' + cardsHtml + '</div>',
      '</div>'
    ].join('');

    await waitImagesInContainer(printRoot, 5500);
    U.setLoading(false);
    setTimeout(function () { window.print(); }, 200);
  }

  /* ==========================================================================
   * 3. CETAK BERITA ACARA PENARIKAN / PEMUSNAHAN DOKUMEN TIDAK BERLAKU
   * ========================================================================== */
  function printBeritaAcara(docs, opts) {
    const U = JDIH.Utils;
    const list = Array.isArray(docs) ? docs : [];
    if (list.length === 0) {
      U.showToast('Pilih minimal satu dokumen Inaktif/Kadaluarsa/Dihapus untuk Berita Acara.', 'warning');
      return;
    }

    const o = opts || {};
    const orgMeta = getOrgMetaSafe();
    const jenis = String(o.jenisBA || 'PENARIKAN').toUpperCase();
    const judulBA = jenis === 'PEMUSNAHAN'
      ? 'BERITA ACARA PEMUSNAHAN DOKUMEN TIDAK BERLAKU'
      : 'BERITA ACARA PENARIKAN DOKUMEN TIDAK BERLAKU';
    const kataTindakan = jenis === 'PEMUSNAHAN' ? 'pemusnahan' : 'penarikan dari unit pelayanan';

    const tglStr = o.tanggalBA || new Date().toISOString().slice(0, 10);
    const tglObj = new Date(tglStr + 'T00:00:00');
    const hariNama = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][tglObj.getDay()] || '';
    const tglPanjang = tglObj.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const user = JDIH.Auth.getUser();

    const rowsHtml = list.map(function (d, i) {
      return [
        '<tr>',
        '  <td style="text-align:center;">' + (i + 1) + '</td>',
        '  <td>' + U.escapeHtml(d.nomor_dokumen || '-') + '</td>',
        '  <td><strong>' + U.escapeHtml(d.judul_dokumen) + '</strong><br><small>' + U.escapeHtml(d.jenis_dokumen) + '</small></td>',
        '  <td style="text-align:center;">' + U.escapeHtml(d.nomor_revisi || '00') + '</td>',
        '  <td>' + U.escapeHtml(d.klaster) + (d.sub_unit_program ? '<br><small>' + U.escapeHtml(d.sub_unit_program) + '</small>' : '') + '</td>',
        '  <td style="text-align:center;">' + U.escapeHtml(d.status_berkas) + '</td>',
        '  <td style="text-align:center;">' + U.formatDateID(d.tanggal_kadaluarsa || d.updated_at) + '</td>',
        '  <td>' + U.escapeHtml(d.keterangan_perubahan || 'Sudah tidak berlaku / digantikan versi baru') + '</td>',
        '</tr>'
      ].join('');
    }).join('');

    const printRoot = ensurePrintRoot();
    printRoot.innerHTML = [
      '<style>@page { size: A4 portrait; margin: 16mm 14mm; }</style>',
      '<div class="ba-print-wrap">',
      '  <div class="ba-kop">',
      '    <div style="font-size:11.5pt;font-weight:700;">' + U.escapeHtml(JDIH.CONFIG.INSTANSI_PEMDA).toUpperCase() + '</div>',
      '    <div style="font-size:14pt;font-weight:700;">' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA).toUpperCase() + '</div>',
      '    <div style="font-size:9pt;">SISTEM PENGENDALIAN DOKUMEN &amp; JDIH PUSKESMAS</div>',
      '  </div>',
      '  <div class="ba-title">' + judulBA + '</div>',
      '  <div class="ba-nomor">Nomor: ' + U.escapeHtml(o.nomorBA || '.... / BA-DOK / PKM / ' + (JDIH.State.activeYear || '')) + '</div>',
      '  <p class="ba-paragraph">Pada hari ini <strong>' + hariNama + '</strong> tanggal <strong>' + tglPanjang + '</strong>, bertempat di <strong>' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA) + '</strong>, kami yang bertanda tangan di bawah ini telah melaksanakan kegiatan <strong>' + kataTindakan + '</strong> terhadap dokumen terkendali yang telah berstatus Inaktif / Kadaluarsa / Tidak Berlaku sebagai berikut:</p>',
      (o.dasar ? '<p class="ba-paragraph"><strong>Dasar Pelaksanaan:</strong> ' + U.escapeHtml(o.dasar) + '</p>' : ''),
      '  <table class="ba-table">',
      '    <thead>',
      '      <tr>',
      '        <th style="width:28px;">No</th><th>Nomor Dokumen</th><th>Judul &amp; Jenis Dokumen</th>',
      '        <th>Rev</th><th>' + U.escapeHtml(orgMeta.label1) + '</th><th>Status</th><th>Tgl Batas/Tarik</th><th>Alasan / Keterangan</th>',
      '      </tr>',
      '    </thead>',
      '    <tbody>' + rowsHtml + '</tbody>',
      '  </table>',
      '  <p class="ba-paragraph">Jumlah keseluruhan dokumen yang dilakukan ' + kataTindakan + ' adalah sebanyak <strong>' + list.length + ' (' + list.length + ') dokumen</strong>. Salinan digital arsip tetap diamankan di ruang penyimpanan terkendali dengan tanda pengenal (watermark) <em>Tidak Berlaku / Hanya Arsip</em> guna keperluan telusur historis.</p>',
      '  <p class="ba-paragraph">Demikian Berita Acara ini dibuat dengan sebenar-benarnya untuk dipergunakan sebagaimana mestinya dalam rangka tertib pengendalian dokumen dan akreditasi Puskesmas.</p>',
      '  <div class="ba-sign-grid">',
      '    <div>Mengetahui,<br>Kepala ' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA) + '<br><br><br><br><strong>' + U.escapeHtml(o.kepalaNama || '(.........................................)') + '</strong></div>',
      '    <div>Saksi / Tim Mutu,<br>Unit Terkait<br><br><br><br><strong>' + U.escapeHtml(o.saksiNama || '(.........................................)') + '</strong></div>',
      '    <div>Pelaksana,<br>PJ Pengendalian Dokumen<br><br><br><br><strong>' + U.escapeHtml(o.pjNama || (user ? user.nama_lengkap : '(.........................................)')) + '</strong></div>',
      '  </div>',
      '</div>'
    ].join('');

    setTimeout(function () { window.print(); }, 220);
  }

  /* ==========================================================================
   * 4. MATRIKS KEPATUHAN WAJIB BACA — CSV & CETAK BUKTI SOSIALISASI
   * ========================================================================== */
  function exportReadComplianceCsv(matrixData) {
    if (!matrixData || !Array.isArray(matrixData.documents) || matrixData.documents.length === 0) {
      JDIH.Utils.showToast('Tidak ada data matriks kepatuhan baca untuk diekspor.', 'warning');
      return;
    }

    const orgMeta = getOrgMetaSafe();
    const headers = [
      'No', 'Nomor Dokumen', 'Judul Dokumen', 'Revisi', orgMeta.label1, orgMeta.label2,
      'Wajib Baca', 'Pegawai Target', 'Sudah Konfirmasi', 'Belum Konfirmasi', 'Persentase (%)',
      'Daftar Sudah Membaca', 'Daftar Belum Membaca'
    ];
    const lines = [headers.map(csvEscape).join(',')];

    matrixData.documents.forEach(function (d, idx) {
      const sudahStr = (d.readers || []).map(function (r) { return r.nama_lengkap; }).join('; ');
      const belumStr = (d.unread_users || []).map(function (u) { return u.nama_lengkap; }).join('; ');
      lines.push([
        idx + 1, d.nomor_dokumen || '-', d.judul_dokumen, 'Rev.' + d.nomor_revisi,
        d.klaster, d.sub_unit_program, d.wajib_konfirmasi_baca,
        d.target_count, d.read_count, d.unread_count, d.percent + '%',
        sudahStr, belumStr
      ].map(csvEscape).join(','));
    });

    downloadCsvBlob(lines, 'Matriks_Kepatuhan_Baca_' + (matrixData.tahun || '') + '.csv');
    JDIH.Utils.showToast('Matriks Kepatuhan Baca berhasil diekspor ke CSV.', 'success');
  }

  function printReadComplianceReport(matrixData) {
    const U = JDIH.Utils;
    if (!matrixData || !Array.isArray(matrixData.documents) || matrixData.documents.length === 0) {
      U.showToast('Tidak ada data matriks kepatuhan baca untuk dicetak.', 'warning');
      return;
    }

    const orgMeta = getOrgMetaSafe();
    const tglCetak = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const user = JDIH.Auth.getUser();

    const rowsHtml = matrixData.documents.map(function (d, i) {
      const readersNames = (d.readers || []).map(function (r) {
        return U.escapeHtml(r.nama_lengkap) + ' <small>(' + U.formatDateID(r.dibaca_pada) + ')</small>';
      }).join(', ') || '<em>Belum ada</em>';

      const unreadNames = (d.unread_users || []).slice(0, 12).map(function (u) {
        return U.escapeHtml(u.nama_lengkap);
      }).join(', ') + ((d.unread_users || []).length > 12 ? ', ... (+' + (d.unread_users.length - 12) + ' lainnya)' : '');

      return [
        '<tr>',
        '  <td style="text-align:center;">' + (i + 1) + '</td>',
        '  <td>' + U.escapeHtml(d.nomor_dokumen || '-') + '<br><small>Rev.' + U.escapeHtml(d.nomor_revisi) + '</small></td>',
        '  <td><strong>' + U.escapeHtml(d.judul_dokumen) + '</strong><br><small>' + U.escapeHtml(d.klaster) + '</small></td>',
        '  <td style="text-align:center;"><strong>' + d.read_count + '/' + d.target_count + '</strong><br>(' + d.percent + '%)</td>',
        '  <td style="font-size:8pt;">' + readersNames + '</td>',
        '  <td style="font-size:8pt;">' + (unreadNames || '<em>Lengkap 100%</em>') + '</td>',
        '</tr>'
      ].join('');
    }).join('');

    const printRoot = ensurePrintRoot();
    printRoot.innerHTML = [
      '<style>@page { size: landscape; margin: 12mm; }</style>',
      '<div style="font-family:Arial,sans-serif;color:#000;">',
      '  <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:12px;">',
      '    <div style="font-size:11.5pt;font-weight:bold;">' + U.escapeHtml(JDIH.CONFIG.INSTANSI_PEMDA).toUpperCase() + '</div>',
      '    <div style="font-size:14pt;font-weight:bold;">' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA).toUpperCase() + '</div>',
      '    <div style="font-size:11pt;font-weight:bold;margin-top:4px;">REKAPITULASI BUKTI DISTRIBUSI &amp; KEPATUHAN BACA DOKUMEN — TAHUN ' + matrixData.tahun + '</div>',
      '    <div style="font-size:9pt;">Dokumen Target: ' + matrixData.total_target_docs + ' | Pegawai Aktif: ' + matrixData.total_active_users + ' | Kepatuhan Global: ' + matrixData.overall_rate_pct + '% | Dicetak: ' + tglCetak + '</div>',
      '  </div>',
      '  <table class="gap-print-table">',
      '    <thead>',
      '      <tr><th style="width:28px;">No</th><th>Nomor &amp; Rev</th><th>Judul &amp; ' + U.escapeHtml(orgMeta.label1) + '</th><th style="width:76px;">Capaian</th><th>Pegawai Sudah Konfirmasi Baca</th><th>Pegawai Belum Konfirmasi</th></tr>',
      '    </thead>',
      '    <tbody>' + rowsHtml + '</tbody>',
      '  </table>',
      '  <div style="margin-top:20px;display:flex;justify-content:space-between;font-size:10pt;">',
      '    <div>Mengetahui,<br>Kepala ' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA) + '<br><br><br><br>(...................................................)</div>',
      '    <div>Penanggung Jawab Pengendalian Dokumen<br>Dicetak oleh: ' + U.escapeHtml(user ? user.nama_lengkap : 'Admin') + '<br><br><br><br>(...................................................)</div>',
      '  </div>',
      '</div>'
    ].join('');

    setTimeout(function () { window.print(); }, 220);
  }

  /* ==========================================================================
   * 5. LAPORAN GAP ANALYSIS AKREDITASI (BAHAN RTM) — CSV & CETAK
   * ========================================================================== */
  function exportGapAnalysisCsv(gapRows, stdMeta) {
    if (!Array.isArray(gapRows) || gapRows.length === 0) {
      JDIH.Utils.showToast('Selamat! Tidak ada celah (gap) EP akreditasi sesuai filter saat ini.', 'success');
      return;
    }

    const orgMeta = getOrgMetaSafe();
    const headers = [
      'No', 'Bab', 'Kode EP', 'Uraian Elemen Penilaian', 'Metode RDOWS',
      'Rekomendasi ' + orgMeta.label1, 'Status Pemenuhan', 'Kekurangan Bukti',
      'Jumlah Dokumen Aktif Terpetakan', 'Nomor Dokumen Terpetakan'
    ];
    const lines = [headers.map(csvEscape).join(',')];

    gapRows.forEach(function (g, i) {
      lines.push([
        i + 1, g.bab_label, g.node_code.toUpperCase(), g.judul_ringkas, g.metode_rdows,
        g.klaster_rekomendasi, g.status_label, g.missing_note,
        g.doc_count, g.mapped_numbers
      ].map(csvEscape).join(','));
    });

    const stdCode = (stdMeta && stdMeta.standard_id) ? stdMeta.standard_id : 'AKREDITASI';
    downloadCsvBlob(lines, 'Gap_Analysis_' + stdCode + '_' + (JDIH.State.activeYear || '') + '.csv');
    JDIH.Utils.showToast('Berhasil mengekspor ' + gapRows.length + ' EP celah (gap) ke CSV.', 'success');
  }

  function printGapAnalysis(gapRows, stdMeta, opts) {
    const U = JDIH.Utils;
    if (!Array.isArray(gapRows) || gapRows.length === 0) {
      U.showToast('Tidak ada EP berstatus gap untuk dicetak.', 'success');
      return;
    }

    const orgMeta = getOrgMetaSafe();
    const o = opts || {};
    const tahun = JDIH.State.activeYear || new Date().getFullYear();
    const stdName = (stdMeta && stdMeta.nama_standar) ? stdMeta.nama_standar : 'Standar Akreditasi Aktif';
    const tglCetak = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const user = JDIH.Auth.getUser();

    const rowsHtml = gapRows.map(function (g, i) {
      return [
        '<tr>',
        '  <td style="text-align:center;">' + (i + 1) + '</td>',
        '  <td style="text-align:center;font-weight:700;">' + U.escapeHtml(g.node_code.toUpperCase()) + '</td>',
        '  <td><strong>' + U.escapeHtml(g.judul_ringkas) + '</strong>' +
          (g.uraian_lengkap && g.uraian_lengkap !== g.judul_ringkas ? '<div style="font-size:8pt;color:#334155;">' + U.escapeHtml(g.uraian_lengkap) + '</div>' : '') + '</td>',
        '  <td style="text-align:center;">' + U.escapeHtml(g.metode_rdows || '-') + '</td>',
        '  <td>' + U.escapeHtml(g.klaster_rekomendasi || '-') + '</td>',
        '  <td style="text-align:center;font-weight:700;">' + U.escapeHtml(g.status_label) + '</td>',
        '  <td>' + U.escapeHtml(g.missing_note) + (g.mapped_numbers ? '<div style="font-size:8pt;margin-top:2px;">Ada: ' + U.escapeHtml(g.mapped_numbers) + '</div>' : '') + '</td>',
        '</tr>'
      ].join('');
    }).join('');

    const printRoot = ensurePrintRoot();
    printRoot.innerHTML = [
      '<style>@page { size: landscape; margin: 12mm; }</style>',
      '<div style="font-family:Arial,sans-serif;color:#000;">',
      '  <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:12px;">',
      '    <div style="font-size:11.5pt;font-weight:bold;">' + U.escapeHtml(JDIH.CONFIG.INSTANSI_PEMDA).toUpperCase() + '</div>',
      '    <div style="font-size:14pt;font-weight:bold;">' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA).toUpperCase() + '</div>',
      '    <div style="font-size:11pt;font-weight:bold;margin-top:4px;">LAPORAN GAP ANALYSIS PEMENUHAN DOKUMEN AKREDITASI (BAHAN RTM) — TAHUN ' + tahun + '</div>',
      '    <div style="font-size:9pt;">Standar: ' + U.escapeHtml(stdName) + ' | Lingkup: ' + U.escapeHtml(o.scopeLabel || 'Seluruh Bab') + ' | Total EP Belum/Parsial: ' + gapRows.length + ' | Dicetak: ' + tglCetak + '</div>',
      '  </div>',
      '  <table class="gap-print-table">',
      '    <thead>',
      '      <tr><th style="width:28px;">No</th><th style="width:68px;">Kode EP</th><th>Uraian Elemen Penilaian</th><th style="width:58px;">RDOWS</th><th>Rekomendasi ' + U.escapeHtml(orgMeta.label1) + '</th><th style="width:92px;">Status</th><th>Kekurangan Bukti &amp; Tindak Lanjut</th></tr>',
      '    </thead>',
      '    <tbody>' + rowsHtml + '</tbody>',
      '  </table>',
      '  <div style="margin-top:20px;display:flex;justify-content:space-between;font-size:10pt;">',
      '    <div>Mengetahui,<br>Kepala ' + U.escapeHtml(JDIH.CONFIG.INSTANSI_NAMA) + '<br><br><br><br>(...................................................)</div>',
      '    <div>Ketua Tim Mutu / Pengendali Dokumen<br>Dicetak oleh: ' + U.escapeHtml(user ? user.nama_lengkap : 'Admin') + '<br><br><br><br>(...................................................)</div>',
      '  </div>',
      '</div>'
    ].join('');

    setTimeout(function () { window.print(); }, 220);
  }

  JDIH.ExportDID = {
    exportCsv: exportCsv,
    printDID: printDID,
    printQrStickerSheet: printQrStickerSheet,
    printBeritaAcara: printBeritaAcara,
    exportReadComplianceCsv: exportReadComplianceCsv,
    printReadComplianceReport: printReadComplianceReport,
    exportGapAnalysisCsv: exportGapAnalysisCsv,
    printGapAnalysis: printGapAnalysis
  };
})(window);
