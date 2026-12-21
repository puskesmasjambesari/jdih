// ==========================================================================
// Dokumen Akreditasi Puskesmas Builder Pro v2.8 — File 4/4: ai-assistant.js
// Berisi:
// 1. Modal AI Global (Buat Dokumen Baru & Revisi Dokumen Aktif berbasis Patch + Diff)
// 2. Modal AI Per-BAB (Pedoman & Panduan):
//    - Input narasi khusus BAB + upload file acuan BAB
//    - Membaca otomatis seluruh isi BAB-BAB sebelumnya agar terminologi & alur konsisten
//    - Otomatis menyusun tabel operasional dengan penomoran sesuai BAB (mis. Tabel 3.1)
// 3. Dukungan Dual-API: Gemini API & Groq API (mode Auto Gemini->Groq, Gemini, atau Groq)
// 4. Penguncian format, tata letak, orientasi halaman, & sistematika baku (AI hanya ubah isi)
// ==========================================================================

// ==========================================================================
// SINKRONISASI PILIHAN MESIN AI (GEMINI / GROQ / AUTO) & KUOTA
// ==========================================================================

function syncAIProviderSelection(val) {
    var allowed = ['auto', 'gemini', 'groq'];
    aiProviderMode = (allowed.indexOf(val) !== -1) ? val : 'auto';
    var selGlobal = document.getElementById('aiProviderSelect');
    var selBab = document.getElementById('aiBabProviderSelect');
    if (selGlobal) selGlobal.value = aiProviderMode;
    if (selBab) selBab.value = aiProviderMode;
}

function updateAIQuotaBadge(rl) {
    if (!rl) return;
    var badges = [
        document.getElementById('aiQuotaBadge'),
        document.getElementById('aiBabQuotaBadge')
    ];
    for (var i = 0; i < badges.length; i++) {
        var badge = badges[i];
        if (!badge) continue;
        if (typeof rl.remainingDay === 'number' && typeof rl.limitDay === 'number') {
            badge.textContent = 'Kuota: ' + rl.remainingDay + '/' + rl.limitDay;
            badge.title = 'Sisa menit ini: ' + rl.remainingMin + '/' + rl.limitMin +
                ' | Sisa hari ini (perangkat): ' + rl.remainingDay + '/' + rl.limitDay +
                ' | Sisa global harian: ' + rl.remainingGlobalDay + '/' + rl.limitGlobalDay;
        }
    }
}

function setAIStatus(type, msg, scope) {
    var boxId = (scope === 'bab') ? 'aiBabStatusBox' : 'aiStatusBox';
    var box = document.getElementById(boxId);
    if (!box) return;
    if (!msg) {
        box.style.display = 'none';
        box.textContent = '';
        return;
    }
    var iconHtml = '';
    if (type === 'loading') iconHtml = '<i class="fa-solid fa-spinner fa-spin"></i> ';
    else if (type === 'success') iconHtml = '<i class="fa-solid fa-circle-check"></i> ';
    else if (type === 'error') iconHtml = '<i class="fa-solid fa-triangle-exclamation"></i> ';
    else iconHtml = '<i class="fa-solid fa-circle-info"></i> ';

    box.className = 'ai-status-box is-' + (type || 'info');
    box.innerHTML = iconHtml + escapeHtml(msg);
    box.style.display = 'block';
}

function setAIBusyState(isBusy) {
    aiBusy = !!isBusy;
    var ids = ['btnAIGenerateFull', 'btnAIRevise', 'btnAIGenerateBab'];
    for (var i = 0; i < ids.length; i++) {
        var el = document.getElementById(ids[i]);
        if (el) el.disabled = aiBusy;
    }
    var babBtns = document.querySelectorAll('.btn-ai-bab');
    for (var b = 0; b < babBtns.length; b++) {
        babBtns[b].disabled = aiBusy;
    }
}

// ==========================================================================
// BUKA / TUTUP MODAL AI GLOBAL & MODAL AI PER-BAB
// ==========================================================================

function openAIModal(defaultTab) {
    var overlay = document.getElementById('aiModalOverlay');
    if (!overlay) return;

    syncAIProviderSelection(aiProviderMode);

    var selType = document.getElementById('aiCreateDocType');
    if (selType) {
        if (currentDocMode === 'sk') {
            selType.value = 'sk';
        } else if (currentDocMode === 'panduan') {
            selType.value = 'panduan';
        } else {
            var isOrg = /PENGORGANISASIAN/i.test(pedomanState.judul || '') || (pedomanState.chapters && pedomanState.chapters.length >= 11);
            selType.value = isOrg ? 'pedoman-organisasi' : 'pedoman-pelayanan';
        }
    }

    refreshAICurrentDocSummary();
    setAIModalTab(defaultTab || aiCurrentModalTab || 'create');
    setAIStatus('', '', 'global');

    overlay.style.display = 'flex';
    document.body.classList.add('modal-open');
}

function closeAIModal() {
    if (aiBusy) return;
    var overlay = document.getElementById('aiModalOverlay');
    if (overlay) overlay.style.display = 'none';
    document.body.classList.remove('modal-open');
}

function onAIModalOverlayClick(event) {
    if (event.target && event.target.id === 'aiModalOverlay' && !aiBusy) {
        closeAIModal();
    }
}

function setAIModalTab(tabKey) {
    if (tabKey !== 'create' && tabKey !== 'revise') return;
    aiCurrentModalTab = tabKey;

    var tabBtns = document.querySelectorAll('.ai-tab-btn');
    for (var i = 0; i < tabBtns.length; i++) {
        tabBtns[i].classList.toggle('active', tabBtns[i].getAttribute('data-tab') === tabKey);
    }

    var paneCreate = document.getElementById('aiTabCreate');
    var paneRevise = document.getElementById('aiTabRevise');
    if (paneCreate) paneCreate.style.display = (tabKey === 'create') ? 'block' : 'none';
    if (paneRevise) paneRevise.style.display = (tabKey === 'revise') ? 'block' : 'none';

    if (tabKey === 'revise') {
        refreshAICurrentDocSummary();
    }
}

function refreshAICurrentDocSummary() {
    var box = document.getElementById('aiCurrentDocSummary');
    if (!box) return;

    if (currentDocMode === 'sk') {
        var nomorSK = (skState.nomorLengkap || '').trim() || assembleNomor(skState.kodeDepan, skState.noUrut, skState.kodeUnit, skState.tahun);
        box.innerHTML =
            '<div class="doc-sum-title"><i class="fa-solid fa-gavel"></i> Dokumen Aktif: SK KEPALA PUSKESMAS</div>' +
            '<div>' + escapeHtml(skState.judul || '(Tanpa Judul)') + '</div>' +
            '<div class="doc-sum-meta">No: ' + escapeHtml(nomorSK) +
            ' &bull; Menimbang: ' + (skState.menimbang || []).length +
            ' &bull; Mengingat: ' + (skState.mengingat || []).length +
            ' &bull; Diktum: ' + (skState.diktum || []).length +
            ' &bull; Lampiran: ' + (skState.lampirans || []).length + '</div>';
    } else {
        var bk = getActiveBook();
        var nomorBk = (bk.nomorLengkap || '').trim() || assembleNomor(bk.kodeDepan, bk.noUrut, bk.kodeUnit, bk.tahun);
        var subCount = 0;
        for (var i = 0; i < (bk.chapters || []).length; i++) {
            subCount += (bk.chapters[i].subs || []).length;
        }
        box.innerHTML =
            '<div class="doc-sum-title"><i class="fa-solid ' + (currentDocMode === 'panduan' ? 'fa-book-open' : 'fa-book') + '"></i> Dokumen Aktif: ' + escapeHtml(bk.docKind) + '</div>' +
            '<div>' + escapeHtml(bk.judul || '(Tanpa Judul)') + '</div>' +
            '<div class="doc-sum-meta">No: ' + escapeHtml(nomorBk) +
            ' &bull; BAB: ' + (bk.chapters || []).length +
            ' &bull; Sub-BAB: ' + subCount +
            ' &bull; Lampiran: ' + (bk.lampirans || []).length + '</div>';
    }
}

