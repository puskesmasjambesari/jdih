// ==========================================================================
// KAP & KAK Akreditasi Puskesmas Builder Pro v1.2 by Anwar Hidayat
// Modul 4/4: Simpan & Upload CSV v1.2 (Kompatibel v1.0/v1.1) +
//            AI Gemini Assistant via Cloudflare Workers Proxy Aman
//            (Mendukung Buat Baru, Revisi Parsial/Penuh, Upload File Acuan
//             PDF/Word/Excel/CSV/TXT/Gambar, & Undo 1-Klik)
// ==========================================================================

// ==========================================================================
// BAGIAN A: SIMPAN & UPLOAD CSV TERSTRUKTUR v1.2 (UTUH KAP & KAK)
// ==========================================================================

function csvEscape(val) {
    var s = String(val === undefined || val === null ? '' : val);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}

function csvRow(cols) {
    return cols.map(csvEscape).join(',');
}

function parseCSV(text) {
    if (!text) return [];
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = [], row = [], cur = '', inQuotes = false;

    for (var i = 0; i < text.length; i++) {
        var ch = text[i], next = text[i + 1];
        if (inQuotes) {
            if (ch === '"' && next === '"') { cur += '"'; i++; }
            else if (ch === '"') { inQuotes = false; }
            else { cur += ch; }
        } else {
            if (ch === '"') { inQuotes = true; }
            else if (ch === ',') { row.push(cur); cur = ''; }
            else if (ch === '\r' && next === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; i++; }
            else if (ch === '\n' || ch === '\r') { row.push(cur); rows.push(row); row = []; cur = ''; }
            else { cur += ch; }
        }
    }
    if (cur.length > 0 || row.length > 0) { row.push(cur); rows.push(row); }
    return rows;
}

function sanitizeFilename(name) {
    return String(name || 'Dokumen')
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
}

function trimTrailingEmpty(arr, minLen) {
    var out = arr.slice();
    while (out.length > minLen && out[out.length - 1] === '') out.pop();
    return out;
}

