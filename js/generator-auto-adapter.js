/**
 * ============================================================================
 * FILE: js/generator-auto-adapter.js (Versi Utuh v4.6 — Plugin 5 Generator)
 * Pasang di 5 Generator (SOP, Regulasi, KAP/KAK, Perencanaan TQM, Laporan)
 * dengan hanya menambahkan atribut data-pkm-app pada tag <script>.
 *
 * Fitur Non-Destruktif (Tidak Merusak CSS/Layout Cetak Generator Eksisting):
 *   1. Auto-init PKMGeneratorBridge (Gerbang Login SSO + Pita Status Role)
 *   2. Tombol "⚡ Panel Ekosistem & SmartTools" di pita atas yang membuka
 *      laci samping berisi 4 tab siap pakai:
 *      - 🧩 SmartTools (63 Katalog ILP × Akreditasi + 4-Tabel Join + Salin Prompt AI)
 *      - 🏢 Kop, Pimpinan & Pegawai (Auto-Fill Heuristik + Salin Cepat)
 *      - 📑 Nomor Surat Permendagri (Cari 168+ Kode + Susun Nomor 430.9.3.15)
 *      - 📊 Kinerja Merah & 💰 Pagu DPA/LRA (Sesuai Role & flag_keuangan_anggaran)
 *   3. Hook API: window.PKMGeneratorAdapter.onSmartToolSelected(cb)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const currentScript = document.currentScript;
  const APP_CODE = String((currentScript && currentScript.dataset && currentScript.dataset.pkmApp) || 'generic').toLowerCase();
  const APP_NAME = String((currentScript && currentScript.dataset && currentScript.dataset.pkmName) || document.title || 'Generator Puskesmas');
  const AUTO_FILL = !currentScript || currentScript.dataset.pkmAutofill !== 'false';

  const adapterState = {
    boot: null,
    activeDrawerTab: 'smarttools',
    selectedKatalog: null,
    listeners: []
  };

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtRp(n) {
    const v = Math.round(Number(n) || 0);
    return (v < 0 ? '-' : '') + 'Rp ' + Math.abs(v).toLocaleString('id-ID');
  }

  function toast(msg) {
    let el = document.getElementById('pkmGaToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pkmGaToast';
      el.className = 'no-print';
      el.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:99998;background:#0f4c5c;color:#ffffff;padding:10px 14px;border-radius:10px;font-family:Inter,-apple-system,Segoe UI,sans-serif;font-size:12.5px;font-weight:700;box-shadow:0 10px 24px rgba(15,23,42,0.28);transition:opacity 0.2s;';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.style.opacity = '0'; setTimeout(function () { el.style.display = 'none'; }, 220); }, 2600);
  }

  async function copyClip(text, label) {
    try {
      await navigator.clipboard.writeText(String(text || ''));
      toast('✅ ' + (label || 'Teks') + ' disalin ke clipboard!');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = String(text || '');
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast('✅ ' + (label || 'Teks') + ' disalin!');
    }
  }

  /* ==========================================================================
   * 1. AUTO-FILL HEURISTIK AMAN UNTUK FIELD KOP & PIMPINAN
   *    (Hanya mengisi input teks yang masih kosong / default generik,
   *     dan TIDAK berjalan pada mode TAMU_SANDBOX)
   * ========================================================================== */

  function runSafeHeuristicKopFill(ctx, forceOverwrite) {
    if (!ctx || !ctx.kop || ctx.mode === 'TAMU_SANDBOX') return 0;
    const kop = ctx.kop;
    const isSurveyor = ctx.mode === 'SURVEYOR_PREVIEW';
    let filled = 0;

    const rules = [
      { val: kop.nama_puskesmas, rx: /(nama.?puskesmas|instansi|unit.?kerja.?kop|faskes|fasyankes)/i },
      { val: kop.pemerintah_daerah, rx: /(pemerintah.?daerah|pemkab|pemda|kabupaten.?kop)/i },
      { val: kop.dinas_induk, rx: /(dinas.?kesehatan|dinas.?induk|opd.?induk)/i },
      { val: kop.alamat_kantor, rx: /(alamat.?kantor|alamat.?puskesmas|alamat.?kop)/i },
      { val: kop.email_resmi, rx: /(email.?puskesmas|email.?resmi|email.?kop)/i },
      { val: kop.website_resmi, rx: /(website.?puskesmas|web.?resmi|situs.?kop)/i },
      { val: kop.kode_instansi_surat, rx: /(kode.?instansi|kode.?opd|kode.?unit.?surat)/i },
      { val: kop.kepala_nama, rx: /(nama.?kepala|kapus.?nama|kepala.?puskesmas|pejabat.?pengesah)/i },
      { val: isSurveyor ? '' : kop.kepala_nip, rx: /(nip.?kepala|kapus.?nip)/i },
      { val: kop.kasubag_tu_nama, rx: /(nama.?ktu|kasubag.?tu.?nama|nama.?kasubag)/i },
      { val: isSurveyor ? '' : kop.kasubag_tu_nip, rx: /(nip.?ktu|kasubag.?tu.?nip)/i }
    ];

    document.querySelectorAll('input[type="text"], input[type="email"], input:not([type])').forEach(function (inp) {
      if (inp.closest('#pkmGaDrawer') || inp.closest('#pkmStPickerModal') || inp.readOnly || inp.disabled) return;
      const key = [inp.id || '', inp.name || '', inp.placeholder || '', inp.getAttribute('aria-label') || ''].join(' ');
      if (!key.trim()) return;
      const curVal = String(inp.value || '').trim();
      const canFill = forceOverwrite || !curVal || /^(UPTD PUSKESMAS \.\.\.|Jl\. \.\.\.)$/i.test(curVal);
      if (!canFill) return;

      for (let i = 0; i < rules.length; i++) {
        if (rules[i].val && rules[i].rx.test(key)) {
          inp.value = String(rules[i].val);
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          filled++;
          break;
        }
      }
    });
    return filled;
  }

  /* ==========================================================================
   * 2. LACI SAMPING TERPADU (SMARTTOOLS, KOP/PEGAWAI, PERMENDAGRI, KINERJA/KEU)
   * ========================================================================== */

  function injectAdapterStyles() {
    if (document.getElementById('pkmGaStyles')) return;
    const st = document.createElement('style');
    st.id = 'pkmGaStyles';
    st.textContent = [
      '#pkmGaDrawerBackdrop { position:fixed;inset:0;background:rgba(15,23,42,0.45);z-index:99980;display:none; }',
      '#pkmGaDrawer { position:fixed;top:0;right:0;bottom:0;width:540px;max-width:96vw;background:#ffffff;z-index:99985;box-shadow:-12px 0 36px rgba(15,23,42,0.28);display:none;flex-direction:column;font-family:Inter,-apple-system,Segoe UI,sans-serif;color:#0f172a;font-size:13px; }',
      '.pkmga-head { background:linear-gradient(135deg,#0a3642,#0f4c5c);color:#ffffff;padding:13px 16px;display:flex;align-items:center;justify-content:space-between;gap:8px; }',
      '.pkmga-tabs { display:flex;gap:4px;padding:8px 12px;background:#f8fafc;border-bottom:1px solid #e2e8f0;overflow-x:auto; }',
      '.pkmga-tab { padding:6px 10px;border-radius:7px;border:1px solid #cbd5e1;background:#ffffff;color:#334155;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap; }',
      '.pkmga-tab.active { background:#0f4c5c;color:#ffffff;border-color:#0f4c5c; }',
      '.pkmga-body { padding:14px;overflow-y:auto;flex:1; }',
      '.pkmga-box { border:1px solid #e2e8f0;border-radius:10px;padding:11px 12px;margin-bottom:10px;background:#ffffff; }',
      '.pkmga-inp, .pkmga-sel { width:100%;padding:7px 9px;border:1.5px solid #cbd5e1;border-radius:7px;font-size:12.5px;font-family:inherit;box-sizing:border-box; }',
      '.pkmga-btn { display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:7px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:12px;font-weight:700;cursor:pointer; }',
      '.pkmga-btn-primary { background:#0f4c5c;color:#ffffff;border-color:#0f4c5c; }',
      '.pkmga-btn-amber { background:#f59e0b;color:#0f172a;border-color:#d97706; }',
      '.pkmga-pill { display:inline-block;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:#e0f2fe;color:#075985; }'
    ].join('\n');
    document.head.appendChild(st);
  }

  function ensureDrawerDom() {
    injectAdapterStyles();
    if (document.getElementById('pkmGaDrawer')) return;

    const bd = document.createElement('div');
    bd.id = 'pkmGaDrawerBackdrop';
    bd.className = 'no-print';
    bd.addEventListener('click', closeDrawer);
    document.body.appendChild(bd);

    const dr = document.createElement('div');
    dr.id = 'pkmGaDrawer';
    dr.className = 'no-print';
    dr.innerHTML = [
      '<div class="pkmga-head">',
      '  <div><strong style="font-size:14.5px;">⚡ Panel Ekosistem &amp; 12 CSV SmartTools</strong><div style="font-size:11px;color:#bae6fd;">' + esc(APP_NAME) + '</div></div>',
      '  <button type="button" id="pkmGaCloseBtn" style="background:none;border:none;color:#ffffff;font-size:24px;cursor:pointer;line-height:1;">&times;</button>',
      '</div>',
      '<div class="pkmga-tabs" id="pkmGaTabs">',
      '  <button type="button" class="pkmga-tab active" data-gatab="smarttools">🧩 SmartTools (63)</button>',
      '  <button type="button" class="pkmga-tab" data-gatab="kop">🏢 Kop &amp; Pegawai</button>',
      '  <button type="button" class="pkmga-tab" data-gatab="surat">📑 Kode Surat</button>',
      '  <button type="button" class="pkmga-tab" data-gatab="data">📊 Kinerja &amp; Anggaran</button>',
      '</div>',
      '<div class="pkmga-body" id="pkmGaBody"></div>'
    ].join('');
    document.body.appendChild(dr);

    dr.querySelector('#pkmGaCloseBtn').addEventListener('click', closeDrawer);
    dr.querySelectorAll('button[data-gatab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        adapterState.activeDrawerTab = btn.dataset.gatab;
        dr.querySelectorAll('button[data-gatab]').forEach(function (x) { x.classList.toggle('active', x === btn); });
        renderDrawerTab();
      });
    });
  }

  function openDrawer(tabName) {
    ensureDrawerDom();
    if (tabName) {
      adapterState.activeDrawerTab = tabName;
      document.querySelectorAll('#pkmGaTabs button[data-gatab]').forEach(function (x) {
        x.classList.toggle('active', x.dataset.gatab === tabName);
      });
    }
    document.getElementById('pkmGaDrawerBackdrop').style.display = 'block';
    document.getElementById('pkmGaDrawer').style.display = 'flex';
    renderDrawerTab();
  }

  function closeDrawer() {
    const bd = document.getElementById('pkmGaDrawerBackdrop');
    const dr = document.getElementById('pkmGaDrawer');
    if (bd) bd.style.display = 'none';
    if (dr) dr.style.display = 'none';
  }

  function renderDrawerTab() {
    const body = document.getElementById('pkmGaBody');
    if (!body) return;
    const B = global.PKMGeneratorBridge;
    const ctx = (B && B.getContext()) || {};
    const tab = adapterState.activeDrawerTab;

    if (tab === 'smarttools') { renderTabSmartTools(body, B, ctx); return; }
    if (tab === 'kop') { renderTabKopPegawai(body, B, ctx); return; }
    if (tab === 'surat') { renderTabKodeSurat(body, B, ctx); return; }
    if (tab === 'data') { renderTabKinerjaKeuangan(body, B, ctx); return; }
  }

  function renderTabSmartTools(body, B, ctx) {
    const stIdx = B.getSmartToolsIndex();
    if (!stIdx || !stIdx.masterList || !stIdx.masterList.length) {
      body.innerHTML = '<div class="pkmga-box" style="background:#fffbeb;border-color:#fcd34d;">⚠️ Indeks 12 CSV SmartTools belum dimuat. Pastikan 12 CSV telah diunggah di Panel Pengelola → Pengaturan.</div>';
      return;
    }

    const sel = adapterState.selectedKatalog;
    const detailHtml = sel ? buildSmartToolDetailCard(sel, B, ctx) : '';

    body.innerHTML = [
      detailHtml,
      '<div class="pkmga-box" style="background:#f8fafc;">',
      '  <div style="font-weight:800;color:#0f4c5c;margin-bottom:6px;">🔍 Cari di 63 Katalog Relasional (5 Klaster ILP × 5 Bab Akreditasi)</div>',
      '  <div style="display:grid;grid-template-columns:1.6fr 1fr 1fr;gap:6px;margin-bottom:8px;">',
      '    <input type="text" id="gaStQ" class="pkmga-inp" placeholder="Cari EP, HVA, ICRA, INM...">',
      '    <select id="gaStKl" class="pkmga-sel"><option value="all">Semua Klaster</option><option value="klaster1">Klaster 1</option><option value="klaster2">Klaster 2</option><option value="klaster3">Klaster 3</option><option value="klaster4">Klaster 4</option><option value="lintas">Lintas Klaster</option></select>',
      '    <select id="gaStBab" class="pkmga-sel"><option value="all">Semua Bab</option><option value="bab i">Bab I</option><option value="bab ii">Bab II</option><option value="bab iii">Bab III</option><option value="bab iv">Bab IV</option><option value="bab v">Bab V</option></select>',
      '  </div>',
      '  <div id="gaStList" style="display:flex;flex-direction:column;gap:6px;max-height:52vh;overflow-y:auto;"></div>',
      '</div>'
    ].join('');

    function paintList() {
      const list = B.searchSmartTools({
        query: body.querySelector('#gaStQ').value,
        klaster: body.querySelector('#gaStKl').value,
        bab: body.querySelector('#gaStBab').value
      });
      const box = body.querySelector('#gaStList');
      box.innerHTML = list.length ? list.map(function (m) {
        return '<div style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
          '<div style="min-width:0;"><div style="font-size:11px;color:#0f4c5c;font-weight:800;"><code>' + esc(m.id_katalog) + '</code> • ' + esc(m.bab) + ' ' + esc(m.ep_kode) + '</div>' +
          '<div style="font-weight:700;font-size:12.5px;margin:2px 0;">' + esc(m.nama_laporan) + '</div>' +
          '<div style="font-size:11px;color:#64748b;">' + esc(m.label_klaster) + ' • Tool: <code>' + esc(m.id_tool_utama) + '</code></div></div>' +
          '<button type="button" class="pkmga-btn pkmga-btn-primary" data-ga-openst="' + esc(m.id_katalog) + '">Buka</button></div>';
      }).join('') : '<div style="text-align:center;color:#64748b;padding:14px;">Tidak ada katalog yang cocok.</div>';

      box.querySelectorAll('button[data-ga-openst]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const joined = B.resolveKatalog(btn.dataset.gaOpenst);
          selectSmartTool(joined);
          renderDrawerTab();
        });
      });
    }

    if (sel) {
      const btnCopyAi = body.querySelector('#btnGaCopyAiCtx');
      if (btnCopyAi) {
        btnCopyAi.addEventListener('click', function () {
          const pack = B.buildCompactAiContext(sel.id_katalog, {
            includeJdihLimit: 10,
            includeKinerjaMerah: APP_CODE === 'perencanaan' || APP_CODE === 'laporan',
            includeKeuangan: APP_CODE === 'perencanaan' || APP_CODE === 'laporan'
          });
          copyClip(JSON.stringify(pack, null, 2), 'Konteks AI Hemat Token (' + sel.id_katalog + ')');
        });
      }
      const btnCopyTxt = body.querySelector('#btnGaCopySummaryTxt');
      if (btnCopyTxt) {
        btnCopyTxt.addEventListener('click', function () {
          const b = sel.bab || {}, k = sel.klaster || {}, m = sel.master || {}, mp = sel.mapping || {};
          const txt = [
            'ACUAN SMARTTOOLS: ' + m.id_katalog + ' — ' + m.nama_laporan,
            'Bab/EP: ' + m.bab + ' ' + m.ep_kode + ' (RDOWS: ' + m.kode_rdows + ') | Klaster: ' + m.label_klaster,
            'Regulasi: ' + (b.regulasi_lengkap || m.regulasi_inti || '-'),
            'Pokok Pikiran: ' + (b.pokok_pikiran_kunci || '-'),
            'Bukti D Wajib: ' + (b.bukti_d_wajib || '-'),
            'Jebakan Surveior: ' + (b.jebakan_surveior || '-'),
            'Standar Operasional: ' + (k.standar_ideal_operasional || '-'),
            'Tabel Utama: ' + (k.tabel_utama_judul || '-') + ' [' + (k.tabel_utama_kolom || '-') + ']',
            'LP / LS: ' + (mp.klaster_pendukung_lp || '-') + ' | ' + (mp.mitra_lintas_sektor_ls || '-')
          ].join('\n');
          copyClip(txt, 'Ringkasan Acuan ' + m.id_katalog);
        });
      }
      const btnClr = body.querySelector('#btnGaClearSel');
      if (btnClr) btnClr.addEventListener('click', function () { adapterState.selectedKatalog = null; renderDrawerTab(); });
    }

    body.querySelector('#gaStQ').addEventListener('input', paintList);
    body.querySelector('#gaStKl').addEventListener('change', paintList);
    body.querySelector('#gaStBab').addEventListener('change', paintList);
    paintList();
  }

  function buildSmartToolDetailCard(sel) {
    const m = sel.master || {}, b = sel.bab || {}, k = sel.klaster || {}, mp = sel.mapping || {};
    return [
      '<div class="pkmga-box" style="background:#f0f9ff;border:1.5px solid #0284c7;">',
      '  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">',
      '    <div><span class="pkmga-pill">' + esc(m.id_katalog) + '</span> <span class="pkmga-pill">' + esc(m.kode_rdows) + '</span> <strong style="display:block;font-size:13.5px;margin-top:4px;color:#0f4c5c;">' + esc(m.nama_laporan) + '</strong></div>',
      '    <button type="button" class="pkmga-btn" id="btnGaClearSel">✕</button>',
      '  </div>',
      '  <div style="font-size:11.8px;margin-top:6px;line-height:1.45;color:#1e293b;">',
      '    <div><strong>Bab/EP:</strong> ' + esc(m.bab + ' — ' + m.ep_kode) + '</div>',
      '    <div><strong>Tool Utama:</strong> <code>' + esc(m.id_tool_utama) + '</code>' + (m.id_tool_pendukung ? ' • Pendukung: <code>' + esc(m.id_tool_pendukung) + '</code>' : '') + '</div>',
      '    <div style="margin-top:5px;"><strong>🎯 Pokok Pikiran:</strong> ' + esc(b.pokok_pikiran_kunci || '-') + '</div>',
      '    <div style="margin-top:4px;"><strong>📂 Bukti D Wajib:</strong> ' + esc(b.bukti_d_wajib || '-') + '</div>',
      '    <div style="margin-top:4px;color:#991b1b;"><strong>⚠️ Jebakan Surveior:</strong> ' + esc(b.jebakan_surveior || '-') + '</div>',
      '    <div style="margin-top:4px;"><strong>📊 Tabel Utama:</strong> ' + esc(k.tabel_utama_judul || '-') + ' <code>[' + esc(k.tabel_utama_kolom || '-') + ']</code></div>',
      '    <div style="margin-top:4px;"><strong>🤝 LP / LS:</strong> ' + esc(mp.klaster_pendukung_lp || '-') + ' | ' + esc(mp.mitra_lintas_sektor_ls || '-') + '</div>',
      '  </div>',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">',
      '    <button type="button" class="pkmga-btn pkmga-btn-primary" id="btnGaCopyAiCtx">🤖 Salin JSON Konteks AI</button>',
      '    <button type="button" class="pkmga-btn pkmga-btn-amber" id="btnGaCopySummaryTxt">📋 Salin Teks Acuan</button>',
      '  </div>',
      '</div>'
    ].join('');
  }

  function renderTabKopPegawai(body, B, ctx) {
    const isTamu = ctx.mode === 'TAMU_SANDBOX';
    const kop = ctx.kop || {};
    const peg = ctx.pegawai || [];

    if (isTamu) {
      body.innerHTML = '<div class="pkmga-box" style="background:#e0f2fe;border-color:#0284c7;">🛡️ <strong>Mode Akun Tamu (Sandbox):</strong> Identitas Kop Surat, Kepala Puskesmas, NIP, dan Daftar Pegawai internal UPTD Puskesmas Jambesari tidak dimuat sesuai perlindungan UU PDP. Anda bebas mengisi kop instansi Anda sendiri secara manual pada form generator.</div>';
      return;
    }

    const kopFields = [
      ['Pemerintah Daerah', kop.pemerintah_daerah],
      ['Dinas Induk', kop.dinas_induk],
      ['Nama Puskesmas', kop.nama_puskesmas],
      ['Alamat Kantor', kop.alamat_kantor],
      ['Email Resmi', kop.email_resmi],
      ['Website Resmi', kop.website_resmi],
      ['Kode Instansi Surat', kop.kode_instansi_surat],
      ['Kepala Puskesmas', kop.kepala_nama],
      ['NIP Kepala', kop.kepala_nip || '(Disensor pada mode Surveyor)'],
      ['Kasubag TU', kop.kasubag_tu_nama]
    ];

    body.innerHTML = [
      '<div class="pkmga-box">',
      '  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;">',
      '    <strong style="color:#0f4c5c;">🏢 Identitas Kop Aktif (' + esc(kop.versi_id || 'V1') + ')</strong>',
      '    <button type="button" class="pkmga-btn pkmga-btn-primary" id="btnGaForceAutofill">⚡ Isi Otomatis Form</button>',
      '  </div>',
      kopFields.map(function (f) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 0;border-bottom:1px dashed #e2e8f0;font-size:12px;">' +
          '<div><span style="color:#64748b;">' + esc(f[0]) + ':</span> <strong>' + esc(f[1] || '-') + '</strong></div>' +
          (f[1] && String(f[1]).indexOf('Disensor') === -1 ? '<button type="button" class="pkmga-btn" data-ga-cp="' + esc(f[1]) + '">📋</button>' : '') + '</div>';
      }).join(''),
      '</div>',
      '<div class="pkmga-box">',
      '  <strong style="color:#0f4c5c;display:block;margin-bottom:6px;">👥 Direktori Pegawai Aktif (' + peg.length + ')</strong>',
      (peg.length ? '<input type="text" id="gaPegQ" class="pkmga-inp" placeholder="Cari nama, NIP atau jabatan..." style="margin-bottom:8px;"><div id="gaPegList" style="max-height:36vh;overflow-y:auto;"></div>'
        : '<div style="color:#64748b;font-size:12px;">Daftar pegawai tidak ditampilkan pada mode ini (perlindungan UU PDP).</div>'),
      '</div>'
    ].join('');

    body.querySelector('#btnGaForceAutofill').addEventListener('click', function () {
      const n = runSafeHeuristicKopFill(ctx, true);
      toast(n > 0 ? ('⚡ ' + n + ' kolom Kop/Pimpinan diisi otomatis!') : 'Tidak ada kolom input standar yang terdeteksi; gunakan tombol 📋 Salin di bawah.');
    });
    body.querySelectorAll('button[data-ga-cp]').forEach(function (b) {
      b.addEventListener('click', function () { copyClip(b.dataset.gaCp, 'Data Kop'); });
    });

    if (peg.length) {
      const paintPeg = function () {
        const q = (body.querySelector('#gaPegQ').value || '').trim().toLowerCase();
        const flt = peg.filter(function (p) { return !q || [p.nama_lengkap, p.nip, p.jabatan, p.klaster_unit].join(' ').toLowerCase().indexOf(q) !== -1; }).slice(0, 60);
        body.querySelector('#gaPegList').innerHTML = flt.map(function (p) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid #f1f5f9;font-size:12px;">' +
            '<div><strong>' + esc(p.nama_lengkap) + '</strong><div style="font-size:11px;color:#64748b;">' + esc(p.jabatan || '-') + (p.nip ? ' • NIP ' + esc(p.nip) : '') + '</div></div>' +
            '<div style="display:flex;gap:4px;"><button type="button" class="pkmga-btn" data-ga-cp="' + esc(p.nama_lengkap) + '">Nama</button>' +
            (p.nip ? '<button type="button" class="pkmga-btn" data-ga-cp="' + esc(p.nama_lengkap + '\nNIP. ' + p.nip) + '">TTD</button>' : '') + '</div></div>';
        }).join('');
        body.querySelectorAll('#gaPegList button[data-ga-cp]').forEach(function (b) {
          b.addEventListener('click', function () { copyClip(b.dataset.gaCp, 'Data Pegawai'); });
        });
      };
      body.querySelector('#gaPegQ').addEventListener('input', paintPeg);
      paintPeg();
    }
  }

  function renderTabKodeSurat(body, B, ctx) {
    const kl = B.getKlasifikasiSurat();
    const items = (kl && Array.isArray(kl.items)) ? kl.items : [];
    const yr = ctx.tahun_aktif || new Date().getFullYear();

    body.innerHTML = [
      '<div class="pkmga-box" style="background:#f0f9ff;border-color:#bae6fd;">',
      '  <strong style="color:#0f4c5c;display:block;margin-bottom:6px;">🧾 Susun Cepat Nomor Surat Dinas</strong>',
      '  <div style="display:grid;grid-template-columns:1fr 90px;gap:6px;margin-bottom:8px;">',
      '    <input type="text" id="gaNoKode" class="pkmga-inp" value="400.7.10.1" placeholder="Kode klasifikasi">',
      '    <input type="text" id="gaNoUrut" class="pkmga-inp" value="001" placeholder="Urut">',
      '  </div>',
      '  <div style="display:flex;gap:6px;align-items:center;">',
      '    <code id="gaNoPrev" style="flex:1;padding:7px 10px;background:#ffffff;border:1.5px dashed #0284c7;border-radius:7px;font-weight:800;color:#0f4c5c;">' + esc(B.formatNomorSurat('400.7.10.1', '001', yr)) + '</code>',
      '    <button type="button" class="pkmga-btn pkmga-btn-primary" id="btnGaCopyNo">📋 Salin</button>',
      '  </div>',
      '</div>',
      '<div class="pkmga-box">',
      '  <input type="text" id="gaKlasQ" class="pkmga-inp" placeholder="Cari dari ' + items.length + ' kode Permendagri (misal: 400.7.10, SOP, SK, DPA)..." style="margin-bottom:8px;">',
      '  <div id="gaKlasList" style="max-height:48vh;overflow-y:auto;"></div>',
      '</div>'
    ].join('');

    const updPrev = function () {
      body.querySelector('#gaNoPrev').textContent = B.formatNomorSurat(body.querySelector('#gaNoKode').value.trim(), body.querySelector('#gaNoUrut').value.trim(), yr);
    };
    body.querySelector('#gaNoKode').addEventListener('input', updPrev);
    body.querySelector('#gaNoUrut').addEventListener('input', updPrev);
    body.querySelector('#btnGaCopyNo').addEventListener('click', function () { copyClip(body.querySelector('#gaNoPrev').textContent, 'Nomor Surat'); });

    const paintKlas = function () {
      const q = (body.querySelector('#gaKlasQ').value || '').trim().toLowerCase();
      const flt = items.filter(function (it) { return !q || (it.kode + ' ' + it.uraian + ' ' + (it.keterangan_puskesmas || '')).toLowerCase().indexOf(q) !== -1; }).slice(0, 80);
      body.querySelector('#gaKlasList').innerHTML = flt.map(function (it) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:12px;">' +
          '<div><code style="font-weight:800;color:#0f4c5c;">' + esc(it.kode) + '</code> — <strong>' + esc(it.uraian) + '</strong><div style="font-size:11px;color:#64748b;">' + esc(it.keterangan_puskesmas || '') + '</div></div>' +
          '<button type="button" class="pkmga-btn pkmga-btn-primary" data-ga-usek="' + esc(it.kode) + '">Pakai</button></div>';
      }).join('');
      body.querySelectorAll('button[data-ga-usek]').forEach(function (b) {
        b.addEventListener('click', function () {
          body.querySelector('#gaNoKode').value = b.dataset.gaUsek;
          updPrev();
          toast('✅ Kode ' + b.dataset.gaUsek + ' dipasang.');
        });
      });
    };
    body.querySelector('#gaKlasQ').addEventListener('input', paintKlas);
    paintKlas();
  }

  function renderTabKinerjaKeuangan(body, B, ctx) {
    if (ctx.mode === 'TAMU_SANDBOX') {
      body.innerHTML = '<div class="pkmga-box" style="background:#e0f2fe;border-color:#0284c7;">🛡️ Data Kinerja, JDIH Internal &amp; Anggaran Puskesmas tidak tersedia pada Mode Akun Tamu (UU PDP).</div>';
      return;
    }

    const kin = ctx.kinerja_ringkas || { summary: {}, indikator_merah: [] };
    const keu = ctx.keuangan_ringkas;
    const jdih = ctx.jdih_docs_ringkas || [];

    body.innerHTML = [
      '<div class="pkmga-box">',
      '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><strong style="color:#0f4c5c;">📊 Indikator Kinerja Belum Tercapai (' + (kin.indikator_merah || []).length + ')</strong>' +
      ((kin.indikator_merah || []).length ? '<button type="button" class="pkmga-btn pkmga-btn-primary" id="btnGaCopyKin">📋 Salin Daftar Masalah</button>' : '') + '</div>',
      ((kin.indikator_merah || []).length
        ? (kin.indikator_merah || []).slice(0, 20).map(function (m) {
            return '<div style="padding:5px 0;border-bottom:1px solid #f1f5f9;font-size:12px;"><span class="pkmga-pill">' + esc(m.jenis) + '</span> <strong>' + esc(m.nama) + '</strong><div style="font-size:11px;color:#b91c1c;">Target: ' + m.target + ' • Capaian: ' + m.capaian + ' (' + m.persen + '%)</div></div>';
          }).join('')
        : '<div style="color:#64748b;font-size:12px;">Belum ada indikator merah tercatat pada tahun ' + ctx.tahun_aktif + '.</div>'),
      '</div>',
      (keu
        ? '<div class="pkmga-box" style="background:#fffbeb;border-color:#fcd34d;">' +
          '  <strong style="color:#92400e;display:block;margin-bottom:6px;">💰 Ringkasan Anggaran Aktif (' + ctx.tahun_aktif + ')</strong>' +
          '  <div style="font-size:12px;line-height:1.55;">Pagu Aktif: <strong>' + fmtRp(keu.summary.total_pagu_aktif) + '</strong><br>Realisasi LRA: <strong>' + fmtRp(keu.summary.total_realisasi_aktif) + '</strong> (' + (keu.summary.persen_serapan || 0) + '%)<br>Sisa Pagu: <strong>' + fmtRp(keu.summary.sisa_anggaran) + '</strong></div>' +
          '</div>'
        : '<div class="pkmga-box" style="font-size:12px;color:#64748b;">🔒 Ringkasan Anggaran DPA/LRA hanya tampil bagi pemegang <code>flag_keuangan_anggaran</code> / Super Admin / Surveyor.</div>'),
      '<div class="pkmga-box">',
      '  <strong style="color:#0f4c5c;display:block;margin-bottom:6px;">📚 Referensi Dokumen JDIH Aktif (' + jdih.length + ')</strong>',
      '  <input type="text" id="gaJdihQ" class="pkmga-inp" placeholder="Cari SK / SOP / Pedoman aktif di JDIH..." style="margin-bottom:6px;">',
      '  <div id="gaJdihList" style="max-height:28vh;overflow-y:auto;"></div>',
      '</div>'
    ].join('');

    const btnKin = body.querySelector('#btnGaCopyKin');
    if (btnKin) {
      btnKin.addEventListener('click', function () {
        const lines = (kin.indikator_merah || []).map(function (m, i) {
          return (i + 1) + '. [' + m.jenis + '] ' + m.nama + ' — Target: ' + m.target + ', Capaian: ' + m.capaian + ' (' + m.persen + '%)';
        });
        copyClip(lines.join('\n'), 'Daftar Masalah Kinerja');
      });
    }

    const paintJdih = function () {
      const q = (body.querySelector('#gaJdihQ').value || '').trim().toLowerCase();
      const flt = jdih.filter(function (d) { return !q || (d.nomor + ' ' + d.judul + ' ' + d.jenis + ' ' + d.ep).toLowerCase().indexOf(q) !== -1; }).slice(0, 40);
      body.querySelector('#gaJdihList').innerHTML = flt.map(function (d) {
        const refText = d.jenis + ' Nomor ' + d.nomor + ' tentang ' + d.judul;
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid #f1f5f9;font-size:11.8px;">' +
          '<div><strong>' + esc(d.jenis) + '</strong> <code>' + esc(d.nomor) + '</code> — ' + esc(d.judul) + '</div>' +
          '<button type="button" class="pkmga-btn" data-ga-cp="' + esc(refText) + '">📋</button></div>';
      }).join('') || '<div style="color:#64748b;font-size:12px;">Tidak ditemukan dokumen aktif.</div>';
      body.querySelectorAll('#gaJdihList button[data-ga-cp]').forEach(function (b) {
        b.addEventListener('click', function () { copyClip(b.dataset.gaCp, 'Referensi JDIH'); });
      });
    };
    body.querySelector('#gaJdihQ').addEventListener('input', paintJdih);
    paintJdih();
  }

  function selectSmartTool(joined) {
    adapterState.selectedKatalog = joined;
    global.PKM_ACTIVE_SMARTTOOL_CONTEXT = joined;
    adapterState.listeners.forEach(function (fn) { try { fn(joined); } catch (e) {} });
    try { global.dispatchEvent(new CustomEvent('pkm-smarttool-selected', { detail: joined })); } catch (e) {}
    if (joined && joined.master) toast('✅ Acuan ' + joined.master.id_katalog + ' dipilih.');
  }

  /* ==========================================================================
   * 3. BOOTSTRAP OTOMATIS SAAT DOM SIAP
   * ========================================================================== */

  async function bootAdapter() {
    const B = global.PKMGeneratorBridge;
    if (!B) return;

    const boot = await B.init({
      appCode: APP_CODE,
      appName: APP_NAME,
      requireLogin: true,
      mountRibbon: true,
      loadSmartTools: true,
      loadKlasifikasi: true
    });
    if (!boot || !boot.authenticated) return;

    adapterState.boot = boot;
    global.PKM_ECOSYSTEM_CONTEXT = boot.context;

    // Tambahkan tombol buka laci Panel Ekosistem langsung di pita SSO atas
    const ribActions = document.getElementById('pkmGenRibbonActions');
    if (ribActions && !document.getElementById('btnPkmGaOpenDrawer')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btnPkmGaOpenDrawer';
      btn.textContent = '⚡ Panel SmartTools & Kop';
      btn.style.cssText = 'background:#0f4c5c;color:#ffffff;border:none;padding:4px 10px;border-radius:7px;font-weight:800;font-size:12px;cursor:pointer;';
      btn.addEventListener('click', function () { openDrawer('smarttools'); });
      ribActions.insertBefore(btn, ribActions.firstChild);
    }

    if (AUTO_FILL) {
      setTimeout(function () { runSafeHeuristicKopFill(boot.context, false); }, 350);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootAdapter);
  else bootAdapter();

  global.PKMGeneratorAdapter = {
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    getSelectedSmartTool: function () { return adapterState.selectedKatalog; },
    onSmartToolSelected: function (cb) { if (typeof cb === 'function') adapterState.listeners.push(cb); },
    autoFillKop: function (force) { return runSafeHeuristicKopFill(adapterState.boot && adapterState.boot.context, Boolean(force)); }
  };
})(window);