function openAIBabModal(chIdx) {
    if (currentDocMode === 'sk') return;
    var bk = getActiveBook();
    var ch = bk.chapters && bk.chapters[chIdx];
    if (!ch) return;

    aiTargetBabIndex = chIdx;
    syncAIProviderSelection(aiProviderMode);

    var rom = getRoman(chIdx);
    var titleEl = document.getElementById('aiBabModalTitle');
    var subEl = document.getElementById('aiBabModalSub');
    var ctxEl = document.getElementById('aiBabContextInfo');
    var narEl = document.getElementById('aiBabNarrativeInput');

    if (titleEl) titleEl.textContent = 'AI Penyusun BAB ' + rom + ' — ' + (ch.judul || 'BAB');
    if (subEl) subEl.textContent = bk.docKind + ': ' + (bk.judul || '') + ' (Dual Engine Gemini & Groq)';

    var prevInfo = chIdx > 0
        ? ('Membaca otomatis konteks <strong>BAB I s.d. BAB ' + getRoman(chIdx - 1) + '</strong> (' + chIdx + ' BAB sebelumnya) agar istilah, peran, dan alur konsisten.')
        : 'Ini adalah BAB pertama; AI akan mengacu pada Judul, Subjudul, dan Identitas Puskesmas.';

    var existingSubs = (ch.subs || []).map(function (s, idx) {
        return String.fromCharCode(65 + (idx % 26)) + '. ' + (s.judul || '');
    });
    var subsSummary = existingSubs.length > 0
        ? ('Sub-BAB saat ini (' + existingSubs.length + '): ' + escapeHtml(existingSubs.join(' | ')))
        : 'Belum ada Sub-BAB (AI dapat menyusun narasi dan Sub-BAB sesuai kebutuhan BAB ini).';

    if (ctxEl) {
        ctxEl.innerHTML =
            '<div class="doc-sum-title"><i class="fa-solid fa-layer-group"></i> Target: BAB ' + rom + ' — ' + escapeHtml((ch.judul || '').toUpperCase()) + '</div>' +
            '<div class="doc-sum-meta">' + prevInfo + '</div>' +
            '<div class="doc-sum-meta" style="margin-top:3px;">' + subsSummary + '</div>';
    }

    if (narEl) narEl.value = '';
    clearAIRefFile('bab');
    setAIStatus('', '', 'bab');

    var overlay = document.getElementById('aiBabModalOverlay');
    if (overlay) overlay.style.display = 'flex';
    document.body.classList.add('modal-open');
}

function closeAIBabModal() {
    if (aiBusy) return;
    var overlay = document.getElementById('aiBabModalOverlay');
    if (overlay) overlay.style.display = 'none';
    document.body.classList.remove('modal-open');
}

function onAIBabModalOverlayClick(event) {
    if (event.target && event.target.id === 'aiBabModalOverlay' && !aiBusy) {
        closeAIBabModal();
    }
}

// ==========================================================================
// UNGGAH BERKAS REFERENSI (MODAL GLOBAL & MODAL PER-BAB — MAKS. 4 MB)
// ==========================================================================

function inferRefMimeType(file) {
    if (file.type) {
        if (file.type === 'application/vnd.ms-excel' && /\.csv$/i.test(file.name)) return 'text/csv';
        return file.type;
    }
    var name = (file.name || '').toLowerCase();
    if (name.endsWith('.pdf')) return 'application/pdf';
    if (name.endsWith('.csv')) return 'text/csv';
    if (name.endsWith('.md')) return 'text/markdown';
    if (name.endsWith('.txt')) return 'text/plain';
    if (name.endsWith('.png')) return 'image/png';
    if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
    if (name.endsWith('.webp')) return 'image/webp';
    return 'text/plain';
}

function isPlainTextMime(mime) {
    return mime === 'text/plain' || mime === 'text/csv' || mime === 'text/markdown';
}

function processAIRefFile(file, scope) {
    if (!file) return;
    var targetScope = (scope === 'bab') ? 'bab' : 'global';

    if (file.size > AI_MAX_REF_BYTES) {
        setAIStatus('error', 'Ukuran berkas melebihi batas maksimal 4 MB. Silakan pilih berkas yang lebih kecil.', targetScope);
        return;
    }

    var mime = inferRefMimeType(file);
    var reader = new FileReader();
    reader.onload = function (e) {
        var result = String(e.target.result || '');
        var commaIdx = result.indexOf(',');
        var b64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : '';
        var fileObj = {
            name: file.name,
            size: file.size,
            mimeType: mime,
            data: b64,
            textContent: ''
        };

        function finalizeUI() {
            if (targetScope === 'bab') {
                aiBabRefFileState = fileObj;
                var phB = document.getElementById('aiBabDropzonePlaceholder');
                var chB = document.getElementById('aiBabRefFileChip');
                var inB = document.getElementById('aiBabRefFileInfo');
                if (inB) inB.textContent = file.name + ' (' + (file.size / 1024).toFixed(1) + ' KB)';
                if (phB) phB.style.display = 'none';
                if (chB) chB.style.display = 'flex';
            } else {
                aiRefFileState = fileObj;
                var phG = document.getElementById('aiDropzonePlaceholder');
                var chG = document.getElementById('aiRefFileChip');
                var inG = document.getElementById('aiRefFileInfo');
                if (inG) inG.textContent = file.name + ' (' + (file.size / 1024).toFixed(1) + ' KB)';
                if (phG) phG.style.display = 'none';
                if (chG) chG.style.display = 'flex';
            }
            setAIStatus('info', 'Berkas acuan "' + file.name + '" siap dibaca oleh AI.', targetScope);
        }

        // Jika berkas teks (TXT/CSV/MD), ekstrak juga teks UTF-8 agar kompatibel penuh dengan Groq maupun Gemini
        if (isPlainTextMime(mime)) {
            var txtReader = new FileReader();
            txtReader.onload = function (te) {
                fileObj.textContent = String(te.target.result || '').slice(0, 35000);
                finalizeUI();
            };
            txtReader.onerror = finalizeUI;
            txtReader.readAsText(file, 'UTF-8');
        } else {
            finalizeUI();
        }
    };
    reader.readAsDataURL(file);
}

function handleAIRefFileUpload(event, scope) {
    var file = event.target.files && event.target.files[0];
    if (file) processAIRefFile(file, scope);
}

function handleAIDragOver(event, dzId) {
    event.preventDefault();
    event.stopPropagation();
    var dz = document.getElementById(dzId || 'aiDropzone');
    if (dz) dz.classList.add('is-dragover');
}

function handleAIDragLeave(event, dzId) {
    event.preventDefault();
    event.stopPropagation();
    var dz = document.getElementById(dzId || 'aiDropzone');
    if (dz) dz.classList.remove('is-dragover');
}

function handleAIDrop(event, scope) {
    event.preventDefault();
    event.stopPropagation();
    var dzId = (scope === 'bab') ? 'aiBabDropzone' : 'aiDropzone';
    var dz = document.getElementById(dzId);
    if (dz) dz.classList.remove('is-dragover');
    var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) processAIRefFile(file, scope);
}

function clearAIRefFile(scope) {
    if (scope === 'bab') {
        aiBabRefFileState = null;
        var inpB = document.getElementById('inpAIBabRefFile');
        var phB = document.getElementById('aiBabDropzonePlaceholder');
        var chB = document.getElementById('aiBabRefFileChip');
        if (inpB) inpB.value = '';
        if (phB) phB.style.display = 'flex';
        if (chB) chB.style.display = 'none';
    } else {
        aiRefFileState = null;
        var inpG = document.getElementById('inpAIRefFile');
        var phG = document.getElementById('aiDropzonePlaceholder');
        var chG = document.getElementById('aiRefFileChip');
        if (inpG) inpG.value = '';
        if (phG) phG.style.display = 'flex';
        if (chG) chG.style.display = 'none';
    }
}

// ==========================================================================
// KOMUNIKASI CLOUDFLARE WORKER DUAL-API (GEMINI & GROQ)
// ==========================================================================

async function callAIWorker(systemInstruction, prompt, refFileObj, expectJson) {
    var payload = {
        provider: aiProviderMode || 'auto', // 'auto' | 'gemini' | 'groq'
        prompt: prompt,
        systemInstruction: systemInstruction,
        expectJson: expectJson !== false,
        temperature: 0.25
    };

    if (refFileObj && refFileObj.data) {
        payload.fileData = {
            name: refFileObj.name || '',
            mimeType: refFileObj.mimeType,
            data: refFileObj.data,
            textContent: refFileObj.textContent || ''
        };
    }

    var resp = await fetch(AI_WORKER_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-App-Token': AI_ACCESS_TOKEN
        },
        body: JSON.stringify(payload)
    });

    var data = await resp.json().catch(function () { return {}; });
    if (data.rateLimit) updateAIQuotaBadge(data.rateLimit);

    if (!resp.ok || !data.ok) {
        throw new Error(data.error || ('Gagal menghubungi layanan AI (HTTP ' + resp.status + ').'));
    }
    return data;
}

function formatProviderLabel(res) {
    if (!res) return 'AI';
    var prov = res.provider === 'groq'
        ? 'Groq'
        : (res.provider === 'cloudflare' ? 'Cloudflare AI' : 'Gemini');
    var fb = res.fallbackUsed ? ' (Fallback Otomatis)' : '';
    return prov + (res.model ? (' / ' + res.model) : '') + fb;
}

function unwrapAIObject(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
    var knownDirectKeys = [
        'judul', 'subjudul', 'kataPengantar', 'menimbang', 'mengingat', 'memperhatikan',
        'diktum', 'tembusan', 'chapters', 'lampirans', 'intro', 'subs',
        'updateChapters', 'updateSubs', 'addChapters', 'updateLampirans', 'addLampirans',
        'updateMenimbang', 'updateMengingat', 'updateDiktum'
    ];
    for (var i = 0; i < knownDirectKeys.length; i++) {
        if (obj[knownDirectKeys[i]] !== undefined) return obj;
    }
    var wrapperKeys = ['dokumen', 'document', 'revisi', 'revision', 'patch', 'chapter', 'bab', 'data', 'result', 'hasil', 'sk', 'pedoman', 'panduan'];
    for (var w = 0; w < wrapperKeys.length; w++) {
        var inner = obj[wrapperKeys[w]];
        if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
            return unwrapAIObject(inner);
        }
    }
    return obj;
}

