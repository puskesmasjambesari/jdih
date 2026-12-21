/**
 * ============================================================================
 * FILE: regulasi/regulasi-ecosystem-hook.js (Versi Utuh v4.6.5)
 * Native Binding Generator Regulasi (SK, Pedoman & Panduan) ke Ekosistem JDIH
 * TANPA mengubah presets.js, ui-builder.js, preview-engine.js, ai-assistant.js,
 * maupun style.css -> Menjamin 100% kompatibilitas file CSV lama (v2.1-v2.8).
 *
 * Fitur Terintegrasi:
 *   1. Sinkronisasi Kop 3 Baris, Kepala Puskesmas, Nama SK Lex Specialis
 *      (otomatis lepas gelar & huruf kapital), NIP, Kode Instansi & Tahun Server
 *   2. Sandbox UU PDP ketat untuk Role TAMU (bersihkan Kop, Logo, NIP, & nama
 *      pegawai bawaan pada form, skState, pedomanState & panduanState)
 *   3. Sensor NIP untuk Role SURVEYOR
 *   4. Tombol "Kode" Permendagri di form Nomor SK & Pedoman/Panduan
 *   5. Pemilih 122 Regulasi Wajib dari Matriks 20 Kelompok (Slot #13):
 *      - 38 SK Kepala Puskesmas
 *      - 27 Pedoman (otomatis bedakan Pedoman Pengorganisasian vs Pelayanan)
 *      - 57 Panduan
 *      dengan aksi instan "✨ Buat Baru dari Matriks" & "🧪 Uji/Revisi Aktif"
 *      di Modal AI Global maupun sisip acuan di Modal AI Per-BAB.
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
  let selectedRegKind = 'SK'; // 'SK' | 'PEDOMAN' | 'PANDUAN'
  let selectedMatriksItemIdx = '0';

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

  // Lepas gelar depan & belakang untuk Lex Specialis penandatangan SK (HURUF KAPITAL)
  function stripTitleForSK(fullName) {
    let s = String(fullName || '').trim();
    if (!s) return '';
    // Lepas gelar belakang setelah koma (misal ", S.KM., M.Kes")
    if (s.indexOf(',') !== -1) s = s.split(',')[0].trim();
    // Lepas gelar depan umum (dr., drg., H., Hj., Ns., Apt., Ir., Drs., Dra., Prof.)
    s = s.replace(/^(?:(?:prof|drg|dr|ns|apt|ir|drs|dra|hj|h|kh|ny|tn)\.\s*)+/gi, '').trim();
    return s.toUpperCase();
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

  function syncYearAndKodeUnitStates(kodeUnit, tahunAktif) {
    if (global.skState) {
      if (kodeUnit) global.skState.kodeUnit = kodeUnit;
      if (tahunAktif) global.skState.tahun = tahunAktif;
      if (!global.skState.isManualNomor && typeof global.assembleNomor === 'function') {
        global.skState.nomorLengkap = global.assembleNomor(
          global.skState.kodeDepan, global.skState.noUrut, global.skState.kodeUnit, global.skState.tahun
        );
      }
    }
    [global.pedomanState, global.panduanState].forEach(function (bk) {
      if (!bk) return;
      if (kodeUnit) bk.kodeUnit = kodeUnit;
      if (tahunAktif) {
        bk.tahun = tahunAktif;
        bk.tahunCover = tahunAktif;
      }
      if (!bk.isManualNomor && typeof global.assembleNomor === 'function') {
        bk.nomorLengkap = global.assembleNomor(bk.kodeDepan, bk.noUrut, bk.kodeUnit, bk.tahun);
      }
    });
  }

  function sanitizeBookStateForTamu(bk) {
    if (!bk) return;
    bk.subjudul = 'Integrasi Layanan Primer (ILP) UPTD Puskesmas ...';
    bk.namaPenyusun = '[Nama Penyusun]';
    bk.nipPenyusun = '[NIP Penyusun]';
    bk.kataPengantar = String(bk.kataPengantar || '').replace(/UPTD Puskesmas Jambesari/gi, 'UPTD Puskesmas ...');
  }

  function applyEcosystemContextToRegulasi(detail) {
    if (!detail || !detail.authenticated || !detail.context) return;
    const ctx = detail.context;
    const mode = ctx.mode || 'INTERNAL_FULL';
    const kop = ctx.kop || {};
    const tahunAktif = String(ctx.tahun_aktif || new Date().getFullYear());

    if (mode === 'TAMU_SANDBOX') {
      // Perlindungan UU PDP Ketat: bersihkan seluruh identitas & PII Puskesmas Jambesari
      setVal('cfgPemda', 'PEMERINTAH KABUPATEN / KOTA ...');
      setVal('cfgDinas', 'DINAS KESEHATAN');
      setVal('cfgPuskesmas', 'UPTD PUSKESMAS ...');
      setVal('cfgAlamat1', 'Jl. ...');
      setVal('cfgAlamat2', 'Telepon (...), Laman ...');
      setVal('cfgAlamat3', 'Pos-el ...');
      setVal('cfgKota', '...');
      setVal('cfgNamaSK', 'NAMA KEPALA PUSKESMAS');
      setVal('cfgKaPuskesmas', '[Nama Kepala Puskesmas]');
      setVal('cfgNipKa', '[NIP Pimpinan]');
      global.customLogoDataUrl = NEUTRAL_SANDBOX_LOGO_SVG;

      syncYearAndKodeUnitStates('000.0.0.0', tahunAktif);
      if (global.skState) {
        global.skState.judul = 'PENETAPAN TIM PENINGKATAN MUTU DAN KESELAMATAN PASIEN UPTD PUSKESMAS TAHUN ' + tahunAktif;
        if (global.skState.lampirans && global.skState.lampirans[0] && global.skState.lampirans[0].tables && global.skState.lampirans[0].tables[0]) {
          global.skState.lampirans[0].judul = 'SUSUNAN TIM PENINGKATAN MUTU DAN KESELAMATAN PASIEN UPTD PUSKESMAS TAHUN ' + tahunAktif;
          const rows = global.skState.lampirans[0].tables[0].rows;
          if (rows && rows[0]) rows[0][1] = '[Nama Ketua Tim Mutu]\nNIP. -';
        }
      }
      sanitizeBookStateForTamu(global.pedomanState);
      sanitizeBookStateForTamu(global.panduanState);
    } else if (mode === 'SURVEYOR_PREVIEW') {
      if (kop.pemerintah_daerah) setVal('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setVal('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setVal('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.alamat_kantor) {
        const addrFull = [kop.alamat_kantor, kop.kecamatan_kab, kop.kode_pos].filter(Boolean).join(', ');
        setVal('cfgAlamat1', addrFull);
      }
      if (kop.telepon || kop.website_resmi) {
        const cleanWeb = String(kop.website_resmi || '').replace(/^https?:\/\//i, '');
        setVal('cfgAlamat2', [kop.telepon ? ('Telepon ' + kop.telepon) : '', cleanWeb ? ('Laman ' + cleanWeb) : ''].filter(Boolean).join(', '));
      }
      if (kop.email_resmi) setVal('cfgAlamat3', 'Pos-el ' + kop.email_resmi);
      const kota = extractKotaFromKop(kop);
      if (kota) setVal('cfgKota', kota);
      if (kop.kepala_nama) {
        setVal('cfgKaPuskesmas', kop.kepala_nama);
        setVal('cfgNamaSK', stripTitleForSK(kop.kepala_nama));
      }
      setVal('cfgNipKa', '[Disensor — Mode Surveyor UU PDP]');
      syncYearAndKodeUnitStates(kop.kode_instansi_surat || '430.9.3.15', tahunAktif);
      [global.pedomanState, global.panduanState].forEach(function (bk) {
        if (bk) bk.nipPenyusun = '[Disensor — Mode Surveyor]';
      });
    } else {
      // INTERNAL_FULL (Karyawan / Admin / Super Admin)
      if (kop.pemerintah_daerah) setVal('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setVal('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setVal('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.alamat_kantor) {
        const addrFull = [kop.alamat_kantor, kop.kecamatan_kab, kop.kode_pos].filter(Boolean).join(', ');
        setVal('cfgAlamat1', addrFull);
      }
      if (kop.telepon || kop.website_resmi) {
        const cleanWeb = String(kop.website_resmi || '').replace(/^https?:\/\//i, '');
        const line2 = [kop.telepon ? ('Telepon ' + kop.telepon) : '', cleanWeb ? ('Laman ' + cleanWeb) : ''].filter(Boolean).join(', ');
        if (line2) setVal('cfgAlamat2', line2);
      }
      if (kop.email_resmi) setVal('cfgAlamat3', 'Pos-el ' + kop.email_resmi);
      const kota = extractKotaFromKop(kop);
      if (kota) setVal('cfgKota', kota);
      if (kop.kepala_nama) {
        setVal('cfgKaPuskesmas', kop.kepala_nama);
        setVal('cfgNamaSK', stripTitleForSK(kop.kepala_nama));
      }
      if (kop.kepala_nip) setVal('cfgNipKa', kop.kepala_nip);

      syncYearAndKodeUnitStates(kop.kode_instansi_surat || '430.9.3.15', tahunAktif);
      populatePegawaiDatalist(ctx);
    }

    if (typeof global.syncUIForCurrentMode === 'function') global.syncUIForCurrentMode();
    if (typeof global.updatePreview === 'function') global.updatePreview();

    mountNomorPermendagriButtons();
    renderRegulasiMatriksAiSlot();
    renderBabSmartToolsSlot();
  }

  function populatePegawaiDatalist(ctx) {
    const dl = document.getElementById('regPegawaiSuggest');
    if (!dl || !ctx || !Array.isArray(ctx.pegawai)) return;
    dl.innerHTML = ctx.pegawai.map(function (p) {
      return '<option value="' + esc(p.nama_lengkap) + '">' + esc((p.jabatan || '') + (p.nip ? ' • NIP ' + p.nip : '')) + '</option>';
    }).join('');

    // Otomatis isi NIP penyusun ketika memilih nama pegawai dari daftar
    const inpNama = document.getElementById('bookNamaPenyusun');
    if (inpNama && !inpNama._pkmNipBound) {
      inpNama.addEventListener('change', function () {
        const val = String(inpNama.value || '').trim().toLowerCase();
        const found = (ctx.pegawai || []).find(function (p) { return String(p.nama_lengkap || '').trim().toLowerCase() === val; });
        if (found && found.nip) {
          setVal('bookNipPenyusun', found.nip);
          if (typeof global.getActiveBook === 'function') {
            const bk = global.getActiveBook();
            bk.nipPenyusun = found.nip;
            if (found.jabatan && !bk.jabatanPenyusun) {
              bk.jabatanPenyusun = found.jabatan;
              setVal('bookJabatanPenyusun', found.jabatan);
            }
          }
          if (typeof global.updatePreview === 'function') global.updatePreview();
        }
      });
      inpNama._pkmNipBound = true;
    }
  }

  /* ==========================================================================
   * 1. TOMBOL PILIH KODE PERMENDAGRI PADA NOMOR SK & NOMOR PEDOMAN/PANDUAN
   * ========================================================================== */

  function mountNomorPermendagriButtons() {
    [
      { groupId: 'skNomorGroup', btnId: 'btnSkPickPermendagri' },
      { groupId: 'bookNomorGroup', btnId: 'btnBookPickPermendagri' }
    ].forEach(function (item) {
      const grp = document.getElementById(item.groupId);
      if (!grp || document.getElementById(item.btnId)) return;
      const wrap = grp.querySelector('.nomor-final-wrap');
      if (!wrap) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = item.btnId;
      btn.className = 'btn btn-sm btn-outline';
      btn.style.cssText = 'width:auto; white-space:nowrap;';
      btn.title = 'Pilih kode klasifikasi nomor surat Permendagri 83/2022';
      btn.innerHTML = '<i class="fa-solid fa-book"></i> Kode';
      btn.addEventListener('click', function () {
        if (global.PKMGeneratorAdapter) global.PKMGeneratorAdapter.openDrawer('surat');
      });
      wrap.appendChild(btn);
    });

    if (!document._regKlasListenerAttached) {
      document.addEventListener('click', function (e) {
        const useBtn = e.target && e.target.closest && e.target.closest('#pkmGaDrawer button[data-ga-usek]');
        if (!useBtn) return;
        const kode = String(useBtn.dataset.gaUsek || '').trim();
        if (!kode) return;
        if (global.currentDocMode === 'sk') {
          setVal('skKodeDepan', kode);
          if (typeof global.syncNomorSKFromParts === 'function') global.syncNomorSKFromParts();
        } else {
          setVal('bookKodeDepan', kode);
          if (typeof global.syncNomorBookFromParts === 'function') global.syncNomorBookFromParts();
        }
      });
      document._regKlasListenerAttached = true;
    }
  }

  /* ==========================================================================
   * 2. HELPER MATRIKS 20 KELOMPOK (38 SK + 27 PEDOMAN + 57 PANDUAN = 122 REGULASI)
   * ========================================================================== */

  function getMatriksItemsByKind(matriksRow, kind) {
    if (!matriksRow) return [];
    if (kind === 'SK') return splitBulletLines(matriksRow.SDCA_Regulasi_Internal_SK);
    if (kind === 'PEDOMAN') return splitBulletLines(matriksRow.SDCA_Pedoman);
    if (kind === 'PANDUAN') return splitBulletLines(matriksRow.SDCA_Panduan);
    return [];
  }

  function cleanRegTitleForForm(rawItem, kind) {
    let s = String(rawItem || '').trim();
    if (kind === 'SK') {
      s = s.replace(/^[\d.]+\s+/, '').replace(/^SK\s+/i, '').trim();
    } else if (kind === 'PEDOMAN') {
      s = s.replace(/^[\d.A-Z]+\s+/, '').trim();
    } else if (kind === 'PANDUAN') {
      s = s.replace(/^P\d+\s*[:\-–]\s*/i, '').trim();
    }
    return s;
  }

  function detectCreateDocTypeValue(kind, itemText) {
    if (kind === 'SK') return 'sk';
    if (kind === 'PANDUAN') return 'panduan';
    if (/pengorganisasian|tata kelola|struktur/i.test(String(itemText || ''))) return 'pedoman-organisasi';
    return 'pedoman-pelayanan';
  }

  function applyMatriksRegulasiToGlobalAI(matriksRow, kind, itemText, modeTab) {
    if (!matriksRow) return;
    const isRevise = modeTab === 'revise';
    const cleanTitle = cleanRegTitleForForm(itemText, kind);
    const regEkst = splitBulletLines(matriksRow.SDCA_Regulasi_Eksternal);
    const regSk = splitBulletLines(matriksRow.SDCA_Regulasi_Internal_SK);
    const regPed = splitBulletLines(matriksRow.SDCA_Pedoman);
    const regPand = splitBulletLines(matriksRow.SDCA_Panduan);
    const regSop = splitBulletLines(matriksRow.SDCA_SOP_dan_Daftar_Tilik);
    const regKapKak = splitBulletLines(matriksRow.PDCA_KAP_Pasangan_Pedoman).concat(splitBulletLines(matriksRow.PDCA_KAK_Pasangan_Panduan));
    const regMonev = splitBulletLines(matriksRow.PDCA_Laporan_Monev_dan_RTL);

    if (typeof global.setAIModalTab === 'function') {
      global.setAIModalTab(isRevise ? 'revise' : 'create');
    }

    if (!isRevise) {
      const targetDocType = detectCreateDocTypeValue(kind, itemText);
      const selDoc = document.getElementById('aiCreateDocType');
      if (selDoc) selDoc.value = targetDocType;
      setVal('aiCreateTitle', cleanTitle || itemText);

      const createLines = [
        'ACUAN MATRIKS TERPADU AKREDITASI ILP × SDCA-PDCA [' + matriksRow.Kode + ']:',
        '- Kelompok Klaster ILP : ' + (matriksRow.Kelompok_Klaster_ILP || '-'),
        '- Cakupan Bab Akreditasi : ' + (matriksRow.Cakupan_Bab_Akreditasi || '-'),
        '- Target Dokumen Regulasi : ' + (itemText || kind + ' Kelompok ' + matriksRow.Kode),
        '- Regulasi Eksternal Wajib (masukkan sebagai Dasar Hukum/Mengingat mutakhir): ' + (regEkst.join('; ') || '-'),
        '- SK Kepala Puskesmas Payung Hukum : ' + (regSk.join('; ') || '-'),
        '- Pedoman & Panduan Terkait : ' + regPed.concat(regPand).join('; '),
        '- SOP & Daftar Tilik Turunan (untuk referensi keterkaitan) : ' + (regSop.join('; ') || '-'),
        '- Pasangan KAP/KAK & Bukti Monev PDCA yang harus diakomodasi : ' + regKapKak.concat(regMonev).join('; '),
        'Susun naskah operasional, terukur, lengkap dengan tabel indikator/pembagian tugas dan lampiran siap audit akreditasi Puskesmas.'
      ];
      setVal('aiCreatePrompt', createLines.join('\n'));
      const ta = document.getElementById('aiCreatePrompt');
      if (ta) ta.focus();
    } else {
      const reviseLines = [
        'UJI KEPATUHAN & REVISI DOKUMEN REGULASI AKTIF BERDASARKAN MATRIKS TERPADU AKREDITASI ILP × SDCA-PDCA [' + matriksRow.Kode + ']:',
        '- Kelompok Klaster ILP : ' + (matriksRow.Kelompok_Klaster_ILP || '-'),
        '- Cakupan Bab Akreditasi : ' + (matriksRow.Cakupan_Bab_Akreditasi || '-'),
        '- Dokumen Target di Matriks : ' + (itemText || 'Cakupan ' + kind + ' kelompok ' + matriksRow.Kode),
        '- Regulasi Eksternal Wajib (pastikan Mengingat/Landasan Hukum mutakhir): ' + (regEkst.join('; ') || '-'),
        '- SK / Pedoman / Panduan Serumpun : ' + regSk.concat(regPed, regPand).join('; '),
        '- SOP & Bukti Monev PDCA yang harus selaras : ' + regSop.concat(regMonev).join('; '),
        'INSTRUKSI AUDIT & REVISI: Bandingkan dokumen aktif dengan standar matriks di atas. Lengkapi regulasi yang kurang, perbaiki ruang lingkup/diktum/BAB yang belum operasional, dan tambahkan tabel indikator/lampiran bila belum lengkap.'
      ];
      setVal('aiRevisePrompt', reviseLines.join('\n'));
      const ta = document.getElementById('aiRevisePrompt');
      if (ta) ta.focus();
    }

    if (typeof global.setAIStatus === 'function') {
      global.setAIStatus(
        'success',
        'Acuan Matriks [' + matriksRow.Kode + '] (' + (itemText || kind) + ') siap pada tab ' +
        (isRevise ? 'Revisi Dokumen Aktif' : 'Buat Dokumen Baru') + '. Klik tombol Generate / Revisi di bawah.',
        'global'
      );
    }
  }

  function applySmartToolToGlobalAI(joined) {
    if (!joined || !joined.master) return;
    const m = joined.master || {}, b = joined.bab || {}, k = joined.klaster || {}, mp = joined.mapping || {};
    const lines = [
      'ACUAN KATALOG SMARTTOOLS ' + m.id_katalog + ' (' + m.nama_laporan + '):',
      '- Klaster & Unit : ' + (m.label_klaster || '-') + ' / ' + (m.unit_tim || '-'),
      '- Bab & EP Akreditasi : ' + m.bab + ' ' + m.ep_kode + ' (RDOWS: ' + m.kode_rdows + ')',
      '- Regulasi Lengkap : ' + (b.regulasi_lengkap || m.regulasi_inti || '-'),
      '- Pokok Pikiran Kunci : ' + (b.pokok_pikiran_kunci || '-'),
      '- Standar Operasional Ideal : ' + (k.standar_ideal_operasional || '-'),
      '- Bukti Dokumen (D) Wajib : ' + (b.bukti_d_wajib || '-'),
      '- Hindari Jebakan Surveior : ' + (b.jebakan_surveior || '-'),
      '- Lintas Program / Sektor : ' + (mp.klaster_pendukung_lp || '-') + ' | ' + (mp.mitra_lintas_sektor_ls || '-')
    ].join('\n');

    const isRevise = global.aiCurrentModalTab === 'revise';
    const targetId = isRevise ? 'aiRevisePrompt' : 'aiCreatePrompt';
    const el = document.getElementById(targetId);
    if (el) {
      el.value = (el.value.trim() ? (el.value.trim() + '\n\n') : '') + lines;
      el.focus();
    }
    if (!isRevise) {
      const titleEl = document.getElementById('aiCreateTitle');
      if (titleEl && !titleEl.value.trim()) titleEl.value = m.nama_laporan;
    }
    if (typeof global.setAIStatus === 'function') {
      global.setAIStatus('success', 'Acuan Katalog SmartTools ' + m.id_katalog + ' (' + m.bab + ' ' + m.ep_kode + ') disisipkan ke prompt AI.', 'global');
    }
  }

  /* ==========================================================================
   * 3. RENDER SLOT MATRIKS (122 REGULASI) + 63 SMARTTOOLS DI MODAL AI GLOBAL
   * ========================================================================== */

  function renderRegulasiMatriksAiSlot() {
    const slot = document.getElementById('regSmartToolsAiSlot');
    if (!slot) return;
    const B = global.PKMGeneratorBridge;
    const matriksList = (B && typeof B.getMatriksDokumen === 'function') ? B.getMatriksDokumen() : [];
    const selSt = activeSmartTool;
    const mSt = selSt && selSt.master;

    if (matriksList.length > 0 && (!selectedMatriksKode || !matriksList.some(function (x) { return x.Kode === selectedMatriksKode; }))) {
      selectedMatriksKode = matriksList[0].Kode;
      selectedMatriksItemIdx = '0';
    }

    const curMatriks = matriksList.find(function (x) { return x.Kode === selectedMatriksKode; }) || null;
    const regItems = getMatriksItemsByKind(curMatriks, selectedRegKind);

    const matriksHtml = matriksList.length > 0
      ? [
          '<div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:9px;padding:10px 12px;margin-bottom:8px;">',
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">',
          '    <strong style="font-size:12px;color:#166534;">📋 Pilih Dokumen Regulasi dari Matriks 20 Kelompok (Slot #13 — 38 SK, 27 Pedoman, 57 Panduan)</strong>',
          '    <span style="font-size:11px;color:#15803d;font-weight:700;">' + esc(curMatriks ? curMatriks.Cakupan_Bab_Akreditasi : '') + '</span>',
          '  </div>',
          '  <div style="display:grid;grid-template-columns:1.25fr 0.75fr;gap:6px;margin-bottom:6px;">',
          '    <div>',
          '      <label style="font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">1. Kelompok Klaster ILP / Bab (20):</label>',
          '      <select id="regMxGroupSel" style="font-size:11.6px;padding:5px 7px;">',
                 matriksList.map(function (r) {
                   return '<option value="' + esc(r.Kode) + '"' + (r.Kode === selectedMatriksKode ? ' selected' : '') + '>[' + esc(r.Kode) + '] ' + esc(r.Cakupan_Bab_Akreditasi) + ' — ' + esc(String(r.Kelompok_Klaster_ILP || '').slice(0, 38)) + '</option>';
                 }).join(''),
          '      </select>',
          '    </div>',
          '    <div>',
          '      <label style="font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">2. Jenis Regulasi:</label>',
          '      <select id="regMxKindSel" style="font-size:11.6px;padding:5px 7px;">',
          '        <option value="SK"' + (selectedRegKind === 'SK' ? ' selected' : '') + '>SK Kepala Puskesmas (38)</option>',
          '        <option value="PEDOMAN"' + (selectedRegKind === 'PEDOMAN' ? ' selected' : '') + '>Pedoman (27)</option>',
          '        <option value="PANDUAN"' + (selectedRegKind === 'PANDUAN' ? ' selected' : '') + '>Panduan (57)</option>',
          '      </select>',
          '    </div>',
          '  </div>',
          '  <div style="margin-bottom:7px;">',
          '    <label style="font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">3. Pilih Dokumen Target (' + regItems.length + ' dokumen pada kelompok ini):</label>',
          '    <select id="regMxItemSel" style="font-size:11.6px;padding:5px 7px;">',
               regItems.map(function (it, i) {
                 return '<option value="' + i + '"' + (String(i) === String(selectedMatriksItemIdx) ? ' selected' : '') + '>' + esc(it) + '</option>';
               }).join(''),
          '      <option value="ALL"' + (selectedMatriksItemIdx === 'ALL' ? ' selected' : '') + '>— Seluruh Cakupan ' + esc(selectedRegKind) + ' Kelompok [' + esc(selectedMatriksKode) + '] —</option>',
          '    </select>',
          '  </div>',
          '  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">',
          '    <button type="button" class="btn btn-sm btn-primary" id="btnRegMxCreate" style="width:auto;">✨ Buat Baru dari Matriks</button>',
          '    <button type="button" class="btn btn-sm btn-outline" id="btnRegMxAudit" style="width:auto;border-color:#15803d !important;color:#166534;">🧪 Uji &amp; Revisi Aktif vs Matriks</button>',
          '    <button type="button" class="btn btn-sm btn-ghost" id="btnRegMxDrawer" style="width:auto;margin-left:auto;">👁️ Detail Matriks</button>',
          '  </div>',
          '</div>'
        ].join('')
      : [
          '<div style="background:#fffbeb;border:1.5px solid #fcd34d;border-radius:9px;padding:9px 11px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
          '  <div style="font-size:11.8px;color:#92400e;"><strong>📋 Matriks 20 Dokumen Akreditasi (Slot #13)</strong> belum dimuat di cache browser.</div>',
          '  <button type="button" class="btn btn-sm btn-outline" id="btnRegMxRefreshL2" style="width:auto;">🔄 Segarkan Data L2</button>',
          '</div>'
        ].join('');

    const stHtml = [
      '<div style="background:#f0f9ff;border:1.5px solid #bae6fd;border-radius:9px;padding:8px 11px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
      '  <div style="font-size:11.8px;color:#0f4c5c;min-width:0;flex:1;">',
      (mSt
        ? '<strong>🧩 Katalog 63 SmartTools:</strong> <code>' + esc(mSt.id_katalog) + '</code> — ' + esc(mSt.nama_laporan) + ' (' + esc(mSt.bab + ' ' + mSt.ep_kode) + ')'
        : '<strong>🧩 Katalog 63 SmartTools (ILP × EP):</strong> Sisipkan pokok pikiran, bukti D &amp; jebakan surveior ke prompt.'),
      '  </div>',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '    <button type="button" class="btn btn-sm btn-outline" id="btnRegPickSt" style="width:auto;">🔍 Pilih 63 Katalog</button>',
      (mSt ? '    <button type="button" class="btn btn-sm btn-primary" id="btnRegApplySt" style="width:auto;">✨ Sisipkan</button>' : ''),
      '  </div>',
      '</div>'
    ].join('');

    slot.innerHTML = matriksHtml + stHtml;

    const grpSel = slot.querySelector('#regMxGroupSel');
    const kindSel = slot.querySelector('#regMxKindSel');
    const itemSel = slot.querySelector('#regMxItemSel');
    if (grpSel) grpSel.addEventListener('change', function () { selectedMatriksKode = this.value; selectedMatriksItemIdx = '0'; renderRegulasiMatriksAiSlot(); });
    if (kindSel) kindSel.addEventListener('change', function () { selectedRegKind = this.value; selectedMatriksItemIdx = '0'; renderRegulasiMatriksAiSlot(); });
    if (itemSel) itemSel.addEventListener('change', function () { selectedMatriksItemIdx = this.value; });

    const getChosenText = function () {
      if (selectedMatriksItemIdx === 'ALL') return '';
      return regItems[Number(selectedMatriksItemIdx)] || regItems[0] || '';
    };

    const btnCreate = slot.querySelector('#btnRegMxCreate');
    if (btnCreate && curMatriks) btnCreate.addEventListener('click', function () { applyMatriksRegulasiToGlobalAI(curMatriks, selectedRegKind, getChosenText(), 'create'); });

    const btnAudit = slot.querySelector('#btnRegMxAudit');
    if (btnAudit && curMatriks) btnAudit.addEventListener('click', function () { applyMatriksRegulasiToGlobalAI(curMatriks, selectedRegKind, getChosenText(), 'revise'); });

    const btnDr = slot.querySelector('#btnRegMxDrawer');
    if (btnDr) btnDr.addEventListener('click', function () { if (global.PKMGeneratorAdapter) global.PKMGeneratorAdapter.openDrawer('matriks'); });

    const btnRef = slot.querySelector('#btnRegMxRefreshL2');
    if (btnRef) {
      btnRef.addEventListener('click', async function () {
        btnRef.disabled = true; btnRef.textContent = '⏳ Menyegarkan...';
        try { if (B && typeof B.refreshSmartTools === 'function') await B.refreshSmartTools(); }
        finally { renderRegulasiMatriksAiSlot(); renderBabSmartToolsSlot(); }
      });
    }

    const btnPickSt = slot.querySelector('#btnRegPickSt');
    if (btnPickSt) {
      btnPickSt.addEventListener('click', function () {
        if (B && B.openSmartToolsPickerModal) {
          B.openSmartToolsPickerModal(function (joined) {
            activeSmartTool = joined;
            renderRegulasiMatriksAiSlot();
            applySmartToolToGlobalAI(joined);
          });
        }
      });
    }
    const btnApplySt = slot.querySelector('#btnRegApplySt');
    if (btnApplySt && selSt) btnApplySt.addEventListener('click', function () { applySmartToolToGlobalAI(selSt); });
  }

  /* ==========================================================================
   * 4. SLOT PINTAS SMARTTOOLS & MATRIKS DI MODAL AI PER-BAB (PEDOMAN/PANDUAN)
   * ========================================================================== */

  function renderBabSmartToolsSlot() {
    const slot = document.getElementById('regBabSmartToolsAiSlot');
    if (!slot) return;
    const B = global.PKMGeneratorBridge;
    const matriksList = (B && typeof B.getMatriksDokumen === 'function') ? B.getMatriksDokumen() : [];

    slot.innerHTML = [
      '<div style="background:#f0f9ff;border:1.5px solid #bae6fd;border-radius:8px;padding:8px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">',
      '  <span style="font-size:11.6px;color:#0f4c5c;font-weight:700;">🧩 Sisipkan Acuan Ekosistem ke Narasi BAB Ini:</span>',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">',
      (matriksList.length > 0
        ? '<select id="regBabMxSel" style="width:auto;max-width:210px;font-size:11.3px;padding:4px 6px;">' +
          matriksList.map(function (r) {
            return '<option value="' + esc(r.Kode) + '"' + (r.Kode === selectedMatriksKode ? ' selected' : '') + '>[' + esc(r.Kode) + '] ' + esc(r.Cakupan_Bab_Akreditasi) + '</option>';
          }).join('') + '</select>' +
          '<button type="button" class="btn btn-xs btn-primary" id="btnBabInsertMx" style="width:auto;">📋 Sisip Matriks</button>'
        : ''),
      '    <button type="button" class="btn btn-xs btn-outline" id="btnBabPickSt" style="width:auto;">🔍 Sisip 63 Katalog</button>',
      '  </div>',
      '</div>'
    ].join('');

    const btnMx = slot.querySelector('#btnBabInsertMx');
    if (btnMx) {
      btnMx.addEventListener('click', function () {
        const kode = slot.querySelector('#regBabMxSel').value;
        const row = matriksList.find(function (x) { return x.Kode === kode; });
        if (!row) return;
        const txt = [
          'ACUAN MATRIKS [' + row.Kode + '] (' + row.Kelompok_Klaster_ILP + ' — ' + row.Cakupan_Bab_Akreditasi + '):',
          '- Regulasi Eksternal: ' + splitBulletLines(row.SDCA_Regulasi_Eksternal).join('; '),
          '- SK Payung: ' + splitBulletLines(row.SDCA_Regulasi_Internal_SK).join('; '),
          '- Pedoman/Panduan: ' + splitBulletLines(row.SDCA_Pedoman).concat(splitBulletLines(row.SDCA_Panduan)).join('; '),
          '- SOP & Monev PDCA: ' + splitBulletLines(row.SDCA_SOP_dan_Daftar_Tilik).concat(splitBulletLines(row.PDCA_Laporan_Monev_dan_RTL)).join('; ')
        ].join('\n');
        const ta = document.getElementById('aiBabNarrativeInput');
        if (ta) { ta.value = (ta.value.trim() ? (ta.value.trim() + '\n\n') : '') + txt; ta.focus(); }
      });
    }

    const btnSt = slot.querySelector('#btnBabPickSt');
    if (btnSt) {
      btnSt.addEventListener('click', function () {
        if (B && B.openSmartToolsPickerModal) {
          B.openSmartToolsPickerModal(function (joined) {
            if (!joined || !joined.master) return;
            const m = joined.master, b = joined.bab || {}, k = joined.klaster || {};
            const txt = [
              'ACUAN SMARTTOOLS ' + m.id_katalog + ' (' + m.bab + ' ' + m.ep_kode + '): ' + m.nama_laporan,
              '- Pokok Pikiran: ' + (b.pokok_pikiran_kunci || '-'),
              '- Standar Operasional: ' + (k.standar_ideal_operasional || '-'),
              '- Tabel Utama Acuan: ' + (k.tabel_utama_judul || '-') + ' [' + (k.tabel_utama_kolom || '-') + ']',
              '- Bukti D Wajib: ' + (b.bukti_d_wajib || '-')
            ].join('\n');
            const ta = document.getElementById('aiBabNarrativeInput');
            if (ta) { ta.value = (ta.value.trim() ? (ta.value.trim() + '\n\n') : '') + txt; ta.focus(); }
          });
        }
      });
    }
  }

  function patchModalsForAutoSync() {
    if (typeof global.openAIModal === 'function' && !global.openAIModal._pkmRegPatched) {
      const origOpen = global.openAIModal;
      global.openAIModal = function () {
        if (global.currentDocMode === 'sk') selectedRegKind = 'SK';
        else if (global.currentDocMode === 'pedoman') selectedRegKind = 'PEDOMAN';
        else if (global.currentDocMode === 'panduan') selectedRegKind = 'PANDUAN';
        selectedMatriksItemIdx = '0';
        const res = origOpen.apply(this, arguments);
        renderRegulasiMatriksAiSlot();
        return res;
      };
      global.openAIModal._pkmRegPatched = true;
    }
    if (typeof global.openAIBabModal === 'function' && !global.openAIBabModal._pkmRegPatched) {
      const origBab = global.openAIBabModal;
      global.openAIBabModal = function () {
        const res = origBab.apply(this, arguments);
        renderBabSmartToolsSlot();
        return res;
      };
      global.openAIBabModal._pkmRegPatched = true;
    }
  }

  global.addEventListener('pkm-generator-ready', function (e) {
    applyEcosystemContextToRegulasi(e.detail);
    patchModalsForAutoSync();
  });

  global.addEventListener('pkm-smarttool-selected', function (e) {
    activeSmartTool = e.detail || null;
    renderRegulasiMatriksAiSlot();
  });

  global.addEventListener('pkm-matriks-selected', function (e) {
    if (e.detail && e.detail.Kode) {
      selectedMatriksKode = String(e.detail.Kode);
      selectedMatriksItemIdx = '0';
      renderRegulasiMatriksAiSlot();
      renderBabSmartToolsSlot();
    }
  });

  document.addEventListener('DOMContentLoaded', function () {
    patchModalsForAutoSync();
    setTimeout(function () {
      if (global.PKMGeneratorBridge && global.PKMGeneratorBridge.getContext()) {
        applyEcosystemContextToRegulasi({
          authenticated: true,
          context: global.PKMGeneratorBridge.getContext()
        });
      }
    }, 450);
  });
})(window);
