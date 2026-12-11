/**
 * ============================================================================
 * FILE: js/export-did.js (Versi Utuh Patch 2C)
 * Ekspor & Cetak Daftar Induk Dokumen (DID) dengan Label Dinamis Bidang/Klaster
 * + Filter Sub-Unit/Program ke CSV/Excel dan Cetak Lanskap A4/F4
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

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

  function csvEscape(val) {
    const s = String(val === null || val === undefined ? '' : val).replace(/"/g, '""');
    return '"' + s + '"';
  }

  function exportCsv(docs, opts) {
    const rows = filterDocsForDID(docs, opts);
    if (rows.length === 0) {
      JDIH.Utils.showToast('Tidak ada dokumen untuk diekspor sesuai filter.', 'warning');
      return;
    }

    const orgMeta = JDIH.API.getOrgMeta();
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

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Daftar_Induk_Dokumen_' + (JDIH.State.activeYear || '') + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    JDIH.Utils.showToast('Berhasil mengekspor ' + rows.length + ' dokumen ke CSV.', 'success');
  }

  function printDID(docs, opts) {
    const U = JDIH.Utils;
    const rows = filterDocsForDID(docs, opts);
    if (rows.length === 0) {
      U.showToast('Tidak ada dokumen untuk dicetak sesuai filter.', 'warning');
      return;
    }

    let printRoot = document.getElementById('printAreaRoot');
    if (!printRoot) {
      printRoot = document.createElement('div');
      printRoot.id = 'printAreaRoot';
      document.body.appendChild(printRoot);
    }

    const orgMeta = JDIH.API.getOrgMeta();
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

    setTimeout(function () { window.print(); }, 200);
  }

  JDIH.ExportDID = {
    exportCsv: exportCsv,
    printDID: printDID
  };
})(window);