function parseAIJson(rawText, finishReason) {
    var s = String(rawText || '').trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try {
        return unwrapAIObject(JSON.parse(s));
    } catch (e1) {
        var firstObj = s.indexOf('{');
        var lastObj = s.lastIndexOf('}');
        if (firstObj !== -1 && lastObj > firstObj) {
            try {
                return unwrapAIObject(JSON.parse(s.slice(firstObj, lastObj + 1)));
            } catch (e2) {}
        }
        if (finishReason === 'MAX_TOKENS' || finishReason === 'length') {
            throw new Error('Respons AI terpotong batas panjang output. Gunakan tombol "AI BAB" per bab atau sebutkan bagian spesifik pada Revisi.');
        }
        throw new Error('Keluaran AI tidak berformat JSON yang valid. Silakan coba klik ulang.');
    }
}

// ==========================================================================
// PEMBERSIH TEKS POLOS & PENGUNCIAN FORMAT NASKAH (AI HANYA MENGUBAH ISI)
// ==========================================================================

function stripHtmlAndMarkdown(str) {
    return String(str === undefined || str === null ? '' : str)
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/__(.*?)__/g, '$1')
        .replace(/^\s*#+\s*/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function cleanSKJudul(raw) {
    var s = stripHtmlAndMarkdown(raw).toUpperCase();
    s = s.replace(/^KEPUTUSAN\s+KEPALA\s+.*?\s+TENTANG\s+/i, '');
    s = s.replace(/^TENTANG\s+/i, '');
    s = s.replace(/\.+$/, '').trim();
    return s;
}

function cleanSKMenimbangItem(raw) {
    var s = stripHtmlAndMarkdown(raw);
    s = s.replace(/^(?:huruf\s+)?(?:[a-z]|[0-9]+)[.)]\s*/i, '').trim();
    if (!s) return '';
    if (!/^bahwa\b/i.test(s)) {
        s = 'bahwa ' + s.charAt(0).toLowerCase() + s.slice(1);
    } else {
        s = 'bahwa' + s.slice(5);
    }
    s = s.replace(/[.;:\s]+$/, '') + ';';
    return s;
}

function cleanSKListSemicolon(raw) {
    var s = stripHtmlAndMarkdown(raw);
    s = s.replace(/^(?:\d+|[a-zA-Z])[.)]\s*/, '').trim();
    if (!s) return '';
    s = s.replace(/[.;:\s]+$/, '') + ';';
    return s;
}

function cleanSKDiktumItem(raw) {
    var s = stripHtmlAndMarkdown(raw);
    s = s.replace(/^(?:DIKTUM\s+)?(?:KESATU|KEDUA|KETIGA|KEEMPAT|KELIMA|KEENAM|KETUJUH|KEDELAPAN|KESEMBILAN|KESEPULUH|KESEBELAS|KEDUABELAS|KETIGABELAS|KEEMPATBELAS|KELIMABELAS|KEENAMBELAS|KETUJUHBELAS|KEDELAPANBELAS|KESEMBILANBELAS|KEDUAPULUH|KE-\d+)\s*[:\-]?\s*/i, '');
    s = s.replace(/^\d+[.)]\s*/, '').trim();
    if (!s) return '';
    if (!/[.!?]$/.test(s)) s += '.';
    return s;
}

function cleanSKTembusanItem(raw) {
    var s = stripHtmlAndMarkdown(raw);
    s = s.replace(/^\d+[.)]\s*/, '').trim();
    return s;
}

function cleanLampiranJudul(raw) {
    var s = stripHtmlAndMarkdown(raw).toUpperCase();
    s = s.replace(/^LAMPIRAN(?:\s+[IVXLCDM]+|\s+\d+)?\s*[:\-]?\s*/i, '').trim();
    return s;
}

function cleanChapterJudul(raw) {
    var s = stripHtmlAndMarkdown(raw).toUpperCase();
    s = s.replace(/^BAB\s+[IVXLCDM0-9]+\s*[:\-]?\s*/i, '').trim();
    return s;
}

function cleanSubChapterJudul(raw) {
    var s = stripHtmlAndMarkdown(raw);
    s = s.replace(/^(?:[A-Z]\.|[0-9]+(?:\.[0-9]+)*\.?)\s+/, '').trim();
    return s;
}

function sanitizeTablesFromAI(rawTables) {
    if (!Array.isArray(rawTables)) return [];
    var out = [];
    for (var i = 0; i < rawTables.length; i++) {
        var t = rawTables[i];
        if (!t || !Array.isArray(t.cols) || t.cols.length === 0) continue;
        var cols = t.cols.map(function (c) { return stripHtmlAndMarkdown(c); }).filter(Boolean);
        if (cols.length === 0) continue;
        var rows = [];
        if (Array.isArray(t.rows)) {
            for (var r = 0; r < t.rows.length; r++) {
                if (!Array.isArray(t.rows[r])) continue;
                var rowFixed = [];
                for (var c = 0; c < cols.length; c++) {
                    rowFixed.push(t.rows[r][c] !== undefined && t.rows[r][c] !== null ? stripHtmlAndMarkdown(t.rows[r][c]) : '');
                }
                rows.push(rowFixed);
            }
        }
        out.push({
            judul: stripHtmlAndMarkdown(t.judul || ''),
            cols: cols,
            rows: rows
        });
    }
    return out;
}

// ==========================================================================
// SYSTEM PROMPT & ATURAN NASKAH CERDAS (AKREDITASI FKTP + ILP 5 KLASTER)
// ==========================================================================

function buildPuskesmasSystemPrompt() {
    var id = getIdentityData();
    return 'Anda adalah konsultan senior tata kelola regulasi & akreditasi Puskesmas (FKTP) Indonesia untuk ' +
        id.puskesmas + ', ' + id.dinas + ', ' + id.pemda + '. ' +
        'PRINSIP MUTLAK KUALITAS NASKAH:\n' +
        '1. Tulis naskah yang operasional, konkret, rinci, terukur (sebutkan peran petugas, batas waktu, target indikator, formulir/RME, alur eskalasi, dan referensi pasal/standar bila relevan), BUKAN narasi normatif yang dangkal atau berulang-ulang.\n' +
        '2. Selaraskan dengan regulasi aktif terbaru: UU No. 17/2023 tentang Kesehatan, PP No. 28/2024, Permenkes No. 19/2024 tentang Penyelenggaraan Puskesmas (sistem 5 Klaster ILP: Klaster 1 Manajemen, Klaster 2 Ibu & Anak, Klaster 3 Usia Dewasa & Lansia, Klaster 4 Penanggulangan Penyakit Menular, serta Lintas Klaster), Permenkes No. 34/2022 tentang Akreditasi Puskesmas, Permenkes No. 30/2022 tentang INM, Permenkes No. 24/2022 tentang RME, Permenkes No. 11/2017 tentang Keselamatan Pasien (6 SKP), Permenkes No. 27/2017 tentang PPI, Permenkes No. 52/2018 tentang K3 Fasyankes, Kepmenkes No. HK.01.07/MENKES/165/2023 tentang Standar Akreditasi Puskesmas, dan Kepmenkes No. HK.01.07/MENKES/2015/2023 tentang Juknis ILP.\n' +
        '3. Gunakan Bahasa Indonesia dinas/akademik yang formal, lugas, dan tidak hiperbolis.\n' +
        '4. TUGAS ANDA HANYA MENYUSUN ISI TEKS POLOS & DATA TABEL DALAM JSON. DILARANG KERAS menyisipkan tag HTML, CSS, warna, simbol markdown (**, ##, *, `), atau mengubah format/tata letak dokumen.\n' +
        '5. KEMBALIKAN HANYA 1 OBJEK JSON VALID sesuai skema tanpa teks pembuka atau penutup.';
}

var SK_CREATE_RULES =
    'ATURAN KETAT ISI SK KEPALA PUSKESMAS (UU 12/2011 & Permendagri 1/2023):\n' +
    '1. "judul": huruf kapital semua, HANYA isi judul setelah kata TENTANG (JANGAN tulis "KEPUTUSAN KEPALA..." atau "TENTANG").\n' +
    '2. "menimbang": array 3-4 string (wajib lengkap: filosofis, sosiologis, yuridis). TANPA awalan "a."/"b.". Tiap item diawali kata "bahwa " (huruf kecil) dan diakhiri ";".\n' +
    '3. "mengingat": array 7-11 regulasi aktif terbaru berurutan hierarkis (UU -> PP -> Permenkes -> Kepmenkes). TANPA angka "1."/"2.". Diakhiri ";".\n' +
    '4. "diktum": array 4-7 ketetapan operasional (KESATU s.d. penutup berlaku & perbaikan kekeliruan). TANPA label "KESATU:"/"KEDUA:" di dalam teks. Diakhiri ".".\n' +
    '5. "memperhatikan" dan "tembusan": array kosong [] kecuali diminta khusus oleh pengguna.\n' +
    '6. "lampirans": array 1-2 lampiran operasional siap pakai. "judul" TANPA awalan "LAMPIRAN I". Setiap tabel wajib memiliki "judul", array "cols", dan array 2D "rows" dengan jumlah sel tiap baris SAMA dengan panjang "cols".\n' +
    'SKEMA JSON WAJIB:\n' +
    '{"judul":"...","menimbang":["bahwa ...;"],"mengingat":["Undang-Undang ...;"],"memperhatikan":[],"diktum":["Menetapkan ..."],"tembusan":[],"lampirans":[{"judul":"...","intro":"...","tables":[{"judul":"...","cols":["No","..."],"rows":[["1","..."]]}],"outro":"..."}]}';

