// ==========================================================================
// Dokumen Akreditasi Puskesmas Builder Pro v2.9 — File 3/4: preview-engine.js
// Berisi:
// 1. Parser teks terformat & tabel dinamis menjadi blok alir paginasi
// 2. Mesin paginasi otomatis multi-orientasi (Portrait / Landscape per bagian)
// 3. Renderer SK Kepala Puskesmas:
//    - Kop Surat 3 baris resmi (Alamat, Telepon/Laman, Pos-el)
//    - Opsi tampil/sembunyi "Memperhatikan" (default nonaktif)
//    - Catchword HANYA berlaku di batang tubuh SK (tidak berlaku pada Lampiran)
//    - Penetapan "Ditetapkan di ... pada tanggal ..." identik di batang tubuh & tiap Lampiran
// 4. Renderer Pedoman & Panduan (Cover, Pengesahan, Kata Pengantar, Daftar Isi Multi-Hal,
//    Opsi Kop Surat Resmi di Halaman 1 di atas BAB I, Footer)
// 5. Simpan & Upload CSV v2.9 (kompatibel mundur penuh v2.1 s.d. v2.9)
// ==========================================================================

// ==========================================================================
// PARSER BLOK KONTEN & TABEL DINAMIS
// ==========================================================================

function parseRichTextToBlocks(rawText, useIndent, orientation, previewKey) {
    if (!rawText || !rawText.trim()) return [];
    var orient = normalizeOrientation(orientation, false);
    var lines = rawText.replace(/\r\n/g, '\n').split('\n');
    var blocks = [];
    var i = 0;
    var keyAssigned = false;

    function takePreviewKey() {
        if (!previewKey || keyAssigned) return '';
        keyAssigned = true;
        return previewKey;
    }

    while (i < lines.length) {
        var line = lines[i].trim();
        if (!line) { i++; continue; }

        if (line.charAt(0) === '|' && line.charAt(line.length - 1) === '|') {
            var tableLines = [];
            while (i < lines.length) {
                var tl = lines[i].trim();
                if (tl.charAt(0) === '|' && tl.charAt(tl.length - 1) === '|') {
                    tableLines.push(tl);
                    i++;
                } else {
                    break;
                }
            }
            var parsedRows = [];
            for (var t = 0; t < tableLines.length; t++) {
                var cells = tableLines[t].slice(1, -1).split('|').map(function (c) { return c.trim(); });
                var isSep = cells.every(function (c) { return /^[-:\s]+$/.test(c); });
                if (!isSep) parsedRows.push(cells);
            }
            if (parsedRows.length > 0) {
                blocks.push({
                    isTable: true,
                    orientation: orient,
                    previewKey: takePreviewKey(),
                    tableTitle: '',
                    cols: parsedRows[0],
                    rows: parsedRows.slice(1)
                });
            }
            continue;
        }

        var listMatch = line.match(/^(\d+\.|[a-zA-Z]\.|-|•)\s+(.*)$/);
        if (listMatch) {
            var marker = listMatch[1] === '-' ? '•' : listMatch[1];
            blocks.push({
                orientation: orient,
                previewKey: takePreviewKey(),
                html: '<div class="doc-list-item"><span class="doc-list-num">' + escapeHtml(marker) + '</span><div class="doc-list-text">' + escapeHtml(listMatch[2]) + '</div></div>',
                keepWithNext: false
            });
            i++;
            continue;
        }

        blocks.push({
            orientation: orient,
            previewKey: takePreviewKey(),
            html: '<p class="doc-para' + (useIndent ? ' doc-para-indent' : '') + '">' + escapeHtml(line) + '</p>',
            keepWithNext: false
        });
        i++;
    }
    return blocks;
}

function appendDynamicTablesAsBlocks(blocks, tables, orientation, scopePrefix) {
    if (!tables || tables.length === 0) return;
    var orient = normalizeOrientation(orientation, false);
    for (var t = 0; t < tables.length; t++) {
        var tbl = tables[t];
        if (!tbl.cols || tbl.cols.length === 0) continue;
        blocks.push({
            isTable: true,
            orientation: orient,
            previewKey: scopePrefix ? (scopePrefix + '-tbl-' + t) : '',
            tableTitle: (tbl.judul || '').trim(),
            cols: tbl.cols,
            rows: tbl.rows || []
        });
    }
}

// ==========================================================================
// MESIN PAGINASI OTOMATIS MULTI-ORIENTASI (ANTI-TERPOTONG + DATA-PREVIEW-KEY)
// ==========================================================================

function createDocPageShell(options) {
    options = options || {};
    var isLand = (options.orientation === 'landscape');
    var page = document.createElement('div');
    page.className = 'doc-page' +
        (options.isCover ? ' cover-page' : '') +
        (options.isSK ? ' mode-sk' : '') +
        (isLand ? ' is-landscape' : '');
    page.setAttribute('data-orientation', isLand ? 'landscape' : 'portrait');
    if (options.previewKey) {
        page.setAttribute('data-preview-key', options.previewKey);
    }

    var innerHtml = '<div class="page-body"></div>';

    var bottomInner = '';
    // Catchword hanya dipasang bila diaktifkan (batang tubuh SK, bukan Lampiran)
    if (options.showCatchword) {
        bottomInner += '<div class="sk-catchword">&nbsp;</div>';
    }
    if (options.footerHtml) {
        bottomInner += '<div class="page-running-footer' + (options.isBookFooter ? ' book-footer' : '') + '">' + options.footerHtml + '</div>';
    } else if (options.footerText) {
        bottomInner += '<div class="page-running-footer">' + escapeHtml(options.footerText) + '</div>';
    }

    if (bottomInner) {
        innerHtml += '<div class="page-bottom-meta">' + bottomInner + '</div>';
    }

    page.innerHTML = innerHtml;
    return page;
}

function getAvailableBodyHeight(pageEl) {
    var comp = window.getComputedStyle(pageEl);
    var padT = parseFloat(comp.paddingTop) || 0;
    var padB = parseFloat(comp.paddingBottom) || 0;
    var bottomMeta = pageEl.querySelector('.page-bottom-meta');
    var bottomH = bottomMeta ? Math.ceil(bottomMeta.getBoundingClientRect().height) : 0;
    return Math.floor(pageEl.clientHeight - padT - padB - bottomH) - 4;
}

function getCurrentBodyHeight(bodyEl) {
    return Math.ceil(bodyEl.getBoundingClientRect().height);
}

function createTableElementSkeleton(cols, previewKey) {
    var tbl = document.createElement('table');
    tbl.className = 'doc-content-table';
    if (previewKey) tbl.setAttribute('data-preview-key', previewKey);
    var thead = '<thead><tr>';
    for (var c = 0; c < cols.length; c++) {
        thead += '<th>' + escapeHtml(cols[c]) + '</th>';
    }
    thead += '</tr></thead><tbody></tbody>';
    tbl.innerHTML = thead;
    return tbl;
}

function createTableRowElement(rowCells, colCount) {
    var tr = document.createElement('tr');
    var html = '';
    for (var c = 0; c < colCount; c++) {
        var val = (rowCells && rowCells[c] !== undefined) ? rowCells[c] : '';
        var align = (c === 0) ? ' style="text-align:center;"' : '';
        html += '<td' + align + '>' + escapeHtmlWithBr(val) + '</td>';
    }
    tr.innerHTML = html;
    return tr;
}

function setPageOrientationState(pageEl, orient) {
    var isLand = (orient === 'landscape');
    pageEl.classList.toggle('is-landscape', isLand);
    pageEl.setAttribute('data-orientation', isLand ? 'landscape' : 'portrait');
}

