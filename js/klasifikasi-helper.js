/**
 * ============================================================================
 * FILE: js/klasifikasi-helper.js (Modul Baru v3.2)
 * Mesin Referensi Klasifikasi Surat Permendagri 83/2022 + Asisten AI Pencari
 * Kode Klasifikasi + Generator Nomor Fallback Baku:
 *   {Klasifikasi Permendagri}/{Nomor Urut}/{KodeUnit: 430.9.3.15}/{Tahun}
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;
  const CACHE_KEY = 'JDIH_CACHE_KLAS_PERMENDAGRI_v32';
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
  const CSV_DEFAULT_PATH = './data/klasifikasi-permendagri-83-2022.csv';
  const DEFAULT_UNIT_CODE = '430.9.3.15';

  // Cadangan minimal jika file CSV belum diunggah ke server
  const EMERGENCY_FALLBACK_ITEMS = [
    { kode: '000.5.3', uraian: 'Pengelolaan Arsip Dinamis, Tata Naskah dan Pengendalian Dokumen', kelompok: '000 - Umum & Kearsipan', kata_kunci: 'tata naskah pengendalian dokumen arsip' },
    { kode: '000.8.3', uraian: 'Ketatalaksanaan, SOP, Standar Pelayanan dan Reformasi Birokrasi', kelompok: '000 - Umum & Ortala', kata_kunci: 'sop standar pelayanan' },
    { kode: '100.3.3', uraian: 'Keputusan / Penetapan (SK Kepala Puskesmas)', kelompok: '100 - Hukum & Regulasi', kata_kunci: 'sk keputusan penetapan tim' },
    { kode: '100.3.5', uraian: 'Pedoman, Panduan dan Petunjuk Pelaksanaan / Teknis', kelompok: '100 - Hukum & Regulasi', kata_kunci: 'pedoman panduan juknis' },
    { kode: '100.3.7', uraian: 'Perjanjian Kerja Sama (MoU / PKS)', kelompok: '100 - Hukum & Regulasi', kata_kunci: 'mou pks kerja sama' },
    { kode: '400.7.1', uraian: 'Kebijakan Bidang Kesehatan Puskesmas', kelompok: '400.7 - Kesehatan (Kebijakan & Umum)', kata_kunci: 'kebijakan kesehatan puskesmas' },
    { kode: '400.7.2', uraian: 'Upaya Kesehatan Dasar dan Pelayanan Rawat Jalan', kelompok: '400.7 - Kesehatan (Pelayanan Dasar)', kata_kunci: 'ukp pelayanan dasar rawat jalan' },
    { kode: '400.7.14.1', uraian: 'Akreditasi Puskesmas, Tata Kelola Mutu dan ILP', kelompok: '400.7 - Kesehatan (Mutu & Akreditasi)', kata_kunci: 'akreditasi ilp mutu' },
    { kode: '800.1.10', uraian: 'Administrasi Kepegawaian, Cuti, Absensi dan Jadwal', kelompok: '800 - Kepegawaian', kata_kunci: 'pegawai cuti jadwal' },
    { kode: '900.1.15', uraian: 'Pertanggungjawaban Keuangan BOK, JKN dan BLUD', kelompok: '900 - Keuangan & BLUD', kata_kunci: 'keuangan bok jkn blud' }
  ];

  let memoryCatalog = null;

  function clearCache() {
    memoryCatalog = null;
    try { localStorage.removeItem(CACHE_KEY); } catch (e) {}
  }

  function parseCsvText(csvText) {
    const lines = String(csvText || '').split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
    if (lines.length < 2) return [];
    const first = lines[0];
    const sep = (first.split(';').length > first.split(',').length) ? ';' : ',';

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

    const headers = splitRow(lines[0]).map(function (h) { return h.replace(/^\uFEFF/, '').trim().toLowerCase(); });
    const out = [];
    for (let r = 1; r < lines.length; r++) {
      const vals = splitRow(lines[r]);
      const obj = {};
      headers.forEach(function (h, i) { obj[h] = vals[i] || ''; });
      const kode = String(obj.kode || obj.kode_klasifikasi || '').trim();
      const uraian = String(obj.uraian || obj.nama || obj.keterangan || '').trim();
      if (!kode || !uraian) continue;
      out.push({
        kode: kode,
        uraian: uraian,
        kelompok: String(obj.kelompok || obj.fungsi || 'Umum').trim(),
        kata_kunci: String(obj.kata_kunci || obj.keywords || '').trim()
      });
    }
    return out;
  }

  function getKodeUnitFromRefs() {
    const inst = (JDIH.State.referensi && JDIH.State.referensi.INSTANSI) || [];
    const found = inst.find(function (x) { return String(x.kode).toUpperCase() === 'KODE_UNIT_SURAT'; });
    return (found && String(found.nilai || '').trim()) ? String(found.nilai).trim() : DEFAULT_UNIT_CODE;
  }

  /**
   * Memuat katalog kode klasifikasi Permendagri 83/2022:
   * 1. Cek Database Sheet Master_Klasifikasi_Surat (jika Super Admin pernah mengimpor CSV kustom/lengkap)
   * 2. Jika kosong, muat dari file statis ./data/klasifikasi-permendagri-83-2022.csv
   */
  async function loadCatalog(forceFresh) {
    if (!forceFresh && memoryCatalog && memoryCatalog.items.length > 0) {
      return memoryCatalog;
    }

    if (!forceFresh) {
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.ts && (Date.now() - parsed.ts < CACHE_TTL_MS) && parsed.data && parsed.data.items.length > 0) {
            memoryCatalog = parsed.data;
            return memoryCatalog;
          }
        }
      } catch (e) {}
    }

    let kodeUnit = getKodeUnitFromRefs();
    let items = [];
    let source = 'CSV_DEFAULT';

    // 1. Cek dari server GAS (berisi kode unit surat terbaru + sheet kustom jika ada)
    try {
      const serverRes = await JDIH.API.call('list_klasifikasi_surat', {});
      if (serverRes) {
        if (serverRes.kode_unit_surat) kodeUnit = String(serverRes.kode_unit_surat).trim();
        if (Array.isArray(serverRes.items) && serverRes.items.length > 0) {
          items = serverRes.items;
          source = 'DATABASE_SHEET';
        }
      }
    } catch (e) {}

    // 2. Jika database sheet belum diisi kustom, baca CSV bawaan Permendagri 83/2022
    if (items.length === 0) {
      try {
        const resp = await fetch(CSV_DEFAULT_PATH + '?v=32');
        if (resp.ok) {
          const csvText = await resp.text();
          items = parseCsvText(csvText);
          source = 'CSV_PERMENDAGRI_83_2022';
        }
      } catch (e) {}
    }

    if (items.length === 0) {
      items = EMERGENCY_FALLBACK_ITEMS.slice();
      source = 'FALLBACK_INTERNAL';
    }

    const bundle = {
      source: source,
      kode_unit_surat: kodeUnit,
      total: items.length,
      items: items
    };

    memoryCatalog = bundle;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: bundle }));
    } catch (e) {}

    return bundle;
  }

  /**
   * Pencarian & pemeringkatan lokal cepat kode klasifikasi Permendagri 83/2022
   */
  function searchLocal(items, query, groupPrefix, limit) {
    const q = String(query || '').toLowerCase().trim();
    const gp = String(groupPrefix || 'ALL').trim();
    const tokens = q.split(/[\s,.;:!?()\/\-]+/).filter(function (w) { return w.length >= 2; });

    const filtered = (items || []).filter(function (it) {
      if (gp !== 'ALL' && String(it.kode).indexOf(gp) !== 0) return false;
      return true;
    });

    if (!q) {
      return filtered.slice(0, limit || 60).map(function (it) { return { score: 1, item: it }; });
    }

    const scored = filtered.map(function (it) {
      const kLow = String(it.kode).toLowerCase();
      const uLow = String(it.uraian).toLowerCase();
      const gLow = String(it.kelompok).toLowerCase();
      const kwLow = String(it.kata_kunci).toLowerCase();
      const hay = kLow + ' ' + uLow + ' ' + gLow + ' ' + kwLow;

      let score = 0;
      if (kLow === q) score += 30;
      else if (kLow.indexOf(q) === 0) score += 16;
      if (uLow.indexOf(q) !== -1) score += 12;

      tokens.forEach(function (t) {
        if (kLow.indexOf(t) !== -1) score += 8;
        if (kwLow.indexOf(t) !== -1) score += 6;
        if (uLow.indexOf(t) !== -1) score += 5;
        if (gLow.indexOf(t) !== -1) score += 2;
        else if (hay.indexOf(t) !== -1) score += 1;
      });

      return { score: score, item: it };
    }).filter(function (s) { return s.score > 0; });

    scored.sort(function (a, b) {
      return b.score - a.score || a.item.kode.localeCompare(b.item.kode);
    });

    return scored.slice(0, limit || 40);
  }

  /**
   * Asisten AI Pencari Kode Klasifikasi Permendagri 83/2022
   * Memanfaatkan endpoint Cloudflare Worker AI yang sudah ada (zero-redeploy)
   * dengan cadangan peringkat lokal otomatis jika Worker sedang sibuk.
   */
  async function askAI(queryText, catalogBundle, docContext) {
    const q = String(queryText || '').trim();
    const items = (catalogBundle && catalogBundle.items) || [];
    const ctx = docContext || {};

    const combinedQuery = [q, ctx.jenis || '', ctx.klaster || '', ctx.subUnit || ''].join(' ').trim();
    let ranked = searchLocal(items, combinedQuery, 'ALL', 45);
    if (ranked.length < 15) {
      // Tambah kandidat kesehatan & umum agar AI tetap punya konteks luas
      const extra = items.filter(function (it) {
        return !ranked.some(function (r) { return r.item.kode === it.kode; });
      }).slice(0, 45 - ranked.length).map(function (it) { return { score: 0, item: it }; });
      ranked = ranked.concat(extra);
    }

    const candidatesPayload = ranked.map(function (r) {
      const it = r.item;
      return {
        doc_id: it.kode,
        nomor_dokumen: it.kode,
        judul_dokumen: it.uraian,
        jenis_dokumen: 'Kode Klasifikasi Permendagri 83/2022',
        klaster: it.kelompok,
        sub_unit_program: it.kata_kunci,
        status: 'AKTIF',
        klasifikasi: 'BIASA'
      };
    });

    const aiPrompt =
      '[TUGAS: Pilih 3 sampai 5 KODE KLASIFIKASI SURAT PERMENDAGRI NO. 83 TAHUN 2022 paling tepat dari daftar candidates. ' +
      'Masukkan kode klasifikasi terbaik ke recommended_doc_ids (urutan dari paling relevan), dan jelaskan singkat alasan pemilihannya di answer.] ' +
      'Dokumen yang dicari kodenya: "' + q + '"' +
      (ctx.jenis ? ' | Jenis: ' + ctx.jenis : '') +
      (ctx.klaster ? ' | Unit: ' + ctx.klaster : '') +
      (ctx.subUnit ? ' / ' + ctx.subUnit : '');

    let workerRes = null;
    try {
      const user = JDIH.Auth.getUser();
      workerRes = await JDIH.API.callAIWorker({
        query: aiPrompt,
        tahun: JDIH.State.activeYear || new Date().getFullYear(),
        standard_id: 'PERMENDAGRI_83_2022',
        role: user ? user.role : 'ADMIN',
        candidates: candidatesPayload
      });
    } catch (e) {
      workerRes = { ok: true, provider: 'client_fallback', data: null };
    }

    const aiData = workerRes && workerRes.data ? workerRes.data : null;
    const provider = (workerRes && workerRes.provider) || 'client_fallback';
    let recommendations = [];

    if (aiData && Array.isArray(aiData.recommended_doc_ids) && aiData.recommended_doc_ids.length > 0) {
      recommendations = aiData.recommended_doc_ids
        .map(function (code) {
          const clean = String(code || '').trim().toLowerCase();
          return items.find(function (it) { return it.kode.toLowerCase() === clean; });
        })
        .filter(Boolean);
    }

    if (recommendations.length === 0) {
      recommendations = ranked.slice(0, 6).map(function (r) { return r.item; });
    }

    const answer = (aiData && aiData.answer)
      ? aiData.answer
      : ('Berikut ' + recommendations.length + ' rekomendasi kode klasifikasi Permendagri 83/2022 paling cocok untuk "' + q + '". Klik kode untuk melihat pratinjau nomor surat.');

    return {
      provider: provider,
      answer: answer,
      recommendations: recommendations.slice(0, 6)
    };
  }

  /**
   * Modal Pemilih Kode Klasifikasi Permendagri 83/2022 + Asisten AI + Generator Nomor Fallback
   * opts: { judul, jenis, klaster, subUnit, tahun, onApply(resultObj) }
   */
  async function openPickerModal(opts) {
    const U = JDIH.Utils;
    const cfg = Object.assign({
      judul: '',
      jenis: '',
      klaster: '',
      subUnit: '',
      tahun: JDIH.State.activeYear || new Date().getFullYear(),
      onApply: null
    }, opts || {});

    U.setLoading(true, 'Memuat referensi Kode Klasifikasi Permendagri 83/2022...');
    const catalog = await loadCatalog(false);
    U.setLoading(false);

    let modal = document.getElementById('klasifikasiPickerModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'klasifikasiPickerModal';
      modal.className = 'modal-backdrop';
      modal.style.zIndex = '1250';
      document.body.appendChild(modal);
    }

    const kodeUnit = catalog.kode_unit_surat || DEFAULT_UNIT_CODE;
    const tahun = Number(cfg.tahun || new Date().getFullYear());
    const initQuery = [cfg.judul, cfg.subUnit].filter(Boolean).join(' ').trim();

    let selectedItem = null;
    let activeGroup = 'ALL';

    const sourceLabel = catalog.source === 'DATABASE_SHEET'
      ? 'Master Database Custom (' + catalog.total + ' kode)'
      : 'CSV Permendagri 83/2022 (' + catalog.total + ' kode)';

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header">',
      '    <div>',
      '      <h3 style="margin:0;">🏷️ Fallback Nomor Baku — Klasifikasi Surat Permendagri 83/2022</h3>',
      '      <div style="font-size:11.5px;opacity:0.9;">Format: <code>{Klasifikasi}/{Nomor Urut}/' + U.escapeHtml(kodeUnit) + '/' + tahun + '</code> • Sumber: ' + U.escapeHtml(sourceLabel) + '</div>',
      '    </div>',
      '    <button type="button" class="modal-close" id="closeKlasModal">&times;</button>',
      '  </div>',
      '  <div class="modal-body">',
      '    <div style="padding:10px 12px;border-radius:8px;background:linear-gradient(135deg,#f0f9ff 0%,#ecfeff 100%);border:1px solid #7dd3fc;margin-bottom:12px;">',
      '      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">',
      '        <strong style="font-size:13px;color:var(--primary);">✨ Asisten AI Pencari Kode Klasifikasi Permendagri</strong>',
      '        <span class="form-hint" style="margin:0;">Ketik judul/isi dokumen lalu klik Tanya AI</span>',
      '      </div>',
      '      <div style="display:flex;gap:6px;">',
      '        <input type="text" id="klasAiInput" class="input" placeholder="Contoh: SOP Cuci Tangan PPI, SK Tim Mutu, KAK Imunisasi, atau PKS Limbah B3..." value="' + U.escapeHtml(initQuery) + '" autocomplete="off">',
      '        <button type="button" class="btn btn-primary btn-sm" id="btnKlasAskAi" style="white-space:nowrap;">✨ Tanya AI</button>',
      '      </div>',
      '      <div id="klasAiOutput" class="hidden" style="margin-top:8px;"></div>',
      '    </div>',

      '    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">',
      '      <button type="button" class="btn btn-primary btn-xs klas-grp-btn" data-grp="ALL">Semua (' + catalog.total + ')</button>',
      '      <button type="button" class="btn btn-outline btn-xs klas-grp-btn" data-grp="400.7">400.7 Kesehatan</button>',
      '      <button type="button" class="btn btn-outline btn-xs klas-grp-btn" data-grp="000">000 Umum &amp; Ortala</button>',
      '      <button type="button" class="btn btn-outline btn-xs klas-grp-btn" data-grp="100">100 Hukum / SK / PKS</button>',
      '      <button type="button" class="btn btn-outline btn-xs klas-grp-btn" data-grp="800">800 Kepegawaian</button>',
      '      <button type="button" class="btn btn-outline btn-xs klas-grp-btn" data-grp="900">900 Keuangan / BLUD</button>',
      '      <button type="button" class="btn btn-outline btn-xs klas-grp-btn" data-grp="500">500 &amp; 700 SPBE/Audit</button>',
      '    </div>',

      '    <div class="form-group" style="margin-bottom:8px;">',
      '      <input type="text" id="klasFilterInput" class="input" placeholder="Saring cepat daftar kode atau uraian (misal: 400.7.14, ppi, gizi, ugd, blud)...">',
      '    </div>',

      '    <div id="klasListBox" class="bulk-check-list" style="max-height:220px;margin-bottom:12px;"></div>',

      '    <div style="padding:12px;border-radius:8px;background:#f8fafc;border:1px solid var(--border);">',
      '      <div style="font-weight:700;color:var(--primary);margin-bottom:8px;">Pratinjau Penyusunan Nomor Fallback Baku</div>',
      '      <div class="form-grid-3">',
      '        <div class="form-group" style="margin-bottom:6px;">',
      '          <label class="form-label">Kode Klasifikasi Terpilih *</label>',
      '          <input type="text" id="klasSelectedCode" class="input" placeholder="Misal: 400.7.14.3">',
      '        </div>',
      '        <div class="form-group" style="margin-bottom:6px;">',
      '          <label class="form-label">Nomor Urut (Kosongkan = Otomatis)</label>',
      '          <input type="number" id="klasCustomUrut" class="input" min="1" placeholder="Auto berikutnya">',
      '        </div>',
      '        <div class="form-group" style="margin-bottom:6px;">',
      '          <label class="form-label">Kode Unit &amp; Tahun</label>',
      '          <input type="text" class="input" disabled value="' + U.escapeHtml(kodeUnit + '/' + tahun) + '">',
      '        </div>',
      '      </div>',
      '      <div id="klasPreviewText" style="padding:8px 10px;border-radius:6px;background:#ecfdf5;border:1px solid #86efac;color:#065f46;font-family:monospace;font-size:13.5px;font-weight:700;">Pilih kode klasifikasi di atas untuk melihat pratinjau nomor surat...</div>',
      '    </div>',
      '  </div>',
      '  <div class="modal-footer">',
      '    <button type="button" class="btn btn-outline" id="cancelKlasModal">Batal</button>',
      '    <button type="button" class="btn btn-primary" id="btnApplyKlasFallback">✅ Buat &amp; Terapkan Nomor Fallback</button>',
      '  </div>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');

    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeKlasModal').addEventListener('click', closeFn);
    modal.querySelector('#cancelKlasModal').addEventListener('click', closeFn);

    const codeInp = modal.querySelector('#klasSelectedCode');
    const urutInp = modal.querySelector('#klasCustomUrut');
    const previewEl = modal.querySelector('#klasPreviewText');
    const filterInp = modal.querySelector('#klasFilterInput');
    const listBox = modal.querySelector('#klasListBox');
    const aiInp = modal.querySelector('#klasAiInput');
    const aiBtn = modal.querySelector('#btnKlasAskAi');
    const aiOut = modal.querySelector('#klasAiOutput');

    function updatePreview() {
      const code = codeInp.value.trim();
      if (!code) {
        previewEl.textContent = 'Pilih kode klasifikasi di atas untuk melihat pratinjau nomor surat...';
        return;
      }
      const urutVal = urutInp.value.trim();
      const seqLabel = urutVal ? String(parseInt(urutVal, 10) || 1).padStart(3, '0') : '[AUTO]';
      const uraianTxt = (selectedItem && selectedItem.kode === code) ? ('  —  ' + selectedItem.uraian) : '';
      previewEl.textContent = code + '/' + seqLabel + '/' + kodeUnit + '/' + tahun + uraianTxt;
    }

    function pickItem(item) {
      selectedItem = item;
      codeInp.value = item.kode;
      updatePreview();
      paintList();
    }

    function paintList() {
      const q = filterInp.value.trim();
      let itemsToSearch = catalog.items;
      if (activeGroup === '500') {
        itemsToSearch = catalog.items.filter(function (it) {
          return it.kode.indexOf('500') === 0 || it.kode.indexOf('700') === 0;
        });
      }
      const grpForFn = (activeGroup === '500') ? 'ALL' : activeGroup;
      const matches = searchLocal(itemsToSearch, q, grpForFn, 80);

      if (matches.length === 0) {
        listBox.innerHTML = '<div style="padding:16px;text-align:center;color:var(--text-muted);font-size:13px;">Tidak ada kode klasifikasi cocok dengan kata kunci tersebut.</div>';
        return;
      }

      const curCode = codeInp.value.trim();
      listBox.innerHTML = matches.map(function (m) {
        const it = m.item;
        const isSel = curCode && curCode.toLowerCase() === it.kode.toLowerCase();
        return '<div class="bulk-check-row" data-pick-kode="' + U.escapeHtml(it.kode) + '" style="' + (isSel ? 'background:#dcfce7;border-left:4px solid #16a34a;' : '') + '">' +
          '<div style="min-width:95px;"><code>' + U.escapeHtml(it.kode) + '</code></div>' +
          '<div style="flex:1;">' +
          '  <div style="font-weight:700;font-size:13px;color:var(--primary);">' + U.escapeHtml(it.uraian) + '</div>' +
          '  <div class="form-hint">' + U.escapeHtml(it.kelompok) + (it.kata_kunci ? ' • ' + U.escapeHtml(it.kata_kunci) : '') + '</div>' +
          '</div>' +
          '<button type="button" class="btn ' + (isSel ? 'btn-success' : 'btn-outline') + ' btn-xs">' + (isSel ? '✓ Dipilih' : 'Pilih') + '</button>' +
          '</div>';
      }).join('');

      listBox.querySelectorAll('[data-pick-kode]').forEach(function (row) {
        row.addEventListener('click', function () {
          const hit = catalog.items.find(function (x) { return x.kode === row.dataset.pickKode; });
          if (hit) pickItem(hit);
        });
      });
    }

    async function runAiLookup() {
      const q = aiInp.value.trim();
      if (!q) {
        U.showToast('Ketik judul atau topik dokumen yang ingin dicarikan kode klasifikasinya.', 'warning');
        aiInp.focus();
        return;
      }
      aiBtn.disabled = true;
      aiBtn.textContent = '⏳ Mencari...';
      aiOut.innerHTML = '<div class="form-hint">⏳ AI sedang mencocokkan dokumen dengan tabel Permendagri 83/2022...</div>';
      aiOut.classList.remove('hidden');

      try {
        const res = await askAI(q, catalog, cfg);
        const provBadge = res.provider && res.provider !== 'client_fallback'
          ? '<span class="badge badge-draf" style="margin-left:6px;">AI: ' + U.escapeHtml(res.provider) + '</span>'
          : '<span class="badge badge-rdows" style="margin-left:6px;">Pencocokan Cerdas Lokal</span>';

        const chipsHtml = res.recommendations.map(function (it) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 9px;border-radius:6px;background:#ffffff;border:1px solid #cbd5e1;">' +
            '<div><code>' + U.escapeHtml(it.kode) + '</code> <strong style="font-size:12.5px;color:var(--primary);">' + U.escapeHtml(it.uraian) + '</strong>' +
            '<div class="form-hint">' + U.escapeHtml(it.kelompok) + '</div></div>' +
            '<button type="button" class="btn btn-primary btn-xs" style="white-space:nowrap;" data-ai-kode="' + U.escapeHtml(it.kode) + '">✅ Pilih Kode</button>' +
            '</div>';
        }).join('');

        aiOut.innerHTML = '<div style="font-size:12.5px;line-height:1.45;margin-bottom:6px;">' +
          U.escapeHtml(res.answer).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>') +
          provBadge + '</div><div style="display:flex;flex-direction:column;gap:5px;">' + chipsHtml + '</div>';

        aiOut.querySelectorAll('button[data-ai-kode]').forEach(function (b) {
          b.addEventListener('click', function () {
            const hit = catalog.items.find(function (x) { return x.kode === b.dataset.aiKode; });
            if (hit) {
              pickItem(hit);
              U.showToast('Kode ' + hit.kode + ' dipilih. Klik "Buat & Terapkan Nomor Fallback" untuk mengambil nomor urut.', 'success');
            }
          });
        });

        // Otomatis sorot rekomendasi teratas pada pratinjau jika user belum memilih kode apa pun
        if (!codeInp.value.trim() && res.recommendations[0]) {
          pickItem(res.recommendations[0]);
        }
      } finally {
        aiBtn.disabled = false;
        aiBtn.textContent = '✨ Tanya AI';
      }
    }

    modal.querySelectorAll('.klas-grp-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        activeGroup = b.dataset.grp;
        modal.querySelectorAll('.klas-grp-btn').forEach(function (x) {
          x.classList.toggle('btn-primary', x === b);
          x.classList.toggle('btn-outline', x !== b);
        });
        paintList();
      });
    });

    filterInp.addEventListener('input', paintList);
    codeInp.addEventListener('input', updatePreview);
    urutInp.addEventListener('input', updatePreview);

    aiBtn.addEventListener('click', runAiLookup);
    aiInp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        runAiLookup();
      }
    });

    modal.querySelector('#btnApplyKlasFallback').addEventListener('click', async function () {
      const code = codeInp.value.trim();
      if (!code) {
        U.showToast('Pilih atau ketik Kode Klasifikasi Permendagri terlebih dahulu.', 'warning');
        codeInp.focus();
        return;
      }

      const btn = this;
      btn.disabled = true;
      U.setLoading(true, 'Menghitung nomor urut berikutnya di server...');
      try {
        const res = await JDIH.API.call('generate_fallback_number', {
          jenis_dokumen: cfg.jenis,
          klasifikasi_kode: code,
          nomor_urut: urutInp.value.trim() || null
        });
        if (typeof cfg.onApply === 'function') {
          cfg.onApply(res);
        }
        closeFn();
      } catch (err) {
        U.showToast(err.message || 'Gagal menyusun nomor fallback.', 'error');
      } finally {
        U.setLoading(false);
        btn.disabled = false;
      }
    });

    paintList();
    updatePreview();

    // Jika judul dokumen sudah diisi di form, langsung bantu saring daftar awal
    if (cfg.judul) {
      filterInp.value = cfg.judul.split(/\s+/).slice(0, 2).join(' ');
      paintList();
    }
  }

  JDIH.Klasifikasi = {
    loadCatalog: loadCatalog,
    clearCache: clearCache,
    searchLocal: searchLocal,
    askAI: askAI,
    openPickerModal: openPickerModal,
    parseCsvText: parseCsvText
  };
})(window);