var BOOK_CREATE_RULES =
    'ATURAN KETAT ISI PEDOMAN / PANDUAN AKREDITASI PUSKESMAS:\n' +
    '1. "judul": huruf kapital semua.\n' +
    '2. "subjudul": keterangan klaster/unit singkat.\n' +
    '3. "kataPengantar": 3 paragraf formal dipisahkan "\\n\\n" (tanpa judul KATA PENGANTAR & tanpa blok tanda tangan).\n' +
    '4. "chapters": array BAB berurutan persis sesuai daftar BAB baku yang diminta. "judul" BAB TANPA awalan "BAB I". "judul" Sub-BAB TANPA awalan "A."/"1.". Tiap BAB harus kaya substansi operasional (boleh daftar bernomor "1. ", "a. " dipisahkan "\\n").\n' +
    '5. "tables": sertakan tabel matriks/standar/indikator pada Sub-BAB yang memerlukannya (beri judul tabel berurutan sesuai nomor BAB, misal "Tabel 2.1 ..."). Tiap baris pada "rows" WAJIB memiliki jumlah elemen SAMA PERSIS dengan panjang "cols".\n' +
    '6. "lampirans": array 1-3 lampiran (formulir/ceklis/matriks/rekaman historis perubahan), "judul" TANPA awalan "LAMPIRAN I".\n' +
    'SKEMA JSON WAJIB:\n' +
    '{"judul":"...","subjudul":"...","kataPengantar":"...","chapters":[{"judul":"...","intro":"...","subs":[{"judul":"...","isi":"...","tables":[{"judul":"...","cols":["No","..."],"rows":[["1","..."]]}]}]}],"lampirans":[{"judul":"...","intro":"...","tables":[{"judul":"...","cols":["No","..."],"rows":[["1","..."]]}],"outro":"..."}]}';

// ==========================================================================
// PENERAPAN HASIL AI KE STATE (KUNCI ORIENTASI & SISTEMATIKA)
// ==========================================================================

function applyNewSKJsonToState(parsed) {
    if (!parsed || typeof parsed !== 'object') {
        throw new Error('Struktur JSON SK tidak sesuai format.');
    }
    if (parsed.judul) {
        var cleanedJudul = cleanSKJudul(parsed.judul);
        if (cleanedJudul) skState.judul = cleanedJudul;
    }
    if (Array.isArray(parsed.menimbang)) {
        var mList = parsed.menimbang.map(cleanSKMenimbangItem).filter(Boolean);
        if (mList.length > 0) skState.menimbang = mList;
    }
    if (Array.isArray(parsed.mengingat)) {
        var gList = parsed.mengingat.map(cleanSKListSemicolon).filter(Boolean);
        if (gList.length > 0) skState.mengingat = gList;
    }
    if (Array.isArray(parsed.memperhatikan)) {
        var mpList = parsed.memperhatikan.map(cleanSKListSemicolon).filter(Boolean);
        skState.memperhatikan = mpList;
        // Tetap hormati default nonaktif kecuali ada isian eksplisit
        skState.showMemperhatikan = mpList.length > 0;
    }
    if (Array.isArray(parsed.diktum)) {
        var dList = parsed.diktum.map(cleanSKDiktumItem).filter(Boolean);
        if (dList.length > 0) skState.diktum = dList;
    }
    if (Array.isArray(parsed.tembusan)) {
        skState.tembusan = parsed.tembusan.map(cleanSKTembusanItem).filter(Boolean);
    }
    if (Array.isArray(parsed.lampirans)) {
        skState.lampirans = parsed.lampirans.map(function (lp) {
            return {
                judul: cleanLampiranJudul(lp.judul || ''),
                intro: stripHtmlAndMarkdown(lp.intro || ''),
                orientation: 'portrait',
                tables: sanitizeTablesFromAI(lp.tables),
                outro: stripHtmlAndMarkdown(lp.outro || '')
            };
        });
    }
}

function applyNewBookJsonToState(bk, parsed, docTypeKey) {
    if (!parsed || typeof parsed !== 'object') {
        throw new Error('Struktur JSON dokumen tidak sesuai format.');
    }
    if (parsed.judul) {
        var cleanJ = stripHtmlAndMarkdown(parsed.judul).toUpperCase();
        if (cleanJ) bk.judul = cleanJ;
    }
    if (parsed.subjudul !== undefined) {
        bk.subjudul = stripHtmlAndMarkdown(parsed.subjudul || '');
    }
    if (parsed.kataPengantar) {
        bk.kataPengantar = stripHtmlAndMarkdown(parsed.kataPengantar);
    }

    var stdTitles = STANDARD_BOOK_SYSTEMATICS[docTypeKey] || null;
    if (Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
        var rawChapters = parsed.chapters.filter(function (c) { return c && typeof c === 'object'; });
        var finalChapters = [];

        if (stdTitles && stdTitles.length > 0) {
            for (var si = 0; si < stdTitles.length; si++) {
                var stdTitle = stdTitles[si];
                var matched = rawChapters[si] || null;
                if (!matched || cleanChapterJudul(matched.judul || '').indexOf(stdTitle.split(' ')[0]) === -1) {
                    for (var rj = 0; rj < rawChapters.length; rj++) {
                        if (cleanChapterJudul(rawChapters[rj].judul || '') === stdTitle) {
                            matched = rawChapters[rj];
                            break;
                        }
                    }
                }
                var subs = [];
                if (matched && Array.isArray(matched.subs)) {
                    for (var s = 0; s < matched.subs.length; s++) {
                        var sb = matched.subs[s];
                        if (!sb || typeof sb !== 'object') continue;
                        subs.push({
                            judul: cleanSubChapterJudul(sb.judul || 'Sub-BAB'),
                            isi: stripHtmlAndMarkdown(sb.isi || ''),
                            orientation: 'inherit',
                            tables: sanitizeTablesFromAI(sb.tables)
                        });
                    }
                }
                finalChapters.push({
                    judul: stdTitle,
                    intro: matched ? stripHtmlAndMarkdown(matched.intro || '') : '',
                    orientation: 'portrait',
                    subs: subs
                });
            }
        } else {
            for (var i = 0; i < rawChapters.length; i++) {
                var ch = rawChapters[i];
                var subs2 = [];
                if (Array.isArray(ch.subs)) {
                    for (var s2 = 0; s2 < ch.subs.length; s2++) {
                        var sb2 = ch.subs[s2];
                        if (!sb2 || typeof sb2 !== 'object') continue;
                        subs2.push({
                            judul: cleanSubChapterJudul(sb2.judul || 'Sub-BAB'),
                            isi: stripHtmlAndMarkdown(sb2.isi || ''),
                            orientation: 'inherit',
                            tables: sanitizeTablesFromAI(sb2.tables)
                        });
                    }
                }
                finalChapters.push({
                    judul: cleanChapterJudul(ch.judul || ('BAB ' + getRoman(i))),
                    intro: stripHtmlAndMarkdown(ch.intro || ''),
                    orientation: 'portrait',
                    subs: subs2
                });
            }
        }

        if (finalChapters.length > 0) bk.chapters = finalChapters;
    }

    if (Array.isArray(parsed.lampirans)) {
        bk.lampirans = parsed.lampirans.map(function (lp, idx) {
            return {
                judul: cleanLampiranJudul(lp.judul || ('LAMPIRAN ' + (idx + 1))),
                intro: stripHtmlAndMarkdown(lp.intro || ''),
                orientation: 'portrait',
                tables: sanitizeTablesFromAI(lp.tables),
                outro: stripHtmlAndMarkdown(lp.outro || '')
            };
        });
    }
}

// ==========================================================================
// 1. MODAL GLOBAL — TAB 1: BUAT DOKUMEN BARU
// ==========================================================================

