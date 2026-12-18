/**
 * ============================================================================
 * FILE: sop/sop-ecosystem-hook.js (v4.6 — Native Binding Generator SOP AP)
 * Menghubungkan Generator SOP AP (jdih/sop/) secara langsung tanpa mengubah
 * script.js maupun style.css bawaan:
 *   1. Sinkronisasi otomatis Kop Instansi, Kepala Puskesmas, NIP, Kode Surat
 *      (SOP/430.9.3.15), dan Tahun Berjalan Server
 *   2. Sandbox UU PDP ketat untuk Role TAMU (membersihkan data bawaan
 *      Puskesmas Jambesari, nama & NIP pimpinan, kode 430.9.3.15 & logo)
 *   3. Sensor NIP untuk Role SURVEYOR
 *   4. Tombol "Pilih Kode Permendagri" langsung mengisi #inpKodeDepan
 *   5. Pemilih 63 Katalog SmartTools langsung di dalam Modal Asisten AI SOP
 *      (mengisi Dasar Hukum bebas PermenPANRB 35/2012 + Prompt AI terstruktur)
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

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = String(val === undefined || val === null ? '' : val);
  }

  function applyEcosystemContextToSop(detail) {
    if (!detail || !detail.authenticated || !detail.context) return;
    const ctx = detail.context;
    const mode = ctx.mode || 'INTERNAL_FULL';
    const kop = ctx.kop || {};
    const tahunAktif = String(ctx.tahun_aktif || new Date().getFullYear());

    if (mode === 'TAMU_SANDBOX') {
      // Bersihkan total identitas & PII bawaan Puskesmas Jambesari (UU PDP)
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
      // INTERNAL_FULL (Karyawan / Admin / Super Admin)
      if (kop.pemerintah_daerah) setVal('cfgPemda', kop.pemerintah_daerah);
      if (kop.dinas_induk) setVal('cfgDinas', kop.dinas_induk);
      if (kop.nama_puskesmas) setVal('cfgPuskesmas', kop.nama_puskesmas);
      if (kop.kepala_nama) setVal('cfgKaPuskesmas', kop.kepala_nama);
      if (kop.kepala_nip) setVal('cfgNipKa', kop.kepala_nip);
      if (kop.kode_instansi_surat) setVal('inpKodeUnit', 'SOP/' + kop.kode_instansi_surat);
      setVal('inpTahun', tahunAktif);
      populatePelaksanaDatalist(ctx);
    }

    if (typeof global.syncNomorSOPFromParts === 'function') {
      global.syncNomorSOPFromParts(false);
    } else if (typeof global.updatePreview === 'function') {
      global.updatePreview();
    }

    mountNomorPermendagriHelper();
    renderSmartToolsAiBar();
  }

  function populatePelaksanaDatalist(ctx) {
    const dl = document.getElementById('sopPelaksanaSuggest');
    if (!dl || !ctx) return;
    const set = new Set();
    (ctx.org_units || []).forEach(function (u) {
      if (u && u.nama_unit) set.add(String(u.nama_unit).trim());
    });
    (ctx.pegawai || []).forEach(function (p) {
      if (p && p.jabatan) set.add(String(p.jabatan).trim());
    });
    dl.innerHTML = Array.from(set).sort().map(function (label) {
      const safe = label.replace(/"/g, '&quot;');
      return '<option value="' + safe + '">';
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

    // Tangkap klik tombol "Pakai" di laci Kode Surat agar langsung mengisi #inpKodeDepan SOP
    document.addEventListener('click', function (e) {
      const useBtn = e.target && e.target.closest && e.target.closest('#pkmGaDrawer button[data-ga-usek]');
      if (!useBtn) return;
      const kode = String(useBtn.dataset.gaUsek || '').trim();
      if (!kode) return;
      setVal('inpKodeDepan', kode);
      if (typeof global.syncNomorSOPFromParts === 'function') global.syncNomorSOPFromParts(false);
    });
  }

  /* ==========================================================================
   * 2. INTEGRASI 63 KATALOG SMARTTOOLS DI DALAM MODAL ASISTEN AI SOP
   * ========================================================================== */

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function applySmartToolToSopFormAndPrompt(joined) {
    if (!joined || !joined.master) return;
    const m = joined.master || {};
    const b = joined.bab || {};
    const k = joined.klaster || {};
    const mp = joined.mapping || {};
    const B = global.PKMGeneratorBridge;
    const ctx = (B && B.getContext()) || {};
    const isTamu = ctx.mode === 'TAMU_SANDBOX';

    // 1. Tambahkan regulasi inti ke Dasar Hukum SOP (otomatis melewati filter isPermenpan35)
    const rawReg = String(b.regulasi_lengkap || m.regulasi_inti || '').trim();
    if (rawReg && Array.isArray(global.dasarHukumList)) {
      const parts = rawReg.split(/[;|\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
      let added = 0;
      parts.forEach(function (reg) {
        if (typeof global.isPermenpan35 === 'function' && global.isPermenpan35(reg)) return;
        const exists = global.dasarHukumList.some(function (d) { return d.toLowerCase() === reg.toLowerCase(); });
        if (!exists && added < 4) {
          global.dasarHukumList.push(reg);
          added++;
        }
      });
      if (added > 0 && typeof global.renderTags === 'function') {
        global.renderTags();
        if (typeof global.updatePreview === 'function') global.updatePreview();
      }
    }

    // 2. Rakit prompt AI terstruktur & hemat token langsung di #inpAIPrompt
    const lines = [
      'Susun SOP AP Puskesmas yang mengacu tepat pada Katalog SmartTools ' + m.id_katalog + ' (' + m.nama_laporan + ').',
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
    if (ta) {
      ta.value = lines.join('\n');
      ta.focus();
    }

    if (typeof global.showAIStatus === 'function') {
      global.showAIStatus(
        'success',
        '<i class="fa-solid fa-circle-check"></i> Acuan SmartTools <strong>' + esc(m.id_katalog) + '</strong> (' + esc(m.bab + ' ' + m.ep_kode) + ') telah disisipkan ke Prompt AI &amp; Dasar Hukum SOP. Klik <strong>Jalankan AI Gemini</strong> untuk menghasilkan SOP.'
      );
    }
  }

  function renderSmartToolsAiBar() {
    const slot = document.getElementById('sopSmartToolsAiSlot');
    if (!slot) return;

    const sel = activeSmartTool;
    const m = sel && sel.master;

    slot.innerHTML = [
      '<div style="background:#f0f9ff;border:1.5px solid #bae6fd;border-radius:9px;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
      '  <div style="font-size:12px;color:#0f4c5c;min-width:0;flex:1;">',
      (m
        ? '<strong>🧩 Acuan SmartTools Aktif:</strong> <code>' + esc(m.id_katalog) + '</code> — ' + esc(m.nama_laporan) + ' <span style="color:#475569;">(' + esc(m.bab + ' ' + m.ep_kode) + ')</span>'
        : '<strong>🧩 Integrasi 63 Katalog SmartTools (ILP × Akreditasi):</strong> Pilih acuan Bab/EP agar SOP otomatis selaras standar surveior.'),
      '  </div>',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '    <button type="button" class="btn btn-sm btn-outline" id="btnSopPickStModal" style="width:auto;">🔍 Pilih Acuan</button>',
      (m ? '    <button type="button" class="btn btn-sm btn-primary" id="btnSopApplySt" style="width:auto;">✨ Terapkan ke Prompt &amp; Dasar Hukum</button>' : ''),
      '  </div>',
      '</div>'
    ].join('');

    const pickBtn = slot.querySelector('#btnSopPickStModal');
    if (pickBtn) {
      pickBtn.addEventListener('click', function () {
        if (global.PKMGeneratorBridge && global.PKMGeneratorBridge.openSmartToolsPickerModal) {
          global.PKMGeneratorBridge.openSmartToolsPickerModal(function (joined) {
            activeSmartTool = joined;
            renderSmartToolsAiBar();
            applySmartToolToSopFormAndPrompt(joined);
          });
        }
      });
    }

    const applyBtn = slot.querySelector('#btnSopApplySt');
    if (applyBtn && sel) {
      applyBtn.addEventListener('click', function () {
        applySmartToolToSopFormAndPrompt(sel);
      });
    }
  }

  // Dengarkan event siap dari PKMGeneratorBridge & pemilihan SmartTool dari laci samping
  global.addEventListener('pkm-generator-ready', function (e) {
    applyEcosystemContextToSop(e.detail);
  });

  global.addEventListener('pkm-smarttool-selected', function (e) {
    activeSmartTool = e.detail || null;
    renderSmartToolsAiBar();
  });

  // Fallback jika event sudah terlanjur terpancar sebelum skrip ini selesai dimuat
  document.addEventListener('DOMContentLoaded', function () {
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
