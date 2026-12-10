/**
 * ============================================================================
 * FILE: js/ai-assistant.js
 * Panel Chat AI Assistant Pencarian Dokumen (STRICTLY READ-ONLY)
 * - Sadar Tahun Aktif & Peran Pengguna (Role-Aware Filtering)
 * - 2 Tahap Hibrida: Kandidat GAS -> Cloudflare Worker AI (Fallback Lokal)
 * - Render Kartu Dokumen Rekomendasi Siap Klik (Lihat / Cetak / Detail)
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  let initialized = false;
  let busy = false;

  function mount() {
    if (initialized) return;
    initialized = true;

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'jdihAiFab';
    fab.className = 'ai-fab';
    fab.innerHTML = '✨ AI Cari Dokumen';

    const drawer = document.createElement('section');
    drawer.id = 'jdihAiDrawer';
    drawer.className = 'ai-drawer hidden';
    drawer.setAttribute('aria-label', 'AI Assistant Pencarian Dokumen');
    drawer.innerHTML = [
      '<div class="ai-drawer-header">',
      '  <div>',
      '    <div style="font-weight:700;font-size:14px;">✨ AI Assistant Pencarian</div>',
      '    <div style="font-size:11px;opacity:0.9;">Tanya dokumen, SOP, SK, atau kode EP akreditasi</div>',
      '  </div>',
      '  <div style="display:flex;align-items:center;gap:6px;">',
      '    <span class="ai-readonly-pill" title="AI tidak memiliki izin ubah/hapus data">🔒 READ-ONLY</span>',
      '    <button type="button" class="modal-close" id="aiCloseBtn" style="width:26px;height:26px;font-size:16px;">&times;</button>',
      '  </div>',
      '</div>',
      '<div class="ai-messages" id="aiMessagesBox"></div>',
      '<form class="ai-input-bar" id="aiSearchForm">',
      '  <input type="text" id="aiQueryInput" class="input" placeholder="Contoh: Carikan SOP PPI atau EP 5.2.1.a..." autocomplete="off" required>',
      '  <button type="submit" class="btn btn-primary btn-sm" id="aiSendBtn">Cari</button>',
      '</form>'
    ].join('');

    document.body.appendChild(fab);
    document.body.appendChild(drawer);

    fab.addEventListener('click', function () {
      const hidden = drawer.classList.toggle('hidden');
      if (!hidden) {
        if (drawer.querySelector('#aiMessagesBox').children.length === 0) {
          addWelcomeMessage();
        }
        drawer.querySelector('#aiQueryInput').focus();
      }
    });

    drawer.querySelector('#aiCloseBtn').addEventListener('click', function () {
      drawer.classList.add('hidden');
    });

    drawer.querySelector('#aiSearchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const input = drawer.querySelector('#aiQueryInput');
      const q = input.value.trim();
      if (!q || busy) return;
      input.value = '';
      askAI(q);
    });
  }

  function addWelcomeMessage() {
    const user = JDIH.Auth.getUser();
    const year = JDIH.State.activeYear || new Date().getFullYear();
    const roleLabel = user ? user.role : 'PUBLIK (JDIH)';
    const chips = user
      ? [
          'Dokumen apa yang mendekati kadaluarsa?',
          'Carikan dokumen akreditasi Bab 5 yang masih kurang',
          'Tampilkan SOP aktif Klaster 1'
        ]
      : [
          'Carikan SOP atau SK terbaru yang aktif',
          'Dokumen regulasi Klaster 1 Manajemen',
          'Cari pedoman atau panduan aktif'
        ];

    appendBotBubble(
      'Halo! Saya asisten pencarian dokumen tahun <strong>' + year + '</strong> (Akses: <strong>' + roleLabel + '</strong>). Saya hanya dapat membaca & mencarikan dokumen tanpa bisa mengubah database. Silakan ketik pertanyaan Anda:',
      [],
      chips
    );
  }

  function appendUserBubble(text) {
    const box = document.getElementById('aiMessagesBox');
    if (!box) return;
    const div = document.createElement('div');
    div.className = 'ai-bubble ai-bubble-user';
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function appendBotBubble(answerHtml, recDocs, chips, providerTag) {
    const U = JDIH.Utils;
    const box = document.getElementById('aiMessagesBox');
    if (!box) return;

    const div = document.createElement('div');
    div.className = 'ai-bubble ai-bubble-bot';

    let recHtml = '';
    if (recDocs && recDocs.length > 0) {
      recHtml = '<div class="ai-rec-list">' + recDocs.map(function (d) {
        return [
          '<div class="ai-rec-card">',
          '  <div style="font-weight:700;color:var(--primary);">' + U.escapeHtml(d.judul_dokumen) + '</div>',
          '  <div class="form-hint">' + U.escapeHtml(d.nomor_dokumen || 'Tanpa No.') + ' • ' + U.escapeHtml(d.klaster) + (d.kode_akreditasi ? ' • EP: ' + U.escapeHtml(d.kode_akreditasi) : '') + '</div>',
          '  <div style="margin-top:6px;display:flex;gap:5px;flex-wrap:wrap;">',
          (d.has_pdf_sah ? '<button type="button" class="btn btn-primary btn-xs" data-ai-act="view" data-id="' + U.escapeHtml(d.doc_id) + '">👁️ Lihat</button>' : ''),
          (d.has_pdf_sah ? '<button type="button" class="btn btn-outline btn-xs" data-ai-act="print" data-id="' + U.escapeHtml(d.doc_id) + '">🖨️ Cetak</button>' : ''),
          '    <button type="button" class="btn btn-outline btn-xs" data-ai-act="detail" data-id="' + U.escapeHtml(d.doc_id) + '">Detail</button>',
          '  </div>',
          '</div>'
        ].join('');
      }).join('') + '</div>';
    }

    let chipHtml = '';
    if (chips && chips.length > 0) {
      chipHtml = '<div class="ai-chips">' + chips.map(function (c) {
        return '<button type="button" class="ai-chip">' + U.escapeHtml(c) + '</button>';
      }).join('') + '</div>';
    }

    const provHtml = providerTag
      ? '<div style="margin-top:6px;font-size:10px;color:var(--text-light);text-align:right;">Mesin: ' + U.escapeHtml(providerTag) + '</div>'
      : '';

    div.innerHTML = '<div>' + answerHtml + '</div>' + recHtml + chipHtml + provHtml;
    box.appendChild(div);

    // Bind klik rekomendasi dokumen
    div.querySelectorAll('button[data-ai-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const docId = btn.dataset.id;
        const act = btn.dataset.aiAct;
        const fullDoc = (JDIH.State.documents || []).find(function (x) { return x.doc_id === docId; });
        if (act === 'detail' || !fullDoc) {
          JDIH.Catalog.openDetailModal(docId, JDIH.State.activeYear);
        } else if (act === 'view') {
          JDIH.Viewer.open(fullDoc, 'pdf_sah', 'view');
        } else if (act === 'print') {
          JDIH.Viewer.open(fullDoc, 'pdf_sah', 'print');
        }
      });
    });

    // Bind klik chip saran lanjutan
    div.querySelectorAll('.ai-chip').forEach(function (ch) {
      ch.addEventListener('click', function () {
        if (!busy) askAI(ch.textContent);
      });
    });

    box.scrollTop = box.scrollHeight;
  }

  /**
   * Format aman teks AI (escape HTML dulu, lalu izinkan bold **...** dan baris baru)
   */
  function formatSafeAiText(text) {
    return JDIH.Utils.escapeHtml(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
  }

  /**
   * Eksekusi 2 Tahap Hibrida: GAS Role-Aware Candidates -> Cloudflare Worker AI
   */
  async function askAI(queryText) {
    busy = true;
    appendUserBubble(queryText);

    const box = document.getElementById('aiMessagesBox');
    const sendBtn = document.getElementById('aiSendBtn');
    if (sendBtn) sendBtn.disabled = true;

    const typingEl = document.createElement('div');
    typingEl.className = 'ai-bubble ai-bubble-bot';
    typingEl.textContent = '⏳ Menyaring kandidat dokumen & menganalisis...';
    box.appendChild(typingEl);
    box.scrollTop = box.scrollHeight;

    try {
      const tahun = JDIH.State.activeYear;
      const user = JDIH.Auth.getUser();
      const role = user ? user.role : 'PUBLIC';

      // Tahap 1: Minta kandidat tersaring sesuai hak akses peran dari Backend GAS
      const candRes = await JDIH.API.call('ai_search_candidates', {
        query: queryText,
        limit: 45
      }, { tahun: tahun });

      const candidates = candRes.candidates || [];

      // Tambahkan ringkasan akreditasi jika pertanyaan menyinggung akreditasi / EP / bab
      let epSummary = '';
      if (/(akreditasi|ep\b|bab\s*[1-5]|kurang|kosong|kelengkapan|instrumen)/i.test(queryText) && JDIH.State.activeStandard) {
        epSummary = JDIH.AkreditasiTree.buildCompactSummaryForAI(
          JDIH.State.activeStandard,
          JDIH.State.documents || []
        );
      }

      // Tahap 2: Kirim kandidat ringkas ke Cloudflare Worker AI (Strictly Read-Only)
      const workerRes = await JDIH.API.callAIWorker({
        query: queryText,
        tahun: tahun,
        standard_id: candRes.standard_id,
        role: role,
        candidates: candidates,
        ep_summary: epSummary
      });

      typingEl.remove();

      const aiData = workerRes && workerRes.data;
      let answerText = '';
      let recIds = [];
      let chips = [];
      let provider = (workerRes && workerRes.provider) || 'local_search';

      if (aiData && aiData.answer) {
        answerText = aiData.answer;
        recIds = aiData.recommended_doc_ids || [];
        chips = aiData.follow_up_suggestions || [];
      } else {
        // Fallback jika Cloudflare Worker belum dikonfigurasi di js/config.js
        const top = candidates.slice(0, 6);
        recIds = top.map(function (c) { return c.doc_id; });
        answerText = top.length > 0
          ? 'Ditemukan **' + top.length + ' dokumen paling relevan** pada tahun ' + tahun + ' berdasarkan indeks katalog Anda.'
          : 'Belum ditemukan dokumen yang cocok dengan "' + queryText + '" pada tahun ' + tahun + '.';
        provider = 'pencarian_lokal';
      }

      // Cocokkan ID rekomendasi dengan metadata penuh dari state/kandidat
      const fullDocsMap = {};
      (JDIH.State.documents || []).forEach(function (d) { fullDocsMap[d.doc_id] = d; });
      candidates.forEach(function (c) {
        if (!fullDocsMap[c.doc_id]) {
          fullDocsMap[c.doc_id] = {
            doc_id: c.doc_id,
            nomor_dokumen: c.nomor_dokumen,
            judul_dokumen: c.judul_dokumen,
            klaster: c.klaster,
            kode_akreditasi: c.kode_akreditasi,
            has_pdf_sah: true
          };
        }
      });

      const recDocs = recIds.map(function (id) { return fullDocsMap[id]; }).filter(Boolean);
      appendBotBubble(formatSafeAiText(answerText), recDocs, chips, provider);
    } catch (err) {
      typingEl.remove();
      appendBotBubble(
        'Maaf, pencarian AI sedang mengalami kendala: ' + JDIH.Utils.escapeHtml(err.message),
        [],
        ['Coba cari lagi'],
        'error'
      );
    } finally {
      busy = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  JDIH.AIAssistant = {
    mount: mount,
    ask: askAI
  };
})(window);