async function aiGenerateFullDocument() {
    if (aiBusy) return;
    var docType = (document.getElementById('aiCreateDocType').value || 'sk');
    var titleInput = (document.getElementById('aiCreateTitle').value || '').trim();
    var extra = (document.getElementById('aiCreatePrompt').value || '').trim();
    var id = getIdentityData();

    if (!titleInput && !extra && !aiRefFileState) {
        setAIStatus('error', 'Mohon isi Judul/Topik Dokumen, instruksi, atau unggah berkas referensi terlebih dahulu.', 'global');
        return;
    }

    setAIBusyState(true);

    try {
        if (docType === 'sk') {
            setAIStatus('loading', 'AI sedang menyusun isi SK Kepala Puskesmas sesuai format baku...', 'global');
            var promptSK =
                'Buatkan isi LENGKAP Keputusan Kepala ' + id.puskesmas + ' Tahun ' + getDefaultYear() + ' dengan judul/topik: "' + (titleInput || 'Sesuaikan dengan berkas referensi/instruksi') + '".\n' +
                (extra ? 'Instruksi tambahan pengguna: ' + extra + '\n' : '') +
                '\n' + SK_CREATE_RULES;

            var resSK = await callAIWorker(buildPuskesmasSystemPrompt(), promptSK, aiRefFileState, true);
            var parsedSK = parseAIJson(resSK.text, resSK.finishReason);

            setDocMode('sk');
            applyNewSKJsonToState(parsedSK);
            loadSKFormFromState();
            clearPreviewFocusRing();
            updatePreview();
            refreshAICurrentDocSummary();
            setAIStatus('success', 'SK Kepala Puskesmas selesai disusun via ' + formatProviderLabel(resSK) + '. Tutup modal untuk melihat hasil.', 'global');
        } else {
            var targetMode = (docType === 'panduan') ? 'panduan' : 'pedoman';
            var kindText = (docType === 'panduan') ? 'PANDUAN' : 'PEDOMAN';
            var babList = STANDARD_BOOK_SYSTEMATICS[docType] || STANDARD_BOOK_SYSTEMATICS.panduan;

            setAIStatus('loading', 'AI sedang menyusun isi ' + kindText + ' sesuai sistematika baku...', 'global');
            var promptBook =
                'Buatkan isi LENGKAP dokumen ' + kindText + ' Akreditasi Puskesmas Tahun ' + getDefaultYear() + ' untuk ' + id.puskesmas + ' dengan judul/topik: "' + (titleInput || 'Sesuaikan dengan berkas referensi/instruksi') + '".\n' +
                'WAJIB menyusun persis ' + babList.length + ' BAB dengan urutan judul baku berikut: ' + babList.join('; ') + '.\n' +
                (extra ? 'Instruksi tambahan pengguna: ' + extra + '\n' : '') +
                '\n' + BOOK_CREATE_RULES;

            var resBk = await callAIWorker(buildPuskesmasSystemPrompt(), promptBook, aiRefFileState, true);
            var parsedBk = parseAIJson(resBk.text, resBk.finishReason);

            setDocMode(targetMode);
            var bk = getActiveBook();
            applyNewBookJsonToState(bk, parsedBk, docType);
            loadBookFormFromState();
            clearPreviewFocusRing();
            updatePreview();
            refreshAICurrentDocSummary();
            setAIStatus('success', kindText + ' selesai disusun via ' + formatProviderLabel(resBk) + '. Anda dapat menyempurnakan tiap BAB secara lebih mendalam menggunakan tombol "AI BAB" di sidebar.', 'global');
        }
    } catch (err) {
        setAIStatus('error', err.message || String(err), 'global');
    } finally {
        setAIBusyState(false);
    }
}

// ==========================================================================
// 2. MODAL GLOBAL — TAB 2: REVISI DOKUMEN AKTIF (PATCH TERSTRUKTUR + DIFF)
// ==========================================================================

function applySKRevisionPatch(patch) {
    var changed = [];
    if (!patch || typeof patch !== 'object') return changed;

    if (typeof patch.judul === 'string' && patch.judul.trim()) {
        var newJ = cleanSKJudul(patch.judul);
        if (newJ && newJ !== skState.judul) {
            skState.judul = newJ;
            changed.push('Judul SK');
        }
    }

    if (Array.isArray(patch.menimbang) && patch.menimbang.length > 0) {
        var mList = patch.menimbang.map(cleanSKMenimbangItem).filter(Boolean);
        if (mList.length > 0 && JSON.stringify(mList) !== JSON.stringify(skState.menimbang)) {
            skState.menimbang = mList;
            changed.push('Menimbang');
        }
    }
    if (Array.isArray(patch.updateMenimbang)) {
        for (var um = 0; um < patch.updateMenimbang.length; um++) {
            var itemM = patch.updateMenimbang[um];
            if (!itemM || typeof itemM.index !== 'number') continue;
            var txtM = cleanSKMenimbangItem(itemM.text || itemM.isi || '');
            if (txtM && itemM.index >= 0 && itemM.index < skState.menimbang.length && skState.menimbang[itemM.index] !== txtM) {
                skState.menimbang[itemM.index] = txtM;
                changed.push('Menimbang (' + getAlphaLabel(itemM.index) + ')');
            }
        }
    }

    if (Array.isArray(patch.mengingat) && patch.mengingat.length > 0) {
        var gList = patch.mengingat.map(cleanSKListSemicolon).filter(Boolean);
        if (gList.length > 0 && JSON.stringify(gList) !== JSON.stringify(skState.mengingat)) {
            skState.mengingat = gList;
            changed.push('Mengingat');
        }
    }
    if (Array.isArray(patch.updateMengingat)) {
        for (var ug = 0; ug < patch.updateMengingat.length; ug++) {
            var itemG = patch.updateMengingat[ug];
            if (!itemG || typeof itemG.index !== 'number') continue;
            var txtG = cleanSKListSemicolon(itemG.text || itemG.isi || '');
            if (txtG && itemG.index >= 0 && itemG.index < skState.mengingat.length && skState.mengingat[itemG.index] !== txtG) {
                skState.mengingat[itemG.index] = txtG;
                changed.push('Mengingat (' + (itemG.index + 1) + ')');
            }
        }
    }

    if (Array.isArray(patch.memperhatikan)) {
        var mpList = patch.memperhatikan.map(cleanSKListSemicolon).filter(Boolean);
        if (JSON.stringify(mpList) !== JSON.stringify(skState.memperhatikan)) {
            skState.memperhatikan = mpList;
            if (mpList.length > 0) skState.showMemperhatikan = true;
            changed.push('Memperhatikan');
        }
    }

    if (Array.isArray(patch.diktum) && patch.diktum.length > 0) {
        var dList = patch.diktum.map(cleanSKDiktumItem).filter(Boolean);
        if (dList.length > 0 && JSON.stringify(dList) !== JSON.stringify(skState.diktum)) {
            skState.diktum = dList;
            changed.push('Diktum');
        }
    }
    if (Array.isArray(patch.updateDiktum)) {
        for (var ud = 0; ud < patch.updateDiktum.length; ud++) {
            var itemD = patch.updateDiktum[ud];
            if (!itemD || typeof itemD.index !== 'number') continue;
            var txtD = cleanSKDiktumItem(itemD.text || itemD.isi || '');
            if (txtD && itemD.index >= 0 && itemD.index < skState.diktum.length && skState.diktum[itemD.index] !== txtD) {
                skState.diktum[itemD.index] = txtD;
                changed.push('Diktum ' + getDiktumLabel(itemD.index));
            }
        }
    }

    if (Array.isArray(patch.tembusan)) {
        var tList = patch.tembusan.map(cleanSKTembusanItem).filter(Boolean);
        if (JSON.stringify(tList) !== JSON.stringify(skState.tembusan)) {
            skState.tembusan = tList;
            changed.push('Tembusan');
        }
    }

    if (Array.isArray(patch.updateLampirans)) {
        for (var ul = 0; ul < patch.updateLampirans.length; ul++) {
            var lpPatch = patch.updateLampirans[ul];
            if (!lpPatch || typeof lpPatch.index !== 'number') continue;
            var targetLp = skState.lampirans[lpPatch.index];
            if (!targetLp) continue;
            var lpBefore = JSON.stringify(targetLp);
            if (lpPatch.judul !== undefined) targetLp.judul = cleanLampiranJudul(lpPatch.judul);
            if (lpPatch.intro !== undefined) targetLp.intro = stripHtmlAndMarkdown(lpPatch.intro);
            if (lpPatch.outro !== undefined) targetLp.outro = stripHtmlAndMarkdown(lpPatch.outro);
            if (Array.isArray(lpPatch.tables)) targetLp.tables = sanitizeTablesFromAI(lpPatch.tables);
            if (JSON.stringify(targetLp) !== lpBefore) {
                changed.push('Lampiran ' + getRoman(lpPatch.index));
            }
        }
    }

    if (Array.isArray(patch.addLampirans) && patch.addLampirans.length > 0) {
        for (var al = 0; al < patch.addLampirans.length; al++) {
            var newLp = patch.addLampirans[al];
            if (!newLp || typeof newLp !== 'object') continue;
            skState.lampirans.push({
                judul: cleanLampiranJudul(newLp.judul || 'LAMPIRAN TAMBAHAN'),
                intro: stripHtmlAndMarkdown(newLp.intro || ''),
                orientation: 'portrait',
                tables: sanitizeTablesFromAI(newLp.tables),
                outro: stripHtmlAndMarkdown(newLp.outro || '')
            });
            changed.push('Tambah Lampiran ' + getRoman(skState.lampirans.length - 1));
        }
    }

    if (Array.isArray(patch.lampirans)) {
        var oldLamps = skState.lampirans || [];
        var mappedLamps = patch.lampirans.map(function (lp, idx) {
            var keepOrient = (oldLamps[idx] && oldLamps[idx].orientation) ? oldLamps[idx].orientation : 'portrait';
            return {
                judul: cleanLampiranJudul(lp.judul || ''),
                intro: stripHtmlAndMarkdown(lp.intro || ''),
                orientation: keepOrient,
                tables: sanitizeTablesFromAI(lp.tables),
                outro: stripHtmlAndMarkdown(lp.outro || '')
            };
        });
        if (JSON.stringify(mappedLamps) !== JSON.stringify(oldLamps)) {
            skState.lampirans = mappedLamps;
            changed.push('Lampiran SK');
        }
    }

    return changed;
}

