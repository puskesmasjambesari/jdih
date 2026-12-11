/**
 * ============================================================================
 * FILE: js/akreditasi-tree.js (Versi Utuh v3.0)
 * Mesin Pohon Hirarki Akreditasi 5 Tingkat (Bab -> Standar -> Kriteria -> EP -> Sub-Bukti),
 * Mode Telusur Surveior, Smart Code Picker, Label Dinamis Bidang/Klaster,
 * serta Analisis Celah (Gap Analysis) & Ekspor Bahan RTM
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  function getOrgMetaSafe() {
    if (JDIH.API && typeof JDIH.API.getOrgMeta === 'function') {
      return JDIH.API.getOrgMeta();
    }
    return { label1: 'Klaster', label2: 'Sub Unit / Program' };
  }

  function splitCodes(raw) {
    if (!raw) return [];
    const seen = {};
    const out = [];
    String(raw)
      .split(/[,;\n]+/)
      .map(function (s) { return s.trim().toLowerCase(); })
      .filter(Boolean)
      .forEach(function (c) {
        if (!seen[c]) {
          seen[c] = true;
          out.push(c);
        }
      });
    return out;
  }

  /**
   * Pencarian cepat node instrumen untuk Smart Code Picker di form unggah Admin
   */
  function searchInstrumentNodes(stdBundle, keyword, limit) {
    const nodes = (stdBundle && Array.isArray(stdBundle.nodes)) ? stdBundle.nodes : [];
    const kw = String(keyword || '').trim().toLowerCase();
    if (!kw || nodes.length === 0) return [];
    const maxRes = Number(limit || 20);

    const matches = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (Number(n.level) < 4) continue; // Prioritas Level 4 (EP) & Level 5 (Sub-Bukti)
      const hay = (String(n.node_code) + ' ' + String(n.judul_ringkas) + ' ' + String(n.uraian_lengkap) + ' ' + String(n.klaster_rekomendasi)).toLowerCase();
      if (hay.indexOf(kw) !== -1) {
        matches.push(n);
        if (matches.length >= maxRes) break;
      }
    }
    return matches;
  }

  /**
   * Memetakan dokumen ke setiap node kode (mendukung roll-up kode 5 digit ke EP 4 digit)
   */
  function buildDocIndexByCode(docs, surveyorMode) {
    const byExact = {};
    const byEpRollup = {};

    (docs || []).forEach(function (d) {
      if (String(d.is_akreditasi || '').toUpperCase() !== 'YA') return;
      const st = String(d.status_berkas || '').toUpperCase();
      if (st === 'DIHAPUS') return;
      if (surveyorMode && st !== 'AKTIF') return;

      const codes = splitCodes(d.kode_akreditasi);
      codes.forEach(function (code) {
        if (!byExact[code]) byExact[code] = [];
        byExact[code].push(d);

        // Jika 5 digit (misal 5.2.1.a.1), ikut terhitung pada induk EP 4 digit (5.2.1.a)
        const parts = code.split('.');
        const epCode = parts.length >= 4 ? parts.slice(0, 4).join('.') : code;
        if (!byEpRollup[epCode]) byEpRollup[epCode] = [];
        if (!byEpRollup[epCode].some(function (x) { return x.doc_id === d.doc_id; })) {
          byEpRollup[epCode].push(d);
        }
      });
    });

    return { byExact: byExact, byEpRollup: byEpRollup };
  }

  /**
   * Evaluasi status pemenuhan 1 Elemen Penilaian (EP) untuk Gap Analysis
   */
  function evaluateEpNode(node, docIdx, babLabelMap) {
    const code = String(node.node_code || '').toLowerCase();
    const mappedAll = docIdx.byEpRollup[code] || docIdx.byExact[code] || [];
    const activeDocs = mappedAll.filter(function (d) {
      return String(d.status_berkas || '').toUpperCase() === 'AKTIF';
    });

    const hasR = activeDocs.some(function (d) {
      const jb = String(d.jenis_bukti_akreditasi || 'R').toUpperCase();
      return jb.indexOf('R') !== -1;
    });
    const hasD = activeDocs.some(function (d) {
      const jb = String(d.jenis_bukti_akreditasi || '').toUpperCase();
      return jb.indexOf('D') !== -1;
    });

    const needR = Boolean(node.butuh_regulasi_r);
    const needD = Boolean(node.butuh_bukti_d);
    const wajib = Boolean(node.wajib_dokumen || needR || needD);

    let status = 'TERPENUHI';
    let statusLabel = 'Terpenuhi';
    let missingParts = [];

    if (!wajib) {
      status = activeDocs.length > 0 ? 'TERPENUHI' : 'NON_DOK';
      statusLabel = activeDocs.length > 0 ? 'Terpenuhi' : 'Observasi/Wawancara (O/W/S)';
    } else {
      if (needR && !hasR) missingParts.push('Regulasi (R)');
      if (needD && !hasD) missingParts.push('Dokumen Bukti (D)');

      if (activeDocs.length === 0) {
        status = 'BELUM';
        statusLabel = 'Belum Terpenuhi';
        if (missingParts.length === 0) missingParts.push('Dokumen Aktif');
      } else if (missingParts.length > 0) {
        status = 'PARSIAL';
        statusLabel = 'Parsial (Belum Lengkap)';
      } else {
        status = 'TERPENUHI';
        statusLabel = 'Terpenuhi';
      }
    }

    const babCode = code.split('.')[0] || '';
    return {
      node: node,
      node_code: code,
      bab_code: babCode,
      bab_label: babLabelMap[babCode] || ('BAB ' + babCode),
      judul_ringkas: node.judul_ringkas,
      uraian_lengkap: node.uraian_lengkap,
      metode_rdows: node.metode_rdows,
      klaster_rekomendasi: node.klaster_rekomendasi,
      status: status,
      status_label: statusLabel,
      missing_note: missingParts.length > 0 ? 'Kurang: ' + missingParts.join(' & ') : 'Lengkap',
      docs: mappedAll,
      active_docs: activeDocs,
      doc_count: activeDocs.length,
      mapped_numbers: activeDocs.map(function (d) { return d.nomor_dokumen || d.judul_dokumen; }).join('; ')
    };
  }

  /**
   * Render Dashboard & Pohon Interaktif Akreditasi 5 Tingkat
   */
  function renderDashboard(containerEl, stdBundle, docs, options) {
    if (!containerEl) return;
    const U = JDIH.Utils;
    const orgMeta = getOrgMetaSafe();
    const opts = Object.assign({ surveyorMode: false }, options || {});

    if (!stdBundle || !Array.isArray(stdBundle.nodes) || stdBundle.nodes.length === 0) {
      containerEl.innerHTML = '<div class="empty-state">Data master instrumen akreditasi belum tersedia untuk tahun ini.</div>';
      return;
    }

    const stdMeta = stdBundle.standard || {};
    const nodes = stdBundle.nodes;
    const babNodes = nodes.filter(function (n) { return Number(n.level) === 1; });
    const babLabelMap = {};
    babNodes.forEach(function (b) { babLabelMap[String(b.node_code).toLowerCase()] = b.judul_ringkas; });

    const localState = {
      surveyorMode: Boolean(opts.surveyorMode),
      search: '',
      selectedBab: 'ALL',
      selectedStatus: 'ALL', // ALL | GAP | BELUM | PARSIAL | TERPENUHI
      expanded: {}
    };
    // Default buka Bab 1 agar langsung terlihat struktur pohonnya
    if (babNodes[0]) localState.expanded[String(babNodes[0].node_code).toLowerCase()] = true;

    function computeAllEvals() {
      const docIdx = buildDocIndexByCode(docs, localState.surveyorMode);
      const epEvals = {};
      const allEpList = [];
      let totalWajib = 0, fullCount = 0, partialCount = 0, gapCount = 0;

      nodes.forEach(function (n) {
        if (Number(n.level) !== 4) return;
        const ev = evaluateEpNode(n, docIdx, babLabelMap);
        epEvals[ev.node_code] = ev;
        allEpList.push(ev);
        if (ev.status !== 'NON_DOK') {
          totalWajib++;
          if (ev.status === 'TERPENUHI') fullCount++;
          else if (ev.status === 'PARSIAL') partialCount++;
          else if (ev.status === 'BELUM') gapCount++;
        }
      });

      const pct = totalWajib > 0 ? Math.round((fullCount / totalWajib) * 100) : 0;
      return {
        docIdx: docIdx,
        epEvals: epEvals,
        allEpList: allEpList,
        summary: { totalWajib: totalWajib, fullCount: fullCount, partialCount: partialCount, gapCount: gapCount, pct: pct }
      };
    }

    function getFilteredGapRows(allEpList) {
      const kw = localState.search.trim().toLowerCase();
      return allEpList.filter(function (ev) {
        if (ev.status !== 'BELUM' && ev.status !== 'PARSIAL') return false;
        if (localState.selectedBab !== 'ALL' && ev.bab_code !== localState.selectedBab) return false;
        if (kw) {
          const hay = (ev.node_code + ' ' + ev.judul_ringkas + ' ' + ev.uraian_lengkap + ' ' + ev.klaster_rekomendasi).toLowerCase();
          if (hay.indexOf(kw) === -1) return false;
        }
        return true;
      });
    }

    function render() {
      const data = computeAllEvals();
      const s = data.summary;
      const gapRows = getFilteredGapRows(data.allEpList);
      const barCls = s.pct >= 80 ? 'is-high' : (s.pct >= 45 ? 'is-mid' : 'is-low');

      const babOpts = '<option value="ALL">Semua Bab (' + babNodes.length + ')</option>' +
        babNodes.map(function (b) {
          const bc = String(b.node_code).toLowerCase();
          const sel = localState.selectedBab === bc ? ' selected' : '';
          return '<option value="' + U.escapeHtml(bc) + '"' + sel + '>' + U.escapeHtml(b.judul_ringkas) + '</option>';
        }).join('');

      const treeHtml = renderTreeNodes(data);

      containerEl.innerHTML = [
        '<div class="card" style="margin-bottom:14px;">',
        '  <div class="card-header">',
        '    <div>',
        '      <h3 class="card-title">🏅 ' + U.escapeHtml(stdMeta.nama_standar || 'Pohon Instrumen Akreditasi') + ' (' + (JDIH.State.activeYear || '') + ')</h3>',
        '      <div class="form-hint">' + U.escapeHtml(stdMeta.dasar_hukum || '') + ' • ' + nodes.length + ' Node Hirarki (' + U.escapeHtml((stdMeta.label_hirarki || ['Bab', 'Standar', 'Kriteria', 'EP', 'Sub-Bukti']).join(' › ')) + ')</div>',
        '    </div>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">',
        '      <button type="button" class="btn ' + (localState.surveyorMode ? 'btn-accent' : 'btn-outline') + ' btn-sm" id="btnToggleSurveyor">' +
          (localState.surveyorMode ? '👁️ Mode Surveior: AKTIF' : '👁️ Mode Telusur Surveior') + '</button>',
        (!localState.surveyorMode && JDIH.ExportDID ? '<button type="button" class="btn btn-outline btn-sm" id="btnExportGapCsv" title="Unduh daftar EP Belum/Parsial untuk tindak lanjut">📊 Ekspor Gap CSV (' + gapRows.length + ')</button>' : ''),
        (!localState.surveyorMode && JDIH.ExportDID ? '<button type="button" class="btn btn-primary btn-sm" id="btnPrintGapRtm" title="Cetak Laporan Gap Analysis Bahan RTM">🖨️ Cetak Gap RTM</button>' : ''),
        '    </div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div class="stats-row" style="margin-bottom:12px;">',
        '      <div class="stat-card stat-blue"><div class="stat-num">' + s.totalWajib + '</div><div class="stat-lbl">EP Wajib Dokumen (R/D)</div></div>',
        '      <div class="stat-card stat-green"><div class="stat-num">' + s.fullCount + ' (' + s.pct + '%)</div><div class="stat-lbl">EP Terpenuhi Lengkap</div></div>',
        '      <div class="stat-card stat-amber"><div class="stat-num">' + s.partialCount + '</div><div class="stat-lbl">EP Parsial (Kurang R / D)</div></div>',
        '      <div class="stat-card stat-red"><div class="stat-num">' + s.gapCount + '</div><div class="stat-lbl">EP Belum Ada Dokumen</div></div>',
        '    </div>',
        '    <div class="compliance-bar-track" style="margin-bottom:14px;"><div class="compliance-bar-fill ' + barCls + '" style="width:' + s.pct + '%;"></div></div>',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:8px;margin-bottom:12px;">',
        '      <input type="text" id="akredSearchInput" class="input" placeholder="Cari kode EP (misal 5.2.1.a), kata kunci, atau ' + U.escapeHtml(orgMeta.label1.toLowerCase()) + '..." value="' + U.escapeHtml(localState.search) + '">',
        '      <select id="akredBabFilter" class="select">' + babOpts + '</select>',
        '      <select id="akredStatusFilter" class="select">',
        '        <option value="ALL"' + (localState.selectedStatus === 'ALL' ? ' selected' : '') + '>Semua Status EP</option>',
        '        <option value="GAP"' + (localState.selectedStatus === 'GAP' ? ' selected' : '') + '>⚠️ Hanya Celah / Gap (Belum + Parsial)</option>',
        '        <option value="BELUM"' + (localState.selectedStatus === 'BELUM' ? ' selected' : '') + '>❌ Hanya Belum Ada Dokumen</option>',
        '        <option value="PARSIAL"' + (localState.selectedStatus === 'PARSIAL' ? ' selected' : '') + '>⏳ Hanya Parsial (Kurang R / D)</option>',
        '        <option value="TERPENUHI"' + (localState.selectedStatus === 'TERPENUHI' ? ' selected' : '') + '>✅ Hanya Sudah Terpenuhi</option>',
        '      </select>',
        '      <div style="display:flex;gap:6px;">',
        '        <button type="button" class="btn btn-outline btn-sm" id="btnAkredExpandAll" style="flex:1;">Buka Semua</button>',
        '        <button type="button" class="btn btn-outline btn-sm" id="btnAkredCollapseAll" style="flex:1;">Tutup</button>',
        '      </div>',
        '    </div>',
        '    <div id="akredTreeBody">' + treeHtml + '</div>',
        '  </div>',
        '</div>'
      ].join('');

      bindTreeEvents(data, gapRows);
    }

    function renderTreeNodes(data) {
      const kw = localState.search.trim().toLowerCase();
      const isFiltering = Boolean(kw || localState.selectedStatus !== 'ALL');

      // Kelompokkan anak berdasarkan parent_code
      const childrenByParent = {};
      nodes.forEach(function (n) {
        const p = String(n.parent_code || '').toLowerCase();
        if (!childrenByParent[p]) childrenByParent[p] = [];
        childrenByParent[p].push(n);
      });

      // Tentukan EP mana yang lolos filter
      const matchingEpCodes = {};
      data.allEpList.forEach(function (ev) {
        if (localState.selectedBab !== 'ALL' && ev.bab_code !== localState.selectedBab) return;
        if (localState.selectedStatus === 'GAP' && ev.status !== 'BELUM' && ev.status !== 'PARSIAL') return;
        if (localState.selectedStatus === 'BELUM' && ev.status !== 'BELUM') return;
        if (localState.selectedStatus === 'PARSIAL' && ev.status !== 'PARSIAL') return;
        if (localState.selectedStatus === 'TERPENUHI' && ev.status !== 'TERPENUHI') return;
        if (kw) {
          const hay = (ev.node_code + ' ' + ev.judul_ringkas + ' ' + ev.uraian_lengkap + ' ' + ev.klaster_rekomendasi + ' ' + ev.mapped_numbers).toLowerCase();
          if (hay.indexOf(kw) === -1) return;
        }
        matchingEpCodes[ev.node_code] = true;
      });

      function subtreeHasMatch(node) {
        const code = String(node.node_code || '').toLowerCase();
        if (Number(node.level) === 4) return Boolean(matchingEpCodes[code]);
        const kids = childrenByParent[code] || [];
        for (let i = 0; i < kids.length; i++) {
          if (subtreeHasMatch(kids[i])) return true;
        }
        return false;
      }

      function countBabProgress(babCode) {
        let wajib = 0, full = 0;
        data.allEpList.forEach(function (ev) {
          if (ev.bab_code !== babCode || ev.status === 'NON_DOK') return;
          wajib++;
          if (ev.status === 'TERPENUHI') full++;
        });
        return { wajib: wajib, full: full, pct: wajib > 0 ? Math.round((full / wajib) * 100) : 0 };
      }

      function renderLevel(parentCode, level) {
        const list = (childrenByParent[parentCode] || []).filter(function (n) {
          const code = String(n.node_code || '').toLowerCase();
          if (level === 1 && localState.selectedBab !== 'ALL' && code !== localState.selectedBab) return false;
          if (isFiltering && level < 4 && !subtreeHasMatch(n)) return false;
          if (level === 4 && !matchingEpCodes[code]) return false;
          return true;
        });

        if (list.length === 0) return '';

        return list.map(function (n) {
          const code = String(n.node_code || '').toLowerCase();
          const hasKids = (childrenByParent[code] || []).length > 0;
          const isOpen = isFiltering || Boolean(localState.expanded[code]);

          if (level < 4) {
            const prog = level === 1 ? countBabProgress(code) : null;
            const progHtml = prog
              ? '<span class="badge ' + (prog.pct >= 80 ? 'badge-aktif' : (prog.pct >= 40 ? 'badge-warning' : 'badge-kadaluarsa')) + '">' + prog.full + '/' + prog.wajib + ' EP (' + prog.pct + '%)</span>'
              : '';
            const padLeft = (level - 1) * 16;
            const bgColor = level === 1 ? '#f0f9ff' : (level === 2 ? '#f8fafc' : '#ffffff');

            return [
              '<div style="margin-left:' + padLeft + 'px;margin-bottom:6px;border:1px solid var(--border);border-radius:8px;overflow:hidden;background:' + bgColor + ';">',
              '  <div data-toggle-node="' + U.escapeHtml(code) + '" style="padding:9px 12px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:' + (level === 1 ? '800' : '700') + ';color:' + (level === 1 ? 'var(--primary)' : 'var(--text-main)') + ';">',
              '    <div><span>' + (isOpen ? '▾' : '▸') + '</span> <code>' + U.escapeHtml(n.node_code.toUpperCase()) + '</code> ' + U.escapeHtml(n.judul_ringkas) + '</div>',
              '    <div style="display:flex;gap:6px;align-items:center;">' + progHtml + '</div>',
              '  </div>',
              (isOpen && hasKids ? '<div style="padding:6px 10px 8px 10px;border-top:1px solid #e2e8f0;background:#ffffff;">' + renderLevel(code, level + 1) + '</div>' : ''),
              '</div>'
            ].join('');
          }

          // Level 4: Elemen Penilaian (EP) + Dokumen Terpetakan & Level 5 Sub-Bukti
          const ev = data.epEvals[code];
          const badgeCls = ev.status === 'TERPENUHI' ? 'ep-status-ok'
            : (ev.status === 'PARSIAL' ? 'ep-status-partial'
              : (ev.status === 'BELUM' ? 'ep-status-gap' : 'ep-status-nondok'));

          const docChips = ev.docs.length > 0 ? ev.docs.map(function (d) {
            return '<div style="display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;">' +
              '<span class="badge badge-rdows">' + U.escapeHtml(d.jenis_bukti_akreditasi || 'R') + '</span>' +
              '<strong>' + U.escapeHtml(d.nomor_dokumen || 'Tanpa No.') + '</strong> — ' + U.escapeHtml(d.judul_dokumen) +
              (d.status_berkas !== 'AKTIF' ? ' ' + U.statusBadgeHtml(d.status_berkas) : '') +
              (d.has_pdf_sah ? ' <button type="button" class="btn btn-primary btn-xs" data-tree-view="' + U.escapeHtml(d.doc_id) + '">👁️ PDF</button>' : '') +
              ' <button type="button" class="btn btn-outline btn-xs" data-tree-detail="' + U.escapeHtml(d.doc_id) + '">Detail</button>' +
              '</div>';
          }).join('') : '<span class="form-hint" style="color:var(--danger);">Belum ada dokumen aktif yang dipetakan pada EP ini (' + U.escapeHtml(ev.missing_note) + ').</span>';

          const subNodesHtml = hasKids ? (childrenByParent[code] || []).map(function (sub) {
            const sc = String(sub.node_code || '').toLowerCase();
            const subDocs = data.docIdx.byExact[sc] || [];
            return '<div style="margin-top:5px;padding:5px 8px;border-left:3px solid #94a3b8;background:#f8fafc;font-size:12px;">' +
              '<strong>' + U.escapeHtml(sub.node_code.toUpperCase()) + '</strong> — ' + U.escapeHtml(sub.judul_ringkas) +
              ' <span class="badge badge-rdows">' + subDocs.length + ' dok</span></div>';
          }).join('') : '';

          return [
            '<div style="padding:10px 12px;margin-bottom:8px;border:1px solid var(--border);border-radius:8px;background:#ffffff;">',
            '  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:6px;">',
            '    <div>',
            '      <span class="doc-number">' + U.escapeHtml(n.node_code.toUpperCase()) + '</span> ',
            '      <strong>' + U.escapeHtml(n.judul_ringkas) + '</strong>',
            (n.uraian_lengkap && n.uraian_lengkap !== n.judul_ringkas ? '<div class="form-hint" style="margin-top:3px;">' + U.escapeHtml(n.uraian_lengkap) + '</div>' : ''),
            '    </div>',
            '    <div style="display:flex;gap:4px;flex-wrap:wrap;">',
            (n.metode_rdows ? '<span class="badge badge-rdows">RDOWS: ' + U.escapeHtml(n.metode_rdows) + '</span>' : ''),
            '      <span class="badge ' + badgeCls + '">' + U.escapeHtml(ev.status_label) + '</span>',
            '    </div>',
            '  </div>',
            (n.klaster_rekomendasi ? '<div class="form-hint" style="margin-top:4px;">🏷️ Rekomendasi ' + U.escapeHtml(orgMeta.label1) + ': ' + U.escapeHtml(n.klaster_rekomendasi) + '</div>' : ''),
            '  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">' + docChips + '</div>',
            '  ' + subNodesHtml,
            '</div>'
          ].join('');
        }).join('');
      }

      const rendered = renderLevel('', 1);
      return rendered || '<div class="empty-state">Tidak ada Elemen Penilaian yang cocok dengan filter saat ini.</div>';
    }

    function bindTreeEvents(data, gapRows) {
      const searchEl = containerEl.querySelector('#akredSearchInput');
      if (searchEl) {
        let t = null;
        searchEl.addEventListener('input', function () {
          clearTimeout(t);
          t = setTimeout(function () {
            localState.search = searchEl.value;
            render();
            const restored = containerEl.querySelector('#akredSearchInput');
            if (restored) {
              restored.focus();
              restored.setSelectionRange(restored.value.length, restored.value.length);
            }
          }, 220);
        });
      }

      const babEl = containerEl.querySelector('#akredBabFilter');
      if (babEl) {
        babEl.addEventListener('change', function () {
          localState.selectedBab = babEl.value;
          if (localState.selectedBab !== 'ALL') localState.expanded[localState.selectedBab] = true;
          render();
        });
      }

      const stEl = containerEl.querySelector('#akredStatusFilter');
      if (stEl) {
        stEl.addEventListener('change', function () {
          localState.selectedStatus = stEl.value;
          render();
        });
      }

      const survBtn = containerEl.querySelector('#btnToggleSurveyor');
      if (survBtn) {
        survBtn.addEventListener('click', function () {
          localState.surveyorMode = !localState.surveyorMode;
          render();
        });
      }

      const expAll = containerEl.querySelector('#btnAkredExpandAll');
      if (expAll) {
        expAll.addEventListener('click', function () {
          nodes.forEach(function (n) {
            if (Number(n.level) < 4) localState.expanded[String(n.node_code).toLowerCase()] = true;
          });
          render();
        });
      }

      const colAll = containerEl.querySelector('#btnAkredCollapseAll');
      if (colAll) {
        colAll.addEventListener('click', function () {
          localState.expanded = {};
          render();
        });
      }

      const btnGapCsv = containerEl.querySelector('#btnExportGapCsv');
      if (btnGapCsv && JDIH.ExportDID) {
        btnGapCsv.addEventListener('click', function () {
          JDIH.ExportDID.exportGapAnalysisCsv(gapRows, stdMeta);
        });
      }

      const btnGapPrint = containerEl.querySelector('#btnPrintGapRtm');
      if (btnGapPrint && JDIH.ExportDID) {
        btnGapPrint.addEventListener('click', function () {
          const scopeLbl = localState.selectedBab === 'ALL' ? 'Seluruh Bab' : (babLabelMap[localState.selectedBab] || localState.selectedBab);
          JDIH.ExportDID.printGapAnalysis(gapRows, stdMeta, { scopeLabel: scopeLbl });
        });
      }

      containerEl.querySelectorAll('[data-toggle-node]').forEach(function (el) {
        el.addEventListener('click', function () {
          const code = el.dataset.toggleNode;
          localState.expanded[code] = !localState.expanded[code];
          render();
        });
      });

      containerEl.querySelectorAll('button[data-tree-view]').forEach(function (b) {
        b.addEventListener('click', function () {
          const doc = (docs || []).find(function (x) { return x.doc_id === b.dataset.treeView; });
          if (doc) JDIH.Viewer.open(doc, 'pdf_sah', 'view');
        });
      });

      containerEl.querySelectorAll('button[data-tree-detail]').forEach(function (b) {
        b.addEventListener('click', function () {
          JDIH.Catalog.openDetailModal(b.dataset.treeDetail, JDIH.State.activeYear);
        });
      });
    }

    render();
  }

  JDIH.AkreditasiTree = {
    splitCodes: splitCodes,
    searchInstrumentNodes: searchInstrumentNodes,
    renderDashboard: renderDashboard
  };
})(window);