function paginateFlowBlocks(container, blocks, pageFactory) {
    var pages = [];
    var currentPage = null;
    var currentBody = null;
    var maxH = 0;
    var sectionCounter = 0;
    var currentOrient = (blocks.length > 0 && blocks[0].orientation === 'landscape') ? 'landscape' : 'portrait';
    var anchorPageMap = {};

    function openNewPage(secId, orient) {
        currentOrient = (orient === 'landscape') ? 'landscape' : 'portrait';
        currentPage = pageFactory(pages.length, currentOrient, secId);
        setPageOrientationState(currentPage, currentOrient);
        currentPage.setAttribute('data-section-id', String(secId));
        container.appendChild(currentPage);
        currentBody = currentPage.querySelector('.page-body');
        maxH = getAvailableBodyHeight(currentPage);
        pages.push(currentPage);
    }

    openNewPage(sectionCounter, currentOrient);

    for (var i = 0; i < blocks.length; i++) {
        var blk = blocks[i];
        var blkOrient = (blk.orientation === 'landscape' || blk.orientation === 'portrait') ? blk.orientation : currentOrient;
        var orientChanged = (blkOrient !== currentOrient);

        if (blk.pageBreakBefore || orientChanged) {
            if (blk.pageBreakBefore) sectionCounter++;
            if (currentBody.children.length > 0) {
                openNewPage(sectionCounter, blkOrient);
            } else {
                currentOrient = blkOrient;
                setPageOrientationState(currentPage, currentOrient);
                currentPage.setAttribute('data-section-id', String(sectionCounter));
                maxH = getAvailableBodyHeight(currentPage);
            }
        }

        if (blk.isTable) {
            var cols = blk.cols || [];
            var rows = blk.rows || [];
            if (cols.length === 0) continue;

            var capNode = null;
            if (blk.tableTitle) {
                capNode = document.createElement('div');
                capNode.className = 'doc-table-caption';
                capNode.textContent = blk.tableTitle;
                currentBody.appendChild(capNode);
            }

            var tblEl = createTableElementSkeleton(cols, blk.previewKey || '');
            var tbodyEl = tblEl.querySelector('tbody');
            currentBody.appendChild(tblEl);

            if (rows.length === 0) {
                if (getCurrentBodyHeight(currentBody) > maxH && currentBody.children.length > (capNode ? 2 : 1)) {
                    if (capNode) currentBody.removeChild(capNode);
                    currentBody.removeChild(tblEl);
                    openNewPage(sectionCounter, currentOrient);
                    if (capNode) currentBody.appendChild(capNode);
                    currentBody.appendChild(tblEl);
                }
                continue;
            }

            for (var r = 0; r < rows.length; r++) {
                var tr = createTableRowElement(rows[r], cols.length);
                tbodyEl.appendChild(tr);

                if (getCurrentBodyHeight(currentBody) > maxH) {
                    if (tbodyEl.children.length === 1) {
                        var prevSiblingCount = currentBody.children.length - (capNode ? 2 : 1);
                        if (prevSiblingCount > 0) {
                            if (capNode) currentBody.removeChild(capNode);
                            currentBody.removeChild(tblEl);
                            openNewPage(sectionCounter, currentOrient);
                            if (capNode) currentBody.appendChild(capNode);
                            currentBody.appendChild(tblEl);
                        }
                    } else {
                        tbodyEl.removeChild(tr);
                        openNewPage(sectionCounter, currentOrient);
                        tblEl = createTableElementSkeleton(cols, '');
                        tbodyEl = tblEl.querySelector('tbody');
                        tbodyEl.appendChild(tr);
                        currentBody.appendChild(tblEl);
                    }
                }
            }
            continue;
        }

        var groupEnd = i;
        while (
            blocks[groupEnd].keepWithNext &&
            groupEnd + 1 < blocks.length &&
            !blocks[groupEnd + 1].pageBreakBefore &&
            !blocks[groupEnd + 1].isTable &&
            ((blocks[groupEnd + 1].orientation || currentOrient) === currentOrient)
        ) {
            groupEnd++;
            if (groupEnd - i >= 2) break;
        }

        var insertedNodes = [];
        for (var g = i; g <= groupEnd; g++) {
            var wrap = document.createElement('div');
            wrap.innerHTML = blocks[g].html;
            var node = wrap.firstElementChild || wrap;
            if (blocks[g].previewKey) {
                node.setAttribute('data-preview-key', blocks[g].previewKey);
            }
            if (currentBody.children.length === 0 && node.classList &&
                (node.classList.contains('book-bab-header') || node.classList.contains('book-sub-header'))) {
                node.classList.add('is-first-on-page');
            }
            currentBody.appendChild(node);
            insertedNodes.push({ node: node, blk: blocks[g] });
        }

        if (getCurrentBodyHeight(currentBody) > maxH && currentBody.children.length > insertedNodes.length) {
            for (var rm = 0; rm < insertedNodes.length; rm++) {
                currentBody.removeChild(insertedNodes[rm].node);
            }
            openNewPage(sectionCounter, currentOrient);
            for (var ad = 0; ad < insertedNodes.length; ad++) {
                var n2 = insertedNodes[ad].node;
                if (ad === 0 && n2.classList &&
                    (n2.classList.contains('book-bab-header') || n2.classList.contains('book-sub-header'))) {
                    n2.classList.add('is-first-on-page');
                }
                currentBody.appendChild(n2);
            }
        }

        for (var k = 0; k < insertedNodes.length; k++) {
            if (insertedNodes[k].blk.anchorId) {
                anchorPageMap[insertedNodes[k].blk.anchorId] = pages.length;
            }
        }

        i = groupEnd;
    }

    return { pages: pages, anchorPageMap: anchorPageMap };
}

// ==========================================================================
// RENDER 1: SK KEPALA PUSKESMAS (KOP 3 BARIS, CATCHWORD NON-LAMPIRAN, TTD LAMPIRAN)
// ==========================================================================

function isNumberingToken(tok) {
    if (!tok) return false;
    return /^\(?\d{1,3}[a-zA-Z]?\)?[.)]?$/.test(tok) || /^\(?[a-zA-Z]\)?[.)]$/.test(tok);
}

