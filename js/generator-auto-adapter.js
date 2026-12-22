/**
 * ============================================================================
 * FILE: js/generator-auto-adapter.js (Versi Utuh v4.6.7 — Kop 1 Baris + Telepon)
 * Plugin Universal Non-Destruktif untuk 5 Subfolder Generator:
 *   jdih/sop/ | jdih/regulasi/ | jdih/kak/ | jdih/perencanaan/ | jdih/laporan/
 *
 * Pembaruan v4.6.7:
 *   - Alamat Kop Surat 1 baris menyambung menyertakan Telepon secara konsisten:
 *     membaca kop.telepon dari server (menormalisasi 0332-3525211 -> (0332) 3525211),
 *     dan otomatis fallback mengambil nomor Telepon dari defaultValue form HTML
 *     bila kolom Telepon di Pengaturan Kop Surat server masih kosong.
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
    selectedMatriksKode: '',
    matriksFilter: { klaster: 'all', bab: 'all', fokus: 'ALL', query: '' },
    listeners: [],
    matriksListeners: []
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
    el._t = setTimeout(function () {
      el.style.opacity = '0';
      setTimeout(function () { el.style.display = 'none'; }, 220);
    }, 2600);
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

  function formatLinesHtml(text) {
    const lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return '<span style="color:#94a3b8;">-</span>';
    return '<ul style="margin:3px 0 0 0;padding-left:16px;line-height:1.45;">' + lines.map(function (l) {
      return '<li>' + esc(l.replace(/^[-•*]\s*/, '')) + '</li>';
    }).join('') + '</ul>';
  }

  /* ==========================================================================
   * 0. KOP SURAT ALAMAT MENYAMBUNG 1 ALIRAN (CSS GLOBAL + DEDUP + TELEPON)
   * ========================================================================== */

  function injectKopSingleLineStyle() {
    if (document.getElementById('pkmKopInlineStyle')) return;
    const st = document.createElement('style');
    st.id = 'pkmKopInlineStyle';
    st.textContent = [
      '/* Alamat Kop Surat Menyambung Terus (Preview & Cetak/PDF di Semua Generator) */',
      '.sk-kop-text, .ka-kop-text { font-size: 8.5pt !important; }',
      '.sk-kop-pusk, .ka-kop-pusk { margin-bottom: 2px !important; }',
      '.sk-kop-addr, .ka-kop-addr { display: inline !important; margin-top: 0 !important; line-height: 1.24 !important; }',
      '.sk-kop-addr + .sk-kop-addr::before, .ka-kop-addr + .ka-kop-addr::before { content: " "; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  injectKopSingleLineStyle();

  function extractFallbackPhoneFromForm() {
    const ids = ['cfgAlamat2', 'cfgAlamat1', 'cfgAlamat3'];
    for (let i = 0; i < ids.length; i++) {
      const el = document.getElementById(ids[i]);
      if (!el) continue;
      const sources = [el.value, el.defaultValue];
      for (let j = 0; j < sources.length; j++) {
        const s = String(sources[j] || '');
        const m = s.match(/telepon\s*[:.]?\s*([^,;\n]+)/i);
        if (m && m[1] && !/\.\.\./.test(m[1])) {
          return m[1].trim();
        }
      }
    }
    return '';
  }

  function formatPhoneKop(rawTelp) {
    let t = String(rawTelp || '').trim().replace(/^telepon\s*[:.]?\s*/i, '').trim();
    if (!t) return '';
    // Normalisasi kode area 0332-3525211 -> (0332) 3525211
    const areaMatch = t.match(/^(\d{3,4})\s*-\s*(\d{5,8})$/);
    if (areaMatch) t = '(' + areaMatch[1] + ') ' + areaMatch[2];
    return 'Telepon ' + t;
  }

  function buildCleanSingleLineKopAddress(kop) {
    if (!kop) return '';
    const rawAddrParts = [kop.alamat_kantor || '', kop.kecamatan_kab || '']
      .join(',')
      .split(',')
      .map(function (p) { return p.trim(); })
      .filter(Boolean);

    const seen = new Set();
    const dedupAddr = [];
    rawAddrParts.forEach(function (part) {
      const key = part.toLowerCase().replace(/\s+/g, ' ');
      if (!seen.has(key)) {
        seen.add(key);
        dedupAddr.push(part);
      }
    });

    let baseAddr = dedupAddr.join(', ');
    const kodePos = String(kop.kode_pos || '').trim();
    if (kodePos && baseAddr.indexOf(kodePos) === -1) {
      baseAddr = baseAddr ? (baseAddr + ' ' + kodePos) : kodePos;
    }

    const rawTelp = String(kop.telepon || kop.telp || kop.no_telepon || kop.telepon_resmi || '').trim() || extractFallbackPhoneFromForm();
    const telpLabel = formatPhoneKop(rawTelp);
    const cleanWeb = String(kop.website_resmi || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const email = String(kop.email_resmi || '').trim();

    const parts = [];
    if (baseAddr) parts.push(baseAddr);
    if (telpLabel) parts.push(telpLabel);
    if (cleanWeb) parts.push(/^laman\b/i.test(cleanWeb) ? cleanWeb : ('Laman ' + cleanWeb));
    if (email) parts.push(/^pos-?el\b/i.test(email) ? email : ('Pos-el ' + email));

    return parts.join(', ');
  }

  function applyUnifiedSingleLineKopToForm(ctx) {
    const a1 = document.getElementById('cfgAlamat1');
    if (!a1 || !ctx) return false;
    const a2 = document.getElementById('cfgAlamat2');
    const a3 = document.getElementById('cfgAlamat3');

    const targetAddr = (ctx.mode === 'TAMU_SANDBOX')
      ? 'Jl. ..., Telepon (...), Laman ..., Pos-el ...'
      : buildCleanSingleLineKopAddress(ctx.kop);

    if (!targetAddr) return false;

    let changed = false;
    if (a1.value !== targetAddr) { a1.value = targetAddr; changed = true; }
    if (a2 && a2.value !== '') { a2.value = ''; changed = true; }
    if (a3 && a3.value !== '') { a3.value = ''; changed = true; }

    if (changed && typeof global.updatePreview === 'function') {
      global.updatePreview();
    }
    return changed;
  }

  /* ==========================================================================
   * 1. AUTO-FILL HEURISTIK AMAN UNTUK FIELD KOP & PIMPINAN
   * ========================================================================== */

  function runSafeHeuristicKopFill(ctx, forceOverwrite) {
    if (!ctx || !ctx.kop || ctx.mode === 'TAMU_SANDBOX') return 0;
    const kop = ctx.kop;
    const isSurveyor = ctx.mode === 'SURVEYOR_PREVIEW';
    let filled = 0;

    if (applyUnifiedSingleLineKopToForm(ctx)) filled++;

    const singleLineAddr = buildCleanSingleLineKopAddress(kop);
    const rules = [
      { val: kop.nama_puskesmas, rx: /(nama.?puskesmas|instansi|unit.?kerja.?kop|faskes|fasyankes)/i },
      { val: kop.pemerintah_daerah, rx: /(pemerintah.?daerah|pemkab|pemda|kabupaten.?kop)/i },
      { val: kop.dinas_induk, rx: /(dinas.?kesehatan|dinas.?induk|opd.?induk)/i },
      { val: singleLineAddr, rx: /(alamat.?kantor|alamat.?puskesmas|alamat.?kop)/i },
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
      if (inp.id === 'cfgAlamat1' || inp.id === 'cfgAlamat2' || inp.id === 'cfgAlamat3') return;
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
   * 2. LACI SAMPING TERPADU (5 TAB: SMARTTOOLS, MATRIKS 2 ARAH, KOP, SURAT, DATA)
   * ========================================================================== */

  function injectAdapterStyles() {
    if (document.getElementById('pkmGaStyles')) return;
    const st = document.createElement('style');
    st.id = 'pkmGaStyles';
    st.textContent = [
      '#pkmGaDrawerBackdrop { position:fixed;inset:0;background:rgba(15,23,42,0.45);z-index:99980;display:none; }',
      '#pkmGaDrawer { position:fixed;top:0;right:0;bottom:0;width:580px;max-width:97vw;background:#ffffff;z-index:99985;box-shadow:-12px 0 36px rgba(15,23,42,0.28);display:none;flex-direction:column;font-family:Inter,-apple-system,Segoe UI,sans-serif;color:#0f172a;font-size:13px; }',
      '.pkmga-head { background:linear-gradient(135deg,#0a3642,#0f4c5c);color:#ffffff;padding:13px 16px;display:flex;align-items:center;justify-content:space-between;gap:8px; }',
      '.pkmga-tabs { display:flex;gap:4px;padding:8px 12px;background:#f8fafc;border-bottom:1px solid #e2e8f0;overflow-x:auto; }',
      '.pkmga-tab { padding:6px 10px;border-radius:7px;border:1px solid #cbd5e1;background:#ffffff;color:#334155;font-size:11.8px;font-weight:700;cursor:pointer;white-space:nowrap; }',
      '.pkmga-tab.active { background:#0f4c5c;color:#ffffff;border-color:#0f4c5c; }',
      '.pkmga-body { padding:14px;overflow-y:auto;flex:1; }',
      '.pkmga-box { border:1px solid #e2e8f0;border-radius:10px;padding:11px 12px;margin-bottom:10px;background:#ffffff; }',
      '.pkmga-inp, .pkmga-sel { width:100%;padding:7px 9px;border:1.5px solid #cbd5e1;border-radius:7px;font-size:12.5px;font-family:inherit;box-sizing:border-box;background:#ffffff; }',
      '.pkmga-btn { display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:7px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:11.8px;font-weight:700;cursor:pointer; }',
      '.pkmga-btn:hover { background:#e2e8f0; }',
      '.pkmga-btn-primary { background:#0f4c5c;color:#ffffff;border-color:#0f4c5c; }',
      '.pkmga-btn-primary:hover { background:#0a3642; }',
      '.pkmga-btn-amber { background:#f59e0b;color:#0f172a;border-color:#d97706; }',
      '.pkmga-pill { display:inline-block;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:#e0f2fe;color:#075985; }',
      '.pkmga-pill-green { background:#dcfce7;color:#166534; }',
      '.pkmga-pill-amber { background:#fef3c7;color:#92400e; }',
      '.pkmga-sec-hdr { display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 8px;border-radius:6px;font-size:11.5px;font-weight:800;margin-top:7px; }',
      '@media print { #pkmGaToast, #pkmGaDrawerBackdrop, #pkmGaDrawer { display:none !important; } }'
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
      '  <div><strong style="font-size:14.5px;">⚡ Panel Ekosistem &amp; 13 CSV SmartTools</strong><div style="font-size:11px;color:#bae6fd;">' + esc(APP_NAME) + '</div></div>',
      '  <button type="button" id="pkmGaCloseBtn" style="background:none;border:none;color:#ffffff;font-size:24px;cursor:pointer;line-height:1;">&times;</button>',
      '</div>',
      '<div class="pkmga-tabs" id="pkmGaTabs">',
      '  <button type="button" class="pkmga-tab active" data-gatab="smarttools">🧩 SmartTools (63)</button>',
      '  <button type="button" class="pkmga-tab" data-gatab="matriks">📋 Matriks Dokumen (20)</button>',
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
    if (tab === 'matriks') { renderTabMatriksDokumen(body, B, ctx); return; }
    if (tab === 'kop') { renderTabKopPegawai(body, B, ctx); return; }
    if (tab === 'surat') { renderTabKodeSurat(body, B, ctx); return; }
    if (tab === 'data') { renderTabKinerjaKeuangan(body, B, ctx); return; }
  }

  /* ==========================================================================
   * TAB 1: 63 KATALOG SMARTTOOLS RELASIONAL (SLOT #01-#12)
   * ========================================================================== */

  function renderTabSmartTools(body, B, ctx) {
    const stIdx = B.getSmartToolsIndex();
    if (!stIdx || !stIdx.masterList || !stIdx.masterList.length) {
      body.innerHTML = '<div class="pkmga-box" style="background:#fffbeb;border-color:#fcd34d;">⚠️ Indeks CSV SmartTools belum dimuat. Pastikan 13 CSV telah diunggah di Panel Pengelola → Pengaturan.</div>';
      return;
    }

    const sel = adapterState.selectedKatalog;
    const detailHtml = sel ? buildSmartToolDetailCard(sel) : '';

    body.innerHTML = [
      detailHtml,
      '<div class="pkmga-box" style="background:#f8fafc;">',
      '  <div style="font-weight:800;color:#0f4c5c;margin-bottom:6px;">🔍 Cari di 63 Katalog Relasional (5 Klaster ILP × 5 Bab Akreditasi)</div>',
      '  <div style="display:grid;grid-template-columns:1.6fr 1fr 1fr;gap:6px;margin-bottom:8px;">',
      '    <input type="text" id="gaStQ" class="pkmga-inp" placeholder="Cari EP, HVA, ICRA, INM...">',
      '    <select id="gaStKl" class="pkmga-sel"><option value="all">Semua Klaster</option><option value="klaster1">Klaster 1</option><option value="klaster2">Klaster 2</option><option value="klaster3">Klaster 3</option><option value="klaster4">Klaster 4</option><option value="lintas">Lintas Klaster</option></select>',
      '    <select id="gaStBab" class="pkmga-sel"><option value="all">Semua Bab</option><option value="bab i">Bab I</option><option value="bab ii">Bab II</option><option value="bab iii">Bab III</option><option value="bab iv">Bab IV</option><option value="bab v">Bab V</option></select>',
      '  </div>',
      '  <div id="gaStList" style="display:flex;flex-direction:column;gap:6px;max-height:54vh;overflow-y:auto;"></div>',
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
          selectSmartTool(B.resolveKatalog(btn.dataset.gaOpenst));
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
          copyClip(JSON.stringify(pack, null, 2), 'Konteks AI (' + sel.id_katalog + ')');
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

  /* ==========================================================================
   * TAB 2: MATRIKS DOKUMEN AKREDITASI 2 ARAH (SLOT #13)
   * ========================================================================== */

  const MATRIKS_SECTIONS = [
    { key: 'SDCA_Regulasi_Eksternal', group: 'SDCA', fokus: 'EKSTERNAL', label: '1. Regulasi Eksternal (UU / PP / PMK / KMK)', bg: '#eff6ff', col: '#1d4ed8' },
    { key: 'SDCA_Regulasi_Internal_SK', group: 'SDCA', fokus: 'SK', label: '2. Regulasi Internal / SK Kepala Puskesmas', bg: '#f0fdf4', col: '#15803d' },
    { key: 'SDCA_Pedoman', group: 'SDCA', fokus: 'PEDOMAN', label: '3. Pedoman (Tingkat Klaster / Unit)', bg: '#ecfeff', col: '#0e7490' },
    { key: 'SDCA_Panduan', group: 'SDCA', fokus: 'PANDUAN', label: '4. Panduan (Per Kegiatan Utama)', bg: '#f0f9ff', col: '#0369a1' },
    { key: 'SDCA_SOP_dan_Daftar_Tilik', group: 'SDCA', fokus: 'SOP', label: '5. SOP & Daftar Tilik (Per Aksi Mikro)', bg: '#eef2ff', col: '#4338ca' },
    { key: 'PDCA_Analisis_Masalah_Input_Plan', group: 'PDCA', fokus: 'PLAN', label: '6. Analisis Masalah & Input Perencanaan', bg: '#fffbeb', col: '#b45309' },
    { key: 'PDCA_RUK_dan_RPK', group: 'PDCA', fokus: 'PLAN', label: '7. RUK & RPK (Tahunan / Bulanan)', bg: '#fef3c7', col: '#92400e' },
    { key: 'PDCA_KAP_Pasangan_Pedoman', group: 'PDCA', fokus: 'KAP_KAK', label: '8. KAP (Pasangan Pedoman)', bg: '#fdf4ff', col: '#86198f' },
    { key: 'PDCA_KAK_Pasangan_Panduan', group: 'PDCA', fokus: 'KAP_KAK', label: '9. KAK (Pasangan Panduan)', bg: '#fae8ff', col: '#701a75' },
    { key: 'PDCA_Laporan_Monev_dan_RTL', group: 'PDCA', fokus: 'LAPORAN', label: '10. Laporan Kegiatan, Monev & RTL', bg: '#fef2f2', col: '#b91c1c' }
  ];

  function buildMatriksChecklistText(row) {
    const out = [
      'MATRIKS DOKUMEN AKREDITASI ILP × SDCA-PDCA [' + row.Kode + ']',
      'Klaster ILP : ' + row.Kelompok_Klaster_ILP,
      'Cakupan Bab : ' + row.Cakupan_Bab_Akreditasi,
      '------------------------------------------------------------'
    ];
    MATRIKS_SECTIONS.forEach(function (sec) {
      out.push('\n[' + sec.group + '] ' + sec.label + ':\n' + (row[sec.key] || '-'));
    });
    return out.join('\n');
  }

  function renderTabMatriksDokumen(body, B) {
    const allRows = (B && B.getMatriksDokumen && B.getMatriksDokumen()) || [];
    if (!allRows.length) {
      body.innerHTML = [
        '<div class="pkmga-box" style="background:#fffbeb;border-color:#fcd34d;">',
        '  <strong>⚠️ Slot #13 Matriks Dokumen Akreditasi belum terunggah.</strong>',
        '  <div style="margin-top:6px;font-size:12px;color:#475569;">Unggah file <code>13-matriks-terpadu-akreditasi-ilp-sdca-pdca.csv</code> melalui <strong>Panel Pengelola → ⚙️ Pengaturan → Pusat 13 File CSV SmartTools</strong>, lalu klik Segarkan di bawah.</div>',
        '  <button type="button" class="pkmga-btn pkmga-btn-primary" id="btnGaMxRefreshL2" style="margin-top:8px;">🔄 Segarkan Data L2</button>',
        '</div>'
      ].join('');
      const bRef = body.querySelector('#btnGaMxRefreshL2');
      if (bRef && B && typeof B.refreshSmartTools === 'function') {
        bRef.addEventListener('click', async function () {
          bRef.disabled = true; bRef.textContent = '⏳ Menyegarkan...';
          await B.refreshSmartTools();
          renderDrawerTab();
        });
      }
      return;
    }

    const mf = adapterState.matriksFilter;
    body.innerHTML = [
      '<div class="pkmga-box" style="background:#f0fdf4;border-color:#86efac;">',
      '  <div style="font-weight:800;color:#166534;margin-bottom:4px;">📋 Pemetaan 2 Arah Dokumen Wajib Akreditasi (ILP × SDCA-PDCA)</div>',
      '  <div style="font-size:11.5px;color:#334155;margin-bottom:8px;">Pilih <strong>Klaster ILP</strong> untuk melihat semua dokumen wajib klaster Anda, ATAU pilih <strong>Bab Akreditasi</strong> untuk melihat dokumen apa yang harus dibuat tiap klaster.</div>',
      '  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">',
      '    <select id="gaMxKl" class="pkmga-sel">',
      '      <option value="all"' + (mf.klaster === 'all' ? ' selected' : '') + '>Semua Klaster ILP (6 Kelompok)</option>',
      '      <option value="klaster1_manajemen"' + (mf.klaster === 'klaster1_manajemen' ? ' selected' : '') + '>Klaster 1 — Manajemen Umum, SDM, MFK</option>',
      '      <option value="klaster1_mutu"' + (mf.klaster === 'klaster1_mutu' ? ' selected' : '') + '>Klaster 1 — Sub-Klaster Mutu, KP, PPI</option>',
      '      <option value="klaster2"' + (mf.klaster === 'klaster2' ? ' selected' : '') + '>Klaster 2 — Kesehatan Ibu &amp; Anak</option>',
      '      <option value="klaster3"' + (mf.klaster === 'klaster3' ? ' selected' : '') + '>Klaster 3 — Usia Dewasa &amp; Lansia</option>',
      '      <option value="klaster4"' + (mf.klaster === 'klaster4' ? ' selected' : '') + '>Klaster 4 — P2M &amp; Kesling</option>',
      '      <option value="lintas"' + (mf.klaster === 'lintas' ? ' selected' : '') + '>Lintas Klaster — UKP, Lab, Farmasi</option>',
      '    </select>',
      '    <select id="gaMxBab" class="pkmga-sel">',
      '      <option value="all"' + (mf.bab === 'all' ? ' selected' : '') + '>Semua Bab Akreditasi (I–V)</option>',
      '      <option value="bab i"' + (mf.bab === 'bab i' ? ' selected' : '') + '>Bab I (KMP)</option>',
      '      <option value="bab ii"' + (mf.bab === 'bab ii' ? ' selected' : '') + '>Bab II (UKM)</option>',
      '      <option value="bab iii"' + (mf.bab === 'bab iii' ? ' selected' : '') + '>Bab III (UKPP)</option>',
      '      <option value="bab iv"' + (mf.bab === 'bab iv' ? ' selected' : '') + '>Bab IV (PPN)</option>',
      '      <option value="bab v"' + (mf.bab === 'bab v' ? ' selected' : '') + '>Bab V (PMP)</option>',
      '    </select>',
      '  </div>',
      '  <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:6px;">',
      '    <input type="text" id="gaMxQ" class="pkmga-inp" value="' + esc(mf.query) + '" placeholder="Cari kode 1.1–6.4, SK, SOP, Stunting, TBC, PPI...">',
      '    <select id="gaMxFokus" class="pkmga-sel">',
      '      <option value="ALL"' + (mf.fokus === 'ALL' ? ' selected' : '') + '>Tampilkan Semua (SDCA + PDCA)</option>',
      '      <option value="SDCA"' + (mf.fokus === 'SDCA' ? ' selected' : '') + '>Hanya Rezim SDCA (Regulasi s.d. SOP)</option>',
      '      <option value="PDCA"' + (mf.fokus === 'PDCA' ? ' selected' : '') + '>Hanya Rezim PDCA (Plan, KAP/KAK, Lap)</option>',
      '      <option value="SK"' + (mf.fokus === 'SK' ? ' selected' : '') + '>Fokus: SK Kepala Puskesmas</option>',
      '      <option value="PEDOMAN"' + (mf.fokus === 'PEDOMAN' ? ' selected' : '') + '>Fokus: Pedoman</option>',
      '      <option value="PANDUAN"' + (mf.fokus === 'PANDUAN' ? ' selected' : '') + '>Fokus: Panduan</option>',
      '      <option value="SOP"' + (mf.fokus === 'SOP' ? ' selected' : '') + '>Fokus: SOP &amp; Daftar Tilik</option>',
      '      <option value="KAP_KAK"' + (mf.fokus === 'KAP_KAK' ? ' selected' : '') + '>Fokus: KAP &amp; KAK</option>',
      '      <option value="LAPORAN"' + (mf.fokus === 'LAPORAN' ? ' selected' : '') + '>Fokus: Laporan &amp; Monev</option>',
      '    </select>',
      '  </div>',
      '  <div id="gaMxCount" style="font-size:11.5px;color:#166534;font-weight:700;margin-top:6px;"></div>',
      '</div>',
      '<div id="gaMxResults" style="display:flex;flex-direction:column;gap:8px;"></div>'
    ].join('');

    function paintMatriks() {
      mf.klaster = body.querySelector('#gaMxKl').value;
      mf.bab = body.querySelector('#gaMxBab').value;
      mf.fokus = body.querySelector('#gaMxFokus').value;
      mf.query = body.querySelector('#gaMxQ').value;

      const list = B.searchMatriksDokumen({ klaster: mf.klaster, bab: mf.bab, query: mf.query });
      body.querySelector('#gaMxCount').textContent = 'Menampilkan ' + list.length + ' dari ' + allRows.length + ' kelompok pemetaan dokumen.';

      const resBox = body.querySelector('#gaMxResults');
      if (!list.length) {
        resBox.innerHTML = '<div class="pkmga-box" style="text-align:center;color:#64748b;">Tidak ada kelompok matriks yang cocok dengan filter tersebut.</div>';
        return;
      }

      const visibleSections = MATRIKS_SECTIONS.filter(function (s) {
        if (mf.fokus === 'ALL') return true;
        if (mf.fokus === 'SDCA' || mf.fokus === 'PDCA') return s.group === mf.fokus;
        return s.fokus === mf.fokus;
      });

      resBox.innerHTML = list.map(function (r) {
        const isOpen = adapterState.selectedMatriksKode === r.Kode || list.length <= 2;
        const bodyDetail = isOpen
          ? '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;">' +
            visibleSections.map(function (sec) {
              return '<div class="pkmga-sec-hdr" style="background:' + sec.bg + ';color:' + sec.col + ';">' +
                '<span>' + esc(sec.label) + '</span>' +
                '<button type="button" class="pkmga-btn" style="padding:2px 6px;font-size:10.5px;" data-mx-cpsec="' + esc(r.Kode) + '::' + esc(sec.key) + '">📋 Salin</button>' +
                '</div>' +
                '<div style="font-size:11.8px;color:#1e293b;padding:2px 4px 4px 4px;">' + formatLinesHtml(r[sec.key]) + '</div>';
            }).join('') +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;padding-top:8px;border-top:1px solid #e2e8f0;">' +
            '  <button type="button" class="pkmga-btn pkmga-btn-primary" data-mx-cpall="' + esc(r.Kode) + '">📋 Salin Checklist Lengkap</button>' +
            '  <button type="button" class="pkmga-btn pkmga-btn-amber" data-mx-cpai="' + esc(r.Kode) + '">🤖 Salin JSON Konteks AI</button>' +
            '  <button type="button" class="pkmga-btn" data-mx-use="' + esc(r.Kode) + '">✨ Pilih sebagai Acuan Aktif</button>' +
            '</div></div>'
          : '';

        return '<div class="pkmga-box" style="margin-bottom:0;border-color:' + (isOpen ? '#0f4c5c' : '#cbd5e1') + ';">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
          '  <div style="min-width:0;flex:1;">' +
          '    <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">' +
          '      <span class="pkmga-pill">Kode ' + esc(r.Kode) + '</span>' +
          '      <span class="pkmga-pill pkmga-pill-amber">' + esc(r.Cakupan_Bab_Akreditasi) + '</span>' +
          '    </div>' +
          '    <div style="font-weight:800;font-size:12.8px;color:#0f4c5c;margin-top:4px;">' + esc(r.Kelompok_Klaster_ILP) + '</div>' +
          '  </div>' +
          '  <button type="button" class="pkmga-btn ' + (isOpen ? '' : 'pkmga-btn-primary') + '" data-mx-toggle="' + esc(r.Kode) + '">' + (isOpen ? '▲ Tutup' : '▼ Rincian Dokumen') + '</button>' +
          '</div>' +
          bodyDetail +
          '</div>';
      }).join('');

      resBox.querySelectorAll('button[data-mx-toggle]').forEach(function (b) {
        b.addEventListener('click', function () {
          adapterState.selectedMatriksKode = adapterState.selectedMatriksKode === b.dataset.mxToggle ? '' : b.dataset.mxToggle;
          paintMatriks();
        });
      });
      resBox.querySelectorAll('button[data-mx-cpsec]').forEach(function (b) {
        b.addEventListener('click', function () {
          const parts = b.dataset.mxCpsec.split('::');
          const row = allRows.find(function (x) { return String(x.Kode) === parts[0]; });
          const sec = MATRIKS_SECTIONS.find(function (s) { return s.key === parts[1]; });
          if (row && sec) copyClip(row[sec.key] || '', sec.label);
        });
      });
      resBox.querySelectorAll('button[data-mx-cpall]').forEach(function (b) {
        b.addEventListener('click', function () {
          const row = allRows.find(function (x) { return String(x.Kode) === b.dataset.mxCpall; });
          if (row) copyClip(buildMatriksChecklistText(row), 'Checklist Matriks ' + row.Kode);
        });
      });
      resBox.querySelectorAll('button[data-mx-cpai]').forEach(function (b) {
        b.addEventListener('click', function () {
          const pack = B.buildCompactAiContext(null, { matriksKode: b.dataset.mxCpai, includeJdihLimit: 8 });
          copyClip(JSON.stringify(pack, null, 2), 'JSON Konteks Matriks ' + b.dataset.mxCpai);
        });
      });
      resBox.querySelectorAll('button[data-mx-use]').forEach(function (b) {
        b.addEventListener('click', function () {
          const row = allRows.find(function (x) { return String(x.Kode) === b.dataset.mxUse; });
          if (!row) return;
          global.PKM_ACTIVE_MATRIKS_CONTEXT = row;
          adapterState.matriksListeners.forEach(function (fn) { try { fn(row); } catch (e) {} });
          try { global.dispatchEvent(new CustomEvent('pkm-matriks-selected', { detail: row })); } catch (e) {}
          const aiTa = document.getElementById('inpAIPrompt');
          if (aiTa && !aiTa.value.trim()) aiTa.value = buildMatriksChecklistText(row);
          toast('✅ Acuan Matriks [' + row.Kode + '] dipilih!');
        });
      });
    }

    body.querySelector('#gaMxKl').addEventListener('change', paintMatriks);
    body.querySelector('#gaMxBab').addEventListener('change', paintMatriks);
    body.querySelector('#gaMxFokus').addEventListener('change', paintMatriks);
    body.querySelector('#gaMxQ').addEventListener('input', paintMatriks);
    paintMatriks();
  }

  /* ==========================================================================
   * TAB 3, 4, 5: KOP & PEGAWAI | KODE SURAT | KINERJA & ANGGARAN
   * ========================================================================== */

  function renderTabKopPegawai(body, B, ctx) {
    if (ctx.mode === 'TAMU_SANDBOX') {
      body.innerHTML = '<div class="pkmga-box" style="background:#e0f2fe;border-color:#0284c7;">🛡️ <strong>Mode Akun Tamu (Sandbox):</strong> Identitas Kop Surat, Kepala Puskesmas, NIP, dan Daftar Pegawai internal UPTD Puskesmas Jambesari tidak dimuat sesuai perlindungan UU PDP.</div>';
      return;
    }
    const kop = ctx.kop || {}, peg = ctx.pegawai || [];
    const singleLineKop = buildCleanSingleLineKopAddress(kop);
    const kopFields = [
      ['Pemerintah Daerah', kop.pemerintah_daerah], ['Dinas Induk', kop.dinas_induk],
      ['Nama Puskesmas', kop.nama_puskesmas], ['Alamat Kop (1 Baris)', singleLineKop],
      ['Kode Instansi Surat', kop.kode_instansi_surat], ['Kepala Puskesmas', kop.kepala_nama],
      ['NIP Kepala', kop.kepala_nip || '(Disensor pada mode Surveyor)'], ['Kasubag TU', kop.kasubag_tu_nama]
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
      toast(n > 0 ? ('⚡ ' + n + ' kolom Kop/Pimpinan diisi otomatis!') : 'Gunakan tombol 📋 Salin di bawah untuk menyalin data Kop.');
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
    injectKopSingleLineStyle();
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

    const ribActions = document.getElementById('pkmGenRibbonActions');
    if (ribActions && !document.getElementById('btnPkmGaOpenDrawer')) {
      const btnMatriks = document.createElement('button');
      btnMatriks.type = 'button';
      btnMatriks.id = 'btnPkmGaOpenMatriks';
      btnMatriks.textContent = '📋 Matriks Dokumen';
      btnMatriks.style.cssText = 'background:#15803d;color:#ffffff;border:none;padding:4px 10px;border-radius:7px;font-weight:800;font-size:12px;cursor:pointer;';
      btnMatriks.addEventListener('click', function () { openDrawer('matriks'); });

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btnPkmGaOpenDrawer';
      btn.textContent = '⚡ Panel SmartTools & Kop';
      btn.style.cssText = 'background:#0f4c5c;color:#ffffff;border:none;padding:4px 10px;border-radius:7px;font-weight:800;font-size:12px;cursor:pointer;';
      btn.addEventListener('click', function () { openDrawer('smarttools'); });

      ribActions.insertBefore(btnMatriks, ribActions.firstChild);
      ribActions.insertBefore(btn, ribActions.firstChild);
    }

    setTimeout(function () { applyUnifiedSingleLineKopToForm(boot.context); }, 150);
    setTimeout(function () { applyUnifiedSingleLineKopToForm(boot.context); }, 650);

    if (AUTO_FILL) {
      setTimeout(function () { runSafeHeuristicKopFill(boot.context, false); }, 350);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootAdapter);
  else bootAdapter();

  global.PKMGeneratorAdapter = {
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    buildCleanSingleLineKopAddress: buildCleanSingleLineKopAddress,
    applyUnifiedSingleLineKopToForm: applyUnifiedSingleLineKopToForm,
    getSelectedSmartTool: function () { return adapterState.selectedKatalog; },
    onSmartToolSelected: function (cb) { if (typeof cb === 'function') adapterState.listeners.push(cb); },
    onMatriksSelected: function (cb) { if (typeof cb === 'function') adapterState.matriksListeners.push(cb); },
    autoFillKop: function (force) { return runSafeHeuristicKopFill(adapterState.boot && adapterState.boot.context, Boolean(force)); }
  };
})(window);
