/**
 * ============================================================================
 * FILE: js/akreditasi-tree.js
 * Mesin Pohon Hirarki Akreditasi 5 Tingkat (Multi-Standar / Schema-Driven),
 * Natural Sorting (1.10 setelah 1.9, 3.8.1.a.10 setelah .9),
 * Radar Kelengkapan Berbasis RDOWS (R & D), Mode Surveior & Smart Code Picker
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  /**
   * Natural Sort agar 1.10 berada setelah 1.9 dan 3.8.1.a.10 setelah 3.8.1.a.9
   */
  function naturalCompare(a, b) {
    const pa = String(a || '').toLowerCase().split('.');
    const pb = String(b || '').toLowerCase().split('.');
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const sa = pa[i] || '';
      const sb = pb[i] || '';
      if (sa === sb) continue;
      const na = Number(sa);
      const nb = Number(sb);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return sa.localeCompare(sb);
    }
    return 0;
  }

  /**
   * Memecah kolom kode_akreditasi multi-tag (misal "5.1.1.a.1, 5.2.1.a") menjadi array bersih
   */
  function splitCodes(raw) {
    return String(raw || '')
      .split(/[,;\n]+/)
      .map(function (s) { return s.trim().toLowerCase(); })
      .filter(Boolean);
  }

  /**
   * Membangun Struktur Pohon Hirarki Dinamis + Menyisipkan Sub-Butir Level 5 Kustom dari Dokumen
   */
  function buildTreeData(standardBundle, docs, surveyorMode) {
    const stdMeta = (standardBundle && standardBundle.standard) || {
      standard_id: 'STD_KMK_165_2023',
      nama_standar: 'Standar Akreditasi',
      label_hirarki: ['Bab', 'Standar', 'Kriteria', 'Elemen Penilaian', 'Sub-Bukti']
    };
    const masterNodes = (standardBundle && standardBundle.nodes) || [];

    // 1. Petakan semua node master ke Map
    const nodeMap = {};
    masterNodes.forEach(function (n) {
      const code = String(n.node_code || '').trim().toLowerCase();
      nodeMap[code] = {
        node_code: code,
        parent_code: String(n.parent_code || '').trim().toLowerCase(),
        level: Number(n.level || 1),
        sort_order: Number(n.sort_order || 0),
        judul_ringkas: n.judul_ringkas,
        uraian_lengkap: n.uraian_lengkap,
        metode_rdows: n.metode_rdows,
        wajib_dokumen: Boolean(n.wajib_dokumen),
        butuh_regulasi_r: Boolean(n.butuh_regulasi_r),
        butuh_bukti_d: Boolean(n.butuh_bukti_d),
        klaster_rekomendasi: n.klaster_rekomendasi || '',
        is_custom_l5: false,
        docs: [],
        children: []
      };
    });

    // 2. Saring dokumen yang dipetakan ke akreditasi
    const akredDocs = (docs || []).filter(function (d) {
      if (String(d.is_akreditasi).toUpperCase() !== 'YA') return false;
      if (String(d.status_berkas).toUpperCase() === 'DIHAPUS') return false;
      if (surveyorMode) {
        // Mode Surveior: hanya dokumen AKTIF dan memiliki PDF Sah
        return String(d.status_berkas).toUpperCase() === 'AKTIF' && Boolean(d.has_pdf_sah);
      }
      return true;
    });

    const unmappedDocs = [];

    // 3. Tempelkan dokumen ke node tujuan (dan buat node Level 5 kustom secara otomatis jika belum ada di master)
    akredDocs.forEach(function (d) {
      const codes = splitCodes(d.kode_akreditasi);
      if (codes.length === 0) {
        unmappedDocs.push(d);
        return;
      }

      codes.forEach(function (code) {
        if (nodeMap[code]) {
          nodeMap[code].docs.push(d);
          return;
        }

        // Cek apakah kode merupakan sub-butir Level 5 kustom dari induk Level 4 yang valid (misal 5.2.1.a.1 -> induk 5.2.1.a)
        const parts = code.split('.');
        if (parts.length >= 2) {
          const parentCode = parts.slice(0, parts.length - 1).join('.');
          if (nodeMap[parentCode]) {
            const parent = nodeMap[parentCode];
            nodeMap[code] = {
              node_code: code,
              parent_code: parentCode,
              level: Math.min(5, parent.level + 1),
              sort_order: parent.sort_order + 1,
              judul_ringkas: 'Sub-Bukti ' + code.toUpperCase(),
              uraian_lengkap: 'Sub-butir bukti kustom di bawah ' + parentCode.toUpperCase(),
              metode_rdows: parent.metode_rdows,
              wajib_dokumen: parent.wajib_dokumen,
              butuh_regulasi_r: parent.butuh_regulasi_r,
              butuh_bukti_d: parent.butuh_bukti_d,
              klaster_rekomendasi: parent.klaster_rekomendasi,
              is_custom_l5: true,
              docs: [d],
              children: []
            };
            return;
          }
        }

        // Jika tidak cocok dengan node mana pun (misal salah ketik atau sisa standar lama)
        unmappedDocs.push(d);
      });
    });

    // 4. Rangkai relasi induk -> anak (roots = level 1)
    const roots = [];
    Object.keys(nodeMap).forEach(function (k) {
      const node = nodeMap[k];
      if (node.parent_code && nodeMap[node.parent_code]) {
        nodeMap[node.parent_code].children.push(node);
      } else {
        roots.push(node);
      }
    });

    // 5. Urutkan natural di setiap level & hitung agregasi kelengkapan RDOWS
    const summary = {
      total_ep: 0,
      ep_wajib_dok: 0,
      ep_non_dok: 0,
      ep_lengkap: 0,
      ep_parsial: 0,
      ep_kosong: 0,
      unmapped_count: unmappedDocs.length,
      missing_ep_codes: []
    };

    function finalizeNode(node) {
      node.children.sort(function (a, b) {
        if (a.sort_order !== b.sort_order && !a.is_custom_l5 && !b.is_custom_l5) {
          return a.sort_order - b.sort_order;
        }
        return naturalCompare(a.node_code, b.node_code);
      });

      // Kumpulkan seluruh dokumen aktif di node ini + anak-anaknya (termasuk Level 5)
      let subtreeDocs = node.docs.slice();
      node.children.forEach(function (ch) {
        finalizeNode(ch);
        subtreeDocs = subtreeDocs.concat(ch._subtreeDocs);
      });

      // Dedup dokumen per subtree berdasarkan doc_id
      const seen = {};
      node._subtreeDocs = subtreeDocs.filter(function (d) {
        if (seen[d.doc_id]) return false;
        seen[d.doc_id] = true;
        return true;
      });
      node.total_docs = node._subtreeDocs.length;

      // Evaluasi status kelengkapan khusus pada Level 4 (Elemen Penilaian)
      if (node.level === 4) {
        summary.total_ep++;
        if (!node.wajib_dokumen) {
          node.compliance = 'NON_DOK';
          summary.ep_non_dok++;
        } else {
          summary.ep_wajib_dok++;
          const activeDocs = node._subtreeDocs.filter(function (d) {
            return String(d.status_berkas).toUpperCase() === 'AKTIF';
          });
          let hasR = false;
          let hasD = false;
          activeDocs.forEach(function (d) {
            const jb = String(d.jenis_bukti_akreditasi || 'R').toUpperCase();
            if (jb.indexOf('R') !== -1) hasR = true;
            if (jb.indexOf('D') !== -1) hasD = true;
          });

          const okR = !node.butuh_regulasi_r || hasR;
          const okD = !node.butuh_bukti_d || hasD;

          if (okR && okD && activeDocs.length > 0) {
            node.compliance = 'LENGKAP';
            summary.ep_lengkap++;
          } else if (activeDocs.length > 0) {
            node.compliance = 'PARSIAL';
            node.missing_hint = (!okR ? 'Kurang Regulasi (R)' : '') + ((!okR && !okD) ? ' & ' : '') + (!okD ? 'Kurang Bukti (D)' : '');
            summary.ep_parsial++;
            summary.missing_ep_codes.push(node.node_code + ' (' + node.missing_hint + ')');
          } else {
            node.compliance = 'KOSONG';
            node.missing_hint = 'Belum ada dokumen aktif (' + node.metode_rdows + ')';
            summary.ep_kosong++;
            summary.missing_ep_codes.push(node.node_code + ' (Kosong)');
          }
        }
      }
    }

    roots.sort(function (a, b) { return naturalCompare(a.node_code, b.node_code); });
    roots.forEach(finalizeNode);

    summary.readiness_pct = summary.ep_wajib_dok > 0
      ? Math.round((summary.ep_lengkap / summary.ep_wajib_dok) * 100)
      : 0;

    return {
      standard: stdMeta,
      roots: roots,
      unmappedDocs: unmappedDocs,
      summary: summary
    };
  }

  /**
   * Merender Dashboard Pohon Hirarki Akreditasi 5 Tingkat ke dalam container HTML
   */
  function renderDashboard(containerEl, standardBundle, docs, options) {
    if (!containerEl) return null;
    const U = JDIH.Utils;
    const opts = Object.assign({
      surveyorMode: false,
      filterStatus: 'ALL', // 'ALL' | 'KOSONG' | 'PARSIAL' | 'LENGKAP'
      searchQuery: ''
    }, options || {});

    const tree = buildTreeData(standardBundle, docs, opts.surveyorMode);
    const s = tree.summary;
    const q = String(opts.searchQuery || '').toLowerCase().trim();

    function nodeMatchesFilter(node) {
      const selfTextMatch = !q || (
        node.node_code.indexOf(q) !== -1 ||
        node.judul_ringkas.toLowerCase().indexOf(q) !== -1 ||
        node.uraian_lengkap.toLowerCase().indexOf(q) !== -1 ||
        node.docs.some(function (d) {
          return (d.judul_dokumen + ' ' + d.nomor_dokumen).toLowerCase().indexOf(q) !== -1;
        })
      );

      if (node.level === 4) {
        const statusOk = opts.filterStatus === 'ALL' || node.compliance === opts.filterStatus;
        return statusOk && (selfTextMatch || node.children.some(nodeMatchesFilter));
      }
      if (node.level === 5) {
        return selfTextMatch;
      }
      return node.children.some(nodeMatchesFilter);
    }

    function renderDocItems(docList) {
      if (!docList || docList.length === 0) return '';
      return '<div class="tree-doc-list">' + docList.map(function (d) {
        const viewBtn = d.has_pdf_sah
          ? '<button type="button" class="btn btn-primary btn-xs" data-tree-act="view" data-doc="' + U.escapeHtml(d.doc_id) + '">👁️ Lihat</button>'
          : '';
        const printBtn = d.has_pdf_sah
          ? '<button type="button" class="btn btn-outline btn-xs" data-tree-act="print" data-doc="' + U.escapeHtml(d.doc_id) + '">🖨️ Cetak</button>'
          : '';
        return [
          '<div class="tree-doc-item">',
          '  <div>',
          '    <span class="doc-number">' + U.escapeHtml(d.nomor_dokumen || 'Tanpa No.') + '</span> ',
          '    <strong>' + U.escapeHtml(d.judul_dokumen) + '</strong> ',
          '    ' + U.statusBadgeHtml(d.status_berkas),
          (d.jenis_bukti_akreditasi ? ' <span class="badge badge-rdows">' + U.escapeHtml(d.jenis_bukti_akreditasi) + '</span>' : ''),
          '    <span class="form-hint"> (Rev. ' + U.escapeHtml(d.nomor_revisi) + ')</span>',
          '  </div>',
          '  <div style="display:flex;gap:5px;flex-wrap:wrap;">',
          '    ' + viewBtn + printBtn,
          '    <button type="button" class="btn btn-outline btn-xs" data-tree-act="detail" data-doc="' + U.escapeHtml(d.doc_id) + '">Detail</button>',
          '  </div>',
          '</div>'
        ].join('');
      }).join('') + '</div>';
    }

    function renderNodeHtml(node, forceExpand) {
      if ((q || opts.filterStatus !== 'ALL') && !nodeMatchesFilter(node)) return '';

      let compCls = '';
      let compBadge = '';
      if (node.level === 4) {
        if (node.compliance === 'LENGKAP') {
          compCls = ' tree-status-lengkap';
          compBadge = '<span class="badge badge-aktif">✅ Lengkap</span>';
        } else if (node.compliance === 'PARSIAL') {
          compCls = ' tree-status-parsial';
          compBadge = '<span class="badge badge-warning">⚠️ ' + U.escapeHtml(node.missing_hint || 'Parsial') + '</span>';
        } else if (node.compliance === 'KOSONG') {
          compCls = ' tree-status-kosong';
          compBadge = '<span class="badge badge-kadaluarsa">❌ Kosong</span>';
        } else {
          compBadge = '<span class="badge badge-inaktif">O/W/S (Non-Dok)</span>';
        }
      }

      const rdowsBadge = node.metode_rdows
        ? '<span class="badge badge-rdows">' + U.escapeHtml(node.metode_rdows) + '</span>'
        : '';
      const countBadge = '<span class="badge ' + (node.total_docs > 0 ? 'badge-draf' : 'badge-inaktif') + '">' + node.total_docs + ' berkas</span>';

      const childrenHtml = node.children.map(function (ch) {
        return renderNodeHtml(ch, forceExpand);
      }).join('');

      const hasBody = Boolean(childrenHtml || node.docs.length > 0 || (node.level === 4 && node.uraian_lengkap));
      const isOpen = forceExpand || node.level === 1 && Boolean(q || opts.filterStatus !== 'ALL');

      return [
        '<div class="tree-node tree-level-' + node.level + compCls + '">',
        '  <div class="tree-node-header" data-toggle-node="1">',
        '    <div style="flex:1;min-width:220px;">',
        '      <span style="margin-right:6px;">' + (hasBody ? (isOpen ? '▾' : '▸') : '•') + '</span>',
        '      <strong>' + U.escapeHtml(node.node_code.toUpperCase()) + '</strong> — ' + U.escapeHtml(node.judul_ringkas),
        '    </div>',
        '    <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">',
        '      ' + rdowsBadge + compBadge + countBadge,
        '    </div>',
        '  </div>',
        (hasBody ? [
          '  <div class="tree-children' + (isOpen ? '' : ' hidden') + '">',
          (node.level === 4 && node.uraian_lengkap ? '<div class="form-hint" style="margin-bottom:8px;color:var(--text-main);"><strong>Uraian EP:</strong> ' + U.escapeHtml(node.uraian_lengkap) + '</div>' : ''),
          '    ' + renderDocItems(node.docs),
          '    ' + childrenHtml,
          '  </div>'
        ].join('') : ''),
        '</div>'
      ].join('');
    }

    const forceExpand = Boolean(q || opts.filterStatus !== 'ALL');
    const nodesMarkup = tree.roots.map(function (r) { return renderNodeHtml(r, forceExpand); }).join('');

    const unmappedAlert = (!opts.surveyorMode && tree.unmappedDocs.length > 0)
      ? '<div class="detect-status detect-warn" style="margin-bottom:12px;">⚠️ Terdapat <strong>' + tree.unmappedDocs.length + ' dokumen akreditasi</strong> yang belum terpetakan ke kode instrumen standar tahun ini (' + U.escapeHtml(tree.standard.standard_id) + '). Admin dapat memetakannya di tab Pemetaan Ulang.</div>'
      : '';

    containerEl.innerHTML = [
      '<div class="card" style="margin-bottom:14px;">',
      '  <div class="card-header">',
      '    <div>',
      '      <h3 class="card-title">🏅 Pemetaan Hirarki Akreditasi: ' + U.escapeHtml(tree.standard.nama_standar) + '</h3>',
      '      <div class="form-hint">' + U.escapeHtml(tree.standard.dasar_hukum || tree.standard.standard_id) + ' • Mendukung hirarki hingga 5 tingkat (misal 5.2.1.a.1)</div>',
      '    </div>',
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">',
      '      <label style="display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:12.5px;cursor:pointer;background:#e6f2f5;padding:6px 10px;border-radius:6px;color:var(--primary);">',
      '        <input type="checkbox" id="chkSurveyorMode"' + (opts.surveyorMode ? ' checked' : '') + '> 🎯 Mode Telusur Surveior (Hanya Aktif & Sah)',
      '      </label>',
      '      <button type="button" class="btn btn-outline btn-sm" id="btnTreeExpandAll">Buka Semua</button>',
      '      <button type="button" class="btn btn-outline btn-sm" id="btnTreeCollapseAll">Tutup Semua</button>',
      '    </div>',
      '  </div>',
      '  <div class="card-body">',
      '    <div class="akred-summary-grid">',
      '      <div class="akred-stat"><div class="akred-stat-val">' + s.readiness_pct + '%</div><div class="akred-stat-lbl">Kesiapan Dokumen EP Wajib (R/D)</div></div>',
      '      <div class="akred-stat"><div class="akred-stat-val" style="color:var(--success);">' + s.ep_lengkap + '</div><div class="akred-stat-lbl">EP Lengkap (Hijau)</div></div>',
      '      <div class="akred-stat"><div class="akred-stat-val" style="color:var(--warning);">' + s.ep_parsial + '</div><div class="akred-stat-lbl">EP Parsial / Kurang R atau D</div></div>',
      '      <div class="akred-stat"><div class="akred-stat-val" style="color:var(--danger);">' + s.ep_kosong + '</div><div class="akred-stat-lbl">EP Belum Ada Dokumen</div></div>',
      '      <div class="akred-stat"><div class="akred-stat-val" style="color:var(--neutral);">' + s.ep_non_dok + '</div><div class="akred-stat-lbl">EP Murni O/W/S (Non-Dok)</div></div>',
      '    </div>',
      '    <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;margin-bottom:12px;">',
      '      <input type="text" id="akredTreeSearch" class="input" placeholder="Cari kode EP (misal 5.2.1.a, 3.8.1.a.1) atau kata kunci uraian / judul dokumen..." value="' + U.escapeHtml(opts.searchQuery) + '">',
      '      <select id="akredTreeStatusFilter" class="select">',
      '        <option value="ALL"' + (opts.filterStatus === 'ALL' ? ' selected' : '') + '>Tampilkan Semua Status EP</option>',
      '        <option value="KOSONG"' + (opts.filterStatus === 'KOSONG' ? ' selected' : '') + '>Hanya EP Kosong (Merah)</option>',
      '        <option value="PARSIAL"' + (opts.filterStatus === 'PARSIAL' ? ' selected' : '') + '>Hanya EP Parsial (Kuning)</option>',
      '        <option value="LENGKAP"' + (opts.filterStatus === 'LENGKAP' ? ' selected' : '') + '>Hanya EP Lengkap (Hijau)</option>',
      '      </select>',
      '    </div>',
      '    ' + unmappedAlert,
      '    <div id="akredTreeBody">' + (nodesMarkup || '<div class="empty-state">Tidak ada instrumen yang cocok dengan filter tersebut.</div>') + '</div>',
      '  </div>',
      '</div>'
    ].join('');

    // Event toggle buka/tutup accordion
    containerEl.querySelectorAll('[data-toggle-node="1"]').forEach(function (hdr) {
      hdr.addEventListener('click', function () {
        const body = hdr.nextElementSibling;
        if (!body || !body.classList.contains('tree-children')) return;
        const hidden = body.classList.toggle('hidden');
        const arrow = hdr.querySelector('span');
        if (arrow) arrow.textContent = hidden ? '▸' : '▾';
      });
    });

    // Event aksi dokumen di dalam pohon
    containerEl.querySelectorAll('button[data-tree-act]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const act = btn.dataset.treeAct;
        const docId = btn.dataset.doc;
        const doc = (docs || []).find(function (x) { return x.doc_id === docId; });
        if (!doc) return;
        if (act === 'view') JDIH.Viewer.open(doc, 'pdf_sah', 'view');
        else if (act === 'print') JDIH.Viewer.open(doc, 'pdf_sah', 'print');
        else if (act === 'detail') JDIH.Catalog.openDetailModal(docId, JDIH.State.activeYear);
      });
    });

    // Event kontrol toolbar pohon
    const reRender = function (nextOpts) {
      renderDashboard(containerEl, standardBundle, docs, Object.assign({}, opts, nextOpts));
    };

    const chkSurv = containerEl.querySelector('#chkSurveyorMode');
    if (chkSurv) chkSurv.addEventListener('change', function () { reRender({ surveyorMode: chkSurv.checked }); });

    const selFilter = containerEl.querySelector('#akredTreeStatusFilter');
    if (selFilter) selFilter.addEventListener('change', function () { reRender({ filterStatus: selFilter.value }); });

    const inpSearch = containerEl.querySelector('#akredTreeSearch');
    if (inpSearch) {
      let t = null;
      inpSearch.addEventListener('input', function () {
        clearTimeout(t);
        t = setTimeout(function () {
          reRender({ searchQuery: inpSearch.value });
          const fresh = containerEl.querySelector('#akredTreeSearch');
          if (fresh) { fresh.focus(); fresh.setSelectionRange(fresh.value.length, fresh.value.length); }
        }, 220);
      });
    }

    const expBtn = containerEl.querySelector('#btnTreeExpandAll');
    if (expBtn) expBtn.addEventListener('click', function () {
      containerEl.querySelectorAll('.tree-children').forEach(function (el) { el.classList.remove('hidden'); });
    });

    const colBtn = containerEl.querySelector('#btnTreeCollapseAll');
    if (colBtn) colBtn.addEventListener('click', function () {
      containerEl.querySelectorAll('.tree-children').forEach(function (el) { el.classList.add('hidden'); });
    });

    return tree;
  }

  /**
   * Smart Code Picker untuk Form Admin (pencarian cepat kode EP 4-5 digit & multi-tag)
   */
  function searchInstrumentNodes(standardBundle, keyword, maxResults) {
    const nodes = (standardBundle && standardBundle.nodes) || [];
    const q = String(keyword || '').toLowerCase().trim();
    const limit = maxResults || 20;

    return nodes.filter(function (n) {
      if (n.level < 4) return false; // Fokus pada EP (Level 4) dan Sub-Butir (Level 5)
      if (!q) return true;
      return n.node_code.toLowerCase().indexOf(q) !== -1 ||
             n.judul_ringkas.toLowerCase().indexOf(q) !== -1 ||
             n.uraian_lengkap.toLowerCase().indexOf(q) !== -1;
    }).slice(0, limit);
  }

  /**
   * Ringkasan singkat EP kosong/parsial untuk konteks AI Assistant Read-Only
   */
  function buildCompactSummaryForAI(standardBundle, docs) {
    const tree = buildTreeData(standardBundle, docs, false);
    const s = tree.summary;
    const sampleMissing = s.missing_ep_codes.slice(0, 25).join(', ');
    return [
      'Standar: ' + tree.standard.nama_standar + ' (' + tree.standard.standard_id + ')',
      'Kesiapan EP Wajib Dokumen: ' + s.readiness_pct + '% (' + s.ep_lengkap + ' lengkap, ' + s.ep_parsial + ' parsial, ' + s.ep_kosong + ' kosong dari ' + s.ep_wajib_dok + ' EP wajib R/D).',
      sampleMissing ? 'Contoh EP belum lengkap/kosong: ' + sampleMissing : 'Seluruh EP wajib telah terisi.'
    ].join('\n');
  }

  JDIH.AkreditasiTree = {
    naturalCompare: naturalCompare,
    splitCodes: splitCodes,
    buildTreeData: buildTreeData,
    renderDashboard: renderDashboard,
    searchInstrumentNodes: searchInstrumentNodes,
    buildCompactSummaryForAI: buildCompactSummaryForAI
  };
})(window);