function cleanCatchwordWord(tok) {
    return String(tok || '').replace(/^[\(\[\{"'“‘]+|[\.,;:!\?\)\]\}""'’]+$/g, '');
}

function extractFirstWordForCatchword(nextPageBodyEl) {
    if (!nextPageBodyEl) return '';
    var txt = (nextPageBodyEl.innerText || nextPageBodyEl.textContent || '').trim();
    if (!txt) return '';

    var rawTokens = txt.split(/\s+/);
    var tokens = [];
    for (var i = 0; i < rawTokens.length; i++) {
        var t = rawTokens[i].trim();
        if (!t) continue;
        if (!/[A-Za-z0-9\u00C0-\u024F]/.test(t)) continue;
        tokens.push(t);
    }
    if (tokens.length === 0) return '';

    var firstTok = tokens[0];
    if (isNumberingToken(firstTok)) {
        if (tokens.length >= 2) {
            var nextWord = cleanCatchwordWord(tokens[1]) || tokens[1];
            return firstTok + ' ' + nextWord + '...';
        }
        return firstTok + '...';
    }

    var firstWord = cleanCatchwordWord(firstTok) || firstTok;
    return firstWord + '...';
}

// Blok Penetapan & Tanda Tangan SK (identik untuk Batang Tubuh & setiap Lampiran SK)
function buildSKSignatureHtml(idData, puskUpper, extraMarginTop) {
    var styleAttr = extraMarginTop ? (' style="margin-top:' + extraMarginTop + ';"') : '';
    return '<div class="sk-sig-wrap"' + styleAttr + '>' +
        '<div class="sk-sig-box">' +
            '<table class="sk-sig-meta-table">' +
                '<tr><td style="width:29mm;">Ditetapkan di</td><td>' + escapeHtml(idData.kota) + '</td></tr>' +
                '<tr><td>pada tanggal</td><td>' + escapeHtml(formatTanggalIndo(skState.tanggal)) + '</td></tr>' +
            '</table>' +
            '<div class="sk-sig-jabatan">KEPALA ' + escapeHtml(puskUpper) + ',</div>' +
            '<div class="sk-sig-space"></div>' +
            '<div class="sk-sig-nama-lex">' + escapeHtml(idData.namaSK || 'NAMA PEJABAT') + '</div>' +
        '</div>' +
    '</div>';
}

function buildSKBlocks(idData) {
    var blocks = [];
    var nomor = (skState.nomorLengkap || '').trim() || assembleNomor(skState.kodeDepan, skState.noUrut, skState.kodeUnit, skState.tahun);
    var judulUpper = (skState.judul || '').trim().toUpperCase();
    var puskUpper = idData.puskesmas.toUpperCase();

    // 1. Kop Surat Resmi 3 Baris (Alamat, Telepon & Laman, Pos-el)
    if (skState.showKop) {
        var addrHtml = '';
        if (idData.alamat1) addrHtml += '<div class="sk-kop-addr">' + escapeHtml(idData.alamat1) + '</div>';
        if (idData.alamat2) addrHtml += '<div class="sk-kop-addr">' + escapeHtml(idData.alamat2) + '</div>';
        if (idData.alamat3) addrHtml += '<div class="sk-kop-addr">' + escapeHtml(idData.alamat3) + '</div>';

        blocks.push({
            orientation: 'portrait',
            previewKey: 'sk-kop',
            html: '<div>' +
                '<div class="sk-kop-wrap">' +
                    logoImgHtml('sk-kop-logo', idData.logoSrc) +
                    '<div class="sk-kop-text">' +
                        '<div class="sk-kop-pemda">' + escapeHtml(idData.pemda) + '</div>' +
                        '<div class="sk-kop-dinas">' + escapeHtml(idData.dinas) + '</div>' +
                        '<div class="sk-kop-pusk">' + escapeHtml(idData.puskesmas) + '</div>' +
                        addrHtml +
                    '</div>' +
                '</div>' +
                '<div class="sk-kop-double-line"></div>' +
            '</div>',
            keepWithNext: true
        });
    }

    // 2. Judul SK
    var nomorPrefix = skState.nomorColon ? 'NOMOR : ' : 'NOMOR ';
    var rahmatHtml = skState.showRahmat
        ? '<div class="sk-title-gap-extra"></div><div class="sk-title-line">DENGAN RAHMAT TUHAN YANG MAHA ESA</div>'
        : '';

    blocks.push({
        orientation: 'portrait',
        previewKey: 'sk-title',
        html: '<div class="sk-title-block">' +
            '<div class="sk-title-line">KEPUTUSAN KEPALA ' + escapeHtml(puskUpper) + '</div>' +
            '<div class="sk-title-line">' + nomorPrefix + escapeHtml(nomor) + '</div>' +
            '<div class="sk-title-gap-extra"></div>' +
            '<div class="sk-title-line">TENTANG</div>' +
            '<div class="sk-title-line">' + escapeHtml(judulUpper) + '</div>' +
            rahmatHtml +
            '<div class="sk-title-gap"></div>' +
            '<div class="sk-title-line">KEPALA ' + escapeHtml(puskUpper) + ',</div>' +
        '</div>',
        keepWithNext: false
    });

    // 3. Menimbang
    for (var m = 0; m < skState.menimbang.length; m++) {
        var mText = (skState.menimbang[m] || '').trim();
        if (!mText) continue;
        blocks.push({
            orientation: 'portrait',
            previewKey: 'sk-menimbang-' + m,
            html: '<table class="sk-row-table"><tr>' +
                '<td class="sk-col-lbl">' + (m === 0 ? 'Menimbang' : '') + '</td>' +
                '<td class="sk-col-colon">' + (m === 0 ? ':' : '') + '</td>' +
                '<td class="sk-col-num">' + getAlphaLabel(m) + '.</td>' +
                '<td class="sk-col-val">' + escapeHtml(mText) + '</td>' +
            '</tr></table>',
            keepWithNext: false
        });
    }

    // 4. Mengingat
    for (var g = 0; g < skState.mengingat.length; g++) {
        var gText = (skState.mengingat[g] || '').trim();
        if (!gText) continue;
        blocks.push({
            orientation: 'portrait',
            previewKey: 'sk-mengingat-' + g,
            html: '<table class="sk-row-table"><tr>' +
                '<td class="sk-col-lbl">' + (g === 0 ? 'Mengingat' : '') + '</td>' +
                '<td class="sk-col-colon">' + (g === 0 ? ':' : '') + '</td>' +
                '<td class="sk-col-num">' + (g + 1) + '.</td>' +
                '<td class="sk-col-val">' + escapeHtml(gText) + '</td>' +
            '</tr></table>',
            keepWithNext: false
        });
    }

    // 5. Memperhatikan (Hanya tampil jika ceklis skShowMemperhatikan dicentang)
    if (skState.showMemperhatikan) {
        var mpRendered = 0;
        for (var mp = 0; mp < skState.memperhatikan.length; mp++) {
            var mpText = (skState.memperhatikan[mp] || '').trim();
            if (!mpText) continue;
            blocks.push({
                orientation: 'portrait',
                previewKey: 'sk-memperhatikan-' + mp,
                html: '<table class="sk-row-table"><tr>' +
                    '<td class="sk-col-lbl">' + (mpRendered === 0 ? 'Memperhatikan' : '') + '</td>' +
                    '<td class="sk-col-colon">' + (mpRendered === 0 ? ':' : '') + '</td>' +
                    '<td class="sk-col-num">' + (mpRendered + 1) + '.</td>' +
                    '<td class="sk-col-val">' + escapeHtml(mpText) + '</td>' +
                '</tr></table>',
                keepWithNext: false
            });
            mpRendered++;
        }
    }

    // 6. MEMUTUSKAN & Menetapkan
    blocks.push({
        orientation: 'portrait',
        html: '<div class="sk-memutuskan">MEMUTUSKAN:</div>',
        keepWithNext: true
    });

    blocks.push({
        orientation: 'portrait',
        html: '<table class="sk-row-table"><tr>' +
            '<td class="sk-col-lbl">Menetapkan</td>' +
            '<td class="sk-col-colon">:</td>' +
            '<td class="sk-col-val" style="font-weight:bold;">KEPUTUSAN KEPALA ' + escapeHtml(puskUpper) + ' TENTANG ' + escapeHtml(judulUpper) + '.</td>' +
        '</tr></table>',
        keepWithNext: false
    });

    // 7. Diktum KESATU, KEDUA, dst.
    var dRendered = 0;
    for (var d = 0; d < skState.diktum.length; d++) {
        var dText = (skState.diktum[d] || '').trim();
        if (!dText) continue;
        blocks.push({
            orientation: 'portrait',
            previewKey: 'sk-diktum-' + d,
            html: '<table class="sk-row-table"><tr>' +
                '<td class="sk-col-lbl">' + getDiktumLabel(dRendered) + '</td>' +
                '<td class="sk-col-colon">:</td>' +
                '<td class="sk-col-val">' + escapeHtml(dText) + '</td>' +
            '</tr></table>',
            keepWithNext: false
        });
        dRendered++;
    }

    // 8. Penetapan & Penandatangan Batang Tubuh SK
    blocks.push({
        orientation: 'portrait',
        previewKey: 'sk-sig',
        html: buildSKSignatureHtml(idData, puskUpper, ''),
        keepWithNext: false
    });

    // 9. Tembusan (Opsional)
    var validTemb = [];
    for (var ti = 0; ti < skState.tembusan.length; ti++) {
        var tt = (skState.tembusan[ti] || '').trim();
        if (tt) validTemb.push({ idx: ti, text: tt });
    }
    if (validTemb.length > 0) {
        var tItems = validTemb.map(function (t) {
            return '<li data-preview-key="sk-tembusan-' + t.idx + '">' + escapeHtml(t.text) + '</li>';
        }).join('');
        blocks.push({
            orientation: 'portrait',
            previewKey: 'sk-tembusan-0',
            html: '<div class="sk-tembusan-wrap">' +
                '<div class="sk-tembusan-title">Tembusan disampaikan kepada Yth.:</div>' +
                '<ol class="sk-tembusan-list">' + tItems + '</ol>' +
            '</div>',
            keepWithNext: false
        });
    }

    // 10. Multi-Lampiran SK (Catchword NONAKTIF; Tanda tangan identik dengan batang tubuh)
    var lamps = skState.lampirans || [];
    for (var li = 0; li < lamps.length; li++) {
        var lp = lamps[li];
        var lpOrient = normalizeOrientation(lp.orientation, false);
        var lampLbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(li));
        var lampKey = 'sk-lamp-' + li;

        blocks.push({
            pageBreakBefore: true,
            orientation: lpOrient,
            previewKey: lampKey,
            keepWithNext: true,
            html: '<div class="sk-lamp-header-wrap">' +
                '<div class="sk-lamp-header-box">' +
                    '<table class="sk-lamp-header-table">' +
                        '<tr><td colspan="3" style="font-weight:bold;">' + lampLbl + '</td></tr>' +
                        '<tr><td colspan="3">KEPUTUSAN KEPALA ' + escapeHtml(puskUpper) + '</td></tr>' +
                        '<tr><td style="width:22mm;">NOMOR</td><td style="width:4mm;">:</td><td>' + escapeHtml(nomor) + '</td></tr>' +
                        '<tr><td>TENTANG</td><td>:</td><td>' + escapeHtml(judulUpper) + '</td></tr>' +
                    '</table>' +
                '</div>' +
            '</div>'
        });

        if ((lp.judul || '').trim()) {
            blocks.push({
                orientation: lpOrient,
                html: '<div class="sk-lamp-title">' + escapeHtml(lp.judul.trim().toUpperCase()) + '</div>',
                keepWithNext: false
            });
        }

        var introBlocks = parseRichTextToBlocks(lp.intro, false, lpOrient, lampKey + '-intro');
        for (var ib = 0; ib < introBlocks.length; ib++) blocks.push(introBlocks[ib]);

        appendDynamicTablesAsBlocks(blocks, lp.tables || [], lpOrient, lampKey);

        var outroBlocks = parseRichTextToBlocks(lp.outro, false, lpOrient, lampKey + '-outro');
        for (var ob = 0; ob < outroBlocks.length; ob++) blocks.push(outroBlocks[ob]);

        // Penetapan & Tanda Tangan di Tiap Lampiran (bentuk sama persis dengan batang tubuh SK)
        blocks.push({
            orientation: lpOrient,
            html: buildSKSignatureHtml(idData, puskUpper, '14px'),
            keepWithNext: false
        });
    }

    return blocks;
}

function renderSKPreview(container, idData) {
    var blocks = buildSKBlocks(idData);
    var result = paginateFlowBlocks(container, blocks, function (pageIdx, orient, secId) {
        var isMainBodySK = (secId === 0);
        return createDocPageShell({
            isSK: true,
            showCatchword: isMainBodySK, // Catchword TIDAK berlaku pada Lampiran (secId > 0)
            orientation: orient,
            footerText: pageIdx > 0 ? ('- ' + (pageIdx + 1) + ' -') : ''
        });
    });

    // Isi Catchword HANYA untuk perpindahan halaman di dalam batang tubuh SK (section-id === "0")
    var pages = result.pages;
    for (var p = 0; p < pages.length; p++) {
        var catchEl = pages[p].querySelector('.sk-catchword');
        if (!catchEl) continue;
        var isMainBody = (pages[p].getAttribute('data-section-id') === '0');
        var nextIsAlsoMainBody = (p < pages.length - 1) && (pages[p + 1].getAttribute('data-section-id') === '0');
        if (isMainBody && nextIsAlsoMainBody) {
            catchEl.textContent = extractFirstWordForCatchword(pages[p + 1].querySelector('.page-body'));
        } else {
            catchEl.innerHTML = '&nbsp;';
        }
    }

    return pages.length;
}

// ==========================================================================
// RENDER 2 & 3: PEDOMAN & PANDUAN AKREDITASI (DAFTAR ISI MULTI-HALAMAN + KOP)
// ==========================================================================

function buildCoverPage(book, idData) {
    var nomor = (book.nomorLengkap || '').trim() || assembleNomor(book.kodeDepan, book.noUrut, book.kodeUnit, book.tahun);
    var page = createDocPageShell({ isCover: true, orientation: 'portrait', previewKey: 'book-cover' });
    var body = page.querySelector('.page-body');

    var subtitleHtml = (book.subjudul || '').trim()
        ? '<div class="cover-doc-subtitle">' + escapeHtml(book.subjudul.trim()) + '</div>'
        : '';

    var penyusunHtml = (book.penyusun || '').trim()
        ? '<div class="cover-penyusun-lbl">Disusun Oleh :</div><div class="cover-penyusun-val">' + escapeHtml(book.penyusun.trim()) + '</div>'
        : '';

    body.innerHTML =
        '<div class="book-cover-frame">' +
            '<div class="book-cover-inner">' +
                '<div class="cover-top">' +
                    '<div class="cover-doc-type">' + escapeHtml(book.docKind) + '</div>' +
                    '<div class="cover-doc-title">' + escapeHtml((book.judul || '').trim().toUpperCase()) + '</div>' +
                    subtitleHtml +
                    '<div class="cover-doc-nomor">Nomor : ' + escapeHtml(nomor) + '</div>' +
                '</div>' +
                '<div class="cover-middle">' +
                    logoImgHtml('cover-logo', idData.logoSrc) +
                    penyusunHtml +
                '</div>' +
                '<div class="cover-bottom">' +
                    '<div>' + escapeHtml(idData.pemda) + '</div>' +
                    '<div>' + escapeHtml(idData.dinas) + '</div>' +
                    '<div>' + escapeHtml(idData.puskesmas) + '</div>' +
                    '<div class="cover-tahun">TAHUN ' + escapeHtml((book.tahunCover || getDefaultYear()).trim()) + '</div>' +
                '</div>' +
            '</div>' +
        '</div>';

    return page;
}

function buildPengesahanPage(book, idData, romanPageLabel) {
    var nomor = (book.nomorLengkap || '').trim() || assembleNomor(book.kodeDepan, book.noUrut, book.kodeUnit, book.tahun);
    var page = createDocPageShell({ orientation: 'portrait', footerText: romanPageLabel, previewKey: 'book-pengesahan' });
    var body = page.querySelector('.page-body');

    body.innerHTML =
        '<div class="front-section-title">LEMBAR PENGESAHAN</div>' +
        '<table class="pengesahan-meta-table">' +
            '<tr><td style="width:45mm; font-weight:bold;">Jenis Dokumen</td><td style="width:5mm;">:</td><td>' + escapeHtml(book.docKind) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Judul Dokumen</td><td>:</td><td style="font-weight:bold;">' + escapeHtml((book.judul || '').trim().toUpperCase()) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Nomor Dokumen</td><td>:</td><td>' + escapeHtml(nomor) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Unit / Instansi</td><td>:</td><td>' + escapeHtml(idData.puskesmas) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Penyusun</td><td>:</td><td>' + escapeHtml(book.penyusun || '-') + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Tanggal Berlaku</td><td>:</td><td>' + escapeHtml(formatTanggalIndo(book.tanggal)) + '</td></tr>' +
        '</table>' +
        '<p class="doc-para">Dokumen ' + escapeHtml(book.docKind.toLowerCase()) + ' ini telah diperiksa dan disahkan untuk digunakan sebagai acuan resmi dalam penyelenggaraan pelayanan dan kegiatan di lingkungan ' + escapeHtml(idData.puskesmas) + '.</p>' +
        '<table class="pengesahan-sig-grid">' +
            '<tr>' +
                '<td>Disiapkan Oleh,</td>' +
                '<td>' + escapeHtml(idData.kota) + ', ' + escapeHtml(formatTanggalIndo(book.tanggal)) + '</td>' +
            '</tr>' +
            '<tr>' +
                '<td style="font-weight:bold;">' + escapeHtml(book.jabatanPenyusun || 'Tim Penyusun') + '</td>' +
                '<td style="font-weight:bold;">Kepala ' + escapeHtml(idData.puskesmas) + '</td>' +
            '</tr>' +
            '<tr>' +
                '<td class="pengesahan-sig-space"></td>' +
                '<td class="pengesahan-sig-space"></td>' +
            '</tr>' +
            '<tr>' +
                '<td class="pengesahan-sig-nama">' + escapeHtml(book.namaPenyusun || '-') + '</td>' +
                '<td class="pengesahan-sig-nama">' + escapeHtml(idData.kaPuskesmas) + '</td>' +
            '</tr>' +
            '<tr>' +
                '<td>' + (book.nipPenyusun ? 'NIP. ' + escapeHtml(book.nipPenyusun) : '') + '</td>' +
                '<td>NIP. ' + escapeHtml(idData.nipKa) + '</td>' +
            '</tr>' +
        '</table>';

    return page;
}

function renderKataPengantarPages(container, book, idData, startRomanNum) {
    var blocks = [{
        orientation: 'portrait',
        previewKey: 'book-katapengantar',
        keepWithNext: true,
        html: '<div class="front-section-title">KATA PENGANTAR</div>'
    }];

    var paraBlocks = parseRichTextToBlocks(book.kataPengantar, true, 'portrait');
    for (var i = 0; i < paraBlocks.length; i++) blocks.push(paraBlocks[i]);

    blocks.push({
        orientation: 'portrait',
        keepWithNext: false,
        html: '<div style="margin-top:12mm; display:flex; justify-content:flex-end;">' +
            '<div style="width:76mm; text-align:center; line-height:1.38;">' +
                '<div>' + escapeHtml(idData.kota) + ', ' + escapeHtml(formatTanggalIndo(book.tanggal)) + '</div>' +
                '<div style="font-weight:bold;">Kepala ' + escapeHtml(idData.puskesmas) + '</div>' +
                '<div style="height:18mm;"></div>' +
                '<div class="pengesahan-sig-nama">' + escapeHtml(idData.kaPuskesmas) + '</div>' +
                '<div>NIP. ' + escapeHtml(idData.nipKa) + '</div>' +
            '</div>' +
        '</div>'
    });

    var res = paginateFlowBlocks(container, blocks, function (idx) {
        return createDocPageShell({
            orientation: 'portrait',
            footerText: toSmallRoman(startRomanNum + idx)
        });
    });

    return res.pages.length;
}

function insertPaginatedTOCPages(container, insertBeforeNode, tocEntries, startRomanNum) {
    var createdCount = 0;
    var currentPage = null;
    var currentBody = null;
    var currentTbody = null;
    var maxH = 0;

    function openTOCPage(isFirst) {
        var romLabel = toSmallRoman(startRomanNum + createdCount);
        currentPage = createDocPageShell({
            orientation: 'portrait',
            footerText: romLabel,
            previewKey: isFirst ? 'book-toc' : ''
        });
        if (insertBeforeNode) {
            container.insertBefore(currentPage, insertBeforeNode);
        } else {
            container.appendChild(currentPage);
        }
        currentBody = currentPage.querySelector('.page-body');
        maxH = getAvailableBodyHeight(currentPage);

        if (isFirst) {
            var titleDiv = document.createElement('div');
            titleDiv.className = 'front-section-title';
            titleDiv.textContent = 'DAFTAR ISI';
            currentBody.appendChild(titleDiv);
        }

        var tbl = document.createElement('table');
        tbl.className = 'toc-table';
        tbl.innerHTML = '<tbody></tbody>';
        currentBody.appendChild(tbl);
        currentTbody = tbl.querySelector('tbody');
        createdCount++;
    }

    openTOCPage(true);

    for (var i = 0; i < tocEntries.length; i++) {
        var item = tocEntries[i];
        var tr = document.createElement('tr');
        tr.className = item.rowClass;
        tr.innerHTML = '<td>' + item.titleHtml + '</td><td class="toc-page-cell">' + escapeHtml(item.pageText) + '</td>';
        currentTbody.appendChild(tr);

        if (getCurrentBodyHeight(currentBody) > maxH && currentTbody.children.length > 1) {
            currentTbody.removeChild(tr);
            openTOCPage(false);
            currentTbody.appendChild(tr);
        }
    }

    return createdCount;
}

function buildBookKopHtml(idData) {
    var addrHtml = '';
    if (idData.alamat1) addrHtml += '<div class="sk-kop-addr">' + escapeHtml(idData.alamat1) + '</div>';
    if (idData.alamat2) addrHtml += '<div class="sk-kop-addr">' + escapeHtml(idData.alamat2) + '</div>';
    if (idData.alamat3) addrHtml += '<div class="sk-kop-addr">' + escapeHtml(idData.alamat3) + '</div>';

    return '<div>' +
        '<div class="sk-kop-wrap">' +
            logoImgHtml('sk-kop-logo', idData.logoSrc) +
            '<div class="sk-kop-text">' +
                '<div class="sk-kop-pemda">' + escapeHtml(idData.pemda) + '</div>' +
                '<div class="sk-kop-dinas">' + escapeHtml(idData.dinas) + '</div>' +
                '<div class="sk-kop-pusk">' + escapeHtml(idData.puskesmas) + '</div>' +
                addrHtml +
            '</div>' +
        '</div>' +
        '<div class="sk-kop-double-line"></div>' +
    '</div>';
}

function buildBookBodyBlocks(book, idData) {
    var blocks = [];
    var chapters = book.chapters || [];
    idData = idData || getIdentityData();

    if (book.showKop) {
        var firstOrient = (chapters.length > 0) ? normalizeOrientation(chapters[0].orientation, false) : 'portrait';
        blocks.push({
            orientation: firstOrient,
            previewKey: 'book-kop',
            html: buildBookKopHtml(idData),
            keepWithNext: true
        });
    }

    for (var i = 0; i < chapters.length; i++) {
        var ch = chapters[i];
        var chOrient = normalizeOrientation(ch.orientation, false);
        var rom = getRoman(i);
        var babKey = 'book-bab-' + i;

        blocks.push({
            anchorId: 'bab-' + i,
            previewKey: babKey,
            orientation: chOrient,
            pageBreakBefore: (i > 0 && !!book.babNewPage),
            keepWithNext: true,
            html: '<div class="book-bab-header">BAB ' + rom + '<br>' + escapeHtml((ch.judul || '').trim().toUpperCase()) + '</div>'
        });

        var introBlocks = parseRichTextToBlocks(ch.intro, true, chOrient, babKey + '-intro');
        for (var ib = 0; ib < introBlocks.length; ib++) blocks.push(introBlocks[ib]);

        var subs = ch.subs || [];
        for (var s = 0; s < subs.length; s++) {
            var sub = subs[s];
            var subRawOrient = normalizeOrientation(sub.orientation, true);
            var subOrient = (subRawOrient === 'inherit') ? chOrient : subRawOrient;
            var letter = String.fromCharCode(65 + (s % 26));
            var subKey = 'book-sub-' + i + '-' + s;

            blocks.push({
                anchorId: 'sub-' + i + '-' + s,
                previewKey: subKey,
                orientation: subOrient,
                keepWithNext: true,
                html: '<div class="book-sub-header">' + letter + '. ' + escapeHtml((sub.judul || '').trim()) + '</div>'
            });

            var subBlocks = parseRichTextToBlocks(sub.isi, true, subOrient, subKey + '-isi');
            for (var sb = 0; sb < subBlocks.length; sb++) blocks.push(subBlocks[sb]);

            appendDynamicTablesAsBlocks(blocks, sub.tables || [], subOrient, subKey);
        }
    }

    var lamps = book.lampirans || [];
    for (var li = 0; li < lamps.length; li++) {
        var lp = lamps[li];
        var lpOrient = normalizeOrientation(lp.orientation, false);
        var lampLbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(li));
        var lampTitleClean = (lp.judul || '').trim().toUpperCase();
        var lampHeaderHtml = lampTitleClean
            ? (lampLbl + '<br>' + escapeHtml(lampTitleClean))
            : lampLbl;
        var lampKey = 'book-lamp-' + li;

        blocks.push({
            anchorId: 'lamp-' + li,
            previewKey: lampKey,
            orientation: lpOrient,
            pageBreakBefore: true,
            keepWithNext: true,
            html: '<div class="book-lamp-header">' + lampHeaderHtml + '</div>'
        });

        var lIntro = parseRichTextToBlocks(lp.intro, false, lpOrient, lampKey + '-intro');
        for (var k = 0; k < lIntro.length; k++) blocks.push(lIntro[k]);

        appendDynamicTablesAsBlocks(blocks, lp.tables || [], lpOrient, lampKey);

        var lOutro = parseRichTextToBlocks(lp.outro, false, lpOrient, lampKey + '-outro');
        for (var k2 = 0; k2 < lOutro.length; k2++) blocks.push(lOutro[k2]);
    }

    return blocks;
}

function renderBookPreview(container, book, idData) {
    var nomor = (book.nomorLengkap || '').trim() || assembleNomor(book.kodeDepan, book.noUrut, book.kodeUnit, book.tahun);
    var pageCount = 0;

    container.appendChild(buildCoverPage(book, idData));
    pageCount++;

    var frontEntries = [];
    var romanCounter = 1;

    if (book.showPengesahan) {
        var pLabel = toSmallRoman(romanCounter++);
        container.appendChild(buildPengesahanPage(book, idData, pLabel));
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'LEMBAR PENGESAHAN', pageText: pLabel });
        pageCount++;
    }

    if (book.showKataPengantar) {
        var kpStartLabel = toSmallRoman(romanCounter);
        var kpPagesCount = renderKataPengantarPages(container, book, idData, romanCounter);
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'KATA PENGANTAR', pageText: kpStartLabel });
        romanCounter += kpPagesCount;
        pageCount += kpPagesCount;
    }

    var tocStartRoman = romanCounter;
    if (book.showDaftarIsi) {
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'DAFTAR ISI', pageText: toSmallRoman(tocStartRoman) });
    }

    var judulUpper = escapeHtml((book.judul || '').trim().toUpperCase());
    var nomorSafe = escapeHtml(nomor);
    var bodyBlocks = buildBookBodyBlocks(book, idData);
    var bodyResult = paginateFlowBlocks(container, bodyBlocks, function (idx, orient) {
        if (book.showFooter) {
            return createDocPageShell({
                orientation: orient,
                isBookFooter: true,
                footerHtml:
                    '<span class="footer-doc-title">' + judulUpper + '</span>' +
                    '<span class="footer-doc-right">' +
                        '<span class="footer-doc-nomor">No. ' + nomorSafe + '</span>' +
                        '<span class="footer-page-num">' + (idx + 1) + '</span>' +
                    '</span>'
            });
        }
        return createDocPageShell({ orientation: orient });
    });

    pageCount += bodyResult.pages.length;

    if (book.showDaftarIsi) {
        var allTocEntries = frontEntries.slice();
        var chapters = book.chapters || [];
        for (var i = 0; i < chapters.length; i++) {
            var ch = chapters[i];
            var babPage = bodyResult.anchorPageMap['bab-' + i] || 1;
            allTocEntries.push({
                rowClass: 'toc-row-bab',
                titleHtml: 'BAB ' + getRoman(i) + ' &nbsp; ' + escapeHtml((ch.judul || '').trim().toUpperCase()),
                pageText: String(babPage)
            });

            var subs = ch.subs || [];
            for (var s = 0; s < subs.length; s++) {
                var letter = String.fromCharCode(65 + (s % 26));
                var subPage = bodyResult.anchorPageMap['sub-' + i + '-' + s] || babPage;
                allTocEntries.push({
                    rowClass: 'toc-row-sub',
                    titleHtml: letter + '. ' + escapeHtml((subs[s].judul || '').trim()),
                    pageText: String(subPage)
                });
            }
        }
        var lamps = book.lampirans || [];
        for (var li = 0; li < lamps.length; li++) {
            var lampLbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(li));
            var lpTitle = (lamps[li].judul || '').trim().toUpperCase();
            var lpPage = bodyResult.anchorPageMap['lamp-' + li] || 1;
            allTocEntries.push({
                rowClass: 'toc-row-bab',
                titleHtml: lampLbl + (lpTitle ? ' &nbsp; ' + escapeHtml(lpTitle) : ''),
                pageText: String(lpPage)
            });
        }

        var firstBodyPage = bodyResult.pages.length > 0 ? bodyResult.pages[0] : null;
        var tocPagesCount = insertPaginatedTOCPages(container, firstBodyPage, allTocEntries, tocStartRoman);
        pageCount += tocPagesCount;
    }

    return pageCount;
}

