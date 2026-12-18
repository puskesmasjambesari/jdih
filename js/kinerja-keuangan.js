/**
 * ============================================================================
 * FILE: js/kinerja-keuangan.js (Versi Utuh v4.5 — Penutup Tahap 2B)
 * Pengendali Lengkap Halaman kinerja-keuangan.html:
 *   1. Sub-Modul Kinerja: PKP, SPM, INM, IMPP, IMPEL, IKM (Hierarki 5 Tingkat)
 *      + OCR Hibrida (PDF Digital Teks / Vision Scan) + Meja Verifikasi Edit + CSV
 *   2. Sub-Modul Keuangan & Anggaran: DPA Murni, Pergeseran 1-3, PAK, LRA
 *      + Kunci flag_keuangan_anggaran (Surveyor Read-Only)
 *      + OCR Hibrida + Checksum Validator Rupiah + Arsip PDF Privat (WM+QR) + CSV
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;
  const U = JDIH.Utils;

  const state = {
    activeTab: 'kinerja',
    activeYear: new Date().getFullYear(),
    availableYears: [],
    kinerjaBundle: null,
    kinerjaRows: [],
    keuanganBundle: null,
    keuanganDocs: [],
    selectedKeuDetail: null,
    // State Meja Verifikasi Edit di Modal
    modalMode: '', // 'kinerja' | 'keuangan'
    draftKinRows: [],
    draftKeuMeta: null,
    draftKeuRows: [],
    draftKeuPdfBase64: '',
    draftKeuPdfName: ''
  };

  /* ==========================================================================
   * 1. HELPER FORMAT ANGKA, RUPIAH & PARSER CSV
   * ========================================================================== */

  function parseNum(val) {
    if (val === '' || val === null || val === undefined) return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    let s = String(val).trim().replace(/[^\d.,-]/g, '');
    if (!s) return 0;
    if (s.indexOf('.') !== -1 && s.indexOf(',') !== -1) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (s.indexOf(',') !== -1) {
      const p = s.split(',');
      if (p.length === 2 && p[1].length <= 2) s = p[0] + '.' + p[1];
      else s = s.replace(/,/g, '');
    } else if ((s.match(/\./g) || []).length > 1) {
      s = s.replace(/\./g, '');
    }
    const n = Number(s);
    return isNaN(n) ? 0 : n;
  }

  function fmtRp(n) {
    const num = Math.round(Number(n) || 0);
    const sign = num < 0 ? '-' : '';
    return sign + 'Rp ' + Math.abs(num).toLocaleString('id-ID');
  }

  function fmtDec(n) {
    const num = Number(n) || 0;
    return Number.isInteger(num) ? num.toLocaleString('id-ID') : num.toLocaleString('id-ID', { maximumFractionDigits: 2 });
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function parseCsvLine(line, sep) {
    const res = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === sep && !inQ) {
        res.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    res.push(cur.trim());
    return res;
  }

  function downloadCsvText(filename, lines) {
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function escCsv(v) {
    return '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
  }

  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        const res = String(reader.result || '');
        resolve(res.indexOf(',') !== -1 ? res.split(',').pop() : res);
      };
      reader.onerror = function () { reject(new Error('Gagal membaca file.')); };
      reader.readAsDataURL(file);
    });
  }

  /* ==========================================================================
   * 2. MESIN EKSTRAKSI HIBRIDA PDF / GAMBAR (PDF DIGITAL TEKS -> VISION SCAN)
   * ========================================================================== */

  async function extractPagesHybrid(file, startPage, endPage, onProgress) {
    if (!file) throw new Error('Pilih file PDF atau gambar terlebih dahulu.');
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

    if (!isPdf) {
      if (typeof onProgress === 'function') onProgress('Menyiapkan gambar untuk Vision OCR...');
      const b64 = await fileToBase64(file);
      return {
        totalPages: 1,
        pages: [{ pageNumber: 1, mode: 'vision', image_base64: b64, mime_type: file.type || 'image/jpeg' }]
      };
    }

    if (!global.pdfjsLib) throw new Error('Pustaka PDF.js belum termuat.');
    global.pdfjsLib.GlobalWorkerOptions.workerSrc = (JDIH.CONFIG && JDIH.CONFIG.PDFJS_WORKER_SRC) ||
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const buf = await file.arrayBuffer();
    const pdfDoc = await global.pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    const total = pdfDoc.numPages;
    const pStart = Math.max(1, Math.min(total, Number(startPage) || 1));
    const pEnd = Math.max(pStart, Math.min(total, Math.min(pStart + 14, Number(endPage) || total)));
    const pages = [];

    for (let p = pStart; p <= pEnd; p++) {
      if (typeof onProgress === 'function') {
        onProgress('Memeriksa lapisan teks halaman ' + p + ' dari ' + pEnd + ' (total ' + total + ' hal)...');
      }
      const page = await pdfDoc.getPage(p);
      let extractedText = '';
      try {
        const tc = await page.getTextContent();
        let lastY = null;
        const lines = [];
        let curLine = [];
        (tc.items || []).forEach(function (it) {
          const y = it.transform ? Math.round(it.transform[5]) : 0;
          if (lastY !== null && Math.abs(y - lastY) > 4) {
            lines.push(curLine.join(' '));
            curLine = [];
          }
          if (String(it.str || '').trim()) curLine.push(String(it.str).trim());
          lastY = y;
        });
        if (curLine.length) lines.push(curLine.join(' '));
        extractedText = lines.join('\n').trim();
      } catch (e) {}

      // Jika PDF memiliki lapisan teks memadai (>= 120 karakter), pakai jalur TEKS (presisi 100%)
      if (extractedText.length >= 120) {
        pages.push({ pageNumber: p, mode: 'text', raw_text: extractedText });
      } else {
        if (typeof onProgress === 'function') {
          onProgress('Merender scan halaman ' + p + ' untuk Vision AI OCR...');
        }
        const vp = page.getViewport({ scale: 1.65 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        pages.push({
          pageNumber: p,
          mode: 'vision',
          image_base64: dataUrl.split(',').pop(),
          mime_type: 'image/jpeg'
        });
      }
    }

    return { totalPages: total, pages: pages };
  }

  /* ==========================================================================
   * 3. SUB-MODUL KINERJA (6 JENIS x 5 TINGKAT + OCR + MEJA EDIT + CSV)
   * ========================================================================== */

  function renderYearOptions(yearsList) {
    const set = new Set([state.activeYear, new Date().getFullYear()]);
    (yearsList || []).forEach(function (y) { if (Number(y) > 2000) set.add(Number(y)); });
    state.availableYears = Array.from(set).sort(function (a, b) { return b - a; });
    const sel = document.getElementById('kkYearSelect');
    sel.innerHTML = state.availableYears.map(function (y) {
      return '<option value="' + y + '"' + (y === state.activeYear ? ' selected' : '') + '>' + y + '</option>';
    }).join('');
  }

  function mutuBadgeHtml(kat) {
    const k = String(kat || '-').toUpperCase();
    if (/BAIK|TERCAPAI/.test(k) && !/KURANG|TIDAK|BELUM/.test(k)) return '<span class="badge badge-aktif">' + U.escapeHtml(k) + '</span>';
    if (/CUKUP|MENDEKATI/.test(k)) return '<span class="badge badge-warning">' + U.escapeHtml(k) + '</span>';
    if (/KURANG|TIDAK|BELUM/.test(k)) return '<span class="badge badge-kadaluarsa">' + U.escapeHtml(k) + '</span>';
    return '<span class="badge badge-inaktif">' + U.escapeHtml(k) + '</span>';
  }

  async function loadKinerja(forceFresh) {
    const tbody = document.getElementById('kinerjaTbody');
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--kk-muted);">⏳ Memuat data kinerja tahun ' + state.activeYear + '...</td></tr>';
    try {
      const res = await JDIH.API.call('list_kinerja_hierarki', {
        tahun: state.activeYear,
        force_fresh: Boolean(forceFresh)
      }, { forceFresh: Boolean(forceFresh) });

      state.kinerjaBundle = res;
      state.kinerjaRows = Array.isArray(res.rows) ? res.rows : [];
      if (Array.isArray(res.available_years)) renderYearOptions(res.available_years);

      paintKinerjaStats(res.summary || {});
      paintKinerjaTable();
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:24px;color:#b91c1c;">⛔ ' + U.escapeHtml(err.message) + '</td></tr>';
    }
  }

  function paintKinerjaStats(summary) {
    const row = document.getElementById('kinerjaStatsRow');
    const types = ['PKP', 'SPM', 'INM', 'IMPP', 'IMPEL', 'IKM'];
    row.innerHTML = types.map(function (t) {
      const s = summary[t] || { total_nodes: 0, skor_utama: 0, kategori_mutu: '-', indikator_merah: 0 };
      const cls = s.total_nodes === 0 ? '' : (s.indikator_merah > 0 ? 'stat-amber' : 'stat-green');
      return '<div class="stat-card ' + cls + '" data-pick-jenis="' + t + '" style="cursor:pointer;" title="Klik untuk memfilter jenis ' + t + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '  <span style="font-size:12px;font-weight:800;color:#0f4c5c;">' + t + '</span>' +
        '  <span class="badge badge-inaktif" style="font-size:10px;">' + s.total_nodes + ' baris</span>' +
        '</div>' +
        '<div class="stat-num" style="margin-top:4px;">' + (s.total_nodes > 0 ? fmtDec(s.skor_utama) + (t === 'IKM' ? '' : '%') : '—') + '</div>' +
        '<div class="stat-lbl">' + U.escapeHtml(s.kategori_mutu) + (s.indikator_merah > 0 ? ' • 🔴 ' + s.indikator_merah + ' di bawah target' : '') + '</div>' +
        '</div>';
    }).join('');

    row.querySelectorAll('[data-pick-jenis]').forEach(function (card) {
      card.addEventListener('click', function () {
        const sel = document.getElementById('kinJenisFilter');
        sel.value = sel.value === card.dataset.pickJenis ? 'ALL' : card.dataset.pickJenis;
        paintKinerjaTable();
      });
    });
  }

  function paintKinerjaTable() {
    const jenisF = document.getElementById('kinJenisFilter').value || 'ALL';
    const perF = document.getElementById('kinPeriodeFilter').value || 'ALL';
    const q = (document.getElementById('kinSearchInp').value || '').trim().toLowerCase();
    const canWrite = JDIH.Auth.canWriteKinerja && JDIH.Auth.canWriteKinerja();

    const filtered = state.kinerjaRows.filter(function (r) {
      if (jenisF !== 'ALL' && String(r.jenis_kinerja).toUpperCase() !== jenisF) return false;
      if (perF !== 'ALL' && String(r.periode).toUpperCase() !== perF) return false;
      if (q) {
        const hay = [r.jenis_kinerja, r.kode_node, r.nama_indikator, r.kategori_mutu, r.catatan].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    const tbody = document.getElementById('kinerjaTbody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:28px;color:var(--kk-muted);">Belum ada data indikator kinerja pada tahun ' + state.activeYear + ' sesuai filter. ' +
        (canWrite ? 'Gunakan tombol <strong>🤖 OCR Tabel PDF/Gambar</strong>, <strong>➕ Tambah / Edit Tabel</strong>, atau <strong>📥 Impor CSV</strong> di atas.' : '') + '</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (r) {
      const lv = Math.min(4, Math.max(0, Number(r.level || 0)));
      const numDen = (Number(r.denominator) > 0 || Number(r.numerator) > 0)
        ? (fmtDec(r.numerator) + ' / ' + fmtDec(r.denominator))
        : '-';
      const isPub = String(r.visibilitas || 'INTERNAL').toUpperCase() === 'PUBLIK';
      return '<tr class="kin-lvl-' + lv + '">' +
        '<td style="white-space:nowrap;"><span class="badge badge-draf" style="font-size:10px;">' + U.escapeHtml(r.jenis_kinerja) + '</span> <code style="font-weight:800;">' + U.escapeHtml(r.kode_node) + '</code><div class="form-hint">Level ' + lv + (isPub ? ' • 🌐 Publik' : '') + '</div></td>' +
        '<td>' + U.escapeHtml(r.nama_indikator) + (r.catatan ? '<div class="form-hint">' + U.escapeHtml(r.catatan) + '</div>' : '') + '</td>' +
        '<td><span class="badge badge-inaktif">' + U.escapeHtml(r.periode) + '</span></td>' +
        '<td class="num-right">' + fmtDec(r.target_nilai) + ' ' + U.escapeHtml(r.satuan || '') + '</td>' +
        '<td class="num-right">' + numDen + '</td>' +
        '<td class="num-right"><strong>' + fmtDec(r.capaian_nilai) + '</strong></td>' +
        '<td class="num-right"><strong>' + fmtDec(r.persen_capaian) + '%</strong></td>' +
        '<td>' + mutuBadgeHtml(r.kategori_mutu) + '</td>' +
        '<td>' + (canWrite
          ? '<div style="display:flex;gap:4px;"><button type="button" class="btn btn-outline btn-xs" data-kin-edit="' + U.escapeHtml(r.kinerja_id) + '">✏️</button><button type="button" class="btn btn-danger btn-xs" data-kin-del="' + U.escapeHtml(r.kinerja_id) + '">🗑️</button></div>'
          : '<span class="form-hint">Lihat</span>') + '</td>' +
        '</tr>';
    }).join('');
  }

  function exportKinerjaCsv() {
    if (!state.kinerjaRows.length) { U.showToast('Belum ada data kinerja untuk diekspor.', 'warning'); return; }
    const lines = ['tahun_data;jenis_kinerja;periode;kode_node;parent_kode;level;nama_indikator;satuan;target_nilai;numerator;denominator;capaian_nilai;persen_capaian;kategori_mutu;visibilitas;catatan'];
    state.kinerjaRows.forEach(function (r) {
      lines.push([
        r.tahun_data, r.jenis_kinerja, r.periode, r.kode_node, r.parent_kode, r.level,
        r.nama_indikator, r.satuan, r.target_nilai, r.numerator, r.denominator,
        r.capaian_nilai, r.persen_capaian, r.kategori_mutu, r.visibilitas, r.catatan
      ].map(escCsv).join(';'));
    });
    downloadCsvText('Data_Kinerja_Puskesmas_' + state.activeYear + '.csv', lines);
    U.showToast('CSV Kinerja (' + state.kinerjaRows.length + ' baris) diunduh.', 'success');
  }

  /* ---- MODAL MEJA EDIT & OCR HIBRIDA KINERJA ---- */

  function openKinerjaEditorModal(opts) {
    if (!JDIH.Auth.canWriteKinerja()) return;
    const o = opts || {};
    state.modalMode = 'kinerja';

    const curJenis = o.jenis_kinerja || (document.getElementById('kinJenisFilter').value !== 'ALL' ? document.getElementById('kinJenisFilter').value : 'PKP');
    const curPeriode = o.periode || (document.getElementById('kinPeriodeFilter').value !== 'ALL' ? document.getElementById('kinPeriodeFilter').value : 'TAHUNAN');

    if (Array.isArray(o.seedRows)) {
      state.draftKinRows = o.seedRows.map(function (r) { return Object.assign({}, r); });
    } else if (o.singleRow) {
      state.draftKinRows = [Object.assign({}, o.singleRow)];
    } else {
      const existingScope = state.kinerjaRows.filter(function (r) {
        return String(r.jenis_kinerja).toUpperCase() === curJenis && String(r.periode).toUpperCase() === curPeriode;
      });
      state.draftKinRows = existingScope.length > 0
        ? existingScope.map(function (r) { return Object.assign({}, r); })
        : [{ kode_node: curJenis + '-0', parent_kode: '', level: 0, nama_indikator: 'Nilai Utama ' + curJenis + ' ' + state.activeYear, satuan: '%', target_nilai: 100, numerator: 0, denominator: 0, capaian_nilai: 0, persen_capaian: 0, visibilitas: 'INTERNAL', catatan: '' }];
    }

    document.getElementById('kkModalTitle').textContent = (o.openOcrFocus ? '🤖 OCR Hibrida & Meja Verifikasi Kinerja — ' : '✏️ Meja Verifikasi & Edit Kinerja — ') + state.activeYear;
    const body = document.getElementById('kkModalBody');
    const footer = document.getElementById('kkModalFooter');

    body.innerHTML = [
      '<div class="form-grid-3" style="margin-bottom:10px;">',
      '  <div class="form-group"><label class="form-label">Jenis Kinerja *</label><select id="mkJenis" class="select">' +
         ['PKP', 'SPM', 'INM', 'IMPP', 'IMPEL', 'IKM'].map(function (j) { return '<option value="' + j + '"' + (j === curJenis ? ' selected' : '') + '>' + j + '</option>'; }).join('') +
      '  </select></div>',
      '  <div class="form-group"><label class="form-label">Periode Penilaian *</label><select id="mkPeriode" class="select">' +
         ['TAHUNAN', 'SEMESTER_1', 'SEMESTER_2', 'TW1', 'TW2', 'TW3', 'TW4'].map(function (p) { return '<option value="' + p + '"' + (p === curPeriode ? ' selected' : '') + '>' + p + '</option>'; }).join('') +
      '  </select></div>',
      '  <div class="form-group"><label class="form-label">Mode Simpan</label><select id="mkMode" class="select"><option value="UPSERT" selected>Perbarui / Tambah per Kode Node (Aman)</option><option value="REPLACE_SCOPE">Ganti Penuh Seluruh Baris Jenis+Periode Ini</option></select></div>',
      '</div>',

      '<div style="padding:12px 14px;background:#f0f9ff;border:1.5px solid #bae6fd;border-radius:10px;margin-bottom:12px;">',
      '  <div style="font-weight:800;color:#0f4c5c;font-size:13px;margin-bottom:6px;">🤖 Ekstraksi OCR Hibrida (PDF Teks Digital / Scan / Foto Tabel PKP, SPM, IMPP, IMPEL)</div>',
      '  <div class="form-grid-3" style="align-items:end;">',
      '    <div class="form-group" style="margin-bottom:0;"><label class="form-label">Pilih File PDF / Gambar</label><input type="file" id="mkOcrFile" class="input" accept=".pdf,image/*"></div>',
      '    <div class="form-group" style="margin-bottom:0;"><label class="form-label">Rentang Halaman PDF (maks 15 hal/sesi)</label><div style="display:flex;gap:6px;"><input type="number" id="mkPageStart" class="input" min="1" value="1" placeholder="Hal awal"><input type="number" id="mkPageEnd" class="input" min="1" value="5" placeholder="Hal akhir"></div></div>',
      '    <div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn btn-primary btn-sm" id="btnMkRunOcr">⚡ Jalankan OCR Hibrida</button><button type="button" class="btn btn-outline btn-sm" id="btnMkLoadCsv">📥 Muat CSV</button></div>',
      '  </div>',
      '  <div class="form-hint" id="mkOcrStatus" style="margin-top:6px;">PDF digital otomatis memakai ekstraksi teks (lebih cepat &amp; presisi); PDF scan otomatis beralih ke Vision AI OCR.</div>',
      '</div>',

      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">',
      '  <div class="form-hint" id="mkTableSummary"></div>',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '    <button type="button" class="btn btn-outline btn-xs" id="btnMkRecalc">🧮 Hitung Ulang Capaian &amp; %</button>',
      '    <button type="button" class="btn btn-accent btn-xs" id="btnMkAddRow">➕ Tambah Baris</button>',
      '  </div>',
      '</div>',

      '<div class="kk-table-wrap"><table class="kk-table">',
      '  <thead><tr><th style="width:85px;">Kode</th><th style="width:75px;">Induk</th><th style="width:65px;">Lvl</th><th>Nama Indikator / Klaster / Variabel</th><th style="width:62px;">Sat</th><th style="width:78px;">Target</th><th style="width:78px;">Num</th><th style="width:78px;">Den</th><th style="width:78px;">Capaian</th><th style="width:78px;">% Cap</th><th style="width:85px;">Akses</th><th style="width:42px;"></th></tr></thead>',
      '  <tbody id="mkDraftTbody"></tbody>',
      '</table></div>'
    ].join('');

    footer.innerHTML = [
      '<button type="button" class="btn btn-outline" id="btnMkCancel">Batal</button>',
      '<button type="button" class="btn btn-primary" id="btnMkSave">💾 Simpan ke Database Kinerja (' + state.activeYear + ')</button>'
    ].join('');

    paintKinerjaDraftRows();

    body.querySelector('#btnMkAddRow').addEventListener('click', function () {
      syncKinerjaDraftFromDom();
      const j = body.querySelector('#mkJenis').value;
      state.draftKinRows.push({
        kode_node: j + '-' + (state.draftKinRows.length + 1), parent_kode: '', level: 3,
        nama_indikator: '', satuan: '%', target_nilai: 100, numerator: 0, denominator: 0,
        capaian_nilai: 0, persen_capaian: 0, visibilitas: 'INTERNAL', catatan: ''
      });
      paintKinerjaDraftRows();
    });

    body.querySelector('#btnMkRecalc').addEventListener('click', function () {
      syncKinerjaDraftFromDom();
      state.draftKinRows.forEach(function (r) {
        if (r.denominator > 0) r.capaian_nilai = round2((r.numerator / r.denominator) * 100);
        r.persen_capaian = r.target_nilai > 0 ? round2((r.capaian_nilai / r.target_nilai) * 100) : r.capaian_nilai;
        r.needs_review = false;
      });
      paintKinerjaDraftRows();
      U.showToast('Capaian & % Capaian dihitung ulang otomatis.', 'success');
    });

    body.querySelector('#btnMkRunOcr').addEventListener('click', handleRunKinerjaOcr);
    body.querySelector('#btnMkLoadCsv').addEventListener('click', function () { pickAndLoadKinerjaCsv(true); });
    footer.querySelector('#btnMkCancel').addEventListener('click', closeModal);
    footer.querySelector('#btnMkSave').addEventListener('click', handleSaveKinerjaDraft);

    document.getElementById('kkEditorModal').classList.remove('hidden');
  }

  function syncKinerjaDraftFromDom() {
    const tbody = document.getElementById('mkDraftTbody');
    if (!tbody) return;
    const trs = tbody.querySelectorAll('tr[data-kidx]');
    const next = [];
    trs.forEach(function (tr) {
      const idx = Number(tr.dataset.kidx);
      const old = state.draftKinRows[idx] || {};
      const g = function (name) { const el = tr.querySelector('[data-f="' + name + '"]'); return el ? el.value : ''; };
      next.push(Object.assign({}, old, {
        kode_node: g('kode_node').trim(),
        parent_kode: g('parent_kode').trim(),
        level: Number(g('level') || 3),
        nama_indikator: g('nama_indikator').trim(),
        satuan: g('satuan').trim() || '%',
        target_nilai: parseNum(g('target_nilai')),
        numerator: parseNum(g('numerator')),
        denominator: parseNum(g('denominator')),
        capaian_nilai: parseNum(g('capaian_nilai')),
        persen_capaian: parseNum(g('persen_capaian')),
        visibilitas: g('visibilitas') || 'INTERNAL'
      }));
    });
    state.draftKinRows = next;
  }

  function paintKinerjaDraftRows() {
    const tbody = document.getElementById('mkDraftTbody');
    if (!tbody) return;
    let warnCnt = 0;

    tbody.innerHTML = state.draftKinRows.map(function (r, idx) {
      const t = parseNum(r.target_nilai);
      const c = parseNum(r.capaian_nilai);
      const p = parseNum(r.persen_capaian);
      const expP = (t > 0 && c > 0) ? round2((c / t) * 100) : p;
      const isWarn = Boolean(r.needs_review) || (t > 0 && c > 0 && Math.abs(expP - p) > 1.5);
      if (isWarn) warnCnt++;

      return '<tr data-kidx="' + idx + '"' + (isWarn ? ' class="row-warn" title="Periksa: Capaian / Target berbeda dengan % Capaian"' : '') + '>' +
        '<td><input class="edit-cell-inp" data-f="kode_node" value="' + U.escapeHtml(r.kode_node || '') + '"></td>' +
        '<td><input class="edit-cell-inp" data-f="parent_kode" value="' + U.escapeHtml(r.parent_kode || '') + '"></td>' +
        '<td><select class="edit-cell-inp" data-f="level">' + [0, 1, 2, 3, 4].map(function (lv) {
          return '<option value="' + lv + '"' + (Number(r.level) === lv ? ' selected' : '') + '>L' + lv + '</option>';
        }).join('') + '</select></td>' +
        '<td><input class="edit-cell-inp" style="min-width:190px;" data-f="nama_indikator" value="' + U.escapeHtml(r.nama_indikator || '') + '"></td>' +
        '<td><input class="edit-cell-inp" style="min-width:45px;" data-f="satuan" value="' + U.escapeHtml(r.satuan || '%') + '"></td>' +
        '<td><input class="edit-cell-inp edit-cell-num" data-f="target_nilai" value="' + (r.target_nilai ?? 0) + '"></td>' +
        '<td><input class="edit-cell-inp edit-cell-num" data-f="numerator" value="' + (r.numerator ?? 0) + '"></td>' +
        '<td><input class="edit-cell-inp edit-cell-num" data-f="denominator" value="' + (r.denominator ?? 0) + '"></td>' +
        '<td><input class="edit-cell-inp edit-cell-num" data-f="capaian_nilai" value="' + (r.capaian_nilai ?? 0) + '"></td>' +
        '<td><input class="edit-cell-inp edit-cell-num" data-f="persen_capaian" value="' + (r.persen_capaian ?? 0) + '"></td>' +
        '<td><select class="edit-cell-inp" data-f="visibilitas"><option value="INTERNAL"' + (r.visibilitas !== 'PUBLIK' ? ' selected' : '') + '>Internal</option><option value="PUBLIK"' + (r.visibilitas === 'PUBLIK' ? ' selected' : '') + '>Publik</option></select></td>' +
        '<td><button type="button" class="btn btn-danger btn-xs" data-kdel="' + idx + '">×</button></td>' +
        '</tr>';
    }).join('');

    tbody.querySelectorAll('button[data-kdel]').forEach(function (b) {
      b.addEventListener('click', function () {
        syncKinerjaDraftFromDom();
        state.draftKinRows.splice(Number(b.dataset.kdel), 1);
        paintKinerjaDraftRows();
      });
    });

    const sumEl = document.getElementById('mkTableSummary');
    if (sumEl) {
      sumEl.innerHTML = 'Total <strong>' + state.draftKinRows.length + '</strong> baris siap verifikasi' +
        (warnCnt > 0 ? ' • <span style="color:#b45309;font-weight:700;">⚠️ ' + warnCnt + ' baris ditandai kuning (cek % capaian)</span>' : ' • <span style="color:#15803d;font-weight:700;">✅ Konsisten</span>');
    }
  }

  async function handleRunKinerjaOcr() {
    const fileInp = document.getElementById('mkOcrFile');
    const f = fileInp && fileInp.files && fileInp.files[0];
    if (!f) { U.showToast('Pilih file PDF atau gambar tabel kinerja terlebih dahulu.', 'warning'); return; }

    const jenis = document.getElementById('mkJenis').value;
    const periode = document.getElementById('mkPeriode').value;
    const pStart = Number(document.getElementById('mkPageStart').value || 1);
    const pEnd = Number(document.getElementById('mkPageEnd').value || 5);
    const stEl = document.getElementById('mkOcrStatus');

    U.setLoading(true, 'Menyiapkan ekstraksi hibrida file "' + f.name + '"...');
    try {
      const ext = await extractPagesHybrid(f, pStart, pEnd, function (msg) { U.setLoading(true, msg); });
      const collected = [];
      const providers = [];

      for (let i = 0; i < ext.pages.length; i++) {
        const pg = ext.pages[i];
        U.setLoading(true, 'Memproses OCR (' + pg.mode.toUpperCase() + ') halaman ' + pg.pageNumber + ' (' + (i + 1) + '/' + ext.pages.length + ')...');
        const res = await JDIH.Ecosystem.callHybridOcrKinerja({
          mode: pg.mode,
          jenis_kinerja: jenis,
          tahun: state.activeYear,
          periode: periode,
          page_number: pg.pageNumber,
          total_pages: ext.totalPages,
          raw_text: pg.raw_text || '',
          image_base64: pg.image_base64 || '',
          mime_type: pg.mime_type || 'image/jpeg'
        });
        if (res.provider && providers.indexOf(res.provider) === -1) providers.push(res.provider);
        if (res.data && Array.isArray(res.data.rows)) {
          res.data.rows.forEach(function (r) { collected.push(Object.assign({ visibilitas: 'INTERNAL', metode_hitung: 'OCR_' + pg.mode.toUpperCase() }, r)); });
        }
      }

      if (collected.length === 0) throw new Error('Tidak ditemukan baris tabel indikator pada halaman yang dipindai.');
      state.draftKinRows = collected;
      paintKinerjaDraftRows();
      stEl.innerHTML = '<strong style="color:#15803d;">✅ OCR Hibrida selesai: ' + collected.length + ' baris diekstrak dari ' + ext.pages.length + ' halaman (' + U.escapeHtml(providers.join(', ')) + '). Silakan verifikasi &amp; edit sebelum simpan.</strong>';
      U.showToast('Berhasil membaca ' + collected.length + ' baris indikator!', 'success');
    } catch (err) {
      stEl.innerHTML = '<strong style="color:#b91c1c;">⛔ ' + U.escapeHtml(err.message) + '</strong>';
      U.showToast(err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  async function handleSaveKinerjaDraft() {
    syncKinerjaDraftFromDom();
    const valid = state.draftKinRows.filter(function (r) { return r.nama_indikator && r.nama_indikator.trim().length > 0; });
    if (valid.length === 0) { U.showToast('Minimal 1 baris dengan nama indikator wajib diisi.', 'warning'); return; }

    const jenis = document.getElementById('mkJenis').value;
    const periode = document.getElementById('mkPeriode').value;
    const mode = document.getElementById('mkMode').value;

    U.setLoading(true, 'Menyimpan ' + valid.length + ' baris ' + jenis + ' (' + periode + ') & menyegarkan Snapshot L3B...');
    try {
      const out = await JDIH.API.call('save_kinerja_batch', {
        tahun_data: state.activeYear,
        jenis_kinerja: jenis,
        periode: periode,
        mode: mode,
        rows: valid
      }, { timeoutMs: 90000 });
      closeModal();
      U.showToast('Data kinerja tersimpan! Baru: ' + out.inserted + ', Diperbarui: ' + out.updated, 'success');
      await loadKinerja(true);
    } catch (err) {
      U.showToast('Gagal menyimpan kinerja: ' + err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  function pickAndLoadKinerjaCsv(intoModal) {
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
        const headers = parseCsvLine(lines[0], sep).map(function (h) { return h.replace(/^\uFEFF/, '').trim().toLowerCase(); });
        const rows = [];
        for (let i = 1; i < lines.length; i++) {
          const vals = parseCsvLine(lines[i], sep);
          const o = {};
          headers.forEach(function (h, j) { o[h] = vals[j] || ''; });
          const nama = o.nama_indikator || o.indikator || o.variabel || o.uraian || '';
          if (!nama) continue;
          rows.push({
            kode_node: o.kode_node || o.kode || ('CSV-' + i),
            parent_kode: o.parent_kode || o.induk || '',
            level: Number(o.level || 3),
            nama_indikator: nama,
            satuan: o.satuan || '%',
            target_nilai: parseNum(o.target_nilai || o.target),
            numerator: parseNum(o.numerator || o.pencapaian),
            denominator: parseNum(o.denominator || o.sasaran),
            capaian_nilai: parseNum(o.capaian_nilai || o.capaian),
            persen_capaian: parseNum(o.persen_capaian || o.persen),
            visibilitas: (o.visibilitas || 'INTERNAL').toUpperCase() === 'PUBLIK' ? 'PUBLIK' : 'INTERNAL',
            catatan: o.catatan || ''
          });
        }
        if (rows.length === 0) throw new Error('Tidak ada baris valid dengan kolom nama_indikator.');
        if (intoModal) {
          state.draftKinRows = rows;
          paintKinerjaDraftRows();
          U.showToast(rows.length + ' baris CSV dimuat ke Meja Edit.', 'success');
        } else {
          openKinerjaEditorModal({ seedRows: rows });
          U.showToast(rows.length + ' baris CSV dimuat. Periksa lalu klik Simpan.', 'success');
        }
      } catch (err) {
        U.showToast('Gagal membaca CSV: ' + err.message, 'error');
      }
    });
    inp.click();
  }

  /* ==========================================================================
   * 4. SUB-MODUL KEUANGAN & ANGGARAN (MULTI-VERSI DPA/PERGESERAN/PAK/LRA)
   * ========================================================================== */

  async function loadKeuangan(forceFresh) {
    if (!JDIH.Auth.hasKeuanganAnggaran()) return;
    const tbody = document.getElementById('keuDocsTbody');
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--kk-muted);">⏳ Memuat dokumen keuangan &amp; anggaran tahun ' + state.activeYear + '...</td></tr>';
    try {
      const res = await JDIH.API.call('list_keuangan_bundle', {
        tahun: state.activeYear,
        force_fresh: Boolean(forceFresh)
      }, { forceFresh: Boolean(forceFresh) });

      state.keuanganBundle = res;
      state.keuanganDocs = Array.isArray(res.documents) ? res.documents : [];
      if (Array.isArray(res.available_years)) renderYearOptions(res.available_years);

      paintKeuanganStats(res.summary || {});
      paintKeuanganDocsTable();
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:#b91c1c;">⛔ ' + U.escapeHtml(err.message) + '</td></tr>';
    }
  }

  function paintKeuanganStats(s) {
    const row = document.getElementById('keuStatsRow');
    row.innerHTML = [
      '<div class="stat-card stat-blue"><div class="stat-num">' + (s.total_dokumen || 0) + '</div><div class="stat-lbl">Total Versi Dokumen (' + state.activeYear + ')</div></div>',
      '<div class="stat-card"><div class="stat-num" style="font-size:17px;">' + fmtRp(s.total_pagu_aktif) + '</div><div class="stat-lbl">Total Pagu Aktif (DPA/Pergeseran)</div></div>',
      '<div class="stat-card stat-green"><div class="stat-num" style="font-size:17px;">' + fmtRp(s.total_realisasi_aktif) + '</div><div class="stat-lbl">Realisasi LRA Aktif (' + fmtDec(s.persen_serapan) + '%)</div></div>',
      '<div class="stat-card stat-amber"><div class="stat-num" style="font-size:17px;">' + fmtRp(s.sisa_anggaran) + '</div><div class="stat-lbl">Sisa Pagu Anggaran</div></div>'
    ].join('');
  }

  function paintKeuanganDocsTable() {
    const sf = document.getElementById('keuSumberFilter').value || 'ALL';
    const jf = document.getElementById('keuJenisFilter').value || 'ALL';
    const q = (document.getElementById('keuSearchInp').value || '').trim().toLowerCase();
    const canWrite = JDIH.Auth.canWriteKeuangan && JDIH.Auth.canWriteKeuangan();

    const filtered = state.keuanganDocs.filter(function (d) {
      if (sf !== 'ALL' && String(d.sumber_dana).toUpperCase() !== sf) return false;
      if (jf !== 'ALL' && String(d.jenis_dokumen).toUpperCase() !== jf) return false;
      if (q) {
        const hay = [d.keu_doc_id, d.jenis_dokumen, d.sumber_dana, d.nomor_dokumen, d.periode_lra, d.catatan].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    const tbody = document.getElementById('keuDocsTbody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--kk-muted);">Belum ada dokumen DPA / Pergeseran / PAK / LRA pada tahun ' + state.activeYear + '. ' +
        (canWrite ? 'Klik <strong>🤖 OCR DPA / LRA</strong> atau <strong>➕ Input / Edit Dokumen Baru</strong> di atas.' : '') + '</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (d) {
      const isAktif = String(d.status_versi).toUpperCase() === 'AKTIF';
      const hasPdf = Boolean(d.drive_file_id);
      return '<tr' + (!isAktif ? ' style="opacity:0.75;background:#f8fafc;"' : '') + '>' +
        '<td><strong>' + U.escapeHtml(d.jenis_dokumen) + '</strong> <span class="badge ' + (isAktif ? 'badge-aktif' : 'badge-inaktif') + '">' + U.escapeHtml(d.status_versi) + ' v' + (d.versi_ke || 1) + '</span>' +
        '<div class="form-hint"><code>' + U.escapeHtml(d.keu_doc_id) + '</code></div></td>' +
        '<td><span class="badge badge-warning">' + U.escapeHtml(d.sumber_dana) + '</span><div class="form-hint">' + U.escapeHtml(d.nomor_dokumen || '-') + '</div></td>' +
        '<td style="white-space:nowrap;">' + U.escapeHtml(d.tanggal_dokumen || '-') + (d.periode_lra ? '<div class="form-hint">Periode: ' + U.escapeHtml(d.periode_lra) + '</div>' : '') + '</td>' +
        '<td class="num-right">' + fmtRp(d.total_pagu_sebelum) + '</td>' +
        '<td class="num-right"><strong>' + fmtRp(d.total_pagu_sesudah) + '</strong></td>' +
        '<td class="num-right">' + fmtRp(d.total_realisasi) + '</td>' +
        '<td class="num-right"><strong>' + fmtDec(d.persen_realisasi) + '%</strong><div class="form-hint">Sisa: ' + fmtRp(d.total_sisa) + '</div></td>' +
        '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
        '  <button type="button" class="btn btn-primary btn-xs" data-keu-det="' + U.escapeHtml(d.keu_doc_id) + '">📋 Rincian</button>' +
        (hasPdf ? '  <button type="button" class="btn btn-outline btn-xs" data-keu-pdf="' + U.escapeHtml(d.keu_doc_id) + '">📄 PDF</button>' : '') +
        (canWrite ? '  <button type="button" class="btn btn-outline btn-xs" data-keu-edit="' + U.escapeHtml(d.keu_doc_id) + '">✏️</button>' : '') +
        (canWrite ? '  <button type="button" class="btn btn-danger btn-xs" data-keu-del="' + U.escapeHtml(d.keu_doc_id) + '">🗑️</button>' : '') +
        '</div></td></tr>';
    }).join('');
  }

  async function openKeuanganDetail(keuDocId) {
    U.setLoading(true, 'Memuat rincian kode rekening...');
    try {
      const res = await JDIH.API.call('get_keuangan_doc_detail', { keu_doc_id: keuDocId, tahun: state.activeYear });
      state.selectedKeuDetail = res;
      const d = res.document;
      const rin = res.rincian || [];

      document.getElementById('keuDetailTitle').textContent = '📄 Rincian Rekening: ' + d.jenis_dokumen + ' (' + d.sumber_dana + ' ' + d.tahun_anggaran + ')';
      document.getElementById('keuDetailSub').textContent = 'Nomor: ' + (d.nomor_dokumen || '-') + ' • Tanggal: ' + (d.tanggal_dokumen || '-') + ' • Total ' + rin.length + ' baris rekening';

      const tbody = document.getElementById('keuDetailTbody');
      tbody.innerHTML = rin.length > 0 ? rin.map(function (r) {
        const sel = Number(r.selisih_pagu || 0);
        const selColor = sel > 0 ? '#15803d' : (sel < 0 ? '#b91c1c' : '#64748b');
        const ok = String(r.checksum_ok || 'YA').toUpperCase() === 'YA';
        return '<tr' + (!ok ? ' class="row-err"' : '') + '>' +
          '<td><code>' + U.escapeHtml(r.kode_rekening || '-') + '</code></td>' +
          '<td>' + U.escapeHtml(r.uraian_rekening) + '</td>' +
          '<td><span class="badge badge-draf">' + U.escapeHtml(r.kategori_pos || 'BELANJA') + '</span></td>' +
          '<td class="num-right">' + fmtRp(r.pagu_sebelum) + '</td>' +
          '<td class="num-right"><strong>' + fmtRp(r.pagu_sesudah) + '</strong></td>' +
          '<td class="num-right" style="color:' + selColor + ';font-weight:700;">' + (sel > 0 ? '+' : '') + fmtRp(sel) + '</td>' +
          '<td class="num-right">' + fmtRp(r.realisasi_rp) + '</td>' +
          '<td class="num-right">' + fmtRp(r.sisa_anggaran_rp) + '</td>' +
          '<td>' + (ok ? '<span class="badge badge-aktif">✅ Cocok</span>' : '<span class="badge badge-kadaluarsa">⚠️ Selisih</span>') + '</td>' +
          '</tr>';
      }).join('') : '<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--kk-muted);">Tidak ada baris rincian rekening.</td></tr>';

      const card = document.getElementById('keuDetailCard');
      card.classList.remove('hidden');
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      U.showToast(err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  async function openKeuanganPdfViewer(keuDocId) {
    U.setLoading(true, 'Mengunduh arsip PDF DPA/LRA privat ber-Watermark & QR...');
    try {
      const streamData = await JDIH.API.call('stream_keuangan_pdf', { keu_doc_id: keuDocId, tahun: state.activeYear });
      const doc = state.keuanganDocs.find(function (d) { return d.keu_doc_id === keuDocId; }) || {};
      U.setLoading(false);
      await JDIH.Ecosystem.openPrivatePdfViewer(streamData, {
        doc_id: keuDocId,
        judul_dokumen: (doc.jenis_dokumen || 'KEUANGAN') + ' — ' + (doc.sumber_dana || '') + ' ' + state.activeYear,
        nomor_dokumen: doc.nomor_dokumen || keuDocId,
        label_kategori: 'KEUANGAN ANGGARAN',
        status_file: doc.status_versi || 'AKTIF'
      }, false);
    } catch (err) {
      U.setLoading(false);
      U.showToast(err.message, 'error');
    }
  }

  /* ---- MODAL MEJA EDIT & OCR HIBRIDA KEUANGAN + CHECKSUM VALIDATOR ---- */

  async function openKeuanganEditorModal(existingDocId) {
    if (!JDIH.Auth.canWriteKeuangan()) return;
    state.modalMode = 'keuangan';
    state.draftKeuPdfBase64 = '';
    state.draftKeuPdfName = '';

    let meta = {
      keu_doc_id: '', jenis_dokumen: 'DPA_MURNI', sumber_dana: 'BLUD',
      nomor_dokumen: '', tanggal_dokumen: new Date().toISOString().slice(0, 10),
      periode_lra: '', status_versi: 'AKTIF', catatan: ''
    };
    let rows = [{ kode_rekening: '5.1.02.01.01', uraian_rekening: 'Belanja Bahan Operasional Pelayanan', kategori_pos: 'BELANJA', pagu_sebelum: 0, pagu_sesudah: 0, realisasi_rp: 0, sisa_anggaran_rp: 0 }];

    if (existingDocId) {
      U.setLoading(true, 'Memuat dokumen anggaran untuk diedit...');
      try {
        const det = await JDIH.API.call('get_keuangan_doc_detail', { keu_doc_id: existingDocId, tahun: state.activeYear });
        meta = Object.assign(meta, det.document || {});
        rows = (det.rincian && det.rincian.length) ? det.rincian.map(function (r) { return Object.assign({}, r); }) : rows;
      } catch (err) {
        U.showToast(err.message, 'error');
        U.setLoading(false);
        return;
      } finally {
        U.setLoading(false);
      }
    }

    state.draftKeuMeta = meta;
    state.draftKeuRows = rows;

    const jenisOpts = [
      'DPA_MURNI', 'PERGESERAN_1', 'PERGESERAN_2', 'PERGESERAN_3',
      'DPA_PERUBAHAN', 'LRA_BULANAN', 'LRA_TRIWULAN', 'LRA_SEMESTER', 'LRA_TAHUNAN'
    ];
    const sumberOpts = ['BLUD', 'BOK', 'JKN', 'APBD', 'GABUNGAN'];

    document.getElementById('kkModalTitle').textContent = (existingDocId ? '✏️ Edit Dokumen Keuangan — ' : '💰 Input / OCR Dokumen Keuangan & Anggaran — ') + state.activeYear;
    const body = document.getElementById('kkModalBody');
    const footer = document.getElementById('kkModalFooter');

    body.innerHTML = [
      '<div class="form-grid-3">',
      '  <div class="form-group"><label class="form-label">Jenis Dokumen *</label><select id="keJenis" class="select">' + jenisOpts.map(function (j) { return '<option value="' + j + '"' + (j === meta.jenis_dokumen ? ' selected' : '') + '>' + j + '</option>'; }).join('') + '</select></div>',
      '  <div class="form-group"><label class="form-label">Sumber Dana *</label><select id="keSumber" class="select">' + sumberOpts.map(function (s) { return '<option value="' + s + '"' + (s === meta.sumber_dana ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>',
      '  <div class="form-group"><label class="form-label">Status Versi</label><select id="keStatus" class="select"><option value="AKTIF"' + (meta.status_versi !== 'HISTORIS' ? ' selected' : '') + '>AKTIF (Versi Terbaru)</option><option value="HISTORIS"' + (meta.status_versi === 'HISTORIS' ? ' selected' : '') + '>HISTORIS (Arsip Versi Lama)</option></select></div>',
      '</div>',
      '<div class="form-grid-3">',
      '  <div class="form-group"><label class="form-label">Nomor DPA / LRA</label><input type="text" id="keNomor" class="input" value="' + U.escapeHtml(meta.nomor_dokumen || '') + '" placeholder="DPA/A.1/1.02.0.00..."></div>',
      '  <div class="form-group"><label class="form-label">Tanggal Penetapan</label><input type="date" id="keTanggal" class="input" value="' + U.escapeHtml(String(meta.tanggal_dokumen || '').slice(0, 10)) + '"></div>',
      '  <div class="form-group"><label class="form-label">Periode LRA / Keterangan Pergeseran</label><input type="text" id="kePeriode" class="input" value="' + U.escapeHtml(meta.periode_lra || '') + '" placeholder="Jan-Jun 2026 / Pergeseran Belanja BHP"></div>',
      '</div>',

      '<div style="padding:12px 14px;background:#fffbeb;border:1.5px solid #fcd34d;border-radius:10px;margin-bottom:12px;">',
      '  <div style="font-weight:800;color:#92400e;font-size:13px;margin-bottom:6px;">🤖 OCR Hibrida DPA / LRA (PDF SIPD Digital Presisi 100% + Vision Scan)</div>',
      '  <div class="form-grid-3" style="align-items:end;">',
      '    <div class="form-group" style="margin-bottom:0;"><label class="form-label">Pilih File PDF / Scan DPA atau LRA</label><input type="file" id="keOcrFile" class="input" accept=".pdf,image/*"></div>',
      '    <div class="form-group" style="margin-bottom:0;"><label class="form-label">Rentang Halaman PDF</label><div style="display:flex;gap:6px;"><input type="number" id="kePageStart" class="input" min="1" value="1"><input type="number" id="kePageEnd" class="input" min="1" value="6"></div></div>',
      '    <div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn btn-primary btn-sm" id="btnKeRunOcr">⚡ Jalankan OCR DPA/LRA</button><button type="button" class="btn btn-outline btn-sm" id="btnKeLoadCsv">📥 Muat CSV</button></div>',
      '  </div>',
      '  <label style="display:flex;align-items:center;gap:6px;margin-top:8px;font-size:12px;cursor:pointer;"><input type="checkbox" id="keArchivePdf" checked> <span>Simpan juga file PDF asli ini ke folder Drive Privat Keuangan (maks. 4.5 MB)</span></label>',
      '  <div class="form-hint" id="keOcrStatus" style="margin-top:4px;">Hasil OCR langsung diuji oleh Checksum Validator (Pagu Sesudah − Realisasi === Sisa).</div>',
      '</div>',

      '<div id="keChecksumBanner" style="margin-bottom:10px;"></div>',

      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">',
      '  <input type="text" id="keCatatan" class="input" style="max-width:420px;" value="' + U.escapeHtml(meta.catatan || '') + '" placeholder="Catatan umum dokumen anggaran ini...">',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '    <button type="button" class="btn btn-outline btn-xs" id="btnKeFixChecksum">🧮 Auto-Hitung Sisa (Pagu − Realisasi)</button>',
      '    <button type="button" class="btn btn-accent btn-xs" id="btnKeAddRow">➕ Tambah Baris Rekening</button>',
      '  </div>',
      '</div>',

      '<div class="kk-table-wrap"><table class="kk-table">',
      '  <thead><tr><th style="width:125px;">Kode Rekening</th><th>Uraian Belanja / Pendapatan</th><th style="width:95px;">Pos</th><th style="width:110px;">Pagu Sebelum</th><th style="width:110px;">Pagu Sesudah</th><th style="width:110px;">Realisasi</th><th style="width:110px;">Sisa Anggaran</th><th style="width:82px;">Cek</th><th style="width:38px;"></th></tr></thead>',
      '  <tbody id="keDraftTbody"></tbody>',
      '</table></div>'
    ].join('');

    footer.innerHTML = [
      '<button type="button" class="btn btn-outline" id="btnKeCancel">Batal</button>',
      '<button type="button" class="btn btn-primary" id="btnKeSave">💾 Simpan Dokumen &amp; Rincian (' + state.activeYear + ')</button>'
    ].join('');

    paintKeuanganDraftRows();

    body.querySelector('#btnKeAddRow').addEventListener('click', function () {
      syncKeuanganDraftFromDom();
      state.draftKeuRows.push({
        kode_rekening: '', uraian_rekening: '', kategori_pos: 'BELANJA',
        pagu_sebelum: 0, pagu_sesudah: 0, realisasi_rp: 0, sisa_anggaran_rp: 0
      });
      paintKeuanganDraftRows();
    });

    body.querySelector('#btnKeFixChecksum').addEventListener('click', function () {
      syncKeuanganDraftFromDom();
      state.draftKeuRows.forEach(function (r) {
        if (!r.pagu_sebelum && r.pagu_sesudah) r.pagu_sebelum = r.pagu_sesudah;
        r.sisa_anggaran_rp = Math.round(r.pagu_sesudah) - Math.round(r.realisasi_rp);
      });
      paintKeuanganDraftRows();
      U.showToast('Sisa anggaran seluruh baris diselaraskan dengan (Pagu Sesudah − Realisasi).', 'success');
    });

    body.querySelector('#btnKeRunOcr').addEventListener('click', handleRunKeuanganOcr);
    body.querySelector('#btnKeLoadCsv').addEventListener('click', pickAndLoadKeuanganCsv);
    footer.querySelector('#btnKeCancel').addEventListener('click', closeModal);
    footer.querySelector('#btnKeSave').addEventListener('click', handleSaveKeuanganDraft);

    document.getElementById('kkEditorModal').classList.remove('hidden');
  }

  function syncKeuanganDraftFromDom() {
    const tbody = document.getElementById('keDraftTbody');
    if (!tbody) return;
    const trs = tbody.querySelectorAll('tr[data-ridx]');
    const next = [];
    trs.forEach(function (tr) {
      const idx = Number(tr.dataset.ridx);
      const old = state.draftKeuRows[idx] || {};
      const g = function (name) { const el = tr.querySelector('[data-f="' + name + '"]'); return el ? el.value : ''; };
      next.push(Object.assign({}, old, {
        kode_rekening: g('kode_rekening').trim(),
        uraian_rekening: g('uraian_rekening').trim(),
        kategori_pos: g('kategori_pos') || 'BELANJA',
        pagu_sebelum: Math.round(parseNum(g('pagu_sebelum'))),
        pagu_sesudah: Math.round(parseNum(g('pagu_sesudah'))),
        realisasi_rp: Math.round(parseNum(g('realisasi_rp'))),
        sisa_anggaran_rp: Math.round(parseNum(g('sisa_anggaran_rp')))
      }));
    });
    state.draftKeuRows = next;
  }

  function paintKeuanganDraftRows() {
    const tbody = document.getElementById('keDraftTbody');
    if (!tbody) return;

    let sumSeb = 0, sumSes = 0, sumReal = 0, sumSisa = 0, mismatchCnt = 0;

    tbody.innerHTML = state.draftKeuRows.map(function (r, idx) {
      const pSeb = Math.round(parseNum(r.pagu_sebelum));
      const pSes = Math.round(parseNum(r.pagu_sesudah));
      const real = Math.round(parseNum(r.realisasi_rp));
      const sisa = Math.round(parseNum(r.sisa_anggaran_rp));
      const ok = Math.abs((pSes - real) - sisa) <= 1;
      if (!ok) mismatchCnt++;

      const pos = String(r.kategori_pos || 'BELANJA').toUpperCase();
      if (pos !== 'SUBTOTAL' && pos !== 'TOTAL') {
        sumSeb += pSeb; sumSes += pSes; sumReal += real; sumSisa += sisa;
      }

      return '<tr data-ridx="' + idx + '"' + (!ok ? ' class="row-err" title="Selisih Checksum: seharusnya Sisa = ' + (pSes - real) + '"' : '') + '>' +
        '<td><input class="edit-cell-inp" data-f="kode_rekening" value="' + U.escapeHtml(r.kode_rekening || '') + '"></td>' +
        '<td><input class="edit-cell-inp" style="min-width:190px;" data-f="uraian_rekening" value="' + U.escapeHtml(r.uraian_rekening || '') + '"></td>' +
        '<td><select class="edit-cell-inp" data-f="kategori_pos">' + ['BELANJA', 'PENDAPATAN', 'PEMBIAYAAN', 'SUBTOTAL', 'TOTAL'].map(function (p) {
          return '<option value="' + p + '"' + (pos === p ? ' selected' : '') + '>' + p + '</option>';
        }).join('') + '</select></td>' +
        '<td><input class="edit-cell-inp edit-cell-num" data-f="pagu_sebelum" value="' + pSeb + '"></td>' +
        '<td><input class="edit-cell-inp edit-cell-num" data-f="pagu_sesudah" value="' + pSes + '"></td>' +
        '<td><input class="edit-cell-inp edit-cell-num" data-f="realisasi_rp" value="' + real + '"></td>' +
        '<td><input class="edit-cell-inp edit-cell-num" data-f="sisa_anggaran_rp" value="' + sisa + '"></td>' +
        '<td>' + (ok ? '<span class="badge badge-aktif">✅ OK</span>' : '<span class="badge badge-kadaluarsa">⚠️ Cek</span>') + '</td>' +
        '<td><button type="button" class="btn btn-danger btn-xs" data-rdel="' + idx + '">×</button></td>' +
        '</tr>';
    }).join('');

    tbody.querySelectorAll('button[data-rdel]').forEach(function (b) {
      b.addEventListener('click', function () {
        syncKeuanganDraftFromDom();
        state.draftKeuRows.splice(Number(b.dataset.rdel), 1);
        paintKeuanganDraftRows();
      });
    });

    tbody.querySelectorAll('input[data-f="pagu_sesudah"], input[data-f="realisasi_rp"], input[data-f="sisa_anggaran_rp"]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        syncKeuanganDraftFromDom();
        paintKeuanganDraftRows();
      });
    });

    const banner = document.getElementById('keChecksumBanner');
    if (banner) {
      const selisih = sumSes - sumSeb;
      banner.className = mismatchCnt > 0 ? 'detect-dup' : 'detect-ok';
      banner.innerHTML =
        '<strong>' + (mismatchCnt > 0 ? '⚠️ CHECKSUM VALIDATOR: ' + mismatchCnt + ' baris memiliki selisih (Pagu Sesudah − Realisasi ≠ Sisa)!' : '✅ CHECKSUM VALIDATOR RUPIAH: Seluruh ' + state.draftKeuRows.length + ' baris cocok 100%.') + '</strong>' +
        '<div style="margin-top:4px;font-size:12.5px;">Total Pagu Sebelum: <strong>' + fmtRp(sumSeb) + '</strong> • Pagu Sesudah: <strong>' + fmtRp(sumSes) + '</strong> (Selisih: <strong>' + (selisih >= 0 ? '+' : '') + fmtRp(selisih) + '</strong>) • Realisasi: <strong>' + fmtRp(sumReal) + '</strong> • Sisa: <strong>' + fmtRp(sumSisa) + '</strong></div>';
    }
  }

  async function handleRunKeuanganOcr() {
    const fileInp = document.getElementById('keOcrFile');
    const f = fileInp && fileInp.files && fileInp.files[0];
    if (!f) { U.showToast('Pilih file PDF atau gambar DPA/LRA terlebih dahulu.', 'warning'); return; }

    const jenisDok = document.getElementById('keJenis').value;
    const sumberDana = document.getElementById('keSumber').value;
    const pStart = Number(document.getElementById('kePageStart').value || 1);
    const pEnd = Number(document.getElementById('kePageEnd').value || 6);
    const stEl = document.getElementById('keOcrStatus');

    U.setLoading(true, 'Menyiapkan ekstraksi hibrida DPA/LRA "' + f.name + '"...');
    try {
      // Siapkan base64 PDF asli jika ukuran <= 4.5 MB dan user mencentang arsip
      if (/\.pdf$/i.test(f.name) && f.size <= 4.5 * 1024 * 1024) {
        state.draftKeuPdfBase64 = await fileToBase64(f);
        state.draftKeuPdfName = f.name;
      } else {
        state.draftKeuPdfBase64 = '';
        state.draftKeuPdfName = '';
      }

      const ext = await extractPagesHybrid(f, pStart, pEnd, function (msg) { U.setLoading(true, msg); });
      const collected = [];
      const providers = [];
      let foundMeta = {};

      for (let i = 0; i < ext.pages.length; i++) {
        const pg = ext.pages[i];
        U.setLoading(true, 'Memproses OCR Keuangan (' + pg.mode.toUpperCase() + ') hal ' + pg.pageNumber + ' (' + (i + 1) + '/' + ext.pages.length + ')...');
        const res = await JDIH.Ecosystem.callHybridOcrKeuangan({
          mode: pg.mode,
          jenis_dokumen: jenisDok,
          sumber_dana: sumberDana,
          tahun: state.activeYear,
          page_number: pg.pageNumber,
          total_pages: ext.totalPages,
          raw_text: pg.raw_text || '',
          image_base64: pg.image_base64 || '',
          mime_type: pg.mime_type || 'image/jpeg'
        });
        if (res.provider && providers.indexOf(res.provider) === -1) providers.push(res.provider);
        if (res.data && res.data.meta) {
          if (res.data.meta.nomor_dokumen && !foundMeta.nomor_dokumen) foundMeta.nomor_dokumen = res.data.meta.nomor_dokumen;
          if (res.data.meta.tanggal_dokumen && !foundMeta.tanggal_dokumen) foundMeta.tanggal_dokumen = res.data.meta.tanggal_dokumen;
          if (res.data.meta.periode_lra && !foundMeta.periode_lra) foundMeta.periode_lra = res.data.meta.periode_lra;
        }
        if (res.data && Array.isArray(res.data.rincian)) {
          res.data.rincian.forEach(function (r) { collected.push(r); });
        }
      }

      if (foundMeta.nomor_dokumen && !document.getElementById('keNomor').value) document.getElementById('keNomor').value = foundMeta.nomor_dokumen;
      if (foundMeta.tanggal_dokumen && /^\d{4}-\d{2}-\d{2}/.test(foundMeta.tanggal_dokumen)) document.getElementById('keTanggal').value = foundMeta.tanggal_dokumen.slice(0, 10);
      if (foundMeta.periode_lra && !document.getElementById('kePeriode').value) document.getElementById('kePeriode').value = foundMeta.periode_lra;

      if (collected.length === 0) throw new Error('Tidak ditemukan rincian rekening pada halaman yang dipindai.');
      state.draftKeuRows = collected;
      paintKeuanganDraftRows();
      stEl.innerHTML = '<strong style="color:#15803d;">✅ OCR DPA/LRA selesai: ' + collected.length + ' rekening terbaca (' + U.escapeHtml(providers.join(', ')) + '). Cek kotak Checksum Validator sebelum simpan!</strong>';
      U.showToast('Berhasil membaca ' + collected.length + ' baris kode rekening!', 'success');
    } catch (err) {
      stEl.innerHTML = '<strong style="color:#b91c1c;">⛔ ' + U.escapeHtml(err.message) + '</strong>';
      U.showToast(err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  function pickAndLoadKeuanganCsv() {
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
        const headers = parseCsvLine(lines[0], sep).map(function (h) { return h.replace(/^\uFEFF/, '').trim().toLowerCase(); });
        const rows = [];
        for (let i = 1; i < lines.length; i++) {
          const vals = parseCsvLine(lines[i], sep);
          const o = {};
          headers.forEach(function (h, j) { o[h] = vals[j] || ''; });
          const ur = o.uraian_rekening || o.uraian || o.nama_rekening || '';
          const kd = o.kode_rekening || o.kode || '';
          if (!kd && !ur) continue;
          const pSeb = Math.round(parseNum(o.pagu_sebelum || o.pagu_awal || o.pagu_sesudah || o.pagu));
          const pSes = Math.round(parseNum(o.pagu_sesudah || o.pagu || pSeb));
          const real = Math.round(parseNum(o.realisasi_rp || o.realisasi));
          const sisa = o.sisa_anggaran_rp !== undefined && o.sisa_anggaran_rp !== '' ? Math.round(parseNum(o.sisa_anggaran_rp)) : (pSes - real);
          rows.push({
            kode_rekening: kd, uraian_rekening: ur || '-',
            kategori_pos: (o.kategori_pos || 'BELANJA').toUpperCase(),
            pagu_sebelum: pSeb, pagu_sesudah: pSes, realisasi_rp: real, sisa_anggaran_rp: sisa
          });
        }
        if (rows.length === 0) throw new Error('Tidak ditemukan baris rekening valid.');
        state.draftKeuRows = rows;
        paintKeuanganDraftRows();
        U.showToast(rows.length + ' baris rekening dimuat dari CSV.', 'success');
      } catch (err) {
        U.showToast('Gagal memuat CSV rekening: ' + err.message, 'error');
      }
    });
    inp.click();
  }

  async function handleSaveKeuanganDraft() {
    syncKeuanganDraftFromDom();
    const valid = state.draftKeuRows.filter(function (r) { return r.kode_rekening || r.uraian_rekening; });
    if (valid.length === 0) { U.showToast('Minimal 1 baris rincian rekening wajib diisi.', 'warning'); return; }

    const mismatch = valid.filter(function (r) { return Math.abs((r.pagu_sesudah - r.realisasi_rp) - r.sisa_anggaran_rp) > 1; }).length;
    if (mismatch > 0 && !confirm('⚠️ Terdapat ' + mismatch + ' baris dengan selisih Checksum (Pagu Sesudah − Realisasi ≠ Sisa). Tetap simpan atau klik Batal untuk klik "Auto-Hitung Sisa"?')) {
      return;
    }

    const archivePdf = document.getElementById('keArchivePdf') && document.getElementById('keArchivePdf').checked;
    const payload = {
      keu_doc_id: (state.draftKeuMeta && state.draftKeuMeta.keu_doc_id) || '',
      tahun_anggaran: state.activeYear,
      jenis_dokumen: document.getElementById('keJenis').value,
      sumber_dana: document.getElementById('keSumber').value,
      status_versi: document.getElementById('keStatus').value,
      nomor_dokumen: document.getElementById('keNomor').value.trim(),
      tanggal_dokumen: document.getElementById('keTanggal').value.trim(),
      periode_lra: document.getElementById('kePeriode').value.trim(),
      catatan: document.getElementById('keCatatan').value.trim(),
      sumber_input: state.draftKeuPdfName ? 'OCR_HYBRID' : 'MEJA_EDIT',
      rincian: valid
    };
    if (archivePdf && state.draftKeuPdfBase64) {
      payload.pdf_base64 = state.draftKeuPdfBase64;
      payload.file_name = state.draftKeuPdfName;
    }

    U.setLoading(true, 'Menyimpan dokumen keuangan & memperbarui Snapshot L3B Privat...');
    try {
      const out = await JDIH.API.call('save_keuangan_dokumen_batch', payload, { timeoutMs: 90000 });
      closeModal();
      U.showToast('Dokumen ' + out.document.jenis_dokumen + ' tersimpan (' + out.rincian_count + ' rekening)!', 'success');
      await loadKeuangan(true);
    } catch (err) {
      U.showToast('Gagal menyimpan dokumen keuangan: ' + err.message, 'error');
    } finally {
      U.setLoading(false);
    }
  }

  function closeModal() {
    document.getElementById('kkEditorModal').classList.add('hidden');
  }

  /* ==========================================================================
   * 5. NAVIGASI TAB & INISIALISASI HALAMAN
   * ========================================================================== */

  function switchTab(tabName) {
    const canKeu = JDIH.Auth.hasKeuanganAnggaran && JDIH.Auth.hasKeuanganAnggaran();
    if (tabName === 'keuangan' && !canKeu) {
      U.showToast('Akses Modul Keuangan & Anggaran memerlukan Flag Keuangan & Anggaran (flag_keuangan_anggaran).', 'warning');
      tabName = 'kinerja';
    }
    state.activeTab = tabName;
    document.getElementById('tabBtnKinerja').classList.toggle('active', tabName === 'kinerja');
    document.getElementById('tabBtnKeuangan').classList.toggle('active', tabName === 'keuangan');
    document.getElementById('panelKinerja').classList.toggle('hidden', tabName !== 'kinerja');
    document.getElementById('panelKeuangan').classList.toggle('hidden', tabName !== 'keuangan');

    if (tabName === 'kinerja') loadKinerja(false);
    else loadKeuangan(false);
  }

  document.addEventListener('DOMContentLoaded', async function () {
    const isLogged = JDIH.Auth.isLoggedIn && JDIH.Auth.isLoggedIn();
    const isTamu = JDIH.Auth.isTamu && JDIH.Auth.isTamu();
    const canKeu = JDIH.Auth.hasKeuanganAnggaran && JDIH.Auth.hasKeuanganAnggaran();
    const canWriteKin = JDIH.Auth.canWriteKinerja && JDIH.Auth.canWriteKinerja();
    const canWriteKeu = JDIH.Auth.canWriteKeuangan && JDIH.Auth.canWriteKeuangan();

    if (isLogged) document.getElementById('btnKkPortal').classList.remove('hidden');
    if (JDIH.Auth.canOpenAdminPanel && JDIH.Auth.canOpenAdminPanel()) document.getElementById('btnKkAdmin').classList.remove('hidden');
    if (JDIH.Ecosystem && JDIH.Ecosystem.mountAppSwitcher) JDIH.Ecosystem.mountAppSwitcher(document.getElementById('kkTopbarActions'));

    if (canKeu) document.getElementById('tabBtnKeuangan').classList.remove('hidden');
    if (canWriteKin) {
      ['btnKinOcr', 'btnKinAddManual', 'btnKinImportCsv'].forEach(function (id) { document.getElementById(id).classList.remove('hidden'); });
    }
    if (canWriteKeu) {
      ['btnKeuOcr', 'btnKeuAddManual', 'btnKeuTplCsv'].forEach(function (id) { document.getElementById(id).classList.remove('hidden'); });
    }

    if (isTamu) {
      document.getElementById('panelKinerja').innerHTML = '<div class="detect-dup">⛔ <strong>Akses Dibatasi (Role Tamu):</strong> Sub-Modul Kinerja &amp; Keuangan internal Puskesmas tidak tersedia untuk akun Tamu sesuai kebijakan UU PDP.</div>';
      document.getElementById('panelKeuangan').classList.add('hidden');
      return;
    }

    // Ambil tahun berjalan default berbasis server
    try {
      const tInfo = await JDIH.API.call('get_server_time_info', {});
      if (tInfo && tInfo.resolved_default_year) state.activeYear = Number(tInfo.resolved_default_year);
      renderYearOptions(tInfo && tInfo.available_years);
    } catch (e) {
      renderYearOptions([state.activeYear]);
    }

    // Event listeners utama
    document.getElementById('tabBtnKinerja').addEventListener('click', function () { switchTab('kinerja'); });
    document.getElementById('tabBtnKeuangan').addEventListener('click', function () { switchTab('keuangan'); });
    document.getElementById('kkModalClose').addEventListener('click', closeModal);

    document.getElementById('kkYearSelect').addEventListener('change', function () {
      state.activeYear = Number(this.value || new Date().getFullYear());
      document.getElementById('keuDetailCard').classList.add('hidden');
      if (state.activeTab === 'kinerja') loadKinerja(false);
      else loadKeuangan(false);
    });

    document.getElementById('btnKkRefresh').addEventListener('click', function () {
      if (state.activeTab === 'kinerja') loadKinerja(true);
      else loadKeuangan(true);
    });

    // Event Sub-Modul Kinerja
    document.getElementById('kinJenisFilter').addEventListener('change', paintKinerjaTable);
    document.getElementById('kinPeriodeFilter').addEventListener('change', paintKinerjaTable);
    document.getElementById('kinSearchInp').addEventListener('input', paintKinerjaTable);
    document.getElementById('btnKinOcr').addEventListener('click', function () { openKinerjaEditorModal({ openOcrFocus: true }); });
    document.getElementById('btnKinAddManual').addEventListener('click', function () { openKinerjaEditorModal({}); });
    document.getElementById('btnKinImportCsv').addEventListener('click', function () { pickAndLoadKinerjaCsv(false); });
    document.getElementById('btnKinExportCsv').addEventListener('click', exportKinerjaCsv);

    document.getElementById('kinerjaTbody').addEventListener('click', async function (e) {
      const editBtn = e.target.closest('button[data-kin-edit]');
      if (editBtn) {
        const row = state.kinerjaRows.find(function (x) { return x.kinerja_id === editBtn.dataset.kinEdit; });
        if (row) openKinerjaEditorModal({ jenis_kinerja: row.jenis_kinerja, periode: row.periode, singleRow: row });
        return;
      }
      const delBtn = e.target.closest('button[data-kin-del]');
      if (delBtn) {
        if (!confirm('Hapus baris indikator kinerja ini?')) return;
        U.setLoading(true, 'Menghapus indikator kinerja...');
        try {
          await JDIH.API.call('delete_kinerja_row', { kinerja_id: delBtn.dataset.kinDel });
          U.showToast('Indikator kinerja dihapus.', 'success');
          await loadKinerja(true);
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      }
    });

    // Event Sub-Modul Keuangan
    document.getElementById('keuSumberFilter').addEventListener('change', paintKeuanganDocsTable);
    document.getElementById('keuJenisFilter').addEventListener('change', paintKeuanganDocsTable);
    document.getElementById('keuSearchInp').addEventListener('input', paintKeuanganDocsTable);
    document.getElementById('btnKeuOcr').addEventListener('click', function () { openKeuanganEditorModal(''); });
    document.getElementById('btnKeuAddManual').addEventListener('click', function () { openKeuanganEditorModal(''); });
    document.getElementById('btnKeuTplCsv').addEventListener('click', function () {
      downloadCsvText('Template_Rekening_DPA_LRA.csv', [
        'kode_rekening;uraian_rekening;kategori_pos;pagu_sebelum;pagu_sesudah;realisasi_rp;sisa_anggaran_rp',
        '5.1.02.01.01.0037;Belanja Obat-Obatan dan BMHP;BELANJA;250000000;275000000;180000000;95000000',
        '5.1.02.02.01.0014;Belanja Jasa Pelayanan Kesehatan BLUD;BELANJA;600000000;600000000;450000000;150000000'
      ]);
    });

    document.getElementById('btnKeuDetailClose').addEventListener('click', function () {
      document.getElementById('keuDetailCard').classList.add('hidden');
    });
    document.getElementById('btnKeuDetailCsv').addEventListener('click', function () {
      const det = state.selectedKeuDetail;
      if (!det || !det.rincian || !det.rincian.length) return;
      const lines = ['kode_rekening;uraian_rekening;kategori_pos;pagu_sebelum;pagu_sesudah;selisih_pagu;realisasi_rp;sisa_anggaran_rp;checksum_ok'];
      det.rincian.forEach(function (r) {
        lines.push([r.kode_rekening, r.uraian_rekening, r.kategori_pos, r.pagu_sebelum, r.pagu_sesudah, r.selisih_pagu, r.realisasi_rp, r.sisa_anggaran_rp, r.checksum_ok].map(escCsv).join(';'));
      });
      downloadCsvText('Rincian_' + det.document.jenis_dokumen + '_' + det.document.sumber_dana + '_' + state.activeYear + '.csv', lines);
    });

    document.getElementById('keuDocsTbody').addEventListener('click', async function (e) {
      const detBtn = e.target.closest('button[data-keu-det]');
      if (detBtn) { openKeuanganDetail(detBtn.dataset.keuDet); return; }
      const pdfBtn = e.target.closest('button[data-keu-pdf]');
      if (pdfBtn) { openKeuanganPdfViewer(pdfBtn.dataset.keuPdf); return; }
      const editBtn = e.target.closest('button[data-keu-edit]');
      if (editBtn) { openKeuanganEditorModal(editBtn.dataset.keuEdit); return; }
      const delBtn = e.target.closest('button[data-keu-del]');
      if (delBtn) {
        if (!confirm('Hapus dokumen anggaran ini beserta seluruh rincian kode rekeningnya?')) return;
        U.setLoading(true, 'Menghapus dokumen anggaran...');
        try {
          await JDIH.API.call('delete_keuangan_dokumen', { keu_doc_id: delBtn.dataset.keuDel });
          document.getElementById('keuDetailCard').classList.add('hidden');
          U.showToast('Dokumen anggaran dihapus.', 'success');
          await loadKeuangan(true);
        } catch (err) { U.showToast(err.message, 'error'); } finally { U.setLoading(false); }
      }
    });

    const urlTab = new URLSearchParams(global.location.search).get('tab');
    switchTab(urlTab === 'keuangan' && canKeu ? 'keuangan' : 'kinerja');
  });
})(window);
