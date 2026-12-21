// ==========================================================================
// KAP & KAK Akreditasi Puskesmas Builder Pro v1.2 by Anwar Hidayat
// Modul 3/4: Parser Blok Konten, Mesin Paginasi Multi-Orientasi,
//            Sistem Zoom Preview (Fit Lebar, 75%, 85%, 100%) Anti-Terpotong
//            Landscape, & Auto-Highlight Sinkronisasi Sidebar ke Preview
// ==========================================================================

var effectiveZoomScale = 1;
var lastHighlightTimer = null;

// ==========================================================================
// PARSER TEKS TERFORMAT & TABEL DINAMIS KE BLOK ALIR
// ==========================================================================

function parseRichTextToBlocks(rawText, useIndent, orientation) {
    if (!rawText || !rawText.trim()) return [];
    var orient = normalizeOrientation(orientation, false);
    var lines = rawText.replace(/\r\n/g, '\n').split('\n');
    var blocks = [];
    var i = 0;

    while (i < lines.length) {
        var line = lines[i].trim();
        if (!line) { i++; continue; }

        // Dukungan tabel pipa opsional | col1 | col2 |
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
                    tableTitle: '',
                    cols: parsedRows[0],
                    rows: parsedRows.slice(1)
                });
            }
            continue;
        }

        // Daftar bernomor / huruf / bullet
        var listMatch = line.match(/^(\d+\.|[a-zA-Z]\.|-|•)\s+(.*)$/);
        if (listMatch) {
            var marker = listMatch[1] === '-' ? '•' : listMatch[1];
            blocks.push({
                orientation: orient,
                html: '<div class="doc-list-item"><span class="doc-list-num">' + escapeHtml(marker) + '</span><div class="doc-list-text">' + escapeHtml(listMatch[2]) + '</div></div>',
                keepWithNext: false
            });
            i++;
            continue;
        }

        blocks.push({
            orientation: orient,
            html: '<p class="doc-para' + (useIndent ? ' doc-para-indent' : '') + '">' + escapeHtml(line) + '</p>',
            keepWithNext: false
        });
        i++;
    }
    return blocks;
}

function appendDynamicTablesAsBlocks(blocks, tables, orientation, anchorPrefix) {
    if (!tables || tables.length === 0) return;
    var orient = normalizeOrientation(orientation, false);
    for (var t = 0; t < tables.length; t++) {
        var tbl = tables[t];
        if (!tbl.cols || tbl.cols.length === 0) continue;
        blocks.push({
            isTable: true,
            anchorId: anchorPrefix ? (anchorPrefix + '-' + t) : '',
            orientation: orient,
            tableTitle: (tbl.judul || '').trim(),
            cols: tbl.cols,
            rows: tbl.rows || []
        });
    }
}

// ==========================================================================
// MESIN PAGINASI MULTI-ORIENTASI (KEEP-WITH-TABLE & ANCHOR TRACKING)
// ==========================================================================

