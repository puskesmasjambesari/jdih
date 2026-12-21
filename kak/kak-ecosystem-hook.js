/**
 * ============================================================================
 * FILE: kak/kak-ecosystem-hook.js (Versi Utuh v4.6.5)
 * Native Binding Generator KAP & KAK (jdih/kak/) ke Ekosistem JDIH
 * TANPA mengubah 4 file JS asli maupun style.css (100% kompatibel CSV v1.0-v1.2):
 *   1. Sidebar Collapsible & Resizable (tarik lebar 300-760px, simpan preferensi
 *      di localStorage, klik ganda untuk reset ke 485px, auto-recalc Fit Zoom)
 *   2. Sinkronisasi Kop 2 Baris, Kepala Puskesmas, NIP, Kode Instansi, Tahun
 *      Berjalan Server, daftar pegawai (#kaPegawaiSuggest + auto-NIP), & Klaster ILP
 *   3. Sandbox UU PDP ketat untuk Role TAMU (bersihkan identitas/PII bawaan di
 *      form, kapState & kakState) & sensor NIP untuk Role SURVEYOR
 *   4. Tombol "Kode" Permendagri langsung mengisi #kaKodeDepan
 *   5. Pemilih 96 Kerangka Acuan Wajib dari Matriks 20 Kelompok (Slot #13):
 *      - 26 KAP (Pasangan Pedoman) & 70 KAK (Pasangan Panduan)
 *      - Aksi instan "✨ Buat Baru dari Matriks" & "🧪 Uji/Revisi Aktif vs Matriks"
 *        (otomatis menyertakan Indikator Kinerja Merah & Pagu DPA aktif bila ada)
 *      - Plus Pemilih 63 Katalog SmartTools Relasional (Slot #01-#12)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const SIDEBAR_STORAGE_KEY = 'pkm_kak_sidebar_width_v12';
  const SIDEBAR_MIN_W = 300;
  const SIDEBAR_MAX_W = 760;
  const SIDEBAR_DEFAULT_W = 485;

  const NEUTRAL_SANDBOX_LOGO_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">' +
    '<rect x="6" y="6" width="108" height="108" rx="14" fill="#f8fafc" stroke="#94a3b8" stroke-width="3" stroke-dasharray="6,4"/>' +
    '<text x="60" y="55" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="bold" fill="#475569">LOGO</text>' +
    '<text x="60" y="74" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#64748b">INSTANSI</text>' +
    '</svg>'
  );

  let kaSidebarWidthPx = SIDEBAR_DEFAULT_W;
  let kaSidebarCollapsed = false;

  let activeSmartTool = null;
  let selectedMatriksKode = '';
  let selectedKaKind = 'KAP'; // 'KAP' | 'KAK'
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
   * 1. SIDEBAR COLLAPSIBLE & RESIZABLE (MOUSE + TOUCH + DOUBLE-CLICK RESET)
   * ========================================================================== */

  function applyKaSidebarWidth(pxVal, persist) {
    const maxAllowed = Math.min(SIDEBAR_MAX_W, Math.max(SIDEBAR_MIN_W, global.innerWidth - 340));
    const clamped = Math.max(SIDEBAR_MIN_W, Math.min(maxAllowed, Math.round(pxVal)));
    kaSidebarWidthPx = clamped;
    document.documentElement.style.setProperty('--ka-sidebar-w', clamped + 'px');
    if (persist) {
      try { localStorage.setItem(SIDEBAR_STORAGE_KEY, String(clamped)); } catch (e) {}
    }
  }

  function toggleKaSidebarCollapse(forceState) {
    kaSidebarCollapsed = (typeof forceState === 'boolean') ? forceState : !kaSidebarCollapsed;
    const mainEl = document.getElementById('mainContainer');
    const navBtn = document.getElementById('btnToggleSidebarNav');
    const floatBtn = document.getElementById('btnExpandSidebarFloat');

    if (mainEl) mainEl.classList.toggle('sidebar-collapsed', kaSidebarCollapsed);
    if (navBtn) {
      navBtn.classList.toggle('is-collapsed', kaSidebarCollapsed);
      navBtn.title = kaSidebarCollapsed ? 'Tampilkan Sidebar Editor' : 'Sembunyikan Sidebar Editor';
    }
    if (floatBtn) floatBtn.style.display = kaSidebarCollapsed ? 'inline-flex' : 'none';

    requestAnimationFrame(function () {
      if (typeof global.applyPreviewZoom === 'function') global.applyPreviewZoom();
      if (typeof global.updateSummaryBadge === 'function') global.updateSummaryBadge();
    });
  }

  global.toggleKaSidebarCollapse = toggleKaSidebarCollapse;

  function initKaSidebarResizer() {
    if (document._kaResizerInitialized) return;
    document._kaResizerInitialized = true;

    try {
      const saved = parseInt(localStorage.getItem(SIDEBAR_STORAGE_KEY) || '', 10);
      if (!isNaN(saved) && saved >= SIDEBAR_MIN_W && saved <= SIDEBAR_MAX_W) {
        kaSidebarWidthPx = saved;
      }
    } catch (e) {}
    applyKaSidebarWidth(kaSidebarWidthPx, false);

    const resizer = document.getElementById('sidebarResizer');
    if (!resizer) return;

    let dragging = false;
    let startX = 0;
    let startW = kaSidebarWidthPx;

    function startDrag(clientX) {
      if (kaSidebarCollapsed || global.innerWidth <= 1100) return;
      dragging = true;
      startX = clientX;
      startW = kaSidebarWidthPx;
      document.body.classList.add('is-resizing-sidebar');
      resizer.classList.add('is-dragging');
    }

    function moveDrag(clientX) {
      if (!dragging) return;
      applyKaSidebarWidth(startW + (clientX - startX), false);
      if (global.currentPreviewZoom === 'fit' && typeof global.applyPreviewZoom === 'function') {
        global.applyPreviewZoom();
      }
    }

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('is-resizing-sidebar');
      resizer.classList.remove('is-dragging');
      applyKaSidebarWidth(kaSidebarWidthPx, true);
      requestAnimationFrame(function () {
        if (typeof global.applyPreviewZoom === 'function') global.applyPreviewZoom();
        if (typeof global.updateSummaryBadge === 'function') global.updateSummaryBadge();
      });
    }

    resizer.addEventListener('mousedown', function (e) { e.preventDefault(); startDrag(e.clientX); });
    global.addEventListener('mousemove', function (e) { if (dragging) moveDrag(e.clientX); });
    global.addEventListener('mouseup', function () { if (dragging) endDrag(); });

    resizer.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches[0]) startDrag(e.touches[0].clientX);
    }, { passive: true });
    global.addEventListener('touchmove', function (e) {
      if (dragging && e.touches && e.touches[0]) moveDrag(e.touches[0].clientX);
    }, { passive: true });
    global.addEventListener('touchend', function () { if (dragging) endDrag(); });

    resizer.addEventListener('dblclick', function () {
      applyKaSidebarWidth(SIDEBAR_DEFAULT_W, true);
      requestAnimationFrame(function () {
        if (typeof global.applyPreviewZoom === 'function') global.applyPreviewZoom();
      });
    });

    global.addEventListener('resize', function () {
      if (!kaSidebarCollapsed && global.innerWidth > 1100) {
        applyKaSidebarWidth(kaSidebarWidthPx, false);
      }
    });
  }

  /* ==========================================================================
   * 2. SINKRONISASI KOP, PEGAWAI, KLASTER & SANDBOX UU PDP (3 MODE ROLE)
   * ========================================================================== */

  function syncKaStatesNumberAndYear(kodeUnit, tahunAktif) {
    [global.kapState, global.kakState].forEach(function (st) {
      if (!st) return;
      if (kodeUnit) st.kodeUnit = kodeUnit;
      if (tahunAktif) {
        st.tahun = tahunAktif;
        st.tahunAnggaran = tahunAktif;
      }
      if (!st.isManualNomor && typeof global.assembleNomor === 'function') {
        st.nomorLengkap = global.assembleNomor(st.kodeDepan, st.noUrut, st.kodeUnit, st.tahun);
      }
    });
  }

  function scrubTextForTamu(str) {
    return String(str || '')
      .replace(/UPTD\s+PUSKESMAS\s+JAMBESARI/gi, 'UPTD PUSKESMAS ...')
      .replace(/Kecamatan\s+Jambesari\s+Darussholah/gi, 'Kecamatan ...')
      .replace(/Kec\.\s*Jambesari\s+Darussholah/gi, 'Kec. ...')
      .replace(/Kabupaten\s+Bondowoso/gi, 'Kabupaten ...')
      .replace(/Desa\s+Jambesari/gi, 'Desa ...');
  }

  function sanitizeKaStateForTamu(st) {
    if (!st) return;
    st.judul = scrubTextForTamu(st.judul);
    st.subjudul = scrubTextForTamu(st.subjudul);
    st.sumberDana = scrubTextForTamu(st.sumberDana);
    st.penyusun = scrubTextForTamu(st.penyusun);
    st.namaPenyusun = '[Nama Penanggung Jawab]';
    st.nipPenyusun = '[NIP Penanggung Jawab]';
    if (st.ringkasan) {
      Object.keys(st.ringkasan).forEach(function (k) {
        st.ringkasan[k] = scrubTextForTamu(st.ringkasan[k]);
      });
    }
    if (Array.isArray(st.sections)) {
      st.sections.forEach(function (sec) {
        sec.intro = scrubTextForTamu(sec.intro);
        (sec.subs || []).forEach(function (sb) { sb.isi = scrubTextForTamu(sb.isi); });
      });
    }
    if (st.rabModule && st.rabModule.catatan) {
      st.rabModule.catatan = scrubTextForTamu(st.rabModule.catatan);
    }
  }

  function applyEcosystemContextToKak(detail) {
    if (!detail || !detail.authenticated || !detail.context) return;
    const ctx = detail.context;
    const mode = ctx.mode || 'INTERNAL_FULL';
    const kop = ctx.kop || {};
    const tahunAktif = String(ctx.tahun_aktif || new Date().getFullYear());

    if (mode === 'TAMU_SANDBOX') {
      setVal('cfgPemda', 'PEMERINTAH KABUPATEN / KOTA ...');
      setVal('cfgDinas', 'DINAS KESEHATAN');
      setVal('cfgPuskesmas', 'UPTD PUSKESMAS ...');
      setVal('cfgAlamat1', 'Jl. ...');
      setVal('cfgAlamat2', 'Telepon (...), Laman ..., Pos-el ...');
      setVal('cfgKota', '...');
      setVal('cfgKaPuskesmas', '[Nama Kepala Puskesmas]');
      setVal('cfgNipKa', '[NIP Pimpinan]');
      global.customLogoDataUrl = NEUTRAL_SANDBOX_LOGO_SVG;

      syncKaStatesNumberAndYear('000.0.0.0', tahunAktif);
      sanitizeKaStateForTamu(global.kapState);
      sanitizeKaStateForTamu(global.kakState);
    } else if (mode === 'SURVEYOR_PREVIEW') {
      if (kop.pemerintah_daerah) setVal('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setVal('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setVal('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.alamat_kantor) {
        setVal('cfgAlamat1', [kop.alamat_kantor, kop.kecamatan_kab, kop.kode_pos].filter(Boolean).join(', '));
      }
      const cleanWeb = String(kop.website_resmi || '').replace(/^https?:\/\//i, '');
      const line2 = [kop.telepon ? ('Telepon ' + kop.telepon) : '', cleanWeb ? ('Laman ' + cleanWeb) : '', kop.email_resmi ? ('Pos-el ' + kop.email_resmi) : ''].filter(Boolean).join(', ');
      if (line2) setVal('cfgAlamat2', line2);
      const kota = extractKotaFromKop(kop);
      if (kota) setVal('cfgKota', kota);
      if (kop.kepala_nama) setVal('cfgKaPuskesmas', kop.kepala_nama);
      setVal('cfgNipKa', '[Disensor — Mode Surveyor UU PDP]');
      syncKaStatesNumberAndYear(kop.kode_instansi_surat || '430.9.3.15', tahunAktif);
      [global.kapState, global.kakState].forEach(function (st) {
        if (st) st.nipPenyusun = '[Disensor — Mode Surveyor]';
      });
    } else {
      // INTERNAL_FULL (Karyawan / Admin / Super Admin)
      if (kop.pemerintah_daerah) setVal('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setVal('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setVal('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.alamat_kantor) {
        setVal('cfgAlamat1', [kop.alamat_kantor, kop.kecamatan_kab, kop.kode_pos].filter(Boolean).join(', '));
      }
      const cleanWeb = String(kop.website_resmi || '').replace(/^https?:\/\//i, '');
      const line2 = [kop.telepon ? ('Telepon ' + kop.telepon) : '', cleanWeb ? ('Laman ' + cleanWeb) : '', kop.email_resmi ? ('Pos-el ' + kop.email_resmi) : ''].filter(Boolean).join(', ');
      if (line2) setVal('cfgAlamat2', line2);
      const kota = extractKotaFromKop(kop);
      if (kota) setVal('cfgKota', kota);
      if (kop.kepala_nama) setVal('cfgKaPuskesmas', kop.kepala_nama);
      if (kop.kepala_nip) setVal('cfgNipKa', kop.kepala_nip);

      syncKaStatesNumberAndYear(kop.kode_instansi_surat || '430.9.3.15', tahunAktif);
      populatePegawaiAndKlasterDatalists(ctx);
    }

    if (typeof global.loadKAFormFromState === 'function') global.loadKAFormFromState();
    if (typeof global.updatePreview === 'function') global.updatePreview();

    mountNomorPermendagriHelper();
    renderKakMatriksAiSlot();
  }

  function populatePegawaiAndKlasterDatalists(ctx) {
    const dlPeg = document.getElementById('kaPegawaiSuggest');
    if (dlPeg && Array.isArray(ctx.pegawai)) {
      dlPeg.innerHTML = ctx.pegawai.map(function (p) {
        return '<option value="' + esc(p.nama_lengkap) + '">' + esc((p.jabatan || '') + (p.nip ? ' • NIP ' + p.nip : '')) + '</option>';
      }).join('');

      const inpNama = document.getElementById('kaNamaPenyusun');
      if (inpNama && !inpNama._pkmNipBound) {
        inpNama.addEventListener('change', function () {
          const val = String(inpNama.value || '').trim().toLowerCase();
          const found = (ctx.pegawai || []).find(function (p) { return String(p.nama_lengkap || '').trim().toLowerCase() === val; });
          if (found && typeof global.getActiveKA === 'function') {
            const ka = global.getActiveKA();
            if (found.nip) {
              setVal('kaNipPenyusun', found.nip);
              ka.nipPenyusun = found.nip;
            }
            if (found.jabatan && !ka.jabatanPenyusun) {
              setVal('kaJabatanPenyusun', found.jabatan);
              ka.jabatanPenyusun = found.jabatan;
            }
            if (typeof global.updatePreview === 'function') global.updatePreview('pengesahan');
          }
        });
        inpNama._pkmNipBound = true;
      }
    }

    const dlKl = document.getElementById('kaKlasterSuggest');
    if (dlKl && Array.isArray(ctx.org_units)) {
      const names = Array.from(new Set(ctx.org_units.map(function (u) { return String(u.nama_unit || '').trim(); }).filter(Boolean)));
      dlKl.innerHTML = names.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
    }
  }

  /* ==========================================================================
   * 3. TOMBOL PILIH KODE PERMENDAGRI LANGSUNG KE #kaKodeDepan
   * ========================================================================== */

  function mountNomorPermendagriHelper() {
    const grp = document.getElementById('kaNomorGroup');
    if (!grp || document.getElementById('btnKaPickPermendagri')) return;
    const wrap = grp.querySelector('.nomor-final-wrap');
    if (!wrap) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnKaPickPermendagri';
    btn.className = 'btn btn-sm btn-outline';
    btn.style.cssText = 'width:auto; white-space:nowrap;';
    btn.title = 'Pilih kode klasifikasi nomor surat Permendagri 83/2022';
    btn.innerHTML = '<i class="fa-solid fa-book"></i> Kode';
    btn.addEventListener('click', function () {
      if (global.PKMGeneratorAdapter) global.PKMGeneratorAdapter.openDrawer('surat');
    });
    wrap.appendChild(btn);

    if (!document._kaKlasListenerAttached) {
      document.addEventListener('click', function (e) {
        const useBtn = e.target && e.target.closest && e.target.closest('#pkmGaDrawer button[data-ga-usek]');
        if (!useBtn) return;
        const kode = String(useBtn.dataset.gaUsek || '').trim();
        if (!kode) return;
        setVal('kaKodeDepan', kode);
        if (typeof global.syncNomorKAFromParts === 'function') global.syncNomorKAFromParts();
      });
      document._kaKlasListenerAttached = true;
    }
  }

  /* ==========================================================================
   * 4. PEMILIH 96 KAP/KAK MATRIKS (26 KAP + 70 KAK) & 63 SMARTTOOLS DI MODAL AI
   * ========================================================================== */

  function getMatriksKaItems(matriksRow, kind) {
    if (!matriksRow) return [];
    if (kind === 'KAP') return splitBulletLines(matriksRow.PDCA_KAP_Pasangan_Pedoman);
    return splitBulletLines(matriksRow.PDCA_KAK_Pasangan_Panduan);
  }

  function applyMatriksKaToAi(matriksRow, kind, itemText, actionMode) {
    if (!matriksRow) return;
    const isRevise = actionMode === 'revise';
    const targetMode = kind === 'KAK' ? 'kak' : 'kap';

    // Selaraskan mode KAP / KAK pada generator secara otomatis
    if (global.currentDocMode !== targetMode && typeof global.setDocMode === 'function') {
      global.setDocMode(targetMode);
      const subEl = document.getElementById('aiActiveModeSubtitle');
      if (subEl && typeof global.getActiveKA === 'function') {
        subEl.textContent = 'Koneksi aman Cloudflare Workers • Mode Aktif: ' + global.getActiveKA().docKind;
      }
    }
    if (typeof global.setAiActionMode === 'function') {
      global.setAiActionMode(isRevise ? 'revise' : 'generate');
    }

    const B = global.PKMGeneratorBridge;
    const ctx = (B && B.getContext()) || {};
    const isTamu = ctx.mode === 'TAMU_SANDBOX';
    const regEkst = splitBulletLines(matriksRow.SDCA_Regulasi_Eksternal);
    const regSk = splitBulletLines(matriksRow.SDCA_Regulasi_Internal_SK);
    const regPedPand = splitBulletLines(matriksRow.SDCA_Pedoman).concat(splitBulletLines(matriksRow.SDCA_Panduan));
    const regPlan = splitBulletLines(matriksRow.PDCA_Analisis_Masalah_Input_Plan);
    const regRukRpk = splitBulletLines(matriksRow.PDCA_RUK_dan_RPK);
    const regMonev = splitBulletLines(matriksRow.PDCA_Laporan_Monev_dan_RTL);

    const lines = isRevise
      ? [
          'UJI KEPATUHAN & REVISI ' + kind + ' AKTIF BERDASARKAN MATRIKS TERPADU AKREDITASI ILP × SDCA-PDCA [' + matriksRow.Kode + ']:',
          '- Kelompok Klaster ILP : ' + (matriksRow.Kelompok_Klaster_ILP || '-'),
          '- Cakupan Bab Akreditasi : ' + (matriksRow.Cakupan_Bab_Akreditasi || '-'),
          '- Target ' + kind + ' di Matriks : ' + (itemText || 'Seluruh cakupan ' + kind + ' kelompok ' + matriksRow.Kode),
          '- Input Analisis Masalah / Plan Wajib : ' + (regPlan.join('; ') || '-'),
          '- Keterkaitan RUK/RPK : ' + (regRukRpk.join('; ') || '-'),
          '- Payung SDCA (Eksternal, SK, Pedoman/Panduan) : ' + regEkst.concat(regSk, regPedPand).join('; '),
          '- Output & Bukti Monev PDCA Wajib : ' + (regMonev.join('; ') || '-'),
          'INSTRUKSI AUDIT & PERBAIKAN: Selaraskan Ringkasan 5W+1H, Latar Belakang, Kegiatan Pokok, Jadwal, RAB, serta Lampiran Indikator Monev pada dokumen aktif agar 100% memenuhi acuan matriks di atas.'
        ]
      : [
          'SUSUN ' + kind + ' LENGKAP REZIM PDCA/PDSA SESUAI MATRIKS TERPADU AKREDITASI ILP × SDCA-PDCA [' + matriksRow.Kode + ']:',
          '- Target Dokumen ' + kind + ' : ' + (itemText || kind + ' Kelompok ' + matriksRow.Kode),
          '- Kelompok Klaster ILP : ' + (matriksRow.Kelompok_Klaster_ILP || '-'),
          '- Cakupan Bab Akreditasi : ' + (matriksRow.Cakupan_Bab_Akreditasi || '-'),
          '- Landasan Regulasi Eksternal & SK Payung : ' + regEkst.concat(regSk).join('; '),
          '- Pasangan Pedoman / Panduan Induk : ' + (regPedPand.join('; ') || '-'),
          '- Input Analisis Masalah (Latar Belakang / Why) : ' + (regPlan.join('; ') || '-'),
          '- Rujukan RUK & RPK : ' + (regRukRpk.join('; ') || '-'),
          '- Output & Bukti Monev / RTL yang Wajib Masuk Lampiran : ' + (regMonev.join('; ') || '-'),
          'Lengkapi seluruh 10 bagian baku, Ringkasan 5W+1H, Matriks Jadwal (' + (kind === 'KAP' ? 'Gantt 12 bulan' : 'jadwal operasional detail') + '), RAB realistis BOK/BLUD, dan Lampiran Indikator Keberhasilan.'
        ];

    // Sisipkan konteks Indikator Kinerja Merah & Pagu DPA aktif untuk user internal (non-Tamu)
    if (!isTamu && ctx.kinerja_ringkas && Array.isArray(ctx.kinerja_ringkas.indikator_merah) && ctx.kinerja_ringkas.indikator_merah.length > 0) {
      const topMerah = ctx.kinerja_ringkas.indikator_merah.slice(0, 5).map(function (m) {
        return '[' + m.jenis + '] ' + m.nama + ' (Target ' + m.target + ', Capaian ' + m.capaian + '%)';
      });
      lines.push('- Data Kinerja Puskesmas Belum Tercapai (bahan Latar Belakang): ' + topMerah.join('; '));
    }
    if (!isTamu && ctx.keuangan_ringkas && ctx.keuangan_ringkas.summary && ctx.keuangan_ringkas.summary.total_pagu_aktif > 0) {
      lines.push('- Info Pagu Anggaran Aktif Puskesmas Tahun ' + (ctx.tahun_aktif || '') + ': Total Pagu Rp ' + Math.round(ctx.keuangan_ringkas.summary.total_pagu_aktif).toLocaleString('id-ID'));
    }

    const ta = document.getElementById('aiPromptInput');
    if (ta) { ta.value = lines.join('\n'); ta.focus(); }

    if (typeof global.setAiStatus === 'function') {
      global.setAiStatus(
        'is-success',
        '<i class="fa-solid fa-circle-check"></i> Mode <strong>' + (isRevise ? 'Revisi Aktif' : 'Buat ' + kind + ' Baru') +
        '</strong> siap dengan acuan Matriks <strong>[' + esc(matriksRow.Kode) + ']</strong>' +
        (itemText ? ' — <em>' + esc(itemText) + '</em>' : '') + '. Klik <strong>Proses dengan Gemini AI</strong> di kanan bawah.'
      );
    }
  }

  function applySmartToolToKakAi(joined) {
    if (!joined || !joined.master) return;
    const m = joined.master || {}, b = joined.bab || {}, k = joined.klaster || {}, mp = joined.mapping || {};
    const text = [
      'ACUAN KATALOG 63 SMARTTOOLS ' + m.id_katalog + ' (' + m.nama_laporan + '):',
      '- Klaster & Unit : ' + (m.label_klaster || '-') + ' / ' + (m.unit_tim || '-'),
      '- Bab & EP Akreditasi : ' + m.bab + ' ' + m.ep_kode + ' (RDOWS: ' + m.kode_rdows + ')',
      '- Regulasi Lengkap : ' + (b.regulasi_lengkap || m.regulasi_inti || '-'),
      '- Pokok Pikiran Kunci : ' + (b.pokok_pikiran_kunci || '-'),
      '- Bukti Dokumen (D) Wajib : ' + (b.bukti_d_wajib || '-'),
      '- Hindari Jebakan Surveior : ' + (b.jebakan_surveior || '-'),
      '- Indikator Capaian & RTL Fokus : ' + (b.template_indikator_capaian || '-') + ' | ' + (b.template_rtl_fokus || '-'),
      '- Lintas Program & Lintas Sektor : ' + (mp.klaster_pendukung_lp || '-') + ' | ' + (mp.mitra_lintas_sektor_ls || '-')
    ].join('\n');

    const ta = document.getElementById('aiPromptInput');
    if (ta) {
      ta.value = (ta.value.trim() ? (ta.value.trim() + '\n\n') : '') + text;
      ta.focus();
    }
    if (typeof global.setAiStatus === 'function') {
      global.setAiStatus('is-success', '<i class="fa-solid fa-circle-check"></i> Acuan SmartTools <strong>' + esc(m.id_katalog) + '</strong> (' + esc(m.bab + ' ' + m.ep_kode) + ') disisipkan ke prompt AI.');
    }
  }

  function renderKakMatriksAiSlot() {
    const slot = document.getElementById('kaSmartToolsAiSlot');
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
    const kaItems = getMatriksKaItems(curMatriks, selectedKaKind);

    const matriksHtml = matriksList.length > 0
      ? [
          '<div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:9px;padding:10px 12px;margin-bottom:8px;">',
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">',
          '    <strong style="font-size:12px;color:#166534;">📋 Pilih KAP / KAK dari Matriks 20 Kelompok (Slot #13 — 26 KAP &amp; 70 KAK Wajib)</strong>',
          '    <span style="font-size:11px;color:#15803d;font-weight:700;">' + esc(curMatriks ? curMatriks.Cakupan_Bab_Akreditasi : '') + '</span>',
          '  </div>',
          '  <div style="display:grid;grid-template-columns:1.25fr 0.75fr;gap:6px;margin-bottom:6px;">',
          '    <div>',
          '      <label style="font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">1. Kelompok Klaster ILP / Bab (20):</label>',
          '      <select id="kaMxGroupSel" style="font-size:11.6px;padding:5px 7px;">',
                 matriksList.map(function (r) {
                   return '<option value="' + esc(r.Kode) + '"' + (r.Kode === selectedMatriksKode ? ' selected' : '') + '>[' + esc(r.Kode) + '] ' + esc(r.Cakupan_Bab_Akreditasi) + ' — ' + esc(String(r.Kelompok_Klaster_ILP || '').slice(0, 38)) + '</option>';
                 }).join(''),
          '      </select>',
          '    </div>',
          '    <div>',
          '      <label style="font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">2. Jenis Kerangka Acuan:</label>',
          '      <select id="kaMxKindSel" style="font-size:11.6px;padding:5px 7px;">',
          '        <option value="KAP"' + (selectedKaKind === 'KAP' ? ' selected' : '') + '>KAP — Pasangan Pedoman (26)</option>',
          '        <option value="KAK"' + (selectedKaKind === 'KAK' ? ' selected' : '') + '>KAK — Pasangan Panduan (70)</option>',
          '      </select>',
          '    </div>',
          '  </div>',
          '  <div style="margin-bottom:7px;">',
          '    <label style="font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;display:block;">3. Pilih Target ' + esc(selectedKaKind) + ' (' + kaItems.length + ' dokumen di kelompok ini):</label>',
          '    <select id="kaMxItemSel" style="font-size:11.6px;padding:5px 7px;">',
               kaItems.map(function (it, i) {
                 return '<option value="' + i + '"' + (String(i) === String(selectedMatriksItemIdx) ? ' selected' : '') + '>' + esc(it) + '</option>';
               }).join(''),
          '      <option value="ALL"' + (selectedMatriksItemIdx === 'ALL' ? ' selected' : '') + '>— Seluruh Cakupan ' + esc(selectedKaKind) + ' Kelompok [' + esc(selectedMatriksKode) + '] —</option>',
          '    </select>',
          '  </div>',
          '  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">',
          '    <button type="button" class="btn btn-sm btn-primary" id="btnKaMxCreate" style="width:auto;">✨ Buat ' + esc(selectedKaKind) + ' Baru dari Matriks</button>',
          '    <button type="button" class="btn btn-sm btn-outline" id="btnKaMxAudit" style="width:auto;border-color:#15803d !important;color:#166534;">🧪 Uji &amp; Revisi Aktif vs Matriks</button>',
          '    <button type="button" class="btn btn-sm btn-ghost" id="btnKaMxDrawer" style="width:auto;margin-left:auto;">👁️ Detail Matriks</button>',
          '  </div>',
          '</div>'
        ].join('')
      : [
          '<div style="background:#fffbeb;border:1.5px solid #fcd34d;border-radius:9px;padding:9px 11px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
          '  <div style="font-size:11.8px;color:#92400e;"><strong>📋 Matriks 20 Dokumen Akreditasi (Slot #13)</strong> belum terbaca di cache browser.</div>',
          '  <button type="button" class="btn btn-sm btn-outline" id="btnKaMxRefreshL2" style="width:auto;">🔄 Segarkan Data L2</button>',
          '</div>'
        ].join('');

    const stHtml = [
      '<div style="background:#f0f9ff;border:1.5px solid #bae6fd;border-radius:9px;padding:8px 11px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
      '  <div style="font-size:11.8px;color:#0f4c5c;min-width:0;flex:1;">',
      (mSt
        ? '<strong>🧩 Katalog 63 SmartTools:</strong> <code>' + esc(mSt.id_katalog) + '</code> — ' + esc(mSt.nama_laporan) + ' (' + esc(mSt.bab + ' ' + mSt.ep_kode) + ')'
        : '<strong>🧩 Katalog 63 SmartTools (ILP × EP):</strong> Sisipkan pokok pikiran, indikator capaian &amp; jebakan surveior.'),
      '  </div>',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '    <button type="button" class="btn btn-sm btn-outline" id="btnKaPickSt" style="width:auto;">🔍 Pilih 63 Katalog</button>',
      (mSt ? '    <button type="button" class="btn btn-sm btn-primary" id="btnKaApplySt" style="width:auto;">✨ Sisipkan</button>' : ''),
      '  </div>',
      '</div>'
    ].join('');

    slot.innerHTML = matriksHtml + stHtml;

    const grpSel = slot.querySelector('#kaMxGroupSel');
    const kindSel = slot.querySelector('#kaMxKindSel');
    const itemSel = slot.querySelector('#kaMxItemSel');
    if (grpSel) grpSel.addEventListener('change', function () { selectedMatriksKode = this.value; selectedMatriksItemIdx = '0'; renderKakMatriksAiSlot(); });
    if (kindSel) kindSel.addEventListener('change', function () { selectedKaKind = this.value; selectedMatriksItemIdx = '0'; renderKakMatriksAiSlot(); });
    if (itemSel) itemSel.addEventListener('change', function () { selectedMatriksItemIdx = this.value; });

    const getChosenText = function () {
      if (selectedMatriksItemIdx === 'ALL') return '';
      return kaItems[Number(selectedMatriksItemIdx)] || kaItems[0] || '';
    };

    const btnCreate = slot.querySelector('#btnKaMxCreate');
    if (btnCreate && curMatriks) btnCreate.addEventListener('click', function () { applyMatriksKaToAi(curMatriks, selectedKaKind, getChosenText(), 'generate'); });

    const btnAudit = slot.querySelector('#btnKaMxAudit');
    if (btnAudit && curMatriks) btnAudit.addEventListener('click', function () { applyMatriksKaToAi(curMatriks, selectedKaKind, getChosenText(), 'revise'); });

    const btnDr = slot.querySelector('#btnKaMxDrawer');
    if (btnDr) btnDr.addEventListener('click', function () { if (global.PKMGeneratorAdapter) global.PKMGeneratorAdapter.openDrawer('matriks'); });

    const btnRef = slot.querySelector('#btnKaMxRefreshL2');
    if (btnRef) {
      btnRef.addEventListener('click', async function () {
        btnRef.disabled = true; btnRef.textContent = '⏳ Menyegarkan...';
        try { if (B && typeof B.refreshSmartTools === 'function') await B.refreshSmartTools(); }
        finally { renderKakMatriksAiSlot(); }
      });
    }

    const btnPickSt = slot.querySelector('#btnKaPickSt');
    if (btnPickSt) {
      btnPickSt.addEventListener('click', function () {
        if (B && B.openSmartToolsPickerModal) {
          B.openSmartToolsPickerModal(function (joined) {
            activeSmartTool = joined;
            renderKakMatriksAiSlot();
            applySmartToolToKakAi(joined);
          });
        }
      });
    }
    const btnApplySt = slot.querySelector('#btnKaApplySt');
    if (btnApplySt && selSt) btnApplySt.addEventListener('click', function () { applySmartToolToKakAi(selSt); });
  }

  function patchOpenAiModal() {
    if (typeof global.openAiModal === 'function' && !global.openAiModal._pkmKakPatched) {
      const origOpen = global.openAiModal;
      global.openAiModal = function () {
        selectedKaKind = (global.currentDocMode === 'kak') ? 'KAK' : 'KAP';
        selectedMatriksItemIdx = '0';
        const res = origOpen.apply(this, arguments);
        renderKakMatriksAiSlot();
        return res;
      };
      global.openAiModal._pkmKakPatched = true;
    }
  }

  global.addEventListener('pkm-generator-ready', function (e) {
    initKaSidebarResizer();
    applyEcosystemContextToKak(e.detail);
    patchOpenAiModal();
  });

  global.addEventListener('pkm-smarttool-selected', function (e) {
    activeSmartTool = e.detail || null;
    renderKakMatriksAiSlot();
  });

  global.addEventListener('pkm-matriks-selected', function (e) {
    if (e.detail && e.detail.Kode) {
      selectedMatriksKode = String(e.detail.Kode);
      selectedMatriksItemIdx = '0';
      renderKakMatriksAiSlot();
    }
  });

  document.addEventListener('DOMContentLoaded', function () {
    initKaSidebarResizer();
    patchOpenAiModal();
    setTimeout(function () {
      if (global.PKMGeneratorBridge && global.PKMGeneratorBridge.getContext()) {
        applyEcosystemContextToKak({
          authenticated: true,
          context: global.PKMGeneratorBridge.getContext()
        });
      }
    }, 450);
  });
})(window);
