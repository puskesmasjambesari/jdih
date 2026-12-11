/**
 * ============================================================================
 * FILE: js/admin-control.js (Versi Utuh v3.1 + Embedded AI Picker di Modal)
 * 1. Log Evaluasi / Tinjauan Berkala Dokumen (EP 1.2.2) + AI Pencari File
 * 2. Pelacakan Distribusi & Penarikan Salinan Fisik Ruangan + AI Pencari File
 * 3. Buku Register Pengendalian Dokumen (Nomor Bawaan + Fallback Jika Kosong)
 * 4. Paket Ekspor "Meja Surveior" Google Drive Terstruktur per Bab / EP
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  const state = {
    activeSubTab: 'reviews', // 'reviews' | 'physical' | 'register'
    reloadGlobalCb: null,
    reviews: [],
    distributions: [],
    distStats: { beredar: 0, perlu_ditarik: 0, sudah_ditarik: 0, dimusnahkan: 0 },
    registerEntries: [],
    selectedDistIds: new Set()
  };

  function setReloadCallback(cb) {
    state.reloadGlobalCb = cb;
  }

  function isYearLocked() {
    const entry = (JDIH.State.years || []).find(function (y) {
      return Number(y.tahun) === Number(JDIH.State.activeYear);
    });
    return Boolean(entry && entry.status_tahun === 'ARSIP_TERKUNCI');
  }

  /**
   * ==========================================================================
   * HELPER AI PENCARI DOKUMEN TERPADU DI DALAM MODAL (TINJAUAN & DISTRIBUSI)
   * ==========================================================================
   */
  function rankCandidatesForModal(docs, query, contextType, limit) {
    const q = String(query || '').toLowerCase().trim();
    const tokens = q.split(/[\s,.;:!?()\/\-]+/).filter(function (w) { return w.length >= 2; });

    const askExpiring = /(kadaluarsa|kedaluwarsa|habis|expired|tinjau|perbarui|mendekati)/.test(q);
    const askNoExp = /(tanpa|belum ada|kosong).*(kadaluarsa|berlaku|tanggal)/.test(q);
    const askWajib = /(wajib baca|sosialisasi|konfirmasi)/.test(q);
    const askAkred = /(akreditasi|ep|bab|standar|surveior)/.test(q);
    const askSop = /\bsop\b/.test(q);

    const scored = (docs || []).map(function (d) {
      const hay = [
        d.nomor_dokumen, d.judul_dokumen, d.jenis_dokumen,
        d.klaster, d.sub_unit_program, d.kode_akreditasi,
        d.status_berkas, d.klasifikasi_keamanan, d.ringkasan_isi
      ].join(' ').toLowerCase();

      let score = 0;
      tokens.forEach(function (t) {
        if (hay.indexOf(t) !== -1) score += 3;
        if (String(d.judul_dokumen || '').toLowerCase().indexOf(t) !== -1) score += 5;
        if (String(d.nomor_dokumen || '').toLowerCase().indexOf(t) !== -1) score += 5;
        if (String(d.sub_unit_program || '').toLowerCase().indexOf(t) !== -1) score += 4;
        if (String(d.kode_akreditasi || '').toLowerCase().indexOf(t) !== -1) score += 6;
      });

      if (askExpiring && (d.expiring_soon || d.status_berkas === 'KADALUARSA')) score += 12;
      if (askNoExp && !String(d.tanggal_kadaluarsa || '').trim()) score += 12;
      if (askWajib && String(d.wajib_konfirmasi_baca).toUpperCase() === 'YA') score += 10;
      if (askAkred && String(d.is_akreditasi).toUpperCase() === 'YA') score += 8;
      if (askSop && String(d.jenis_dokumen || '').toLowerCase().indexOf('sop') !== -1) score += 6;

      if (contextType === 'review') {
        if (d.expiring_soon) score += 3;
        if (d.status_berkas === 'KADALUARSA') score += 2;
      } else if (contextType === 'distribution') {
        if (d.status_berkas === 'AKTIF') score += 3;
        if (String(d.jenis_dokumen || '').toLowerCase().indexOf('sop') !== -1) score += 1;
      }

      return { score: score, doc: d };
    });

    scored.sort(function (a, b) { return b.score - a.score; });

    return scored.slice(0, limit || 45).map(function (s) {
      const d = s.doc;
      return {
        _score: s.score,
        doc_id: d.doc_id,
        nomor_dokumen: d.nomor_dokumen,
        judul_dokumen: d.judul_dokumen,
        jenis_dokumen: d.jenis_dokumen,
        nomor_revisi: d.nomor_revisi,
        klaster: d.klaster,
        sub_unit_program: d.sub_unit_program || '',
        klasifikasi: d.klasifikasi_keamanan,
        status: d.status_berkas,
        tanggal_kadaluarsa: d.tanggal_kadaluarsa,
        expiring_soon: Boolean(d.expiring_soon),
        days_to_expiry: d.days_to_expiry,
        kode_akreditasi: d.kode_akreditasi,
        jenis_bukti: d.jenis_bukti_akreditasi
      };
    });
  }

  function flashDropdownSelected(selectEl) {
    if (!selectEl) return;
    const origBg = selectEl.style.backgroundColor;
    const origBorder = selectEl.style.borderColor;
    selectEl.style.transition = 'background-color 0.25s ease, border-color 0.25s ease';
    selectEl.style.backgroundColor = '#dcfce7';
    selectEl.style.borderColor = '#16a34a';
    setTimeout(function () {
      selectEl.style.backgroundColor = origBg;
      selectEl.style.borderColor = origBorder;
    }, 1200);
  }

  /**
   * Memasang panel Asisten AI Pencari Dokumen tepat di atas dropdown pilihan dokumen modal
   */
  function mountModalAiDocPicker(containerEl, docs, contextType, selectEl, onPickedCallback) {
    if (!containerEl || !selectEl) return;
    const U = JDIH.Utils;
    const isReview = contextType === 'review';

    const titleText = isReview
      ? '✨ Asisten AI Pencari Dokumen untuk Ditinjau'
      : '✨ Asisten AI Pencari Dokumen untuk Didistribusikan';
    const placeholderText = isReview
      ? 'Tanya AI: misal "SOP yang mendekati kadaluarsa" atau "Pedoman PPI"...'
      : 'Tanya AI: misal "SOP UGD dan Farmasi" atau "SK Tim Mutu aktif"...';

    const quickChips = isReview
      ? [
          'Dokumen mendekati kadaluarsa atau sudah kadaluarsa',
          'SOP aktif yang belum memiliki tanggal kadaluarsa',
          'Dokumen akreditasi aktif yang perlu tinjauan berkala'
        ]
      : [
          'SOP pelayanan klinis aktif untuk UGD, Poli, Farmasi, atau Lab',
          'Dokumen wajib baca aktif untuk distribusi ruangan',
          'Pedoman atau Panduan akreditasi aktif terbaru'
        ];

    containerEl.innerHTML = [
      '<div style="padding:10px 12px;border-radius:8px;background:linear-gradient(135deg,#f0f9ff 0%,#ecfeff 100%);border:1px solid #7dd3fc;margin-bottom:12px;">',
      '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">',
      '    <strong style="font-size:13px;color:var(--primary);">' + titleText + '</strong>',
      '    <span class="form-hint" style="margin:0;">Klik hasil AI untuk otomatis memilihnya di dropdown</span>',
      '  </div>',
      '  <div style="display:flex;gap:6px;">',
      '    <input type="text" class="input modal-ai-input" placeholder="' + U.escapeHtml(placeholderText) + '" autocomplete="off">',
      '    <button type="button" class="btn btn-primary btn-sm modal-ai-btn" style="white-space:nowrap;">✨ Cari AI</button>',
      '  </div>',
      '  <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:7px;">',
      quickChips.map(function (c) {
        return '<button type="button" class="btn btn-outline btn-xs modal-ai-chip" style="background:#ffffff;">' + U.escapeHtml(c) + '</button>';
      }).join(''),
      '  </div>',
      '  <div class="modal-ai-output hidden" style="margin-top:9px;"></div>',
      '</div>'
    ].join('');

    const inpEl = containerEl.querySelector('.modal-ai-input');
    const btnEl = containerEl.querySelector('.modal-ai-btn');
    const outEl = containerEl.querySelector('.modal-ai-output');
    let lastRecDocs = [];
    let lastAnswer = '';
    let lastProvider = '';

    function syncSelectedHighlights() {
      const curId = selectEl.value;
      outEl.querySelectorAll('button[data-ai-pick]').forEach(function (b) {
        const isPicked = b.dataset.aiPick === curId;
        b.textContent = isPicked ? '✓ Terpilih di Dropdown' : '✅ Pilih ke Dropdown';
        b.classList.toggle('btn-success', isPicked);
        b.classList.toggle('btn-primary', !isPicked);
      });
    }

    function renderResults() {
      const curId = selectEl.value;
      const provBadge = lastProvider && lastProvider !== 'client_fallback'
        ? '<span class="badge badge-draf" style="margin-left:6px;">AI: ' + U.escapeHtml(lastProvider) + '</span>'
        : '<span class="badge badge-rdows" style="margin-left:6px;">Pencarian Cerdas Lokal</span>';

      const itemsHtml = lastRecDocs.length > 0
        ? '<div style="display:flex;flex-direction:column;gap:6px;margin-top:7px;max-height:210px;overflow-y:auto;">' +
          lastRecDocs.map(function (d) {
            const isPicked = d.doc_id === curId;
            const expInfo = d.expiring_soon
              ? ' <span class="badge badge-warning">⏳ ' + d.days_to_expiry + 'h</span>'
              : (d.tanggal_kadaluarsa ? ' • Exp: ' + U.formatDateID(d.tanggal_kadaluarsa) : ' • Exp: -');
            return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 9px;border-radius:6px;background:#ffffff;border:1px solid ' + (isPicked ? '#16a34a' : '#cbd5e1') + ';">' +
              '<div style="min-width:0;">' +
              '  <div style="font-size:12.5px;font-weight:700;color:var(--primary);line-height:1.3;">' + U.escapeHtml(d.judul_dokumen) + '</div>' +
              '  <div class="form-hint" style="margin-top:2px;"><code>' + U.escapeHtml(d.nomor_dokumen || 'Tanpa No.') + '</code> • Rev.' + U.escapeHtml(d.nomor_revisi || '00') + ' • ' + U.escapeHtml(d.klaster || '-') +
              (d.sub_unit_program ? ' › ' + U.escapeHtml(d.sub_unit_program) : '') + expInfo + '</div>' +
              '</div>' +
              '<button type="button" class="btn ' + (isPicked ? 'btn-success' : 'btn-primary') + ' btn-xs" style="white-space:nowrap;" data-ai-pick="' + U.escapeHtml(d.doc_id) + '">' +
              (isPicked ? '✓ Terpilih di Dropdown' : '✅ Pilih ke Dropdown') +
              '</button>' +
              '</div>';
          }).join('') + '</div>'
        : '<div class="form-hint" style="margin-top:6px;">Tidak ditemukan dokumen yang cocok. Coba kata kunci lain atau pilih manual dari dropdown di bawah.</div>';

      outEl.innerHTML = '<div style="font-size:12.5px;color:var(--text-main);line-height:1.45;">' +
        U.escapeHtml(lastAnswer).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>') +
        provBadge + '</div>' + itemsHtml;
      outEl.classList.remove('hidden');

      outEl.querySelectorAll('button[data-ai-pick]').forEach(function (b) {
        b.addEventListener('click', function () {
          const pickedId = b.dataset.aiPick;
          const pickedDoc = (docs || []).find(function (x) { return x.doc_id === pickedId; });
          if (!pickedDoc) return;

          selectEl.value = pickedId;
          flashDropdownSelected(selectEl);
          syncSelectedHighlights();
          U.showToast('Dokumen "' + pickedDoc.judul_dokumen + '" dipilih pada dropdown.', 'success');

          if (typeof onPickedCallback === 'function') {
            onPickedCallback(pickedDoc);
          } else {
            selectEl.dispatchEvent(new Event('change'));
          }
        });
      });
    }

    async function runAiSearch(customQuery) {
      const q = String(customQuery !== undefined ? customQuery : inpEl.value).trim();
      if (!q) {
        U.showToast('Ketik kata kunci atau kriteria dokumen yang ingin dicari AI.', 'warning');
        inpEl.focus();
        return;
      }

      inpEl.value = q;
      btnEl.disabled = true;
      btnEl.textContent = '⏳ Mencari...';
      outEl.innerHTML = '<div class="form-hint">⏳ AI sedang menganalisis daftar dokumen tahun ' + JDIH.State.activeYear + '...</div>';
      outEl.classList.remove('hidden');

      try {
        const tahun = JDIH.State.activeYear || new Date().getFullYear();
        const user = JDIH.Auth.getUser();
        const activeEntry = (JDIH.State.years || []).find(function (y) { return Number(y.tahun) === Number(tahun); });
        const stdId = (activeEntry && activeEntry.standard_id) || 'STD_KMK_165_2023';

        const ranked = rankCandidatesForModal(docs, q, contextType, 45);
        const candidatesPayload = ranked.map(function (c) {
          const copy = Object.assign({}, c);
          delete copy._score;
          return copy;
        });

        const purposePrefix = isReview
          ? '[Konteks: Admin memilih dokumen untuk Catatan Evaluasi/Tinjauan Berkala EP 1.2.2] '
          : '[Konteks: Admin memilih dokumen untuk Distribusi Salinan Cetak Fisik ke Ruangan Pelayanan] ';

        let workerRes = null;
        try {
          workerRes = await JDIH.API.callAIWorker({
            query: purposePrefix + q,
            tahun: tahun,
            standard_id: stdId,
            role: user ? user.role : 'ADMIN',
            candidates: candidatesPayload
          });
        } catch (aiErr) {
          workerRes = { ok: true, provider: 'client_fallback', data: null };
        }

        const aiData = workerRes && workerRes.data ? workerRes.data : null;
        lastProvider = (workerRes && workerRes.provider) || 'client_fallback';

        let recDocs = [];
        if (aiData && Array.isArray(aiData.recommended_doc_ids) && aiData.recommended_doc_ids.length > 0) {
          recDocs = aiData.recommended_doc_ids
            .map(function (id) { return docs.find(function (d) { return d.doc_id === id; }); })
            .filter(Boolean);
        }

        // Fallback aman ke peringkat lokal jika AI tidak mengembalikan ID spesifik atau mode offline
        if (recDocs.length === 0) {
          const localHits = ranked.filter(function (c) { return c._score > 0; }).slice(0, 8);
          recDocs = (localHits.length > 0 ? localHits : ranked.slice(0, 6))
            .map(function (c) { return docs.find(function (d) { return d.doc_id === c.doc_id; }); })
            .filter(Boolean);
        }

        lastRecDocs = recDocs.slice(0, 8);
        lastAnswer = (aiData && aiData.answer)
          ? aiData.answer
          : ('Ditemukan ' + lastRecDocs.length + ' kandidat dokumen paling sesuai untuk "' + q + '". Pilih salah satu tombol di bawah untuk menetapkan ke dropdown.');

        renderResults();
      } finally {
        btnEl.disabled = false;
        btnEl.textContent = '✨ Cari AI';
      }
    }

    btnEl.addEventListener('click', function () { runAiSearch(); });
    inpEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        runAiSearch();
      }
    });

    containerEl.querySelectorAll('.modal-ai-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        runAiSearch(chip.textContent);
      });
    });

    selectEl.addEventListener('change', syncSelectedHighlights);
  }

  /**
   * ==========================================================================
   * HUB TAB: KENDALI & REGISTER (3 SUB-TAB)
   * ==========================================================================
   */
  async function loadControlHub(subTab) {
    if (subTab) state.activeSubTab = subTab;
    const box = document.getElementById('adminControlContainer');
    if (!box) return;

    box.innerHTML = [
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'reviews' ? 'btn-primary' : 'btn-outline') + '" data-ctrl-sub="reviews">📅 1. Tinjauan Berkala (EP 1.2.2)</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'physical' ? 'btn-primary' : 'btn-outline') + '" data-ctrl-sub="physical">📍 2. Distribusi &amp; Penarikan Fisik Ruangan</button>',
      '  <button type="button" class="btn btn-sm ' + (state.activeSubTab === 'register' ? 'btn-primary' : 'btn-outline') + '" data-ctrl-sub="register">📖 3. Buku Register Dokumen</button>',
      '</div>',
      '<div id="adminControlSubBody"></div>'
    ].join('');

    box.querySelectorAll('button[data-ctrl-sub]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        loadControlHub(btn.dataset.ctrlSub);
      });
    });

    const subBody = box.querySelector('#adminControlSubBody');
    if (state.activeSubTab === 'reviews') await renderReviewsSubTab(subBody);
    else if (state.activeSubTab === 'physical') await renderPhysicalSubTab(subBody);
    else await renderRegisterSubTab(subBody);
  }

  /**
   * ==========================================================================
   * 1. LOG EVALUASI / TINJAUAN BERKALA DOKUMEN (EP 1.2.2)
   * ==========================================================================
   */
  async function renderReviewsSubTab(container) {
    const U = JDIH.Utils;
    const orgMeta = JDIH.API.getOrgMeta();
    const locked = isYearLocked();
    container.innerHTML = '<div class="empty-state">⏳ Memuat Log Evaluasi / Tinjauan Berkala tahun ' + JDIH.State.activeYear + '...</div>';

    try {
      const res = await JDIH.API.call('list_reviews', {});
      state.reviews = res.reviews || [];

      let cTetap = 0, cRevisi = 0, cTarik = 0;
      state.reviews.forEach(function (r) {
        const h = String(r.hasil_tinjauan || '').toUpperCase();
        if (h === 'TETAP_BERLAKU') cTetap++;
        else if (h === 'PERLU_REVISI') cRevisi++;
        else if (h === 'DITARIK_INAKTIF') cTarik++;
      });

      container.innerHTML = [
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + state.reviews.length + '</div><div class="stat-lbl">Total Catatan Tinjauan</div></div>',
        '  <div class="stat-card stat-green"><div class="stat-num">' + cTetap + '</div><div class="stat-lbl">Tetap Berlaku (Diperpanjang)</div></div>',
        '  <div class="stat-card stat-amber"><div class="stat-num">' + cRevisi + '</div><div class="stat-lbl">Dijadwalkan Revisi</div></div>',
        '  <div class="stat-card stat-red"><div class="stat-num">' + cTarik + '</div><div class="stat-lbl">Ditarik / Inaktif</div></div>',
        '</div>',
        '<div class="card">',
        '  <div class="card-header">',
        '    <div>',
        '      <h4 class="card-title">📅 Log Evaluasi / Tinjauan Berkala Dokumen (Bukti Akreditasi EP 1.2.2)</h4>',
        '      <div class="form-hint">Catat hasil evaluasi berkala dokumen yang tetap berlaku tanpa revisi, perlu revisi, atau ditarik dari layanan.</div>',
        '    </div>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        (!locked ? '<button type="button" class="btn btn-primary btn-sm" id="btnAddReviewFromTab">➕ Catat Tinjauan Berkala</button>' : ''),
        '      <button type="button" class="btn btn-accent btn-sm" id="btnExportReviewsCsv">📊 Ekspor CSV</button>',
        '      <button type="button" class="btn btn-outline btn-sm" id="btnPrintReviews">🖨️ Cetak Rekap (A4)</button>',
        '    </div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:12px;">',
        '      <input type="text" id="revSearchInp" class="input" placeholder="Cari nomor, judul, peninjau...">',
        '      <select id="revHasilFilter" class="select">',
        '        <option value="ALL">Semua Hasil Evaluasi</option>',
        '        <option value="TETAP_BERLAKU">Tetap Berlaku</option>',
        '        <option value="PERLU_REVISI">Perlu Revisi</option>',
        '        <option value="DITARIK_INAKTIF">Ditarik / Inaktif</option>',
        '      </select>',
        '    </div>',
        '    <div class="table-wrap">',
        '      <table class="data-table">',
        '        <thead><tr><th>Tgl Tinjau</th><th>Nomor &amp; Judul Dokumen</th><th>' + U.escapeHtml(orgMeta.label1) + '</th><th>Hasil Evaluasi</th><th>Masa Berlaku</th><th>Tindak Lanjut &amp; Catatan</th><th>Peninjau</th></tr></thead>',
        '        <tbody id="reviewsTbody"></tbody>',
        '      </table>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');

      function paintReviewsTable() {
        const q = (container.querySelector('#revSearchInp')?.value || '').trim().toLowerCase();
        const hf = container.querySelector('#revHasilFilter')?.value || 'ALL';
        const filtered = state.reviews.filter(function (r) {
          if (hf !== 'ALL' && String(r.hasil_tinjauan).toUpperCase() !== hf) return false;
          if (q) {
            const hay = [r.nomor_dokumen, r.judul_dokumen, r.klaster, r.peninjau_nama, r.catatan, r.tindak_lanjut].join(' ').toLowerCase();
            if (hay.indexOf(q) === -1) return false;
          }
          return true;
        });

        const tbody = container.querySelector('#reviewsTbody');
        if (filtered.length === 0) {
          tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:22px;color:var(--text-muted);">Belum ada catatan tinjauan berkala sesuai filter.</td></tr>';
          return;
        }

        tbody.innerHTML = filtered.map(function (r) {
          const h = String(r.hasil_tinjauan || '').toUpperCase();
          const bCls = h === 'TETAP_BERLAKU' ? 'badge-aktif' : (h === 'PERLU_REVISI' ? 'badge-warning' : 'badge-kadaluarsa');
          return '<tr>' +
            '<td><strong>' + U.formatDateID(r.tanggal_tinjau) + '</strong></td>' +
            '<td><span class="doc-number">' + U.escapeHtml(r.nomor_dokumen || '-') + '</span> <span class="badge badge-rdows">Rev.' + U.escapeHtml(r.nomor_revisi || '00') + '</span>' +
            '<div style="font-weight:700;margin-top:2px;">' + U.escapeHtml(r.judul_dokumen) + '</div></td>' +
            '<td>' + U.escapeHtml(r.klaster || '-') + (r.sub_unit_program ? '<div class="form-hint">' + U.escapeHtml(r.sub_unit_program) + '</div>' : '') + '</td>' +
            '<td><span class="badge ' + bCls + '">' + U.escapeHtml(h.replace(/_/g, ' ')) + '</span></td>' +
            '<td><div class="form-hint">' + U.formatDateID(r.masa_berlaku_lama) + ' →</div><strong>' + U.formatDateID(r.masa_berlaku_baru) + '</strong></td>' +
            '<td>' + U.escapeHtml(r.tindak_lanjut || '-') + (r.catatan ? '<div class="form-hint">' + U.escapeHtml(r.catatan) + '</div>' : '') + '</td>' +
            '<td>' + U.escapeHtml(r.peninjau_nama || '-') + '</td>' +
            '</tr>';
        }).join('');
      }

      paintReviewsTable();
      container.querySelector('#revSearchInp').addEventListener('input', paintReviewsTable);
      container.querySelector('#revHasilFilter').addEventListener('change', paintReviewsTable);

      const addBtn = container.querySelector('#btnAddReviewFromTab');
      if (addBtn) addBtn.addEventListener('click', function () { openReviewModal(null); });
      container.querySelector('#btnExportReviewsCsv').addEventListener('click', function () {
        JDIH.ExportDID.exportReviewsCsv(state.reviews);
      });
      container.querySelector('#btnPrintReviews').addEventListener('click', function () {
        JDIH.ExportDID.printReviewsReport(state.reviews);
      });
    } catch (err) {
      container.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * Modal Catat Tinjauan Berkala (dilengkapi Asisten AI Pencari File saat memilih dokumen)
   */
  function openReviewModal(doc) {
    const U = JDIH.Utils;
    if (isYearLocked()) {
      U.showToast('Tahun ini berstatus ARSIP TERKUNCI.', 'warning');
      return;
    }

    const activeDocs = (JDIH.State.documents || []).filter(function (d) {
      return String(d.status_berkas).toUpperCase() !== 'DIHAPUS';
    });
    if (!doc && activeDocs.length === 0) {
      U.showToast('Belum ada dokumen pada tahun ini untuk ditinjau.', 'warning');
      return;
    }

    const user = JDIH.Auth.getUser();
    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultNextYear = (function () {
      const dt = new Date();
      dt.setFullYear(dt.getFullYear() + 3);
      return dt.toISOString().slice(0, 10);
    })();

    let modal = document.getElementById('adminReviewModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminReviewModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const docPickerHtml = doc
      ? '<div style="margin-bottom:10px;padding:10px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);">' +
        '<span class="doc-number">' + U.escapeHtml(doc.nomor_dokumen || 'Tanpa No.') + '</span> <span class="badge badge-rdows">Rev.' + U.escapeHtml(doc.nomor_revisi || '00') + '</span>' +
        '<div style="font-weight:700;margin-top:4px;">' + U.escapeHtml(doc.judul_dokumen) + '</div>' +
        '<div class="form-hint">Masa berlaku saat ini: <strong>' + U.formatDateID(doc.tanggal_kadaluarsa) + '</strong></div>' +
        '<input type="hidden" id="rvDocId" value="' + U.escapeHtml(doc.doc_id) + '">' +
        '</div>'
      : '<div id="rvAiPickerMount"></div>' +
        '<div class="form-group">' +
        '  <label class="form-label" for="rvDocId">Dokumen Terpilih untuk Ditinjau *</label>' +
        '  <select id="rvDocId" class="select" required>' +
        activeDocs.map(function (d) {
          return '<option value="' + U.escapeHtml(d.doc_id) + '">' +
            U.escapeHtml((d.nomor_dokumen || 'Tanpa No.') + ' — ' + d.judul_dokumen + ' (Rev.' + (d.nomor_revisi || '00') + ')') +
            '</option>';
        }).join('') +
        '  </select>' +
        '  <div id="rvSelectedDocMeta" class="form-hint" style="margin-top:4px;"></div>' +
        '</div>';

    modal.innerHTML = [
      '<div class="modal-box" style="max-width:640px;">',
      '  <div class="modal-header">',
      '    <h3>📅 Catat Evaluasi / Tinjauan Berkala Dokumen</h3>',
      '    <button type="button" class="modal-close" id="closeRvModal">&times;</button>',
      '  </div>',
      '  <form id="adminReviewForm">',
      '    <div class="modal-body">',
      '      ' + docPickerHtml,
      '      <div class="form-grid-2">',
      '        <div class="form-group"><label class="form-label">Tanggal Tinjauan *</label><input type="date" id="rvTgl" class="input" required value="' + todayStr + '"></div>',
      '        <div class="form-group"><label class="form-label">Nama Peninjau / Tim Mutu *</label><input type="text" id="rvPeninjau" class="input" required value="' + U.escapeHtml(user ? user.nama_lengkap : '') + '"></div>',
      '      </div>',
      '      <div class="form-group">',
      '        <label class="form-label">Hasil Evaluasi Berkala *</label>',
      '        <select id="rvHasil" class="select" required>',
      '          <option value="TETAP_BERLAKU">✅ TETAP BERLAKU — Masih relevan tanpa revisi (perpanjang masa berlaku)</option>',
      '          <option value="PERLU_REVISI">🔄 PERLU REVISI — Masih dipakai sementara, dijadwalkan pembaruan revisi</option>',
      '          <option value="DITARIK_INAKTIF">⛔ DITARIK / INAKTIF — Sudah tidak relevan (otomatis nonaktifkan &amp; tandai penarikan fisik)</option>',
      '        </select>',
      '      </div>',
      '      <div class="form-group" id="rvMasaBaruWrap">',
      '        <label class="form-label">Perpanjang Masa Berlaku / Tinjauan Berikutnya s.d.</label>',
      '        <input type="date" id="rvMasaBaru" class="input" value="' + defaultNextYear + '">',
      '        <div class="form-hint">Otomatis memperbarui kolom Tanggal Kadaluarsa dokumen dan mencatat bukti evaluasi berkala EP 1.2.2.</div>',
      '      </div>',
      '      <div class="form-group"><label class="form-label">Tindak Lanjut</label><input type="text" id="rvTindak" class="input" placeholder="Misal: Tetap berlaku 3 tahun ke depan sesuai hasil RTM / Audit Internal"></div>',
      '      <div class="form-group"><label class="form-label">Catatan Hasil Kajian</label><textarea id="rvCatatan" class="textarea" placeholder="Ringkasan kesesuaian regulasi, alur layanan, atau alasan revisi/penarikan..."></textarea></div>',
      '    </div>',
      '    <div class="modal-footer">',
      '      <button type="button" class="btn btn-outline" id="cancelRvModal">Batal</button>',
      '      <button type="submit" class="btn btn-primary" id="saveRvBtn">💾 Simpan Catatan Tinjauan</button>',
      '    </div>',
      '  </form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeRvModal').addEventListener('click', closeFn);
    modal.querySelector('#cancelRvModal').addEventListener('click', closeFn);

    // Jika dibuka dari tombol "+ Catat Tinjauan Berkala", aktifkan AI Picker & info live dokumen terpilih
    if (!doc) {
      const rvSelect = modal.querySelector('#rvDocId');
      const rvMetaEl = modal.querySelector('#rvSelectedDocMeta');
      const updateSelectedDocInfo = function () {
        const selDoc = activeDocs.find(function (x) { return x.doc_id === rvSelect.value; });
        if (!selDoc || !rvMetaEl) return;
        rvMetaEl.innerHTML = 'Status: <strong>' + U.escapeHtml(selDoc.status_berkas) + '</strong> • ' +
          U.escapeHtml(selDoc.klaster || '-') + (selDoc.sub_unit_program ? ' › ' + U.escapeHtml(selDoc.sub_unit_program) : '') +
          ' • Masa berlaku saat ini: <strong>' + U.formatDateID(selDoc.tanggal_kadaluarsa) + '</strong>';
      };

      rvSelect.addEventListener('change', updateSelectedDocInfo);
      updateSelectedDocInfo();

      mountModalAiDocPicker(
        modal.querySelector('#rvAiPickerMount'),
        activeDocs,
        'review',
        rvSelect,
        function () { updateSelectedDocInfo(); }
      );
    }

    const hasilSel = modal.querySelector('#rvHasil');
    const masaWrap = modal.querySelector('#rvMasaBaruWrap');
    hasilSel.addEventListener('change', function () {
      masaWrap.classList.toggle('hidden', hasilSel.value !== 'TETAP_BERLAKU');
    });

    modal.querySelector('#adminReviewForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = modal.querySelector('#saveRvBtn');
      btn.disabled = true;
      U.setLoading(true, 'Menyimpan catatan tinjauan berkala...');
      try {
        await JDIH.API.call('record_review', {
          tahun_dokumen: JDIH.State.activeYear,
          doc_id: modal.querySelector('#rvDocId').value,
          tanggal_tinjau: modal.querySelector('#rvTgl').value,
          peninjau_nama: modal.querySelector('#rvPeninjau').value.trim(),
          hasil_tinjauan: hasilSel.value,
          masa_berlaku_baru: hasilSel.value === 'TETAP_BERLAKU' ? modal.querySelector('#rvMasaBaru').value : '',
          tindak_lanjut: modal.querySelector('#rvTindak').value.trim(),
          catatan: modal.querySelector('#rvCatatan').value.trim(),
          auto_inactivate: true
        });
        U.showToast('Catatan tinjauan berkala berhasil disimpan!', 'success');
        closeFn();
        if (typeof state.reloadGlobalCb === 'function') await state.reloadGlobalCb();
        if (document.getElementById('adminControlSubBody') && state.activeSubTab === 'reviews') {
          await loadControlHub('reviews');
        }
      } catch (err) {
        U.showToast(err.message || 'Gagal menyimpan tinjauan.', 'error');
      } finally {
        U.setLoading(false);
        btn.disabled = false;
      }
    });
  }

  /**
   * ==========================================================================
   * 2. PELACAKAN DISTRIBUSI & PENARIKAN SALINAN FISIK PER RUANGAN
   * ==========================================================================
   */
  async function renderPhysicalSubTab(container) {
    const U = JDIH.Utils;
    const locked = isYearLocked();
    const roomsMaster = JDIH.API.getDistributionRooms();
    state.selectedDistIds.clear();

    container.innerHTML = '<div class="empty-state">⏳ Memuat Kendali Distribusi &amp; Penarikan Fisik tahun ' + JDIH.State.activeYear + '...</div>';

    try {
      const res = await JDIH.API.call('list_physical_distributions', {});
      state.distributions = res.items || [];
      state.distStats = res.stats || { beredar: 0, perlu_ditarik: 0, sudah_ditarik: 0, dimusnahkan: 0 };

      const roomOpts = '<option value="ALL">Semua Ruangan / Unit</option>' +
        roomsMaster.map(function (rm) {
          return '<option value="' + U.escapeHtml(rm.nama) + '">' + U.escapeHtml(rm.nama) + '</option>';
        }).join('');

      const alertBanner = state.distStats.perlu_ditarik > 0
        ? '<div class="detect-status detect-dup" style="margin-bottom:12px;">🚨 <strong>PERHATIAN TELUSUR RUANGAN:</strong> Terdapat <strong>' +
          state.distStats.perlu_ditarik + ' salinan cetak di ruangan</strong> yang berstatus <strong>PERLU DITARIK</strong> (karena dokumen telah direvisi / inaktif / kadaluarsa). Segera lakukan penarikan fisik dan cetak Berita Acara!</div>'
        : '';

      container.innerHTML = [
        alertBanner,
        '<div class="stats-row" style="margin-bottom:12px;">',
        '  <div class="stat-card stat-green"><div class="stat-num">' + state.distStats.beredar + '</div><div class="stat-lbl">Salinan Beredar (Aktif)</div></div>',
        '  <div class="stat-card stat-red"><div class="stat-num">' + state.distStats.perlu_ditarik + '</div><div class="stat-lbl">Perlu Ditarik dari Ruangan</div></div>',
        '  <div class="stat-card stat-blue"><div class="stat-num">' + state.distStats.sudah_ditarik + '</div><div class="stat-lbl">Sudah Ditarik</div></div>',
        '  <div class="stat-card"><div class="stat-num">' + state.distStats.dimusnahkan + '</div><div class="stat-lbl">Dimusnahkan</div></div>',
        '</div>',
        '<div class="card">',
        '  <div class="card-header">',
        '    <div>',
        '      <h4 class="card-title">📍 Kendali Distribusi &amp; Penarikan Salinan Fisik per Ruangan</h4>',
        '      <div class="form-hint">Saat dokumen direvisi atau dinonaktifkan, seluruh ruangan pemegang versi lama otomatis ditandai <strong>PERLU DITARIK</strong>.</div>',
        '    </div>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        (!locked ? '<button type="button" class="btn btn-primary btn-sm" id="btnAddDistFromTab">➕ Catat Distribusi Ruangan</button>' : ''),
        '      <button type="button" class="btn btn-accent btn-sm" id="btnExportDistCsv">📊 Ekspor CSV</button>',
        '      <button type="button" class="btn btn-outline btn-sm" id="btnPrintDistAll">🖨️ Cetak Kendali Fisik</button>',
        '    </div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:10px;">',
        '      <input type="text" id="distSearchInp" class="input" placeholder="Cari nomor, judul, ruangan, penerima...">',
        '      <select id="distRoomFilter" class="select">' + roomOpts + '</select>',
        '      <select id="distStatusFilter" class="select">',
        '        <option value="ALL">Semua Status Salinan</option>',
        '        <option value="PERLU_DITARIK">🚨 PERLU DITARIK</option>',
        '        <option value="BEREDAR">✅ BEREDAR</option>',
        '        <option value="SUDAH_DITARIK">📦 SUDAH DITARIK</option>',
        '        <option value="DIMUSNAHKAN">🔥 DIMUSNAHKAN</option>',
        '      </select>',
        '    </div>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:flex-start;margin-bottom:10px;padding:8px 10px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);">',
        '      <span class="badge badge-draf" id="distSelCount">0 dipilih</span>',
        (!locked ? '<button type="button" class="btn btn-success btn-xs" id="btnBulkMarkTarik">✅ Tandai Sudah Ditarik</button>' : ''),
        (!locked ? '<button type="button" class="btn btn-danger btn-xs" id="btnBulkMarkMusnah">🔥 Tandai Dimusnahkan</button>' : ''),
        '      <button type="button" class="btn btn-primary btn-xs" id="btnPrintBaFisik">📜 Cetak BA Penarikan Fisik (Terpilih)</button>',
        '    </div>',
        '    <div class="table-wrap">',
        '      <table class="data-table">',
        '        <thead><tr><th style="width:30px;"><input type="checkbox" id="distChkAll"></th><th>Dokumen &amp; Rev</th><th>Ruangan / Unit</th><th>Status Salinan</th><th>Distribusi</th><th>Penarikan</th><th>Aksi</th></tr></thead>',
        '        <tbody id="distTbody"></tbody>',
        '      </table>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');

      function getFilteredDist() {
        const q = (container.querySelector('#distSearchInp')?.value || '').trim().toLowerCase();
        const rm = container.querySelector('#distRoomFilter')?.value || 'ALL';
        const st = container.querySelector('#distStatusFilter')?.value || 'ALL';
        return state.distributions.filter(function (d) {
          if (rm !== 'ALL' && String(d.ruangan_unit) !== rm) return false;
          if (st !== 'ALL' && String(d.status_salinan).toUpperCase() !== st) return false;
          if (q) {
            const hay = [d.nomor_dokumen, d.judul_dokumen, d.ruangan_unit, d.penerima_nama, d.catatan].join(' ').toLowerCase();
            if (hay.indexOf(q) === -1) return false;
          }
          return true;
        });
      }

      function updateDistSelCount() {
        const el = container.querySelector('#distSelCount');
        if (el) el.textContent = state.selectedDistIds.size + ' salinan dipilih';
      }

      function paintDistTable() {
        const list = getFilteredDist();
        const tbody = container.querySelector('#distTbody');
        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:22px;color:var(--text-muted);">Belum ada data distribusi salinan fisik sesuai filter. Klik <strong>➕ Catat Distribusi Ruangan</strong> atau tombol <strong>📍 Fisik</strong> di tabel dokumen.</td></tr>';
          updateDistSelCount();
          return;
        }

        tbody.innerHTML = list.map(function (d) {
          const st = String(d.status_salinan || 'BEREDAR').toUpperCase();
          const bCls = st === 'BEREDAR' ? 'badge-aktif'
            : (st === 'PERLU_DITARIK' ? 'badge-kadaluarsa'
              : (st === 'SUDAH_DITARIK' ? 'badge-draf' : 'badge-inaktif'));
          const chk = state.selectedDistIds.has(d.dist_id) ? ' checked' : '';
          return '<tr' + (st === 'PERLU_DITARIK' ? ' style="background:#fef2f2;"' : '') + '>' +
            '<td><input type="checkbox" class="dist-row-chk" value="' + U.escapeHtml(d.dist_id) + '"' + chk + '></td>' +
            '<td><span class="doc-number">' + U.escapeHtml(d.nomor_dokumen || '-') + '</span> <span class="badge badge-rdows">Rev.' + U.escapeHtml(d.nomor_revisi || '00') + '</span>' +
            '<div style="font-weight:700;margin-top:2px;">' + U.escapeHtml(d.judul_dokumen) + '</div></td>' +
            '<td><strong>' + U.escapeHtml(d.ruangan_unit) + '</strong><div class="form-hint">' + Number(d.jumlah_eksemplar || 1) + ' eksemplar</div></td>' +
            '<td><span class="badge ' + bCls + '">' + U.escapeHtml(st.replace(/_/g, ' ')) + '</span>' + (d.catatan ? '<div class="form-hint">' + U.escapeHtml(d.catatan) + '</div>' : '') + '</td>' +
            '<td><div class="form-hint">' + U.formatDateID(d.tanggal_distribusi) + '</div>' + (d.penerima_nama ? '<div class="form-hint">Penerima: ' + U.escapeHtml(d.penerima_nama) + '</div>' : '') + '</td>' +
            '<td>' + (d.tanggal_tarik ? '<div class="form-hint">' + U.formatDateID(d.tanggal_tarik) + '</div><div class="form-hint">' + U.escapeHtml(d.penarik_nama || '') + '</div>' : '-') + '</td>' +
            '<td><div style="display:flex;gap:4px;flex-wrap:wrap;">' +
            (!locked && st !== 'SUDAH_DITARIK' ? '<button type="button" class="btn btn-success btn-xs" data-dist-act="SUDAH_DITARIK" data-id="' + U.escapeHtml(d.dist_id) + '">Tarik</button>' : '') +
            (!locked && st !== 'DIMUSNAHKAN' ? '<button type="button" class="btn btn-danger btn-xs" data-dist-act="DIMUSNAHKAN" data-id="' + U.escapeHtml(d.dist_id) + '">Musnah</button>' : '') +
            '</div></td>' +
            '</tr>';
        }).join('');

        tbody.querySelectorAll('.dist-row-chk').forEach(function (c) {
          c.addEventListener('change', function () {
            if (c.checked) state.selectedDistIds.add(c.value);
            else state.selectedDistIds.delete(c.value);
            updateDistSelCount();
          });
        });

        tbody.querySelectorAll('button[data-dist-act]').forEach(function (b) {
          b.addEventListener('click', function () {
            runUpdatePhysicalStatus([b.dataset.id], b.dataset.distAct);
          });
        });
        updateDistSelCount();
      }

      async function runUpdatePhysicalStatus(distIds, targetStatus) {
        if (!distIds || distIds.length === 0) {
          U.showToast('Pilih minimal satu salinan fisik ruangan terlebih dahulu.', 'warning');
          return;
        }
        const note = prompt('Konfirmasi ubah ' + distIds.length + ' salinan ruangan menjadi ' + targetStatus.replace(/_/g, ' ') + '?\nCatatan penarikan/pemusnahan (opsional):', '');
        if (note === null) return;

        U.setLoading(true, 'Memperbarui status salinan fisik ruangan...');
        try {
          await JDIH.API.call('update_physical_copy_status', {
            tahun_dokumen: JDIH.State.activeYear,
            dist_ids: distIds,
            status_salinan: targetStatus,
            catatan: note
          });
          U.showToast('Status ' + distIds.length + ' salinan fisik berhasil diperbarui.', 'success');
          await renderPhysicalSubTab(container);
        } catch (err) {
          U.showToast(err.message, 'error');
        } finally {
          U.setLoading(false);
        }
      }

      paintDistTable();
      container.querySelector('#distSearchInp').addEventListener('input', paintDistTable);
      container.querySelector('#distRoomFilter').addEventListener('change', paintDistTable);
      container.querySelector('#distStatusFilter').addEventListener('change', paintDistTable);

      container.querySelector('#distChkAll').addEventListener('change', function () {
        const checked = this.checked;
        getFilteredDist().forEach(function (d) {
          if (checked) state.selectedDistIds.add(d.dist_id);
          else state.selectedDistIds.delete(d.dist_id);
        });
        paintDistTable();
      });

      const addDistBtn = container.querySelector('#btnAddDistFromTab');
      if (addDistBtn) addDistBtn.addEventListener('click', function () { openDistributionModal(null); });

      const bulkTarikBtn = container.querySelector('#btnBulkMarkTarik');
      if (bulkTarikBtn) bulkTarikBtn.addEventListener('click', function () {
        runUpdatePhysicalStatus(Array.from(state.selectedDistIds), 'SUDAH_DITARIK');
      });

      const bulkMusnahBtn = container.querySelector('#btnBulkMarkMusnah');
      if (bulkMusnahBtn) bulkMusnahBtn.addEventListener('click', function () {
        runUpdatePhysicalStatus(Array.from(state.selectedDistIds), 'DIMUSNAHKAN');
      });

      container.querySelector('#btnExportDistCsv').addEventListener('click', function () {
        JDIH.ExportDID.exportPhysicalDistCsv(getFilteredDist());
      });
      container.querySelector('#btnPrintDistAll').addEventListener('click', function () {
        const rm = container.querySelector('#distRoomFilter').value;
        JDIH.ExportDID.printPhysicalDistReport(getFilteredDist(), {
          scopeLabel: rm === 'ALL' ? 'Seluruh Ruangan' : rm
        });
      });
      container.querySelector('#btnPrintBaFisik').addEventListener('click', function () {
        const chosen = state.distributions.filter(function (d) { return state.selectedDistIds.has(d.dist_id); });
        if (chosen.length === 0) {
          U.showToast('Centang terlebih dahulu salinan fisik ruangan yang akan dimasukkan ke Berita Acara.', 'warning');
          return;
        }
        JDIH.ExportDID.printBeritaAcaraFisik(chosen, { jenisBA: 'PENARIKAN' });
      });
    } catch (err) {
      container.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * Modal Distribusi Salinan Fisik per Ruangan (dilengkapi Asisten AI Pencari File)
   */
  async function openDistributionModal(doc) {
    const U = JDIH.Utils;
    if (isYearLocked()) {
      U.showToast('Tahun ini berstatus ARSIP TERKUNCI.', 'warning');
      return;
    }

    const docs = (JDIH.State.documents || []).filter(function (d) {
      return String(d.status_berkas).toUpperCase() !== 'DIHAPUS';
    });
    if (!doc && docs.length === 0) {
      U.showToast('Belum ada dokumen pada tahun ini.', 'warning');
      return;
    }

    const roomsMaster = JDIH.API.getDistributionRooms();
    const todayStr = new Date().toISOString().slice(0, 10);
    let targetDoc = doc || docs[0];

    let modal = document.getElementById('adminDistModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminDistModal';
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    const docSelectorHtml = doc
      ? '<div style="margin-bottom:10px;padding:10px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);">' +
        '<span class="doc-number">' + U.escapeHtml(targetDoc.nomor_dokumen || 'Tanpa No.') + '</span> <span class="badge badge-rdows">Rev.' + U.escapeHtml(targetDoc.nomor_revisi || '00') + '</span>' +
        '<div style="font-weight:700;margin-top:4px;">' + U.escapeHtml(targetDoc.judul_dokumen) + '</div></div>'
      : '<div id="dmAiPickerMount"></div>' +
        '<div class="form-group">' +
        '  <label class="form-label" for="dmDocSelect">Dokumen Terpilih untuk Didistribusikan *</label>' +
        '  <select id="dmDocSelect" class="select">' +
        docs.map(function (d) {
          const sel = d.doc_id === targetDoc.doc_id ? ' selected' : '';
          return '<option value="' + U.escapeHtml(d.doc_id) + '"' + sel + '>' +
            U.escapeHtml((d.nomor_dokumen || 'Tanpa No.') + ' — ' + d.judul_dokumen + ' (Rev.' + (d.nomor_revisi || '00') + ')') +
            '</option>';
        }).join('') +
        '  </select>' +
        '  <div id="dmSelectedDocMeta" class="form-hint" style="margin-top:4px;"></div>' +
        '</div>';

    modal.innerHTML = [
      '<div class="modal-box modal-lg">',
      '  <div class="modal-header">',
      '    <h3>📍 Distribusi Salinan Cetak Fisik per Ruangan</h3>',
      '    <button type="button" class="modal-close" id="closeDmModal">&times;</button>',
      '  </div>',
      '  <form id="adminDistForm">',
      '    <div class="modal-body">',
      '      ' + docSelectorHtml,
      '      <div class="form-grid-2">',
      '        <div class="form-group"><label class="form-label">Tanggal Distribusi</label><input type="date" id="dmTgl" class="input" value="' + todayStr + '"></div>',
      '        <div class="form-group"><label class="form-label">Catatan Distribusi (Opsional)</label><input type="text" id="dmCatatan" class="input" placeholder="Misal: Ditempel di papan SOP / map ordner ruangan"></div>',
      '      </div>',
      '      <div class="form-hint" style="margin-bottom:6px;">Centang ruangan/unit pelayanan yang menerima salinan cetak dokumen ini (master ruangan dapat ditambah/edit di tab Referensi kategori <code>RUANGAN_DISTRIBUSI</code>):</div>',
      '      <div class="table-wrap" style="max-height:310px;overflow-y:auto;">',
      '        <table class="data-table"><thead><tr><th>✓</th><th>Ruangan / Unit Pelayanan</th><th>Eks</th><th>Penerima (Opsional)</th></tr></thead><tbody id="dmRoomsTbody"></tbody></table>',
      '      </div>',
      '      <div class="form-group" style="margin-top:10px;">',
      '        <label class="form-label">Tambah Ruangan Lain di Luar Daftar (Opsional, pisah koma)</label>',
      '        <input type="text" id="dmCustomRoom" class="input" placeholder="Misal: Posyandu Melati 1, Ruang Konseling TB">',
      '      </div>',
      '    </div>',
      '    <div class="modal-footer">',
      '      <button type="button" class="btn btn-outline" id="cancelDmModal">Batal</button>',
      '      <button type="submit" class="btn btn-primary" id="saveDmBtn">💾 Simpan Distribusi Ruangan</button>',
      '    </div>',
      '  </form>',
      '</div>'
    ].join('');

    modal.classList.remove('hidden');
    const closeFn = function () { modal.classList.add('hidden'); };
    modal.querySelector('#closeDmModal').addEventListener('click', closeFn);
    modal.querySelector('#cancelDmModal').addEventListener('click', closeFn);

    async function loadAndPaintRoomsForDoc(curDoc) {
      targetDoc = curDoc;
      const metaEl = modal.querySelector('#dmSelectedDocMeta');
      if (metaEl) {
        metaEl.innerHTML = 'Status: <strong>' + U.escapeHtml(curDoc.status_berkas) + '</strong> • ' +
          U.escapeHtml(curDoc.klaster || '-') + (curDoc.sub_unit_program ? ' › ' + U.escapeHtml(curDoc.sub_unit_program) : '');
      }

      const roomsTbody = modal.querySelector('#dmRoomsTbody');
      roomsTbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:16px;color:var(--text-muted);">⏳ Memuat daftar ruangan pemegang salinan dokumen ini...</td></tr>';

      let copiesList = [];
      try {
        const r = await JDIH.API.call('list_physical_distributions', { doc_id: curDoc.doc_id });
        copiesList = r.items || [];
      } catch (e) {}

      const copyByRoom = {};
      copiesList.forEach(function (c) {
        copyByRoom[String(c.ruangan_unit).trim().toLowerCase()] = c;
      });

      roomsTbody.innerHTML = roomsMaster.map(function (rm, i) {
        const prev = copyByRoom[rm.nama.toLowerCase()];
        const checked = Boolean(prev) ? ' checked' : '';
        const qty = prev ? Number(prev.jumlah_eksemplar || 1) : 1;
        const pen = prev ? String(prev.penerima_nama || '') : '';
        const stBadge = prev ? (' <span class="badge ' + (prev.status_salinan === 'BEREDAR' ? 'badge-aktif' : 'badge-warning') + '">' + U.escapeHtml(prev.status_salinan) + '</span>') : '';

        return '<tr>' +
          '<td style="width:32px;text-align:center;"><input type="checkbox" class="dm-room-chk" data-idx="' + i + '" value="' + U.escapeHtml(rm.nama) + '"' + checked + '></td>' +
          '<td><strong>' + U.escapeHtml(rm.nama) + '</strong>' + stBadge + '</td>' +
          '<td style="width:76px;"><input type="number" min="1" max="99" class="input dm-room-qty" data-idx="' + i + '" value="' + qty + '" style="padding:4px 6px;"></td>' +
          '<td><input type="text" class="input dm-room-pen" data-idx="' + i + '" value="' + U.escapeHtml(pen) + '" placeholder="Nama PJ / Penerima" style="padding:4px 6px;"></td>' +
          '</tr>';
      }).join('');
    }

    if (!doc) {
      const dmSelect = modal.querySelector('#dmDocSelect');
      dmSelect.addEventListener('change', function () {
        const picked = docs.find(function (x) { return x.doc_id === dmSelect.value; });
        if (picked) loadAndPaintRoomsForDoc(picked);
      });

      mountModalAiDocPicker(
        modal.querySelector('#dmAiPickerMount'),
        docs,
        'distribution',
        dmSelect,
        function (pickedDoc) { loadAndPaintRoomsForDoc(pickedDoc); }
      );
    }

    modal.querySelector('#adminDistForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const roomsPayload = [];
      modal.querySelectorAll('.dm-room-chk:checked').forEach(function (chk) {
        const idx = chk.dataset.idx;
        const qtyEl = modal.querySelector('.dm-room-qty[data-idx="' + idx + '"]');
        const penEl = modal.querySelector('.dm-room-pen[data-idx="' + idx + '"]');
        roomsPayload.push({
          ruangan_unit: chk.value,
          jumlah_eksemplar: Number(qtyEl ? qtyEl.value : 1) || 1,
          penerima_nama: penEl ? penEl.value.trim() : ''
        });
      });

      const customVal = modal.querySelector('#dmCustomRoom').value.trim();
      if (customVal) {
        customVal.split(',').map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (nm) {
          roomsPayload.push({ ruangan_unit: nm, jumlah_eksemplar: 1, penerima_nama: '' });
        });
      }

      const btn = modal.querySelector('#saveDmBtn');
      btn.disabled = true;
      U.setLoading(true, 'Menyimpan kendali distribusi fisik...');
      try {
        await JDIH.API.call('save_physical_distribution', {
          tahun_dokumen: JDIH.State.activeYear,
          doc_id: targetDoc.doc_id,
          tanggal_distribusi: modal.querySelector('#dmTgl').value,
          catatan: modal.querySelector('#dmCatatan').value.trim(),
          rooms: roomsPayload,
          remove_unchecked: true
        });
        U.showToast('Distribusi fisik (' + roomsPayload.length + ' ruangan) tersimpan!', 'success');
        closeFn();
        if (document.getElementById('adminControlSubBody') && state.activeSubTab === 'physical') {
          await loadControlHub('physical');
        }
      } catch (err) {
        U.showToast(err.message || 'Gagal menyimpan distribusi fisik.', 'error');
      } finally {
        U.setLoading(false);
        btn.disabled = false;
      }
    });

    await loadAndPaintRoomsForDoc(targetDoc);
  }

  /**
   * ==========================================================================
   * 3. BUKU REGISTER PENGENDALIAN DOKUMEN (NOMOR BAWAAN + FALLBACK)
   * ==========================================================================
   */
  async function renderRegisterSubTab(container) {
    const U = JDIH.Utils;
    const orgMeta = JDIH.API.getOrgMeta();
    const level1List = JDIH.API.getOrgLevel1List();
    const jenisList = (JDIH.State.referensi && JDIH.State.referensi.JENIS_DOKUMEN) || [];
    const locked = isYearLocked();

    container.innerHTML = '<div class="empty-state">⏳ Memuat Buku Register Pengendalian Dokumen tahun ' + JDIH.State.activeYear + '...</div>';

    try {
      const res = await JDIH.API.call('list_register_book', {});
      state.registerEntries = res.entries || [];

      const klOpts = '<option value="ALL">Semua ' + U.escapeHtml(orgMeta.label1) + '</option>' +
        level1List.map(function (u) {
          return '<option value="' + U.escapeHtml(u.nama_unit) + '">' + U.escapeHtml(u.nama_unit) + '</option>';
        }).join('');
      const jenisOpts = '<option value="ALL">Semua Jenis Dokumen</option>' +
        jenisList.map(function (j) {
          return '<option value="' + U.escapeHtml(j.nilai) + '">' + U.escapeHtml(j.nilai) + '</option>';
        }).join('');

      container.innerHTML = [
        '<div class="detect-status detect-ok" style="margin-bottom:12px;">📖 <strong>Kebijakan Buku Register:</strong> Setiap dokumen yang diunggah otomatis dicatat nomor urut registrasinya (<code>REG/' + JDIH.State.activeYear + '/0001</code>). Nomor surat menggunakan <strong>nomor bawaan dokumen</strong>; nomor internal sistem (<code>INT/...</code>) hanya dibuat bila dokumen tidak memiliki nomor bawaan.</div>',
        '<div class="card">',
        '  <div class="card-header">',
        '    <div>',
        '      <h4 class="card-title">📖 Buku Register Pengendalian Dokumen — Tahun ' + JDIH.State.activeYear + ' (' + state.registerEntries.length + ' entri)</h4>',
        '    </div>',
        '    <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        (!locked ? '<button type="button" class="btn btn-outline btn-sm" id="btnSyncRegBook" title="Daftarkan dokumen lama yang belum tercatat di Buku Register">🔄 Sinkronkan Register</button>' : ''),
        '      <button type="button" class="btn btn-accent btn-sm" id="btnExportRegCsv">📊 Ekspor CSV</button>',
        '      <button type="button" class="btn btn-primary btn-sm" id="btnPrintRegBook">🖨️ Cetak Buku Register</button>',
        '    </div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:8px;margin-bottom:12px;">',
        '      <input type="text" id="regSearchInp" class="input" placeholder="Cari no register, no surat, judul...">',
        '      <select id="regJenisFilter" class="select">' + jenisOpts + '</select>',
        '      <select id="regKlasterFilter" class="select">' + klOpts + '</select>',
        '    </div>',
        '    <div class="table-wrap">',
        '      <table class="data-table">',
        '        <thead><tr><th style="width:45px;">No</th><th>No. Register</th><th>Nomor Surat / Sumber</th><th>Judul &amp; Jenis</th><th>' + U.escapeHtml(orgMeta.label1) + '</th><th>Tgl Register / Terbit</th><th>Status</th></tr></thead>',
        '        <tbody id="regBookTbody"></tbody>',
        '      </table>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');

      function getFilteredReg() {
        const q = (container.querySelector('#regSearchInp')?.value || '').trim().toLowerCase();
        const jn = container.querySelector('#regJenisFilter')?.value || 'ALL';
        const kl = container.querySelector('#regKlasterFilter')?.value || 'ALL';
        return state.registerEntries.filter(function (r) {
          if (jn !== 'ALL' && String(r.jenis_dokumen) !== jn) return false;
          if (kl !== 'ALL' && String(r.klaster) !== kl) return false;
          if (q) {
            const hay = [r.nomor_register, r.nomor_dokumen, r.judul_dokumen, r.jenis_dokumen, r.klaster].join(' ').toLowerCase();
            if (hay.indexOf(q) === -1) return false;
          }
          return true;
        });
      }

      function paintRegTable() {
        const list = getFilteredReg();
        const tbody = container.querySelector('#regBookTbody');
        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:22px;color:var(--text-muted);">Belum ada entri Buku Register sesuai filter.</td></tr>';
          return;
        }

        tbody.innerHTML = list.map(function (r) {
          const src = String(r.sumber_nomor || 'BAWAAN').toUpperCase();
          const srcBadge = src === 'FALLBACK_SISTEM'
            ? '<span class="badge badge-warning">Fallback Sistem</span>'
            : (src === 'TANPA_NOMOR' ? '<span class="badge badge-inaktif">Tanpa Nomor</span>' : '<span class="badge badge-aktif">Bawaan</span>');

          return '<tr>' +
            '<td style="text-align:center;"><strong>' + U.escapeHtml(r.nomor_urut) + '</strong></td>' +
            '<td><code>' + U.escapeHtml(r.nomor_register) + '</code></td>' +
            '<td><div class="doc-number">' + U.escapeHtml(r.nomor_dokumen || '-') + '</div><div style="margin-top:3px;">' + srcBadge + '</div></td>' +
            '<td><strong>' + U.escapeHtml(r.judul_dokumen) + '</strong><div class="form-hint">' + U.escapeHtml(r.jenis_dokumen) + ' • Rev.' + U.escapeHtml(r.nomor_revisi || '00') + '</div></td>' +
            '<td>' + U.escapeHtml(r.klaster || '-') + (r.sub_unit_program ? '<div class="form-hint">' + U.escapeHtml(r.sub_unit_program) + '</div>' : '') + '</td>' +
            '<td><div class="form-hint">Reg: ' + U.formatDateID(r.tanggal_registrasi) + '</div><div class="form-hint">Terbit: ' + U.formatDateID(r.tanggal_terbit) + '</div></td>' +
            '<td>' + U.statusBadgeHtml(r.status_berkas) + '</td>' +
            '</tr>';
        }).join('');
      }

      paintRegTable();
      container.querySelector('#regSearchInp').addEventListener('input', paintRegTable);
      container.querySelector('#regJenisFilter').addEventListener('change', paintRegTable);
      container.querySelector('#regKlasterFilter').addEventListener('change', paintRegTable);

      const syncBtn = container.querySelector('#btnSyncRegBook');
      if (syncBtn) {
        syncBtn.addEventListener('click', async function () {
          U.setLoading(true, 'Menyinkronkan seluruh dokumen ke Buku Register...');
          try {
            await JDIH.API.call('sync_register_book', {});
            U.showToast('Buku Register berhasil disinkronkan!', 'success');
            await renderRegisterSubTab(container);
          } catch (err) {
            U.showToast(err.message, 'error');
          } finally {
            U.setLoading(false);
          }
        });
      }

      container.querySelector('#btnExportRegCsv').addEventListener('click', function () {
        JDIH.ExportDID.exportRegisterBookCsv(getFilteredReg());
      });
      container.querySelector('#btnPrintRegBook').addEventListener('click', function () {
        JDIH.ExportDID.printRegisterBook(getFilteredReg());
      });
    } catch (err) {
      container.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>';
    }
  }

  /**
   * ==========================================================================
   * 4. PAKET EKSPOR "MEJA SURVEIOR" — FOLDER DRIVE TERSTRUKTUR PER BAB / EP
   * ==========================================================================
   */
  async function loadSurveyorTab() {
    const box = document.getElementById('adminSurveyorContainer');
    if (!box) return;
    const U = JDIH.Utils;
    const isSuper = JDIH.Auth.isSuperAdmin();

    box.innerHTML = '<div class="empty-state">⏳ Memuat daftar Paket Meja Surveior Google Drive...</div>';

    try {
      const [pkgRes, stdBundle] = await Promise.all([
        JDIH.API.call('list_surveyor_packages', {}),
        JDIH.API.ensureStandardLoaded()
      ]);

      const packages = pkgRes.packages || [];
      const babNodes = ((stdBundle && stdBundle.nodes) || []).filter(function (n) { return Number(n.level) === 1; });
      const babOpts = '<option value="ALL">Seluruh Bab (' + babNodes.length + ' Bab — Paket Lengkap)</option>' +
        babNodes.map(function (b) {
          return '<option value="' + U.escapeHtml(String(b.node_code).toLowerCase()) + '">Khusus ' + U.escapeHtml(b.judul_ringkas) + '</option>';
        }).join('');

      const pkgRows = packages.length > 0 ? packages.map(function (p) {
        return '<tr>' +
          '<td><strong>📁 ' + U.escapeHtml(p.folder_name) + '</strong></td>' +
          '<td><span class="form-hint">' + U.formatDateTimeID(p.created_at) + '</span></td>' +
          '<td><span class="badge badge-draf">' + U.escapeHtml(p.sharing_access || '-') + '</span></td>' +
          '<td><div style="display:flex;gap:5px;flex-wrap:wrap;">' +
          '<a href="' + U.escapeHtml(p.folder_url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-xs">📂 Buka Folder Drive</a>' +
          '<button type="button" class="btn btn-outline btn-xs" data-pkg-copy="' + U.escapeHtml(p.folder_url) + '">📋 Salin Tautan</button>' +
          '<button type="button" class="btn btn-danger btn-xs" data-pkg-del="' + U.escapeHtml(p.folder_id) + '" data-pkg-name="' + U.escapeHtml(p.folder_name) + '">🗑️ Hapus Paket</button>' +
          '</div></td>' +
          '</tr>';
      }).join('') : '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--text-muted);">Belum ada Paket Meja Surveior yang dibuat. Gunakan formulir di atas untuk menyusun paket 1 klik.</td></tr>';

      box.innerHTML = [
        '<div class="card" style="margin-bottom:16px;">',
        '  <div class="card-header">',
        '    <div>',
        '      <h3 class="card-title">📁 Bangun Paket "Meja Surveior" Google Drive (Terstruktur BAB › Standar › Kriteria › EP)</h3>',
        '      <div class="form-hint">Otomatis mengelompokkan seluruh PDF Sah dokumen akreditasi aktif tahun <strong>' + JDIH.State.activeYear + '</strong> beserta file <code>00_DAFTAR_ISI</code> Spreadsheet siap bagikan ke Surveior LPA.</div>',
        '    </div>',
        '  </div>',
        '  <div class="card-body">',
        '    <div class="form-grid-2">',
        '      <div class="form-group">',
        '        <label class="form-label">Lingkup Bab Akreditasi</label>',
        '        <select id="svBabFilter" class="select">' + babOpts + '</select>',
        '      </div>',
        '      <div class="form-group">',
        '        <label class="form-label">Mode Penyusunan Berkas di Drive</label>',
        '        <select id="svModeSel" class="select">',
        '          <option value="SHORTCUT">⚡ Shortcut Pintas (0 MB — Hemat Kuota Drive, tanpa duplikasi file)</option>',
        '          <option value="COPY">📦 Salinan Paket Survei (1 Tautan Read-Only langsung terbuka bagi Surveior LPA)</option>',
        '        </select>',
        '      </div>',
        '    </div>',
        '    <div style="display:flex;gap:16px;flex-wrap:wrap;margin:6px 0 12px 0;font-size:13px;">',
        '      <label style="cursor:pointer;"><input type="checkbox" id="svIncTerbatas" checked> Sertakan dokumen <strong>TERBATAS</strong> (SOP/Pedoman Internal)</label>',
        (isSuper ? '<label style="cursor:pointer;"><input type="checkbox" id="svIncRahasia"> Sertakan dokumen <strong>RAHASIA</strong> (khusus Super Admin)</label>' : ''),
        '      <label style="cursor:pointer;"><input type="checkbox" id="svPublicLink" checked> Aktifkan Tautan Berbagi Read-Only (Siapa saja yang memiliki tautan dapat melihat)</label>',
        '    </div>',
        '    <div class="form-hint" style="margin-bottom:12px;">💡 <strong>Saran Telusur Daring LPA:</strong> Jika Surveior mengakses tanpa akun internal dan banyak dokumen berklasifikasi <em>Terbatas</em>, pilih mode <strong>📦 Salinan Paket Survei</strong> lalu hapus paket tersebut setelah survei selesai (dokumen asli tetap aman).</div>',
        '    <div style="display:flex;justify-content:flex-start;">',
        '      <button type="button" class="btn btn-primary" id="btnBuildSurveyorPkg">🚀 Bangun Paket Meja Surveior (' + JDIH.State.activeYear + ')</button>',
        '    </div>',
        '    <div id="svBuildResult" class="hidden" style="margin-top:12px;"></div>',
        '  </div>',
        '</div>',

        '<div class="card">',
        '  <div class="card-header">',
        '    <div><h4 class="card-title">📦 Daftar Paket Meja Surveior Tersimpan (' + packages.length + ')</h4><div class="form-hint">Menghapus paket di sini hanya menghapus folder paket survei — tidak pernah menyentuh dokumen asli di JDIH.</div></div>',
        (pkgRes.parent_folder_url ? '<a href="' + U.escapeHtml(pkgRes.parent_folder_url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">📂 Buka Folder Induk 98_MEJA_SURVEIOR</a>' : ''),
        '  </div>',
        '  <div class="card-body">',
        '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Nama Folder Paket</th><th>Dibuat Pada</th><th>Akses</th><th>Aksi</th></tr></thead><tbody>' + pkgRows + '</tbody></table></div>',
        '  </div>',
        '</div>'
      ].join('');

      box.querySelector('#btnBuildSurveyorPkg').addEventListener('click', async function () {
        const btn = this;
        const modeVal = box.querySelector('#svModeSel').value;
        if (!confirm('Bangun folder Meja Surveior tahun ' + JDIH.State.activeYear + ' dengan mode ' + modeVal + ' sekarang?')) return;

        btn.disabled = true;
        U.setLoading(true, 'Menyusun folder BAB › Standar › Kriteria › EP & Daftar Isi di Google Drive...');
        try {
          const res = await JDIH.API.call('build_surveyor_package', {
            tahun: JDIH.State.activeYear,
            mode: modeVal,
            bab_filter: box.querySelector('#svBabFilter').value,
            include_terbatas: box.querySelector('#svIncTerbatas').checked,
            include_rahasia: Boolean(box.querySelector('#svIncRahasia')?.checked),
            make_public_link: box.querySelector('#svPublicLink').checked
          }, { timeoutMs: 120000 });

          const resEl = box.querySelector('#svBuildResult');
          resEl.className = 'detect-status detect-ok';
          resEl.innerHTML = [
            '<div>',
            '  <strong>✅ Paket Meja Surveior berhasil disusun: ' + U.escapeHtml(res.folder_name) + '</strong><br>',
            '  <span>Folder EP terisi: <strong>' + res.total_ep_folders + '</strong> | Berkas/Shortcut tertata: <strong>' + res.total_items_placed + '</strong></span><br>',
            '  <span class="form-hint">' + U.escapeHtml(res.note || '') + '</span>',
            '  <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">',
            '    <a href="' + U.escapeHtml(res.folder_url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-xs">📂 Buka Folder Paket Surveior</a>',
            '    <a href="' + U.escapeHtml(res.index_sheet_url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-accent btn-xs">📑 Buka Daftar Isi (Spreadsheet)</a>',
            '    <button type="button" class="btn btn-outline btn-xs" id="btnCopyNewPkgUrl">📋 Salin Tautan Folder</button>',
            '  </div>',
            '</div>'
          ].join('');
          resEl.classList.remove('hidden');

          resEl.querySelector('#btnCopyNewPkgUrl').addEventListener('click', function () {
            navigator.clipboard.writeText(res.folder_url).then(function () {
              U.showToast('Tautan folder Meja Surveior disalin.', 'success');
            });
          });

          U.showToast('Paket Meja Surveior siap dibagikan!', 'success');
          setTimeout(function () { loadSurveyorTab(); }, 3500);
        } catch (err) {
          U.showToast(err.message || 'Gagal membangun paket Meja Surveior.', 'error');
        } finally {
          U.setLoading(false);
          btn.disabled = false;
        }
      });

      box.querySelectorAll('button[data-pkg-copy]').forEach(function (b) {
        b.addEventListener('click', function () {
          navigator.clipboard.writeText(b.dataset.pkgCopy).then(function () {
            U.showToast('Tautan folder Meja Surveior disalin.', 'success');
          });
        });
      });

      box.querySelectorAll('button[data-pkg-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          if (!confirm('Hapus folder paket "' + b.dataset.pkgName + '"?\n(Dokumen asli di JDIH tetap utuh dan tidak terpengaruh).')) return;
          U.setLoading(true, 'Menghapus folder paket survei...');
          try {
            await JDIH.API.call('delete_surveyor_package', { folder_id: b.dataset.pkgDel });
            U.showToast('Folder paket survei berhasil dihapus.', 'success');
            await loadSurveyorTab();
          } catch (err) {
            U.showToast(err.message, 'error');
          } finally {
            U.setLoading(false);
          }
        });
      });
    } catch (err) {
      box.innerHTML = '<div class="detect-status detect-dup">' + U.escapeHtml(err.message) + '</div>';
    }
  }

  JDIH.AdminControl = {
    setReloadCallback: setReloadCallback,
    loadControlHub: loadControlHub,
    loadSurveyorTab: loadSurveyorTab,
    openReviewModal: openReviewModal,
    openDistributionModal: openDistributionModal
  };
})(window);
