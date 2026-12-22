/**
 * ============================================================================
 * FILE: laporan/laporan-ecosystem-hook.js (Versi Utuh v4.6.5)
 * Native Binding Generator Laporan Kegiatan (jdih/laporan/) ke Ekosistem JDIH
 * TANPA mengubah 5 file JS inti maupun style.css (100% kompatibel CSV v1-v3):
 *   1. ZERO DUPLIKASI CSV: Mengalihkan loadAllRelationalCSVsFromAssets() agar
 *      membaca langsung 13 file CSV terpusat dari JDIH Edge Cache L2 / GAS
 *      (PKMGeneratorBridge.getSmartToolsIndex()) — tanpa folder assets/*.csv!
 *   2. Pemilih 72 Laporan Monev & RTL Wajib dari Matriks 20 Kelompok (Slot #13)
 *      langsung di dalam Modal AI Assistant + data Indikator Kinerja Merah live
 *   3. Sinkronisasi Kop 2 Baris, Kepala Puskesmas, NIP, Kode Surat Permendagri
 *      (#lapNomorLengkap), Tahun Server, Daftar Pegawai (+ auto-NIP) & Klaster ILP
 *   4. Sandbox UU PDP ketat untuk Role TAMU (isolasi localStorage + bersihkan
 *      PII bawaan di lapState & T10_FILE_KEPEGAWAIAN) serta sensor NIP SURVEYOR
 *   5. Penjagaan SSO pada runAiAssistant() & dukungan sync 1-klik dari laci JDIH
 * ============================================================================
 */