function applyBookRevisionPatch(bk, patch) {
    var changed = [];
    if (!patch || typeof patch !== 'object') return changed;

    if (typeof patch.judul === 'string' && patch.judul.trim()) {
        var newJ = stripHtmlAndMarkdown(patch.judul).toUpperCase();
        if (newJ && newJ !== bk.judul) {
            bk.judul = newJ;
            changed.push('Judul Dokumen');
        }
    }

    if (typeof patch.subjudul === 'string') {
        var newSubJ = stripHtmlAndMarkdown(patch.subjudul);
        if (newSubJ !== bk.subjudul) {
            bk.subjudul = newSubJ;
            changed.push('Subjudul');
        }
    }

    if (typeof patch.kataPengantar === 'string' && patch.kataPengantar.trim()) {
        var newKP = stripHtmlAndMarkdown(patch.kataPengantar);
        if (newKP && newKP !== bk.kataPengantar) {
            bk.kataPengantar = newKP;
            changed.push('Kata Pengantar');
        }
    }

    if (Array.isArray(patch.updateSubs)) {
        for (var us = 0; us < patch.updateSubs.length; us++) {
            var sp = patch.updateSubs[us];
            if (!sp || typeof sp.chapterIndex !== 'number') continue;
            var chTarget = bk.chapters[sp.chapterIndex];
            if (!chTarget) continue;
            if (!chTarget.subs) chTarget.subs = [];

            var subIdx = (typeof sp.subIndex === 'number') ? sp.subIndex : -1;
            if (subIdx >= 0 && subIdx < chTarget.subs.length) {
                var sbObj = chTarget.subs[subIdx];
                var sbBefore = JSON.stringify(sbObj);
                if (sp.judul !== undefined) sbObj.judul = cleanSubChapterJudul(sp.judul);
                if (sp.isi !== undefined) sbObj.isi = stripHtmlAndMarkdown(sp.isi);
                if (Array.isArray(sp.tables)) sbObj.tables = sanitizeTablesFromAI(sp.tables);
                if (JSON.stringify(sbObj) !== sbBefore) {
                    changed.push('BAB ' + getRoman(sp.chapterIndex) + ' Sub-BAB ' + String.fromCharCode(65 + (subIdx % 26)));
                }
            } else if (sp.judul || sp.isi) {
                chTarget.subs.push({
                    judul: cleanSubChapterJudul(sp.judul || 'Sub-BAB Baru'),
                    isi: stripHtmlAndMarkdown(sp.isi || ''),
                    orientation: 'inherit',
                    tables: sanitizeTablesFromAI(sp.tables)
                });
                changed.push('Tambah Sub-BAB di BAB ' + getRoman(sp.chapterIndex));
            }
        }
    }

    if (Array.isArray(patch.updateChapters)) {
        for (var uc = 0; uc < patch.updateChapters.length; uc++) {
            var cp = patch.updateChapters[uc];
            if (!cp || typeof cp.index !== 'number') continue;
            var chObj = bk.chapters[cp.index];
            if (!chObj) continue;
            var chBefore = JSON.stringify(chObj);

            if (cp.judul !== undefined && String(cp.judul).trim()) {
                chObj.judul = cleanChapterJudul(cp.judul);
            }
            if (cp.intro !== undefined) {
                chObj.intro = stripHtmlAndMarkdown(cp.intro);
            }
            if (Array.isArray(cp.subs)) {
                var oldSubs = chObj.subs || [];
                chObj.subs = cp.subs.filter(function (x) { return x && typeof x === 'object'; }).map(function (sb, sIdx) {
                    var keepSubOrient = (oldSubs[sIdx] && oldSubs[sIdx].orientation) ? oldSubs[sIdx].orientation : 'inherit';
                    return {
                        judul: cleanSubChapterJudul(sb.judul || 'Sub-BAB'),
                        isi: stripHtmlAndMarkdown(sb.isi || ''),
                        orientation: keepSubOrient,
                        tables: sanitizeTablesFromAI(sb.tables)
                    };
                });
            }
            if (JSON.stringify(chObj) !== chBefore) {
                changed.push('BAB ' + getRoman(cp.index) + ' (' + chObj.judul + ')');
            }
        }
    }

    if (Array.isArray(patch.chapters) && patch.chapters.length > 0) {
        var oldChaps = bk.chapters || [];
        var mappedChaps = patch.chapters.filter(function (x) { return x && typeof x === 'object'; }).map(function (ch, idx) {
            var oldCh = oldChaps[idx] || {};
            var oldSubsList = oldCh.subs || [];
            var newSubs = Array.isArray(ch.subs) ? ch.subs.filter(function (x) { return x && typeof x === 'object'; }).map(function (sb, sIdx) {
                var keepSO = (oldSubsList[sIdx] && oldSubsList[sIdx].orientation) ? oldSubsList[sIdx].orientation : 'inherit';
                return {
                    judul: cleanSubChapterJudul(sb.judul || 'Sub-BAB'),
                    isi: stripHtmlAndMarkdown(sb.isi || ''),
                    orientation: keepSO,
                    tables: sanitizeTablesFromAI(sb.tables)
                };
            }) : [];
            return {
                judul: cleanChapterJudul(ch.judul || oldCh.judul || ('BAB ' + getRoman(idx))),
                intro: stripHtmlAndMarkdown(ch.intro || ''),
                orientation: oldCh.orientation || 'portrait',
                subs: newSubs
            };
        });
        if (mappedChaps.length > 0 && JSON.stringify(mappedChaps) !== JSON.stringify(oldChaps)) {
            bk.chapters = mappedChaps;
            changed.push('Isi BAB & Sub-BAB');
        }
    }

    if (Array.isArray(patch.updateLampirans)) {
        for (var ul = 0; ul < patch.updateLampirans.length; ul++) {
            var lpPatch = patch.updateLampirans[ul];
            if (!lpPatch || typeof lpPatch.index !== 'number') continue;
            var targetLp = bk.lampirans[lpPatch.index];
            if (!targetLp) continue;
            var lpBefore = JSON.stringify(targetLp);
            if (lpPatch.judul !== undefined) targetLp.judul = cleanLampiranJudul(lpPatch.judul);
            if (lpPatch.intro !== undefined) targetLp.intro = stripHtmlAndMarkdown(lpPatch.intro);
            if (lpPatch.outro !== undefined) targetLp.outro = stripHtmlAndMarkdown(lpPatch.outro);
            if (Array.isArray(lpPatch.tables)) targetLp.tables = sanitizeTablesFromAI(lpPatch.tables);
            if (JSON.stringify(targetLp) !== lpBefore) {
                changed.push('Lampiran ' + getRoman(lpPatch.index));
            }
        }
    }

    if (Array.isArray(patch.addLampirans) && patch.addLampirans.length > 0) {
        if (!bk.lampirans) bk.lampirans = [];
        for (var al = 0; al < patch.addLampirans.length; al++) {
            var newLp = patch.addLampirans[al];
            if (!newLp || typeof newLp !== 'object') continue;
            bk.lampirans.push({
                judul: cleanLampiranJudul(newLp.judul || 'LAMPIRAN TAMBAHAN'),
                intro: stripHtmlAndMarkdown(newLp.intro || ''),
                orientation: 'portrait',
                tables: sanitizeTablesFromAI(newLp.tables),
                outro: stripHtmlAndMarkdown(newLp.outro || '')
            });
            changed.push('Tambah Lampiran ' + getRoman(bk.lampirans.length - 1));
        }
    }

    if (Array.isArray(patch.lampirans)) {
        var oldBL = bk.lampirans || [];
        var mappedBL = patch.lampirans.map(function (lp, idx) {
            var keepO = (oldBL[idx] && oldBL[idx].orientation) ? oldBL[idx].orientation : 'portrait';
            return {
                judul: cleanLampiranJudul(lp.judul || ('LAMPIRAN ' + (idx + 1))),
                intro: stripHtmlAndMarkdown(lp.intro || ''),
                orientation: keepO,
                tables: sanitizeTablesFromAI(lp.tables),
                outro: stripHtmlAndMarkdown(lp.outro || '')
            };
        });
        if (JSON.stringify(mappedBL) !== JSON.stringify(oldBL)) {
            bk.lampirans = mappedBL;
            changed.push('Lampiran Dokumen');
        }
    }

    return changed;
}

