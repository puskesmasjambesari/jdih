// ==========================================================================
// TQM – RUK – RPK – Perubahan RPK Puskesmas Builder Pro v3.1 by Anwar Hidayat
// FILE 8/9: js-renderer.js
// Berisi: Mesin Paginasi Multi-Orientasi, 7 Grafik/Diagram SVG Presisi Cetak
//         (Fishbone 5 Whys, Pie Chart 100%, Bar Initial Goal, Run/Control
//         Chart, Pareto Intermediate & Initial Goal, Prototype Improvement),
//         Time Line Berwarna Rencana & Realisasi, PQCDSME, NGT Tim,
//         5 Lembar Persetujuan Manajemen Dinamis, Renderer 5 Dokumen Lengkap,
//         Zoom Fit Lebar & Auto-Focus Highlight
// ==========================================================================

function getIdentityData() {
    var logoSrc = customLogoDataUrl || 'Lambang_Bondowoso.jpg';
    function val(id, fallback) {
        var el = document.getElementById(id);
        return (el && el.value !== undefined) ? el.value.trim() : (fallback || '');
    }
    return {
        logoSrc: logoSrc,
        pemda: val('cfgPemda', 'PEMERINTAH KABUPATEN BONDOWOSO'),
        dinas: val('cfgDinas', 'DINAS KESEHATAN'),
        puskesmas: val('cfgPuskesmas', 'UPTD PUSKESMAS JAMBESARI'),
        alamat1: val('cfgAlamat1', ''),
        alamat2: val('cfgAlamat2', ''),
        kota: val('cfgKota', 'Bondowoso') || 'Bondowoso',
        klasterUtama: val('cfgKlasterUtama', 'Klaster 1 Manajemen (Tim Mutu / PMKP)'),
        tahunAnggaran: val('cfgTahunAnggaran', '2027') || '2027',
        tahunData: val('cfgTahunData', '2026') || '2026',
        pimpinanJabatan: val('cfgPimpinanJabatan', 'Kepala Puskesmas') || 'Kepala Puskesmas',
        kaPuskesmas: val('cfgKaPuskesmas', ''),
        nipKa: val('cfgNipKa', ''),
        pjJabatan: val('cfgPjJabatan', 'Ketua Tim Mutu / Tim PTP'),
        pjNama: val('cfgPjNama', 'Anwar Hidayat, Amd.Kep'),
        pjNip: val('cfgPjNip', '19811230 200312 1 002'),
        keuJabatan: val('cfgKeuJabatan', 'Pejabat Keuangan / Bendahara'),
        keuNama: val('cfgKeuNama', 'Anwar Hidayat, Amd.Kep'),
        keuNip: val('cfgKeuNip', '19811230 200312 1 002'),
        kaDinkes: val('cfgKaDinkes', ''),
        nipKaDinkes: val('cfgNipKaDinkes', '')
    };
}

function logoImgHtml(cssClass, logoSrc) {
    return '<img src="' + logoSrc + '" alt="Logo Daerah" class="' + cssClass + '" onerror="if(!this.dataset.tried){this.dataset.tried=1;this.src=\'Lambang_Bondowoso (1).jpg\';}else{this.style.visibility=\'hidden\';}" />';
}

// ==========================================================================
// PARSER PARAGRAF, DAFTAR BERNOMOR & TABEL MARKDOWN
// ==========================================================================

function parseRichTextToBlocks(rawText, useIndent, orientation) {
    if (!rawText || !rawText.trim()) return [];
    var orient = normalizeOrientation(orientation);
    var lines = rawText.replace(/\r\n/g, '\n').split('\n');
    var blocks = [];
    var i = 0;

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
                } else break;
            }
            var parsedRows = [];
            for (var t = 0; t < tableLines.length; t++) {
                var cells = tableLines[t].slice(1, -1).split('|').map(function (c) { return c.trim(); });
                var isSep = cells.every(function (c) { return /^[-:\s]+$/.test(c); });
                if (!isSep) parsedRows.push(cells);
            }
            if (parsedRows.length > 0) {
                blocks.push({
                    isTable: true, orientation: orient, tableTitle: '',
                    cols: parsedRows[0], rows: parsedRows.slice(1)
                });
            }
            continue;
        }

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

// ==========================================================================
// MESIN PAGINASI MULTI-ORIENTASI (KEEP-WITH-TABLE & DATA-ANCHOR PER BARIS)
// ==========================================================================

