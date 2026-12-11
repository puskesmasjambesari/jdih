/**
 * ============================================================================
 * FILE: js/ai-assistant.js (Versi Utuh v3.0)
 * Panel Mengambang Asisten Pencarian Dokumen (STRICTLY READ-ONLY)
 * - Label Dinamis Bidang/Klaster & Pencarian Hingga Sub-Unit/Program
 * - Multi-Provider Fallback via Cloudflare Worker + Pencarian Lokal Offline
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

  function rankLocalCandidates(docs, query, limit) {
    const q = String(query || '').toLowerCase().trim();
    const tokens = q.split(/[\s,.;:!?()\/\-]+/).filter(function (w) { return w.length >= 2; });
    const askExpiring = /(kadaluarsa|kedaluwarsa|habis|expired|tinjau|perbarui)/.test(q);
    const askWajibBaca = /(wajib baca|konfirmasi baca|sosialisasi)/.test(q);

    const scored = (docs || []).map(function (d) {
      const hay = [
        d.nomor_dokumen, d.judul_dokumen, d.jenis_dokumen,
        d.klaster, d.sub_unit_program, d.kode_akreditasi,
        d.status_berkas, d.klasifikasi_keamanan, d.ringkasan_isi
      ].join(' ').toLowerCase();

      let score = 0;
      tokens.forEach(function (t) {
        if (hay.indexOf(t) !== -1) score += 3;
        if (String(d.kode_akreditasi || '').toLowerCase().indexOf(t) !== -1) score += 6;
        if (String(d.sub_unit_program || '').toLowerCase().indexOf(t) !== -1) score += 5;
        if (String(d.judul_dokumen || '').toLowerCase().indexOf(t) !== -1) score += 4;
      });
      if (askExpiring && (d.expiring_soon || d.status_berkas === 'KADALUARSA')) score += 9;
      if (askWajibBaca && d.wajib_konfirmasi_baca === 'YA') score += 8;
      if (d.status_berkas === 'AKTIF') score += 1;
      return { score: score, doc: d };
    });

    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, limit || 40).map(function (s) {
      const d = s.doc;
      return {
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
        kode_akreditasi: d.kode_akreditasi,
        jenis_bukti: d.jenis_bukti_akreditasi
      };
    });
  }

  function mount() {
    if (document.getElementById('jdihAiFab')) return;
    const U = JDIH.Utils;

    const fab = document.createElement('button');
    fab.id = 'jdihAiFab';
    fab.type = 'button';
    fab.className = 'ai-fab';
    fab.innerHTML = '✨ AI Cari Dokumen';
    document.body.appendChild(fab);

    const drawer = document.createElement('aside');
    drawer.id = 'jdihAiDrawer';
    drawer.className = 'ai-drawer hidden';
    drawer.innerHTML = [
      '<div class="ai-drawer-header">',
      '  <div>',
      '    <div style="font-weight:800;font-size:14.5px;">✨ AI Assistant JDIH (Read-Only)</div>',
      '    <div id="aiDrawerSub" style="font-size:11px;opacity:0.88;">Cari dokumen, program, &amp; kode EP akreditasi</div>',
      '  </div>',
      '  <button type="button" class="modal-close" id="aiDrawerClose">&times;</button>',
      '</div>',
      '<div class="ai-messages" id="aiMessagesBox"></div>',
      '<div class="ai-quick-prompts" id="aiQuickPrompts" style="padding:6px 12px;display:flex;gap:6px;flex-wrap:wrap;border-top:1px solid var(--border);background:#f8fafc;"></div>',
      '<form class="ai-input-bar" id="aiSearchForm">',
      '  <input type="text" id="aiQueryInput" class="input" placeholder="Tanyakan SOP, SK, program, atau kode EP..." autocomplete="off">',
      '  <button type="submit" class="btn btn-primary btn-sm" id="aiSendBtn">Cari</button>',
      '</form>'
    ].join('');
    document.body.appendChild(drawer);

    const msgBox = drawer.querySelector('#aiMessagesBox');
    const quickBox = drawer.querySelector('#aiQuickPrompts');
    const inputEl = drawer.querySelector('#aiQueryInput');
    const sendBtn = drawer.querySelector('#aiSendBtn');

    function refreshDynamicLabels() {
      const orgMeta = getOrgMetaSafe();
      const tahun = JDIH.State.activeYear || new Date().getFullYear();
      drawer.querySelector('#aiDrawerSub').textContent =
        'Hanya Baca (Read-Only) • Th.' + tahun + ' • ' + orgMeta.label1 + ' & ' + orgMeta.label2;

      const prompts = [
        'Tampilkan SOP aktif terbaru',
        'Dokumen mana yang mendekati kadaluarsa?',
        'Cari dokumen ' + orgMeta.label1 + ' 1 / Mutu & PPI'
      ];
      quickBox.innerHTML = prompts.map(function (p) {
        return '<button type="button" class="btn btn-outline btn-xs ai-q-chip">' + U.escapeHtml(p) + '</button>';
      }).join('');
      quickBox.querySelectorAll('.ai-q-chip').forEach(function (b) {
        b.addEventListener('click', function () {
          inputEl.value = b.textContent;
          runSearch(b.textContent);
        });
      });
    }

    function appendWelcome() {
      if (msgBox.children.length > 0) return;
      const orgMeta = getOrgMetaSafe();
      const el = document.createElement('div');
      el.className = 'ai-bubble ai-bubble-bot';
      el.innerHTML = 'Halo! Saya <strong>Asisten Pencarian JDIH (Read-Only)</strong>. ' +
        'Tanyakan judul, nomor surat, ' + U.escapeHtml(orgMeta.label1) + ', ' + U.escapeHtml(orgMeta.label2) +
        ', status kadaluarsa, atau kode EP akreditasi. Saya hanya menampilkan dokumen yang sesuai hak akses akun Anda.';
      msgBox.appendChild(el);
    }

    fab.addEventListener('click', function () {
      drawer.classList.toggle('hidden');
      if (!drawer.classList.contains('hidden')) {
        refreshDynamicLabels();
        appendWelcome();
        inputEl.focus();
      }
    });

    drawer.querySelector('#aiDrawerClose').addEventListener('click', function () {
      drawer.classList.add('hidden');
    });

    async function runSearch(queryText) {
      const q = String(queryText || '').trim();
      if (!q) return;

      const userBubble = document.createElement('div');
      userBubble.className = 'ai-bubble ai-bubble-user';
      userBubble.textContent = q;
      msgBox.appendChild(userBubble);

      const loadingBubble = document.createElement('div');
      loadingBubble.className = 'ai-bubble ai-bubble-bot';
      loadingBubble.textContent = '⏳ Mencari kandidat dokumen yang sesuai hak akses...';
      msgBox.appendChild(loadingBubble);
      msgBox.scrollTop = msgBox.scrollHeight;

      inputEl.value = '';
      sendBtn.disabled = true;

      try {
        const docs = JDIH.State.documents || [];
        const user = JDIH.Auth.getUser();
        const tahun = JDIH.State.activeYear || new Date().getFullYear();
        const activeEntry = (JDIH.State.years || []).find(function (y) { return Number(y.tahun) === Number(tahun); });
        const stdId = (activeEntry && activeEntry.standard_id) || 'STD_KMK_165_2023';

        const candidates = rankLocalCandidates(docs, q, 45);
        const workerRes = await JDIH.API.callAIWorker({
          query: q,
          tahun: tahun,
          standard_id: stdId,
          role: user ? user.role : 'PUBLIC',
          candidates: candidates
        });

        let aiData = workerRes && workerRes.data ? workerRes.data : null;
        if (!aiData) {
          const matched = candidates.slice(0, 6);
          aiData = {
            answer: matched.length > 0
              ? 'Ditemukan ' + matched.length + ' dokumen paling relevan di tahun ' + tahun + ' (mode pencarian lokal).'
              : 'Belum ditemukan dokumen yang cocok dengan kata kunci "' + q + '" pada tahun ' + tahun + '.',
            recommended_doc_ids: matched.map(function (c) { return c.doc_id; }),
            follow_up_suggestions: []
          };
        }

        const recDocs = (aiData.recommended_doc_ids || [])
          .map(function (id) { return docs.find(function (d) { return d.doc_id === id; }); })
          .filter(Boolean);

        const recHtml = recDocs.length > 0 ? '<div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">' +
          recDocs.map(function (d) {
            return '<div style="padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#ffffff;font-size:12px;">' +
              '<div style="font-weight:700;color:var(--primary);">' + U.escapeHtml(d.judul_dokumen) + '</div>' +
              '<div class="form-hint">' + U.escapeHtml(d.nomor_dokumen || 'Tanpa No.') + ' • ' + U.escapeHtml(d.klaster) +
              (d.sub_unit_program ? ' › ' + U.escapeHtml(d.sub_unit_program) : '') +
              (d.kode_akreditasi ? ' • EP: ' + U.escapeHtml(d.kode_akreditasi) : '') + '</div>' +
              '<div style="margin-top:5px;display:flex;gap:5px;">' +
              (d.has_pdf_sah ? '<button type="button" class="btn btn-primary btn-xs" data-ai-view="' + U.escapeHtml(d.doc_id) + '">👁️ Lihat PDF</button>' : '') +
              '<button type="button" class="btn btn-outline btn-xs" data-ai-detail="' + U.escapeHtml(d.doc_id) + '">ℹ️ Detail</button>' +
              '</div></div>';
          }).join('') + '</div>' : '';

        const followHtml = (aiData.follow_up_suggestions || []).length > 0
          ? '<div style="margin-top:8px;display:flex;gap:5px;flex-wrap:wrap;">' +
            aiData.follow_up_suggestions.map(function (s) {
              return '<button type="button" class="btn btn-outline btn-xs ai-follow-btn">' + U.escapeHtml(s) + '</button>';
            }).join('') + '</div>'
          : '';

        loadingBubble.innerHTML = '<div>' + U.escapeHtml(aiData.answer || '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>') + '</div>' + recHtml + followHtml;

        loadingBubble.querySelectorAll('button[data-ai-view]').forEach(function (b) {
          b.addEventListener('click', function () {
            const doc = docs.find(function (x) { return x.doc_id === b.dataset.aiView; });
            if (doc) JDIH.Viewer.open(doc, 'pdf_sah', 'view');
          });
        });
        loadingBubble.querySelectorAll('button[data-ai-detail]').forEach(function (b) {
          b.addEventListener('click', function () {
            JDIH.Catalog.openDetailModal(b.dataset.aiDetail, JDIH.State.activeYear);
          });
        });
        loadingBubble.querySelectorAll('.ai-follow-btn').forEach(function (b) {
          b.addEventListener('click', function () { runSearch(b.textContent); });
        });
      } catch (err) {
        loadingBubble.innerHTML = '<span style="color:var(--danger);">⚠️ ' + U.escapeHtml(err.message || 'Gagal memproses pencarian.') + '</span>';
      } finally {
        sendBtn.disabled = false;
        msgBox.scrollTop = msgBox.scrollHeight;
      }
    }

    drawer.querySelector('#aiSearchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      runSearch(inputEl.value);
    });
  }

  JDIH.AIAssistant = {
    mount: mount
  };
})(window);
