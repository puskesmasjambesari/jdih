/**
 * ============================================================================
 * FILE: sop/sop-ecosystem-hook.js (Versi Utuh v4.6.5 — Native Binding + 90 SOP Matriks)
 * Menghubungkan Generator SOP AP (jdih/sop/) tanpa mengubah script.js/style.css:
 *   1. Sinkronisasi Kop Instansi, Kepala Puskesmas, NIP, Kode Surat & Tahun Server
 *   2. Sandbox UU PDP ketat untuk Role TAMU & sensor NIP untuk Role SURVEYOR
 *   3. Tombol "Kode" Permendagri langsung mengisi #inpKodeDepan SOP
 *   4. Modal Asisten AI diperkaya 2 jalur acuan:
 *      - Jalur A: Pemilih 20 Kelompok Matriks Dokumen (Slot #13) + 90 SOP Wajib
 *        dengan 2 aksi instan: "✨ Buat SOP Baru" & "🧪 Uji / Audit SOP Aktif"
 *      - Jalur B: Pemilih 63 Katalog SmartTools Relasional (Slot #01-#12)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const NEUTRAL_SANDBOX_LOGO_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">' +
    '<rect x="6" y="6" width="108" height="108" rx="14" fill="#f8fafc" stroke="#94a3b8" stroke-width="3" stroke-dasharray="6,4"/>' +
    '<text x="60" y="55" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="bold" fill="#475569">LOGO</text>' +
    '<text x="60" y="74" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#64748b">INSTANSI</text>' +
    '</svg>'
  );

  let activeSmartTool = null;
  let selectedMatriksKode = '';
  let selectedMatriksSopIdx = '0';

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = String(val === undefined || val === null ? '' : val);
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function splitBulletLines(text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(function (ln) { return ln.trim().replace(/^[-•*]\s*/, '').trim(); })
      .filter(Boolean);
  }

  function applyEcosystemContextToSop(detail) {
    if (!detail || !detail.authenticated || !detail.context) return;
    const ctx = detail.context;
    const mode = ctx.mode || 'INTERNAL_FULL';
    const kop = ctx.kop || {};
    const tahunAktif = String(ctx.tahun_aktif || new Date().getFullYear());

    if (mode === 'TAMU_SANDBOX') {
      setVal('cfgPemda', 'PEMERINTAH KABUPATEN / KOTA ...');
      setVal('cfgDinas', 'DINAS KESEHATAN ...');
      setVal('cfgPuskesmas', 'UPTD PUSKESMAS ...');
      setVal('cfgKaPuskesmas', '[Nama Kepala Puskesmas]');
      setVal('cfgNipKa', '[NIP Pimpinan]');
      setVal('inpKodeUnit', 'SOP/000.0.0.0');
      setVal('inpTahun', tahunAktif);
      global.customLogoDataUrl = NEUTRAL_SANDBOX_LOGO_SVG;
    } else if (mode === 'SURVEYOR_PREVIEW') {
      if (kop.pemerintah_daerah) setVal('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setVal('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setVal('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.kepala_nama) setVal('cfgKaPuskesmas', kop.kepala_nama);
      setVal('cfgNipKa', '[Disensor — Mode Surveyor UU PDP]');
      setVal('inpKodeUnit', 'SOP/' + (kop.kode_instansi_surat || '430.9.3.15'));
      setVal('inpTahun', tahunAktif);
    } else {
      if (kop.pemerintah_daerah) setVal('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setVal('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setVal('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.kepala_nama) setVal('cfgKaPuskesmas', kop.kepala_nama);
      if (kop.kepala_nip) setVal('cfgNipKa', kop.kepala_nip);
      if (kop.kode_instansi_surat) setVal('inpKodeUnit', 'SOP/' + kop.kode_instansi_surat);
      setVal('inpTahun', tahunAktif);
      populatePelaksanaDatalist(ctx);
    }

    if (typeof global.syncNomorSOPFromParts === 'function') global.syncNomorSOPFromParts(false);
    else if (typeof global.updatePreview === 'function') global.updatePreview();

    mountNomorPermendagriHelper();
    renderSmartToolsAiBar();
  }

  function populatePelaksanaDatalist(ctx) {
    const dl = document.getElementById('sopPelaksanaSuggest');
    if (!dl || !ctx) return;
    const set = new Set();
    (ctx.org_units || []).forEach(function (u) { if (u && u.nama_unit) set.add(String(u.nama_unit).trim()); });
    (ctx.pegawai || []).forEach(function (p) { if (p && p.jabatan) set.add(String(p.jabatan).trim()); });
    dl.innerHTML = Array.from(set).sort().map(function (label) {
      return '<option value="' + label.replace(/"/g, '&quot;') + '">';
    }).join('');
  }

  /* ==========================================================================
   * 1. TOMBOL PILIH KODE PERMENDAGRI LANGSUNG KE #inpKodeDepan
   * ========================================================================== */

  function mountNomorPermendagriHelper() {
    const grp = document.getElementById('sopNomorGroup');
    if (!grp || document.getElementById('btnSopPickPermendagri')) return;
    const wrap = grp.querySelector('.nomor-final-wrap');
    if (!wrap) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnSopPickPermendagri';
    btn.className = 'btn btn-sm btn-outline';
    btn.style.cssText = 'width:auto; white-space:nowrap;';
    btn.title = 'Pilih kode klasifikasi nomor surat Permendagri 83/2022';
    btn.innerHTML = '<i class="fa-solid fa-book"></i> Kode';
    btn.addEventListener('click', function () {
      if (global.PKMGeneratorAdapter) global.PKMGeneratorAdapter.openDrawer('surat');
    });
    wrap.appendChild(btn);

    if (!document._sopKlasListenerAttached) {
      document.addEventListener('click', function (e) {
        const useBtn = e.target && e.target.closest && e.target.closest('#pkmGaDrawer button[data-ga-usek]');
        if (!useBtn) return;
        const kode = String(useBtn.dataset.gaUsek || '').trim();
        if (!kode) return;
        setVal('inpKodeDepan', kode);
        if (typeof global.syncNomorSOPFromParts === 'function') global.syncNomorSOPFromParts(false);
      });
      document._sopKlasListenerAttached = true;
    }
  }

  /* ==========================================================================
   * 2. TERAPKAN ACUAN MATRIKS 20 KELOMPOK & 90 SOP KE MODAL AI (BUAT / UJI)
   * ========================================================================== */

  function injectDasarHukumSafe(linesArr, maxAdd) {
    if (!Array.isArray(global.dasarHukumList) || !linesArr.length) return 0;
    let added = 0;
    const lim = maxAdd || 5;
    linesArr.forEach(function (reg) {
      if (added >= lim) return;
      if (typeof global.isPermenpan35 === 'function' && global.isPermenpan35(reg)) return;
      const exists = global.dasarHukumList.some(function (d) { return d.toLowerCase() === reg.toLowerCase(); });
      if (!exists) {
        global.dasarHukumList.push(reg);
        added++;
      }
    });
    if (added > 0 && typeof global.renderTags === 'function') {
      global.renderTags();
      if (typeof global.updatePreview === 'function') global.updatePreview();
    }
    return added;
  }

  function applyMatriksSopToAi(matriksRow, sopText, actionMode) {
    if (!matriksRow) return;
    const isAudit = actionMode === 'revise';
    const cleanTitle = sopText ? sopText.replace(/^SOP\s*[\d.]+\s*[:\-–]\s*/i, '').trim() : '';

    // Pindahkan tab mode AI otomatis ('create' vs 'revise')
    if (typeof global.setAIMode === 'function') {
      global.setAIMode(isAudit ? 'revise' : 'create');
    }

    // Pada mode Buat Baru, perbarui judul SOP & lengkapi Dasar Hukum otomatis
    const regEkst = splitBulletLines(matriksRow.SDCA_Regulasi_Eksternal);
    const regSk = splitBulletLines(matriksRow.SDCA_Regulasi_Internal_SK);
    if (!isAudit) {
      if (cleanTitle) {
        setVal('inpJudul', cleanTitle);
        if (typeof global.updatePreview === 'function') global.updatePreview();
      }
      injectDasarHukumSafe(regEkst, 5);
    }

    const activeJudul = (document.getElementById('inpJudul') && document.getElementById('inpJudul').value) || '-';
    const promptLines = isAudit
      ? [
          'UJI KEPATUHAN & REVISI SOP AKTIF ("' + activeJudul + '") BERDASARKAN MATRIKS TERPADU AKREDITASI ILP × SDCA-PDCA [' + matriksRow.Kode + ']:',
          '- Kelompok Klaster ILP : ' + (matriksRow.Kelompok_Klaster_ILP || '-'),
          '- Cakupan Bab Akreditasi : ' + (matriksRow.Cakupan_Bab_Akreditasi || '-'),
          '- Target SOP Acuan di Matriks : ' + (sopText || 'Seluruh cakupan SOP kelompok ' + matriksRow.Kode),
          '- Regulasi Eksternal Wajib (pastikan Dasar Hukum mutakhir & TANPA PermenPANRB 35/2012): ' + (regEkst.join('; ') || '-'),
          '- SK Kepala Puskesmas Payung Hukum : ' + (regSk.join('; ') || '-'),
          '- Pedoman & Panduan Terkait : ' + splitBulletLines(matriksRow.SDCA_Pedoman).concat(splitBulletLines(matriksRow.SDCA_Panduan)).join('; '),
          '- Bukti Pelaksanaan / Monev PDCA yang harus tercermin di Output & Pencatatan : ' + splitBulletLines(matriksRow.PDCA_Laporan_Monev_dan_RTL).join('; '),
          'INSTRUKSI AUDIT & PERBAIKAN: Periksa kesesuaian SOP aktif (serta dokumen referensi terlampir bila ada) terhadap standar di atas. Perbaiki Dasar Hukum, Keterkaitan, Kualifikasi, Peralatan, Pencatatan, serta lengkapi/rapikan alur langkah & titik keputusan (flowchart) agar 100% memenuhi standar surveior akreditasi tanpa langkah yatim.'
        ]
      : [
          'BUAT SOP AP PUSKESMAS LENGKAP SESUAI MATRIKS TERPADU AKREDITASI ILP × SDCA-PDCA [' + matriksRow.Kode + ']:',
          '- Judul SOP Target : ' + (sopText || ('SOP Klaster ' + matriksRow.Kode)),
          '- Kelompok Klaster ILP : ' + (matriksRow.Kelompok_Klaster_ILP || '-'),
          '- Cakupan Bab Akreditasi : ' + (matriksRow.Cakupan_Bab_Akreditasi || '-'),
          '- Regulasi Eksternal Acuan (masukkan ke Dasar Hukum, DILARANG memasukkan PermenPANRB 35/2012): ' + (regEkst.join('; ') || '-'),
          '- SK Kepala Puskesmas Payung : ' + (regSk.join('; ') || '-'),
          '- Pedoman & Panduan Induk : ' + splitBulletLines(matriksRow.SDCA_Pedoman).concat(splitBulletLines(matriksRow.SDCA_Panduan)).join('; '),
          '- SOP Lain Serumpun (untuk kolom Keterkaitan) : ' + splitBulletLines(matriksRow.SDCA_SOP_dan_Daftar_Tilik).filter(function (x) { return x !== sopText; }).join('; '),
          '- Bukti Monev / Pencatatan Wajib (PDCA) : ' + splitBulletLines(matriksRow.PDCA_Laporan_Monev_dan_RTL).join('; '),
          'Susun langkah operasional rinci dari awal hingga selesai beserta titik keputusan (belah ketupat) logis, mutu baku realistis, dan nama pelaksana singkat sesuai struktur ILP.'
        ];

    const ta = document.getElementById('inpAIPrompt');
    if (ta) {
      ta.value = promptLines.join('\n');
      ta.focus();
    }

    if (typeof global.showAIStatus === 'function') {
      global.showAIStatus(
        'success',
        '<i class="fa-solid fa-circle-check"></i> Mode <strong>' + (isAudit ? 'Uji &amp; Revisi SOP Aktif' : 'Buat SOP Baru') +
        '</strong> siap dengan acuan Matriks <strong>[' + esc(matriksRow.Kode) + ']</strong>' +
        (sopText ? ' — <em>' + esc(sopText) + '</em>' : '') +
        '. Klik <strong>Jalankan AI Gemini</strong> di kanan bawah.'
      );
    }
  }

  /* ==========================================================================
   * 3. TERAPKAN ACUAN 63 KATALOG SMARTTOOLS KE MODAL AI
   * ========================================================================== */

  function applySmartToolToSopFormAndPrompt(joined) {
    if (!joined || !joined.master) return;
    const m = joined.master || {}, b = joined.bab || {}, k = joined.klaster || {}, mp = joined.mapping || {};
    const B = global.PKMGeneratorBridge;
    const ctx = (B && B.getContext()) || {};
    const isTamu = ctx.mode === 'TAMU_SANDBOX';

    const rawReg = String(b.regulasi_lengkap || m.regulasi_inti || '').trim();
    if (rawReg) {
      injectDasarHukumSafe(rawReg.split(/[;|\n]+/).map(function (x) { return x.trim(); }).filter(Boolean), 4);
    }

    const lines = [
      'Susun / uji SOP AP Puskesmas mengacu Katalog SmartTools ' + m.id_katalog + ' (' + m.nama_laporan + ').',
      '- Klaster & Unit: ' + (m.label_klaster || '-') + ' / ' + (m.unit_tim || '-'),
      '- Standar Akreditasi: ' + m.bab + ' ' + m.ep_kode + ' (RDOWS: ' + m.kode_rdows + ')',
      '- Pokok Pikiran Kunci: ' + (b.pokok_pikiran_kunci || '-'),
      '- Standar Operasional Ideal: ' + (k.standar_ideal_operasional || '-'),
      '- Tahapan Pelaksanaan Ideal: ' + (k.tahapan_pelaksanaan_ideal || '-'),
      '- Bukti Dokumen (D) Wajib: ' + (b.bukti_d_wajib || '-'),
      '- Hindari Jebakan Surveior: ' + (b.jebakan_surveior || '-'),
      '- Keterkaitan LP/LS: ' + (mp.klaster_pendukung_lp || '-') + ' | ' + (mp.mitra_lintas_sektor_ls || '-')
    ];

    if (!isTamu && Array.isArray(ctx.jdih_docs_ringkas) && ctx.jdih_docs_ringkas.length > 0) {
      const krit = String(m.kriteria || '').toLowerCase();
      const relDocs = ctx.jdih_docs_ringkas.filter(function (d) {
        return krit && String(d.ep || '').toLowerCase().indexOf(krit) !== -1;
      }).slice(0, 5);
      if (relDocs.length > 0) {
        lines.push('- Referensi Dokumen JDIH Aktif Terkait: ' + relDocs.map(function (d) { return d.jenis + ' ' + d.nomor + ' (' + d.judul + ')'; }).join('; '));
      }
    }

    const ta = document.getElementById('inpAIPrompt');
    if (ta) { ta.value = lines.join('\n'); ta.focus(); }

    if (typeof global.showAIStatus === 'function') {
      global.showAIStatus(
        'success',
        '<i class="fa-solid fa-circle-check"></i> Acuan SmartTools <strong>' + esc(m.id_katalog) + '</strong> (' + esc(m.bab + ' ' + m.ep_kode) + ') disisipkan ke Prompt AI &amp; Dasar Hukum SOP.'
      );
    }
  }

  /* ==========================================================================
   * 4. RENDER PANEL PEMILIH MATRIKS 20 KELOMPOK (90 SOP) + 63 SMARTTOOLS DI MODAL AI
   * ========================================================================== */

  function renderSmartToolsAiBar() {
    const slot = document.getElementById('sopSmartToolsAiSlot');
    if (!slot) return;

    const B = global.PKMGeneratorBridge;
    const matriksList = (B && typeof B.getMatriksDokumen === 'function') ? B.getMatriksDokumen() : [];
    const selSt = activeSmartTool;
    const mSt = selSt && selSt.master;

    if (matriksList.length > 0 && (!selectedMatriksKode || !matriksList.some(function (x) { return x.Kode === selectedMatriksKode; }))) {
      selectedMatriksKode = matriksList[0].Kode;
      selectedMatriksSopIdx = '0';
    }

    const curMatriks = matriksList.find(function (x) { return x.Kode === selectedMatriksKode; }) || null;
    const sopItems = curMatriks ? splitBulletLines(curMatriks.SDCA_SOP_dan_Daftar_Tilik) : [];

    const matriksBlockHtml = matriksList.length > 0
      ? [
          '<div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:9px;padding:10px 12px;margin-bottom:8px;">',
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">',
          '    <strong style="font-size:12px;color:#166534;">📋 Pilih SOP dari Matriks 20 Kelompok Dokumen Akreditasi (Slot #13 — 90 SOP Wajib)</strong>',
          '    <span style="font-size:11px;color:#15803d;font-weight:700;">' + esc(curMatriks ? curMatriks.Cakupan_Bab_Akreditasi : '') + '</span>',
          '  </div>',
          '  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:7px;">',
          '    <div>',
          '      <label style="font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">1. Kelompok Klaster ILP / Bab (20):</label>',
          '      <select id="sopMxGroupSel" style="font-size:11.8px;padding:5px 7px;">',
                 matriksList.map(function (r) {
                   const shortKl = String(r.Kelompok_Klaster_ILP || '').slice(0, 44);
                   return '<option value="' + esc(r.Kode) + '"' + (r.Kode === selectedMatriksKode ? ' selected' : '') + '>[' + esc(r.Kode) + '] ' + esc(r.Cakupan_Bab_Akreditasi) + ' — ' + esc(shortKl) + '</option>';
                 }).join(''),
          '      </select>',
          '    </div>',
          '    <div>',
          '      <label style="font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">2. Pilih SOP Spesifik (' + sopItems.length + ' SOP di kelompok ini):</label>',
          '      <select id="sopMxItemSel" style="font-size:11.8px;padding:5px 7px;">',
                 sopItems.map(function (s, i) {
                   return '<option value="' + i + '"' + (String(i) === String(selectedMatriksSopIdx) ? ' selected' : '') + '>' + esc(s) + '</option>';
                 }).join(''),
          '        <option value="ALL"' + (selectedMatriksSopIdx === 'ALL' ? ' selected' : '') + '>— Seluruh Cakupan SOP Kelompok [' + esc(selectedMatriksKode) + '] —</option>',
          '      </select>',
          '    </div>',
          '  </div>',
          '  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">',
          '    <button type="button" class="btn btn-sm btn-primary" id="btnSopMxCreate" style="width:auto;">✨ Buat SOP Baru dari Matriks</button>',
          '    <button type="button" class="btn btn-sm btn-outline" id="btnSopMxAudit" style="width:auto;border-color:#15803d !important;color:#166534;">🧪 Uji &amp; Revisi SOP Aktif vs Matriks</button>',
          '    <button type="button" class="btn btn-sm btn-ghost" id="btnSopMxOpenDrawer" style="width:auto;margin-left:auto;">👁️ Lihat Detail SK/Pedoman/Panduan</button>',
          '  </div>',
          '</div>'
        ].join('')
      : [
          '<div style="background:#fffbeb;border:1.5px solid #fcd34d;border-radius:9px;padding:9px 11px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
          '  <div style="font-size:11.8px;color:#92400e;"><strong>📋 Matriks 20 Dokumen Akreditasi (Slot #13)</strong> belum terbaca di cache lokal browser.</div>',
          '  <button type="button" class="btn btn-sm btn-outline" id="btnSopMxRefreshL2" style="width:auto;">🔄 Segarkan Data L2</button>',
          '</div>'
        ].join('');

    const stBlockHtml = [
      '<div style="background:#f0f9ff;border:1.5px solid #bae6fd;border-radius:9px;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
      '  <div style="font-size:12px;color:#0f4c5c;min-width:0;flex:1;">',
      (mSt
        ? '<strong>🧩 Katalog 63 SmartTools Aktif:</strong> <code>' + esc(mSt.id_katalog) + '</code> — ' + esc(mSt.nama_laporan) + ' <span style="color:#475569;">(' + esc(mSt.bab + ' ' + mSt.ep_kode) + ')</span>'
        : '<strong>🧩 Katalog 63 SmartTools (ILP × EP Akreditasi):</strong> Opsional pilih acuan EP &amp; Jebakan Surveior.'),
      '  </div>',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '    <button type="button" class="btn btn-sm btn-outline" id="btnSopPickStModal" style="width:auto;">🔍 Pilih 63 Katalog</button>',
      (mSt ? '    <button type="button" class="btn btn-sm btn-primary" id="btnSopApplySt" style="width:auto;">✨ Terapkan</button>' : ''),
      '  </div>',
      '</div>'
    ].join('');

    slot.innerHTML = matriksBlockHtml + stBlockHtml;

    // Bind event Matriks 20 Kelompok
    const grpSel = slot.querySelector('#sopMxGroupSel');
    const itemSel = slot.querySelector('#sopMxItemSel');
    if (grpSel) {
      grpSel.addEventListener('change', function () {
        selectedMatriksKode = this.value;
        selectedMatriksSopIdx = '0';
        renderSmartToolsAiBar();
      });
    }
    if (itemSel) {
      itemSel.addEventListener('change', function () { selectedMatriksSopIdx = this.value; });
    }

    const getChosenSopText = function () {
      if (selectedMatriksSopIdx === 'ALL') return '';
      return sopItems[Number(selectedMatriksSopIdx)] || sopItems[0] || '';
    };

    const btnCreate = slot.querySelector('#btnSopMxCreate');
    if (btnCreate && curMatriks) {
      btnCreate.addEventListener('click', function () { applyMatriksSopToAi(curMatriks, getChosenSopText(), 'create'); });
    }
    const btnAudit = slot.querySelector('#btnSopMxAudit');
    if (btnAudit && curMatriks) {
      btnAudit.addEventListener('click', function () { applyMatriksSopToAi(curMatriks, getChosenSopText(), 'revise'); });
    }
    const btnOpenDr = slot.querySelector('#btnSopMxOpenDrawer');
    if (btnOpenDr) {
      btnOpenDr.addEventListener('click', function () {
        if (global.PKMGeneratorAdapter) global.PKMGeneratorAdapter.openDrawer('matriks');
      });
    }
    const btnRefL2 = slot.querySelector('#btnSopMxRefreshL2');
    if (btnRefL2) {
      btnRefL2.addEventListener('click', async function () {
        btnRefL2.disabled = true;
        btnRefL2.textContent = '⏳ Menyegarkan...';
        try {
          if (B && typeof B.refreshSmartTools === 'function') await B.refreshSmartTools();
        } finally {
          renderSmartToolsAiBar();
        }
      });
    }

    // Bind event 63 Katalog SmartTools
    const pickBtn = slot.querySelector('#btnSopPickStModal');
    if (pickBtn) {
      pickBtn.addEventListener('click', function () {
        if (B && B.openSmartToolsPickerModal) {
          B.openSmartToolsPickerModal(function (joined) {
            activeSmartTool = joined;
            renderSmartToolsAiBar();
            applySmartToolToSopFormAndPrompt(joined);
          });
        }
      });
    }
    const applyBtn = slot.querySelector('#btnSopApplySt');
    if (applyBtn && selSt) {
      applyBtn.addEventListener('click', function () { applySmartToolToSopFormAndPrompt(selSt); });
    }
  }

  // Pastikan panel Matriks selalu segar setiap kali Modal AI dibuka
  function patchOpenAIModal() {
    if (typeof global.openAIModal === 'function' && !global.openAIModal._pkmV465Patched) {
      const origOpen = global.openAIModal;
      global.openAIModal = function () {
        const res = origOpen.apply(this, arguments);
        renderSmartToolsAiBar();
        return res;
      };
      global.openAIModal._pkmV465Patched = true;
    }
  }

  global.addEventListener('pkm-generator-ready', function (e) {
    applyEcosystemContextToSop(e.detail);
    patchOpenAIModal();
  });

  global.addEventListener('pkm-smarttool-selected', function (e) {
    activeSmartTool = e.detail || null;
    renderSmartToolsAiBar();
  });

  global.addEventListener('pkm-matriks-selected', function (e) {
    if (e.detail && e.detail.Kode) {
      selectedMatriksKode = String(e.detail.Kode);
      selectedMatriksSopIdx = '0';
      renderSmartToolsAiBar();
    }
  });

  document.addEventListener('DOMContentLoaded', function () {
    patchOpenAIModal();
    setTimeout(function () {
      if (global.PKMGeneratorBridge && global.PKMGeneratorBridge.getContext()) {
        applyEcosystemContextToSop({
          authenticated: true,
          context: global.PKMGeneratorBridge.getContext()
        });
      }
    }, 450);
  });
})(window);