function createDocPageShell(options) {
    options = options || {};
    var isLand = (options.orientation === 'landscape');
    var page = document.createElement('div');
    page.className = 'doc-page' +
        (options.isCover ? ' cover-page' : '') +
        (isLand ? ' is-landscape' : '');
    page.setAttribute('data-orientation', isLand ? 'landscape' : 'portrait');
    if (options.anchorId) page.setAttribute('data-anchor', options.anchorId);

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
        if (rowSpec.anchorId) tr.setAttribute('data-anchor', rowSpec.anchorId);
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
                var content = cell.rawHtml !== undefined ? cell.rawHtml : escapeHtmlWithBr(cell.text !== undefined ? cell.text : '');
                html += '<td' + attrs + '>' + content + '</td>';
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

        if (blk.isTable) {
            var cols = blk.cols || [];
            var rows = blk.rows || [];
            if (cols.length === 0) continue;

            var capNode = null;
            if (blk.tableTitle) {
                capNode = document.createElement('div');
                capNode.className = 'doc-table-caption';
                capNode.textContent = blk.tableTitle;
                if (blk.anchorId) capNode.setAttribute('data-anchor', blk.anchorId);
                currentBody.appendChild(capNode);
            }

            var tblEl = createTableElementSkeleton(cols, blk.tableClass, blk.colClasses);
            if (!capNode && blk.anchorId) tblEl.setAttribute('data-anchor', blk.anchorId);
            var tbodyEl = tblEl.querySelector('tbody');
            currentBody.appendChild(tblEl);

            if (blk.anchorId) anchorPageMap[blk.anchorId] = pages.length;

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
            if (blocks[g].anchorId) node.setAttribute('data-anchor', blocks[g].anchorId);
            if (priorCount === 0 && g === i) markFirstOnPageClass(node);
            currentBody.appendChild(node);
            insertedNodes.push({ node: node, blk: blocks[g] });
        }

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
        for (var pn = 0; pn < probeNodes.length; pn++) currentBody.removeChild(probeNodes[pn]);

        if (overflowed && priorCount > 0) {
            for (var rm = 0; rm < insertedNodes.length; rm++) currentBody.removeChild(insertedNodes[rm].node);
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
// KOMPONEN UMUM (TANPA NOMOR SURAT & PIMPINAN DINAMIS): COVER, KOP, TTD
// ==========================================================================

function buildCoverPage(opts, idData) {
    var page = createDocPageShell({ isCover: true, orientation: 'portrait', anchorId: 'anchor-cover' });
    var body = page.querySelector('.page-body');

    var subHtml = (opts.subjudul || '').trim()
        ? '<div class="cover-doc-subtitle">' + escapeHtml(opts.subjudul.trim()) + '</div>'
        : '';
    var penHtml = (opts.penyusun || '').trim()
        ? '<div class="cover-penyusun-lbl">Disusun Oleh :</div><div class="cover-penyusun-val">' + escapeHtml(opts.penyusun.trim()) + '</div>'
        : '';

    body.innerHTML =
        '<div class="book-cover-frame"><div class="book-cover-inner">' +
            '<div class="cover-top">' +
                '<div class="cover-doc-type">' + escapeHtml(opts.docKind || '') + '</div>' +
                '<div class="cover-doc-title">' + escapeHtml((opts.judul || '').trim().toUpperCase()) + '</div>' +
                subHtml +
            '</div>' +
            '<div class="cover-middle">' +
                logoImgHtml('cover-logo', idData.logoSrc) +
                penHtml +
            '</div>' +
            '<div class="cover-bottom">' +
                '<div>' + escapeHtml(idData.pemda) + '</div>' +
                '<div>' + escapeHtml(idData.dinas) + '</div>' +
                '<div>' + escapeHtml(idData.puskesmas) + '</div>' +
                '<div class="cover-tahun">TAHUN ANGGARAN ' + escapeHtml(idData.tahunAnggaran) + '</div>' +
            '</div>' +
        '</div></div>';
    return page;
}

function buildKopHtml(idData) {
    var addrHtml = '';
    if (idData.alamat1) addrHtml += '<div class="ka-kop-addr">' + escapeHtml(idData.alamat1) + '</div>';
    if (idData.alamat2) addrHtml += '<div class="ka-kop-addr">' + escapeHtml(idData.alamat2) + '</div>';
    return '<div>' +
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
    '</div>';
}

function getPimpinanSignatureRole(idData) {
    var jab = (idData.pimpinanJabatan || 'Kepala Puskesmas').trim();
    return jab;
}

function buildSignatureGridHtml(leftRole, leftName, leftNip, rightRole, rightName, rightNip, kota, tanggal) {
    var lNameHtml = (leftName || '').trim()
        ? '<td class="pengesahan-sig-nama">' + escapeHtml(leftName) + '</td>'
        : '<td class="pengesahan-sig-blank">........................................</td>';
    var rNameHtml = (rightName || '').trim()
        ? '<td class="pengesahan-sig-nama">' + escapeHtml(rightName) + '</td>'
        : '<td class="pengesahan-sig-blank">........................................</td>';

    return '<table class="pengesahan-sig-grid">' +
        '<tr><td>Mengetahui / Menyetujui,</td><td>' + escapeHtml(kota) + ', ' + escapeHtml(formatTanggalIndo(tanggal)) + '</td></tr>' +
        '<tr><td style="font-weight:bold;">' + escapeHtml(leftRole) + '</td><td style="font-weight:bold;">' + escapeHtml(rightRole) + '</td></tr>' +
        '<tr><td class="pengesahan-sig-space"></td><td class="pengesahan-sig-space"></td></tr>' +
        '<tr>' + lNameHtml + rNameHtml + '</tr>' +
        '<tr>' +
            '<td>' + ((leftNip || '').trim() ? 'NIP. ' + escapeHtml(leftNip) : 'NIP. ...................................') + '</td>' +
            '<td>' + ((rightNip || '').trim() ? 'NIP. ' + escapeHtml(rightNip) : 'NIP. ...................................') + '</td>' +
        '</tr>' +
    '</table>';
}

function buildOptionalDinkesSigHtml(idData) {
    var hasName = !!(idData.kaDinkes || '').trim();
    var hasNip = !!(idData.nipKaDinkes || '').trim();
    var nameHtml = hasName
        ? '<div class="pengesahan-sig-nama" style="font-size:10pt;">' + escapeHtml(idData.kaDinkes) + '</div>'
        : '<div class="pengesahan-sig-blank" style="font-size:10pt;">....................................................</div>';
    var nipHtml = hasNip
        ? '<div style="font-size:9.5pt;">NIP. ' + escapeHtml(idData.nipKaDinkes) + '</div>'
        : '<div style="font-size:9.5pt;">NIP. ...............................................</div>';

    return '<div class="dinkes-sig-wrap">' +
        '<div style="font-size:10pt;">Mengetahui / Mengesahkan,</div>' +
        '<div style="font-size:10pt; font-weight:bold;">Kepala ' + escapeHtml(idData.dinas) + ' Kabupaten ' + escapeHtml(idData.kota) + '</div>' +
        '<div style="height:18mm;"></div>' +
        nameHtml + nipHtml +
    '</div>';
}

// KOMPONEN LEMBAR PERSETUJUAN MANAJEMEN (5 CHECKPOINT TQM — JABATAN PIMPINAN DINAMIS)
function buildMgmtApprovalBoxHtml(title, statement, verdictText, idData, tanggal) {
    return '<div class="mgmt-approval-box">' +
        '<div class="mgmt-approval-header">LEMBAR PERSETUJUAN MANAJEMEN — ' + escapeHtml(title) + '</div>' +
        '<div class="mgmt-approval-statement">' + escapeHtml(statement) + '</div>' +
        (verdictText ? '<div class="mgmt-approval-verdict">"' + escapeHtml(verdictText) + '"</div>' : '') +
        buildSignatureGridHtml(
            getPimpinanSignatureRole(idData), idData.kaPuskesmas, idData.nipKa,
            idData.pjJabatan, idData.pjNama, idData.pjNip,
            idData.kota, tanggal
        ) +
    '</div>';
}

function buildPengesahanPage(opts, idData, romanPageLabel) {
    var page = createDocPageShell({ orientation: 'portrait', footerText: romanPageLabel, anchorId: 'anchor-pengesahan' });
    var body = page.querySelector('.page-body');

    body.innerHTML =
        '<div class="front-section-title">LEMBAR PENGESAHAN</div>' +
        '<table class="pengesahan-meta-table">' +
            '<tr><td style="width:46mm; font-weight:bold;">Jenis Dokumen</td><td style="width:4mm;">:</td><td>' + escapeHtml(opts.docKind) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Judul Dokumen</td><td>:</td><td style="font-weight:bold;">' + escapeHtml((opts.judul || '').trim().toUpperCase()) + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Ruang Lingkup / Unit</td><td>:</td><td>' + escapeHtml(idData.klasterUtama || '-') + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Ringkasan / Anggaran</td><td>:</td><td style="font-weight:bold;">' + escapeHtml(opts.totalInfo || '-') + '</td></tr>' +
            '<tr><td style="font-weight:bold;">Tahun Anggaran</td><td>:</td><td>' + escapeHtml(idData.tahunAnggaran) + ' (Data Dasar Tahun ' + escapeHtml(idData.tahunData) + ')</td></tr>' +
            '<tr><td style="font-weight:bold;">Tanggal Penetapan</td><td>:</td><td>' + escapeHtml(formatTanggalIndo(opts.tanggal)) + '</td></tr>' +
        '</table>' +
        '<p class="doc-para">' + escapeHtml(opts.statement || '') + '</p>' +
        buildSignatureGridHtml(
            getPimpinanSignatureRole(idData), idData.kaPuskesmas, idData.nipKa,
            idData.pjJabatan, idData.pjNama, idData.pjNip,
            idData.kota, opts.tanggal
        ) +
        (opts.showDinkes ? buildOptionalDinkesSigHtml(idData) : '');
    return page;
}

function insertPaginatedTOCPages(container, insertBeforeNode, tocEntries, startRomanNum) {
    var createdCount = 0;
    var currentPage = null;
    var currentBody = null;
    var currentTbody = null;
    var maxH = 0;

    function openTOCPage(isFirst) {
        var romLabel = toSmallRoman(startRomanNum + createdCount);
        currentPage = createDocPageShell({ orientation: 'portrait', footerText: romLabel, anchorId: isFirst ? 'anchor-toc' : '' });
        if (insertBeforeNode) container.insertBefore(currentPage, insertBeforeNode);
        else container.appendChild(currentPage);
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

function appendLampiransToBlocks(blocks, lampirans, anchorPrefix, startIdxOffset, forcedTotalCount) {
    var lamps = lampirans || [];
    var offset = startIdxOffset || 0;
    var totalAll = forcedTotalCount !== undefined ? forcedTotalCount : (offset + lamps.length);

    for (var li = 0; li < lamps.length; li++) {
        var lp = lamps[li];
        var lpOrient = normalizeOrientation(lp.orientation);
        var lampLbl = totalAll === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(offset + li));
        var lpTitle = (lp.judul || '').trim().toUpperCase();
        var lpHeaderHtml = lpTitle ? (lampLbl + '<br>' + escapeHtml(lpTitle)) : lampLbl;

        blocks.push({
            anchorId: (anchorPrefix || 'lamp') + '-' + li,
            orientation: lpOrient,
            pageBreakBefore: true,
            keepWithNext: true,
            html: '<div class="book-lamp-header">' + lpHeaderHtml + '</div>'
        });

        var lIntro = parseRichTextToBlocks(lp.intro, false, lpOrient);
        var hasTbl = (lp.tables && lp.tables.length > 0);
        if (hasTbl && lIntro.length > 0 && lIntro.length <= 2) {
            for (var k0 = 0; k0 < lIntro.length; k0++) lIntro[k0].keepWithNext = true;
        }
        for (var k = 0; k < lIntro.length; k++) blocks.push(lIntro[k]);

        var tbls = lp.tables || [];
        for (var t = 0; t < tbls.length; t++) {
            if (!tbls[t].cols || tbls[t].cols.length === 0) continue;
            blocks.push({
                isTable: true, orientation: lpOrient,
                tableTitle: (tbls[t].judul || '').trim(),
                cols: tbls[t].cols, rows: tbls[t].rows || []
            });
        }

        var lOutro = parseRichTextToBlocks(lp.outro, false, lpOrient);
        for (var k2 = 0; k2 < lOutro.length; k2++) blocks.push(lOutro[k2]);
    }
}

// ==========================================================================
// 6 GENERATOR GRAFIK SVG UTAMA (+ DIAGRAM PROTOTYPE DI js-tqm-extras.js)
// ==========================================================================

function wrapSvgLines(str, maxChars, maxLines) {
    var words = String(str || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return ['-'];
    var lines = [];
    var cur = '';
    for (var i = 0; i < words.length; i++) {
        var test = cur ? (cur + ' ' + words[i]) : words[i];
        if (test.length <= maxChars) {
            cur = test;
        } else {
            if (cur) lines.push(cur);
            cur = words[i].length > maxChars ? words[i].slice(0, maxChars - 1) : words[i];
            if (lines.length >= maxLines - 1) break;
        }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 3) {
        lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(4, maxChars - 2)) + '..';
    }
    return lines;
}

// 1. FISHBONE 5M+1E SVG BERTINGKAT 5 WHYS (DURI BESAR -> DURI TERKECIL)
function buildFishbone5WhySvgHtml(headText, branches) {
    var byCat = { Man: [], Method: [], Material: [], Machine: [], Money: [], Environment: [] };
    (branches || []).forEach(function (br) {
        var cat = byCat[br.kategori] ? br.kategori : 'Method';
        byCat[cat].push(br);
    });

    var topDefs = [
        { key: 'Man', label: 'MAN (SDM)', xEnd: 262, xOut: 218 },
        { key: 'Method', label: 'METHOD (METODE)', xEnd: 522, xOut: 478 },
        { key: 'Material', label: 'MATERIAL (BAHAN)', xEnd: 782, xOut: 738 }
    ];
    var botDefs = [
        { key: 'Machine', label: 'MACHINE (ALAT/IT)', xEnd: 262, xOut: 218 },
        { key: 'Money', label: 'MONEY (ANGGARAN)', xEnd: 522, xOut: 478 },
        { key: 'Environment', label: 'ENVIRONMENT', xEnd: 782, xOut: 738 }
    ];

    var svg = '<svg class="fishbone-svg" viewBox="0 0 980 470" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="0" y="0" width="980" height="470" fill="#ffffff"/>';
    svg += '<line x1="18" y1="235" x2="788" y2="235" stroke="#000000" stroke-width="2.6"/>';
    svg += '<polygon points="786,229 802,235 786,241" fill="#000000"/>';
    svg += '<rect x="803" y="168" width="169" height="134" rx="5" fill="#e9ecef" stroke="#000000" stroke-width="2"/>';
    svg += '<text x="887" y="186" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#000000">MASALAH PRIORITAS #1:</text>';

    var headLines = wrapSvgLines(headText || 'Masalah Prioritas Utama', 22, 5);
    for (var hl = 0; hl < headLines.length; hl++) {
        svg += '<text x="887" y="' + (205 + hl * 16) + '" text-anchor="middle" font-size="10.2" font-weight="bold" fill="#000000">' + escapeHtml(headLines[hl]) + '</text>';
    }

    function drawCategoryZone(def, isTop) {
        var yOut = isTop ? 34 : 436;
        var ySpine = 235;
        svg += '<line x1="' + def.xOut + '" y1="' + yOut + '" x2="' + def.xEnd + '" y2="' + ySpine + '" stroke="#000000" stroke-width="2"/>';
        var hdrY = isTop ? 8 : 438;
        svg += '<rect x="' + (def.xOut - 66) + '" y="' + hdrY + '" width="132" height="24" rx="3" fill="#e9ecef" stroke="#000000" stroke-width="1.2"/>';
        svg += '<text x="' + def.xOut + '" y="' + (hdrY + 15.5) + '" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#000000">' + escapeHtml(def.label) + '</text>';

        var catBranches = (byCat[def.key] || []).slice(0, 2);
        if (catBranches.length === 0) {
            var emptyY = isTop ? 132 : 340;
            svg += '<text x="' + (def.xOut - 22) + '" y="' + emptyY + '" text-anchor="end" font-size="8.5" font-style="italic" fill="#666666">(Belum ada cabang)</text>';
            return;
        }

        var colLeft = def.xEnd - 252;
        var zoneYStart = isTop ? 44 : 248;
        var zoneHeight = 178;

        for (var bi = 0; bi < catBranches.length; bi++) {
            var br = catBranches[bi];
            var chain = getBranchWhyChain(br);
            var deep = getBranchDeepestWhy(br);
            var subH = zoneHeight / catBranches.length;
            var bandTop = zoneYStart + bi * subH;

            var yMed = bandTop + (catBranches.length === 1 ? 26 : 18);
            var ratio = (yMed - yOut) / (ySpine - yOut);
            var xJoin = def.xOut + ratio * (def.xEnd - def.xOut);

            svg += '<line x1="' + (colLeft + 6) + '" y1="' + yMed + '" x2="' + xJoin + '" y2="' + yMed + '" stroke="#000000" stroke-width="1.3"/>';
            var w1Txt = chain.length > 0 ? ('W1: ' + chain[0].text) : ('W1: ' + (br.faktor || '-'));
            var w1Lines = wrapSvgLines(w1Txt, 32, 2);
            for (var l1 = 0; l1 < w1Lines.length; l1++) {
                svg += '<text x="' + (xJoin - 6) + '" y="' + (yMed - 4 - (w1Lines.length - 1 - l1) * 10) + '" text-anchor="end" font-size="8" fill="#000000">' + escapeHtml(w1Lines[l1]) + '</text>';
            }

            var yPrev = yMed;
            var xBranchAnchor = colLeft + 26;
            if (catBranches.length === 1 && chain.length >= 3) {
                var midSteps = chain.slice(1, chain.length - 1).slice(0, 3);
                for (var ms = 0; ms < midSteps.length; ms++) {
                    var yStep = yMed + 26 + ms * 26;
                    svg += '<polyline points="' + (xBranchAnchor + 14) + ',' + yPrev + ' ' + xBranchAnchor + ',' + yStep + ' ' + (xJoin - 8) + ',' + yStep + '" fill="none" stroke="#333333" stroke-width="0.95"/>';
                    var midTxt = 'W' + midSteps[ms].level + ': ' + midSteps[ms].text;
                    svg += '<text x="' + (xJoin - 10) + '" y="' + (yStep - 3) + '" text-anchor="end" font-size="7.7" fill="#111111">' + escapeHtml(wrapSvgLines(midTxt, 30, 1)[0]) + '</text>';
                    yPrev = yStep;
                }
            } else if (catBranches.length === 2 && chain.length >= 3) {
                var midStepCompact = chain[Math.floor((chain.length - 1) / 2)];
                var yComp = yMed + 16;
                svg += '<line x1="' + (xBranchAnchor + 10) + '" y1="' + yMed + '" x2="' + xBranchAnchor + '" y2="' + yComp + '" stroke="#444444" stroke-width="0.9"/>';
                svg += '<text x="' + (xJoin - 10) + '" y="' + (yComp + 1) + '" text-anchor="end" font-size="7.2" fill="#333333">' + escapeHtml(wrapSvgLines('W' + midStepCompact.level + ': ' + midStepCompact.text, 31, 1)[0]) + '</text>';
                yPrev = yComp;
            }

            var boxW = Math.max(150, Math.floor(xJoin - colLeft - 14));
            var boxH = catBranches.length === 1 ? 46 : 36;
            var boxY = bandTop + subH - boxH - 4;
            var boxX = colLeft + 4;

            svg += '<polyline points="' + (xBranchAnchor + 6) + ',' + yPrev + ' ' + (boxX + boxW + 6) + ',' + (boxY + boxH / 2) + ' ' + (boxX + boxW) + ',' + (boxY + boxH / 2) + '" fill="none" stroke="#000000" stroke-width="1.2" stroke-dasharray="3,2"/>';
            svg += '<rect x="' + boxX + '" y="' + boxY + '" width="' + boxW + '" height="' + boxH + '" rx="3" fill="#f3f4f6" stroke="#000000" stroke-width="1.35"/>';

            var leafTag = '[' + (br.kode || 'A') + ' | W' + (deep.level || 1) + '] ';
            var leafLines = wrapSvgLines(leafTag + (deep.text || '-'), 29, catBranches.length === 1 ? 3 : 2);
            for (var ll = 0; ll < leafLines.length; ll++) {
                svg += '<text x="' + (boxX + 5) + '" y="' + (boxY + 12 + ll * 11) + '" text-anchor="start" font-size="7.8" font-weight="bold" fill="#000000">' + escapeHtml(leafLines[ll]) + '</text>';
            }
        }
    }

    for (var t = 0; t < topDefs.length; t++) drawCategoryZone(topDefs[t], true);
    for (var b = 0; b < botDefs.length; b++) drawCategoryZone(botDefs[b], false);

    svg += '</svg>';
    return '<div class="fishbone-svg-wrap">' + svg +
        '<div class="fishbone-legend"><strong>Keterangan Hierarki 5 Whys:</strong> Duri Besar = Kategori 5M+1E &amp; Why 1 (acuan <em>Why</em> di 5W+2H) &rarr; Duri Menengah = W2–W4 &rarr; <strong>Kotak Berbingkai Tebal [Kode | W-terdalam] = Duri Terkecil (Penyebab Diduga Dominan &amp; acuan <em>What</em> di 5W+2H)</strong>.</div>' +
    '</div>';
}

function buildTreeOrRcaDiagramHtml(akarObj) {
    var isTree = (akarObj.method === 'tree');
    var branches = akarObj.branches || [];
    var html = '<div class="tree-rca-box">';

    if (isTree) {
        var dampakArr = String(akarObj.treeDampak || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
        if (dampakArr.length === 0) dampakArr = ['-'];
        html += '<div class="tree-level"><div class="tree-level-label">1. DAMPAK / AKIBAT (TAJUK POHON MASALAH)</div><div class="tree-nodes-row">' +
            dampakArr.map(function (d) { return '<div class="tree-node" style="text-align:center;">' + escapeHtml(d) + '</div>'; }).join('') +
        '</div></div><div class="tree-arrow-down">&#8593; &nbsp; &#8593; &nbsp; &#8593;</div>';
    }

    html += '<div class="tree-level"><div class="tree-level-label">' + (isTree ? '2. MASALAH INTI (BATANG POHON)' : '1. KEJADIAN / MASALAH INTI (RCA)') + '</div>' +
        '<div class="tree-nodes-row"><div class="tree-node is-core">' + escapeHtml(akarObj.head || '-') + '</div></div></div>' +
        '<div class="tree-arrow-down">&#8593; &nbsp; &#8593; &nbsp; &#8593;</div>';

    html += '<div class="tree-level"><div class="tree-level-label">' + (isTree ? '3. PENELUSURAN AKAR BERJENJANG 5 WHYS HINGGA AKAR TERDALAM' : '2. FAKTOR KONTRIBUTOR &amp; PENDALAMAN 5 WHYS HINGGA ROOT CAUSE') + '</div><div class="tree-nodes-row">';
    if (branches.length === 0) {
        html += '<div class="tree-node">Belum ada cabang analisis.</div>';
    } else {
        for (var i = 0; i < branches.length; i++) {
            var br = branches[i];
            var chain = getBranchWhyChain(br);
            var deep = getBranchDeepestWhy(br);
            var stepsHtml = '';
            for (var s = 0; s < chain.length; s++) {
                var isLast = (s === chain.length - 1);
                stepsHtml += '<div style="margin-top:2px;' + (isLast ? 'font-weight:bold; background:#e9ecef; padding:2px 4px; border:0.6pt solid #000;' : '') + '">' +
                    (isLast ? ('[' + escapeHtml(br.kode) + ' | W' + chain[s].level + ' — Diduga Dominan]: ') : ('W' + chain[s].level + ': ')) +
                    escapeHtml(chain[s].text) +
                '</div>';
            }
            html += '<div class="tree-node is-root-leaf">' +
                '<div style="font-weight:bold; border-bottom:0.6pt solid #444; padding-bottom:2px; margin-bottom:2px;">' +
                    escapeHtml(br.kode || ('A' + (i + 1))) + ' — ' + escapeHtml(br.faktor || br.kategori || '-') +
                '</div>' + (stepsHtml || '<div>' + escapeHtml(deep.text || '-') + '</div>') +
            '</div>';
        }
    }
    html += '</div></div></div>';
    return html;
}

// 2. PIE CHART PROPORSI 100% AKAR PENYEBAB TERBUKTI DOMINAN
function buildDominanPieChartSvgHtml(verifRows) {
    var pd = getDominanProporsiData(verifRows);
    var slices = pd.slices || [];
    if (slices.length === 0) {
        return '<div class="tqm-chart-wrap"><div style="font-size:9.5pt; font-style:italic; padding:8px;">Belum ada Akar Penyebab Terbukti Dominan untuk ditampilkan pada Pie Chart.</div></div>';
    }

    var palette = ['#2563eb', '#0f766e', '#d97706', '#7c3aed', '#dc2626', '#0284c7', '#4f46e5', '#059669'];
    var cx = 148, cy = 122, r = 92;
    var svg = '<svg class="tqm-chart-svg" viewBox="0 0 760 245" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="0" y="0" width="760" height="245" fill="#ffffff"/>';
    svg += '<text x="380" y="18" text-anchor="middle" font-size="11.5" font-weight="bold" fill="#000000">PROPORSI KONTRIBUSI AKAR PENYEBAB TERBUKTI DOMINAN (TOTAL = 100%)</text>';

    if (slices.length === 1) {
        svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + palette[0] + '" stroke="#ffffff" stroke-width="1.5"/>';
        svg += '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" font-size="12" font-weight="bold" fill="#ffffff">' + escapeHtml(slices[0].kode) + ' (100%)</text>';
    } else {
        var cumAngle = -Math.PI / 2;
        for (var i = 0; i < slices.length; i++) {
            var sl = slices[i];
            var frac = Math.max(0.001, sl.pct / 100);
            var angle = frac * Math.PI * 2;
            var endAngle = cumAngle + angle;

            var x1 = cx + r * Math.cos(cumAngle);
            var y1 = cy + r * Math.sin(cumAngle);
            var x2 = cx + r * Math.cos(endAngle);
            var y2 = cy + r * Math.sin(endAngle);
            var largeArc = angle > Math.PI ? 1 : 0;
            var color = palette[i % palette.length];

            var dPath = 'M ' + cx + ' ' + cy + ' L ' + x1.toFixed(2) + ' ' + y1.toFixed(2) +
                ' A ' + r + ' ' + r + ' 0 ' + largeArc + ' 1 ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' Z';
            svg += '<path d="' + dPath + '" fill="' + color + '" stroke="#ffffff" stroke-width="1.6"/>';

            if (sl.pct >= 7) {
                var mid = cumAngle + angle / 2;
                var lx = cx + (r * 0.62) * Math.cos(mid);
                var ly = cy + (r * 0.62) * Math.sin(mid);
                svg += '<text x="' + lx.toFixed(1) + '" y="' + (ly - 2).toFixed(1) + '" text-anchor="middle" font-size="9.2" font-weight="bold" fill="#ffffff">' + escapeHtml(sl.kode) + '</text>';
                svg += '<text x="' + lx.toFixed(1) + '" y="' + (ly + 10).toFixed(1) + '" text-anchor="middle" font-size="8.8" font-weight="bold" fill="#ffffff">' + formatNumberID(sl.pct) + '%</text>';
            }
            cumAngle = endAngle;
        }
    }

    var legX = 278;
    var legY = 44;
    svg += '<text x="' + legX + '" y="36" font-size="9.8" font-weight="bold" fill="#000000">RINCIAN PROPORSI PENYEBAB DOMINAN:</text>';
    var stepY = Math.min(34, Math.floor(178 / Math.max(1, slices.length)));
    for (var j = 0; j < slices.length; j++) {
        var sj = slices[j];
        var col = palette[j % palette.length];
        var rowY = legY + j * stepY;
        svg += '<rect x="' + legX + '" y="' + (rowY + 2) + '" width="12" height="12" rx="2" fill="' + col + '" stroke="#000000" stroke-width="0.6"/>';
        var headTxt = '[' + sj.kode + ' — ' + sj.kategori + '] ' + formatNumberID(sj.pct) + '%';
        svg += '<text x="' + (legX + 18) + '" y="' + (rowY + 11.5) + '" font-size="9.2" font-weight="bold" fill="#000000">' + escapeHtml(headTxt) + '</text>';
        var descLine = wrapSvgLines(sj.penyebab, 70, 1)[0];
        svg += '<text x="' + (legX + 18) + '" y="' + (rowY + 23) + '" font-size="8.4" fill="#222222">' + escapeHtml(descLine) + '</text>';
    }

    svg += '</svg>';
    return '<div class="tqm-chart-wrap">' + svg +
        '<div class="tqm-chart-note"><strong>Catatan Pie Chart:</strong> Seluruh akar penyebab terbukti dominan yang masuk dalam rencana perbaikan dinormalisasi terhadap total 100% kontribusi guna memetakan bobot prioritas intervensi.</div>' +
    '</div>';
}

// 3. BAR CHART KOMPARASI INITIAL GOAL (CAPAIAN SAAT INI VS RENCANA TARGET)
function buildInitialGoalBarChartSvgHtml(ig) {
    ig = ig || {};
    var baseVal = parseFloat(ig.baselineNum) || 0;
    var tgtVal = parseFloat(ig.targetNum) || 0;
    var unit = ig.unit || '%';
    var diff = tgtVal - baseVal;
    var maxVal = Math.max(10, baseVal, tgtVal) * 1.18;
    if (unit === '%' && maxVal > 100 && baseVal <= 100 && tgtVal <= 100) maxVal = 100;

    var chartL = 85, chartR = 640, chartT = 46, chartB = 186;
    var plotH = chartB - chartT;
    function yPos(v) { return chartB - (Math.max(0, v) / maxVal) * plotH; }

    var svg = '<svg class="tqm-chart-svg" viewBox="0 0 720 228" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="0" y="0" width="720" height="228" fill="#ffffff"/>';
    svg += '<text x="360" y="18" text-anchor="middle" font-size="11.2" font-weight="bold" fill="#000000">KOMPARASI INITIAL GOAL: CAPAIAN SAAT INI VS RENCANA TARGET</text>';
    svg += '<text x="360" y="33" text-anchor="middle" font-size="9.2" fill="#333333">' + escapeHtml(ig.labelIndikator || 'Indikator Masalah Utama') + '</text>';

    for (var g = 0; g <= 4; g++) {
        var gv = (maxVal / 4) * g;
        var gy = yPos(gv);
        svg += '<line x1="' + chartL + '" y1="' + gy.toFixed(1) + '" x2="' + chartR + '" y2="' + gy.toFixed(1) + '" stroke="#d1d5db" stroke-width="0.8"/>';
        svg += '<text x="' + (chartL - 8) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end" font-size="8.6" fill="#333333">' + formatNumberID(gv) + escapeHtml(unit) + '</text>';
    }
    svg += '<line x1="' + chartL + '" y1="' + chartT + '" x2="' + chartL + '" y2="' + chartB + '" stroke="#000000" stroke-width="1.3"/>';
    svg += '<line x1="' + chartL + '" y1="' + chartB + '" x2="' + chartR + '" y2="' + chartB + '" stroke="#000000" stroke-width="1.3"/>';

    var b1X = 185, b2X = 425, bW = 115;
    var y1 = yPos(baseVal), y2 = yPos(tgtVal);

    svg += '<rect x="' + b1X + '" y="' + y1.toFixed(1) + '" width="' + bW + '" height="' + Math.max(2, chartB - y1).toFixed(1) + '" fill="#94a3b8" stroke="#000000" stroke-width="1"/>';
    svg += '<text x="' + (b1X + bW / 2) + '" y="' + (y1 - 6).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#000000">' + formatNumberID(baseVal) + escapeHtml(unit) + '</text>';
    svg += '<text x="' + (b1X + bW / 2) + '" y="' + (chartB + 16) + '" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#000000">Capaian Saat Ini (Baseline)</text>';

    svg += '<rect x="' + b2X + '" y="' + y2.toFixed(1) + '" width="' + bW + '" height="' + Math.max(2, chartB - y2).toFixed(1) + '" fill="#2563eb" stroke="#000000" stroke-width="1"/>';
    svg += '<text x="' + (b2X + bW / 2) + '" y="' + (y2 - 6).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#1e3a8a">' + formatNumberID(tgtVal) + escapeHtml(unit) + '</text>';
    svg += '<text x="' + (b2X + bW / 2) + '" y="' + (chartB + 16) + '" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#000000">Rencana Target (Initial Goal)</text>';

    var midX = (b1X + bW + b2X) / 2;
    var midY = Math.min(y1, y2) + 28;
    svg += '<line x1="' + (b1X + bW + 10) + '" y1="' + midY.toFixed(1) + '" x2="' + (b2X - 12) + '" y2="' + midY.toFixed(1) + '" stroke="#0f766e" stroke-width="1.6" stroke-dasharray="4,2"/>';
    svg += '<polygon points="' + (b2X - 14) + ',' + (midY - 4).toFixed(1) + ' ' + (b2X - 6) + ',' + midY.toFixed(1) + ' ' + (b2X - 14) + ',' + (midY + 4).toFixed(1) + '" fill="#0f766e"/>';
    var diffLbl = (diff >= 0 ? '+' : '') + formatNumberID(diff) + unit;
    svg += '<rect x="' + (midX - 42) + '" y="' + (midY - 22).toFixed(1) + '" width="84" height="17" rx="3" fill="#ecfdf5" stroke="#0f766e" stroke-width="0.9"/>';
    svg += '<text x="' + midX + '" y="' + (midY - 10).toFixed(1) + '" text-anchor="middle" font-size="8.8" font-weight="bold" fill="#065f46">Target: ' + escapeHtml(diffLbl) + '</text>';

    svg += '</svg>';
    return '<div class="tqm-chart-wrap">' + svg + '</div>';
}

// 4. RUN CHART / CONTROL CHART MONITORING (OPSIONAL)
function buildMonitoringChartSvgHtml(mon) {
    var pts = (mon && mon.chartPoints) ? mon.chartPoints : [];
    if (pts.length === 0) return '';

    var isControl = (mon.chartType !== 'run');
    var unit = mon.chartUnit || '%';
    var vals = pts.map(function (p) { return parseFloat(p.nilai) || 0; });
    var tgts = pts.map(function (p) { return parseFloat(p.target) || 0; });

    var sum = vals.reduce(function (a, b) { return a + b; }, 0);
    var mean = sum / vals.length;
    var sorted = vals.slice().sort(function (a, b) { return a - b; });
    var median = sorted.length % 2 === 1
        ? sorted[Math.floor(sorted.length / 2)]
        : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;

    var mrSum = 0;
    for (var m = 1; m < vals.length; m++) mrSum += Math.abs(vals[m] - vals[m - 1]);
    var mrBar = vals.length > 1 ? (mrSum / (vals.length - 1)) : 0;
    var ucl = mean + 2.66 * mrBar;
    var lcl = mean - 2.66 * mrBar;
    if (unit === '%') {
        ucl = Math.min(100, ucl);
        lcl = Math.max(0, lcl);
    }

    var allNums = vals.concat(tgts);
    if (isControl) allNums.push(ucl, lcl);
    var minY = Math.min.apply(null, allNums);
    var maxY = Math.max.apply(null, allNums);
    var pad = Math.max(5, (maxY - minY) * 0.22);
    var yLo = Math.max(0, Math.floor((minY - pad) / 5) * 5);
    var yHi = Math.ceil((maxY + pad) / 5) * 5;
    if (unit === '%' && maxY <= 100) yHi = Math.min(100, Math.max(yHi, 100));
    if (yHi <= yLo) yHi = yLo + 10;

    var chartL = 68, chartR = 735, chartT = 44, chartB = 198;
    var plotW = chartR - chartL, plotH = chartB - chartT;
    function yPos(v) { return chartB - ((v - yLo) / (yHi - yLo)) * plotH; }
    function xPos(idx) { return pts.length === 1 ? (chartL + plotW / 2) : (chartL + (idx / (pts.length - 1)) * plotW); }

    var svg = '<svg class="tqm-chart-svg" viewBox="0 0 820 245" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="0" y="0" width="820" height="245" fill="#ffffff"/>';
    svg += '<text x="410" y="18" text-anchor="middle" font-size="11.2" font-weight="bold" fill="#000000">' +
        escapeHtml((mon.chartTitle || (isControl ? 'CONTROL CHART MONITORING IMPLEMENTASI' : 'RUN CHART MONITORING IMPLEMENTASI')).toUpperCase()) + '</text>';

    for (var g = 0; g <= 4; g++) {
        var gv = yLo + ((yHi - yLo) / 4) * g;
        var gy = yPos(gv);
        svg += '<line x1="' + chartL + '" y1="' + gy.toFixed(1) + '" x2="' + chartR + '" y2="' + gy.toFixed(1) + '" stroke="#e5e7eb" stroke-width="0.8"/>';
        svg += '<text x="' + (chartL - 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end" font-size="8.4" fill="#333333">' + formatNumberID(gv) + escapeHtml(unit) + '</text>';
    }
    svg += '<line x1="' + chartL + '" y1="' + chartT + '" x2="' + chartL + '" y2="' + chartB + '" stroke="#000000" stroke-width="1.2"/>';
    svg += '<line x1="' + chartL + '" y1="' + chartB + '" x2="' + chartR + '" y2="' + chartB + '" stroke="#000000" stroke-width="1.2"/>';

    var lastTgt = tgts[tgts.length - 1] || 0;
    if (lastTgt > 0) {
        var yTgt = yPos(lastTgt);
        svg += '<line x1="' + chartL + '" y1="' + yTgt.toFixed(1) + '" x2="' + chartR + '" y2="' + yTgt.toFixed(1) + '" stroke="#059669" stroke-width="1.4" stroke-dasharray="6,3"/>';
        svg += '<text x="' + (chartR + 5) + '" y="' + (yTgt + 3).toFixed(1) + '" font-size="8.2" font-weight="bold" fill="#065f46">Target: ' + formatNumberID(lastTgt) + '</text>';
    }

    if (isControl) {
        var yCl = yPos(mean), yUcl = yPos(ucl), yLcl = yPos(lcl);
        svg += '<line x1="' + chartL + '" y1="' + yUcl.toFixed(1) + '" x2="' + chartR + '" y2="' + yUcl.toFixed(1) + '" stroke="#dc2626" stroke-width="1" stroke-dasharray="3,3"/>';
        svg += '<text x="' + (chartR + 5) + '" y="' + (yUcl + 3).toFixed(1) + '" font-size="8" fill="#b91c1c">UCL: ' + formatNumberID(ucl) + '</text>';

        svg += '<line x1="' + chartL + '" y1="' + yCl.toFixed(1) + '" x2="' + chartR + '" y2="' + yCl.toFixed(1) + '" stroke="#475569" stroke-width="1.1" stroke-dasharray="4,2"/>';
        svg += '<text x="' + (chartR + 5) + '" y="' + (yCl + 3).toFixed(1) + '" font-size="8" fill="#334155">CL: ' + formatNumberID(mean) + '</text>';

        svg += '<line x1="' + chartL + '" y1="' + yLcl.toFixed(1) + '" x2="' + chartR + '" y2="' + yLcl.toFixed(1) + '" stroke="#dc2626" stroke-width="1" stroke-dasharray="3,3"/>';
        svg += '<text x="' + (chartR + 5) + '" y="' + (yLcl + 3).toFixed(1) + '" font-size="8" fill="#b91c1c">LCL: ' + formatNumberID(lcl) + '</text>';
    } else {
        var yMed = yPos(median);
        svg += '<line x1="' + chartL + '" y1="' + yMed.toFixed(1) + '" x2="' + chartR + '" y2="' + yMed.toFixed(1) + '" stroke="#d97706" stroke-width="1.2" stroke-dasharray="4,2"/>';
        svg += '<text x="' + (chartR + 5) + '" y="' + (yMed + 3).toFixed(1) + '" font-size="8.2" fill="#92400e">Median: ' + formatNumberID(median) + '</text>';
    }

    var polyPts = [];
    for (var i = 0; i < pts.length; i++) {
        polyPts.push(xPos(i).toFixed(1) + ',' + yPos(vals[i]).toFixed(1));
    }
    svg += '<polyline points="' + polyPts.join(' ') + '" fill="none" stroke="#2563eb" stroke-width="2.2"/>';

    for (var j = 0; j < pts.length; j++) {
        var px = xPos(j), py = yPos(vals[j]);
        svg += '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="4" fill="#2563eb" stroke="#ffffff" stroke-width="1.2"/>';
        svg += '<text x="' + px.toFixed(1) + '" y="' + (py - 8).toFixed(1) + '" text-anchor="middle" font-size="8.5" font-weight="bold" fill="#000000">' + formatNumberID(vals[j]) + '</text>';
        svg += '<text x="' + px.toFixed(1) + '" y="' + (chartB + 15) + '" text-anchor="middle" font-size="8.6" font-weight="bold" fill="#000000">' + escapeHtml(pts[j].label) + '</text>';
    }

    svg += '<text x="410" y="233" text-anchor="middle" font-size="8.4" fill="#333333">' +
        'Biru: Capaian Aktual  |  Hijau Putus: Target (' + formatNumberID(lastTgt) + escapeHtml(unit) + ')  |  ' +
        (isControl ? ('CL (Rata-rata): ' + formatNumberID(mean) + '  |  UCL: ' + formatNumberID(ucl) + '  |  LCL: ' + formatNumberID(lcl)) : ('Median: ' + formatNumberID(median))) +
    '</text>';
    svg += '</svg>';

    return '<div class="tqm-chart-wrap">' + svg + '</div>';
}

// 5. BAR CHART PARETO KOMPARASI INTERMEDIATE TARGET (SEBELUM VS SESUDAH PERBAIKAN)
function buildParetoIntermediateSvgHtml(interRows) {
    var list = (interRows || []).map(function (r) {
        var seb = parseFloat(r.sebelum) || 0;
        var tgt = parseFloat(r.target) || 0;
        var ses = parseFloat(r.sesudah) || 0;
        var gain = Math.max(0, ses - seb);
        return {
            kode: r.kodeAkar || '-',
            nama: r.namaAkar || '-',
            sebelum: seb, target: tgt, sesudah: ses,
            satuan: r.satuan || '%',
            gain: gain
        };
    });
    if (list.length === 0) return '';

    list.sort(function (a, b) { return b.gain - a.gain; });

    var totalGain = list.reduce(function (acc, x) { return acc + x.gain; }, 0);
    var maxBar = Math.max(10, Math.max.apply(null, list.map(function (x) { return Math.max(x.sebelum, x.target, x.sesudah); })));
    var unit0 = list[0].satuan || '%';
    if (unit0 === '%' && maxBar <= 100) maxBar = 100;
    else maxBar = maxBar * 1.15;

    var chartL = 62, chartR = 740, chartT = 44, chartB = 192;
    var plotW = chartR - chartL, plotH = chartB - chartT;
    function yVal(v) { return chartB - (Math.max(0, v) / maxBar) * plotH; }
    function yPct(p) { return chartB - (Math.min(100, Math.max(0, p)) / 100) * plotH; }

    var svg = '<svg class="tqm-chart-svg" viewBox="0 0 820 250" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="0" y="0" width="820" height="250" fill="#ffffff"/>';
    svg += '<text x="410" y="18" text-anchor="middle" font-size="11" font-weight="bold" fill="#000000">BAR CHART PARETO KOMPARASI INTERMEDIATE TARGET: SEBELUM VS SESUDAH PERBAIKAN</text>';
    svg += '<text x="410" y="32" text-anchor="middle" font-size="8.6" fill="#333333">(Diurutkan dari Peningkatan Terbesar ke Terkecil + Kurva Kumulatif Kontribusi Perbaikan)</text>';

    for (var g = 0; g <= 4; g++) {
        var gv = (maxBar / 4) * g;
        var gp = 25 * g;
        var gy = yVal(gv);
        svg += '<line x1="' + chartL + '" y1="' + gy.toFixed(1) + '" x2="' + chartR + '" y2="' + gy.toFixed(1) + '" stroke="#e5e7eb" stroke-width="0.8"/>';
        svg += '<text x="' + (chartL - 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end" font-size="8.2" fill="#333333">' + formatNumberID(gv) + escapeHtml(unit0) + '</text>';
        svg += '<text x="' + (chartR + 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="start" font-size="8.2" fill="#b45309">' + gp + '%</text>';
    }
    svg += '<line x1="' + chartL + '" y1="' + chartT + '" x2="' + chartL + '" y2="' + chartB + '" stroke="#000000" stroke-width="1.2"/>';
    svg += '<line x1="' + chartR + '" y1="' + chartT + '" x2="' + chartR + '" y2="' + chartB + '" stroke="#b45309" stroke-width="1"/>';
    svg += '<line x1="' + chartL + '" y1="' + chartB + '" x2="' + chartR + '" y2="' + chartB + '" stroke="#000000" stroke-width="1.2"/>';

    var slotW = plotW / list.length;
    var barW = Math.min(36, Math.max(16, (slotW - 22) / 2));
    var cumGain = 0;
    var cumPts = [];

    for (var i = 0; i < list.length; i++) {
        var item = list[i];
        var cx = chartL + slotW * i + slotW / 2;
        var xSeb = cx - barW - 2;
        var xSes = cx + 2;
        var ySeb = yVal(item.sebelum);
        var ySes = yVal(item.sesudah);

        svg += '<rect x="' + xSeb.toFixed(1) + '" y="' + ySeb.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(2, chartB - ySeb).toFixed(1) + '" fill="#94a3b8" stroke="#000000" stroke-width="0.8"/>';
        svg += '<text x="' + (xSeb + barW / 2).toFixed(1) + '" y="' + (ySeb - 4).toFixed(1) + '" text-anchor="middle" font-size="7.8" fill="#333333">' + formatNumberID(item.sebelum) + '</text>';

        svg += '<rect x="' + xSes.toFixed(1) + '" y="' + ySes.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(2, chartB - ySes).toFixed(1) + '" fill="#0f766e" stroke="#000000" stroke-width="0.8"/>';
        svg += '<text x="' + (xSes + barW / 2).toFixed(1) + '" y="' + (ySes - 4).toFixed(1) + '" text-anchor="middle" font-size="8" font-weight="bold" fill="#065f46">' + formatNumberID(item.sesudah) + '</text>';

        svg += '<text x="' + cx.toFixed(1) + '" y="' + (chartB + 13) + '" text-anchor="middle" font-size="8.6" font-weight="bold" fill="#000000">[' + escapeHtml(item.kode) + '] (+' + formatNumberID(item.gain) + ')</text>';
        var shortNm = wrapSvgLines(item.nama, Math.max(14, Math.floor(slotW / 5.5)), 1)[0];
        svg += '<text x="' + cx.toFixed(1) + '" y="' + (chartB + 25) + '" text-anchor="middle" font-size="7.6" fill="#333333">' + escapeHtml(shortNm) + '</text>';

        cumGain += item.gain;
        var pct = totalGain > 0 ? (cumGain / totalGain) * 100 : ((i + 1) / list.length) * 100;
        cumPts.push({ x: cx, y: yPct(pct), pct: Math.round(pct) });
    }

    svg += '<polyline points="' + cumPts.map(function (c) { return c.x.toFixed(1) + ',' + c.y.toFixed(1); }).join(' ') + '" fill="none" stroke="#d97706" stroke-width="2"/>';
    for (var k = 0; k < cumPts.length; k++) {
        svg += '<circle cx="' + cumPts[k].x.toFixed(1) + '" cy="' + cumPts[k].y.toFixed(1) + '" r="3.4" fill="#d97706" stroke="#ffffff" stroke-width="1"/>';
        svg += '<text x="' + cumPts[k].x.toFixed(1) + '" y="' + (cumPts[k].y - 7).toFixed(1) + '" text-anchor="middle" font-size="7.8" font-weight="bold" fill="#92400e">' + cumPts[k].pct + '%</text>';
    }

    svg += '<rect x="165" y="232" width="10" height="9" fill="#94a3b8" stroke="#000000" stroke-width="0.6"/>';
    svg += '<text x="179" y="240" font-size="8.4" fill="#000000">Sebelum Perbaikan</text>';
    svg += '<rect x="305" y="232" width="10" height="9" fill="#0f766e" stroke="#000000" stroke-width="0.6"/>';
    svg += '<text x="319" y="240" font-size="8.4" fill="#000000">Sesudah Perbaikan</text>';
    svg += '<line x1="455" y1="236.5" x2="476" y2="236.5" stroke="#d97706" stroke-width="2"/>';
    svg += '<text x="481" y="240" font-size="8.4" fill="#92400e">Kurva Pareto Kumulatif Peningkatan (%)</text>';

    svg += '</svg>';
    return '<div class="tqm-chart-wrap">' + svg + '</div>';
}

// 6. BAR CHART PARETO / KOMPARASI INITIAL GOAL (SEBELUM VS TARGET VS SESUDAH PERBAIKAN)
function buildParetoInitialGoalSvgHtml(eg) {
    eg = eg || {};
    var seb = parseFloat(eg.sebelum) || 0;
    var tgt = parseFloat(eg.target) || 0;
    var ses = parseFloat(eg.sesudah) || 0;
    var unit = eg.satuan || '%';
    var diff = ses - seb;
    var maxVal = Math.max(10, seb, tgt, ses) * 1.16;
    if (unit === '%' && seb <= 100 && tgt <= 100 && ses <= 100) maxVal = 100;

    var chartL = 80, chartR = 670, chartT = 46, chartB = 188;
    var plotH = chartB - chartT;
    function yPos(v) { return chartB - (Math.max(0, v) / maxVal) * plotH; }

    var svg = '<svg class="tqm-chart-svg" viewBox="0 0 750 232" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="0" y="0" width="750" height="232" fill="#ffffff"/>';
    svg += '<text x="375" y="18" text-anchor="middle" font-size="11" font-weight="bold" fill="#000000">BAR CHART KOMPARASI INITIAL GOAL: SEBELUM VS TARGET VS SESUDAH PERBAIKAN</text>';
    svg += '<text x="375" y="33" text-anchor="middle" font-size="8.9" fill="#333333">' + escapeHtml(eg.uraian || 'Indikator Utama') + '</text>';

    for (var g = 0; g <= 4; g++) {
        var gv = (maxVal / 4) * g;
        var gy = yPos(gv);
        svg += '<line x1="' + chartL + '" y1="' + gy.toFixed(1) + '" x2="' + chartR + '" y2="' + gy.toFixed(1) + '" stroke="#e5e7eb" stroke-width="0.8"/>';
        svg += '<text x="' + (chartL - 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end" font-size="8.4" fill="#333333">' + formatNumberID(gv) + escapeHtml(unit) + '</text>';
    }
    svg += '<line x1="' + chartL + '" y1="' + chartT + '" x2="' + chartL + '" y2="' + chartB + '" stroke="#000000" stroke-width="1.2"/>';
    svg += '<line x1="' + chartL + '" y1="' + chartB + '" x2="' + chartR + '" y2="' + chartB + '" stroke="#000000" stroke-width="1.2"/>';

    var bars = [
        { x: 140, val: seb, col: '#94a3b8', lbl: 'Sebelum Perbaikan' },
        { x: 325, val: tgt, col: '#2563eb', lbl: 'Target Initial Goal' },
        { x: 510, val: ses, col: (ses >= tgt ? '#059669' : '#dc2626'), lbl: 'Sesudah Perbaikan' }
    ];
    var bW = 105;

    for (var i = 0; i < bars.length; i++) {
        var b = bars[i];
        var y = yPos(b.val);
        svg += '<rect x="' + b.x + '" y="' + y.toFixed(1) + '" width="' + bW + '" height="' + Math.max(2, chartB - y).toFixed(1) + '" fill="' + b.col + '" stroke="#000000" stroke-width="1"/>';
        svg += '<text x="' + (b.x + bW / 2) + '" y="' + (y - 6).toFixed(1) + '" text-anchor="middle" font-size="10.2" font-weight="bold" fill="#000000">' + formatNumberID(b.val) + escapeHtml(unit) + '</text>';
        svg += '<text x="' + (b.x + bW / 2) + '" y="' + (chartB + 16) + '" text-anchor="middle" font-size="9.2" font-weight="bold" fill="#000000">' + b.lbl + '</text>';
    }

    var yTgt = yPos(tgt);
    svg += '<line x1="' + chartL + '" y1="' + yTgt.toFixed(1) + '" x2="' + chartR + '" y2="' + yTgt.toFixed(1) + '" stroke="#1d4ed8" stroke-width="1.2" stroke-dasharray="5,3"/>';

    var statusText = 'Perubahan Capaian: ' + (diff >= 0 ? '+' : '') + formatNumberID(diff) + unit +
        '  |  Status Initial Goal: ' + (ses >= tgt ? 'TERCAPAI / MELAMPAUI TARGET' : 'BELUM MENCAPAI TARGET');
    svg += '<text x="375" y="222" text-anchor="middle" font-size="9" font-weight="bold" fill="' + (ses >= tgt ? '#065f46' : '#991b1b') + '">' + escapeHtml(statusText) + '</text>';

    svg += '</svg>';
    return '<div class="tqm-chart-wrap">' + svg + '</div>';
}

// ==========================================================================
// RENDERER DOKUMEN 1: ANALISIS MASALAH & IMPLEMENTASI PERBAIKAN TQM (v3.1)
// (Menyatu: Tab 1 Bab I–IV + Tab 2 Bab V–VIII + Prototype + Lampiran)
// ==========================================================================

function renderTqmCombinedPreview(container, idData) {
    var tqm = state.tqm;
    var app = tqm.approvals || {};
    var showImpl = (tqm.showImplSection !== false);
    var isTim = isTeamExecutionMode();
    var pimpTitle = idData.pimpinanJabatan || 'Kepala Puskesmas';
    var pageCount = 0;
    var frontEntries = [];
    var romanCounter = 1;

    var planCount = (tqm.plan5w2h || []).length;
    var implTotalBiaya = 0;
    ((tqm.implementasi && tqm.implementasi.rows) || []).forEach(function (r) { implTotalBiaya += (parseFloat(r.realisasiBiaya) || 0); });
    var sdcaCount = ((tqm.standarBaru && tqm.standarBaru.rows) || []).length;
    var evalBerhasil = (tqm.evaluasi && tqm.evaluasi.statusBerhasil !== false);
    var showPq = (tqm.pqcdsme && tqm.pqcdsme.show !== false);
    var showTlPlan = (tqm.timeline && tqm.timeline.showPlan !== false);
    var showTlReal = showImpl && (tqm.timeline && tqm.timeline.showRealisasi !== false);
    var showNgt = isTim && (tqm.ngt && tqm.ngt.enabled);
    var showProto = showImpl && (tqm.prototype && tqm.prototype.show !== false);
    var showMtg = isTim && (tqm.teamMeetings && tqm.teamMeetings.show !== false);

    // 1. COVER RESMI
    if (tqm.showCover) {
        var coverPenyusun = isTim && tqm.team && (tqm.team.namaTim || '').trim()
            ? (tqm.team.namaTim.trim() + (tqm.penyusun ? ' — ' + tqm.penyusun : ''))
            : tqm.penyusun;
        container.appendChild(buildCoverPage({
            docKind: showImpl ? 'LAPORAN ANALISIS & IMPLEMENTASI PERBAIKAN TQM' : 'DOKUMEN ANALISIS MASALAH BERBASIS TQM',
            judul: tqm.judul, subjudul: tqm.subjudul, penyusun: coverPenyusun
        }, idData));
        pageCount++;
    }

    // 2. LEMBAR PENGESAHAN
    if (tqm.showPengesahan) {
        var pLbl = toSmallRoman(romanCounter++);
        container.appendChild(buildPengesahanPage({
            docKind: 'Analisis Masalah dan Implementasi Perbaikan Berbasis TQM (PDCA–SDCA)',
            judul: tqm.judul, tanggal: tqm.tanggal,
            showDinkes: !!tqm.showTtdDinkes,
            totalInfo: planCount + ' Rencana 5W+2H | Realisasi Implementasi: ' + formatRupiah(implTotalBiaya) + (showImpl ? (' | ' + sdcaCount + ' Standar Baru SDCA') : ''),
            statement: 'Dokumen Analisis Masalah dan Implementasi Perbaikan Berbasis Total Quality Management (TQM) ini telah disusun, dilaksanakan, dievaluasi, dan disahkan sebagai bagian dari pengendalian mutu berkelanjutan di lingkungan ' + idData.puskesmas + '.'
        }, idData, pLbl));
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'LEMBAR PENGESAHAN', pageText: pLbl });
        pageCount++;
    }

    var tocStartRoman = romanCounter;
    if (tqm.showDaftarIsi) {
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'DAFTAR ISI', pageText: toSmallRoman(tocStartRoman) });
    }

    var blocks = [];
    var oMas   = normalizeOrientation(tqm.orientasi.masalah);
    var oUsg   = normalizeOrientation(tqm.orientasi.usg);
    var oTl    = normalizeOrientation(tqm.orientasi.timeline || 'landscape');
    var oAkar  = normalizeOrientation(tqm.orientasi.akar);
    var oNgt   = normalizeOrientation(tqm.orientasi.ngt || 'landscape');
    var oVer   = normalizeOrientation(tqm.orientasi.verifikasi);
    var oSol   = normalizeOrientation(tqm.orientasi.solusi);
    var o5w    = normalizeOrientation(tqm.orientasi.plan5w2h);
    var oImpl  = normalizeOrientation(tqm.orientasi.impl);
    var oMon   = normalizeOrientation(tqm.orientasi.monev);
    var oEval  = normalizeOrientation(tqm.orientasi.eval);
    var oSdca  = normalizeOrientation(tqm.orientasi.sdca);
    var oProto = normalizeOrientation(tqm.orientasi.prototype || 'landscape');
    var oMtg   = normalizeOrientation(tqm.orientasi.meetings || 'landscape');

    var usgMeta = getUsgRankedMeta(tqm.usg);
    var topProblemText = usgMeta.topIdx >= 0 ? tqm.usg.rows[usgMeta.topIdx].masalah : (tqm.akar.head || 'Masalah Prioritas Utama');
    var temaText = (tqm.perumusan.temaPerbaikan || '-').trim();
    var pelaksanaLabel = isTim
        ? ('Kinerja Tim — ' + ((tqm.team && tqm.team.namaTim) || 'Tim Perbaikan Mutu'))
        : ('Kinerja Sendiri — ' + idData.pjJabatan + ' (' + idData.pjNama + ')');

    if (tqm.showKop) {
        blocks.push({ anchorId: 'anchor-kop', orientation: 'portrait', keepWithNext: true, html: buildKopHtml(idData) });
    }
    if (tqm.showKop || !tqm.showCover) {
        blocks.push({
            anchorId: tqm.showKop ? '' : 'anchor-kop',
            orientation: 'portrait', keepWithNext: true,
            html: '<div class="ka-header-title-block">' +
                '<div class="ka-header-kind">ANALISIS MASALAH &amp; IMPLEMENTASI PERBAIKAN BERBASIS TQM</div>' +
                '<div class="ka-header-title">' + escapeHtml((tqm.judul || '').trim().toUpperCase()) + '</div>' +
                (tqm.subjudul ? '<div class="ka-header-sub">' + escapeHtml(tqm.subjudul) + '</div>' : '') +
            '</div>'
        });
        blocks.push({
            orientation: 'portrait', keepWithNext: !!tqm.showRingkasan,
            html: '<table class="ka-meta-strip"><tr>' +
                '<td style="width:55%;"><strong>Unit / Program:</strong> ' + escapeHtml(idData.klasterUtama) + '</td>' +
                '<td style="width:45%;"><strong>Tahun:</strong> ' + escapeHtml(idData.tahunAnggaran) + ' (Data Dasar ' + escapeHtml(idData.tahunData) + ')</td>' +
            '</tr><tr>' +
                '<td><strong>Pelaksana:</strong> ' + escapeHtml(pelaksanaLabel) + '</td>' +
                '<td><strong>Tanggal:</strong> ' + escapeHtml(formatTanggalIndo(tqm.tanggal)) + '</td>' +
            '</tr></table>'
        });
    }

    // RINGKASAN EKSEKUTIF SIKLUS PDCA -> SDCA
    if (tqm.showRingkasan) {
        var ig = tqm.initialGoal || {};
        var eg = (tqm.evaluasi && tqm.evaluasi.initialGoal) || {};
        var sumRows = [
            { cells: [{ text: '1. Bentuk Pelaksana', className: 'ka-sum-aspect' }, { text: pelaksanaLabel }] },
            { cells: [{ text: '2. Masalah Prioritas (#1)', className: 'ka-sum-aspect' }, { text: topProblemText }] },
            { cells: [{ text: '3. Tema & Judul Perbaikan', className: 'ka-sum-aspect' }, { text: temaText + '\nJudul: ' + (tqm.perumusan.judulPerbaikan || '-') }] },
            { cells: [{ text: '4. Akar Terbukti Dominan', className: 'ka-sum-aspect' }, { text: tqm.verifikasi.kesimpulan || '-' }] },
            { cells: [{ text: '5. Initial Goal (SMART)', className: 'ka-sum-aspect' }, { text: (ig.smartNarasi || '-') + ' (' + formatNumberID(ig.baselineNum) + (ig.unit || '%') + ' → ' + formatNumberID(ig.targetNum) + (ig.unit || '%') + ')' }] }
        ];
        if (showImpl) {
            sumRows.push({ cells: [{ text: '6. Hasil Evaluasi Akhir', className: 'ka-sum-aspect' }, { text: (evalBerhasil ? 'BERHASIL — ' : 'BELUM TERATASI — ') + 'Capaian: ' + formatNumberID(eg.sebelum) + (eg.satuan || '%') + ' → ' + formatNumberID(eg.sesudah) + (eg.satuan || '%') + ' (Target: ' + formatNumberID(eg.target) + (eg.satuan || '%') + '). Realisasi Biaya: ' + formatRupiah(implTotalBiaya) }] });
            sumRows.push({ cells: [{ text: '7. Standar Baru (SDCA)', className: 'ka-sum-aspect' }, { text: evalBerhasil ? (sdcaCount + ' Dokumen Regulasi (SK/SOP Baru & Revisi SOP) telah ditetapkan untuk 100% rencana yang berhasil.') : 'Menunggu penyelesaian siklus perbaikan ulang sebelum penetapan SDCA.' }] });
        }
        blocks.push({ anchorId: 'tqm-ringkasan', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-exec-header">RINGKASAN EKSEKUTIF SIKLUS TQM (PDCA – SDCA)</div>' });
        blocks.push({ isTable: true, orientation: 'portrait', tableClass: 'ka-summary-table', cols: ['Aspek Siklus TQM', 'Ringkasan Hasil Analisis & Keputusan'], rows: sumRows });
    }

    // BAB I. PENDAHULUAN (+ SUSUNAN TIM PERBAIKAN BILA MODE TIM AKTIF)
    blocks.push({ anchorId: 'tqm-bab1', orientation: 'portrait', pageBreakBefore: !!tqm.showRingkasan || !!tqm.babNewPage, keepWithNext: true, html: '<div class="ka-sec-header is-bab-style">BAB I<br>PENDAHULUAN</div>' });
    var bab1Subs = [
        { id: 'tqm-b1a', title: 'A. Latar Belakang', text: tqm.pendahuluan.latarBelakang },
        { id: 'tqm-b1b', title: 'B. Tujuan Umum dan Tujuan Khusus', text: tqm.pendahuluan.tujuan },
        { id: 'tqm-b1c', title: 'C. Visi, Misi, Tata Nilai dan Dasar Hukum', text: tqm.pendahuluan.visiRegulasi },
        { id: 'tqm-b1d', title: 'D. Gambaran Umum Wilayah Kerja', text: tqm.pendahuluan.profilSingkat }
    ];
    for (var b1 = 0; b1 < bab1Subs.length; b1++) {
        blocks.push({ anchorId: bab1Subs[b1].id, orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sub-header">' + bab1Subs[b1].title + '</div>' });
        var pBlks = parseRichTextToBlocks(bab1Subs[b1].text, true, 'portrait');
        for (var pb = 0; pb < pBlks.length; pb++) blocks.push(pBlks[pb]);
    }

    if (isTim) {
        var teamMembers = (tqm.team && Array.isArray(tqm.team.members)) ? tqm.team.members : [];
        blocks.push({ anchorId: 'tqm-team-profile', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sub-header">E. Susunan Tim Perbaikan (' + escapeHtml((tqm.team && tqm.team.namaTim) || 'Tim Perbaikan Mutu') + ')</div>' });
        blocks.push({
            isTable: true, orientation: 'portrait',
            tableTitle: 'Tabel 1.1 Susunan Anggota Tim Perbaikan dan Perannya',
            cols: ['No', 'Nama Anggota Tim', 'Jabatan / Peran dalam Tim', 'Partisipasi Voting NGT'],
            rows: teamMembers.length > 0
                ? teamMembers.map(function (m, idx) {
                    return {
                        cells: [
                            { text: String(idx + 1), className: 'center-cell' },
                            { text: m.nama || '-' },
                            { text: m.jabatan || 'Anggota' },
                            { text: m.ikutVoting !== false ? 'Ikut Voting' : 'Tidak Ikut Voting', className: 'center-cell' }
                        ]
                    };
                })
                : [{ cells: [{ text: 'Belum ada anggota tim ditambahkan.', colSpan: 4, className: 'center-cell' }] }]
        });
    }

    // BAB II. ANALISIS MASALAH DAN PENETAPAN PRIORITAS
    blocks.push({ anchorId: 'tqm-bab2', orientation: oMas, pageBreakBefore: !!tqm.babNewPage, keepWithNext: true, html: '<div class="ka-sec-header is-bab-style">BAB II<br>ANALISIS MASALAH DAN PENETAPAN PRIORITAS</div>' });
    blocks.push({ anchorId: 'tqm-b2a', orientation: oMas, keepWithNext: true, html: '<div class="ka-sub-header">A. Daftar Masalah Potensial Multi-Sumber</div>' });
    blocks.push({
        isTable: true, orientation: oMas, tableClass: 'dense-table',
        tableTitle: 'Tabel 2.1 Daftar Masalah Potensial Tahun ' + idData.tahunData,
        cols: ['No', 'Sumber Data / Masukan', 'Klaster / Unit', 'Uraian Masalah Potensial', 'Target', 'Capaian', 'Gap', 'Tindak Lanjut'],
        rows: (tqm.potensial || []).map(function (p, idx) {
            return {
                anchorId: 'tqm-pot-' + idx,
                cells: [
                    { text: String(idx + 1), className: 'center-cell' }, { text: p.sumber || '-' }, { text: p.klaster || '-' },
                    { text: p.uraian || '-' }, { text: p.target || '-', className: 'center-cell' }, { text: p.capaian || '-', className: 'center-cell' },
                    { text: p.gap || '-', className: 'center-cell' }, { text: p.masukIdentifikasi ? 'Masuk Identifikasi' : 'Dipantau Rutin', className: 'center-cell' }
                ]
            };
        })
    });

    blocks.push({ anchorId: 'tqm-b2b', orientation: oMas, keepWithNext: true, html: '<div class="ka-sub-header">B. Identifikasi Masalah (Kesenjangan Kinerja dan Dampak)</div>' });
    blocks.push({
        isTable: true, orientation: oMas, tableClass: 'dense-table',
        tableTitle: 'Tabel 2.2 Matriks Identifikasi Masalah Terpilih Tahun ' + idData.tahunData,
        cols: ['No', 'Sumber', 'Klaster / Unit', 'Pernyataan Masalah Teridentifikasi', 'Target', 'Capaian', 'Gap', 'Dampak Jika Tidak Ditangani'],
        rows: (tqm.identifikasi || []).map(function (im, idx) {
            return {
                anchorId: 'tqm-ident-' + idx,
                cells: [
                    { text: String(idx + 1), className: 'center-cell' }, { text: im.sumber || '-' }, { text: im.klaster || '-' },
                    { text: im.masalah || '-' }, { text: im.target || '-', className: 'center-cell' }, { text: im.capaian || '-', className: 'center-cell' },
                    { text: im.gap || '-', className: 'center-cell' }, { text: im.dampak || '-' }
                ]
            };
        })
    });

    var isUsgf = (tqm.usg.method === 'usgf');
    blocks.push({ anchorId: 'tqm-b2c', orientation: oUsg, keepWithNext: true, html: '<div class="ka-sub-header">C. Penetapan Prioritas Masalah (Metode ' + (isUsgf ? 'USGF' : 'USG') + ' — ' + (tqm.usg.formula === 'mul' ? 'Perkalian' : 'Penjumlahan') + ')</div>' });
    var usgCols = isUsgf
        ? ['No', 'Klaster / Unit', 'Uraian Masalah', 'U', 'S', 'G', 'F', 'Skor', 'Rank', 'Justifikasi Skoring']
        : ['No', 'Klaster / Unit', 'Uraian Masalah', 'U', 'S', 'G', 'Skor', 'Rank', 'Justifikasi Skoring'];
    blocks.push({
        isTable: true, orientation: oUsg, tableClass: 'dense-table',
        tableTitle: 'Tabel 2.3 Matriks Penetapan Prioritas Masalah Metode ' + (isUsgf ? 'USGF' : 'USG'),
        cols: usgCols,
        rows: (tqm.usg.rows || []).map(function (r, idx) {
            var rk = usgMeta.rankByIdx[idx];
            var cells = [
                { text: String(idx + 1), className: 'center-cell' }, { text: r.klaster || '-' }, { text: r.masalah || '-' },
                { text: String(clampScore(r.u)), className: 'center-cell' }, { text: String(clampScore(r.s)), className: 'center-cell' },
                { text: String(clampScore(r.g)), className: 'center-cell' }
            ];
            if (isUsgf) cells.push({ text: String(clampScore(r.f)), className: 'center-cell' });
            cells.push({ text: String(usgMeta.scoreByIdx[idx]), className: 'center-cell' });
            cells.push({ text: 'Rank #' + rk, className: 'center-cell' });
            cells.push({ text: r.keterangan || '-' });
            return { anchorId: 'tqm-usg-' + idx, rowClass: rk === 1 ? 'rank-1-row' : '', cells: cells };
        })
    });

    // BAB III. PENETAPAN TEMA, PQCDSME, TIME LINE RENCANA, AKAR PENYEBAB, NGT & VERIFIKASI
    blocks.push({ anchorId: 'tqm-bab3', orientation: 'portrait', pageBreakBefore: !!tqm.babNewPage, keepWithNext: true, html: '<div class="ka-sec-header is-bab-style">BAB III<br>PENETAPAN TEMA, ANALISIS AKAR PENYEBAB DAN VERIFIKASI</div>' });
    blocks.push({ anchorId: 'tqm-b3a', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sub-header">A. Perumusan Masalah Prioritas (#1), Tema dan Judul Perbaikan</div>' });
    blocks.push({
        orientation: 'portrait', keepWithNext: false,
        html: '<div class="tqm-highlight-box">' +
            '<div class="tqm-highlight-title">1. Rumusan Masalah Prioritas (4W + 1H)</div>' +
            '<div class="tqm-highlight-body">' + escapeHtml(tqm.perumusan.rumusanMasalah || '-') + '</div>' +
            '<div class="tqm-highlight-title" style="margin-top:2.5mm;">2. Penetapan Tema dan Judul Proyek Perbaikan</div>' +
            '<div class="tqm-highlight-body"><strong>Tema Perbaikan:</strong> ' + escapeHtml(temaText) + '\n<strong>Judul Perbaikan:</strong> ' + escapeHtml(tqm.perumusan.judulPerbaikan || '-') + '</div>' +
        '</div>'
    });

    // FITUR 7: ANALISIS UNSUR PQCDSME PADA PEMILIHAN TEMA
    var b3NextCharCode = 66; // 'B'
    if (showPq) {
        var pqLetter = String.fromCharCode(b3NextCharCode++);
        blocks.push({ anchorId: 'tqm-pqcdsme', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sub-header">' + pqLetter + '. Analisis Unsur PQCDSME dalam Pemilihan Tema</div>' });
        if ((tqm.pqcdsme.ringkasan || '').trim()) {
            blocks.push({ orientation: 'portrait', keepWithNext: true, html: '<p class="doc-para doc-para-indent">' + escapeHtml(tqm.pqcdsme.ringkasan) + '</p>' });
        }
        var pqItems = (tqm.pqcdsme.items || []);
        blocks.push({
            isTable: true, orientation: 'portrait', tableClass: 'dense-table',
            tableTitle: 'Tabel 3.1 Keterkaitan Tema Perbaikan terhadap 7 Unsur PQCDSME',
            cols: ['Kode', 'Unsur PQCDSME', 'Tingkat Relevansi', 'Kondisi Saat Ini', 'Target Kontribusi Tema Perbaikan'],
            rows: PQCDSME_DEFS.map(function (def, idx) {
                var it = pqItems.find(function (x) { return String(x.kode || '').toUpperCase() === def.kode; }) || pqItems[idx] || {};
                var isUtama = (it.relevansi === 'Fokus Utama');
                return {
                    rowClass: isUtama ? 'pq-utama-row' : '',
                    cells: [
                        { text: def.kode, className: 'center-cell', style: 'font-weight:bold;' },
                        { text: def.nama },
                        { text: it.relevansi || 'Terkait Langsung', className: 'center-cell' },
                        { text: it.kondisiSaatIni || '-' },
                        { text: it.targetKontribusi || '-' }
                    ]
                };
            })
        });
    }

    // FITUR 2: TABEL BERWARNA TIME LINE RENCANA PENYELESAIAN PERBAIKAN (BAB I - VIII) DI ATAS PERSETUJUAN TEMA
    var tlPlanLetter = '';
    if (showTlPlan && typeof buildTimelineDocBlocks === 'function') {
        tlPlanLetter = String.fromCharCode(b3NextCharCode++);
        blocks.push({ anchorId: 'tqm-timeline-plan', orientation: oTl, keepWithNext: true, html: '<div class="ka-sub-header">' + tlPlanLetter + '. Time Line Rencana Waktu Penyelesaian Perbaikan (Bab I s.d. Bab VIII)</div>' });
        var tlPlanBlocks = buildTimelineDocBlocks(
            tqm.timeline, 'plan', oTl,
            'Tabel Time Line Rencana Penyelesaian Perbaikan (Bab I s.d. Bab VIII) Tahun ' + idData.tahunAnggaran,
            ''
        );
        for (var tpi = 0; tpi < tlPlanBlocks.length; tpi++) blocks.push(tlPlanBlocks[tpi]);
    }

    // CHECKPOINT 1: LEMBAR PERSETUJUAN MANAJEMEN — TEMA PERBAIKAN (JABATAN PIMPINAN DINAMIS)
    if (app.tema !== false) {
        var temaAppOrient = showTlPlan ? oTl : 'portrait';
        blocks.push({
            anchorId: 'tqm-app-tema', orientation: temaAppOrient, keepWithNext: false,
            html: buildMgmtApprovalBoxHtml(
                'PENETAPAN TEMA PERBAIKAN & TIME LINE RENCANA',
                'Berdasarkan hasil analisis identifikasi dan penetapan prioritas masalah (Peringkat #1 ' + (isUsgf ? 'USGF' : 'USG') + ': ' + topProblemText + ')' +
                (showPq ? ', kajian unsur PQCDSME' : '') +
                (showTlPlan ? ', serta Time Line rencana penyelesaian Bab I s.d. Bab VIII' : '') +
                ', manajemen telah menelaah dan menyetujui tema perbaikan yang akan ditindaklanjuti.',
                pimpTitle + ' setuju Tema yang diambil adalah ' + temaText + '.',
                idData, tqm.tanggal
            )
        });
    }

    // ANALISIS AKAR PENYEBAB (1 METODE + 5 WHYS)
    var akarLetter = String.fromCharCode(b3NextCharCode++);
    var akarMethod = tqm.akar.method || 'fishbone';
    var akarMethodLabel = akarMethod === 'tree'
        ? 'Pohon Masalah (Problem Tree) Menyatu 5 Whys'
        : (akarMethod === 'rca' ? 'Root Cause Analysis (RCA) Menyatu 5 Whys' : 'Diagram Fishbone (Ishikawa 5M + 1E) Menyatu 5 Whys');

    blocks.push({ anchorId: 'tqm-b3b', orientation: oAkar, keepWithNext: true, html: '<div class="ka-sub-header">' + akarLetter + '. Analisis Akar Penyebab Masalah (' + akarMethodLabel + ')</div>' });
    blocks.push({ orientation: oAkar, keepWithNext: true, html: '<div class="doc-table-caption">Gambar 3.1 Visualisasi ' + akarMethodLabel + '</div>' });
    blocks.push({
        orientation: oAkar, keepWithNext: false,
        html: akarMethod === 'fishbone' ? buildFishbone5WhySvgHtml(tqm.akar.head, tqm.akar.branches) : buildTreeOrRcaDiagramHtml(tqm.akar)
    });

    blocks.push({
        isTable: true, orientation: oAkar, tableClass: 'dense-table',
        tableTitle: 'Tabel Pendalaman 5 Whys pada ' + akarMethodLabel,
        cols: ['Kode', akarMethod === 'fishbone' ? 'Kategori 5M+1E' : 'Faktor / Cabang', 'Why 1 (Duri Besar)', 'Why 2', 'Why 3', 'Why 4', 'Why 5', 'Duri Terkecil (Diduga Dominan)'],
        rows: (tqm.akar.branches || []).map(function (br, idx) {
            var deep = getBranchDeepestWhy(br);
            return {
                anchorId: 'tqm-akar-' + idx,
                cells: [
                    { text: br.kode || ('A' + (idx + 1)), className: 'center-cell', style: 'font-weight:bold;' },
                    { text: akarMethod === 'fishbone' ? (br.kategori || '-') : (br.faktor || br.kategori || '-') },
                    { text: br.w1 || '-' }, { text: br.w2 || '-' }, { text: br.w3 || '-' }, { text: br.w4 || '-' }, { text: br.w5 || '-' },
                    { text: '[W' + (deep.level || 1) + '] ' + (deep.text || '-'), style: 'font-weight:bold; background:#f3f4f6;' }
                ]
            };
        })
    });

    // FITUR 9: PENYARINGAN VOTING NGT TIM (HANYA JIKA MODE TIM & NGT AKTIF)
    var ngtLetter = '';
    if (showNgt) {
        ngtLetter = String.fromCharCode(b3NextCharCode++);
        var ngtMeta = computeNgtRanking(tqm.ngt, tqm.team);
        var ngtRows = (tqm.ngt && tqm.ngt.rows) ? tqm.ngt.rows : [];
        var ngtRuleDesc = tqm.ngt.pickMode === 'custom'
            ? ('Kesepakatan Tim: memilih ' + ngtMeta.pickCount + ' dari ' + ngtRows.length + ' kandidat penyebab diduga dominan')
            : ('Aturan NGT 1/2 N: memilih ' + ngtMeta.pickCount + ' dari ' + ngtRows.length + ' kandidat teratas');

        blocks.push({ anchorId: 'tqm-ngt', orientation: oNgt, keepWithNext: true, html: '<div class="ka-sub-header">' + ngtLetter + '. Penyaringan Akar Penyebab Diduga Dominan dengan Nominal Group Technique (NGT)</div>' });
        blocks.push({
            orientation: oNgt, keepWithNext: true,
            html: '<p class="doc-para">Voting NGT diikuti oleh <strong>' + ngtMeta.voters.length + ' anggota tim</strong> dengan kriteria penetapan <strong>' + escapeHtml(ngtRuleDesc) + '</strong>.</p>'
        });

        var ngtCols = ['Kode', 'Faktor', 'Penyebab Diduga Dominan (Duri Terkecil)']
            .concat(ngtMeta.voters.map(function (v) { return v.nama || 'Anggota'; }))
            .concat(['Total Skor', 'Peringkat', 'Keputusan NGT']);

        blocks.push({
            isTable: true, orientation: oNgt, tableClass: 'dense-table',
            tableTitle: 'Tabel Hasil Voting Nominal Group Technique (NGT) Anggota Tim Perbaikan',
            cols: ngtCols,
            rows: ngtRows.map(function (r, idx) {
                var isWin = !!ngtMeta.selectedByIdx[idx];
                var cells = [
                    { text: r.kode || '-', className: 'center-cell', style: 'font-weight:bold;' },
                    { text: r.kategori || '-' },
                    { text: r.penyebab || '-' }
                ];
                for (var v = 0; v < ngtMeta.voters.length; v++) {
                    var mid = ngtMeta.voters[v].id;
                    cells.push({ text: String((r.scores && r.scores[mid] !== undefined) ? r.scores[mid] : 0), className: 'center-cell' });
                }
                cells.push({ text: String(ngtMeta.totalByIdx[idx] || 0), className: 'center-cell', style: 'font-weight:bold;' });
                cells.push({ text: '#' + (ngtMeta.rankByIdx[idx] || '-'), className: 'center-cell' });
                cells.push({ text: isWin ? 'TERPILIH (LANJUT VERIFIKASI)' : 'Tidak Terpilih', className: 'center-cell' });
                return { rowClass: isWin ? 'ngt-winner-row' : '', cells: cells };
            })
        });

        if ((tqm.ngt.catatan || '').trim()) {
            blocks.push({
                orientation: oNgt, keepWithNext: false,
                html: '<div class="tqm-highlight-box"><div class="tqm-highlight-title">Catatan Kesepakatan Voting NGT</div><div class="tqm-highlight-body">' + escapeHtml(tqm.ngt.catatan) + '</div></div>'
            });
        }
    }

    // VERIFIKASI AKAR DOMINAN + PIE CHART PROPORSI 100% + CHECKPOINT 2
    var verifLetter = String.fromCharCode(b3NextCharCode++);
    var vf = tqm.verifikasi;
    var vfTitle = !vf.needTest
        ? 'Penetapan Langsung Akar Penyebab Dominan & Proporsi Kontribusi'
        : (vf.method === 'korelasi' ? 'Verifikasi Uji Korelasi Akar Penyebab Dominan & Proporsi Kontribusi' : 'Verifikasi Uji Fakta Lapangan Akar Penyebab Dominan & Proporsi Kontribusi');

    blocks.push({ anchorId: 'tqm-b3c', orientation: oVer, keepWithNext: true, html: '<div class="ka-sub-header">' + verifLetter + '. ' + vfTitle + '</div>' });
    var pd = getDominanProporsiData(vf.rows);
    var pctById = {};
    pd.slices.forEach(function (s) { pctById[s.id] = s.pct; });

    if (vf.needTest) {
        var isKor = (vf.method === 'korelasi');
        blocks.push({
            isTable: true, orientation: oVer, tableClass: 'dense-table',
            tableTitle: 'Tabel Ringkasan ' + (isKor ? 'Uji Korelasi' : 'Uji Fakta Lapangan') + ' & Proporsi Akar Penyebab Terbukti Dominan',
            cols: ['Kode', 'Faktor', 'Penyebab Diduga Dominan (Duri Terkecil)', isKor ? 'Hasil Korelasi' : 'Hasil Cek Fakta', 'Fakta Lapangan / Besaran Gap', 'Status Penetapan', 'Proporsi (%)'],
            rows: (vf.rows || []).map(function (r, idx) {
                return {
                    anchorId: 'tqm-verif-' + idx,
                    rowClass: r.terbuktiDominan ? 'rank-1-row' : '',
                    cells: [
                        { text: r.kode || String(idx + 1), className: 'center-cell' }, { text: r.kategori || '-' },
                        { text: r.penyebabDiduga || '-' }, { text: r.kesimpulan || '-', className: 'center-cell' },
                        { text: r.faktaGap || '-' },
                        { text: r.terbuktiDominan ? 'TERBUKTI DOMINAN' : 'Bukan Dominan', className: 'center-cell' },
                        { text: r.terbuktiDominan ? (formatNumberID(pctById[r.id] || 0) + '%') : '-', className: 'center-cell' }
                    ]
                };
            })
        });
    } else {
        blocks.push({
            isTable: true, orientation: oVer, tableClass: 'dense-table',
            tableTitle: 'Tabel Penetapan Akar Penyebab Dominan & Proporsi Kontribusi (Tanpa Uji Tambahan)',
            cols: ['Kode', 'Faktor', 'Penyebab Diduga Dominan (Duri Terkecil)', 'Status Penetapan', 'Proporsi (%)'],
            rows: (vf.rows || []).map(function (r, idx) {
                return {
                    anchorId: 'tqm-verif-' + idx,
                    rowClass: r.terbuktiDominan ? 'rank-1-row' : '',
                    cells: [
                        { text: r.kode || String(idx + 1), className: 'center-cell' }, { text: r.kategori || '-' },
                        { text: r.penyebabDiduga || '-' },
                        { text: r.terbuktiDominan ? 'DITETAPKAN DOMINAN' : 'Tidak Dipilih', className: 'center-cell' },
                        { text: r.terbuktiDominan ? (formatNumberID(pctById[r.id] || 0) + '%') : '-', className: 'center-cell' }
                    ]
                };
            })
        });
    }

    blocks.push({ anchorId: 'tqm-pie-akar', orientation: oVer, keepWithNext: true, html: '<div class="doc-table-caption">Gambar 3.2 Pie Chart Proporsi Akar Penyebab Terbukti Dominan (Total = 100%)</div>' });
    blocks.push({ orientation: oVer, keepWithNext: false, html: buildDominanPieChartSvgHtml(vf.rows) });

    blocks.push({
        orientation: oVer, keepWithNext: false,
        html: '<div class="tqm-highlight-box"><div class="tqm-highlight-title">Kesimpulan Akar Penyebab Terbukti Dominan</div><div class="tqm-highlight-body">' + escapeHtml(vf.kesimpulan || '-') + '</div></div>'
    });

    // CHECKPOINT 2: LEMBAR PERSETUJUAN MANAJEMEN — AKAR PENYEBAB DOMINAN
    if (app.akar !== false) {
        var domCodes = pd.slices.map(function (s) { return s.kode + ' (' + formatNumberID(s.pct) + '%)'; }).join(', ') || '-';
        blocks.push({
            anchorId: 'tqm-app-akar', orientation: oVer, keepWithNext: false,
            html: buildMgmtApprovalBoxHtml(
                'PENETAPAN AKAR PENYEBAB TERBUKTI DOMINAN',
                'Manajemen telah meninjau hasil penelusuran 5 Whys' + (showNgt ? ', hasil voting NGT tim' : '') + ', verifikasi lapangan/korelasi, serta proporsi kontribusi (Pie Chart 100%) dan menyetujui penetapan akar penyebab dominan yang akan diintervensi.',
                pimpTitle + ' menyetujui penetapan ' + pd.slices.length + ' Akar Penyebab Terbukti Dominan: ' + domCodes + ' sebagai fokus penyusunan solusi dan rencana perbaikan.',
                idData, tqm.tanggal
            )
        });
    }

    // BAB IV. PEMILIHAN SOLUSI (CARL), PERENCANAAN 5W+2H & PENETAPAN INITIAL GOAL
    blocks.push({ anchorId: 'tqm-bab4', orientation: oSol, pageBreakBefore: !!tqm.babNewPage, keepWithNext: true, html: '<div class="ka-sec-header is-bab-style">BAB IV<br>PEMILIHAN SOLUSI, PERENCANAAN 5W+2H DAN PENETAPAN INITIAL GOAL</div>' });

    blocks.push({ anchorId: 'tqm-b4a', orientation: oSol, keepWithNext: true, html: '<div class="ka-sub-header">A. Evaluasi Alternatif Solusi (&ge;2 Pilihan/Akar Dominan — Matriks CARL)</div>' });
    var carlMeta = getCarlRankedMeta(tqm.solusi);
    blocks.push({
        isTable: true, orientation: oSol, tableClass: 'dense-table',
        tableTitle: 'Tabel 4.1 Matriks Seleksi Alternatif Solusi Metode CARL untuk Masing-Masing Akar Penyebab Dominan',
        cols: ['No', 'Kode & Akar Terbukti Dominan', 'Alternatif Solusi', 'C', 'A', 'R', 'L', 'Skor', 'Rank', 'Keputusan', 'Alasan Penetapan'],
        rows: (tqm.solusi || []).map(function (s, idx) {
            return {
                anchorId: 'tqm-sol-' + idx,
                rowClass: s.terpilih ? 'rank-1-row' : '',
                cells: [
                    { text: String(idx + 1), className: 'center-cell' },
                    { text: (s.kodeAkar ? '[' + s.kodeAkar + '] ' : '') + (s.akarRef || '-') },
                    { text: s.alternatif || '-' },
                    { text: String(clampScore(s.c)), className: 'center-cell' }, { text: String(clampScore(s.a)), className: 'center-cell' },
                    { text: String(clampScore(s.r)), className: 'center-cell' }, { text: String(clampScore(s.l)), className: 'center-cell' },
                    { text: String(carlMeta.scoreByIdx[idx]), className: 'center-cell' }, { text: '#' + carlMeta.rankByIdx[idx], className: 'center-cell' },
                    { text: s.terpilih ? 'TERPILIH' : 'Pembanding', className: 'center-cell' }, { text: s.alasan || '-' }
                ]
            };
        })
    });

    blocks.push({ anchorId: 'tqm-b4b', orientation: o5w, keepWithNext: true, html: '<div class="ka-sub-header">B. Perencanaan Perbaikan 5W + 2H dan Penetapan Intermediate Target</div>' });
    blocks.push({
        isTable: true, orientation: o5w, tableClass: 'dense-table',
        tableTitle: 'Tabel 4.2 Matriks Perencanaan Perbaikan 5W + 2H (What = Duri Terkecil, Why = Duri Terbesar, How Much + Intermediate Target)',
        cols: ['No', 'Kode', 'What (Perbaikan Duri Terkecil)', 'Why (Duri Terbesar / Pangkal)', 'Who', 'When', 'Where', 'How (Metode)', 'How Much (Biaya & Intermediate Target)', 'Jalur'],
        rows: (tqm.plan5w2h || []).map(function (p, idx) {
            var hmText = 'Biaya: ' + (p.howMuch || formatRupiah(p.estimasiBiaya || 0)) +
                '\nIntermediate Target: ' + (p.intermediateTarget || '-') +
                ' (' + formatNumberID(p.interSebelum) + (p.interSatuan || '%') + ' → ' + formatNumberID(p.interTarget) + (p.interSatuan || '%') + ')';
            return {
                anchorId: 'tqm-5w2h-' + idx,
                cells: [
                    { text: String(idx + 1), className: 'center-cell' },
                    { text: p.kodeAkar || '-', className: 'center-cell', style: 'font-weight:bold;' },
                    { text: p.what || '-' },
                    { text: p.why || '-' },
                    { text: p.who || '-' },
                    { text: p.when || '-' },
                    { text: p.where || '-' },
                    { text: p.how || '-' },
                    { text: hmText },
                    { text: p.jalurEksekusi || '-', className: 'center-cell' }
                ]
            };
        })
    });

    var igObj = tqm.initialGoal || { smart: {} };
    blocks.push({ anchorId: 'tqm-b4c', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sub-header">C. Penetapan Initial Goal (Prinsip SMART) dan Komparasi Target Capaian</div>' });
    blocks.push({
        isTable: true, orientation: 'portrait', tableClass: 'ka-summary-table',
        tableTitle: 'Tabel 4.3 Penetapan Initial Goal Berdasarkan Prinsip SMART',
        cols: ['Kriteria SMART', 'Uraian Target Initial Goal'],
        rows: [
            { cells: [{ text: 'S — Specific (Spesifik)', className: 'ka-sum-aspect' }, { text: (igObj.smart && igObj.smart.s) || '-' }] },
            { cells: [{ text: 'M — Measurable (Terukur)', className: 'ka-sum-aspect' }, { text: (igObj.smart && igObj.smart.m) || '-' }] },
            { cells: [{ text: 'A — Achievable (Dapat Dicapai)', className: 'ka-sum-aspect' }, { text: (igObj.smart && igObj.smart.a) || '-' }] },
            { cells: [{ text: 'R — Relevant (Relevan)', className: 'ka-sum-aspect' }, { text: (igObj.smart && igObj.smart.r) || '-' }] },
            { cells: [{ text: 'T — Time-bound (Batas Waktu)', className: 'ka-sum-aspect' }, { text: (igObj.smart && igObj.smart.t) || '-' }] },
            { rowClass: 'rank-1-row', cells: [{ text: 'Initial Goal (Ringkas)', className: 'ka-sum-aspect' }, { text: igObj.smartNarasi || '-' }] }
        ]
    });

    blocks.push({ orientation: 'portrait', keepWithNext: true, html: '<div class="doc-table-caption">Gambar 4.1 Bar Chart Komparasi Capaian Masalah Utama Saat Ini vs Rencana Target Initial Goal</div>' });
    blocks.push({ orientation: 'portrait', keepWithNext: false, html: buildInitialGoalBarChartSvgHtml(igObj) });

    // CHECKPOINT 3: LEMBAR PERSETUJUAN MANAJEMEN — PENYUSUNAN PERENCANAAN
    if (app.planning !== false) {
        blocks.push({
            anchorId: 'tqm-app-plan', orientation: 'portrait', keepWithNext: false,
            html: buildMgmtApprovalBoxHtml(
                'PENYUSUNAN PERENCANAAN PERBAIKAN (5W+2H & INITIAL GOAL)',
                'Manajemen telah meninjau seluruh alternatif solusi terpilih (CARL), matriks rencana perbaikan 5W+2H beserta Intermediate Target masing-masing akar penyebab, serta penetapan Initial Goal (' + formatNumberID(igObj.baselineNum) + (igObj.unit || '%') + ' → ' + formatNumberID(igObj.targetNum) + (igObj.unit || '%') + ').',
                pimpTitle + ' menyetujui Rencana Perbaikan 5W+2H dan Penetapan Initial Goal untuk segera diimplementasikan (dan diusulkan ke RUK untuk kegiatan beranggaran tahun berikutnya).',
                idData, tqm.tanggal
            )
        });
    }

    // ======================================================================
    // BAGIAN IMPLEMENTASI PERBAIKAN TQM (BAB V – VIII: TANPA LABEL "TAHAP X")
    // ======================================================================
    if (showImpl) {
        // BAB V. IMPLEMENTASI PERBAIKAN (FITUR 5: TANPA LABEL "TAHAP 1:")
        var imp = tqm.implementasi || { rows: [] };
        blocks.push({ anchorId: 'impl-bab5', orientation: oImpl, pageBreakBefore: !!tqm.babNewPage || true, keepWithNext: true, html: '<div class="ka-sec-header is-bab-style">BAB V<br>IMPLEMENTASI PERBAIKAN</div>' });
        var impIntro = parseRichTextToBlocks(imp.ringkasan, true, oImpl);
        for (var ii = 0; ii < impIntro.length; ii++) blocks.push(impIntro[ii]);

        var impRows = (imp.rows || []).map(function (r, idx) {
            return {
                anchorId: 'impl-row-' + idx,
                cells: [
                    { text: String(idx + 1), className: 'center-cell' },
                    { text: (r.kodeAkar ? '[' + r.kodeAkar + ']\n' : '') + (r.what || '-') },
                    { text: r.why || '-' },
                    { text: (r.when || '-') + '\nLokasi: ' + (r.where || '-') },
                    { text: (r.who || '-') + '\nFrek: ' + (r.frekuensi || '-') },
                    { text: r.how || '-' },
                    { text: formatRupiah(r.realisasiBiaya || 0) + '\n(' + (r.sumberDana || '-') + ')', className: 'num-cell' },
                    { text: (r.hasilPelaksanaan || '-') + '\nCapaian: ' + formatNumberID(r.capaianAngka) + (r.capaianSatuan || '%') + (r.capaianUraian ? ' (' + r.capaianUraian + ')' : '') }
                ]
            };
        });
        impRows.push({
            rowClass: 'total-row',
            cells: [
                { text: 'TOTAL REALISASI BIAYA IMPLEMENTASI PERBAIKAN', colSpan: 6, style: 'text-align:right;' },
                { text: formatRupiah(implTotalBiaya), className: 'num-cell' },
                { text: 'Terbilang: ' + terbilangAngka(implTotalBiaya) + ' Rupiah' }
            ]
        });

        blocks.push({
            isTable: true, orientation: oImpl, tableClass: 'dense-table',
            tableTitle: 'Tabel 5.1 Laporan Pelaksanaan Implementasi Perbaikan (What, Why, When, Where, Who, How, Frekuensi, Biaya & Capaian)',
            cols: ['No', 'Kode & Apa yang Dilakukan (What)', 'Mengapa (Why)', 'Kapan & Dimana', 'Oleh Siapa & Berapa Kali', 'Bagaimana Dilakukan (How)', 'Realisasi Biaya', 'Hasil & Capaian Nyata'],
            rows: impRows
        });

        // BAB VI. MONITORING TERHADAP IMPLEMENTASI (TANPA LABEL "TAHAP 2:")
        var mon = tqm.monitoring || { checklist: [], chartPoints: [] };
        blocks.push({ anchorId: 'impl-bab6', orientation: oMon, pageBreakBefore: !!tqm.babNewPage, keepWithNext: true, html: '<div class="ka-sec-header is-bab-style">BAB VI<br>MONITORING TERHADAP IMPLEMENTASI</div>' });
        blocks.push({ anchorId: 'impl-b6a', orientation: oMon, keepWithNext: true, html: '<div class="ka-sub-header">A. Checklist dan Tabel Monitoring Ketepatan Pelaksanaan</div>' });

        function fmtChk(ok, note) {
            return (ok ? '[v] Tepat' : '[x] Tidak Tepat') + (note ? ('\n' + note) : '');
        }
        blocks.push({
            isTable: true, orientation: oMon, tableClass: 'dense-table',
            tableTitle: 'Tabel 6.1 Checklist Monitoring Implementasi (Ketepatan Waktu, Sasaran, Tempat, Metode & Hambatan)',
            cols: ['No', 'Kode & Kegiatan Implementasi', 'Ketepatan Waktu', 'Ketepatan Sasaran', 'Ketepatan Tempat', 'Ketepatan Metode', 'Hambatan yang Ditemukan'],
            rows: (mon.checklist || []).map(function (c, idx) {
                return {
                    anchorId: 'impl-chk-' + idx,
                    cells: [
                        { text: String(idx + 1), className: 'center-cell' },
                        { text: (c.kodeAkar ? '[' + c.kodeAkar + '] ' : '') + (c.kegiatan || '-') },
                        { text: fmtChk(c.tepatWaktu, c.ketWaktu), className: 'center-cell' },
                        { text: fmtChk(c.tepatSasaran, c.ketSasaran), className: 'center-cell' },
                        { text: fmtChk(c.tepatTempat, c.ketTempat), className: 'center-cell' },
                        { text: fmtChk(c.tepatMetode, c.ketMetode), className: 'center-cell' },
                        { text: c.hambatan || '-' }
                    ]
                };
            })
        });

        if (mon.showChart !== false && mon.chartPoints && mon.chartPoints.length > 0) {
            blocks.push({ anchorId: 'impl-monev-chart', orientation: oMon, keepWithNext: true, html: '<div class="ka-sub-header">B. Grafik Tren Monitoring (' + (mon.chartType === 'run' ? 'Run Chart' : 'Control Chart') + ')</div>' });
            blocks.push({ orientation: oMon, keepWithNext: false, html: buildMonitoringChartSvgHtml(mon) });
        }

        blocks.push({
            anchorId: 'impl-monev-rtl', orientation: oMon, keepWithNext: false,
            html: '<div class="tqm-highlight-box">' +
                '<div class="tqm-highlight-title">Kesimpulan Hasil Monitoring Implementasi</div>' +
                '<div class="tqm-highlight-body">' + escapeHtml(mon.kesimpulan || '-') + '</div>' +
                '<div class="tqm-highlight-title" style="margin-top:2.5mm;">Rencana Tindak Lanjut (RTL) Mengatasi Permasalahan Hasil Monitoring</div>' +
                '<div class="tqm-highlight-body">' + escapeHtml(mon.rtl || '-') + '</div>' +
            '</div>'
        });

        // BAB VII. EVALUASI KEGIATAN PERBAIKAN (TANPA LABEL "TAHAP 3:")
        var ev = tqm.evaluasi || { intermediate: [], initialGoal: {} };
        var egObj = ev.initialGoal || {};
        blocks.push({ anchorId: 'impl-bab7', orientation: oEval, pageBreakBefore: !!tqm.babNewPage, keepWithNext: true, html: '<div class="ka-sec-header is-bab-style">BAB VII<br>EVALUASI KEGIATAN PERBAIKAN</div>' });

        blocks.push({ anchorId: 'impl-b7a', orientation: oEval, keepWithNext: true, html: '<div class="ka-sub-header">A. Evaluasi Pencapaian Intermediate Target (Bar Chart Pareto Sebelum vs Sesudah)</div>' });
        blocks.push({
            isTable: true, orientation: oEval, tableClass: 'dense-table',
            tableTitle: 'Tabel 7.1 Evaluasi Ketercapaian Intermediate Target pada Masing-Masing Akar Penyebab Dominan',
            cols: ['No', 'Kode', 'Intermediate Target / Akar Penyebab', 'Sebelum', 'Target', 'Sesudah', 'Selisih (+/-)', 'Status', 'Keterangan Pencapaian'],
            rows: (ev.intermediate || []).map(function (r, idx) {
                var d = (parseFloat(r.sesudah) || 0) - (parseFloat(r.sebelum) || 0);
                var sat = r.satuan || '%';
                return {
                    anchorId: 'impl-evi-' + idx,
                    rowClass: r.tercapai ? '' : 'total-row',
                    cells: [
                        { text: String(idx + 1), className: 'center-cell' },
                        { text: r.kodeAkar || '-', className: 'center-cell', style: 'font-weight:bold;' },
                        { text: r.namaAkar || '-' },
                        { text: formatNumberID(r.sebelum) + sat, className: 'center-cell' },
                        { text: formatNumberID(r.target) + sat, className: 'center-cell' },
                        { text: formatNumberID(r.sesudah) + sat, className: 'center-cell', style: 'font-weight:bold;' },
                        { text: (d >= 0 ? '+' : '') + formatNumberID(d) + sat, className: 'center-cell' },
                        { text: r.tercapai ? 'TERCAPAI' : 'BELUM TERCAPAI', className: 'center-cell' },
                        { text: r.keterangan || '-' }
                    ]
                };
            })
        });
        blocks.push({ anchorId: 'impl-pareto-inter', orientation: oEval, keepWithNext: true, html: '<div class="doc-table-caption">Gambar 7.1 Bar Chart Pareto Komparasi Intermediate Target (Sebelum vs Sesudah Perbaikan)</div>' });
        blocks.push({ orientation: oEval, keepWithNext: false, html: buildParetoIntermediateSvgHtml(ev.intermediate) });

        blocks.push({ anchorId: 'impl-eval-goal', orientation: oEval, keepWithNext: true, html: '<div class="ka-sub-header">B. Evaluasi Pencapaian Initial Goal (Komparasi Sebelum vs Target vs Sesudah)</div>' });
        blocks.push({ orientation: oEval, keepWithNext: false, html: buildParetoInitialGoalSvgHtml(egObj) });

        var hambKatText = (Array.isArray(ev.hambatanKategori) && ev.hambatanKategori.length > 0)
            ? ev.hambatanKategori.join(', ')
            : (evalBerhasil ? 'Tidak ada hambatan kritis yang menggagalkan target utama' : '-');

        blocks.push({
            anchorId: 'impl-eval-kesimpulan', orientation: oEval, keepWithNext: false,
            html: '<div class="tqm-highlight-box">' +
                '<div class="tqm-highlight-title">C. Kesimpulan Evaluasi &amp; Analisis Hambatan</div>' +
                '<div class="tqm-highlight-body">' +
                    '<strong>Status Akhir Perbaikan:</strong> ' + (evalBerhasil ? 'MASALAH TERATASI / BERHASIL (Dilanjutkan ke Penetapan Standar Baru SDCA)' : 'BELUM TERATASI (Memerlukan Perubahan Rencana / Perpanjangan Waktu Perbaikan)') + '\n' +
                    '<strong>Kesimpulan Evaluasi:</strong> ' + escapeHtml(ev.kesimpulan || '-') + '\n' +
                    '<strong>Identifikasi Faktor Hambatan:</strong> ' + escapeHtml(hambKatText) +
                    ((ev.hambatanDetail || '').trim() ? ('\n<strong>Uraian Hambatan:</strong> ' + escapeHtml(ev.hambatanDetail)) : '') +
                    (!evalBerhasil && (ev.rencanaPerbaikanUlang || '').trim() ? ('\n<strong>Rencana Perubahan / Perpanjangan Waktu Perbaikan:</strong> ' + escapeHtml(ev.rencanaPerbaikanUlang)) : '') +
                '</div>' +
            '</div>'
        });

        blocks.push({
            anchorId: 'impl-eval-dampak', isTable: true, orientation: oEval, tableClass: 'ka-summary-table',
            tableTitle: 'Tabel 7.2 Analisis Dampak Positif (Peluang Pengembangan) dan Dampak Negatif (Eliminasi / Mitigasi)',
            cols: ['Aspek Dampak', 'Uraian Dampak yang Teridentifikasi', 'Tindak Lanjut (Penekanan Peluang / Upaya Eliminasi & Mitigasi)'],
            rows: [
                { cells: [{ text: 'Dampak Positif', className: 'ka-sum-aspect' }, { text: ev.dampakPositif || '-' }, { text: ev.peluangPengembangan || '-' }] },
                { cells: [{ text: 'Dampak Negatif / Risiko', className: 'ka-sum-aspect' }, { text: ev.dampakNegatif || '-' }, { text: ev.upayaMitigasi || '-' }] }
            ]
        });

        // CHECKPOINT 4: LEMBAR PERSETUJUAN MANAJEMEN — EVALUASI KEGIATAN (PIMPINAN DINAMIS)
        if (app.evaluasi !== false) {
            var evalVerdict = evalBerhasil
                ? (pimpTitle + ' setuju bahwa Perbaikan Terhadap ' + topProblemText + ' Dinyatakan Berhasil.')
                : (pimpTitle + ' menyetujui dilakukannya perubahan rencana / perpanjangan waktu perbaikan terhadap ' + topProblemText + ' karena target belum sepenuhnya tercapai.');
            blocks.push({
                anchorId: 'impl-app-eval', orientation: oEval, keepWithNext: false,
                html: buildMgmtApprovalBoxHtml(
                    'EVALUASI HASIL PERBAIKAN KEGIATAN',
                    'Berdasarkan perbandingan hasil Intermediate Target, capaian Initial Goal (' + formatNumberID(egObj.sebelum) + (egObj.satuan || '%') + ' → ' + formatNumberID(egObj.sesudah) + (egObj.satuan || '%') + '), serta kajian dampak positif dan mitigasi dampak negatif, manajemen menetapkan keputusan evaluasi sebagai berikut:',
                    evalVerdict,
                    idData, tqm.tanggal
                )
            });
        }

        // BAB VIII. PENETAPAN STANDAR BARU (SIKLUS SDCA — TANPA LABEL "TAHAP 4:")
        var sdca = tqm.standarBaru || { pernyataan: '', rows: [] };
        blocks.push({ anchorId: 'impl-bab8', orientation: oSdca, pageBreakBefore: !!tqm.babNewPage, keepWithNext: true, html: '<div class="ka-sec-header is-bab-style">BAB VIII<br>PENETAPAN STANDAR BARU (SIKLUS SDCA)</div>' });

        blocks.push({
            orientation: oSdca, keepWithNext: true,
            html: '<div class="sdca-statement-box">' +
                '<div class="sdca-statement-head">PERNYATAAN PENETAPAN STANDAR BARU (STANDARDIZE – DO – CHECK – ACT)</div>' +
                '<div class="tqm-highlight-body">' + escapeHtml(sdca.pernyataan || '-') + '</div>' +
            '</div>'
        });

        blocks.push({
            isTable: true, orientation: oSdca, tableClass: 'dense-table',
            tableTitle: 'Tabel 8.1 Daftar Penetapan Standar Baru (SK / SOP Baru atau Perubahan SOP) untuk Seluruh Rencana yang Berhasil',
            cols: ['No', 'Kode', 'Rencana Perbaikan yang Berhasil', 'Jenis Regulasi', 'Judul SK / SOP Baru atau Perubahan SOP', 'Ringkasan Ketentuan Standar Baru', 'PJ & Monev SDCA', 'Status'],
            rows: (sdca.rows || []).map(function (r, idx) {
                return {
                    anchorId: 'impl-sdca-' + idx,
                    cells: [
                        { text: String(idx + 1), className: 'center-cell' },
                        { text: r.kodeAkar || '-', className: 'center-cell', style: 'font-weight:bold;' },
                        { text: r.rencanaBerhasil || '-' },
                        { text: r.jenisDokumen || '-', className: 'center-cell' },
                        { text: r.namaDokumen || '-', style: 'font-weight:bold;' },
                        { text: r.ringkasanStandar || '-' },
                        { text: (r.pj || '-') + '\n(' + (r.jadwalMonevSdca || '-') + ')' },
                        { text: r.status || '-', className: 'center-cell' }
                    ]
                };
            })
        });

        // CHECKPOINT 5: LEMBAR PERSETUJUAN MANAJEMEN — PENETAPAN STANDAR BARU (SDCA)
        if (app.sdca !== false) {
            blocks.push({
                anchorId: 'impl-app-sdca', orientation: oSdca, keepWithNext: false,
                html: buildMgmtApprovalBoxHtml(
                    'PENETAPAN STANDAR BARU (SDCA)',
                    'Seluruh ' + (sdca.rows || []).length + ' rencana perbaikan yang terbukti berhasil telah dituangkan ke dalam dokumen kebijakan/SK dan SOP baru maupun revisi SOP untuk diterapkan secara konsisten sebagai standar kerja baru.',
                    pimpTitle + ' menyetujui dan menetapkan seluruh Standar Baru (SK dan SOP) hasil perbaikan TQM ini berlaku efektif pada seluruh unit layanan terkait di ' + idData.puskesmas + '.',
                    idData, tqm.tanggal
                )
            });
        }

        // FITUR 6: DIAGRAM PROTOTYPE IMPROVEMENT (SETELAH BAB VIII)
        if (showProto && typeof buildPrototypeImprovementSvgHtml === 'function') {
            blocks.push({
                anchorId: 'impl-prototype', orientation: oProto, pageBreakBefore: !!tqm.babNewPage, keepWithNext: true,
                html: '<div class="ka-sec-header is-bab-style">DIAGRAM PROTOTYPE IMPROVEMENT<br>ALUR INOVASI, PENINGKATAN MUTU DAN DAMPAK</div>'
            });
            blocks.push({
                orientation: oProto, keepWithNext: false,
                html: buildPrototypeImprovementSvgHtml(tqm.prototype)
            });
        }
    }

    // PENUTUP & TTD AKHIR DOKUMEN 1
    var nextBabNum = showImpl ? 'BAB IX' : 'BAB V';
    blocks.push({ anchorId: 'tqm-penutup', orientation: 'portrait', pageBreakBefore: !!tqm.babNewPage, keepWithNext: true, html: '<div class="ka-sec-header is-bab-style">' + nextBabNum + '<br>PENUTUP</div>' });
    var penBlks = parseRichTextToBlocks(tqm.penutup, true, 'portrait');
    for (var pi = 0; pi < penBlks.length; pi++) blocks.push(penBlks[pi]);

    if (tqm.showTtdAkhir) {
        blocks.push({
            anchorId: 'anchor-ttd', orientation: 'portrait', keepWithNext: false,
            html: '<div class="ka-end-sig-wrap">' +
                buildSignatureGridHtml(
                    getPimpinanSignatureRole(idData), idData.kaPuskesmas, idData.nipKa,
                    idData.pjJabatan, idData.pjNama, idData.pjNip,
                    idData.kota, tqm.tanggal
                ) +
                (tqm.showTtdDinkes ? buildOptionalDinkesSigHtml(idData) : '') +
            '</div>'
        });
    }

    // LAMPIRAN DOKUMEN 1: (1) TIME LINE RENCANA & REALISASI + (2) PERTEMUAN TIM + (3) LAMPIRAN TAMBAHAN
    var customLamps = tqm.lampirans || [];
    var totalLampDocs = (showTlReal ? 1 : 0) + (showMtg ? 1 : 0) + customLamps.length;
    var lampCursor = 0;
    var lampTocItems = [];

    // FITUR 3: LAMPIRAN TIME LINE RENCANA & REALISASI (BAB I - VIII)
    if (showTlReal && typeof buildTimelineDocBlocks === 'function') {
        var tlLampLbl = totalLampDocs === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(lampCursor++));
        var tlLampTitle = 'TIME LINE RENCANA DAN REALISASI PENYELESAIAN PERBAIKAN (BAB I S.D. BAB VIII)';
        blocks.push({
            anchorId: 'tqm-lamp-timeline', orientation: oTl, pageBreakBefore: true, keepWithNext: true,
            html: '<div class="book-lamp-header">' + tlLampLbl + '<br>' + tlLampTitle + '</div>'
        });
        if ((tqm.timeline.ringkasanRealisasi || '').trim()) {
            blocks.push({ orientation: oTl, keepWithNext: true, html: '<p class="doc-para">' + escapeHtml(tqm.timeline.ringkasanRealisasi) + '</p>' });
        }
        var tlRealBlks = buildTimelineDocBlocks(
            tqm.timeline, 'realisasi', oTl,
            'Tabel Lampiran. Komparasi Time Line Rencana (Biru) dan Realisasi (Hijau/Oranye) Penyelesaian Perbaikan Tahun ' + idData.tahunAnggaran,
            ''
        );
        for (var tri = 0; tri < tlRealBlks.length; tri++) blocks.push(tlRealBlks[tri]);
        lampTocItems.push({ anchor: 'tqm-lamp-timeline', label: tlLampLbl + ' &nbsp; ' + tlLampTitle });
    }

    // FITUR 10: LAMPIRAN JADWAL, REALISASI & KESIMPULAN PERTEMUAN TIM (KHUSUS TIM)
    if (showMtg) {
        var mtgLampLbl = totalLampDocs === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(lampCursor++));
        var mtgLampTitle = 'JADWAL, REALISASI DAN KESIMPULAN HASIL PERTEMUAN TIM PERBAIKAN';
        blocks.push({
            anchorId: 'tqm-lamp-meetings', orientation: oMtg, pageBreakBefore: true, keepWithNext: true,
            html: '<div class="book-lamp-header">' + mtgLampLbl + '<br>' + mtgLampTitle + '</div>'
        });
        if ((tqm.teamMeetings.catatan || '').trim()) {
            blocks.push({ orientation: oMtg, keepWithNext: true, html: '<p class="doc-para">' + escapeHtml(tqm.teamMeetings.catatan) + '</p>' });
        }
        var mtgRows = (tqm.teamMeetings.rows || []);
        blocks.push({
            isTable: true, orientation: oMtg, tableClass: 'dense-table',
            tableTitle: 'Tabel Lampiran. Rekapitulasi Jadwal, Realisasi & Kesimpulan Hasil Pertemuan ' + ((tqm.team && tqm.team.namaTim) || 'Tim Perbaikan'),
            cols: ['No', 'Pertemuan', 'Tahapan / Bab', 'Jadwal Rencana', 'Realisasi', 'Tempat', 'Kehadiran', 'Agenda Pembahasan', 'Kesimpulan & Keputusan Hasil'],
            rows: mtgRows.length > 0
                ? mtgRows.map(function (r, idx) {
                    return {
                        cells: [
                            { text: String(idx + 1), className: 'center-cell' },
                            { text: r.pertemuanKe || ('Pertemuan ' + (idx + 1)), style: 'font-weight:bold;' },
                            { text: r.tahapan || '-' },
                            { text: r.jadwalRencana || '-', className: 'center-cell' },
                            { text: r.realisasiTanggal || '-', className: 'center-cell' },
                            { text: r.tempat || '-' },
                            { text: r.pesertaHadir || '-', className: 'center-cell' },
                            { text: r.agenda || '-' },
                            { text: r.kesimpulanHasil || '-' }
                        ]
                    };
                })
                : [{ cells: [{ text: 'Belum ada data pertemuan tim.', colSpan: 9, className: 'center-cell' }] }]
        });
        lampTocItems.push({ anchor: 'tqm-lamp-meetings', label: mtgLampLbl + ' &nbsp; ' + mtgLampTitle });
    }

    // LAMPIRAN TAMBAHAN LAINNYA
    var customStartIdx = lampCursor;
    appendLampiransToBlocks(blocks, customLamps, 'tqm-lamp', customStartIdx, totalLampDocs);
    for (var ci = 0; ci < customLamps.length; ci++) {
        var cLbl = totalLampDocs === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(customStartIdx + ci));
        lampTocItems.push({
            anchor: 'tqm-lamp-' + ci,
            label: cLbl + (customLamps[ci].judul ? ' &nbsp; ' + escapeHtml(customLamps[ci].judul.toUpperCase()) : '')
        });
    }

    var judulFooter = escapeHtml('TQM ' + idData.tahunAnggaran + ' — ' + (tqm.judul || '').trim().toUpperCase());
    var bodyRes = paginateFlowBlocks(container, blocks, function (idx, orient) {
        if (tqm.showFooter) {
            return createDocPageShell({
                orientation: orient, isBookFooter: true,
                footerHtml: '<span class="footer-doc-title">' + judulFooter + '</span>' +
                    '<span class="footer-doc-right"><span class="footer-page-num">' + (idx + 1) + '</span></span>'
            });
        }
        return createDocPageShell({ orientation: orient });
    });
    pageCount += bodyRes.pages.length;

    // DAFTAR ISI OTOMATIS DOKUMEN 1 (TANPA LABEL "TAHAP 1/2/3/4" PADA BAB V-VIII)
    if (tqm.showDaftarIsi) {
        var toc = frontEntries.slice();
        var am = bodyRes.anchorPageMap;
        if (tqm.showRingkasan) toc.push({ rowClass: 'toc-row-bab', titleHtml: 'RINGKASAN EKSEKUTIF SIKLUS TQM (PDCA – SDCA)', pageText: String(am['tqm-ringkasan'] || 1) });
        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'BAB I &nbsp; PENDAHULUAN', pageText: String(am['tqm-bab1'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'A. Latar Belakang', pageText: String(am['tqm-b1a'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'B. Tujuan Umum dan Tujuan Khusus', pageText: String(am['tqm-b1b'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'C. Visi, Misi, Tata Nilai dan Dasar Hukum', pageText: String(am['tqm-b1c'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'D. Gambaran Umum Wilayah Kerja', pageText: String(am['tqm-b1d'] || 1) });
        if (isTim) toc.push({ rowClass: 'toc-row-sub', titleHtml: 'E. Susunan Tim Perbaikan', pageText: String(am['tqm-team-profile'] || 1) });

        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'BAB II &nbsp; ANALISIS MASALAH DAN PENETAPAN PRIORITAS', pageText: String(am['tqm-bab2'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'A. Daftar Masalah Potensial Multi-Sumber', pageText: String(am['tqm-b2a'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'B. Identifikasi Masalah', pageText: String(am['tqm-b2b'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'C. Penetapan Prioritas Masalah (' + (isUsgf ? 'USGF' : 'USG') + ')', pageText: String(am['tqm-b2c'] || 1) });

        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'BAB III &nbsp; PENETAPAN TEMA, AKAR PENYEBAB DAN VERIFIKASI', pageText: String(am['tqm-bab3'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'A. Perumusan Masalah, Tema &amp; Judul Perbaikan', pageText: String(am['tqm-b3a'] || 1) });
        if (showPq) toc.push({ rowClass: 'toc-row-sub', titleHtml: 'B. Analisis Unsur PQCDSME dalam Pemilihan Tema', pageText: String(am['tqm-pqcdsme'] || 1) });
        if (showTlPlan) toc.push({ rowClass: 'toc-row-sub', titleHtml: tlPlanLetter + '. Time Line Rencana Penyelesaian Perbaikan (Bab I–VIII)', pageText: String(am['tqm-timeline-plan'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: akarLetter + '. Analisis Akar Penyebab (' + akarMethodLabel + ')', pageText: String(am['tqm-b3b'] || 1) });
        if (showNgt) toc.push({ rowClass: 'toc-row-sub', titleHtml: ngtLetter + '. Penyaringan Akar Penyebab — Voting NGT Tim', pageText: String(am['tqm-ngt'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: verifLetter + '. Verifikasi Akar Dominan &amp; Pie Chart Proporsi (100%)', pageText: String(am['tqm-b3c'] || 1) });

        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'BAB IV &nbsp; PEMILIHAN SOLUSI, 5W+2H DAN INITIAL GOAL', pageText: String(am['tqm-bab4'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'A. Evaluasi Alternatif Solusi (CARL)', pageText: String(am['tqm-b4a'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'B. Perencanaan Perbaikan 5W+2H &amp; Intermediate Target', pageText: String(am['tqm-b4b'] || 1) });
        toc.push({ rowClass: 'toc-row-sub', titleHtml: 'C. Penetapan Initial Goal (SMART) &amp; Grafik Komparasi', pageText: String(am['tqm-b4c'] || 1) });

        if (showImpl) {
            toc.push({ rowClass: 'toc-row-bab', titleHtml: 'BAB V &nbsp; IMPLEMENTASI PERBAIKAN', pageText: String(am['impl-bab5'] || 1) });
            toc.push({ rowClass: 'toc-row-bab', titleHtml: 'BAB VI &nbsp; MONITORING TERHADAP IMPLEMENTASI', pageText: String(am['impl-bab6'] || 1) });
            toc.push({ rowClass: 'toc-row-bab', titleHtml: 'BAB VII &nbsp; EVALUASI KEGIATAN PERBAIKAN', pageText: String(am['impl-bab7'] || 1) });
            toc.push({ rowClass: 'toc-row-bab', titleHtml: 'BAB VIII &nbsp; PENETAPAN STANDAR BARU (SDCA)', pageText: String(am['impl-bab8'] || 1) });
            if (showProto) toc.push({ rowClass: 'toc-row-bab', titleHtml: 'DIAGRAM PROTOTYPE IMPROVEMENT (ALUR INOVASI &amp; DAMPAK)', pageText: String(am['impl-prototype'] || 1) });
        }
        toc.push({ rowClass: 'toc-row-bab', titleHtml: nextBabNum + ' &nbsp; PENUTUP', pageText: String(am['tqm-penutup'] || 1) });

        for (var lti = 0; lti < lampTocItems.length; lti++) {
            toc.push({ rowClass: 'toc-row-bab', titleHtml: lampTocItems[lti].label, pageText: String(am[lampTocItems[lti].anchor] || 1) });
        }
        pageCount += insertPaginatedTOCPages(container, bodyRes.pages[0] || null, toc, tocStartRoman);
    }

    return pageCount;
}

// ==========================================================================
// RENDERER DOKUMEN 2: RENCANA USULAN KEGIATAN — RUK (MANDIRI)
// ==========================================================================

function renderRukPreview(container, idData) {
    var ruk = state.ruk;
    var orient = normalizeOrientation(ruk.orientasi || 'landscape');
    var pageCount = 0;
    var frontEntries = [];
    var romanCounter = 1;

    var rukRows = ruk.matriks || [];
    var totalUsulan = 0, totalFinal = 0, cntFinal = 0;
    for (var i = 0; i < rukRows.length; i++) {
        var amt = computeRowAmount(rukRows[i]);
        totalUsulan += amt;
        if (rukRows[i].statusFinal === 'Disetujui Final') {
            cntFinal++;
            totalFinal += amt;
        }
    }

    if (ruk.showCover) {
        container.appendChild(buildCoverPage({
            docKind: 'RENCANA USULAN KEGIATAN (RUK)',
            judul: ruk.judul, subjudul: ruk.subjudul, penyusun: ruk.penyusun
        }, idData));
        pageCount++;
    }

    if (ruk.showPengesahan) {
        var pLbl = toSmallRoman(romanCounter++);
        container.appendChild(buildPengesahanPage({
            docKind: 'Rencana Usulan Kegiatan (RUK)',
            judul: ruk.judul, tanggal: ruk.tanggal, showDinkes: !!ruk.showTtdDinkes,
            totalInfo: formatRupiah(totalUsulan) + ' (Disetujui Final: ' + formatRupiah(totalFinal) + ' | ' + cntFinal + ' dari ' + rukRows.length + ' Kegiatan)',
            statement: 'Dokumen Rencana Usulan Kegiatan (RUK) Tahun Anggaran ' + idData.tahunAnggaran + ' ini disusun sebagai tindak lanjut hasil Analisis TQM dan kebutuhan operasional program serta disahkan sebagai dasar penyusunan RPK Tahunan di lingkungan ' + idData.puskesmas + '.'
        }, idData, pLbl));
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'LEMBAR PENGESAHAN', pageText: pLbl });
        pageCount++;
    }

    var tocStartRoman = romanCounter;
    if (ruk.showDaftarIsi) {
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'DAFTAR ISI', pageText: toSmallRoman(tocStartRoman) });
    }

    var blocks = [];
    if (ruk.showKop) blocks.push({ anchorId: 'anchor-kop', orientation: 'portrait', keepWithNext: true, html: buildKopHtml(idData) });
    if (ruk.showKop || !ruk.showCover) {
        blocks.push({
            anchorId: ruk.showKop ? '' : 'anchor-kop',
            orientation: 'portrait', keepWithNext: true,
            html: '<div class="ka-header-title-block">' +
                '<div class="ka-header-kind">RENCANA USULAN KEGIATAN (RUK)</div>' +
                '<div class="ka-header-title">' + escapeHtml((ruk.judul || '').trim().toUpperCase()) + '</div>' +
                (ruk.subjudul ? '<div class="ka-header-sub">' + escapeHtml(ruk.subjudul) + '</div>' : '') +
            '</div>'
        });
    }

    blocks.push({ anchorId: 'ruk-intro', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sec-header">A. PENGANTAR DAN DASAR PENYUSUNAN RUK</div>' });
    var introBlks = parseRichTextToBlocks(ruk.pengantar, true, 'portrait');
    for (var ii = 0; ii < introBlks.length; ii++) blocks.push(introBlks[ii]);

    blocks.push({ anchorId: 'ruk-matriks', orientation: orient, keepWithNext: true, html: '<div class="ka-sec-header">B. MATRIKS RENCANA USULAN KEGIATAN (RUK) TAHUN ' + escapeHtml(idData.tahunAnggaran) + '</div>' });

    var matRows = rukRows.map(function (r, idx) {
        var amt = computeRowAmount(r);
        var rincianHitung = r.kategoriAnggaran === 'Beranggaran'
            ? (formatNumberID(r.volume) + ' ' + (r.satuan || '') + ' × ' + formatNumberID(r.frekuensi) + ' ' + (r.satuanFrek || '') + ' × ' + formatRupiah(r.hargaSatuan))
            : ('[' + r.kategoriAnggaran + ']');
        var asalNote = r.asalKegiatan ? ('\n(' + r.asalKegiatan + ')') : '';
        return {
            anchorId: 'ruk-mat-' + idx,
            cells: [
                { text: String(idx + 1), className: 'center-cell' },
                { text: (r.upaya || '-') + asalNote },
                { text: r.kegiatan || '-' },
                { text: r.tujuan || '-' },
                { text: (r.sasaran || '-') + '\nTarget: ' + (r.targetSasaran || '-') },
                { text: r.pj || '-' },
                { text: (r.kebutuhanSD || '-') + '\nMitra: ' + (r.mitra || '-') },
                { text: (r.waktu || formatMonthsSummary(r.months)) + '\n' + (r.lokasi || '') },
                { text: rincianHitung + '\n' + (r.kategoriAnggaran === 'Beranggaran' ? formatRupiah(amt) : 'Rp 0'), className: 'num-cell' },
                { text: (r.sumberDana || '-') + '\n(' + (r.kategoriAnggaran || 'Beranggaran') + ')', className: 'center-cell' },
                { text: (r.indikatorKinerja || '-') + '\n[Status: ' + (r.statusFinal || '-') + ']' }
            ]
        };
    });
    matRows.push({
        rowClass: 'total-row',
        cells: [
            { text: 'TOTAL USULAN ANGGARAN RUK', colSpan: 8, style: 'text-align:right;' },
            { text: formatRupiah(totalUsulan), className: 'num-cell' },
            { text: 'Final ke RPK:\n' + formatRupiah(totalFinal), colSpan: 2, className: 'center-cell' }
        ]
    });
    matRows.push({
        cells: [{ text: 'Terbilang (Usulan Disetujui Final ke RPK Tahunan): ' + terbilangAngka(totalFinal) + ' Rupiah', colSpan: 11, style: 'font-style:italic; font-weight:bold;' }]
    });

    blocks.push({
        isTable: true, orientation: orient, tableClass: 'dense-table',
        tableTitle: 'Tabel 1. Matriks Rencana Usulan Kegiatan (RUK) ' + idData.puskesmas + ' Tahun Anggaran ' + idData.tahunAnggaran,
        cols: ['No', 'Upaya / Klaster & Asal', 'Kegiatan', 'Tujuan', 'Sasaran & Target', 'PJ', 'Kebutuhan SD & Mitra', 'Waktu & Lokasi', 'Kebutuhan Anggaran', 'Sumber & Kategori', 'Indikator & Status Final'],
        rows: matRows
    });

    blocks.push({ anchorId: 'ruk-penutup', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sec-header">C. PENUTUP</div>' });
    var penBlks = parseRichTextToBlocks(ruk.penutup, true, 'portrait');
    for (var pi = 0; pi < penBlks.length; pi++) blocks.push(penBlks[pi]);

    if (ruk.showTtdAkhir) {
        blocks.push({
            anchorId: 'anchor-ttd', orientation: 'portrait', keepWithNext: false,
            html: '<div class="ka-end-sig-wrap">' +
                buildSignatureGridHtml(getPimpinanSignatureRole(idData), idData.kaPuskesmas, idData.nipKa, idData.pjJabatan, idData.pjNama, idData.pjNip, idData.kota, ruk.tanggal) +
                (ruk.showTtdDinkes ? buildOptionalDinkesSigHtml(idData) : '') +
            '</div>'
        });
    }

    appendLampiransToBlocks(blocks, ruk.lampirans, 'ruk-lamp');

    var judulFooter = escapeHtml('RUK ' + idData.tahunAnggaran + ' — ' + (ruk.judul || '').trim().toUpperCase());
    var bodyRes = paginateFlowBlocks(container, blocks, function (idx, o) {
        if (ruk.showFooter) {
            return createDocPageShell({
                orientation: o, isBookFooter: true,
                footerHtml: '<span class="footer-doc-title">' + judulFooter + '</span><span class="footer-doc-right"><span class="footer-page-num">' + (idx + 1) + '</span></span>'
            });
        }
        return createDocPageShell({ orientation: o });
    });
    pageCount += bodyRes.pages.length;

    if (ruk.showDaftarIsi) {
        var toc = frontEntries.slice();
        var am = bodyRes.anchorPageMap;
        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'A. PENGANTAR DAN DASAR PENYUSUNAN RUK', pageText: String(am['ruk-intro'] || 1) });
        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'B. MATRIKS RENCANA USULAN KEGIATAN (RUK)', pageText: String(am['ruk-matriks'] || 1) });
        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'C. PENUTUP', pageText: String(am['ruk-penutup'] || 1) });
        var lamps = ruk.lampirans || [];
        for (var li = 0; li < lamps.length; li++) {
            var lbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(li));
            toc.push({ rowClass: 'toc-row-bab', titleHtml: lbl + (lamps[li].judul ? ' &nbsp; ' + escapeHtml(lamps[li].judul.toUpperCase()) : ''), pageText: String(am['ruk-lamp-' + li] || 1) });
        }
        pageCount += insertPaginatedTOCPages(container, bodyRes.pages[0] || null, toc, tocStartRoman);
    }

    return pageCount;
}

// ==========================================================================
// RENDERER DOKUMEN 3: RPK TAHUNAN (LENGKAP COVER, PENGESAHAN, TOC & PENUTUP)
// ==========================================================================

function renderRpkTahunanPreview(container, idData) {
    var rpkt = state.rpkTahunan;
    var orient = normalizeOrientation(rpkt.orientasi);
    var rows = rpkt.rows || [];
    var pageCount = 0;
    var frontEntries = [];
    var romanCounter = 1;

    var totalPagu = 0, totalPaguRuk = 0;
    var bySumber = {};
    for (var i = 0; i < rows.length; i++) {
        var amt = computeRowAmount(rows[i]);
        totalPagu += amt;
        totalPaguRuk += (parseFloat(rows[i].paguRuk) || 0);
        var sd = rows[i].kategoriAnggaran === 'Beranggaran' ? (rows[i].sumberDana || 'Lainnya') : rows[i].kategoriAnggaran;
        if (!bySumber[sd]) bySumber[sd] = { cnt: 0, ruk: 0, rpk: 0 };
        bySumber[sd].cnt++;
        bySumber[sd].ruk += (parseFloat(rows[i].paguRuk) || 0);
        bySumber[sd].rpk += amt;
    }

    if (rpkt.showCover) {
        container.appendChild(buildCoverPage({
            docKind: 'RENCANA PELAKSANAAN KEGIATAN (RPK) TAHUNAN',
            judul: rpkt.judul, subjudul: rpkt.subjudul, penyusun: state.ruk.penyusun
        }, idData));
        pageCount++;
    }

    if (rpkt.showPengesahan) {
        var pLbl = toSmallRoman(romanCounter++);
        container.appendChild(buildPengesahanPage({
            docKind: 'Rencana Pelaksanaan Kegiatan (RPK) Tahunan',
            judul: rpkt.judul, tanggal: rpkt.tanggal, showDinkes: !!rpkt.showTtdDinkes,
            totalInfo: formatRupiah(totalPagu) + ' (' + rows.length + ' Kegiatan Final Terjadwal 12 Bulan)',
            statement: 'Rencana Pelaksanaan Kegiatan (RPK) Tahunan Tahun Anggaran ' + idData.tahunAnggaran + ' ini disusun berdasarkan RUK Final dan disahkan sebagai acuan penjabaran RPK Bulanan di lingkungan ' + idData.puskesmas + '.'
        }, idData, pLbl));
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'LEMBAR PENGESAHAN', pageText: pLbl });
        pageCount++;
    }

    var tocStartRoman = romanCounter;
    if (rpkt.showDaftarIsi) frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'DAFTAR ISI', pageText: toSmallRoman(tocStartRoman) });

    var blocks = [];
    if (rpkt.showKop) blocks.push({ anchorId: 'anchor-kop', orientation: 'portrait', keepWithNext: true, html: buildKopHtml(idData) });
    if (rpkt.showKop || !rpkt.showCover) {
        blocks.push({
            anchorId: rpkt.showKop ? '' : 'anchor-kop',
            orientation: 'portrait', keepWithNext: true,
            html: '<div class="ka-header-title-block">' +
                '<div class="ka-header-kind">RENCANA PELAKSANAAN KEGIATAN (RPK) TAHUNAN</div>' +
                '<div class="ka-header-title">' + escapeHtml((rpkt.judul || '').trim().toUpperCase()) + '</div>' +
                (rpkt.subjudul ? '<div class="ka-header-sub">' + escapeHtml(rpkt.subjudul) + '</div>' : '') +
            '</div>'
        });
    }

    blocks.push({ anchorId: 'rpkt-intro', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sec-header">A. PENGANTAR DAN DASAR PENETAPAN RPK TAHUNAN</div>' });
    var introBlks = parseRichTextToBlocks(rpkt.pengantar, true, 'portrait');
    for (var ii = 0; ii < introBlks.length; ii++) blocks.push(introBlks[ii]);

    if (rpkt.showRekap) {
        blocks.push({ anchorId: 'rpkt-rekap', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sec-header">B. REKAPITULASI PENYESUAIAN PAGU RUK FINAL KE RPK TAHUNAN</div>' });
        var rekRows = [];
        var sdKeys = Object.keys(bySumber);
        for (var sk = 0; sk < sdKeys.length; sk++) {
            var k = sdKeys[sk];
            var diff = bySumber[k].rpk - bySumber[k].ruk;
            rekRows.push({
                cells: [
                    { text: String(sk + 1), className: 'center-cell' }, { text: k },
                    { text: String(bySumber[k].cnt) + ' Keg.', className: 'center-cell' },
                    { text: formatRupiah(bySumber[k].ruk), className: 'num-cell' },
                    { text: formatRupiah(bySumber[k].rpk), className: 'num-cell' },
                    { text: (diff >= 0 ? '+' : '') + formatRupiah(diff), className: 'num-cell' }
                ]
            });
        }
        rekRows.push({
            rowClass: 'total-row',
            cells: [
                { text: 'TOTAL KESELURUHAN', colSpan: 2, style: 'text-align:right;' },
                { text: rows.length + ' Keg.', className: 'center-cell' },
                { text: formatRupiah(totalPaguRuk), className: 'num-cell' },
                { text: formatRupiah(totalPagu), className: 'num-cell' },
                { text: (totalPagu - totalPaguRuk >= 0 ? '+' : '') + formatRupiah(totalPagu - totalPaguRuk), className: 'num-cell' }
            ]
        });
        blocks.push({
            isTable: true, orientation: 'portrait',
            tableTitle: 'Tabel 1. Perbandingan Pagu Usulan RUK Final terhadap Pagu Definitif RPK Tahunan ' + idData.tahunAnggaran,
            cols: ['No', 'Sumber Dana / Kategori', 'Jml Keg.', 'Pagu RUK Final', 'Pagu RPK Definitif', 'Selisih (+/-)'],
            rows: rekRows
        });
    }

    var matLetter = rpkt.showRekap ? 'C.' : 'B.';
    var penLetter = rpkt.showRekap ? 'D.' : 'C.';
    blocks.push({ anchorId: 'rpkt-matriks', orientation: orient, keepWithNext: true, html: '<div class="ka-sec-header">' + matLetter + ' MATRIKS RENCANA PELAKSANAAN KEGIATAN (RPK) TAHUNAN ' + escapeHtml(idData.tahunAnggaran) + '</div>' });

    var gCols = ['No', 'Upaya / Klaster', 'Kegiatan', 'Target & Vol.', 'PJ & Lokasi'].concat(MONTH_SHORT).concat(['Biaya (Rp)', 'Sumber']);
    var gColCls = ['', '', '', '', ''];
    for (var m = 0; m < 12; m++) gColCls.push('gantt-month-th');
    gColCls.push('', '');

    var gRows = rows.map(function (r, idx) {
        var amt = computeRowAmount(r);
        var cells = [
            { text: String(idx + 1), className: 'center-cell' },
            { text: r.upaya || '-' },
            { text: (r.kegiatan || '-') + (r.output ? '\nOutput: ' + r.output : '') },
            { text: (r.targetSasaran || '-') + '\n' + (r.volumeKegiatan || '') },
            { text: (r.pj || '-') + '\n' + (r.lokasi || '') }
        ];
        for (var m2 = 0; m2 < 12; m2++) {
            var act = !!(r.months && r.months[m2]);
            cells.push({ text: act ? 'v' : '', className: 'gantt-cell' + (act ? ' active-month' : '') });
        }
        cells.push({ text: r.kategoriAnggaran === 'Beranggaran' ? formatRupiah(amt) : 'Rp 0', className: 'num-cell' });
        cells.push({ text: r.kategoriAnggaran === 'Beranggaran' ? (r.sumberDana || '-') : r.kategoriAnggaran, className: 'center-cell' });
        return { anchorId: 'rpkt-row-' + idx, cells: cells };
    });
    gRows.push({
        rowClass: 'total-row',
        cells: [{ text: 'TOTAL PAGU DEFINITIF RPK TAHUNAN ' + idData.tahunAnggaran, colSpan: 17, style: 'text-align:right;' }, { text: formatRupiah(totalPagu), className: 'num-cell' }, { text: '', className: 'center-cell' }]
    });
    gRows.push({ cells: [{ text: 'Terbilang: ' + terbilangAngka(totalPagu) + ' Rupiah', colSpan: 19, style: 'font-style:italic; font-weight:bold;' }] });

    blocks.push({
        isTable: true, orientation: orient, tableClass: 'gantt-table', colClasses: gColCls,
        tableTitle: 'Tabel 2. Matriks RPK Tahunan dan Jadwal Pelaksanaan 12 Bulan Tahun Anggaran ' + idData.tahunAnggaran,
        cols: gCols, rows: gRows
    });

    blocks.push({ anchorId: 'rpkt-penutup', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sec-header">' + penLetter + ' PENUTUP</div>' });
    var penBlks = parseRichTextToBlocks(rpkt.penutup, true, 'portrait');
    for (var pi = 0; pi < penBlks.length; pi++) blocks.push(penBlks[pi]);

    if (rpkt.showTtdAkhir) {
        blocks.push({
            anchorId: 'anchor-ttd', orientation: 'portrait', keepWithNext: false,
            html: '<div class="ka-end-sig-wrap">' +
                buildSignatureGridHtml(getPimpinanSignatureRole(idData), idData.kaPuskesmas, idData.nipKa, idData.pjJabatan, idData.pjNama, idData.pjNip, idData.kota, rpkt.tanggal) +
                (rpkt.showTtdDinkes ? buildOptionalDinkesSigHtml(idData) : '') +
            '</div>'
        });
    }

    appendLampiransToBlocks(blocks, rpkt.lampirans, 'rpkt-lamp');

    var judulFooter = escapeHtml('RPK TAHUNAN ' + idData.tahunAnggaran + ' — ' + (rpkt.judul || '').trim().toUpperCase());
    var bodyRes = paginateFlowBlocks(container, blocks, function (idx, o) {
        if (rpkt.showFooter) {
            return createDocPageShell({
                orientation: o, isBookFooter: true,
                footerHtml: '<span class="footer-doc-title">' + judulFooter + '</span><span class="footer-doc-right"><span class="footer-page-num">' + (idx + 1) + '</span></span>'
            });
        }
        return createDocPageShell({ orientation: o });
    });
    pageCount += bodyRes.pages.length;

    if (rpkt.showDaftarIsi) {
        var toc = frontEntries.slice();
        var am = bodyRes.anchorPageMap;
        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'A. PENGANTAR DAN DASAR PENETAPAN RPK TAHUNAN', pageText: String(am['rpkt-intro'] || 1) });
        if (rpkt.showRekap) toc.push({ rowClass: 'toc-row-bab', titleHtml: 'B. REKAPITULASI PENYESUAIAN PAGU RUK FINAL KE RPK TAHUNAN', pageText: String(am['rpkt-rekap'] || 1) });
        toc.push({ rowClass: 'toc-row-bab', titleHtml: matLetter + ' MATRIKS RPK TAHUNAN (JADWAL 12 BULAN)', pageText: String(am['rpkt-matriks'] || 1) });
        toc.push({ rowClass: 'toc-row-bab', titleHtml: penLetter + ' PENUTUP', pageText: String(am['rpkt-penutup'] || 1) });
        var lamps = rpkt.lampirans || [];
        for (var li = 0; li < lamps.length; li++) {
            var lbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(li));
            toc.push({ rowClass: 'toc-row-bab', titleHtml: lbl + (lamps[li].judul ? ' &nbsp; ' + escapeHtml(lamps[li].judul.toUpperCase()) : ''), pageText: String(am['rpkt-lamp-' + li] || 1) });
        }
        pageCount += insertPaginatedTOCPages(container, bodyRes.pages[0] || null, toc, tocStartRoman);
    }

    return pageCount;
}

// ==========================================================================
// RENDERER DOKUMEN 4: RPK BULANAN (COVER, PENGESAHAN, TOC, ALL_FILLED, PENUTUP)
// ==========================================================================

function renderRpkBulananPreview(container, idData) {
    var rpkb = state.rpkBulanan;
    var orient = normalizeOrientation(rpkb.orientasi);
    var scope = rpkb.printScope || 'all_filled';
    var pageCount = 0;
    var frontEntries = [];
    var romanCounter = 1;

    var monthIndices = [];
    if (scope === 'active_month') {
        monthIndices.push(rpkb.selectedMonth || 0);
    } else {
        for (var m = 0; m < 12; m++) {
            if (rpkb.monthsData && rpkb.monthsData[m] && rpkb.monthsData[m].length > 0) monthIndices.push(m);
        }
        if (monthIndices.length === 0) monthIndices.push(rpkb.selectedMonth || 0);
    }

    var grandTotalAll = 0;
    for (var mi0 = 0; mi0 < monthIndices.length; mi0++) {
        var rList = (rpkb.monthsData && rpkb.monthsData[monthIndices[mi0]]) || [];
        for (var rr = 0; rr < rList.length; rr++) grandTotalAll += (parseFloat(rList[rr].biayaBulan) || 0);
    }

    var subPeriod = scope === 'active_month'
        ? ('Bulan ' + MONTH_FULL[monthIndices[0]] + ' Tahun Anggaran ' + idData.tahunAnggaran)
        : ('Kompilasi RPK Bulanan (' + monthIndices.length + ' Bulan Terjadwal) Tahun Anggaran ' + idData.tahunAnggaran);

    if (rpkb.showCover) {
        container.appendChild(buildCoverPage({
            docKind: 'RENCANA PELAKSANAAN KEGIATAN (RPK) BULANAN',
            judul: rpkb.judul, subjudul: subPeriod, penyusun: state.ruk.penyusun
        }, idData));
        pageCount++;
    }

    if (rpkb.showPengesahan) {
        var pLbl = toSmallRoman(romanCounter++);
        container.appendChild(buildPengesahanPage({
            docKind: 'Rencana Pelaksanaan Kegiatan (RPK) Bulanan',
            judul: rpkb.judul + ' (' + subPeriod + ')', tanggal: rpkb.tanggal, showDinkes: false,
            totalInfo: formatRupiah(grandTotalAll) + ' (' + monthIndices.length + ' Bulan Terjadwal)',
            statement: 'Rencana Pelaksanaan Kegiatan (RPK) Bulanan ini disusun sebagai penjabaran operasional RPK Tahunan dan disahkan sebagai pedoman pelaksanaan kegiatan bulanan di lingkungan ' + idData.puskesmas + '.'
        }, idData, pLbl));
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'LEMBAR PENGESAHAN', pageText: pLbl });
        pageCount++;
    }

    var tocStartRoman = romanCounter;
    if (rpkb.showDaftarIsi) frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'DAFTAR ISI', pageText: toSmallRoman(tocStartRoman) });

    var blocks = [];
    for (var mi = 0; mi < monthIndices.length; mi++) {
        var mIdx = monthIndices[mi];
        var mName = MONTH_FULL[mIdx];
        var mRows = (rpkb.monthsData && rpkb.monthsData[mIdx]) ? rpkb.monthsData[mIdx] : [];
        var mNote = (rpkb.monthlyNotes && rpkb.monthlyNotes[mIdx]) ? rpkb.monthlyNotes[mIdx] : '';
        var mTotal = 0;
        for (var r = 0; r < mRows.length; r++) mTotal += (parseFloat(mRows[r].biayaBulan) || 0);

        if (rpkb.showKop) {
            blocks.push({ anchorId: mi === 0 ? 'anchor-kop' : '', orientation: orient, pageBreakBefore: (mi > 0), keepWithNext: true, html: buildKopHtml(idData) });
        }
        blocks.push({
            anchorId: 'rpkb-month-' + mIdx,
            orientation: orient, pageBreakBefore: (!rpkb.showKop && mi > 0), keepWithNext: true,
            html: '<div class="ka-header-title-block">' +
                '<div class="ka-header-kind">RENCANA PELAKSANAAN KEGIATAN (RPK) BULANAN</div>' +
                '<div class="ka-header-title">' + escapeHtml((rpkb.judul || '').trim().toUpperCase()) + ' — BULAN ' + mName.toUpperCase() + ' ' + escapeHtml(idData.tahunAnggaran) + '</div>' +
            '</div>'
        });

        if ((mNote || '').trim()) {
            blocks.push({
                anchorId: 'rpkb-note-' + mIdx, orientation: orient, keepWithNext: true,
                html: '<div class="tqm-highlight-box" style="margin-bottom:2mm;">' +
                    '<div class="tqm-highlight-title">Catatan Evaluasi Bulan Lalu &amp; Fokus Lokakarya Mini Bulan ' + mName + ' ' + escapeHtml(idData.tahunAnggaran) + '</div>' +
                    '<div class="tqm-highlight-body">' + escapeHtml(mNote) + '</div>' +
                '</div>'
            });
        }

        var tRows = mRows.map(function (row, idx) {
            return {
                anchorId: 'rpkb-row-' + mIdx + '-' + idx,
                cells: [
                    { text: String(idx + 1), className: 'center-cell' }, { text: row.upaya || '-' }, { text: row.kegiatan || '-' },
                    { text: (row.sasaran || '-') + '\nVol: ' + (row.volumeBulan || '-') }, { text: row.pj || '-' },
                    { text: row.tanggalPelaksanaan || '-' }, { text: row.lokasi || '-' }, { text: row.output || '-' },
                    { text: formatRupiah(row.biayaBulan || 0), className: 'num-cell' }, { text: row.sumberDana || '-', className: 'center-cell' }
                ]
            };
        });
        if (tRows.length === 0) {
            tRows.push({ cells: [{ text: 'Tidak ada kegiatan terjadwal pada Bulan ' + mName + ' ' + idData.tahunAnggaran + '.', colSpan: 10, className: 'center-cell' }] });
        } else {
            tRows.push({ rowClass: 'total-row', cells: [{ text: 'TOTAL ESTIMASI BIAYA RPK BULAN ' + mName.toUpperCase() + ' ' + idData.tahunAnggaran, colSpan: 8, style: 'text-align:right;' }, { text: formatRupiah(mTotal), className: 'num-cell' }, { text: '', className: 'center-cell' }] });
            tRows.push({ cells: [{ text: 'Terbilang: ' + terbilangAngka(mTotal) + ' Rupiah', colSpan: 10, style: 'font-style:italic; font-weight:bold;' }] });
        }

        blocks.push({
            anchorId: mi === 0 ? 'rpkb-matriks' : '',
            isTable: true, orientation: orient, tableClass: 'dense-table',
            tableTitle: 'Matriks RPK Bulanan (Breakdown RPK Tahunan) — Bulan ' + mName + ' ' + idData.tahunAnggaran,
            cols: ['No', 'Upaya / Klaster', 'Kegiatan Operasional', 'Sasaran & Volume', 'Pelaksana / PJ', 'Jadwal / Tanggal', 'Lokasi', 'Target Output', 'Biaya (Rp)', 'Sumber'],
            rows: tRows
        });
    }

    blocks.push({ anchorId: 'rpkb-penutup', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sec-header">PENUTUP</div>' });
    var penBlks = parseRichTextToBlocks(rpkb.penutup, true, 'portrait');
    for (var pi = 0; pi < penBlks.length; pi++) blocks.push(penBlks[pi]);

    if (rpkb.showTtdAkhir) {
        blocks.push({
            anchorId: 'anchor-ttd', orientation: 'portrait', keepWithNext: false,
            html: '<div class="ka-end-sig-wrap">' + buildSignatureGridHtml(getPimpinanSignatureRole(idData), idData.kaPuskesmas, idData.nipKa, idData.pjJabatan, idData.pjNama, idData.pjNip, idData.kota, rpkb.tanggal) + '</div>'
        });
    }

    appendLampiransToBlocks(blocks, rpkb.lampirans, 'rpkb-lamp');

    var footLabel = scope === 'active_month'
        ? ('RPK BULANAN — ' + MONTH_FULL[monthIndices[0]].toUpperCase() + ' ' + idData.tahunAnggaran)
        : ('RPK BULANAN (' + monthIndices.length + ' BULAN TERJADWAL ' + idData.tahunAnggaran + ')');

    var bodyRes = paginateFlowBlocks(container, blocks, function (idx, o) {
        if (rpkb.showFooter) {
            return createDocPageShell({
                orientation: o, isBookFooter: true,
                footerHtml: '<span class="footer-doc-title">' + escapeHtml(footLabel + ' — ' + idData.puskesmas) + '</span><span class="footer-doc-right"><span class="footer-page-num">' + (idx + 1) + '</span></span>'
            });
        }
        return createDocPageShell({ orientation: o });
    });
    pageCount += bodyRes.pages.length;

    if (rpkb.showDaftarIsi) {
        var toc = frontEntries.slice();
        var am = bodyRes.anchorPageMap;
        for (var ti = 0; ti < monthIndices.length; ti++) {
            var mI = monthIndices[ti];
            toc.push({ rowClass: 'toc-row-bab', titleHtml: 'RPK BULAN ' + MONTH_FULL[mI].toUpperCase() + ' ' + idData.tahunAnggaran, pageText: String(am['rpkb-month-' + mI] || 1) });
        }
        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'PENUTUP', pageText: String(am['rpkb-penutup'] || 1) });
        var lamps = rpkb.lampirans || [];
        for (var li = 0; li < lamps.length; li++) {
            var lbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(li));
            toc.push({ rowClass: 'toc-row-bab', titleHtml: lbl + (lamps[li].judul ? ' &nbsp; ' + escapeHtml(lamps[li].judul.toUpperCase()) : ''), pageText: String(am['rpkb-lamp-' + li] || 1) });
        }
        pageCount += insertPaginatedTOCPages(container, bodyRes.pages[0] || null, toc, tocStartRoman);
    }

    return pageCount;
}

// ==========================================================================
// RENDERER DOKUMEN 5: PERUBAHAN RPK BULANAN (COVER, PENGESAHAN, TOC, PENUTUP)
// ==========================================================================

function renderPerubahanRpkPreview(container, idData) {
    var prb = state.perubahanRpk;
    var mIdx = prb.selectedMonth || 0;
    var mName = MONTH_FULL[mIdx];
    var orient = normalizeOrientation(prb.orientasi);
    var rows = (prb.monthsData && prb.monthsData[mIdx]) ? prb.monthsData[mIdx] : [];
    var pageCount = 0;
    var frontEntries = [];
    var romanCounter = 1;

    var totSemula = 0, totMenjadi = 0;
    for (var i = 0; i < rows.length; i++) {
        totSemula += (parseFloat(rows[i].semulaBiaya) || 0);
        totMenjadi += (parseFloat(rows[i].menjadiBiaya) || 0);
    }
    var selisih = totMenjadi - totSemula;

    if (prb.showCover) {
        container.appendChild(buildCoverPage({
            docKind: 'PERUBAHAN RPK BULANAN (' + (prb.revisiKe || 'REVISI') + ')',
            judul: prb.judul + ' — BULAN ' + mName.toUpperCase() + ' ' + idData.tahunAnggaran,
            subjudul: 'Rekam Jejak Penyesuaian Pelaksanaan Kegiatan (Semula vs Menjadi)',
            penyusun: state.ruk.penyusun
        }, idData));
        pageCount++;
    }

    if (prb.showPengesahan) {
        var pLbl = toSmallRoman(romanCounter++);
        container.appendChild(buildPengesahanPage({
            docKind: 'Perubahan RPK Bulanan (' + (prb.revisiKe || 'Revisi ke-1') + ')',
            judul: prb.judul + ' — Bulan ' + mName + ' ' + idData.tahunAnggaran,
            tanggal: prb.tanggal, showDinkes: !!prb.showTtdDinkes,
            totalInfo: rows.length + ' Kegiatan Berubah | Semula: ' + formatRupiah(totSemula) + ' → Menjadi: ' + formatRupiah(totMenjadi),
            statement: 'Dokumen Perubahan RPK Bulanan ini disusun sebagai rekam jejak akuntabel atas penyesuaian jadwal, lokasi, volume, maupun biaya kegiatan di lingkungan ' + idData.puskesmas + '.'
        }, idData, pLbl));
        frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'LEMBAR PENGESAHAN', pageText: pLbl });
        pageCount++;
    }

    var tocStartRoman = romanCounter;
    if (prb.showDaftarIsi) frontEntries.push({ rowClass: 'toc-row-bab', titleHtml: 'DAFTAR ISI', pageText: toSmallRoman(tocStartRoman) });

    var blocks = [];
    if (prb.showKop) blocks.push({ anchorId: 'anchor-kop', orientation: orient, keepWithNext: true, html: buildKopHtml(idData) });

    blocks.push({
        anchorId: prb.showKop ? '' : 'anchor-kop',
        orientation: orient, keepWithNext: true,
        html: '<div class="ka-header-title-block">' +
            '<div class="ka-header-kind">PERUBAHAN RENCANA PELAKSANAAN KEGIATAN (RPK) BULANAN</div>' +
            '<div class="ka-header-title">' + escapeHtml((prb.judul || '').trim().toUpperCase()) + ' — BULAN ' + mName.toUpperCase() + ' ' + escapeHtml(idData.tahunAnggaran) + ' (' + escapeHtml(prb.revisiKe || 'Revisi ke-1') + ')</div>' +
        '</div>'
    });

    if ((prb.dasar || '').trim()) {
        blocks.push({
            anchorId: 'perub-dasar', orientation: orient, keepWithNext: true,
            html: '<div class="tqm-highlight-box" style="margin-bottom:2.2mm;">' +
                '<div class="tqm-highlight-title">A. Dasar / Latar Belakang Kejadian Perubahan RPK Bulan ' + mName + ' ' + escapeHtml(idData.tahunAnggaran) + '</div>' +
                '<div class="tqm-highlight-body">' + escapeHtml(prb.dasar) + '</div>' +
            '</div>'
        });
    }

    if (prb.showRekapBiaya) {
        blocks.push({
            anchorId: 'perub-rekap', isTable: true, orientation: orient, tableClass: 'dense-table',
            tableTitle: 'B. Ringkasan Dampak Perubahan Anggaran (Semula vs Menjadi)',
            cols: ['Jumlah Item Berubah', 'Total Biaya Semula (RPK Awal)', 'Total Biaya Menjadi (Revisi)', 'Selisih (+/-)', 'Status Pengendalian'],
            rows: [{
                rowClass: 'total-row',
                cells: [
                    { text: rows.length + ' Kegiatan', className: 'center-cell' },
                    { text: formatRupiah(totSemula), className: 'num-cell' },
                    { text: formatRupiah(totMenjadi), className: 'num-cell' },
                    { text: (selisih >= 0 ? '+' : '') + formatRupiah(selisih), className: 'num-cell' },
                    { text: selisih === 0 ? 'Tetap (Tanpa Perubahan Pagu)' : (selisih > 0 ? 'Penambahan / Pergeseran Anggaran' : 'Efisiensi / Pengurangan Biaya'), className: 'center-cell' }
                ]
            }]
        });
    }

    var pRows = rows.map(function (r, idx) {
        var semTxt = 'Jadwal: ' + (r.semulaJadwal || '-') + '\nLokasi: ' + (r.semulaLokasi || '-') + '\nVolume: ' + (r.semulaVolume || '-') + '\nBiaya: ' + formatRupiah(r.semulaBiaya || 0);
        var menTxt = 'Jadwal: ' + (r.menjadiJadwal || '-') + '\nLokasi: ' + (r.menjadiLokasi || '-') + '\nVolume: ' + (r.menjadiVolume || '-') + '\nBiaya: ' + formatRupiah(r.menjadiBiaya || 0);
        return {
            anchorId: 'perub-row-' + idx,
            cells: [
                { text: String(idx + 1), className: 'center-cell' },
                { text: (r.upaya ? '[' + r.upaya + ']\n' : '') + (r.kegiatan || '-') + '\n(' + (r.jenisPerubahan || '-') + ')' },
                { text: semTxt },
                { text: menTxt, style: 'font-weight:bold;' },
                { text: r.alasanPerubahan || '-' },
                { text: 'Dampak: ' + (r.dampakTarget || '-') + '\nTindak Lanjut: ' + (r.tindakLanjut || '-') }
            ]
        };
    });
    if (pRows.length === 0) {
        pRows.push({ cells: [{ text: 'Belum ada catatan perubahan RPK pada Bulan ' + mName + ' ' + idData.tahunAnggaran + '.', colSpan: 6, className: 'center-cell' }] });
    }

    blocks.push({
        anchorId: 'perub-matriks', isTable: true, orientation: orient, tableClass: 'dense-table',
        tableTitle: (prb.showRekapBiaya ? 'C. ' : 'B. ') + 'Matriks Perubahan RPK Bulanan (Semula vs Menjadi) — Bulan ' + mName + ' ' + idData.tahunAnggaran,
        cols: ['No', 'Kegiatan & Jenis Perubahan', 'Rencana SEMULA (RPK Awal)', 'Rencana MENJADI (Revisi)', 'Alasan / Kejadian Faktual', 'Dampak & Tindak Lanjut Pengendalian'],
        rows: pRows
    });

    blocks.push({ anchorId: 'perub-penutup', orientation: 'portrait', keepWithNext: true, html: '<div class="ka-sec-header">' + (prb.showRekapBiaya ? 'D.' : 'C.') + ' PENUTUP</div>' });
    var penBlks = parseRichTextToBlocks(prb.penutup, true, 'portrait');
    for (var pi = 0; pi < penBlks.length; pi++) blocks.push(penBlks[pi]);

    if (prb.showTtdAkhir) {
        blocks.push({
            anchorId: 'anchor-ttd', orientation: 'portrait', keepWithNext: false,
            html: '<div class="ka-end-sig-wrap">' +
                buildSignatureGridHtml(getPimpinanSignatureRole(idData), idData.kaPuskesmas, idData.nipKa, idData.keuJabatan + ' / ' + idData.pjJabatan, idData.keuNama || idData.pjNama, idData.keuNip || idData.pjNip, idData.kota, prb.tanggal) +
                (prb.showTtdDinkes ? buildOptionalDinkesSigHtml(idData) : '') +
            '</div>'
        });
    }

    appendLampiransToBlocks(blocks, prb.lampirans, 'perub-lamp');

    var bodyRes = paginateFlowBlocks(container, blocks, function (idx, o) {
        if (prb.showFooter) {
            return createDocPageShell({
                orientation: o, isBookFooter: true,
                footerHtml: '<span class="footer-doc-title">' + escapeHtml('PERUBAHAN RPK BULANAN (' + mName.toUpperCase() + ' ' + idData.tahunAnggaran + ') — ' + idData.puskesmas) + '</span><span class="footer-doc-right"><span class="footer-page-num">' + (idx + 1) + '</span></span>'
            });
        }
        return createDocPageShell({ orientation: o });
    });
    pageCount += bodyRes.pages.length;

    if (prb.showDaftarIsi) {
        var toc = frontEntries.slice();
        var am = bodyRes.anchorPageMap;
        toc.push({ rowClass: 'toc-row-bab', titleHtml: 'A. DASAR / LATAR BELAKANG PERUBAHAN RPK', pageText: String(am['perub-dasar'] || 1) });
        if (prb.showRekapBiaya) toc.push({ rowClass: 'toc-row-bab', titleHtml: 'B. RINGKASAN DAMPAK PERUBAHAN ANGGARAN', pageText: String(am['perub-rekap'] || 1) });
        toc.push({ rowClass: 'toc-row-bab', titleHtml: (prb.showRekapBiaya ? 'C.' : 'B.') + ' MATRIKS PERUBAHAN RPK (SEMULA VS MENJADI)', pageText: String(am['perub-matriks'] || 1) });
        toc.push({ rowClass: 'toc-row-bab', titleHtml: (prb.showRekapBiaya ? 'D.' : 'C.') + ' PENUTUP', pageText: String(am['perub-penutup'] || 1) });
        var lamps = prb.lampirans || [];
        for (var li = 0; li < lamps.length; li++) {
            var lbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(li));
            toc.push({ rowClass: 'toc-row-bab', titleHtml: lbl + (lamps[li].judul ? ' &nbsp; ' + escapeHtml(lamps[li].judul.toUpperCase()) : ''), pageText: String(am['perub-lamp-' + li] || 1) });
        }
        pageCount += insertPaginatedTOCPages(container, bodyRes.pages[0] || null, toc, tocStartRoman);
    }

    return pageCount;
}

// ==========================================================================
// ZOOM PREVIEW FIT-LEBAR (ANTI-TERPOTONG KIRI) & SMART AUTO-FOCUS HIGHLIGHT
// ==========================================================================

function wrapPagesForZoom(container) {
    var pages = Array.prototype.slice.call(container.querySelectorAll(':scope > .doc-page'));
    for (var i = 0; i < pages.length; i++) {
        var pg = pages[i];
        var wrap = document.createElement('div');
        wrap.className = 'page-scale-wrap';
        container.insertBefore(wrap, pg);
        wrap.appendChild(pg);
    }
}

function applyPreviewZoom() {
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;
    var availW = Math.max(280, container.clientWidth - 46);
    var wraps = container.querySelectorAll('.page-scale-wrap');

    for (var i = 0; i < wraps.length; i++) {
        var wrap = wraps[i];
        var pg = wrap.querySelector('.doc-page');
        if (!pg) continue;
        var natW = pg.offsetWidth || 794;
        var natH = pg.offsetHeight || 1123;
        var scale = (currentPreviewZoom === 'fit') ? Math.min(1, availW / natW) : (parseFloat(currentPreviewZoom) || 1);
        pg.style.transform = (Math.abs(scale - 1) < 0.002) ? '' : ('scale(' + scale.toFixed(4) + ')');
        wrap.style.width = Math.ceil(natW * scale) + 'px';
        wrap.style.height = Math.ceil(natH * scale) + 'px';
    }
}

function focusPreviewAnchor(anchorId, smooth) {
    if (!anchorId) return false;
    var container = document.getElementById('previewAreaContainer');
    if (!container) return false;
    var target = container.querySelector('[data-anchor="' + anchorId + '"]');
    if (!target) return false;

    var cRect = container.getBoundingClientRect();
    var tRect = target.getBoundingClientRect();
    var nextTop = Math.max(0, container.scrollTop + (tRect.top - cRect.top) - 68);

    if (smooth && typeof container.scrollTo === 'function') {
        container.scrollTo({ top: nextTop, behavior: 'smooth' });
    } else {
        container.scrollTop = nextTop;
    }

    target.classList.remove('preview-active-highlight');
    void target.offsetWidth;
    target.classList.add('preview-active-highlight');

    var hintEl = document.getElementById('previewFocusHint');
    if (hintEl) {
        var labelTxt = (target.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48);
        hintEl.innerHTML = '<i class="fa-solid fa-crosshairs"></i> Menyorot: <strong>' + escapeHtml(labelTxt || anchorId) + '</strong>';
    }
    return true;
}

// ==========================================================================
// DISPATCHER PRATINJAU UTAMA (5 OUTPUT DOKUMEN DARI 6 TAB EDITOR)
// ==========================================================================

function updatePreview(focusAnchorId) {
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;

    var prevTop = container.scrollTop;
    var prevLeft = container.scrollLeft;

    container.innerHTML = '';
    var idData = getIdentityData();

    if (currentDocMode === 'tqm_analisis' || currentDocMode === 'tqm_impl') {
        totalRenderedPages = renderTqmCombinedPreview(container, idData);
    } else if (currentDocMode === 'ruk') {
        totalRenderedPages = renderRukPreview(container, idData);
    } else if (currentDocMode === 'rpk_tahunan') {
        totalRenderedPages = renderRpkTahunanPreview(container, idData);
    } else if (currentDocMode === 'rpk_bulanan') {
        totalRenderedPages = renderRpkBulananPreview(container, idData);
    } else if (currentDocMode === 'perubahan_rpk') {
        totalRenderedPages = renderPerubahanRpkPreview(container, idData);
    }

    wrapPagesForZoom(container);
    applyPreviewZoom();

    var targetAnchor = (typeof focusAnchorId === 'string' && focusAnchorId) ? focusAnchorId : '';
    if (targetAnchor) {
        if (!focusPreviewAnchor(targetAnchor, false)) {
            container.scrollTop = prevTop;
            container.scrollLeft = prevLeft;
        }
    } else {
        container.scrollTop = prevTop;
        container.scrollLeft = prevLeft;
    }

    var landCount = container.querySelectorAll('.doc-page.is-landscape').length;
    var badgeEl = document.getElementById('pageSummaryBadge');
    if (badgeEl) {
        var modeLabels = {
            tqm_analisis: 'Dok. 1: Analisis & Impl. TQM',
            tqm_impl: 'Dok. 1: Analisis & Impl. TQM',
            ruk: 'Dok. 2: RUK',
            rpk_tahunan: 'Dok. 3: RPK Tahunan',
            rpk_bulanan: 'Dok. 4: RPK Bulanan',
            perubahan_rpk: 'Dok. 5: Perubahan RPK'
        };
        var fontInfo = (FONT_FAMILIES[currentFontFamily] || FONT_FAMILIES.arial).label + ' ' + currentFontSize + 'pt';
        var landInfo = landCount > 0 ? (' &bull; ' + landCount + ' Land.') : '';
        var spInfo = 'Spasi ' + (LINE_SPACINGS[currentLineSpacing] ? LINE_SPACINGS[currentLineSpacing].label : '1,15');
        badgeEl.innerHTML = '<i class="fa-solid fa-layer-group"></i> ' + totalRenderedPages +
            ' Hal. (' + (modeLabels[currentDocMode] || 'TQM') + ' &bull; ' + PAPER_SIZES[currentPaperSize].label + landInfo + ' &bull; ' + fontInfo + ' &bull; ' + spInfo + ')';
    }
}