function createDocPageShell(options) {
    options = options || {};
    var isLand = (options.orientation === 'landscape');
    var page = document.createElement('div');
    page.className = 'doc-page' +
        (options.isCover ? ' cover-page' : '') +
        (isLand ? ' is-landscape' : '');
    page.setAttribute('data-orientation', isLand ? 'landscape' : 'portrait');
    if (options.pageAnchor) {
        page.setAttribute('data-anchor', options.pageAnchor);
    }

    var innerHtml = '<div class="page-body"></div>';
    var bottomInner = '';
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

function createTableElementSkeleton(cols, tableClass, colClasses) {
    var tbl = document.createElement('table');
    tbl.className = 'doc-content-table' + (tableClass ? (' ' + tableClass) : '');
    var thead = '<thead><tr>';
    for (var c = 0; c < cols.length; c++) {
        var cls = (colClasses && colClasses[c]) ? (' class="' + colClasses[c] + '"') : '';
        thead += '<th' + cls + '>' + escapeHtml(cols[c]) + '</th>';
    }
    thead += '</tr></thead><tbody></tbody>';
    tbl.innerHTML = thead;
    return tbl;
}

function createTableRowElement(rowSpec, colCount) {
    var tr = document.createElement('tr');
    var cells = Array.isArray(rowSpec) ? rowSpec : (rowSpec.cells || []);
    if (!Array.isArray(rowSpec)) {
        if (rowSpec.rowClass) tr.className = rowSpec.rowClass;
        if (rowSpec.rowAnchor) tr.setAttribute('data-anchor', rowSpec.rowAnchor);
    }

    var html = '';
    if (Array.isArray(rowSpec)) {
        for (var c = 0; c < colCount; c++) {
            var val = (cells[c] !== undefined) ? cells[c] : '';
            var align = (c === 0) ? ' style="text-align:center;"' : '';
            html += '<td' + align + '>' + escapeHtmlWithBr(val) + '</td>';
        }
    } else {
        for (var i = 0; i < cells.length; i++) {
            var cell = cells[i];
            if (typeof cell === 'object' && cell !== null) {
                var attrs = '';
                if (cell.className) attrs += ' class="' + cell.className + '"';
                if (cell.colSpan && cell.colSpan > 1) attrs += ' colspan="' + cell.colSpan + '"';
                if (cell.style) attrs += ' style="' + cell.style + '"';
                html += '<td' + attrs + '>' + escapeHtmlWithBr(cell.text !== undefined ? cell.text : '') + '</td>';
            } else {
                html += '<td>' + escapeHtmlWithBr(cell !== undefined ? cell : '') + '</td>';
            }
        }
    }

    tr.innerHTML = html;
    return tr;
}

function setPageOrientationState(pageEl, orient) {
    var isLand = (orient === 'landscape');
    pageEl.classList.toggle('is-landscape', isLand);
    pageEl.setAttribute('data-orientation', isLand ? 'landscape' : 'portrait');
}

function markFirstOnPageClass(node) {
    if (!node || !node.classList) return;
    if (node.classList.contains('ka-sec-header') ||
        node.classList.contains('ka-sub-header') ||
        node.classList.contains('ka-exec-header') ||
        node.classList.contains('book-lamp-header')) {
        node.classList.add('is-first-on-page');
    }
}

function paginateFlowBlocks(container, blocks, pageFactory) {
    var pages = [];
    var currentPage = null;
    var currentBody = null;
    var maxH = 0;
    var currentOrient = (blocks.length > 0 && blocks[0].orientation === 'landscape') ? 'landscape' : 'portrait';
    var anchorPageMap = {};

    function openNewPage(orient) {
        currentOrient = (orient === 'landscape') ? 'landscape' : 'portrait';
        currentPage = pageFactory(pages.length, currentOrient);
        setPageOrientationState(currentPage, currentOrient);
        container.appendChild(currentPage);
        currentBody = currentPage.querySelector('.page-body');
        maxH = getAvailableBodyHeight(currentPage);
        pages.push(currentPage);
    }

    openNewPage(currentOrient);

    for (var i = 0; i < blocks.length; i++) {
        var blk = blocks[i];
        var blkOrient = (blk.orientation === 'landscape' || blk.orientation === 'portrait') ? blk.orientation : currentOrient;
        var orientChanged = (blkOrient !== currentOrient);

        if (blk.pageBreakBefore || orientChanged) {
            if (currentBody.children.length > 0) {
                openNewPage(blkOrient);
            } else {
                currentOrient = blkOrient;
                setPageOrientationState(currentPage, currentOrient);
                maxH = getAvailableBodyHeight(currentPage);
            }
        }

        // TABEL (RINGKASAN 5W+1H, GANTT 12 BULAN, RAB, & TABEL DINAMIS)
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

            var tblEl = createTableElementSkeleton(cols, blk.tableClass, blk.colClasses);
            var tbodyEl = tblEl.querySelector('tbody');
            currentBody.appendChild(tblEl);

            if (blk.anchorId) {
                (capNode || tblEl).setAttribute('data-anchor', blk.anchorId);
                if (capNode) tblEl.setAttribute('data-anchor-table', blk.anchorId);
                anchorPageMap[blk.anchorId] = pages.length;
            }

            if (rows.length === 0) {
                if (getCurrentBodyHeight(currentBody) > maxH && currentBody.children.length > (capNode ? 2 : 1)) {
                    if (capNode) currentBody.removeChild(capNode);
                    currentBody.removeChild(tblEl);
                    openNewPage(currentOrient);
                    if (capNode) currentBody.appendChild(capNode);
                    currentBody.appendChild(tblEl);
                    if (blk.anchorId) anchorPageMap[blk.anchorId] = pages.length;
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
                            openNewPage(currentOrient);
                            if (capNode) currentBody.appendChild(capNode);
                            currentBody.appendChild(tblEl);
                            if (blk.anchorId) anchorPageMap[blk.anchorId] = pages.length;
                        }
                    } else {
                        tbodyEl.removeChild(tr);
                        openNewPage(currentOrient);
                        tblEl = createTableElementSkeleton(cols, blk.tableClass, blk.colClasses);
                        tbodyEl = tblEl.querySelector('tbody');
                        tbodyEl.appendChild(tr);
                        currentBody.appendChild(tblEl);
                    }
                }
            }
            continue;
        }

        // BLOK STANDAR: Kumpulkan grup keepWithNext (non-tabel, orientasi sama)
        var groupEnd = i;
        while (
            blocks[groupEnd].keepWithNext &&
            groupEnd + 1 < blocks.length &&
            !blocks[groupEnd + 1].pageBreakBefore &&
            !blocks[groupEnd + 1].isTable &&
            ((blocks[groupEnd + 1].orientation || currentOrient) === currentOrient)
        ) {
            groupEnd++;
            if (groupEnd - i >= 3) break;
        }

        var nextIdx = groupEnd + 1;
        var leadsIntoTable = (
            blocks[groupEnd].keepWithNext &&
            nextIdx < blocks.length &&
            blocks[nextIdx].isTable &&
            !blocks[nextIdx].pageBreakBefore &&
            ((blocks[nextIdx].orientation || currentOrient) === currentOrient)
        );

        var priorCount = currentBody.children.length;
        var insertedNodes = [];
        for (var g = i; g <= groupEnd; g++) {
            var wrap = document.createElement('div');
            wrap.innerHTML = blocks[g].html;
            var node = wrap.firstElementChild || wrap;
            if (blocks[g].anchorId) {
                node.setAttribute('data-anchor', blocks[g].anchorId);
            }
            if (priorCount === 0 && g === i) markFirstOnPageClass(node);
            currentBody.appendChild(node);
            insertedNodes.push({ node: node, blk: blocks[g] });
        }

        // Probe sementara untuk memastikan Judul/Pengantar tidak terpisah halaman dari Tabelnya
        var probeNodes = [];
        if (leadsIntoTable) {
            var nextTbl = blocks[nextIdx];
            if (nextTbl.cols && nextTbl.cols.length > 0) {
                if (nextTbl.tableTitle) {
                    var pCap = document.createElement('div');
                    pCap.className = 'doc-table-caption';
                    pCap.textContent = nextTbl.tableTitle;
                    currentBody.appendChild(pCap);
                    probeNodes.push(pCap);
                }
                var pTbl = createTableElementSkeleton(nextTbl.cols, nextTbl.tableClass, nextTbl.colClasses);
                if (nextTbl.rows && nextTbl.rows.length > 0) {
                    pTbl.querySelector('tbody').appendChild(createTableRowElement(nextTbl.rows[0], nextTbl.cols.length));
                }
                currentBody.appendChild(pTbl);
                probeNodes.push(pTbl);
            }
        }

        var overflowed = getCurrentBodyHeight(currentBody) > maxH;

        for (var pn = 0; pn < probeNodes.length; pn++) {
            currentBody.removeChild(probeNodes[pn]);
        }

        if (overflowed && priorCount > 0) {
            for (var rm = 0; rm < insertedNodes.length; rm++) {
                currentBody.removeChild(insertedNodes[rm].node);
            }
            openNewPage(currentOrient);
            for (var ad = 0; ad < insertedNodes.length; ad++) {
                var n2 = insertedNodes[ad].node;
                if (ad === 0) markFirstOnPageClass(n2);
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
// KOMPONEN KHUSUS: COVER, PENGESAHAN, DAFTAR ISI, RINGKASAN, JADWAL, & RAB
// ==========================================================================

function buildCoverPage(ka, idData) {
    var nomor = (ka.nomorLengkap || '').trim() || assembleNomor(ka.kodeDepan, ka.noUrut, ka.kodeUnit, ka.tahun);
    var page = createDocPageShell({ isCover: true, orientation: 'portrait', pageAnchor: 'cover-page' });
    var body = page.querySelector('.page-body');

    var subtitleHtml = (ka.subjudul || '').trim()
        ? '<div class="cover-doc-subtitle">' + escapeHtml(ka.subjudul.trim()) + '</div>'
        : '';

    var penyusunHtml = (ka.penyusun || '').trim()
        ? '<div class="cover-penyusun-lbl">Disusun Oleh :</div><div class="cover-penyusun-val">' + escapeHtml(ka.penyusun.trim()) + '</div>'
        : '';

    body.innerHTML =
        '<div class="book-cover-frame" data-anchor="kop-cover">' +
            '<div class="book-cover-inner">' +
                '<div class="cover-top">' +
                    '<div class="cover-doc-type">' + escapeHtml(ka.docKind) + '</div>' +
                    '<div class="cover-doc-title">' + escapeHtml((ka.judul || '').trim().toUpperCase()) + '</div>' +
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
                    '<div class="cover-tahun">TAHUN ANGGARAN ' + escapeHtml((ka.tahunAnggaran || getDefaultYear()).trim()) + '</div>' +
                '</div>' +
            '</div>' +
        '</div>';

    return page;
}

function buildPengesahanPage(ka, idData, romanPageLabel) {
    var nomor = (ka.nomorLengkap || '').trim() || assembleNomor(ka.kodeDepan, ka.noUrut, ka.kodeUnit, ka.tahun);
    var totalRab = ka.rabModule && ka.rabModule.enabled ? formatRupiah(computeRabGrandTotal(ka)) : '-';
    var page = createDocPageShell({ orientation: 'portrait', footerText: romanPageLabel });
    var body = page.querySelector('.page-body');

    body.innerHTML =
        '<div class="front-section-title" data-anchor="pengesahan">LEMBAR PENGESAHAN</div>' +
        '<table class="pengesahan-meta-table">' +
            '<tr><td style="width:48mm; font-weight:bold;">Jenis Dokumen</td><td style="width:5mm;">:</td><td>' + escapeHtml(ka.docKind) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Judul</td><td>:</td><td style="font-weight:bold;">' + escapeHtml((ka.judul || '').trim().toUpperCase()) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Nomor Dokumen</td><td>:</td><td>' + escapeHtml(nomor) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Klaster / Unit Pelaksana</td><td>:</td><td>' + escapeHtml(ka.klaster || '-') + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Sumber Pembiayaan</td><td>:</td><td>' + escapeHtml(ka.sumberDana || '-') + ' (Pagu RAB: ' + escapeHtml(totalRab) + ')</td></tr>' +
            '<tr><td style="font-weight:bold;">Tahun Anggaran</td><td>:</td><td>' + escapeHtml(ka.tahunAnggaran || getDefaultYear()) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Tanggal Penetapan</td><td>:</td><td>' + escapeHtml(formatTanggalIndo(ka.tanggal)) + '</td></tr>' +
        '</table>' +
        '<p class="doc-para">Dokumen ' + escapeHtml(ka.docKind) + ' ini telah diperiksa kesesuaiannya dengan Rencana Pelaksanaan Kegiatan (RPK) dan disahkan sebagai acuan resmi pelaksanaan, pemantauan, serta evaluasi kegiatan dalam siklus PDCA/PDSA di lingkungan ' + escapeHtml(idData.puskesmas) + '.</p>' +
        buildSignatureGridHtml(ka, idData);

    return page;
}

function buildSignatureGridHtml(ka, idData) {
    return '<table class="pengesahan-sig-grid">' +
        '<tr>' +
            '<td>Mengetahui,</td>' +
            '<td>' + escapeHtml(idData.kota) + ', ' + escapeHtml(formatTanggalIndo(ka.tanggal)) + '</td>' +
        '</tr>' +
        '<tr>' +
            '<td style="font-weight:bold;">Kepala ' + escapeHtml(idData.puskesmas) + '</td>' +
            '<td style="font-weight:bold;">' + escapeHtml(ka.jabatanPenyusun || 'Penanggung Jawab') + '</td>' +
        '</tr>' +
        '<tr>' +
            '<td class="pengesahan-sig-space"></td>' +
            '<td class="pengesahan-sig-space"></td>' +
        '</tr>' +
        '<tr>' +
            '<td class="pengesahan-sig-nama">' + escapeHtml(idData.kaPuskesmas) + '</td>' +
            '<td class="pengesahan-sig-nama">' + escapeHtml(ka.namaPenyusun || '-') + '</td>' +
        '</tr>' +
        '<tr>' +
            '<td>NIP. ' + escapeHtml(idData.nipKa) + '</td>' +
            '<td>' + (ka.nipPenyusun ? 'NIP. ' + escapeHtml(ka.nipPenyusun) : '') + '</td>' +
        '</tr>' +
    '</table>';
}

function insertPaginatedTOCPages(container, insertBeforeNode, tocEntries, startRomanNum) {
    var createdCount = 0;
    var currentPage = null;
    var currentBody = null;
    var currentTbody = null;
    var maxH = 0;

    function openTOCPage(isFirst) {
        var romLabel = toSmallRoman(startRomanNum + createdCount);
        currentPage = createDocPageShell({ orientation: 'portrait', footerText: romLabel });
        if (insertBeforeNode) container.insertBefore(currentPage, insertBeforeNode);
        else container.appendChild(currentPage);
        currentBody = currentPage.querySelector('.page-body');
        maxH = getAvailableBodyHeight(currentPage);

        if (isFirst) {
            var titleDiv = document.createElement('div');
            titleDiv.className = 'front-section-title';
            titleDiv.setAttribute('data-anchor', 'daftar-isi');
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

function buildRingkasanPDCABlock(ka) {
    var rk = ka.ringkasan || {};
    var rows = [
        { cells: [{ text: '1. Mengapa (Why)', className: 'ka-sum-aspect' }, { text: rk.why || '-' }] },
        { cells: [{ text: '2. Apa & Output (What)', className: 'ka-sum-aspect' }, { text: rk.whatOutput || '-' }] },
        { cells: [{ text: '3. Oleh Siapa (Who)', className: 'ka-sum-aspect' }, { text: rk.who || '-' }] },
        { cells: [{ text: '4. Untuk Siapa & Volume (Whom)', className: 'ka-sum-aspect' }, { text: rk.whom || '-' }] },
        { cells: [{ text: '5. Kapan & Berapa Kali (When)', className: 'ka-sum-aspect' }, { text: rk.when || '-' }] },
        { cells: [{ text: '6. Dimana (Where)', className: 'ka-sum-aspect' }, { text: rk.where || '-' }] },
        { cells: [{ text: '7. Bagaimana / PDCA (How)', className: 'ka-sum-aspect' }, { text: rk.how || '-' }] },
        { cells: [{ text: '8. Biaya & Sumber Dana (How Much)', className: 'ka-sum-aspect' }, { text: rk.budget || '-' }] }
    ];

    return {
        isTable: true,
        orientation: 'portrait',
        tableTitle: '',
        tableClass: 'ka-summary-table',
        cols: ['Unsur Perencanaan PDCA/PDSA', 'Uraian Operasional Terukur'],
        rows: rows
    };
}

function buildJadwalTableBlock(ka, forcedOrient) {
    var jm = ka.jadwalModule;
    if (!jm || !jm.enabled) return null;
    var orient = normalizeOrientation(forcedOrient || jm.orientation, false);
    var rows = jm.rows || [];
    var isGantt = (jm.mode !== 'detail');

    if (isGantt) {
        var cols = ['No', 'Kegiatan', 'Sasaran', 'Pelaksana', 'Lokasi', 'Frek.'].concat(MONTH_SHORT).concat(['Output']);
        var colClasses = ['', '', '', '', '', ''];
        for (var m = 0; m < 12; m++) colClasses.push('gantt-month-th');
        colClasses.push('');

        var bodyRows = [];
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            var cells = [
                { text: String(i + 1), style: 'text-align:center;' },
                { text: r.kegiatan || '' },
                { text: r.sasaran || '' },
                { text: r.pelaksana || '' },
                { text: r.lokasi || '' },
                { text: r.frekuensi || '', style: 'text-align:center;' }
            ];
            for (var m2 = 0; m2 < 12; m2++) {
                var active = !!(r.months && r.months[m2]);
                cells.push({
                    text: active ? 'v' : '',
                    className: 'gantt-cell' + (active ? ' active-month' : '')
                });
            }
            cells.push({ text: r.output || '' });
            bodyRows.push({ rowAnchor: 'modul-jadwal-row-' + i, cells: cells });
        }

        return {
            isTable: true,
            anchorId: 'modul-jadwal',
            orientation: orient,
            tableTitle: (jm.judul || '').trim(),
            tableClass: 'gantt-table',
            colClasses: colClasses,
            cols: cols,
            rows: bodyRows
        };
    } else {
        var dCols = ['No', 'Tahapan / Kegiatan', 'Hari, Tanggal & Waktu', 'Tempat / Lokasi', 'Sasaran & Jumlah', 'Pelaksana / PJ', 'Output / Hasil'];
        var dRows = [];
        for (var j = 0; j < rows.length; j++) {
            var dr = rows[j];
            dRows.push({
                rowAnchor: 'modul-jadwal-row-' + j,
                cells: [
                    { text: String(j + 1), style: 'text-align:center;' },
                    { text: dr.kegiatan || '' },
                    { text: dr.tanggalWaktu || '' },
                    { text: dr.lokasi || '' },
                    { text: dr.sasaran || '' },
                    { text: dr.pelaksana || '' },
                    { text: dr.output || '' }
                ]
            });
        }

        return {
            isTable: true,
            anchorId: 'modul-jadwal',
            orientation: orient,
            tableTitle: (jm.judul || '').trim(),
            cols: dCols,
            rows: dRows
        };
    }
}

function buildRabBlocks(ka, forcedOrient) {
    var rm = ka.rabModule;
    if (!rm || !rm.enabled) return [];
    var orient = normalizeOrientation(forcedOrient || rm.orientation, false);
    var rows = rm.rows || [];
    var cols = ['No', 'Uraian Komponen Biaya', 'Vol.', 'Frek.', 'Harga Satuan', 'Jumlah (Rp)', 'Sumber Dana'];
    var bodyRows = [];
    var grandTotal = 0;

    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var sub = computeRabRowTotal(r);
        grandTotal += sub;
        var volTxt = formatNumberID(r.volume) + (r.satuan ? (' ' + r.satuan) : '');
        var frekTxt = formatNumberID(r.frekuensi) + (r.satuanFrek ? (' ' + r.satuanFrek) : '');
        bodyRows.push({
            rowAnchor: 'modul-rab-row-' + i,
            cells: [
                { text: String(i + 1), className: 'rab-center' },
                { text: r.uraian || '' },
                { text: volTxt, className: 'rab-center' },
                { text: frekTxt, className: 'rab-center' },
                { text: formatRupiah(r.hargaSatuan), className: 'rab-num' },
                { text: formatRupiah(sub), className: 'rab-num' },
                { text: r.sumberDana || '', className: 'rab-center' }
            ]
        });
    }

    bodyRows.push({
        rowClass: 'rab-total-row',
        cells: [
            { text: 'TOTAL ANGGARAN BIAYA', colSpan: 5, style: 'text-align:right;' },
            { text: formatRupiah(grandTotal), className: 'rab-num' },
            { text: '', className: 'rab-center' }
        ]
    });

    bodyRows.push({
        cells: [
            { text: 'Terbilang: ' + terbilangAngka(grandTotal) + ' Rupiah', colSpan: 7, style: 'font-style:italic; font-weight:bold; text-align:left;' }
        ]
    });

    var out = [{
        isTable: true,
        anchorId: 'modul-rab',
        orientation: orient,
        tableTitle: (rm.judul || '').trim(),
        tableClass: 'rab-table',
        cols: cols,
        rows: bodyRows
    }];

    if ((rm.catatan || '').trim()) {
        out.push({
            orientation: orient,
            html: '<div class="rab-note">Catatan: ' + escapeHtml(rm.catatan.trim()) + '</div>',
            keepWithNext: false
        });
    }

    return out;
}

// ==========================================================================
// PEMBANGUN BLOK NASKAH UTAMA KAP / KAK & RENDER PREVIEW
// ==========================================================================

function buildKABodyBlocks(ka, idData) {
    var blocks = [];
    var nomor = (ka.nomorLengkap || '').trim() || assembleNomor(ka.kodeDepan, ka.noUrut, ka.kodeUnit, ka.tahun);
    var hStyle = ka.headingStyle || 'huruf';

    // 1. Kop Surat Resmi di Awal Naskah
    if (ka.showKop) {
        var addrHtml = '';
        if (idData.alamat1) addrHtml += '<div class="ka-kop-addr">' + escapeHtml(idData.alamat1) + '</div>';
        if (idData.alamat2) addrHtml += '<div class="ka-kop-addr">' + escapeHtml(idData.alamat2) + '</div>';

        blocks.push({
            anchorId: 'kop-naskah',
            orientation: 'portrait',
            keepWithNext: true,
            html: '<div>' +
                '<div class="ka-kop-wrap">' +
                    logoImgHtml('ka-kop-logo', idData.logoSrc) +
                    '<div class="ka-kop-text">' +
                        '<div class="ka-kop-pemda">' + escapeHtml(idData.pemda) + '</div>' +
                        '<div class="ka-kop-dinas">' + escapeHtml(idData.dinas) + '</div>' +
                        '<div class="ka-kop-pusk">' + escapeHtml(idData.puskesmas) + '</div>' +
                        addrHtml +
                    '</div>' +
                '</div>' +
                '<div class="ka-kop-double-line"></div>' +
            '</div>'
        });
    }

    // 2. Judul Naskah Utama & Strip Identitas
    if (ka.showKop || !ka.showCover) {
        var subHtml = (ka.subjudul || '').trim()
            ? '<div class="ka-header-sub">' + escapeHtml(ka.subjudul.trim()) + '</div>'
            : '';

        blocks.push({
            anchorId: ka.showKop ? '' : 'kop-naskah',
            orientation: 'portrait',
            keepWithNext: true,
            html: '<div class="ka-header-title-block">' +
                '<div class="ka-header-kind">' + escapeHtml(ka.docKind) + '</div>' +
                '<div class="ka-header-title">' + escapeHtml((ka.judul || '').trim().toUpperCase()) + '</div>' +
                subHtml +
                '<div class="ka-header-nomor">Nomor : ' + escapeHtml(nomor) + '</div>' +
            '</div>'
        });

        blocks.push({
            orientation: 'portrait',
            keepWithNext: !!ka.showRingkasan,
            html: '<table class="ka-meta-strip">' +
                '<tr>' +
                    '<td style="width:52%;"><strong>Klaster / Unit:</strong> ' + escapeHtml(ka.klaster || '-') + '</td>' +
                    '<td style="width:48%;"><strong>Tahun Anggaran:</strong> ' + escapeHtml(ka.tahunAnggaran || getDefaultYear()) + '</td>' +
                '</tr>' +
                '<tr>' +
                    '<td><strong>Sumber Dana:</strong> ' + escapeHtml(ka.sumberDana || '-') + '</td>' +
                    '<td><strong>Tanggal:</strong> ' + escapeHtml(formatTanggalIndo(ka.tanggal)) + '</td>' +
                '</tr>' +
            '</table>'
        });
    }

    // 3. Section Ringkasan Eksekutif PDCA/PDSA (Section terpisah sebelum Pendahuluan)
    if (ka.showRingkasan) {
        blocks.push({
            anchorId: 'ringkasan-pdca',
            orientation: 'portrait',
            keepWithNext: true,
            html: '<div class="ka-exec-header">RINGKASAN EKSEKUTIF PERENCANAAN PDCA/PDSA<br>(5W + 1H + VOLUME + BIAYA + OUTPUT)</div>'
        });
        blocks.push(buildRingkasanPDCABlock(ka));
    }

    // 4. Seluruh Bagian Utama & Sub-Bagian
    var sections = ka.sections || [];
    var jadwalInserted = false;
    var rabInserted = false;

    for (var i = 0; i < sections.length; i++) {
        var sec = sections[i];
        var hasJadwalSlot = (sec.role === 'jadwal' && ka.jadwalModule && ka.jadwalModule.enabled);
        var hasRabSlot = (sec.role === 'rab' && ka.rabModule && ka.rabModule.enabled);

        var secOrient = normalizeOrientation(sec.orientation, false);
        if (hasJadwalSlot) secOrient = normalizeOrientation(ka.jadwalModule.orientation, false);
        else if (hasRabSlot) secOrient = normalizeOrientation(ka.rabModule.orientation, false);

        var prefix = formatSectionPrefix(i, hStyle);
        var isBabStyle = (hStyle === 'bab');
        var secHeaderHtml = isBabStyle
            ? ('<div class="ka-sec-header is-bab-style">' + escapeHtml(prefix) + '<br>' + escapeHtml((sec.judul || '').trim().toUpperCase()) + '</div>')
            : ('<div class="ka-sec-header">' + escapeHtml(prefix) + ' ' + escapeHtml((sec.judul || '').trim().toUpperCase()) + '</div>');

        var forceBreakForFirstSec = (i === 0 && !!ka.showRingkasan);

        blocks.push({
            anchorId: 'sec-' + i,
            orientation: secOrient,
            pageBreakBefore: forceBreakForFirstSec || (i > 0 && !!ka.babNewPage),
            keepWithNext: true,
            html: secHeaderHtml
        });

        var introBlocks = parseRichTextToBlocks(sec.intro, true, secOrient);
        var secHasDirectTable = ((sec.tables && sec.tables.length > 0) || hasJadwalSlot || hasRabSlot);

        if (secHasDirectTable && introBlocks.length > 0 && introBlocks.length <= 2 && !introBlocks[introBlocks.length - 1].isTable) {
            for (var ibk = 0; ibk < introBlocks.length; ibk++) introBlocks[ibk].keepWithNext = true;
        }
        for (var ib = 0; ib < introBlocks.length; ib++) blocks.push(introBlocks[ib]);

        appendDynamicTablesAsBlocks(blocks, sec.tables || [], secOrient, 'sec-tbl-' + i);

        var subs = sec.subs || [];
        for (var s = 0; s < subs.length; s++) {
            var sub = subs[s];
            var subRawOrient = normalizeOrientation(sub.orientation, true);
            var subOrient = (subRawOrient === 'inherit') ? secOrient : subRawOrient;
            var subPrefix = formatSubPrefix(s, hStyle);

            blocks.push({
                anchorId: 'sub-' + i + '-' + s,
                orientation: subOrient,
                keepWithNext: true,
                html: '<div class="ka-sub-header">' + escapeHtml(subPrefix) + ' ' + escapeHtml((sub.judul || '').trim()) + '</div>'
            });

            var subBlocks = parseRichTextToBlocks(sub.isi, true, subOrient);
            var subHasTable = (sub.tables && sub.tables.length > 0);
            if (subHasTable && subBlocks.length > 0 && subBlocks.length <= 2 && !subBlocks[subBlocks.length - 1].isTable) {
                for (var sbk = 0; sbk < subBlocks.length; sbk++) subBlocks[sbk].keepWithNext = true;
            }
            for (var sb = 0; sb < subBlocks.length; sb++) blocks.push(subBlocks[sb]);

            appendDynamicTablesAsBlocks(blocks, sub.tables || [], subOrient, 'sub-tbl-' + i + '-' + s);
        }

        if (hasJadwalSlot) {
            var jBlk = buildJadwalTableBlock(ka, secOrient);
            if (jBlk) {
                blocks.push(jBlk);
                jadwalInserted = true;
            }
        }

        if (hasRabSlot) {
            var rBlks = buildRabBlocks(ka, secOrient);
            for (var rb = 0; rb < rBlks.length; rb++) blocks.push(rBlks[rb]);
            rabInserted = true;
        }
    }

    if (ka.jadwalModule && ka.jadwalModule.enabled && !jadwalInserted) {
        var jFallback = buildJadwalTableBlock(ka);
        if (jFallback) blocks.push(jFallback);
    }
    if (ka.rabModule && ka.rabModule.enabled && !rabInserted) {
        var rFallback = buildRabBlocks(ka);
        for (var rf = 0; rf < rFallback.length; rf++) blocks.push(rFallback[rf]);
    }

    // 5. Blok Tanda Tangan Sejajar di Akhir Naskah
    if (ka.showTtdAkhir) {
        blocks.push({
            anchorId: 'ttd-akhir',
            orientation: 'portrait',
            keepWithNext: false,
            html: '<div class="ka-end-sig-wrap">' + buildSignatureGridHtml(ka, idData) + '</div>'
        });
    }

    // 6. Multi-Lampiran
    var lamps = ka.lampirans || [];
    for (var li = 0; li < lamps.length; li++) {
        var lp = lamps[li];
        var lpOrient = normalizeOrientation(lp.orientation, false);
        var lampLbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(li));
        var lpTitleClean = (lp.judul || '').trim().toUpperCase();
        var lpHeaderHtml = lpTitleClean
            ? (lampLbl + '<br>' + escapeHtml(lpTitleClean))
            : lampLbl;

        blocks.push({
            anchorId: 'lamp-' + li,
            orientation: lpOrient,
            pageBreakBefore: true,
            keepWithNext: true,
            html: '<div class="book-lamp-header">' + lpHeaderHtml + '</div>'
        });

        var lIntro = parseRichTextToBlocks(lp.intro, false, lpOrient);
        var lpHasTable = (lp.tables && lp.tables.length > 0);
        if (lpHasTable && lIntro.length > 0 && lIntro.length <= 2 && !lIntro[lIntro.length - 1].isTable) {
            for (var lik = 0; lik < lIntro.length; lik++) lIntro[lik].keepWithNext = true;
        }
        for (var k = 0; k < lIntro.length; k++) blocks.push(lIntro[k]);

        appendDynamicTablesAsBlocks(blocks, lp.tables || [], lpOrient, 'lamp-tbl-' + li);

        var lOutro = parseRichTextToBlocks(lp.outro, false, lpOrient);
        for (var k2 = 0; k2 < lOutro.length; k2++) blocks.push(lOutro[k2]);
    }

    return blocks;
}

function renderKAPreview(container, ka, idData) {
    var nomor = (ka.nomorLengkap || '').trim() || assembleNomor(ka.kodeDepan, ka.noUrut, ka.kodeUnit, ka.tahun);
    var pageCount = 0;
    var frontEntries = [];
    var romanCounter = 1;

    if (ka.showCover) {
        container.appendChild(buildCoverPage(ka, idData));
        pageCount++;
    }

    if (ka.showPengesahan) {
        var pLabel = toSmallRoman(romanCounter++);
        container.appendChild(buildPengesahanPage(ka, idData, pLabel));
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'LEMBAR PENGESAHAN', pageText: pLabel });
        pageCount++;
    }

    var tocStartRoman = romanCounter;
    if (ka.showDaftarIsi) {
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'DAFTAR ISI', pageText: toSmallRoman(tocStartRoman) });
    }

    var judulFooter = escapeHtml(ka.shortKind + ' — ' + (ka.judul || '').trim().toUpperCase());
    var nomorSafe = escapeHtml(nomor);
    var bodyBlocks = buildKABodyBlocks(ka, idData);

    var bodyResult = paginateFlowBlocks(container, bodyBlocks, function (idx, orient) {
        if (ka.showFooter) {
            return createDocPageShell({
                orientation: orient,
                isBookFooter: true,
                footerHtml:
                    '<span class="footer-doc-title">' + judulFooter + '</span>' +
                    '<span class="footer-doc-right">' +
                        '<span class="footer-doc-nomor">No. ' + nomorSafe + '</span>' +
                        '<span class="footer-page-num">' + (idx + 1) + '</span>' +
                    '</span>'
            });
        }
        return createDocPageShell({ orientation: orient });
    });

    pageCount += bodyResult.pages.length;

    if (ka.showDaftarIsi) {
        var allTocEntries = frontEntries.slice();
        var hStyle = ka.headingStyle || 'huruf';

        if (ka.showRingkasan) {
            allTocEntries.push({
                rowClass: 'toc-row-bab',
                titleHtml: 'RINGKASAN EKSEKUTIF PERENCANAAN PDCA/PDSA',
                pageText: String(bodyResult.anchorPageMap['ringkasan-pdca'] || 1)
            });
        }

        var sections = ka.sections || [];
        for (var i = 0; i < sections.length; i++) {
            var sec = sections[i];
            var secPage = bodyResult.anchorPageMap['sec-' + i] || 1;
            allTocEntries.push({
                rowClass: 'toc-row-bab',
                titleHtml: escapeHtml(formatSectionPrefix(i, hStyle)) + ' &nbsp; ' + escapeHtml((sec.judul || '').trim().toUpperCase()),
                pageText: String(secPage)
            });

            var subs = sec.subs || [];
            for (var s = 0; s < subs.length; s++) {
                var subPage = bodyResult.anchorPageMap['sub-' + i + '-' + s] || secPage;
                allTocEntries.push({
                    rowClass: 'toc-row-sub',
                    titleHtml: escapeHtml(formatSubPrefix(s, hStyle)) + ' ' + escapeHtml((subs[s].judul || '').trim()),
                    pageText: String(subPage)
                });
            }
        }

        var lamps = ka.lampirans || [];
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
// PEMBUNGKUS SLOT ZOOM (ANTI-TERPOTONG LANDSCAPE) & UPDATE BADGE
// ==========================================================================

function wrapPagesIntoZoomSlots(container) {
    var directPages = [];
    for (var i = 0; i < container.children.length; i++) {
        var child = container.children[i];
        if (child.classList && child.classList.contains('doc-page')) {
            directPages.push(child);
        }
    }
    for (var j = 0; j < directPages.length; j++) {
        var page = directPages[j];
        var slot = document.createElement('div');
        slot.className = 'preview-page-slot';
        container.insertBefore(slot, page);
        slot.appendChild(page);
    }
}

function applyPreviewZoom() {
    var vp = document.getElementById('previewViewport');
    var container = document.getElementById('previewAreaContainer');
    if (!vp || !container) return;

    var slots = container.querySelectorAll('.preview-page-slot');
    if (!slots.length) return;

    var vpStyle = window.getComputedStyle(vp);
    var padL = parseFloat(vpStyle.paddingLeft) || 0;
    var padR = parseFloat(vpStyle.paddingRight) || 0;
    var availW = Math.max(280, vp.clientWidth - padL - padR - 6);

    var maxNaturalW = 0;
    var pageDims = [];
    for (var i = 0; i < slots.length; i++) {
        var page = slots[i].querySelector('.doc-page');
        if (!page) continue;
        var natW = page.offsetWidth || 794;
        var natH = page.offsetHeight || 1123;
        if (natW > maxNaturalW) maxNaturalW = natW;
        pageDims.push({ slot: slots[i], page: page, w: natW, h: natH });
    }

    var scale = 1.0;
    if (currentPreviewZoom === 'fit') {
        scale = maxNaturalW > 0 ? Math.max(0.35, Math.min(1.25, availW / maxNaturalW)) : 1.0;
    } else if (ZOOM_MODES[currentPreviewZoom] && ZOOM_MODES[currentPreviewZoom].scale) {
        scale = ZOOM_MODES[currentPreviewZoom].scale;
    }
    effectiveZoomScale = scale;

    for (var j = 0; j < pageDims.length; j++) {
        var item = pageDims[j];
        item.slot.style.width = Math.ceil(item.w * scale) + 'px';
        item.slot.style.height = Math.ceil(item.h * scale) + 'px';
        item.page.style.transform = (Math.abs(scale - 1.0) < 0.001) ? '' : ('scale(' + scale + ')');
    }
}

function updateSummaryBadge() {
    var container = document.getElementById('previewAreaContainer');
    var badgeEl = document.getElementById('pageSummaryBadge');
    if (!container || !badgeEl) return;

    var ka = getActiveKA();
    var landCount = container.querySelectorAll('.doc-page.is-landscape').length;
    var fontInfo = (FONT_FAMILIES[currentFontFamily] || FONT_FAMILIES.arial).label + ' ' + currentFontSize + 'pt';
    var landInfo = landCount > 0 ? (' &bull; ' + landCount + ' Land.') : '';
    var spInfo = 'Spasi ' + (LINE_SPACINGS[currentLineSpacing] ? LINE_SPACINGS[currentLineSpacing].label : '1,15');
    var zoomPct = Math.round((effectiveZoomScale || 1) * 100);
    var zoomInfo = currentPreviewZoom === 'fit' ? ('Fit ' + zoomPct + '%') : (zoomPct + '%');

    badgeEl.innerHTML = '<i class="fa-solid fa-layer-group"></i> ' + totalRenderedPages +
        ' Hal. (' + ka.shortKind + ' &bull; ' + PAPER_SIZES[currentPaperSize].label + landInfo + ' &bull; ' + fontInfo + ' &bull; ' + spInfo + ' &bull; ' + zoomInfo + ')';
}

// ==========================================================================
// SINKRONISASI FOKUS & SOROTAN OTOMATIS SIDEBAR KE HALAMAN PREVIEW
// ==========================================================================

function resolvePreviewAnchorElement(targetId) {
    var container = document.getElementById('previewAreaContainer');
    if (!container || !targetId) return null;

    var candidates = [targetId];

    // Fallback cerdas agar selalu menemukan halaman terkait bila target spesifik tidak aktif/terhapus
    if (targetId === 'kop-cover') candidates.push('cover-page', 'kop-naskah', 'sec-0');
    else if (targetId === 'cover-page') candidates.push('kop-cover', 'kop-naskah', 'sec-0');
    else if (targetId === 'kop-naskah') candidates.push('ringkasan-pdca', 'sec-0', 'kop-cover');
    else if (targetId === 'pengesahan') candidates.push('ttd-akhir', 'kop-naskah', 'kop-cover');
    else if (targetId === 'ttd-akhir') candidates.push('pengesahan', 'sec-0');
    else if (targetId === 'daftar-isi') candidates.push('ringkasan-pdca', 'sec-0');
    else if (targetId === 'ringkasan-pdca') candidates.push('kop-naskah', 'sec-0');
    else if (targetId.indexOf('modul-jadwal-row-') === 0) candidates.push('modul-jadwal');
    else if (targetId.indexOf('modul-rab-row-') === 0) candidates.push('modul-rab');
    else if (targetId.indexOf('sec-tbl-') === 0) {
        var sParts = targetId.split('-');
        if (sParts.length >= 3) candidates.push('sec-' + sParts[2]);
    } else if (targetId.indexOf('sub-tbl-') === 0) {
        var sbParts = targetId.split('-');
        if (sbParts.length >= 4) candidates.push('sub-' + sbParts[2] + '-' + sbParts[3], 'sec-' + sbParts[2]);
    } else if (targetId.indexOf('sub-') === 0) {
        var subParts = targetId.split('-');
        if (subParts.length >= 2) candidates.push('sec-' + subParts[1]);
    } else if (targetId.indexOf('lamp-tbl-') === 0) {
        var lParts = targetId.split('-');
        if (lParts.length >= 3) candidates.push('lamp-' + lParts[2]);
    }

    for (var i = 0; i < candidates.length; i++) {
        var id = candidates[i];
        var found = container.querySelector('[data-anchor="' + id + '"]');
        if (found) return found;
    }
    return null;
}

function clearPreviewHighlights() {
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;
    var activePages = container.querySelectorAll('.doc-page.preview-page-active');
    for (var i = 0; i < activePages.length; i++) {
        activePages[i].classList.remove('preview-page-active');
    }
    var highlighted = container.querySelectorAll('.preview-focus-highlight');
    for (var j = 0; j < highlighted.length; j++) {
        highlighted[j].classList.remove('preview-focus-highlight');
    }
}

function scrollToPreviewTarget(targetId, forceScroll) {
    if (!targetId) return;
    var vp = document.getElementById('previewViewport');
    var el = resolvePreviewAnchorElement(targetId);
    if (!vp || !el) return;

    clearPreviewHighlights();
    var pageEl = el.classList.contains('doc-page') ? el : el.closest('.doc-page');
    if (pageEl) pageEl.classList.add('preview-page-active');

    var hlEl = el.classList.contains('doc-page') ? null : el;
    if (hlEl) {
        hlEl.classList.add('preview-focus-highlight');
        clearTimeout(lastHighlightTimer);
        lastHighlightTimer = setTimeout(function () {
            if (hlEl) hlEl.classList.remove('preview-focus-highlight');
        }, 2200);
    }

    var vpRect = vp.getBoundingClientRect();
    var elRect = el.getBoundingClientRect();

    var isVertVisible = (elRect.top >= vpRect.top + 16) && (elRect.bottom <= vpRect.bottom - 16);
    var isHorizVisible = (elRect.left >= vpRect.left + 8) && (elRect.right <= vpRect.right - 8);

    if (forceScroll || !isVertVisible || !isHorizVisible) {
        var desiredTop = vp.scrollTop + (elRect.top - vpRect.top) - Math.max(24, Math.min(120, vpRect.height * 0.2));
        var desiredLeft = vp.scrollLeft;

        if (pageEl) {
            var pRect = pageEl.getBoundingClientRect();
            if (pRect.width <= vpRect.width - 24) {
                desiredLeft = 0;
            } else if (!isHorizVisible) {
                desiredLeft = Math.max(0, vp.scrollLeft + (elRect.left - vpRect.left) - 24);
            }
        }

        vp.scrollTo({
            top: Math.max(0, Math.round(desiredTop)),
            left: Math.max(0, Math.round(desiredLeft)),
            behavior: forceScroll ? 'smooth' : 'auto'
        });
    }
}

function initSidebarFocusTracking() {
    var sidebar = document.getElementById('editorSidebar');
    if (!sidebar) return;

    function handleSidebarInteraction(evt) {
        var node = evt.target && evt.target.closest ? evt.target.closest('[data-focus-target]') : null;
        if (!node) return;
        var targetId = node.getAttribute('data-focus-target');
        if (!targetId) return;
        lastFocusedTarget = targetId;
        scrollToPreviewTarget(targetId, true);
    }

    sidebar.addEventListener('focusin', handleSidebarInteraction);
    sidebar.addEventListener('change', handleSidebarInteraction);
}

// ==========================================================================
// RENDER UTAMA PREVIEW
// ==========================================================================

function updatePreview(focusTarget) {
    var vp = document.getElementById('previewViewport');
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;

    var prevScrollTop = vp ? vp.scrollTop : 0;
    var prevScrollLeft = vp ? vp.scrollLeft : 0;

    if (focusTarget) {
        lastFocusedTarget = focusTarget;
    }

    container.innerHTML = '';
    var idData = getIdentityData();
    var ka = getActiveKA();

    // 1. Paginasi pada skala 100% alami (akurat 100% terhadap tinggi mm kertas)
    totalRenderedPages = renderKAPreview(container, ka, idData);

    // 2. Bungkus setiap halaman ke slot zoom & terapkan skala zoom aktif
    wrapPagesIntoZoomSlots(container);
    applyPreviewZoom();
    updateSummaryBadge();

    // 3. Sorot otomatis ke bagian yang sedang diubah/dipilih, atau pertahankan posisi scroll
    if (focusTarget) {
        scrollToPreviewTarget(focusTarget, false);
    } else if (vp) {
        vp.scrollTop = prevScrollTop;
        vp.scrollLeft = prevScrollLeft;
    }
}