function saveToCSV() {
    var ka = getActiveKA();
    var lines = [];
    lines.push(csvRow(['TIPE', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9']));

    var metaPairs = [
        ['app', 'KAP_KAK_BuilderPro_v1.2'],
        ['docMode', currentDocMode],
        ['paperSize', currentPaperSize],
        ['fontFamily', currentFontFamily],
        ['fontSize', String(currentFontSize)],
        ['lineSpacing', currentLineSpacing],
        ['previewZoom', currentPreviewZoom],
        ['cfgPemda', document.getElementById('cfgPemda').value],
        ['cfgDinas', document.getElementById('cfgDinas').value],
        ['cfgPuskesmas', document.getElementById('cfgPuskesmas').value],
        ['cfgAlamat1', document.getElementById('cfgAlamat1').value],
        ['cfgAlamat2', document.getElementById('cfgAlamat2').value],
        ['cfgKota', document.getElementById('cfgKota').value],
        ['cfgKaPuskesmas', document.getElementById('cfgKaPuskesmas').value],
        ['cfgNipKa', document.getElementById('cfgNipKa').value]
    ];
    for (var m = 0; m < metaPairs.length; m++) {
        lines.push(csvRow(['META', metaPairs[m][0], metaPairs[m][1]]));
    }

    var kaMeta = [
        ['judul', ka.judul],
        ['subjudul', ka.subjudul],
        ['kodeDepan', ka.kodeDepan],
        ['noUrut', ka.noUrut],
        ['kodeUnit', ka.kodeUnit],
        ['tahun', ka.tahun],
        ['nomorLengkap', ka.nomorLengkap],
        ['isManualNomor', ka.isManualNomor ? '1' : '0'],
        ['tahunAnggaran', ka.tahunAnggaran],
        ['tanggal', ka.tanggal],
        ['klaster', ka.klaster],
        ['sumberDana', ka.sumberDana],
        ['penyusun', ka.penyusun],
        ['jabatanPenyusun', ka.jabatanPenyusun],
        ['namaPenyusun', ka.namaPenyusun],
        ['nipPenyusun', ka.nipPenyusun],
        ['headingStyle', ka.headingStyle || 'huruf'],
        ['showCover', ka.showCover ? '1' : '0'],
        ['showKop', ka.showKop ? '1' : '0'],
        ['showPengesahan', ka.showPengesahan ? '1' : '0'],
        ['showDaftarIsi', ka.showDaftarIsi ? '1' : '0'],
        ['showRingkasan', ka.showRingkasan ? '1' : '0'],
        ['showTtdAkhir', ka.showTtdAkhir ? '1' : '0'],
        ['babNewPage', ka.babNewPage ? '1' : '0'],
        ['showFooter', ka.showFooter ? '1' : '0']
    ];
    for (var km = 0; km < kaMeta.length; km++) {
        lines.push(csvRow(['KA_META', kaMeta[km][0], kaMeta[km][1]]));
    }

    var rk = ka.ringkasan || {};
    var rkFields = ['why', 'whatOutput', 'who', 'whom', 'when', 'where', 'how', 'budget'];
    for (var rkIdx = 0; rkIdx < rkFields.length; rkIdx++) {
        lines.push(csvRow(['KA_RINGKASAN', rkFields[rkIdx], rk[rkFields[rkIdx]] || '']));
    }

    var sections = ka.sections || [];
    for (var i = 0; i < sections.length; i++) {
        var sec = sections[i];
        lines.push(csvRow(['KA_SEC', String(i), sec.judul || '', sec.intro || '', normalizeOrientation(sec.orientation, false), sec.role || 'normal']));

        var secTbls = sec.tables || [];
        for (var st0 = 0; st0 < secTbls.length; st0++) {
            var tb0 = secTbls[st0];
            lines.push(csvRow(['KA_SEC_TBL_HEAD', String(i), String(st0), tb0.judul || ''].concat(tb0.cols || [])));
            var rows0 = tb0.rows || [];
            for (var sr0 = 0; sr0 < rows0.length; sr0++) {
                lines.push(csvRow(['KA_SEC_TBL_ROW', String(i), String(st0), ''].concat(rows0[sr0] || [])));
            }
        }

        var subs = sec.subs || [];
        for (var s = 0; s < subs.length; s++) {
            var sub = subs[s];
            lines.push(csvRow(['KA_SUB', String(i), String(s), sub.judul || '', sub.isi || '', normalizeOrientation(sub.orientation, true)]));
            var subTbls = sub.tables || [];
            for (var st = 0; st < subTbls.length; st++) {
                var stb = subTbls[st];
                lines.push(csvRow(['KA_SUB_TBL_HEAD', String(i), String(s), String(st), stb.judul || ''].concat(stb.cols || [])));
                var sRows = stb.rows || [];
                for (var sr = 0; sr < sRows.length; sr++) {
                    lines.push(csvRow(['KA_SUB_TBL_ROW', String(i), String(s), String(st), ''].concat(sRows[sr] || [])));
                }
            }
        }
    }

    var jm = ka.jadwalModule || { enabled: false, mode: 'gantt12', orientation: 'landscape', judul: '', rows: [] };
    lines.push(csvRow(['KA_JADWAL_META', jm.enabled ? '1' : '0', jm.mode || 'gantt12', normalizeOrientation(jm.orientation, false), jm.judul || '']));
    for (var ji = 0; ji < (jm.rows || []).length; ji++) {
        var jr = jm.rows[ji];
        var mMask = (jr.months || []).slice(0, 12).map(function (b) { return b ? '1' : '0'; }).join('');
        lines.push(csvRow(['KA_JADWAL_ROW', jr.kegiatan || '', jr.sasaran || '', jr.pelaksana || '', jr.lokasi || '', jr.frekuensi || '', jr.tanggalWaktu || '', mMask, jr.output || '']));
    }

    var rm = ka.rabModule || { enabled: false, orientation: 'landscape', judul: '', catatan: '', rows: [] };
    lines.push(csvRow(['KA_RAB_META', rm.enabled ? '1' : '0', normalizeOrientation(rm.orientation, false), rm.judul || '', rm.catatan || '']));
    for (var ri = 0; ri < (rm.rows || []).length; ri++) {
        var rr = rm.rows[ri];
        lines.push(csvRow(['KA_RAB_ROW', rr.uraian || '', String(rr.volume || 0), rr.satuan || '', String(rr.frekuensi || 0), rr.satuanFrek || '', String(rr.hargaSatuan || 0), rr.sumberDana || '']));
    }

    var lamps = ka.lampirans || [];
    for (var li = 0; li < lamps.length; li++) {
        var lp = lamps[li];
        lines.push(csvRow(['KA_LAMP', String(li), lp.judul || '', lp.intro || '', lp.outro || '', normalizeOrientation(lp.orientation, false)]));
        var lTbls = lp.tables || [];
        for (var lt = 0; lt < lTbls.length; lt++) {
            var ltb = lTbls[lt];
            lines.push(csvRow(['KA_LAMP_TBL_HEAD', String(li), String(lt), ltb.judul || ''].concat(ltb.cols || [])));
            var lRows = ltb.rows || [];
            for (var lr = 0; lr < lRows.length; lr++) {
                lines.push(csvRow(['KA_LAMP_TBL_ROW', String(li), String(lt), ''].concat(lRows[lr] || [])));
            }
        }
    }

    var filenameBase = ka.shortKind + ' - ' + (ka.judul || getTodayISO());
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = sanitizeFilename(filenameBase) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function uploadFromCSV(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function (e) {
        try {
            var rows = parseCSV(e.target.result);
            if (!rows || rows.length < 2) {
                alert('Berkas CSV kosong atau format tidak dikenali.');
                return;
            }

            var meta = {}, kaMeta = {}, rk = {};
            var secMap = {}, secOrder = [];
            var lampMap = {}, lampOrder = [];
            var jadwalMeta = null, jadwalRows = [];
            var rabMeta = null, rabRows = [];
            var valid = false;

            function ensureTable(holder, tKey) {
                if (!holder.tablesMap[tKey]) {
                    holder.tablesMap[tKey] = { judul: '', cols: [], rows: [] };
                    holder.tablesOrder.push(tKey);
                }
                return holder.tablesMap[tKey];
            }

            function ensureLamp(key) {
                if (!lampMap[key]) {
                    lampMap[key] = { judul: '', intro: '', outro: '', orientation: 'portrait', tablesMap: {}, tablesOrder: [] };
                    lampOrder.push(key);
                }
                return lampMap[key];
            }

            for (var r = 0; r < rows.length; r++) {
                var c = rows[r];
                var tipe = (c[0] || '').trim().toUpperCase();

                if (tipe === 'META' && c[1]) { meta[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'KA_META' && c[1]) { kaMeta[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'KA_RINGKASAN' && c[1]) { rk[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'KA_SEC') {
                    var sKey = c[1] || String(secOrder.length);
                    secMap[sKey] = {
                        judul: c[2] || '',
                        intro: c[3] || '',
                        orientation: normalizeOrientation(c[4], false),
                        role: c[5] || 'normal',
                        tablesMap: {},
                        tablesOrder: [],
                        subsMap: {},
                        subsOrder: []
                    };
                    secOrder.push(sKey);
                    valid = true;
                }
                else if (tipe === 'KA_SEC_TBL_HEAD') {
                    var pSecH = secMap[c[1]];
                    if (pSecH) {
                        var tbH0 = ensureTable(pSecH, c[2] || '0');
                        tbH0.judul = c[3] || '';
                        tbH0.cols = trimTrailingEmpty(c.slice(4), 1);
                    }
                    valid = true;
                }
                else if (tipe === 'KA_SEC_TBL_ROW') {
                    var pSecR = secMap[c[1]];
                    if (pSecR) {
                        var tbR0 = ensureTable(pSecR, c[2] || '0');
                        var colLen0 = Math.max(1, tbR0.cols.length);
                        tbR0.rows.push(c.slice(4, 4 + colLen0));
                    }
                    valid = true;
                }
                else if (tipe === 'KA_SUB') {
                    var pSec = secMap[c[1]];
                    if (pSec) {
                        var subKey = c[2] || String(pSec.subsOrder.length);
                        pSec.subsMap[subKey] = {
                            judul: c[3] || '',
                            isi: c[4] || '',
                            orientation: normalizeOrientation(c[5], true),
                            tablesMap: {},
                            tablesOrder: []
                        };
                        pSec.subsOrder.push(subKey);
                    }
                    valid = true;
                }
                else if (tipe === 'KA_SUB_TBL_HEAD') {
                    var pSecSH = secMap[c[1]];
                    var pSubSH = pSecSH && pSecSH.subsMap[c[2]];
                    if (pSubSH) {
                        var stbH = ensureTable(pSubSH, c[3] || '0');
                        stbH.judul = c[4] || '';
                        stbH.cols = trimTrailingEmpty(c.slice(5), 1);
                    }
                    valid = true;
                }
                else if (tipe === 'KA_SUB_TBL_ROW') {
                    var pSecSR = secMap[c[1]];
                    var pSubSR = pSecSR && pSecSR.subsMap[c[2]];
                    if (pSubSR) {
                        var stbR = ensureTable(pSubSR, c[3] || '0');
                        var sColLen = Math.max(1, stbR.cols.length);
                        stbR.rows.push(c.slice(5, 5 + sColLen));
                    }
                    valid = true;
                }
                else if (tipe === 'KA_JADWAL_META') {
                    jadwalMeta = {
                        enabled: c[1] === '1',
                        mode: c[2] === 'detail' ? 'detail' : 'gantt12',
                        orientation: normalizeOrientation(c[3], false),
                        judul: c[4] || ''
                    };
                    valid = true;
                }
                else if (tipe === 'KA_JADWAL_ROW') {
                    var mask = String(c[7] || '');
                    var months = [];
                    for (var mi = 0; mi < 12; mi++) months.push(mask.charAt(mi) === '1');
                    jadwalRows.push({
                        kegiatan: c[1] || '',
                        sasaran: c[2] || '',
                        pelaksana: c[3] || '',
                        lokasi: c[4] || '',
                        frekuensi: c[5] || '',
                        tanggalWaktu: c[6] || '',
                        months: months,
                        output: c[8] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'KA_RAB_META') {
                    rabMeta = {
                        enabled: c[1] === '1',
                        orientation: normalizeOrientation(c[2], false),
                        judul: c[3] || '',
                        catatan: c[4] || ''
                    };
                    valid = true;
                }
                else if (tipe === 'KA_RAB_ROW') {
                    rabRows.push({
                        uraian: c[1] || '',
                        volume: parseFloat(c[2]) || 0,
                        satuan: c[3] || '',
                        frekuensi: parseFloat(c[4]) || 0,
                        satuanFrek: c[5] || '',
                        hargaSatuan: parseFloat(c[6]) || 0,
                        sumberDana: c[7] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'KA_LAMP') {
                    var lpObj = ensureLamp(c[1] || String(lampOrder.length));
                    lpObj.judul = c[2] || '';
                    lpObj.intro = c[3] || '';
                    lpObj.outro = c[4] || '';
                    lpObj.orientation = normalizeOrientation(c[5], false);
                    valid = true;
                }
                else if (tipe === 'KA_LAMP_TBL_HEAD') {
                    var lpH = ensureLamp(c[1] || '0');
                    var ltbH = ensureTable(lpH, c[2] || '0');
                    ltbH.judul = c[3] || '';
                    ltbH.cols = trimTrailingEmpty(c.slice(4), 1);
                    valid = true;
                }
                else if (tipe === 'KA_LAMP_TBL_ROW') {
                    var lpR = ensureLamp(c[1] || '0');
                    var ltbR = ensureTable(lpR, c[2] || '0');
                    var lColLen = Math.max(1, ltbR.cols.length);
                    ltbR.rows.push(c.slice(4, 4 + lColLen));
                    valid = true;
                }
            }

            if (!valid) {
                alert('Berkas CSV bukan format ekspor KAP & KAK Builder Pro.');
                return;
            }

            var idFields = ['cfgPemda', 'cfgDinas', 'cfgPuskesmas', 'cfgAlamat1', 'cfgAlamat2', 'cfgKota', 'cfgKaPuskesmas', 'cfgNipKa'];
            for (var i = 0; i < idFields.length; i++) {
                if (meta[idFields[i]] !== undefined) {
                    var el = document.getElementById(idFields[i]);
                    if (el) el.value = meta[idFields[i]];
                }
            }

            if (meta.docMode === 'kap' || meta.docMode === 'kak') currentDocMode = meta.docMode;
            if (meta.paperSize && PAPER_SIZES[meta.paperSize]) {
                currentPaperSize = meta.paperSize;
                applyPaperSizeStyles(currentPaperSize);
                var pBtns = document.querySelectorAll('.paper-btn');
                for (var pb = 0; pb < pBtns.length; pb++) {
                    pBtns[pb].classList.toggle('active', pBtns[pb].getAttribute('data-size') === currentPaperSize);
                }
            }
            if (meta.fontFamily) {
                currentFontFamily = FONT_FAMILIES[meta.fontFamily] ? meta.fontFamily : 'calibri';
            }
            if (meta.fontSize) currentFontSize = parseInt(meta.fontSize, 10) || 11;
            applyFontStyles();

            if (meta.lineSpacing && LINE_SPACINGS[meta.lineSpacing]) currentLineSpacing = meta.lineSpacing;
            applyLineSpacingStyles(currentLineSpacing);

            if (meta.previewZoom && ZOOM_MODES[meta.previewZoom]) {
                currentPreviewZoom = meta.previewZoom;
                syncZoomButtonsUI();
            }

            var docBtns = document.querySelectorAll('.doc-btn');
            for (var db = 0; db < docBtns.length; db++) {
                docBtns[db].classList.toggle('active', docBtns[db].getAttribute('data-doc') === currentDocMode);
            }

            var ka = getActiveKA();
            ka.judul = kaMeta.judul || '';
            ka.subjudul = kaMeta.subjudul || '';
            ka.kodeDepan = kaMeta.kodeDepan || '400.7';
            ka.noUrut = kaMeta.noUrut || '001';
            ka.kodeUnit = kaMeta.kodeUnit || '430.9.3.15';
            ka.tahun = kaMeta.tahun || getDefaultYear();
            ka.isManualNomor = (kaMeta.isManualNomor === '1');
            ka.nomorLengkap = kaMeta.nomorLengkap || assembleNomor(ka.kodeDepan, ka.noUrut, ka.kodeUnit, ka.tahun);
            ka.tahunAnggaran = kaMeta.tahunAnggaran || getDefaultYear();
            ka.tanggal = kaMeta.tanggal || getTodayISO();
            ka.klaster = kaMeta.klaster || '';
            ka.sumberDana = kaMeta.sumberDana || '';
            ka.penyusun = kaMeta.penyusun || '';
            ka.jabatanPenyusun = kaMeta.jabatanPenyusun || '';
            ka.namaPenyusun = kaMeta.namaPenyusun || '';
            ka.nipPenyusun = kaMeta.nipPenyusun || '';
            ka.headingStyle = kaMeta.headingStyle || 'huruf';
            ka.showCover = (kaMeta.showCover !== '0');
            ka.showKop = (kaMeta.showKop !== '0');
            ka.showPengesahan = (kaMeta.showPengesahan !== '0');
            ka.showDaftarIsi = (kaMeta.showDaftarIsi !== '0');
            ka.showRingkasan = (kaMeta.showRingkasan !== '0');
            ka.showTtdAkhir = (kaMeta.showTtdAkhir !== '0');
            ka.babNewPage = (kaMeta.babNewPage === '1');
            ka.showFooter = (kaMeta.showFooter !== '0');

            ka.ringkasan = {
                why: rk.why || '',
                whatOutput: rk.whatOutput || '',
                who: rk.who || '',
                whom: rk.whom || '',
                when: rk.when || '',
                where: rk.where || '',
                how: rk.how || '',
                budget: rk.budget || ''
            };

            ka.sections = secOrder.map(function (sk) {
                var sObj = secMap[sk];
                return {
                    judul: sObj.judul,
                    intro: sObj.intro,
                    orientation: sObj.orientation || 'portrait',
                    role: sObj.role || 'normal',
                    tables: sObj.tablesOrder.map(function (tk) { return sObj.tablesMap[tk]; }),
                    subs: sObj.subsOrder.map(function (sbk) {
                        var sbObj = sObj.subsMap[sbk];
                        return {
                            judul: sbObj.judul,
                            isi: sbObj.isi,
                            orientation: sbObj.orientation || 'inherit',
                            tables: sbObj.tablesOrder.map(function (tk2) { return sbObj.tablesMap[tk2]; })
                        };
                    })
                };
            });

            if (jadwalMeta) {
                ka.jadwalModule = {
                    enabled: jadwalMeta.enabled,
                    mode: jadwalMeta.mode,
                    orientation: jadwalMeta.orientation,
                    judul: jadwalMeta.judul,
                    rows: jadwalRows
                };
            }

            if (rabMeta) {
                ka.rabModule = {
                    enabled: rabMeta.enabled,
                    orientation: rabMeta.orientation,
                    judul: rabMeta.judul,
                    catatan: rabMeta.catatan,
                    rows: rabRows
                };
            }

            ka.lampirans = lampOrder.map(function (lk) {
                var lObj = lampMap[lk];
                return {
                    judul: lObj.judul,
                    intro: lObj.intro,
                    outro: lObj.outro,
                    orientation: lObj.orientation || 'portrait',
                    tables: lObj.tablesOrder.map(function (tk) { return lObj.tablesMap[tk]; })
                };
            });

            loadKAFormFromState();
            updatePreview('kop-cover');
        } catch (err) {
            alert('Gagal membaca berkas CSV: ' + err.message);
        }
    };
    reader.readAsText(file, 'UTF-8');
    event.target.value = '';
}

// ==========================================================================
// BAGIAN B: AI GEMINI ASSISTANT (CLOUDFLARE WORKERS PROXY AMAN)
// ==========================================================================

var aiActionMode = 'generate'; // 'generate' | 'revise'
var aiReferenceFiles = [];     // Array of File objects
var aiUndoSnapshot = null;     // Snapshot deep-clone sebelum aksi AI terakhir
var aiIsBusy = false;

function initAiAssistantUI() {
    var dropzone = document.getElementById('aiDropzone');
    if (dropzone) {
        dropzone.addEventListener('dragover', function (e) {
            e.preventDefault();
            dropzone.classList.add('is-dragover');
        });
        dropzone.addEventListener('dragleave', function () {
            dropzone.classList.remove('is-dragover');
        });
        dropzone.addEventListener('drop', function (e) {
            e.preventDefault();
            dropzone.classList.remove('is-dragover');
            if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
                addAiReferenceFiles(e.dataTransfer.files);
            }
        });
    }

    var backdrop = document.getElementById('aiAssistantModal');
    if (backdrop) {
        backdrop.addEventListener('click', function (e) {
            if (e.target === backdrop && !aiIsBusy) closeAiModal();
        });
    }

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !aiIsBusy) {
            var modal = document.getElementById('aiAssistantModal');
            if (modal && modal.style.display !== 'none') closeAiModal();
        }
    });
}

function openAiModal() {
    var modal = document.getElementById('aiAssistantModal');
    if (!modal) return;
    var ka = getActiveKA();
    var subEl = document.getElementById('aiActiveModeSubtitle');
    if (subEl) {
        subEl.textContent = 'Koneksi aman Cloudflare Workers (API Key terenkripsi di server) • Mode Aktif: ' + ka.docKind;
    }

    setAiActionMode(aiActionMode);
    renderAiFileList();
    updateAiUndoButton();

    modal.style.display = 'flex';
    setTimeout(function () {
        var ta = document.getElementById('aiPromptInput');
        if (ta) ta.focus();
    }, 60);
}

function closeAiModal() {
    if (aiIsBusy) return;
    var modal = document.getElementById('aiAssistantModal');
    if (modal) modal.style.display = 'none';
}

function setAiActionMode(mode) {
    aiActionMode = (mode === 'revise') ? 'revise' : 'generate';

    var tabGen = document.getElementById('tabAiGenerate');
    var tabRev = document.getElementById('tabAiRevise');
    var scopeWrap = document.getElementById('aiReviseScopeWrap');
    var lblPrompt = document.getElementById('lblAiPrompt');
    var promptEl = document.getElementById('aiPromptInput');

    if (tabGen) tabGen.classList.toggle('active', aiActionMode === 'generate');
    if (tabRev) tabRev.classList.toggle('active', aiActionMode === 'revise');
    if (scopeWrap) scopeWrap.style.display = (aiActionMode === 'revise') ? 'block' : 'none';

    var ka = getActiveKA();
    if (lblPrompt) {
        lblPrompt.textContent = (aiActionMode === 'revise')
            ? ('Instruksi Revisi untuk ' + ka.shortKind + ' yang Sedang Aktif di Preview')
            : ('Instruksi / Narasi Penyusunan ' + ka.shortKind + ' Baru');
    }

    if (promptEl) {
        promptEl.placeholder = (aiActionMode === 'revise')
            ? 'Contoh: "Perbaiki latar belakang dengan data PKP terlampir, sesuaikan RAB agar total pas Rp 6.500.000 dari dana BOK, dan tambahkan 2 indikator keberhasilan pada Lampiran Monev tanpa mengubah bagian lain."'
            : ('Contoh: "Buatkan ' + ka.shortKind + ' lengkap untuk Program/Kegiatan ... di 9 desa wilayah kerja, sasaran ..., frekuensi ..., sumber dana BOK/BLUD, merujuk file RPK/RAB terlampir."');
    }

    renderAiQuickPrompts();
}

function renderAiQuickPrompts() {
    var wrap = document.getElementById('aiQuickPrompts');
    if (!wrap) return;
    var isKAK = (currentDocMode === 'kak');
    var chips = [];

    if (aiActionMode === 'generate') {
        if (!isKAK) {
            chips = [
                {
                    label: 'KAP Klaster 3 (PTM & Lansia)',
                    text: 'Susun KAP Program Klaster 3 (Pelayanan Kesehatan Usia Dewasa dan Lanjut Usia — PTM Hipertensi, Diabetes Melitus, Skrining Kanker & Posyandu Lansia) Tahun ' + getDefaultYear() + ' untuk 9 desa, lengkap dengan 5W+1H PDCA/PDSA, Gantt 12 bulan, RAB BOK/BLUD realistis, dan Lampiran Indikator Monev sesuai SPM Permenkes 6/2024 & ILP Permenkes 19/2024.'
                },
                {
                    label: 'KAP PPI & K3 Puskesmas',
                    text: 'Susun KAP Program Pencegahan dan Pengendalian Infeksi (PPI) serta K3 Puskesmas Tahun ' + getDefaultYear() + ' mencakup audit 5 momen cuci tangan, APD, pengelolaan limbah B3, surveilans HAIs, jadwal 12 bulan, RAB BLUD, dan Lampiran Indikator Monev INM.'
                },
                {
                    label: 'KAP Kesling & Surveilans (Klaster 4)',
                    text: 'Susun KAP Program Kesehatan Lingkungan dan Surveilans Penyakit Menular Klaster 4 Tahun ' + getDefaultYear() + ' (IKL TTU/TPM/SAB, pemicuan STBM, SKDR mingguan, PE KLB, PSN DBD) untuk 9 desa dengan sumber dana BOK & BLUD.'
                }
            ];
        } else {
            chips = [
                {
                    label: 'KAK Skrining PTM & Posbindu ILP',
                    text: 'Susun KAK Kegiatan Skrining PTM (Hipertensi, Diabetes Melitus, Obesitas, Kanker Serviks/Payudara) pada Posyandu Siklus Hidup di 9 desa, sasaran 450 usia produktif/lansia, frekuensi 18 kali kunjungan, sumber dana BOK, lengkap dengan jadwal operasional detail, RAB, dan Lampiran Indikator Keberhasilan kegiatan.'
                },
                {
                    label: 'KAK Lokmin Lintas Sektor Triwulanan',
                    text: 'Susun KAK Kegiatan Lokakarya Mini Lintas Sektor Triwulan I Tahun ' + getDefaultYear() + ' di Aula Puskesmas/Kecamatan dengan 45 peserta (Camat, 9 Kepala Desa, Babinsa, Bhabinkamtibmas, Kader, PJ Klaster), agenda evaluasi PKP & dukungan SPM/ILP, sumber dana BOK.'
                },
                {
                    label: 'KAK Investigasi Kontak & Edukasi TPT',
                    text: 'Susun KAK Kegiatan Investigasi Kontak (IK) TB dan Edukasi Terapi Pencegahan TB (TPT) untuk 9 desa sesuai Perpres 67/2021 dan Juknis ILTB Kemenkes, lengkap dengan jadwal detail, RAB BOK/BLUD, serta Lampiran Indikator Keberhasilan kegiatan.'
                }
            ];
        }
    } else {
        chips = [
            {
                label: 'Pertajam Kaidah PDCA & 5W+1H',
                text: 'Revisi Ringkasan Eksekutif, Tujuan Khusus, dan Cara Melaksanakan Kegiatan agar lebih tajam menjawab Kapan, Dimana, Oleh Siapa, Untuk Siapa, Mengapa, Bagaimana, Berapa Kali/Banyak, Biaya, dan Output terukur sesuai rezim PDCA/PDSA tanpa merusak bagian lain.'
            },
            {
                label: 'Mutakhirkan Regulasi Terbaru',
                text: 'Revisi Latar Belakang dan seluruh rujukan regulasi agar mengacu pada UU No. 17 Tahun 2023, PP No. 28 Tahun 2024, Permenkes No. 34 Tahun 2022, Permenkes No. 6 Tahun 2024 (SPM), dan Permenkes No. 19 Tahun 2024 (ILP).'
            },
            {
                label: 'Sesuaikan RAB & Jadwal dgn File Acuan',
                text: 'Analisis file acuan (RPK/RAB/TOR) yang saya unggah, lalu revisi Matriks Jadwal, rincian komponen/volume/harga pada RAB, serta sasaran pada dokumen aktif agar 100% sinkron dengan file acuan tersebut.'
            }
        ];
    }

    var html = '';
    for (var i = 0; i < chips.length; i++) {
        html += '<button type="button" class="ai-quick-chip" onclick="applyAiQuickPrompt(' + i + ')">' +
            '<i class="fa-solid fa-bolt"></i> ' + escapeHtml(chips[i].label) + '</button>';
    }
    wrap.innerHTML = html;
    wrap._chipsData = chips;
}

function applyAiQuickPrompt(idx) {
    var wrap = document.getElementById('aiQuickPrompts');
    var promptEl = document.getElementById('aiPromptInput');
    if (!wrap || !wrap._chipsData || !wrap._chipsData[idx] || !promptEl) return;
    promptEl.value = wrap._chipsData[idx].text;
    promptEl.focus();
}

// ==========================================================================
// MANAJEMEN FILE ACUAN (PDF, WORD .DOCX, EXCEL .XLSX/.XLS, CSV, TXT, GAMBAR)
// ==========================================================================

function formatBytesReadable(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function getAiTotalFileBytes() {
    var sum = 0;
    for (var i = 0; i < aiReferenceFiles.length; i++) {
        sum += (aiReferenceFiles[i].size || 0);
    }
    return sum;
}

function handleAiFilesSelected(event) {
    var files = event.target.files;
    if (files && files.length) addAiReferenceFiles(files);
    event.target.value = '';
}

function addAiReferenceFiles(fileList) {
    var maxTotal = AI_WORKER_CONFIG.maxTotalBytes || (4 * 1024 * 1024);
    var rejected = [];

    for (var i = 0; i < fileList.length; i++) {
        var f = fileList[i];
        var exists = aiReferenceFiles.some(function (x) {
            return x.name === f.name && x.size === f.size;
        });
        if (exists) continue;

        if (getAiTotalFileBytes() + f.size > maxTotal) {
            rejected.push(f.name);
            continue;
        }
        aiReferenceFiles.push(f);
    }

    renderAiFileList();
    if (rejected.length > 0) {
        setAiStatus('is-error', 'Sebagian file dilewati karena total ukuran melebihi batas aman 4 MB: ' + rejected.join(', '));
    }
}

function removeAiReferenceFile(idx) {
    aiReferenceFiles.splice(idx, 1);
    renderAiFileList();
}

function resetAiReferenceFiles() {
    aiReferenceFiles = [];
    var inp = document.getElementById('aiRefFilesInput');
    if (inp) inp.value = '';
    renderAiFileList();
}

function renderAiFileList() {
    var el = document.getElementById('aiFileListContainer');
    var btnReset = document.getElementById('btnResetAiFiles');
    if (!el) return;

    if (btnReset) btnReset.style.display = aiReferenceFiles.length > 0 ? 'inline-flex' : 'none';

    if (aiReferenceFiles.length === 0) {
        el.innerHTML = '';
        return;
    }

    var totalBytes = getAiTotalFileBytes();
    var html = '';
    for (var i = 0; i < aiReferenceFiles.length; i++) {
        var f = aiReferenceFiles[i];
        var ext = (f.name.split('.').pop() || '').toLowerCase();
        var icon = 'fa-file-lines';
        if (ext === 'pdf') icon = 'fa-file-pdf';
        else if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') icon = 'fa-file-excel';
        else if (ext === 'docx' || ext === 'doc') icon = 'fa-file-word';
        else if (ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp') icon = 'fa-file-image';

        html += '<div class="ai-file-chip">' +
            '<div class="ai-file-chip-info">' +
                '<i class="fa-solid ' + icon + '" style="color:#4f46e5;"></i>' +
                '<span class="ai-file-chip-name">' + escapeHtml(f.name) + '</span>' +
                '<span class="ai-file-chip-meta">(' + formatBytesReadable(f.size) + ')</span>' +
            '</div>' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="removeAiReferenceFile(' + i + ')" title="Hapus file"><i class="fa-solid fa-xmark"></i></button>' +
        '</div>';
    }
    html += '<small class="help-text" style="margin-top:2px;">Total terlampir: <strong>' + formatBytesReadable(totalBytes) + '</strong> / 4,00 MB</small>';
    el.innerHTML = html;
}

function readFileAsArrayBuffer(file) {
    return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () { resolve(r.result); };
        r.onerror = function () { reject(new Error('Gagal membaca ' + file.name)); };
        r.readAsArrayBuffer(file);
    });
}

function readFileAsText(file) {
    return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () { resolve(String(r.result || '')); };
        r.onerror = function () { reject(new Error('Gagal membaca teks ' + file.name)); };
        r.readAsText(file, 'UTF-8');
    });
}

function readFileAsBase64(file) {
    return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () {
            var res = String(r.result || '');
            var idx = res.indexOf(',');
            resolve(idx >= 0 ? res.slice(idx + 1) : res);
        };
        r.onerror = function () { reject(new Error('Gagal mengonversi ' + file.name)); };
        r.readAsDataURL(file);
    });
}

function buildGeminiPartsFromReferenceFiles() {
    var promises = aiReferenceFiles.map(function (file) {
        var name = file.name || 'lampiran';
        var ext = (name.split('.').pop() || '').toLowerCase();

        // 1. Excel (.xlsx / .xls) -> ekstrak sheet menjadi teks CSV terstruktur
        if (ext === 'xlsx' || ext === 'xls') {
            return readFileAsArrayBuffer(file).then(function (buf) {
                if (typeof XLSX === 'undefined') {
                    throw new Error('Pustaka pembaca Excel (SheetJS) belum termuat. Periksa koneksi internet.');
                }
                var wb = XLSX.read(buf, { type: 'array' });
                var chunks = ['=== ISI FILE EXCEL ACUAN: ' + name + ' ==='];
                for (var s = 0; s < wb.SheetNames.length; s++) {
                    var shName = wb.SheetNames[s];
                    var csvTxt = XLSX.utils.sheet_to_csv(wb.Sheets[shName]);
                    chunks.push('--- Sheet: ' + shName + ' ---\n' + csvTxt.slice(0, 18000));
                }
                return { text: chunks.join('\n') };
            });
        }

        // 2. Word (.docx) -> ekstrak teks bersih menggunakan Mammoth
        if (ext === 'docx') {
            return readFileAsArrayBuffer(file).then(function (buf) {
                if (typeof mammoth === 'undefined') {
                    throw new Error('Pustaka pembaca Word (Mammoth) belum termuat. Periksa koneksi internet.');
                }
                return mammoth.extractRawText({ arrayBuffer: buf }).then(function (res) {
                    return { text: '=== ISI FILE WORD ACUAN: ' + name + ' ===\n' + String(res.value || '').slice(0, 32000) };
                });
            });
        }

        // 3. Teks / CSV / Markdown / JSON
        if (ext === 'csv' || ext === 'txt' || ext === 'md' || ext === 'json') {
            return readFileAsText(file).then(function (txt) {
                return { text: '=== ISI FILE TEKS/CSV ACUAN: ' + name + ' ===\n' + txt.slice(0, 32000) };
            });
        }

        // 4. PDF & Gambar -> kirim native multimodal inlineData ke Gemini
        if (ext === 'pdf' || ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp') {
            var mime = file.type;
            if (!mime) {
                if (ext === 'pdf') mime = 'application/pdf';
                else if (ext === 'png') mime = 'image/png';
                else if (ext === 'webp') mime = 'image/webp';
                else mime = 'image/jpeg';
            }
            return readFileAsBase64(file).then(function (b64) {
                return {
                    inlineData: {
                        mimeType: mime,
                        data: b64
                    }
                };
            });
        }

        return readFileAsText(file).then(function (txt) {
            return { text: '=== FILE ACUAN: ' + name + ' ===\n' + txt.slice(0, 20000) };
        });
    });

    return Promise.all(promises);
}

// ==========================================================================
// PROMPT SISTEM, EKSEKUSI WORKER, & PENERAPAN HASIL JSON KE STATE AKTIF
// ==========================================================================

function setAiStatus(cssClass, htmlMsg) {
    var box = document.getElementById('aiStatusBox');
    if (!box) return;
    if (!htmlMsg) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
    }
    box.className = 'ai-status-box ' + cssClass;
    box.innerHTML = htmlMsg;
    box.style.display = 'block';
}

function updateAiUndoButton() {
    var btn = document.getElementById('btnUndoAi');
    if (!btn) return;
    var hasSnap = !!(aiUndoSnapshot && aiUndoSnapshot.docMode === currentDocMode);
    btn.style.display = hasSnap ? 'inline-flex' : 'none';
}

function undoLastAiChange() {
    if (!aiUndoSnapshot || aiUndoSnapshot.docMode !== currentDocMode) return;
    var restored = JSON.parse(aiUndoSnapshot.json);
    if (currentDocMode === 'kak') kakState = restored;
    else kapState = restored;

    aiUndoSnapshot = null;
    updateAiUndoButton();
    loadKAFormFromState();
    updatePreview('kop-cover');
    setAiStatus('is-success', '<i class="fa-solid fa-check-circle"></i> Dokumen berhasil dikembalikan ke kondisi sebelum perubahan AI terakhir.');
}

function buildAiSystemInstruction(ka, actionMode, reviseScope) {
    var isKAK = (currentDocMode === 'kak');
    var docLabel = isKAK ? 'Kerangka Acuan Kegiatan (KAK)' : 'Kerangka Acuan Program (KAP)';
    var scopeGuide = '';

    if (actionMode === 'revise') {
        if (reviseScope === 'ringkasan_tujuan') {
            scopeGuide = 'FOKUS REVISI: Hanya perbarui ringkasan, Pendahuluan, Latar Belakang, dan Tujuan. Pertahankan bagian lain, jadwalModule, rabModule, dan lampirans tetap utuh seperti dokumen aktif kecuali sangat perlu disesuaikan.';
        } else if (reviseScope === 'kegiatan_jadwal_rab') {
            scopeGuide = 'FOKUS REVISI: Hanya perbarui Kegiatan Pokok, Cara Melaksanakan Kegiatan, Sasaran, jadwalModule, dan rabModule. Pertahankan bagian lain dan lampirans tetap utuh.';
        } else if (reviseScope === 'lampiran_monev') {
            scopeGuide = 'FOKUS REVISI: Hanya perbarui Evaluasi, Pencatatan/Pelaporan, dan lampirans (Indikator Keberhasilan & Instrumen Monev). Pertahankan bagian lain tetap utuh.';
        } else if (reviseScope === 'all') {
            scopeGuide = 'FOKUS REVISI: Lakukan penyempurnaan menyeluruh terhadap seluruh struktur dokumen aktif berdasarkan instruksi dan file acuan.';
        } else {
            scopeGuide = 'FOKUS REVISI: Ubah HANYA bagian/komponen yang diminta secara eksplisit atau terdampak oleh instruksi dan file acuan; pertahankan teks, angka, jadwal, RAB, dan orientasi bagian lain yang tidak diminta diubah agar tidak hilang.';
        }
    }

    return [
        'Anda adalah Konsultan Ahli Manajemen Puskesmas, Akreditasi FKTP, dan Integrasi Layanan Primer (ILP) Kementerian Kesehatan RI.',
        'Tugas Anda adalah menyusun atau merevisi ' + docLabel + ' dalam bahasa Indonesia baku dan ilmiah (tanpa metafora, hiperbola, atau gaya bahasa non-formal).',
        'PRINSIP WAJIB:',
        '1. Merujuk regulasi terbaru yang relevan: UU No. 17 Tahun 2023 tentang Kesehatan, PP No. 28 Tahun 2024, Permenkes No. 34 Tahun 2022 tentang Akreditasi Puskesmas, Permenkes No. 30 Tahun 2022 (INM), Permenkes No. 6 Tahun 2024 (SPM), Permenkes No. 19 Tahun 2024 (Penyelenggaraan Puskesmas/ILP), serta pedoman teknis Kemenkes sesuai topik.',
        '2. Menerapkan kaidah REZIM PDCA/PDSA yang eksplisit dan terukur: Mengapa (Why), Apa & Output yang dihasilkan (What), Oleh Siapa termasuk lintas program/sektor (Who), Untuk Siapa & berapa banyak (Whom), Kapan & berapa kali (When), Dimana (Where), Bagaimana metode & kontrol PDCA/PDSA (How), serta Berapa biaya & sumber dana (How Much).',
        '3. Gunakan 10 sistematika baku Akreditasi Puskesmas pada array "sections":',
        '   0: PENDAHULUAN (role:"normal"), 1: LATAR BELAKANG (role:"normal"), 2: TUJUAN UMUM DAN TUJUAN KHUSUS (role:"normal", wajib punya 2 subs: Tujuan Umum & Tujuan Khusus), 3: KEGIATAN POKOK DAN RINCIAN KEGIATAN (role:"normal", disarankan memuat 1 tabel terstruktur di "tables" dan orientation:"landscape"), 4: CARA MELAKSANAKAN KEGIATAN (role:"normal", subs tahapan Plan, Do, Check/Study, Act), 5: SASARAN (role:"normal"), 6: JADWAL PELAKSANAAN KEGIATAN (role:"jadwal", orientation:"landscape"), 7: PEMBIAYAAN / RENCANA ANGGARAN BIAYA (RAB) (role:"rab", orientation:"landscape"), 8: EVALUASI PELAKSANAAN KEGIATAN DAN PELAPORAN (role:"normal"), 9: PENCATATAN, PELAPORAN, DAN EVALUASI KEGIATAN (role:"normal").',
        '4. Pada "jadwalModule": gunakan mode "' + (isKAK ? 'detail' : 'gantt12') + '". Setiap item di "rows" wajib memiliki field: kegiatan, sasaran, pelaksana, lokasi, frekuensi, tanggalWaktu, months (array tepat 12 boolean true/false untuk Jan-Des), output.',
        '5. Pada "rabModule": setiap item di "rows" wajib memiliki volume (angka murni), satuan (teks), frekuensi (angka murni), satuanFrek (teks), hargaSatuan (angka murni Rupiah tanpa titik/Rp), sumberDana (mis. BOK/BLUD). Jangan masukkan baris Total ke dalam rows karena aplikasi menghitung Total otomatis.',
        '6. Pada "lampirans": WAJIB menyertakan minimal 1 lampiran pertama berjudul "INDIKATOR KEBERHASILAN DAN INSTRUMEN MONITORING EVALUASI ..." dengan orientation:"landscape" dan minimal 1 tabel matriks indikator (No, Indikator Keberhasilan ' + (isKAK ? 'Kegiatan' : 'Program') + ', Target, Sumber Data/Instrumen Monev, Frekuensi/Waktu Evaluasi, Penanggung Jawab).',
        '7. Bila user melampirkan file acuan (RPK, RAB, PKP, TOR, draf lama), ekstrak angka, jadwal, sasaran, dan komponen biaya riil dari file tersebut secara akurat.',
        scopeGuide,
        'KELUARAN WAJIB: Kembalikan HANYA SATU objek JSON valid (tanpa teks pembuka/penutup) dengan skema tepat berikut:',
        '{',
        '  "summaryNote": "Ringkasan singkat (2-3 kalimat) apa yang disusun atau direvisi oleh AI",',
        '  "judul": "STRING HURUF KAPITAL",',
        '  "subjudul": "STRING",',
        '  "klaster": "STRING",',
        '  "sumberDana": "STRING",',
        '  "penyusun": "STRING",',
        '  "jabatanPenyusun": "STRING",',
        '  "tahunAnggaran": "' + (ka.tahunAnggaran || getDefaultYear()) + '",',
        '  "ringkasan": { "why":"", "whatOutput":"", "who":"", "whom":"", "when":"", "where":"", "how":"", "budget":"" },',
        '  "sections": [',
        '    {',
        '      "judul": "PENDAHULUAN",',
        '      "intro": "Paragraf atau daftar bernomor (1. ...\\n2. ...)",',
        '      "orientation": "portrait" | "landscape",',
        '      "role": "normal" | "jadwal" | "rab",',
        '      "tables": [ { "judul": "Tabel ...", "cols": ["No","..."], "rows": [["1","..."]] } ],',
        '      "subs": [ { "judul": "...", "isi": "...", "orientation": "inherit", "tables": [] } ]',
        '    }',
        '  ],',
        '  "jadwalModule": {',
        '    "enabled": true,',
        '    "mode": "' + (isKAK ? 'detail' : 'gantt12') + '",',
        '    "orientation": "landscape",',
        '    "judul": "Tabel ...",',
        '    "rows": [ { "kegiatan":"", "sasaran":"", "pelaksana":"", "lokasi":"", "frekuensi":"", "tanggalWaktu":"", "months":[true,false,false,false,false,false,false,false,false,false,false,false], "output":"" } ]',
        '  },',
        '  "rabModule": {',
        '    "enabled": true,',
        '    "orientation": "landscape",',
        '    "judul": "Tabel ...",',
        '    "catatan": "STRING",',
        '    "rows": [ { "uraian":"", "volume":1, "satuan":"Org", "frekuensi":1, "satuanFrek":"Kali", "hargaSatuan":50000, "sumberDana":"BOK" } ]',
        '  },',
        '  "lampirans": [',
        '    {',
        '      "judul": "INDIKATOR KEBERHASILAN DAN INSTRUMEN MONITORING EVALUASI ...",',
        '      "intro": "...",',
        '      "orientation": "landscape",',
        '      "tables": [ { "judul": "Tabel Lampiran 1. ...", "cols": ["No","..."], "rows": [["1","..."]] } ],',
        '      "outro": ""',
        '    }',
        '  ]',
        '}'
    ].filter(Boolean).join('\n');
}

function extractJsonFromAiText(rawText) {
    var txt = String(rawText || '').trim();
    if (!txt) throw new Error('Respons AI kosong.');

    // Hapus pagar markdown ```json ... ``` jika ada
    txt = txt.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    try {
        return JSON.parse(txt);
    } catch (e1) {
        var firstBrace = txt.indexOf('{');
        var lastBrace = txt.lastIndexOf('}');
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            return JSON.parse(txt.slice(firstBrace, lastBrace + 1));
        }
        throw new Error('Format JSON dari AI tidak lengkap atau terpotong. Coba ulangi atau ringkas instruksi.');
    }
}

function normalizeAiTables(tables) {
    if (!Array.isArray(tables)) return [];
    var out = [];
    for (var i = 0; i < tables.length; i++) {
        var tb = tables[i];
        if (!tb || !Array.isArray(tb.cols) || tb.cols.length === 0) continue;
        var cols = tb.cols.map(function (c) { return String(c === undefined || c === null ? '' : c); });
        var rows = Array.isArray(tb.rows)
            ? tb.rows.map(function (r) {
                var arr = Array.isArray(r) ? r : [];
                var normalized = [];
                for (var c = 0; c < cols.length; c++) {
                    normalized.push(arr[c] !== undefined && arr[c] !== null ? String(arr[c]) : '');
                }
                return normalized;
            })
            : [];
        out.push({
            judul: String(tb.judul || ''),
            cols: cols,
            rows: rows
        });
    }
    return out;
}

function applyAiJsonToActiveState(aiObj) {
    var ka = getActiveKA();
    var keepIdentity = document.getElementById('aiKeepIdentity') ? document.getElementById('aiKeepIdentity').checked : true;
    var autoSyncRab = document.getElementById('aiAutoSyncRab') ? document.getElementById('aiAutoSyncRab').checked : true;

    // Simpan snapshot Undo sebelum menimpa state
    aiUndoSnapshot = {
        docMode: currentDocMode,
        json: JSON.stringify(ka)
    };
    updateAiUndoButton();

    if (typeof aiObj.judul === 'string' && aiObj.judul.trim()) ka.judul = aiObj.judul.trim();
    if (typeof aiObj.subjudul === 'string') ka.subjudul = aiObj.subjudul.trim();
    if (typeof aiObj.klaster === 'string' && aiObj.klaster.trim()) ka.klaster = aiObj.klaster.trim();
    if (typeof aiObj.sumberDana === 'string' && aiObj.sumberDana.trim()) ka.sumberDana = aiObj.sumberDana.trim();
    if (typeof aiObj.tahunAnggaran === 'string' && aiObj.tahunAnggaran.trim()) ka.tahunAnggaran = aiObj.tahunAnggaran.trim();

    if (!keepIdentity) {
        if (typeof aiObj.penyusun === 'string' && aiObj.penyusun.trim()) ka.penyusun = aiObj.penyusun.trim();
        if (typeof aiObj.jabatanPenyusun === 'string' && aiObj.jabatanPenyusun.trim()) ka.jabatanPenyusun = aiObj.jabatanPenyusun.trim();
    } else {
        if (typeof aiObj.penyusun === 'string' && aiObj.penyusun.trim() && aiActionMode === 'generate') {
            ka.penyusun = aiObj.penyusun.trim();
        }
        if (typeof aiObj.jabatanPenyusun === 'string' && aiObj.jabatanPenyusun.trim() && aiActionMode === 'generate') {
            ka.jabatanPenyusun = aiObj.jabatanPenyusun.trim();
        }
    }

    if (aiObj.ringkasan && typeof aiObj.ringkasan === 'object') {
        var rFields = ['why', 'whatOutput', 'who', 'whom', 'when', 'where', 'how', 'budget'];
        for (var rf = 0; rf < rFields.length; rf++) {
            var k = rFields[rf];
            if (typeof aiObj.ringkasan[k] === 'string' && aiObj.ringkasan[k].trim()) {
                ka.ringkasan[k] = aiObj.ringkasan[k].trim();
            }
        }
    }

    if (Array.isArray(aiObj.sections) && aiObj.sections.length > 0) {
        var hasJadwalRole = false;
        var hasRabRole = false;

        ka.sections = aiObj.sections.map(function (sec) {
            var role = (sec && (sec.role === 'jadwal' || sec.role === 'rab')) ? sec.role : 'normal';
            if (role === 'jadwal') {
                if (hasJadwalRole) role = 'normal';
                else hasJadwalRole = true;
            }
            if (role === 'rab') {
                if (hasRabRole) role = 'normal';
                else hasRabRole = true;
            }

            var subs = Array.isArray(sec && sec.subs)
                ? sec.subs.map(function (sb) {
                    return {
                        judul: String((sb && sb.judul) || ''),
                        isi: String((sb && sb.isi) || ''),
                        orientation: normalizeOrientation(sb && sb.orientation, true),
                        tables: normalizeAiTables(sb && sb.tables)
                    };
                })
                : [];

            return {
                judul: String((sec && sec.judul) || 'BAGIAN'),
                intro: String((sec && sec.intro) || ''),
                orientation: normalizeOrientation(sec && sec.orientation, false),
                role: role,
                tables: normalizeAiTables(sec && sec.tables),
                subs: subs
            };
        });
    }

    if (aiObj.jadwalModule && typeof aiObj.jadwalModule === 'object') {
        var jm = aiObj.jadwalModule;
        ka.jadwalModule.enabled = (jm.enabled !== false);
        ka.jadwalModule.mode = (jm.mode === 'detail') ? 'detail' : 'gantt12';
        ka.jadwalModule.orientation = normalizeOrientation(jm.orientation || 'landscape', false);
        if (typeof jm.judul === 'string') ka.jadwalModule.judul = jm.judul.trim();

        if (Array.isArray(jm.rows)) {
            ka.jadwalModule.rows = jm.rows.map(function (r) {
                var months = [];
                for (var m = 0; m < 12; m++) {
                    months.push(Boolean(r && Array.isArray(r.months) && r.months[m]));
                }
                return {
                    kegiatan: String((r && r.kegiatan) || ''),
                    sasaran: String((r && r.sasaran) || ''),
                    pelaksana: String((r && r.pelaksana) || ''),
                    lokasi: String((r && r.lokasi) || ''),
                    frekuensi: String((r && r.frekuensi) || ''),
                    tanggalWaktu: String((r && r.tanggalWaktu) || ''),
                    months: months,
                    output: String((r && r.output) || '')
                };
            });
        }
    }

    if (aiObj.rabModule && typeof aiObj.rabModule === 'object') {
        var rm = aiObj.rabModule;
        ka.rabModule.enabled = (rm.enabled !== false);
        ka.rabModule.orientation = normalizeOrientation(rm.orientation || 'landscape', false);
        if (typeof rm.judul === 'string') ka.rabModule.judul = rm.judul.trim();
        if (typeof rm.catatan === 'string') ka.rabModule.catatan = rm.catatan.trim();

        if (Array.isArray(rm.rows)) {
            ka.rabModule.rows = rm.rows.map(function (r) {
                return {
                    uraian: String((r && r.uraian) || ''),
                    volume: parseFloat(r && r.volume) || 0,
                    satuan: String((r && r.satuan) || 'Paket'),
                    frekuensi: parseFloat(r && r.frekuensi) || 1,
                    satuanFrek: String((r && r.satuanFrek) || 'Kali'),
                    hargaSatuan: parseFloat(String((r && r.hargaSatuan) || 0).replace(/[^\d.-]/g, '')) || 0,
                    sumberDana: String((r && r.sumberDana) || 'BOK')
                };
            });
        }
    }

    if (Array.isArray(aiObj.lampirans) && aiObj.lampirans.length > 0) {
        ka.lampirans = aiObj.lampirans.map(function (lp) {
            return {
                judul: String((lp && lp.judul) || 'LAMPIRAN'),
                intro: String((lp && lp.intro) || ''),
                orientation: normalizeOrientation((lp && lp.orientation) || 'landscape', false),
                tables: normalizeAiTables(lp && lp.tables),
                outro: String((lp && lp.outro) || '')
            };
        });
    }

    // Jamin orientasi bagian slot jadwal & RAB selalu menyatu dengan tabelnya
    syncSlotSectionOrientationsFromModules(ka);

    // Sinkronkan Total RAB otomatis ke Ringkasan Eksekutif jika opsi aktif
    if (autoSyncRab && ka.rabModule && ka.rabModule.enabled) {
        syncRabTotalToRingkasan(true);
    }

    loadKAFormFromState();
    updatePreview('ringkasan-pdca');
}

function runAiAssistant() {
    if (aiIsBusy) return;

    var promptText = (document.getElementById('aiPromptInput').value || '').trim();
    if (!promptText && aiReferenceFiles.length === 0) {
        setAiStatus('is-error', '<i class="fa-solid fa-triangle-exclamation"></i> Mohon isi instruksi narasi atau unggah minimal satu file acuan terlebih dahulu.');
        return;
    }

    var workerUrl = (AI_WORKER_CONFIG && AI_WORKER_CONFIG.url || '').trim();
    var workerToken = (AI_WORKER_CONFIG && AI_WORKER_CONFIG.token || '').trim();
    if (!workerUrl || !workerToken) {
        setAiStatus('is-error', '<i class="fa-solid fa-triangle-exclamation"></i> Konfigurasi Worker AI belum diisi pada <code>js-core-presets.js</code>.');
        return;
    }

    var ka = getActiveKA();
    var idData = getIdentityData();
    var reviseScope = document.getElementById('aiReviseScope') ? document.getElementById('aiReviseScope').value : 'auto';
    var btnRun = document.getElementById('btnRunAiAssistant');

    aiIsBusy = true;
    if (btnRun) {
        btnRun.disabled = true;
        btnRun.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI Sedang Menganalisis...';
    }
    setAiStatus('is-loading', '<i class="fa-solid fa-circle-notch fa-spin"></i> Memproses file acuan dan mengirim instruksi ke Gemini AI melalui Cloudflare Workers aman...');

    buildGeminiPartsFromReferenceFiles()
        .then(function (fileParts) {
            var userHeaderText = [
                'JENIS DOKUMEN: ' + ka.docKind + ' (' + ka.shortKind + ')',
                'MODE AKSI: ' + (aiActionMode === 'revise' ? 'REVISI DOKUMEN AKTIF' : 'BUAT DOKUMEN BARU'),
                'INSTANSI: ' + idData.puskesmas + ' (' + idData.pemda + ', Tahun Anggaran ' + (ka.tahunAnggaran || getDefaultYear()) + ')',
                'INSTRUKSI PENGGUNA:\n' + (promptText || 'Susun/revisi dokumen secara lengkap berdasarkan file acuan terlampir.')
            ];

            if (aiActionMode === 'revise') {
                var snapshotForAi = {
                    judul: ka.judul,
                    subjudul: ka.subjudul,
                    klaster: ka.klaster,
                    sumberDana: ka.sumberDana,
                    penyusun: ka.penyusun,
                    jabatanPenyusun: ka.jabatanPenyusun,
                    tahunAnggaran: ka.tahunAnggaran,
                    ringkasan: ka.ringkasan,
                    sections: ka.sections,
                    jadwalModule: ka.jadwalModule,
                    rabModule: ka.rabModule,
                    lampirans: ka.lampirans
                };
                userHeaderText.push('\nDATA DOKUMEN AKTIF SAAT INI (JSON):\n' + JSON.stringify(snapshotForAi));
            }

            var parts = [{ text: userHeaderText.join('\n') }].concat(fileParts);

            return fetch(workerUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-App-Token': workerToken
                },
                body: JSON.stringify({
                    systemInstruction: buildAiSystemInstruction(ka, aiActionMode, reviseScope),
                    parts: parts,
                    temperature: aiActionMode === 'revise' ? 0.25 : 0.35
                })
            });
        })
        .then(function (res) {
            return res.json().then(function (data) {
                if (!res.ok || !data || data.ok === false) {
                    throw new Error((data && data.error) ? data.error : ('HTTP ' + res.status));
                }
                return data;
            });
        })
        .then(function (data) {
            var parsed = extractJsonFromAiText(data.text);
            applyAiJsonToActiveState(parsed);

            var note = (parsed && parsed.summaryNote)
                ? escapeHtml(parsed.summaryNote)
                : ('Dokumen ' + ka.shortKind + ' berhasil diperbarui dan disinkronkan ke preview.');
            var modelLabel = data.model ? (' <span style="opacity:0.75;">(' + escapeHtml(data.model) + ')</span>') : '';
            setAiStatus('is-success', '<i class="fa-solid fa-circle-check"></i> <strong>Berhasil diterapkan ke dokumen aktif!</strong>' + modelLabel + '<br>' + note);
        })
        .catch(function (err) {
            var msg = (err && err.message) ? err.message : 'Terjadi kesalahan saat menghubungi AI.';
            setAiStatus('is-error', '<i class="fa-solid fa-circle-xmark"></i> <strong>Gagal memproses AI:</strong> ' + escapeHtml(msg));
        })
        .finally(function () {
            aiIsBusy = false;
            if (btnRun) {
                btnRun.disabled = false;
                btnRun.innerHTML = '<i class="fa-solid fa-sparkles"></i> Proses dengan Gemini AI';
            }
        });
}