function buildIndexedDocContextForRevision() {
    function clipText(str, maxLen) {
        var s = String(str || '');
        return s.length > maxLen ? (s.slice(0, maxLen) + ' ...[ringkas]') : s;
    }

    if (currentDocMode === 'sk') {
        return JSON.stringify({
            jenis: 'SK',
            judul: skState.judul,
            menimbang: (skState.menimbang || []).map(function (t, idx) { return { index: idx, text: t }; }),
            mengingat: (skState.mengingat || []).map(function (t, idx) { return { index: idx, text: t }; }),
            memperhatikan: (skState.memperhatikan || []).map(function (t, idx) { return { index: idx, text: t }; }),
            diktum: (skState.diktum || []).map(function (t, idx) { return { index: idx, text: t }; }),
            tembusan: skState.tembusan || [],
            lampirans: (skState.lampirans || []).map(function (lp, idx) {
                return {
                    index: idx,
                    judul: lp.judul || '',
                    intro: clipText(lp.intro, 1200),
                    tables: (lp.tables || []).map(function (tb) {
                        return { judul: tb.judul || '', cols: tb.cols || [], rows: (tb.rows || []).slice(0, 40) };
                    }),
                    outro: clipText(lp.outro, 800)
                };
            })
        });
    }

    var bk = getActiveBook();
    var buildBookObj = function (maxCharPerField, maxRowsPerTbl) {
        return {
            jenis: bk.docKind,
            judul: bk.judul,
            subjudul: bk.subjudul,
            kataPengantar: clipText(bk.kataPengantar, maxCharPerField),
            chapters: (bk.chapters || []).map(function (ch, cIdx) {
                return {
                    index: cIdx,
                    bab: 'BAB ' + getRoman(cIdx),
                    judul: ch.judul || '',
                    intro: clipText(ch.intro, maxCharPerField),
                    subs: (ch.subs || []).map(function (sb, sIdx) {
                        return {
                            subIndex: sIdx,
                            judul: sb.judul || '',
                            isi: clipText(sb.isi, maxCharPerField),
                            tables: (sb.tables || []).map(function (tb) {
                                return { judul: tb.judul || '', cols: tb.cols || [], rows: (tb.rows || []).slice(0, maxRowsPerTbl) };
                            })
                        };
                    })
                };
            }),
            lampirans: (bk.lampirans || []).map(function (lp, lIdx) {
                return {
                    index: lIdx,
                    judul: lp.judul || '',
                    intro: clipText(lp.intro, maxCharPerField),
                    tables: (lp.tables || []).map(function (tb) {
                        return { judul: tb.judul || '', cols: tb.cols || [], rows: (tb.rows || []).slice(0, maxRowsPerTbl) };
                    }),
                    outro: clipText(lp.outro, Math.floor(maxCharPerField / 2))
                };
            })
        };
    };

    var jsonStr = JSON.stringify(buildBookObj(1800, 25));
    if (jsonStr.length > 40000) jsonStr = JSON.stringify(buildBookObj(800, 12));
    if (jsonStr.length > 40000) jsonStr = JSON.stringify(buildBookObj(400, 6));
    return jsonStr;
}

function getCurrentDocSnapshotForDiff() {
    if (currentDocMode === 'sk') {
        return JSON.stringify({
            judul: skState.judul,
            menimbang: skState.menimbang,
            mengingat: skState.mengingat,
            memperhatikan: skState.memperhatikan,
            diktum: skState.diktum,
            tembusan: skState.tembusan,
            lampirans: skState.lampirans
        });
    }
    var bk = getActiveBook();
    return JSON.stringify({
        judul: bk.judul,
        subjudul: bk.subjudul,
        kataPengantar: bk.kataPengantar,
        chapters: bk.chapters,
        lampirans: bk.lampirans
    });
}

async function aiReviseCurrentDocument() {
    if (aiBusy) return;
    var userInstr = (document.getElementById('aiRevisePrompt').value || '').trim();

    if (!userInstr && !aiRefFileState) {
        setAIStatus('error', 'Mohon tulis instruksi revisi atau unggah berkas referensi terlebih dahulu.', 'global');
        return;
    }

    var docContextJson = buildIndexedDocContextForRevision();
    var beforeSnapshot = getCurrentDocSnapshotForDiff();
    var docLabel = (currentDocMode === 'sk') ? 'SK Kepala Puskesmas' : getActiveBook().docKind;
    var prompt = '';

    if (currentDocMode === 'sk') {
        prompt =
            'Anda bertugas MEREVISI ISI dokumen SK Kepala Puskesmas aktif di bawah ini sesuai instruksi pengguna.\n' +
            'PENTING: Kembalikan JSON PATCH yang HANYA memuat bagian-bagian yang benar-benar berubah/ditambah sesuai instruksi. WAJIB menghasilkan perubahan nyata!\n\n' +
            'DOKUMEN SK AKTIF SAAT INI:\n' + docContextJson + '\n\n' +
            'INSTRUKSI REVISI PENGGUNA:\n' + (userInstr || 'Sesuaikan isi SK dengan berkas referensi terlampir.') + '\n\n' +
            'ATURAN PENULISAN ISI SK:\n' +
            '- "judul": kapital semua, tanpa "KEPUTUSAN KEPALA..." atau "TENTANG".\n' +
            '- "menimbang" / "updateMenimbang": diawali "bahwa " (huruf kecil), tanpa "a."/"b.", diakhiri ";".\n' +
            '- "mengingat" / "updateMengingat": tanpa angka "1.", diakhiri ";".\n' +
            '- "diktum" / "updateDiktum": tanpa label "KESATU:"/"KEDUA:", diakhiri ".".\n' +
            '- "updateLampirans" / "addLampirans": "judul" tanpa awalan "LAMPIRAN I", jumlah kolom tiap baris tabel sama dengan panjang "cols".\n' +
            'SKEMA JSON PATCH (sertakan hanya properti yang berubah):\n' +
            '{"ringkasanPerubahan":"...","judul":"...","menimbang":["bahwa ...;"],"updateMenimbang":[{"index":0,"text":"bahwa ...;"}],"mengingat":["...;"],"updateMengingat":[{"index":0,"text":"...;"}],"memperhatikan":["...;"],"diktum":["..."],"updateDiktum":[{"index":0,"text":"..."}],"tembusan":[],"updateLampirans":[{"index":0,"judul":"...","intro":"...","tables":[{"judul":"...","cols":["No","..."],"rows":[["1","..."]]}],"outro":"..."}],"addLampirans":[{"judul":"...","intro":"...","tables":[],"outro":"..."}]}';
    } else {
        prompt =
            'Anda bertugas MEREVISI ISI dokumen ' + docLabel + ' aktif di bawah ini sesuai instruksi pengguna.\n' +
            'PENTING: Kembalikan JSON PATCH yang HANYA memuat bagian (BAB / Sub-BAB / Lampiran / Judul / Kata Pengantar) yang benar-benar berubah atau ditambah. ' +
            'Gunakan nilai "index" (0-based) dan "subIndex" (0-based) persis seperti pada dokumen aktif. WAJIB menghasilkan perubahan isi nyata!\n\n' +
            'DOKUMEN ' + docLabel + ' AKTIF SAAT INI:\n' + docContextJson + '\n\n' +
            'INSTRUKSI REVISI PENGGUNA:\n' + (userInstr || 'Sesuaikan isi dokumen dengan berkas referensi terlampir.') + '\n\n' +
            'ATURAN PENULISAN ISI:\n' +
            '- Teks polos tanpa HTML/CSS/markdown. "judul" BAB tanpa "BAB I"; "judul" Sub-BAB tanpa "A."/"1."; "judul" Lampiran tanpa "LAMPIRAN I".\n' +
            '- Revisi Sub-BAB gunakan "updateSubs"; revisi 1 BAB penuh gunakan "updateChapters"; revisi/tambah Lampiran gunakan "updateLampirans"/"addLampirans".\n' +
            'SKEMA JSON PATCH (sertakan hanya properti yang berubah):\n' +
            '{"ringkasanPerubahan":"...","judul":"...","subjudul":"...","kataPengantar":"...","updateSubs":[{"chapterIndex":0,"subIndex":0,"judul":"...","isi":"...","tables":[{"judul":"...","cols":["No","..."],"rows":[["1","..."]]}]}],"updateChapters":[{"index":0,"judul":"...","intro":"...","subs":[{"judul":"...","isi":"...","tables":[]}]}],"updateLampirans":[{"index":0,"judul":"...","intro":"...","tables":[],"outro":"..."}],"addLampirans":[{"judul":"...","intro":"...","tables":[],"outro":"..."}]}';
    }

    setAIBusyState(true);
    setAIStatus('loading', 'AI sedang memproses revisi ' + docLabel + '...', 'global');
    try {
        var res = await callAIWorker(buildPuskesmasSystemPrompt(), prompt, aiRefFileState, true);
        var patch = parseAIJson(res.text, res.finishReason);

        var changedParts = [];
        if (currentDocMode === 'sk') {
            changedParts = applySKRevisionPatch(patch);
        } else {
            changedParts = applyBookRevisionPatch(getActiveBook(), patch);
        }

        var afterSnapshot = getCurrentDocSnapshotForDiff();
        if (afterSnapshot === beforeSnapshot || changedParts.length === 0) {
            throw new Error('AI tidak menghasilkan perubahan pada isi dokumen. Coba tulis instruksi lebih spesifik (sebutkan BAB/Sub-BAB/Diktum/Lampiran yang ingin diubah).');
        }

        if (currentDocMode === 'sk') loadSKFormFromState();
        else loadBookFormFromState();

        clearPreviewFocusRing();
        updatePreview();
        refreshAICurrentDocSummary();

        var summaryNote = (patch && patch.ringkasanPerubahan) ? (' — ' + stripHtmlAndMarkdown(patch.ringkasanPerubahan)) : '';
        setAIStatus('success', 'Revisi diterapkan via ' + formatProviderLabel(res) + ' pada: ' + changedParts.join(', ') + summaryNote + '.', 'global');
    } catch (err) {
        setAIStatus('error', err.message || String(err), 'global');
    } finally {
        setAIBusyState(false);
    }
}