(function (global) {
  'use strict';

  const SSO_KEY = 'PKM_ECOSYSTEM_SESSION';
  const NEUTRAL_SANDBOX_LOGO_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">' +
    '<rect x="6" y="6" width="108" height="108" rx="14" fill="#f8fafc" stroke="#94a3b8" stroke-width="3" stroke-dasharray="6,4"/>' +
    '<text x="60" y="55" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="bold" fill="#475569">LOGO</text>' +
    '<text x="60" y="74" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#64748b">INSTANSI</text>' +
    '</svg>'
  );

  let selectedMatriksKode = '';
  let selectedMatriksItemIdx = '0';
  let jdihCatalogHydrated = false;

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

  function lowerKeys(obj) {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach(function (k) {
      const lk = String(k).replace(/^\uFEFF/, '').trim().toLowerCase();
      out[lk] = obj[k] !== undefined && obj[k] !== null ? String(obj[k]).trim() : '';
    });
    return out;
  }

  function readSsoToken() {
    try {
      const raw = localStorage.getItem(SSO_KEY);
      if (!raw) return '';
      const obj = JSON.parse(raw);
      if (!obj || !obj.token || (obj.expires_at && Date.now() > Number(obj.expires_at))) return '';
      return String(obj.token);
    } catch (e) {
      return '';
    }
  }

  function extractKotaFromKop(kop) {
    const k = String((kop && kop.kecamatan_kab) || '').trim();
    if (k) {
      const parts = k.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      if (parts.length >= 2) return parts[1];
    }
    const pemda = String((kop && kop.pemerintah_daerah) || '').trim();
    const m = pemda.match(/(?:KABUPATEN|KOTA)\s+(.+)$/i);
    if (m && m[1]) {
      return m[1].toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }
    return '';
  }

  /* ==========================================================================
   * 1. HIDRASI 13 CSV TERPUSAT JDIH -> relationalDB (MENGGANTIKAN assets/*.csv)
   *    Dioverride sinkron sebelum DOMContentLoaded agar tidak ada request 404
   * ========================================================================== */

  function hydrateRelationalDbFromJdihBridge() {
    const B = global.PKMGeneratorBridge;
    const idx = B && typeof B.getSmartToolsIndex === 'function' ? B.getSmartToolsIndex() : null;
    if (!idx || !Array.isArray(idx.masterList) || idx.masterList.length === 0) {
      return false;
    }

    const db = global.relationalDB;
    if (!db) return false;

    db.masterRows = [];
    db.mappingById = {};
    db.klasterByKey = {};
    db.babByKey = {};

    idx.masterList.forEach(function (rawM) {
      const m = lowerKeys(rawM);
      if (!m.id_katalog) return;
      db.masterRows.push(m);

      const idUp = m.id_katalog.toUpperCase();

      // Slot #02 Mapping ILP x Akreditasi
      const rawMp = idx.mappingByKatalog && idx.mappingByKatalog[idUp];
      if (rawMp) {
        db.mappingById[m.id_katalog] = lowerKeys(rawMp);
      }

      // Slot #03-#07 Klaster ILP (cocokkan persis dengan kunci rebuildUnifiedCatalog)
      const klRefUp = String(m.id_klaster_ref || '').toUpperCase();
      const rawKl = (klRefUp && idx.klasterByRef && idx.klasterByRef[klRefUp]) ||
        (idx.klasterByKatalog && idx.klasterByKatalog[idUp]) || null;
      if (rawKl) {
        db.klasterByKey[(m.file_klaster_csv || '') + '::' + (m.id_klaster_ref || '')] = lowerKeys(rawKl);
      }

      // Slot #08-#12 Bab I-V Akreditasi
      const babRefUp = String(m.id_bab_ref || '').toUpperCase();
      const rawBb = (babRefUp && idx.babByRef && idx.babByRef[babRefUp]) ||
        (idx.babByKatalog && idx.babByKatalog[idUp]) || null;
      if (rawBb) {
        db.babByKey[(m.file_bab_csv || '') + '::' + (m.id_bab_ref || '')] = lowerKeys(rawBb);
      }
    });

    const loadedCount = Number(idx.totalModules || 12);
    db.loadedFilesCount = loadedCount;
    db.sourceMode = 'jdih_l2';

    if (typeof global.rebuildUnifiedCatalog === 'function') global.rebuildUnifiedCatalog();
    if (typeof global.updateCatalogStatusPill === 'function') {
      global.updateCatalogStatusPill('JDIH (' + loadedCount + ' CSV • ' + db.unifiedList.length + ' EP)', true);
    }
    if (typeof global.notifyCatalogReady === 'function') global.notifyCatalogReady();
    jdihCatalogHydrated = true;
    return true;
  }

  // Override loadAllRelationalCSVsFromAssets() sebelum DOMContentLoaded
  global.loadAllRelationalCSVsFromAssets = function () {
    if (hydrateRelationalDbFromJdihBridge()) return;
    // Belum selesai bootstrap SSO -> tampilkan status menunggu tanpa fetch assets/*.csv lokal
    if (typeof global.updateCatalogStatusPill === 'function') {
      global.updateCatalogStatusPill('Sinkron 13 CSV JDIH...', true);
    }
    if (typeof global.rebuildUnifiedCatalog === 'function') global.rebuildUnifiedCatalog();
    if (typeof global.notifyCatalogReady === 'function') global.notifyCatalogReady();
  };

  async function refreshLaporanCsvFromJdih() {
    const btn = document.getElementById('btnLapRefreshJdihCsv');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Memuat...';
    }
    try {
      const B = global.PKMGeneratorBridge;
      if (B && typeof B.refreshSmartTools === 'function') {
        await B.refreshSmartTools();
      }
      const ok = hydrateRelationalDbFromJdihBridge();
      renderLapMatriksAiSlot();
      if (!ok && typeof global.updateCatalogStatusPill === 'function') {
        global.updateCatalogStatusPill('CSV JDIH Kosong', false);
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-arrows-rotate"></i> Segarkan JDIH';
      }
    }
  }

  global.refreshLaporanCsvFromJdih = refreshLaporanCsvFromJdih;

  /* ==========================================================================
   * 2. SINKRONISASI KOP, PEGAWAI, KODE PERMENDAGRI & SANDBOX UU PDP (3 ROLE)
   * ========================================================================== */

  function scrubDeepForTamu(obj) {
    if (typeof obj === 'string') {
      return obj
        .replace(/UPTD\s+PUSKESMAS\s+JAMBESARI/gi, 'UPTD PUSKESMAS ...')
        .replace(/Anwar\s+Hidayat,\s*Amd\.Kep/gi, '[Nama Penanggung Jawab]')
        .replace(/Anwar\s+Hidayat/gi, '[Nama Penanggung Jawab]')
        .replace(/drg\.\s*Noeri\s+Rustianti/gi, '[Nama Kepala Puskesmas]')
        .replace(/19811230\s*200312\s*1\s*002/g, '[NIP Penanggung Jawab]')
        .replace(/19761018\s*200604\s*2\s*015/g, '[NIP Pimpinan]')
        .replace(/430\.9\.3\.15/g, '000.0.0.0')
        .replace(/Kabupaten\s+Bondowoso/gi, 'Kabupaten ...');
    }
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) obj[i] = scrubDeepForTamu(obj[i]);
      return obj;
    }
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach(function (k) { obj[k] = scrubDeepForTamu(obj[k]); });
      return obj;
    }
    return obj;
  }

  function applyEcosystemContextToLaporan(detail) {
    if (!detail || !detail.authenticated || !detail.context) return;
    const ctx = detail.context;
    const mode = ctx.mode || 'INTERNAL_FULL';
    const kop = ctx.kop || {};
    const tahunAktif = String(ctx.tahun_aktif || new Date().getFullYear());
    const lap = typeof global.getActiveLap === 'function' ? global.getActiveLap() : global.lapState;

    if (mode === 'TAMU_SANDBOX') {
      // Isolasi localStorage agar akun Tamu tidak membaca/menimpa draf internal
      if (typeof global.LOCAL_STORAGE_KEY === 'string' && global.LOCAL_STORAGE_KEY.indexOf('_TAMU') === -1) {
        global.LOCAL_STORAGE_KEY = global.LOCAL_STORAGE_KEY + '_TAMU';
      }
      setVal('cfgPemda', 'PEMERINTAH KABUPATEN / KOTA ...');
      setVal('cfgDinas', 'DINAS KESEHATAN');
      setVal('cfgPuskesmas', 'UPTD PUSKESMAS ...');
      setVal('cfgAlamat1', 'Jl. ...');
      setVal('cfgAlamat2', 'Telepon (...), Laman ..., Pos-el ...');
      setVal('cfgKota', '...');
      setVal('cfgKaPuskesmas', '[Nama Kepala Puskesmas]');
      setVal('cfgNipKa', '[NIP Pimpinan]');
      global.customLogoDataUrl = NEUTRAL_SANDBOX_LOGO_SVG;

      if (lap) {
        scrubDeepForTamu(lap);
        lap.tahunLaporan = tahunAktif;
        lap.namaPenyusun = '[Nama Penanggung Jawab]';
        lap.nipPenyusun = '[NIP Penanggung Jawab]';
      }
      if (global.smartToolStateStore) scrubDeepForTamu(global.smartToolStateStore);
      if (global.SMART_TOOLS_DEF && global.SMART_TOOLS_DEF.T10_FILE_KEPEGAWAIAN) {
        scrubDeepForTamu(global.SMART_TOOLS_DEF.T10_FILE_KEPEGAWAIAN.defaultRows);
      }
    } else if (mode === 'SURVEYOR_PREVIEW') {
      if (kop.pemerintah_daerah) setVal('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setVal('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setVal('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.alamat_kantor) setVal('cfgAlamat1', [kop.alamat_kantor, kop.kecamatan_kab, kop.kode_pos].filter(Boolean).join(', '));
      const cleanWeb = String(kop.website_resmi || '').replace(/^https?:\/\//i, '');
      const line2 = [kop.telepon ? ('Telepon ' + kop.telepon) : '', cleanWeb ? ('Laman ' + cleanWeb) : '', kop.email_resmi ? ('Pos-el ' + kop.email_resmi) : ''].filter(Boolean).join(', ');
      if (line2) setVal('cfgAlamat2', line2);
      const kota = extractKotaFromKop(kop);
      if (kota) setVal('cfgKota', kota);
      if (kop.kepala_nama) setVal('cfgKaPuskesmas', kop.kepala_nama);
      setVal('cfgNipKa', '[Disensor — Mode Surveyor UU PDP]');
      if (lap) {
        lap.tahunLaporan = tahunAktif;
        lap.nipPenyusun = '[Disensor — Mode Surveyor]';
      }
    } else {
      // INTERNAL_FULL
      if (kop.pemerintah_daerah) setVal('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setVal('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setVal('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.alamat_kantor) setVal('cfgAlamat1', [kop.alamat_kantor, kop.kecamatan_kab, kop.kode_pos].filter(Boolean).join(', '));
      const cleanWeb = String(kop.website_resmi || '').replace(/^https?:\/\//i, '');
      const line2 = [kop.telepon ? ('Telepon ' + kop.telepon) : '', cleanWeb ? ('Laman ' + cleanWeb) : '', kop.email_resmi ? ('Pos-el ' + kop.email_resmi) : ''].filter(Boolean).join(', ');
      if (line2) setVal('cfgAlamat2', line2);
      const kota = extractKotaFromKop(kop);
      if (kota) setVal('cfgKota', kota);
      if (kop.kepala_nama) setVal('cfgKaPuskesmas', kop.kepala_nama);
      if (kop.kepala_nip) setVal('cfgNipKa', kop.kepala_nip);

      if (lap) {
        lap.tahunLaporan = tahunAktif;
        if (!lap.isManualPeriode && global.PERIOD_META && global.PERIOD_META[lap.periodType]) {
          lap.periodeLabel = global.PERIOD_META[lap.periodType].buildLabel(lap.periodSub, tahunAktif, lap.tanggal);
        }
      }
      populatePegawaiAndKlasterDatalists(ctx);
    }

    // Hidrasi 13 CSV JDIH (jika kosong, coba refresh L2 1x otomatis)
    if (!hydrateRelationalDbFromJdihBridge()) {
      const B = global.PKMGeneratorBridge;
      if (B && typeof B.refreshSmartTools === 'function') {
        B.refreshSmartTools().then(function () {
          hydrateRelationalDbFromJdihBridge();
          renderLapMatriksAiSlot();
        }).catch(function () {});
      }
    }

    mountNomorPermendagriHelper();
    if (typeof global.loadLapFormFromState === 'function') global.loadLapFormFromState();
    if (typeof global.renderSmartToolUI === 'function') global.renderSmartToolUI();
    if (typeof global.updatePreview === 'function') global.updatePreview();
    renderLapMatriksAiSlot();
  }

  function populatePegawaiAndKlasterDatalists(ctx) {
    const dlPeg = document.getElementById('lapPegawaiSuggest');
    if (dlPeg && Array.isArray(ctx.pegawai)) {
      dlPeg.innerHTML = ctx.pegawai.map(function (p) {
        return '<option value="' + esc(p.nama_lengkap) + '">' + esc((p.jabatan || '') + (p.nip ? ' • NIP ' + p.nip : '')) + '</option>';
      }).join('');

      const inpNama = document.getElementById('lapNamaPenyusun');
      if (inpNama && !inpNama._pkmNipBound) {
        inpNama.addEventListener('change', function () {
          const val = String(inpNama.value || '').trim().toLowerCase();
          const found = (ctx.pegawai || []).find(function (p) { return String(p.nama_lengkap || '').trim().toLowerCase() === val; });
          const lap = typeof global.getActiveLap === 'function' ? global.getActiveLap() : global.lapState;
          if (found && lap) {
            if (found.nip) {
              setVal('lapNipPenyusun', found.nip);
              lap.nipPenyusun = found.nip;
            }
            if (found.jabatan && !lap.jabatanPenyusun) {
              setVal('lapJabatanPenyusun', found.jabatan);
              lap.jabatanPenyusun = found.jabatan;
            }
            if (typeof global.updatePreview === 'function') global.updatePreview('ttd-akhir');
          }
        });
        inpNama._pkmNipBound = true;
      }
    }

    const dlKl = document.getElementById('lapKlasterSuggest');
    if (dlKl && Array.isArray(ctx.org_units)) {
      const names = Array.from(new Set(ctx.org_units.map(function (u) { return String(u.nama_unit || '').trim(); }).filter(Boolean)));
      dlKl.innerHTML = names.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
    }
  }

  /* ==========================================================================
   * 3. TOMBOL PILIH KODE PERMENDAGRI LANGSUNG KE #lapNomorLengkap
   * ========================================================================== */

  function mountNomorPermendagriHelper() {
    const grp = document.getElementById('lapNomorGroup');
    if (!grp || document.getElementById('btnLapPickPermendagri')) return;
    const wrap = grp.querySelector('.lap-nomor-wrap');
    if (!wrap) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnLapPickPermendagri';
    btn.className = 'btn btn-xs btn-outline';
    btn.style.cssText = 'width:auto; white-space:nowrap; height:32px;';
    btn.title = 'Pilih kode klasifikasi surat Permendagri 83/2022';
    btn.innerHTML = '<i class="fa-solid fa-book"></i> Kode';
    btn.addEventListener('click', function () {
      if (global.PKMGeneratorAdapter) global.PKMGeneratorAdapter.openDrawer('surat');
    });
    wrap.appendChild(btn);

    if (!document._lapKlasListenerAttached) {
      document.addEventListener('click', function (e) {
        const useBtn = e.target && e.target.closest && e.target.closest('#pkmGaDrawer button[data-ga-usek]');
        if (!useBtn) return;
        const kode = String(useBtn.dataset.gaUsek || '').trim();
        if (!kode) return;
        const B = global.PKMGeneratorBridge;
        const lap = typeof global.getActiveLap === 'function' ? global.getActiveLap() : global.lapState;
        const curNo = String((lap && lap.nomorLengkap) || '').split('/');
        const urut = (curNo.length >= 2 && curNo[1]) ? curNo[1] : '001';
        const tahun = (lap && lap.tahunLaporan) || String(new Date().getFullYear());
        const formatted = (B && typeof B.formatNomorSurat === 'function')
          ? B.formatNomorSurat(kode, urut, tahun)
          : (kode + '/' + urut + '/430.9.3.15/' + tahun);
        setVal('lapNomorLengkap', formatted);
        if (typeof global.updateActiveField === 'function') global.updateActiveField('nomorLengkap', formatted, 'kop-cover');
      });
      document._lapKlasListenerAttached = true;
    }
  }

  /* ==========================================================================
   * 4. PEMILIH 72 LAPORAN MONEV & RTL (MATRIKS SLOT #13) DI MODAL AI
   * ========================================================================== */

  function applyMatriksLaporanToAi(matriksRow, chosenItem, modeAction) {
    if (!matriksRow) return;
    const isRevise = modeAction === 'revise';
    if (typeof global.setAiActionMode === 'function') {
      global.setAiActionMode(isRevise ? 'revise' : 'generate');
    }

    const B = global.PKMGeneratorBridge;
    const ctx = (B && B.getContext()) || {};
    const isTamu = ctx.mode === 'TAMU_SANDBOX';
    const regEkst = splitBulletLines(matriksRow.SDCA_Regulasi_Eksternal);
    const regSk = splitBulletLines(matriksRow.SDCA_Regulasi_Internal_SK);
    const regPlan = splitBulletLines(matriksRow.PDCA_Analisis_Masalah_Input_Plan);
    const regKapKak = splitBulletLines(matriksRow.PDCA_KAP_Pasangan_Pedoman).concat(splitBulletLines(matriksRow.PDCA_KAK_Pasangan_Panduan));
    const regMonev = splitBulletLines(matriksRow.PDCA_Laporan_Monev_dan_RTL);

    const lines = isRevise
      ? [
          'AUDIT, ANALISIS & LENGKAPI LAPORAN AKTIF BERDASARKAN MATRIKS TERPADU AKREDITASI ILP × SDCA-PDCA [' + matriksRow.Kode + ']:',
          '- Kelompok Klaster ILP : ' + (matriksRow.Kelompok_Klaster_ILP || '-'),
          '- Cakupan Bab Akreditasi : ' + (matriksRow.Cakupan_Bab_Akreditasi || '-'),
          '- Target Laporan Monev & RTL di Matriks : ' + (chosenItem || regMonev.join('; ')),
          '- Payung Regulasi Eksternal & SK : ' + regEkst.concat(regSk).join('; '),
          '- Keterkaitan KAP/KAK & RUK/RPK : ' + regKapKak.join('; '),
          'INSTRUKSI: Baca seluruh angka pada Tabel Utama aktif, pertajam Ringkasan Analisis & Catatan LP/LS, lalu pastikan seluruh temuan/gap memiliki akar masalah 5 Whys, RTL/Realisasi TL konkret, dan Hasil Monitoring TL yang memenuhi standar akreditasi di atas.'
        ]
      : [
          'SUSUN LAPORAN MONEV & RTL LENGKAP SESUAI MATRIKS TERPADU AKREDITASI ILP × SDCA-PDCA [' + matriksRow.Kode + ']:',
          '- Target Laporan Monev : ' + (chosenItem || 'Laporan Monev Kelompok ' + matriksRow.Kode),
          '- Kelompok Klaster ILP : ' + (matriksRow.Kelompok_Klaster_ILP || '-'),
          '- Cakupan Bab Akreditasi : ' + (matriksRow.Cakupan_Bab_Akreditasi || '-'),
          '- Regulasi Eksternal & SK Payung : ' + regEkst.concat(regSk).join('; '),
          '- Input Masalah / Baseline Plan : ' + (regPlan.join('; ') || '-'),
          '- Pasangan KAP/KAK Acuan : ' + (regKapKak.join('; ') || '-'),
          'Isi data Tabel Utama (Smart Tool aktif) secara realistis, susun Ringkasan Analisis, Catatan Pelaksanaan/LP-LS, Matriks RTL/TL, dan Matriks Hasil Monitoring TL yang berkesinambungan.'
        ];

    if (!isTamu && ctx.kinerja_ringkas && Array.isArray(ctx.kinerja_ringkas.indikator_merah) && ctx.kinerja_ringkas.indikator_merah.length > 0) {
      const topMerah = ctx.kinerja_ringkas.indikator_merah.slice(0, 6).map(function (m) {
        return '[' + m.jenis + '] ' + m.nama + ' (Target ' + m.target + ', Capaian ' + m.capaian + '%)';
      });
      lines.push('- Data Indikator Kinerja Puskesmas Belum Tercapai (Live Server): ' + topMerah.join('; '));
    }

    const ta = document.getElementById('aiPromptInput');
    if (ta) { ta.value = lines.join('\n'); ta.focus(); }

    if (typeof global.setAiStatus === 'function') {
      global.setAiStatus(
        'is-success',
        '<i class="fa-solid fa-circle-check"></i> Mode <strong>' + (isRevise ? 'Analisis &amp; Lengkapi Aktif' : 'Buat Laporan Baru') +
        '</strong> siap dengan acuan Matriks <strong>[' + esc(matriksRow.Kode) + ']</strong>' +
        (chosenItem ? ' — <em>' + esc(chosenItem) + '</em>' : '') + '. Klik <strong>Proses dengan AI</strong> di kanan bawah.'
      );
    }
  }

  function renderLapMatriksAiSlot() {
    const slot = document.getElementById('lapMatriksAiSlot');
    if (!slot) return;
    const B = global.PKMGeneratorBridge;
    const matriksList = (B && typeof B.getMatriksDokumen === 'function') ? B.getMatriksDokumen() : [];

    if (matriksList.length > 0 && (!selectedMatriksKode || !matriksList.some(function (x) { return x.Kode === selectedMatriksKode; }))) {
      selectedMatriksKode = matriksList[0].Kode;
      selectedMatriksItemIdx = '0';
    }

    const curMatriks = matriksList.find(function (x) { return x.Kode === selectedMatriksKode; }) || null;
    const monevItems = curMatriks ? splitBulletLines(curMatriks.PDCA_Laporan_Monev_dan_RTL) : [];

    if (matriksList.length === 0) {
      slot.innerHTML = [
        '<div style="background:#fffbeb;border:1.5px solid #fcd34d;border-radius:9px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
        '  <span style="font-size:11.5px;color:#92400e;"><strong>📋 Matriks 20 Kelompok (Slot #13 — 72 Laporan Monev)</strong> belum terbaca di cache browser.</span>',
        '  <button type="button" class="btn btn-xs btn-outline" id="btnLapMxRefreshL2" style="width:auto;">🔄 Segarkan 13 CSV JDIH</button>',
        '</div>'
      ].join('');
      const bRef = slot.querySelector('#btnLapMxRefreshL2');
      if (bRef) bRef.addEventListener('click', refreshLaporanCsvFromJdih);
      return;
    }

    slot.innerHTML = [
      '<div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:9px;padding:9px 11px;">',
      '  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">',
      '    <strong style="font-size:11.8px;color:#166534;">📋 Pilih Laporan Monev &amp; RTL dari Matriks 20 Kelompok (Slot #13 — 72 Laporan Wajib)</strong>',
      '    <span style="font-size:10.8px;color:#15803d;font-weight:700;">' + esc(curMatriks ? curMatriks.Cakupan_Bab_Akreditasi : '') + '</span>',
      '  </div>',
      '  <div style="display:grid;grid-template-columns:1fr 1.15fr;gap:6px;margin-bottom:7px;">',
      '    <div>',
      '      <label style="font-size:10.8px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">1. Kelompok Klaster ILP (20):</label>',
      '      <select id="lapMxGroupSel" style="font-size:11.5px;padding:4px 6px;">',
             matriksList.map(function (r) {
               return '<option value="' + esc(r.Kode) + '"' + (r.Kode === selectedMatriksKode ? ' selected' : '') + '>[' + esc(r.Kode) + '] ' + esc(r.Cakupan_Bab_Akreditasi) + ' — ' + esc(String(r.Kelompok_Klaster_ILP || '').slice(0, 34)) + '</option>';
             }).join(''),
      '      </select>',
      '    </div>',
      '    <div>',
      '      <label style="font-size:10.8px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">2. Pilih Target Laporan (' + monevItems.length + ' laporan):</label>',
      '      <select id="lapMxItemSel" style="font-size:11.5px;padding:4px 6px;">',
             monevItems.map(function (it, i) {
               return '<option value="' + i + '"' + (String(i) === String(selectedMatriksItemIdx) ? ' selected' : '') + '>' + esc(it) + '</option>';
             }).join(''),
      '        <option value="ALL"' + (selectedMatriksItemIdx === 'ALL' ? ' selected' : '') + '>— Seluruh Cakupan Laporan Kelompok [' + esc(selectedMatriksKode) + '] —</option>',
      '      </select>',
      '    </div>',
      '  </div>',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">',
      '    <button type="button" class="btn btn-xs btn-primary" id="btnLapMxCreate" style="width:auto;">✨ Buat / Isi Baru dari Matriks</button>',
      '    <button type="button" class="btn btn-xs btn-outline" id="btnLapMxRevise" style="width:auto;border-color:#15803d !important;color:#166534;">🧪 Uji &amp; Lengkapi Laporan Aktif</button>',
      '    <button type="button" class="btn btn-xs btn-ghost" id="btnLapMxDrawer" style="width:auto;margin-left:auto;">👁️ Detail Matriks</button>',
      '  </div>',
      '</div>'
    ].join('');

    const grpSel = slot.querySelector('#lapMxGroupSel');
    const itemSel = slot.querySelector('#lapMxItemSel');
    if (grpSel) grpSel.addEventListener('change', function () { selectedMatriksKode = this.value; selectedMatriksItemIdx = '0'; renderLapMatriksAiSlot(); });
    if (itemSel) itemSel.addEventListener('change', function () { selectedMatriksItemIdx = this.value; });

    const getChosen = function () {
      if (selectedMatriksItemIdx === 'ALL') return '';
      return monevItems[Number(selectedMatriksItemIdx)] || monevItems[0] || '';
    };

    const btnCreate = slot.querySelector('#btnLapMxCreate');
    if (btnCreate && curMatriks) btnCreate.addEventListener('click', function () { applyMatriksLaporanToAi(curMatriks, getChosen(), 'generate'); });

    const btnRev = slot.querySelector('#btnLapMxRevise');
    if (btnRev && curMatriks) btnRev.addEventListener('click', function () { applyMatriksLaporanToAi(curMatriks, getChosen(), 'revise'); });

    const btnDr = slot.querySelector('#btnLapMxDrawer');
    if (btnDr) btnDr.addEventListener('click', function () { if (global.PKMGeneratorAdapter) global.PKMGeneratorAdapter.openDrawer('matriks'); });
  }

  /* ==========================================================================
   * 5. PATCH MODAL AI & PENJAGAAN SSO PADA runAiAssistant() + SINKRON LACI JDIH
   * ========================================================================== */

  function patchAiFunctions() {
    if (typeof global.openAiModal === 'function' && !global.openAiModal._pkmLapPatched) {
      const origOpen = global.openAiModal;
      global.openAiModal = function () {
        const res = origOpen.apply(this, arguments);
        renderLapMatriksAiSlot();
        return res;
      };
      global.openAiModal._pkmLapPatched = true;
    }

    if (typeof global.runAiAssistant === 'function' && !global.runAiAssistant._pkmLapSsoGuard) {
      const origRun = global.runAiAssistant;
      global.runAiAssistant = function () {
        if (!readSsoToken()) {
          alert('Sesi SSO tidak aktif. Silakan masuk ulang melalui Portal SSO untuk menggunakan AI Assistant.');
          return;
        }
        return origRun.apply(this, arguments);
      };
      global.runAiAssistant._pkmLapSsoGuard = true;
    }
  }

  // Jika user memilih Katalog SmartTools dari laci samping JDIH, langsung sinkronkan ke Langkah 1!
  global.addEventListener('pkm-smarttool-selected', function (e) {
    const joined = e.detail;
    if (!joined || !joined.id_katalog) return;
    if (!jdihCatalogHydrated) hydrateRelationalDbFromJdihBridge();
    const sel = document.getElementById('lapTopikPanduan');
    if (sel) {
      if (typeof global.clearCatalogSearch === 'function') global.clearCatalogSearch();
      const bF = document.getElementById('lapBidangFilter');
      if (bF) bF.value = 'all';
      if (typeof global.onCatalogFilterChange === 'function') global.onCatalogFilterChange();
      sel.value = joined.id_katalog;
      if (typeof global.renderGuidanceDetails === 'function') global.renderGuidanceDetails();
    }
  });

  global.addEventListener('pkm-matriks-selected', function (e) {
    if (e.detail && e.detail.Kode) {
      selectedMatriksKode = String(e.detail.Kode);
      selectedMatriksItemIdx = '0';
      renderLapMatriksAiSlot();
    }
  });

  global.addEventListener('pkm-generator-ready', function (e) {
    applyEcosystemContextToLaporan(e.detail);
    patchAiFunctions();
  });

  document.addEventListener('DOMContentLoaded', function () {
    patchAiFunctions();
    setTimeout(function () {
      if (global.PKMGeneratorBridge && global.PKMGeneratorBridge.getContext()) {
        applyEcosystemContextToLaporan({
          authenticated: true,
          context: global.PKMGeneratorBridge.getContext()
        });
      }
    }, 450);
  });
})(window);