// ==========================================================================
// RENDER UTAMA PREVIEW + ZOOM + AUTO-SCROLL HALAMAN AKTIF
// ==========================================================================

function updatePreview() {
    var container = document.getElementById('previewAreaContainer');
    container.innerHTML = '';
    var idData = getIdentityData();

    if (currentDocMode === 'sk') {
        totalRenderedPages = renderSKPreview(container, idData);
    } else {
        totalRenderedPages = renderBookPreview(container, getActiveBook(), idData);
    }

    var landCount = container.querySelectorAll('.doc-page.is-landscape').length;
    applyPreviewZoomLayout();

    if (activePreviewFocusKey) {
        applyPreviewFocusHighlight(false);
    }

    var badgeEl = document.getElementById('pageSummaryBadge');
    if (badgeEl) {
        var modeTitle = currentDocMode === 'sk' ? 'SK' : (currentDocMode === 'pedoman' ? 'Pedoman' : 'Panduan');
        var fontInfo = FONT_FAMILIES[currentFontFamily].label + ' ' + currentFontSize + 'pt';
        var landInfo = landCount > 0 ? (' • ' + landCount + ' Land.') : '';
        var extra = currentDocMode === 'sk' ? (' • Spasi ' + skState.lineSpacing.replace('.', ',')) : '';
        badgeEl.innerHTML = '<i class="fa-solid fa-layer-group"></i> ' + totalRenderedPages +
            ' Hal. (' + modeTitle + ' • ' + PAPER_SIZES[currentPaperSize].label + landInfo + ' • ' + fontInfo + extra + ')';
    }
}