// ==========================================================================
// 3. MODAL AI PER-BAB (MEMBACA BAB SEBELUMNYA + NARASI + FILE ACUAN + TABEL)
// ==========================================================================

function buildPreviousChaptersContext(bk, targetIdx) {
    if (!bk || !bk.chapters || targetIdx <= 0) return '(Belum ada BAB sebelumnya — ini adalah BAB I).';

    function clip(s, maxLen) {
        var t = String(s || '').trim();
        return t.length > maxLen ? (t.slice(0, maxLen) + ' ...') : t;
    }

    var buildSummary = function (introMax, subMax, maxRows) {
        var arr = [];
        for (var i = 0; i < targetIdx; i++) {
            var ch = bk.chapters[i];
            if (!ch) continue;
            var subsOut = (ch.subs || []).map(function (sb, sIdx) {
                var tblSummaries = (sb.tables || []).map(function (tb) {
                    return {
                        judul: tb.judul || '',
                        cols: tb.cols || [],
                        sampleRows: (tb.rows || []).slice(0, maxRows)
                    };
                });
                return {
                    sub: String.fromCharCode(65 + (sIdx % 26)) + '. ' + (sb.judul || ''),
                    isi: clip(sb.isi, subMax),
                    tables: tblSummaries
                };
            });
            arr.push({
                bab: 'BAB ' + getRoman(i),
                judul: ch.judul || '',
                intro: clip(ch.intro, introMax),
                subs: subsOut
            });
        }
        return JSON.stringify(arr);
    };

    var out = buildSummary(900, 900, 6);
    if (out.length > 26000) out = buildSummary(450, 450, 3);
    if (out.length > 26000) out = buildSummary(250, 250, 1);
    return out;
}

async function aiGenerateSingleChapter() {
    if (aiBusy || currentDocMode === 'sk') return;
    var bk = getActiveBook();
    var chIdx = aiTargetBabIndex;
    var ch = bk.chapters && bk.chapters[chIdx];
    if (!ch) return;

    var narrative = (document.getElementById('aiBabNarrativeInput').value || '').trim();
    var allowTables = document.getElementById('aiBabAllowTables') ? document.getElementById('aiBabAllowTables').checked : true;
    var keepSubTitles = document.getElementById('aiBabKeepSubTitles') ? document.getElementById('aiBabKeepSubTitles').checked : true;
    var id = getIdentityData();
    var rom = getRoman(chIdx);
    var babNum = chIdx + 1;

    var prevContext = buildPreviousChaptersContext(bk, chIdx);
    var existingBabJson = JSON.stringify({
        bab: 'BAB ' + rom,
        judul: ch.judul || '',
        intro: ch.intro || '',
        subs: (ch.subs || []).map(function (sb) {
            return { judul: sb.judul || '', isi: sb.isi || '', tables: sb.tables || [] };
        })
    });

    var subRule = (keepSubTitles && ch.subs && ch.subs.length > 0)
        ? ('PERTAHANKAN daftar Sub-BAB yang sudah ada (' + ch.subs.map(function (s) { return '"' + s.judul + '"'; }).join(', ') + '), lengkapi/perdalam isinya, dan boleh menambah Sub-BAB baru hanya jika benar-benar diminta narasi pengguna.')
        : 'Rancang 2-5 Sub-BAB yang sistematis, operasional, dan sesuai standar akreditasi Puskesmas untuk BAB ini.';

    var tableRule = allowTables
        ? ('WAJIB membuat tabel operasional terstruktur (matriks/standar/jadwal/indikator/alur) pada Sub-BAB yang tepat jika materi memang lebih jelas disajikan dalam bentuk tabel. Beri judul tabel mengikuti nomor BAB ini (contoh: "Tabel ' + babNum + '.1 ...", "Tabel ' + babNum + '.2 ..."). Pastikan jumlah sel tiap baris SAMA PERSIS dengan panjang "cols".')
        : 'Tidak perlu membuat tabel; susun seluruh materi dalam paragraf dan daftar bernomor yang rapi.';

    var prompt =
        'Susun dan sempurnakan isi lengkap KHUSUS untuk BAB ' + rom + ' ("' + (ch.judul || '') + '") pada dokumen ' + bk.docKind + ' berjudul "' + (bk.judul || '') + '" (Subjudul: "' + (bk.subjudul || '') + '") milik ' + id.puskesmas + ' Tahun ' + (bk.tahunCover || getDefaultYear()) + '.\n\n' +
        '1. KONTEKS ISI BAB-BAB SEBELUMNYA (WAJIB DIPATUHI AGAR ISTILAH, PERAN PETUGAS, KLASTER, & ALUR KONSISTEN):\n' + prevContext + '\n\n' +
        '2. KONDISI SAAT INI PADA BAB ' + rom + ':\n' + existingBabJson + '\n\n' +
        '3. NARASI / ARAHAN KHUSUS PENGGUNA UNTUK BAB ' + rom + ':\n' + (narrative || 'Susun isi BAB ' + rom + ' secara komprehensif, mendalam, operasional, dan siap audit akreditasi Puskesmas mengacu pada BAB sebelumnya serta file acuan bila terlampir.') + '\n\n' +
        'ATURAN PENYUSUNAN:\n' +
        '- ' + subRule + '\n' +
        '- ' + tableRule + '\n' +
        '- Jangan mengubah judul BAB baku ("' + (ch.judul || '') + '") kecuali pengguna secara eksplisit meminta.\n' +
        '- Gunakan teks polos tanpa HTML/CSS/markdown. Pada "judul" Sub-BAB jangan tulis awalan "A."/"1." karena penomoran otomatis. Boleh memakai daftar bernomor "1. ", "a. " yang dipisahkan "\\n".\n' +
        'SKEMA JSON WAJIB:\n' +
        '{"ringkasan":"...","intro":"...","subs":[{"judul":"...","isi":"...","tables":[{"judul":"Tabel ' + babNum + '.1 ...","cols":["No","..."],"rows":[["1","..."]]}]}]}';

    setAIBusyState(true);
    setAIStatus('loading', 'AI sedang menyusun BAB ' + rom + ' (' + ch.judul + ') mengacu pada BAB sebelumnya & acuan Anda...', 'bab');

    try {
        var res = await callAIWorker(buildPuskesmasSystemPrompt(), prompt, aiBabRefFileState, true);
        var parsed = parseAIJson(res.text, res.finishReason);

        if (!parsed || typeof parsed !== 'object') {
            throw new Error('Keluaran AI untuk BAB ' + rom + ' tidak valid.');
        }

        // Pertahankan orientasi BAB dan Sub-BAB yang sudah ada (AI hanya mengubah isi)
        var oldSubs = ch.subs || [];
        if (parsed.intro !== undefined) {
            ch.intro = stripHtmlAndMarkdown(parsed.intro || '');
        }
        if (Array.isArray(parsed.subs)) {
            ch.subs = parsed.subs.filter(function (x) { return x && typeof x === 'object'; }).map(function (sb, sIdx) {
                var keepSubOrient = (oldSubs[sIdx] && oldSubs[sIdx].orientation) ? oldSubs[sIdx].orientation : 'inherit';
                return {
                    judul: cleanSubChapterJudul(sb.judul || 'Sub-BAB'),
                    isi: stripHtmlAndMarkdown(sb.isi || ''),
                    orientation: keepSubOrient,
                    tables: allowTables ? sanitizeTablesFromAI(sb.tables) : []
                };
            });
        }

        var totalTables = 0;
        for (var t = 0; t < (ch.subs || []).length; t++) {
            totalTables += (ch.subs[t].tables || []).length;
        }

        renderBookChaptersBuilder();
        activePreviewFocusKey = 'book-bab-' + chIdx;
        updatePreview();
        applyPreviewFocusHighlight(true);

        var infoMsg = 'BAB ' + rom + ' berhasil disusun via ' + formatProviderLabel(res) +
            ' (' + (ch.subs || []).length + ' Sub-BAB, ' + totalTables + ' Tabel).';
        if (parsed.ringkasan) infoMsg += ' ' + stripHtmlAndMarkdown(parsed.ringkasan);
        setAIStatus('success', infoMsg, 'bab');
    } catch (err) {
        setAIStatus('error', err.message || String(err), 'bab');
    } finally {
        setAIBusyState(false);
    }
}
