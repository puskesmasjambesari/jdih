/**
 * ============================================================================
 * FILE: js/akreditasi-tree.js (Revisi Utuh v4.2)
 * Pohon Instrumen Akreditasi 5 Tingkat (Bab -> Standar -> Kriteria -> EP -> Sub-Bukti)
 * + Agregasi Bottom-Up Lencana Jingga Jumlah EP & Persentase Pemenuhan
 *   pada SELURUH TINGKAT (Bab, Standar, Kriteria, hingga Elemen Penilaian/EP)
 * + Ekspor & Cetak Gap Analysis (RTM) + Mode Telusur Surveior
 * + Helper searchInstrumentNodes & buildCompactSummaryForAI
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  /* ==========================================================================
   * 1. UTILITAS PENGURUTAN NATURAL & EKSTRAKSI KODE EP
   * ========================================================================== */

  function naturalCompareCode(a, b) {
    const sa = String(a || '').toLowerCase().trim();
    const sb = String(b || '').toLowerCase().trim();
    const pa = sa.split(/([0-9]+|[a-z]+)/).filter(Boolean);
    const pb = sb.split(/([0-9]+|[a-z]+)/).filter(Boolean);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      if (pa[i] === undefined) return -1;
      if (pb[i] === undefined) return 1;
      const na = Number(pa[i]);
      const nb = Number(pb[i]);
      if (!isNaN(na) && !isNaN(nb)) {
        if (na !== nb) return na - nb;
      } else {
        const cmp = pa[i].localeCompare(pb[i]);
        if (cmp !== 0) return cmp;
      }
    }
    return 0;
  }

  function parseDocEpCodes(doc) {
    const raw = String((doc && doc.kode_akreditasi) || '').trim();
    if (!raw) return [];
    return raw.split(/[,;\n|]+/).map(function (c) { return c.trim().toLowerCase(); }).filter(Boolean);
  }

  function detectDocProofFlags(doc) {
    const bukti = String((doc && doc.jenis_bukti_akreditasi) || '').toUpperCase().trim();
    const jenis = String((doc && doc.jenis_dokumen) || '').toUpperCase().trim();

    let isR = false;
    let isD = false;

    if (bukti) {
      if (/\bR\b|REGULASI|R\+D|RD/.test(bukti)) isR = true;
      if (/\bD\b|DOKUMEN|BUKTI|R\+D|RD/.test(bukti)) isD = true;
    }
    if (!isR && !isD) {
      if (/SK|SOP|PEDOMAN|PANDUAN|KEBIJAKAN|PERATURAN|KAK|KAP|KERANGKA/.test(jenis)) isR = true;
      else isD = true;
    }
    return { isR: isR, isD: isD };
  }

  function formatEpProgressBadge(stats, level) {
    if (!stats) return '';
    const isEp = Number(level) === 4;

    if (isEp) {
      const st = stats.epStatus || 'NON_DOKUMEN';
      if (st === 'NON_DOKUMEN') {
        return '<span class="akred-pill akred-pill-neutral" title="Observasi / Wawancara / Simulasi murni">ℹ️ O/W/S • Non-Dok</span>';
      }
      if (st === 'TERPENUHI') {
        return '<span class="akred-pill akred-pill-ok" title="Seluruh kebutuhan dokumen EP ini terpenuhi">✅ 1/1 EP • 100% (' + stats.rdLabel + ')</span>';
      }
      if (st === 'PARSIAL') {
        return '<span class="akred-pill akred-pill-orange" title="Baru sebagian bukti (R atau D) yang terpenuhi">🟠 Parsial • 50% (' + stats.rdLabel + ')</span>';
      }
      return '<span class="akred-pill akred-pill-orange-red" title="Belum ada dokumen aktif terpaut pada EP wajib ini">🟠 0/1 EP • 0% (' + stats.rdLabel + ')</span>';
    }

    // Level 1 (Bab), Level 2 (Standar), Level 3 (Kriteria)
    const wajib = Number(stats.wajibEp || 0);
    const total = Number(stats.totalEp || 0);
    const done = Number(stats.terpenuhi || 0);
    const partial = Number(stats.parsial || 0);
    const pct = Number(stats.percent || 0);

    if (wajib === 0) {
      return '<span class="akred-pill akred-pill-neutral">' + total + ' EP (Non-Dokumen)</span>';
    }

    const cls = pct >= 100
      ? 'akred-pill-ok'
      : (pct > 0 ? 'akred-pill-orange' : 'akred-pill-orange-red');
    const partialText = partial > 0 ? ' • ' + partial + ' parsial' : '';
    const tooltip = 'Terpenuhi penuh: ' + done + ' | Parsial: ' + partial + ' | Belum: ' + stats.belum + ' | Total EP Wajib Dokumen: ' + wajib + ' (dari ' + total + ' EP)';

    return '<span class="akred-pill ' + cls + '" title="' + JDIH.Utils.escapeHtml(tooltip) + '">' +
      '📊 ' + done + '/' + wajib + ' EP • ' + pct + '%' + partialText +
      '</span>';
  }

  /* ==========================================================================
   * 2. PEMBANGUN STRUKTUR POHON 5 TINGKAT + AGREGASI BOTTOM-UP SEMUA LEVEL
   * ========================================================================== */

  function buildTreeData(stdBundle, documents) {
    const rawNodes = (stdBundle && (stdBundle.instruments || stdBundle.nodes || stdBundle.items)) || [];
    const meta = (stdBundle && (stdBundle.meta || stdBundle.standard)) || {};
    let labels = ['Bab', 'Standar', 'Kriteria', 'Elemen Penilaian', 'Sub-Bukti'];
    try {
      if (Array.isArray(meta.label_hirarki)) labels = meta.label_hirarki;
      else if (meta.label_hirarki_json) labels = JSON.parse(meta.label_hirarki_json);
    } catch (e) {}

    // Kelompokkan dokumen aktif berdasarkan kode_akreditasi
    const docsByCode = {};
    const activeDocs = (documents || []).filter(function (d) {
      return String(d.status_berkas || '').toUpperCase() === 'AKTIF';
    });

    activeDocs.forEach(function (d) {
      parseDocEpCodes(d).forEach(function (code) {
        if (!docsByCode[code]) docsByCode[code] = [];
        docsByCode[code].push(d);
      });
    });

    // Bangun map node
    const nodeMap = {};
    const allNodes = rawNodes.map(function (r) {
      const code = String(r.node_code || '').trim().toLowerCase();
      const parent = String(r.parent_code || '').trim().toLowerCase();
      const lvl = Number(r.level || 4);
      const rdows = String(r.metode_rdows || '').toUpperCase();
      const needR = String(r.butuh_regulasi_r || '').toUpperCase() === 'YA' || /\bR\b/.test(rdows) || (rdows.indexOf('R') !== -1 && rdows.length <= 7);
      const needD = String(r.butuh_bukti_d || '').toUpperCase() === 'YA' || /\bD\b/.test(rdows) || (rdows.indexOf('D') !== -1 && rdows.length <= 7);
      const wajibDok = String(r.wajib_dokumen || '').toUpperCase() === 'YA' || needR || needD;

      const node = {
        node_code: code,
        parent_code: parent,
        level: lvl,
        sort_order: Number(r.sort_order || 0),
        judul_ringkas: String(r.judul_ringkas || '').trim(),
        uraian_lengkap: String(r.uraian_lengkap || r.judul_ringkas || '').trim(),
        metode_rdows: rdows,
        wajib_dokumen: wajibDok,
        butuh_regulasi_r: needR,
        butuh_bukti_d: needD,
        klaster_rekomendasi: String(r.klaster_rekomendasi || '').trim(),
        docs: (docsByCode[code] || []).slice(),
        children: [],
        stats: null
      };
      nodeMap[code] = node;
      return node;
    });

    // Sambungkan parent -> children
    const roots = [];
    allNodes.forEach(function (n) {
      if (n.parent_code && nodeMap[n.parent_code]) {
        nodeMap[n.parent_code].children.push(n);
      } else if (n.level === 1 || !n.parent_code) {
        roots.push(n);
      } else {
        roots.push(n);
      }
    });

    // Urutkan rekursif berdasarkan sort_order lalu naturalCompareCode
    function sortRec(list) {
      list.sort(function (a, b) {
        if (a.sort_order && b.sort_order && a.sort_order !== b.sort_order) {
          return a.sort_order - b.sort_order;
        }
        return naturalCompareCode(a.node_code, b.node_code);
      });
      list.forEach(function (n) { if (n.children.length > 0) sortRec(n.children); });
    }
    sortRec(roots);

    const flatEps = [];

    // Hitung status & statistik rekursif bottom-up untuk Level 4 -> 3 -> 2 -> 1
    function evaluateNode(node) {
      if (node.level === 4) {
        // Kumpulkan semua dokumen aktif pada EP ini + seluruh Level 5 (Sub-Bukti) anaknya
        const allEpDocsMap = {};
        const collectDocs = function (nd) {
          (nd.docs || []).forEach(function (d) { allEpDocsMap[d.doc_id] = d; });
          (nd.children || []).forEach(collectDocs);
        };
        collectDocs(node);
        const epDocs = Object.keys(allEpDocsMap).map(function (id) { return allEpDocsMap[id]; });

        let hasR = false;
        let hasD = false;
        epDocs.forEach(function (d) {
          const fl = detectDocProofFlags(d);
          if (fl.isR) hasR = true;
          if (fl.isD) hasD = true;
        });

        let epStatus = 'NON_DOKUMEN';
        let pct = 100;
        let rdParts = [];

        if (!node.wajib_dokumen) {
          epStatus = 'NON_DOKUMEN';
          pct = 100;
        } else if (node.butuh_regulasi_r && node.butuh_bukti_d) {
          rdParts.push('R:' + (hasR ? '✓' : '✗'));
          rdParts.push('D:' + (hasD ? '✓' : '✗'));
          if (hasR && hasD) { epStatus = 'TERPENUHI'; pct = 100; }
          else if (hasR || hasD) { epStatus = 'PARSIAL'; pct = 50; }
          else { epStatus = 'BELUM'; pct = 0; }
        } else if (node.butuh_regulasi_r) {
          const okR = hasR || epDocs.length > 0;
          rdParts.push('R:' + (okR ? '✓' : '✗'));
          epStatus = okR ? 'TERPENUHI' : 'BELUM';
          pct = okR ? 100 : 0;
        } else {
          const okD = hasD || epDocs.length > 0;
          rdParts.push('D:' + (okD ? '✓' : '✗'));
          epStatus = okD ? 'TERPENUHI' : 'BELUM';
          pct = okD ? 100 : 0;
        }

        node.stats = {
          totalEp: 1,
          wajibEp: node.wajib_dokumen ? 1 : 0,
          terpenuhi: epStatus === 'TERPENUHI' ? 1 : 0,
          parsial: epStatus === 'PARSIAL' ? 1 : 0,
          belum: epStatus === 'BELUM' ? 1 : 0,
          nonDokumen: epStatus === 'NON_DOKUMEN' ? 1 : 0,
          docCount: epDocs.length,
          percent: pct,
          epStatus: epStatus,
          hasR: hasR,
          hasD: hasD,
          rdLabel: rdParts.join(' ')
        };
        node.allEpDocs = epDocs;
        flatEps.push(node);
        return node.stats;
      }

      // Level 1, 2, 3: Agregasi dari seluruh child
      const agg = {
        totalEp: 0, wajibEp: 0, terpenuhi: 0, parsial: 0, belum: 0,
        nonDokumen: 0, docCount: (node.docs || []).length, percent: 100
      };

      node.children.forEach(function (ch) {
        if (ch.level === 5) return;
        const st = evaluateNode(ch);
        agg.totalEp += st.totalEp;
        agg.wajibEp += st.wajibEp;
        agg.terpenuhi += st.terpenuhi;
        agg.parsial += st.parsial;
        agg.belum += st.belum;
        agg.nonDokumen += st.nonDokumen;
        agg.docCount += st.docCount;
      });

      if (agg.wajibEp > 0) {
        // Parsial bernilai 0.5 sehingga progres per Standar/Kriteria/Bab terlihat akurat
        agg.percent = Math.round(((agg.terpenuhi + agg.parsial * 0.5) / agg.wajibEp) * 100);
      } else {
        agg.percent = 100;
      }

      node.stats = agg;
      return agg;
    }

    const summary = {
      totalEp: 0, wajibEp: 0, terpenuhi: 0, parsial: 0, belum: 0,
      nonDokumen: 0, docCount: 0, percent: 0
    };

    roots.forEach(function (r) {
      const st = evaluateNode(r);
      summary.totalEp += st.totalEp;
      summary.wajibEp += st.wajibEp;
      summary.terpenuhi += st.terpenuhi;
      summary.parsial += st.parsial;
      summary.belum += st.belum;
      summary.nonDokumen += st.nonDokumen;
      summary.docCount += st.docCount;
    });

    summary.percent = summary.wajibEp > 0
      ? Math.round(((summary.terpenuhi + summary.parsial * 0.5) / summary.wajibEp) * 100)
      : 100;

    return {
      meta: meta,
      labels: labels,
      roots: roots,
      nodeMap: nodeMap,
      allNodes: allNodes,
      flatEps: flatEps,
      summary: summary
    };
  }

  /* ==========================================================================
   * 3. RENDER DASHBOARD POHON AKREDITASI (BADGE JINGGA DI SEMUA LEVEL!)
   * ========================================================================== */

  function injectTreeStyles() {
    if (document.getElementById('jdihAkredTreeV42Css')) return;
    const style = document.createElement('style');
    style.id = 'jdihAkredTreeV42Css';
    style.textContent = [
      '.akred-node { border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 10px; background: #ffffff; overflow: hidden; }',
      '.akred-node-l1 { border-left: 4px solid #0f4c5c; box-shadow: 0 1px 4px rgba(15,23,42,0.06); }',
      '.akred-node-l2 { border-left: 4px solid #0284c7; margin: 8px 0 8px 12px; }',
      '.akred-node-l3 { border-left: 4px solid #f59e0b; margin: 6px 0 6px 14px; background: #fffdf7; }',
      '.akred-node-l4 { border: 1px solid #e2e8f0; border-left: 4px solid #94a3b8; border-radius: 8px; margin: 6px 0 6px 14px; padding: 10px 12px; background: #ffffff; }',
      '.akred-node-l4.st-terpenuhi { border-left-color: #16a34a; background: #f0fdf4; }',
      '.akred-node-l4.st-parsial { border-left-color: #ea580c; background: #fff7ed; }',
      '.akred-node-l4.st-belum { border-left-color: #dc2626; background: #fef2f2; }',
      '.akred-hdr { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 14px; cursor: pointer; user-select: none; }',
      '.akred-hdr:hover { background: rgba(15, 76, 92, 0.04); }',
      '.akred-hdr-left { display: flex; align-items: flex-start; gap: 8px; flex: 1; min-width: 220px; }',
      '.akred-caret { font-size: 11px; color: #64748b; margin-top: 3px; width: 14px; display: inline-block; transition: transform 0.15s; }',
      '.akred-node.is-open > .akred-hdr .akred-caret { transform: rotate(90deg); }',
      '.akred-code { font-family: monospace; font-weight: 800; font-size: 12px; padding: 2px 7px; border-radius: 6px; background: #e2e8f0; color: #0f172a; white-space: nowrap; }',
      '.akred-node-l1 > .akred-hdr .akred-code { background: #0f4c5c; color: #ffffff; }',
      '.akred-node-l2 > .akred-hdr .akred-code { background: #e0f2fe; color: #0369a1; }',
      '.akred-node-l3 > .akred-hdr .akred-code { background: #fef3c7; color: #92400e; }',
      '.akred-title { font-weight: 700; font-size: 13.5px; color: #0f172a; line-height: 1.35; }',
      '.akred-hdr-right { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
      '.akred-body { padding: 4px 12px 10px 12px; border-top: 1px solid #f1f5f9; }',
      '.akred-pill { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; white-space: nowrap; }',
      '.akred-pill-ok { background: #dcfce7; color: #166534; border: 1px solid #86efac; }',
      '.akred-pill-orange { background: #ffedd5; color: #c2410c; border: 1px solid #fdba74; }',
      '.akred-pill-orange-red { background: #fff7ed; color: #b91c1c; border: 1px solid #fb923c; }',
      '.akred-pill-neutral { background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; }',
      '.akred-doc-chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 9px; border-radius: 7px; background: #ffffff; border: 1px solid #cbd5e1; font-size: 12px; margin: 4px 4px 0 0; }',
      '.akred-doc-chip:hover { border-color: #0f4c5c; background: #f0f9ff; }',
      '.akred-subbukti { margin-top: 8px; padding: 8px 10px; border-radius: 7px; background: rgba(255,255,255,0.85); border: 1px dashed #cbd5e1; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function renderDashboard(containerEl, stdBundle, documents, options) {
    if (!containerEl) return;
    injectTreeStyles();

    const U = JDIH.Utils;
    const opts = Object.assign({ surveyorMode: false, isAdmin: false }, options || {});
    const tree = buildTreeData(stdBundle, documents || []);
    const sum = tree.summary;
    const stdName = (tree.meta && tree.meta.nama_standar) || 'Standar Akreditasi Puskesmas (KMK 165/2023)';

    if (!tree.roots || tree.roots.length === 0) {
      containerEl.innerHTML = '<div class="empty-state">Instrumen standar akreditasi belum dimuat atau masih kosong.</div>';
      return;
    }

    containerEl.innerHTML = [
      '<div class="stats-row">',
      '  <div class="stat-card stat-blue"><div class="stat-num">' + sum.percent + '%</div><div class="stat-lbl">Kesiapan Akreditasi (' + sum.terpenuhi + '/' + sum.wajibEp + ' EP)</div></div>',
      '  <div class="stat-card stat-green"><div class="stat-num">' + sum.terpenuhi + '</div><div class="stat-lbl">EP Terpenuhi (100%)</div></div>',
      '  <div class="stat-card stat-amber"><div class="stat-num">' + sum.parsial + '</div><div class="stat-lbl">EP Parsial (50%)</div></div>',
      '  <div class="stat-card stat-red"><div class="stat-num">' + sum.belum + '</div><div class="stat-lbl">EP Belum Ada Dokumen</div></div>',
      '  <div class="stat-card"><div class="stat-num">' + sum.totalEp + '</div><div class="stat-lbl">Total EP (' + sum.nonDokumen + ' Non-Dok)</div></div>',
      '</div>',

      '<div class="card" style="margin-bottom:14px;">',
      '  <div class="card-header">',
      '    <div>',
      '      <h4 class="card-title">🏅 ' + U.escapeHtml(stdName) + ' — Tahun ' + (JDIH.State.activeYear || '') + '</h4>',
      '      <div class="form-hint">Lencana jingga/berwarna menampilkan jumlah EP &amp; persentase pemenuhan di setiap <strong>Bab, Standar, Kriteria, hingga Elemen Penilaian (EP)</strong>.</div>',
      '    </div>',
      '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '      <button type="button" class="btn btn-outline btn-xs" id="btnAkredExpandAll">📂 Buka Semua</button>',
      '      <button type="button" class="btn btn-outline btn-xs" id="btnAkredCollapseAll">📁 Tutup Semua</button>',
      (JDIH.ExportDID && JDIH.ExportDID.exportGapAnalysisCsv ? '<button type="button" class="btn btn-accent btn-xs" id="btnAkredGapCsv">📊 Ekspor Gap CSV</button>' : ''),
      (JDIH.ExportDID && JDIH.ExportDID.printGapAnalysis ? '<button type="button" class="btn btn-primary btn-xs" id="btnAkredGapPrint">🖨️ Cetak Gap RTM</button>' : ''),
      '    </div>',
      '  </div>',
      '  <div class="card-body">',
      '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:12px;">',
      '      <input type="text" id="akredSearchInp" class="input" placeholder="Cari kode EP (mis. 1.3.2), uraian, atau judul dokumen...">',
      '      <select id="akredStatusSel" class="select">',
      '        <option value="ALL">Semua Status EP</option>',
      '        <option value="BELUM">🟠 Belum Terpenuhi (0%)</option>',
      '        <option value="PARSIAL">🟠 Parsial (50%)</option>',
      '        <option value="TERPENUHI">✅ Terpenuhi (100%)</option>',
      '        <option value="NON_DOKUMEN">ℹ️ Non-Dokumen (O/W/S)</option>',
      '      </select>',
      '      <select id="akredRdowsSel" class="select">',
      '        <option value="ALL">Semua Metode RDOWS</option>',
      '        <option value="R">Butuh Regulasi (R)</option>',
      '        <option value="D">Butuh Dokumen Bukti (D)</option>',
      '      </select>',
      '    </div>',
      '    <div id="akredTreeBody"></div>',
      '  </div>',
      '</div>'
    ].join('');

    const treeBody = containerEl.querySelector('#akredTreeBody');

    function epMatchesFilter(ep, q, stFilter, rdFilter) {
      const st = (ep.stats && ep.stats.epStatus) || 'NON_DOKUMEN';
      if (stFilter !== 'ALL' && st !== stFilter) return false;
      if (rdFilter === 'R' && !ep.butuh_regulasi_r) return false;
      if (rdFilter === 'D' && !ep.butuh_bukti_d) return false;
      if (q) {
        const docsText = (ep.allEpDocs || []).map(function (d) { return d.nomor_dokumen + ' ' + d.judul_dokumen; }).join(' ');
        const hay = [ep.node_code, ep.judul_ringkas, ep.uraian_lengkap, ep.klaster_rekomendasi, docsText].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }

    function subtreeHasMatch(node, q, stFilter, rdFilter) {
      if (node.level === 4) return epMatchesFilter(node, q, stFilter, rdFilter);
      if (q && (node.node_code + ' ' + node.judul_ringkas + ' ' + node.uraian_lengkap).toLowerCase().indexOf(q) !== -1) {
        // Jika filter status/RDOWS juga aktif, pastikan minimal 1 EP di bawahnya lolos filter
        if (stFilter === 'ALL' && rdFilter === 'ALL') return true;
      }
      return (node.children || []).some(function (ch) {
        return ch.level !== 5 && subtreeHasMatch(ch, q, stFilter, rdFilter);
      });
    }

    function renderDocChips(docList) {
      if (!docList || docList.length === 0) {
        return '<div class="form-hint" style="margin-top:4px;font-style:italic;">Belum ada dokumen aktif yang ditautkan ke kode EP ini.</div>';
      }
      return '<div style="margin-top:6px;">' + docList.map(function (d) {
        const fl = detectDocProofFlags(d);
        const tag = (fl.isR && fl.isD) ? 'R+D' : (fl.isR ? 'R' : 'D');
        return '<span class="akred-doc-chip">' +
          '<span class="badge badge-rdows">' + tag + '</span>' +
          '<strong>' + U.escapeHtml(d.nomor_dokumen || '-') + '</strong> — ' + U.escapeHtml(d.judul_dokumen) +
          (d.has_pdf_sah ? ' <button type="button" class="btn btn-primary btn-xs" data-tr-view="' + U.escapeHtml(d.doc_id) + '">👁️ PDF</button>' : '') +
          ' <button type="button" class="btn btn-outline btn-xs" data-tr-det="' + U.escapeHtml(d.doc_id) + '">ℹ️</button>' +
          '</span>';
      }).join('') + '</div>';
    }

    function renderNodeHtml(node, q, stFilter, rdFilter, autoExpand) {
      if (!subtreeHasMatch(node, q, stFilter, rdFilter)) return '';

      if (node.level === 4) {
        const st = (node.stats && node.stats.epStatus) || 'NON_DOKUMEN';
        const stCls = st === 'TERPENUHI' ? 'st-terpenuhi' : (st === 'PARSIAL' ? 'st-parsial' : (st === 'BELUM' ? 'st-belum' : ''));
        const subBuktis = (node.children || []).filter(function (c) { return c.level === 5; });

        const subHtml = subBuktis.length > 0
          ? '<div class="akred-subbukti"><div style="font-size:11.5px;font-weight:700;color:var(--primary);margin-bottom:4px;">📌 Rincian Sub-Bukti (Level 5):</div>' +
            subBuktis.map(function (sb) {
              return '<div style="margin-top:5px;"><code>' + U.escapeHtml(sb.node_code.toUpperCase()) + '</code> <strong>' + U.escapeHtml(sb.judul_ringkas) + '</strong>' + renderDocChips(sb.docs) + '</div>';
            }).join('') + '</div>'
          : '';

        return [
          '<div class="akred-node-l4 ' + stCls + '">',
          '  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">',
          '    <div style="flex:1;min-width:220px;">',
          '      <span class="akred-code">EP ' + U.escapeHtml(node.node_code.toUpperCase()) + '</span>',
          (node.metode_rdows ? ' <span class="badge badge-rdows">' + U.escapeHtml(node.metode_rdows) + '</span>' : ''),
          (node.klaster_rekomendasi ? ' <span class="badge badge-draf">' + U.escapeHtml(node.klaster_rekomendasi) + '</span>' : ''),
          '      <div style="margin-top:5px;font-size:13px;line-height:1.45;color:#0f172a;">' + U.escapeHtml(node.uraian_lengkap || node.judul_ringkas) + '</div>',
          '    </div>',
          '    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">',
          '      ' + formatEpProgressBadge(node.stats, 4),
          (opts.isAdmin && !opts.surveyorMode ? '<button type="button" class="btn btn-outline btn-xs" data-tr-upload-ep="' + U.escapeHtml(node.node_code) + '" title="Unggah dokumen baru langsung terpaut ke EP ini">➕ Unggah ke EP</button>' : ''),
          '    </div>',
          '  </div>',
          '  ' + renderDocChips(node.docs),
          '  ' + subHtml,
          '</div>'
        ].join('');
      }

      const lvl = node.level;
      const lblName = tree.labels[lvl - 1] || ('Tingkat ' + lvl);
      const isOpen = autoExpand || lvl === 1;
      const childrenHtml = (node.children || [])
        .filter(function (c) { return c.level !== 5; })
        .map(function (c) { return renderNodeHtml(c, q, stFilter, rdFilter, autoExpand); })
        .join('');

      return [
        '<div class="akred-node akred-node-l' + lvl + (isOpen ? ' is-open' : '') + '" data-node-lvl="' + lvl + '">',
        '  <div class="akred-hdr">',
        '    <div class="akred-hdr-left">',
        '      <span class="akred-caret">▶</span>',
        '      <span class="akred-code">' + U.escapeHtml(lblName + ' ' + node.node_code.toUpperCase()) + '</span>',
        '      <span class="akred-title">' + U.escapeHtml(node.judul_ringkas || node.uraian_lengkap) + '</span>',
        '    </div>',
        '    <div class="akred-hdr-right">',
        '      ' + formatEpProgressBadge(node.stats, lvl),
        '      <span class="badge badge-draf" style="font-size:11px;">📄 ' + (node.stats ? node.stats.docCount : 0) + ' Dok</span>',
        '    </div>',
        '  </div>',
        '  <div class="akred-body' + (isOpen ? '' : ' hidden') + '">' + childrenHtml + '</div>',
        '</div>'
      ].join('');
    }

    function paintTree(forceExpand) {
      const q = (containerEl.querySelector('#akredSearchInp')?.value || '').trim().toLowerCase();
      const stF = containerEl.querySelector('#akredStatusSel')?.value || 'ALL';
      const rdF = containerEl.querySelector('#akredRdowsSel')?.value || 'ALL';
      const autoExpand = forceExpand !== undefined ? forceExpand : Boolean(q || stF !== 'ALL' || rdF !== 'ALL');

      const html = tree.roots.map(function (r) { return renderNodeHtml(r, q, stF, rdF, autoExpand); }).join('');
      treeBody.innerHTML = html || '<div class="empty-state">Tidak ditemukan Elemen Penilaian yang cocok dengan filter pencarian.</div>';

      // Toggle buka/tutup setiap Bab, Standar & Kriteria
      treeBody.querySelectorAll('.akred-hdr').forEach(function (hdr) {
        hdr.addEventListener('click', function () {
          const parent = hdr.parentElement;
          const body = parent.querySelector(':scope > .akred-body');
          if (!body) return;
          const opening = body.classList.contains('hidden');
          body.classList.toggle('hidden', !opening);
          parent.classList.toggle('is-open', opening);
        });
      });

      // Klik PDF & Detail dokumen pada EP
      treeBody.querySelectorAll('button[data-tr-view]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          const doc = (documents || []).find(function (d) { return d.doc_id === btn.dataset.trView; });
          if (doc && JDIH.Viewer) JDIH.Viewer.open(doc, 'pdf_sah', 'view');
        });
      });

      treeBody.querySelectorAll('button[data-tr-det]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (JDIH.Catalog && JDIH.Catalog.openDetailModal) {
            JDIH.Catalog.openDetailModal(btn.dataset.trDet, JDIH.State.activeYear);
          }
        });
      });

      // Klik Unggah langsung ke EP (Admin)
      treeBody.querySelectorAll('button[data-tr-upload-ep]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (JDIH.AdminDocs && typeof JDIH.AdminDocs.openDocumentModal === 'function') {
            JDIH.AdminDocs.openDocumentModal('create', {
              is_akreditasi: 'YA',
              kode_akreditasi: btn.dataset.trUploadEp
            });
          }
        });
      });
    }

    paintTree(false);

    containerEl.querySelector('#akredSearchInp').addEventListener('input', function () { paintTree(); });
    containerEl.querySelector('#akredStatusSel').addEventListener('change', function () { paintTree(); });
    containerEl.querySelector('#akredRdowsSel').addEventListener('change', function () { paintTree(); });

    containerEl.querySelector('#btnAkredExpandAll').addEventListener('click', function () {
      treeBody.querySelectorAll('.akred-node').forEach(function (nd) {
        nd.classList.add('is-open');
        const b = nd.querySelector(':scope > .akred-body');
        if (b) b.classList.remove('hidden');
      });
    });

    containerEl.querySelector('#btnAkredCollapseAll').addEventListener('click', function () {
      treeBody.querySelectorAll('.akred-node').forEach(function (nd) {
        nd.classList.remove('is-open');
        const b = nd.querySelector(':scope > .akred-body');
        if (b) b.classList.add('hidden');
      });
    });

    const btnGapCsv = containerEl.querySelector('#btnAkredGapCsv');
    if (btnGapCsv && JDIH.ExportDID && JDIH.ExportDID.exportGapAnalysisCsv) {
      btnGapCsv.addEventListener('click', function () {
        JDIH.ExportDID.exportGapAnalysisCsv(tree, JDIH.State.activeYear);
      });
    }

    const btnGapPrint = containerEl.querySelector('#btnAkredGapPrint');
    if (btnGapPrint && JDIH.ExportDID && JDIH.ExportDID.printGapAnalysis) {
      btnGapPrint.addEventListener('click', function () {
        JDIH.ExportDID.printGapAnalysis(tree, JDIH.State.activeYear);
      });
    }
  }

  /* ==========================================================================
   * 4. HELPER PENCARIAN KODE EP (ADMIN-DOCS) & RINGKASAN AI (AI-ASSISTANT)
   * ========================================================================== */

  function searchInstrumentNodes(stdBundle, query, limit) {
    const raw = (stdBundle && (stdBundle.instruments || stdBundle.nodes || stdBundle.items)) || [];
    const q = String(query || '').trim().toLowerCase();
    const max = Number(limit || 25);

    const list = raw.filter(function (n) {
      const lvl = Number(n.level || 4);
      if (lvl < 3) return false;
      if (!q) return lvl >= 4;
      const hay = [n.node_code, n.judul_ringkas, n.uraian_lengkap, n.klaster_rekomendasi].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    list.sort(function (a, b) { return naturalCompareCode(a.node_code, b.node_code); });
    return list.slice(0, max);
  }

  function buildCompactSummaryForAI(stdBundle, documents) {
    const tree = buildTreeData(stdBundle, documents || []);
    return {
      standard: (tree.meta && tree.meta.nama_standar) || '',
      summary: tree.summary,
      babs: tree.roots.map(function (b) {
        return {
          code: b.node_code,
          title: b.judul_ringkas,
          stats: b.stats
        };
      })
    };
  }

  JDIH.AkreditasiTree = {
    buildTreeData: buildTreeData,
    renderDashboard: renderDashboard,
    searchInstrumentNodes: searchInstrumentNodes,
    buildCompactSummaryForAI: buildCompactSummaryForAI
  };
})(window);