// ==========================================================================
// SIMPAN & UPLOAD CSV TERSTRUKTUR v2.9 (KOMPATIBEL PENUH v2.1 s.d. v2.9)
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
    return name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function saveToCSV() {
    var lines = [];
    lines.push(csvRow(['TIPE', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8']));

    var a3El = document.getElementById('cfgAlamat3');
    var metaPairs = [
        ['app', 'DokumenAkreditasiBuilderPro_v2.9'],
        ['docMode', currentDocMode],
        ['paperSize', currentPaperSize],
        ['paperMode', currentPaperSize + '-portrait'],
        ['fontFamily', currentFontFamily],
        ['fontSize', String(currentFontSize)],
        ['cfgPemda', document.getElementById('cfgPemda').value],
        ['cfgDinas', document.getElementById('cfgDinas').value],
        ['cfgPuskesmas', document.getElementById('cfgPuskesmas').value],
        ['cfgAlamat1', document.getElementById('cfgAlamat1').value],
        ['cfgAlamat2', document.getElementById('cfgAlamat2').value],
        ['cfgAlamat3', a3El ? a3El.value : ''],
        ['cfgKota', document.getElementById('cfgKota').value],
        ['cfgNamaSK', document.getElementById('cfgNamaSK').value],
        ['cfgKaPuskesmas', document.getElementById('cfgKaPuskesmas').value],
        ['cfgNipKa', document.getElementById('cfgNipKa').value]
    ];
    for (var m = 0; m < metaPairs.length; m++) {
        lines.push(csvRow(['META', metaPairs[m][0], metaPairs[m][1]]));
    }

    var filenameBase = '';

    if (currentDocMode === 'sk') {
        var skMeta = [
            ['judul', skState.judul],
            ['kodeDepan', skState.kodeDepan],
            ['noUrut', skState.noUrut],
            ['kodeUnit', skState.kodeUnit],
            ['tahun', skState.tahun],
            ['nomorLengkap', skState.nomorLengkap],
            ['isManualNomor', skState.isManualNomor ? '1' : '0'],
            ['tanggal', skState.tanggal],
            ['lineSpacing', skState.lineSpacing || '1'],
            ['showKop', skState.showKop ? '1' : '0'],
            ['showRahmat', skState.showRahmat ? '1' : '0'],
            ['showMemperhatikan', skState.showMemperhatikan ? '1' : '0'],
            ['nomorColon', skState.nomorColon ? '1' : '0']
        ];
        for (var sm = 0; sm < skMeta.length; sm++) lines.push(csvRow(['SK_META', skMeta[sm][0], skMeta[sm][1]]));
        for (var a = 0; a < skState.menimbang.length; a++) lines.push(csvRow(['SK_MENIMBANG', skState.menimbang[a]]));
        for (var b = 0; b < skState.mengingat.length; b++) lines.push(csvRow(['SK_MENGINGAT', skState.mengingat[b]]));
        for (var c = 0; c < skState.memperhatikan.length; c++) lines.push(csvRow(['SK_MEMPERHATIKAN', skState.memperhatikan[c]]));
        for (var d = 0; d < skState.diktum.length; d++) lines.push(csvRow(['SK_DIKTUM', skState.diktum[d]]));
        for (var e = 0; e < skState.tembusan.length; e++) lines.push(csvRow(['SK_TEMBUSAN', skState.tembusan[e]]));

        var skLamps = skState.lampirans || [];
        for (var li = 0; li < skLamps.length; li++) {
            var lp = skLamps[li];
            lines.push(csvRow(['SK_LAMP', String(li), lp.judul || '', lp.intro || '', lp.outro || '', normalizeOrientation(lp.orientation, false)]));
            var tbls = lp.tables || [];
            for (var ti = 0; ti < tbls.length; ti++) {
                var tb = tbls[ti];
                lines.push(csvRow(['SK_LAMP_TBL_HEAD', String(li), String(ti), tb.judul || ''].concat(tb.cols || [])));
                var tRows = tb.rows || [];
                for (var ri = 0; ri < tRows.length; ri++) {
                    lines.push(csvRow(['SK_LAMP_TBL_ROW', String(li), String(ti), ''].concat(tRows[ri] || [])));
                }
            }
        }
        filenameBase = 'SK - ' + (skState.judul || getTodayISO());
    } else {
        var bk = getActiveBook();
        var bkMeta = [
            ['judul', bk.judul],
            ['subjudul', bk.subjudul],
            ['kodeDepan', bk.kodeDepan],
            ['noUrut', bk.noUrut],
            ['kodeUnit', bk.kodeUnit],
            ['tahun', bk.tahun],
            ['nomorLengkap', bk.nomorLengkap],
            ['isManualNomor', bk.isManualNomor ? '1' : '0'],
            ['penyusun', bk.penyusun],
            ['tahunCover', bk.tahunCover],
            ['tanggal', bk.tanggal],
            ['showKop', bk.showKop ? '1' : '0'],
            ['showPengesahan', bk.showPengesahan ? '1' : '0'],
            ['showKataPengantar', bk.showKataPengantar ? '1' : '0'],
            ['showDaftarIsi', bk.showDaftarIsi ? '1' : '0'],
            ['babNewPage', bk.babNewPage ? '1' : '0'],
            ['showFooter', bk.showFooter ? '1' : '0'],
            ['jabatanPenyusun', bk.jabatanPenyusun],
            ['namaPenyusun', bk.namaPenyusun],
            ['nipPenyusun', bk.nipPenyusun],
            ['kataPengantar', bk.kataPengantar]
        ];
        for (var bm = 0; bm < bkMeta.length; bm++) lines.push(csvRow(['BOOK_META', bkMeta[bm][0], bkMeta[bm][1]]));

        for (var chIdx = 0; chIdx < bk.chapters.length; chIdx++) {
            var ch = bk.chapters[chIdx];
            lines.push(csvRow(['BOOK_BAB', String(chIdx), ch.judul || '', ch.intro || '', normalizeOrientation(ch.orientation, false)]));
            var subs = ch.subs || [];
            for (var sIdx = 0; sIdx < subs.length; sIdx++) {
                var sb = subs[sIdx];
                lines.push(csvRow(['BOOK_SUB', String(chIdx), String(sIdx), sb.judul || '', sb.isi || '', normalizeOrientation(sb.orientation, true)]));
                var sTbls = sb.tables || [];
                for (var st = 0; st < sTbls.length; st++) {
                    var stb = sTbls[st];
                    lines.push(csvRow(['BOOK_SUB_TBL_HEAD', String(chIdx), String(sIdx), String(st), stb.judul || ''].concat(stb.cols || [])));
                    var sRows = stb.rows || [];
                    for (var sr = 0; sr < sRows.length; sr++) {
                        lines.push(csvRow(['BOOK_SUB_TBL_ROW', String(chIdx), String(sIdx), String(st), ''].concat(sRows[sr] || [])));
                    }
                }
            }
        }

        var bLamps = bk.lampirans || [];
        for (var bli = 0; bli < bLamps.length; bli++) {
            var blp = bLamps[bli];
            lines.push(csvRow(['BOOK_LAMP', String(bli), blp.judul || '', blp.intro || '', blp.outro || '', normalizeOrientation(blp.orientation, false)]));
            var bTbls = blp.tables || [];
            for (var bti = 0; bti < bTbls.length; bti++) {
                var btb = bTbls[bti];
                lines.push(csvRow(['BOOK_LAMP_TBL_HEAD', String(bli), String(bti), btb.judul || ''].concat(btb.cols || [])));
                var btRows = btb.rows || [];
                for (var bri = 0; bri < btRows.length; bri++) {
                    lines.push(csvRow(['BOOK_LAMP_TBL_ROW', String(bli), String(bti), ''].concat(btRows[bri] || [])));
                }
            }
        }
        filenameBase = bk.docKind + ' - ' + (bk.judul || getTodayISO());
    }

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

function trimTrailingEmpty(arr, minLen) {
    var out = arr.slice();
    while (out.length > minLen && out[out.length - 1] === '') out.pop();
    return out;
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

            var meta = {}, skMeta = {}, bkMeta = {};
            var menimbang = [], mengingat = [], memperhatikan = [], diktum = [], tembusan = [];
            var skLampMap = {}, skLampOrder = [];
            var legacyLampRows = [];
            var babMap = {}, babOrder = [];
            var bookLampMap = {}, bookLampOrder = [];
            var valid = false;

            function ensureSKLamp(key) {
                if (!skLampMap[key]) {
                    skLampMap[key] = { judul: '', intro: '', outro: '', orientation: 'portrait', tablesMap: {}, tablesOrder: [] };
                    skLampOrder.push(key);
                }
                return skLampMap[key];
            }

            function ensureBookLamp(key) {
                if (!bookLampMap[key]) {
                    bookLampMap[key] = { judul: '', intro: '', outro: '', orientation: 'portrait', tablesMap: {}, tablesOrder: [] };
                    bookLampOrder.push(key);
                }
                return bookLampMap[key];
            }

            function ensureTable(holder, tKey) {
                if (!holder.tablesMap[tKey]) {
                    holder.tablesMap[tKey] = { judul: '', cols: [], rows: [] };
                    holder.tablesOrder.push(tKey);
                }
                return holder.tablesMap[tKey];
            }

            for (var r = 0; r < rows.length; r++) {
                var c = rows[r];
                var tipe = (c[0] || '').trim().toUpperCase();

                if (tipe === 'META' && c[1]) { meta[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'SK_META' && c[1]) { skMeta[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'SK_MENIMBANG') { menimbang.push(c[1] || ''); valid = true; }
                else if (tipe === 'SK_MENGINGAT') { mengingat.push(c[1] || ''); valid = true; }
                else if (tipe === 'SK_MEMPERHATIKAN') { memperhatikan.push(c[1] || ''); valid = true; }
                else if (tipe === 'SK_DIKTUM') { diktum.push(c[1] || ''); valid = true; }
                else if (tipe === 'SK_TEMBUSAN') { tembusan.push(c[1] || ''); valid = true; }
                else if (tipe === 'SK_LAMP') {
                    var sl = ensureSKLamp(c[1] || String(skLampOrder.length));
                    sl.judul = c[2] || ''; sl.intro = c[3] || ''; sl.outro = c[4] || '';
                    sl.orientation = normalizeOrientation(c[5], false);
                    valid = true;
                }
                else if (tipe === 'SK_LAMP_TBL_HEAD') {
                    var slH = ensureSKLamp(c[1] || '0');
                    var tbH = ensureTable(slH, c[2] || '0');
                    tbH.judul = c[3] || '';
                    tbH.cols = trimTrailingEmpty(c.slice(4), 1);
                    valid = true;
                }
                else if (tipe === 'SK_LAMP_TBL_ROW') {
                    var slR = ensureSKLamp(c[1] || '0');
                    var tbR = ensureTable(slR, c[2] || '0');
                    var colLen = Math.max(1, tbR.cols.length);
                    tbR.rows.push(c.slice(4, 4 + colLen));
                    valid = true;
                }
                else if (tipe === 'SK_LAMP_ROW' && c[1]) {
                    try { legacyLampRows.push(JSON.parse(c[1])); } catch (ex) {}
                    valid = true;
                }
                else if (tipe === 'BOOK_META' && c[1]) { bkMeta[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'BOOK_BAB') {
                    var bKey = c[1] || String(babOrder.length);
                    babMap[bKey] = {
                        judul: c[2] || '',
                        intro: c[3] || '',
                        orientation: normalizeOrientation(c[4], false),
                        subsMap: {},
                        subsOrder: []
                    };
                    babOrder.push(bKey);
                    valid = true;
                }
                else if (tipe === 'BOOK_SUB') {
                    var parentBab = babMap[c[1]];
                    if (parentBab) {
                        var isV2 = (c.length >= 5 && /^\d+$/.test((c[2] || '').trim()));
                        var sKey = isV2 ? c[2].trim() : String(parentBab.subsOrder.length);
                        parentBab.subsMap[sKey] = {
                            judul: isV2 ? (c[3] || '') : (c[2] || ''),
                            isi: isV2 ? (c[4] || '') : (c[3] || ''),
                            orientation: isV2 ? normalizeOrientation(c[5], true) : 'inherit',
                            tablesMap: {},
                            tablesOrder: []
                        };
                        parentBab.subsOrder.push(sKey);
                    }
                    valid = true;
                }
                else if (tipe === 'BOOK_SUB_TBL_HEAD') {
                    var pBabH = babMap[c[1]];
                    var pSubH = pBabH && pBabH.subsMap[c[2]];
                    if (pSubH) {
                        var stbH = ensureTable(pSubH, c[3] || '0');
                        stbH.judul = c[4] || '';
                        stbH.cols = trimTrailingEmpty(c.slice(5), 1);
                    }
                    valid = true;
                }
                else if (tipe === 'BOOK_SUB_TBL_ROW') {
                    var pBabR = babMap[c[1]];
                    var pSubR = pBabR && pBabR.subsMap[c[2]];
                    if (pSubR) {
                        var stbR = ensureTable(pSubR, c[3] || '0');
                        var sColLen = Math.max(1, stbR.cols.length);
                        stbR.rows.push(c.slice(5, 5 + sColLen));
                    }
                    valid = true;
                }
                else if (tipe === 'BOOK_LAMP') {
                    var bl = ensureBookLamp(c[1] || String(bookLampOrder.length));
                    bl.judul = c[2] || ''; bl.intro = c[3] || ''; bl.outro = c[4] || '';
                    bl.orientation = normalizeOrientation(c[5], false);
                    valid = true;
                }
                else if (tipe === 'BOOK_LAMP_TBL_HEAD') {
                    var blH = ensureBookLamp(c[1] || '0');
                    var btbH = ensureTable(blH, c[2] || '0');
                    btbH.judul = c[3] || '';
                    btbH.cols = trimTrailingEmpty(c.slice(4), 1);
                    valid = true;
                }
                else if (tipe === 'BOOK_LAMP_TBL_ROW') {
                    var blR = ensureBookLamp(c[1] || '0');
                    var btbR = ensureTable(blR, c[2] || '0');
                    var bColLen = Math.max(1, btbR.cols.length);
                    btbR.rows.push(c.slice(4, 4 + bColLen));
                    valid = true;
                }
            }

            if (!valid) {
                alert('Berkas CSV bukan format ekspor Dokumen Akreditasi Builder Pro.');
                return;
            }

            var idFields = ['cfgPemda', 'cfgDinas', 'cfgPuskesmas', 'cfgAlamat1', 'cfgAlamat2', 'cfgAlamat3', 'cfgKota', 'cfgNamaSK', 'cfgKaPuskesmas', 'cfgNipKa'];
            for (var i = 0; i < idFields.length; i++) {
                if (meta[idFields[i]] !== undefined) {
                    var el = document.getElementById(idFields[i]);
                    if (el) el.value = meta[idFields[i]];
                }
            }

            if (meta.docMode === 'sk' || meta.docMode === 'pedoman' || meta.docMode === 'panduan') currentDocMode = meta.docMode;

            var loadedSize = '';
            if (meta.paperSize && PAPER_SIZES[meta.paperSize]) {
                loadedSize = meta.paperSize;
            } else if (meta.paperMode) {
                loadedSize = (meta.paperMode.indexOf('f4') === 0) ? 'f4' : 'a4';
            }
            if (loadedSize) {
                currentPaperSize = loadedSize;
                applyPaperSizeStyles(currentPaperSize);
                var pBtns = document.querySelectorAll('.paper-btn');
                for (var pb = 0; pb < pBtns.length; pb++) {
                    pBtns[pb].classList.toggle('active', pBtns[pb].getAttribute('data-size') === currentPaperSize);
                }
            }

            if (meta.fontFamily && FONT_FAMILIES[meta.fontFamily]) currentFontFamily = meta.fontFamily;
            if (meta.fontSize) currentFontSize = parseInt(meta.fontSize, 10) || 12;
            applyFontStyles();

            var docBtns = document.querySelectorAll('.doc-btn');
            for (var db = 0; db < docBtns.length; db++) {
                docBtns[db].classList.toggle('active', docBtns[db].getAttribute('data-doc') === currentDocMode);
            }

            if (currentDocMode === 'sk') {
                skState.judul = skMeta.judul || '';
                skState.kodeDepan = skMeta.kodeDepan || '188';
                skState.noUrut = skMeta.noUrut || '001';
                skState.kodeUnit = skMeta.kodeUnit || '430.9.3.15';
                skState.tahun = skMeta.tahun || getDefaultYear();
                skState.isManualNomor = (skMeta.isManualNomor === '1');
                skState.nomorLengkap = skMeta.nomorLengkap || assembleNomor(skState.kodeDepan, skState.noUrut, skState.kodeUnit, skState.tahun);
                skState.tanggal = skMeta.tanggal || getTodayISO();
                skState.lineSpacing = (skMeta.lineSpacing === '1.5') ? '1.5' : '1';
                skState.showKop = (skMeta.showKop !== '0');
                skState.showRahmat = (skMeta.showRahmat !== '0');

                if (skMeta.showMemperhatikan !== undefined) {
                    skState.showMemperhatikan = (skMeta.showMemperhatikan === '1');
                } else {
                    skState.showMemperhatikan = memperhatikan.some(function (x) { return (x || '').trim() !== ''; });
                }

                skState.nomorColon = (skMeta.nomorColon === '1');
                skState.menimbang = menimbang;
                skState.mengingat = mengingat;
                skState.memperhatikan = memperhatikan;
                skState.diktum = diktum;
                skState.tembusan = tembusan;

                if (skLampOrder.length > 0) {
                    skState.lampirans = skLampOrder.map(function (k) {
                        var item = skLampMap[k];
                        return {
                            judul: item.judul,
                            intro: item.intro,
                            outro: item.outro,
                            orientation: item.orientation || 'portrait',
                            tables: item.tablesOrder.map(function (tk) { return item.tablesMap[tk]; })
                        };
                    });
                } else if (skMeta.showLampiran === '1') {
                    var legCols = skMeta.lampCols ? skMeta.lampCols.split('|').filter(Boolean) : [];
                    skState.lampirans = [{
                        judul: skMeta.lampJudul || '',
                        intro: skMeta.lampIntro || '',
                        outro: skMeta.lampOutro || '',
                        orientation: 'portrait',
                        tables: legCols.length ? [{ judul: '', cols: legCols, rows: legacyLampRows }] : []
                    }];
                } else {
                    skState.lampirans = [];
                }
            } else {
                var bk = getActiveBook();
                bk.judul = bkMeta.judul || '';
                bk.subjudul = bkMeta.subjudul || '';
                bk.kodeDepan = bkMeta.kodeDepan || '400.7';
                bk.noUrut = bkMeta.noUrut || '001';
                bk.kodeUnit = bkMeta.kodeUnit || '430.9.3.15';
                bk.tahun = bkMeta.tahun || getDefaultYear();
                bk.isManualNomor = (bkMeta.isManualNomor === '1');
                bk.nomorLengkap = bkMeta.nomorLengkap || assembleNomor(bk.kodeDepan, bk.noUrut, bk.kodeUnit, bk.tahun);
                bk.penyusun = bkMeta.penyusun || '';
                bk.tahunCover = bkMeta.tahunCover || getDefaultYear();
                bk.tanggal = bkMeta.tanggal || getTodayISO();
                bk.showKop = (bkMeta.showKop !== undefined) ? (bkMeta.showKop === '1') : false;
                bk.showPengesahan = (bkMeta.showPengesahan !== '0');
                bk.showKataPengantar = (bkMeta.showKataPengantar === '1');
                bk.showDaftarIsi = (bkMeta.showDaftarIsi !== '0');
                bk.babNewPage = (bkMeta.babNewPage !== '0');
                bk.showFooter = (bkMeta.showFooter !== '0' && bkMeta.showRunningHeader !== '0');
                bk.jabatanPenyusun = bkMeta.jabatanPenyusun || '';
                bk.namaPenyusun = bkMeta.namaPenyusun || '';
                bk.nipPenyusun = bkMeta.nipPenyusun || '';
                bk.kataPengantar = bkMeta.kataPengantar || '';

                bk.chapters = babOrder.map(function (bKey) {
                    var bObj = babMap[bKey];
                    return {
                        judul: bObj.judul,
                        intro: bObj.intro,
                        orientation: bObj.orientation || 'portrait',
                        subs: bObj.subsOrder.map(function (sKey) {
                            var sObj = bObj.subsMap[sKey];
                            return {
                                judul: sObj.judul,
                                isi: sObj.isi,
                                orientation: sObj.orientation || 'inherit',
                                tables: sObj.tablesOrder.map(function (tk) { return sObj.tablesMap[tk]; })
                            };
                        })
                    };
                });

                bk.lampirans = bookLampOrder.map(function (lk) {
                    var lObj = bookLampMap[lk];
                    return {
                        judul: lObj.judul,
                        intro: lObj.intro,
                        outro: lObj.outro,
                        orientation: lObj.orientation || 'portrait',
                        tables: lObj.tablesOrder.map(function (tk) { return lObj.tablesMap[tk]; })
                    };
                });
            }

            clearPreviewFocusRing();
            syncUIForCurrentMode();
            updatePreview();
        } catch (err) {
            alert('Gagal membaca berkas CSV: ' + err.message);
        }
    };
    reader.readAsText(file, 'UTF-8');
    event.target.value = '';
}
```[cite: 7]
