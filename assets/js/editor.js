/* Units, page drafts, thumbnails, geometry, rendering and undo. */

// --- Unit Conversion Helpers ---
function ptToUnit(pt, unit = state.unit) {
  if (unit === 'in') return pt / PT_PER_INCH;
  if (unit === 'mm') return (pt / PT_PER_INCH) * MM_PER_INCH;
  return pt;
}

function unitToPt(val, unit = state.unit) {
  if (unit === 'in') return val * PT_PER_INCH;
  if (unit === 'mm') return (val / MM_PER_INCH) * PT_PER_INCH;
  return val;
}

function formatDim(pt, unit = state.unit, includeUnit = true) {
  const v = ptToUnit(pt, unit);
  if (unit === 'in') return `${v.toFixed(2)}${includeUnit ? '"' : ''}`;
  if (unit === 'mm') return `${v.toFixed(1)}${includeUnit ? ' mm' : ''}`;
  return `${Math.round(v)}${includeUnit ? ' pt' : ''}`;
}

function formatInputVal(pt, unit = state.unit) {
  const v = ptToUnit(pt, unit);
  if (unit === 'in') return Number(v.toFixed(3));
  if (unit === 'mm') return Number(v.toFixed(1));
  return Math.round(v);
}

// --- Load Active Page Config into Inspector Draft ---
function loadPageIntoDraft(pageIndex) {
  const p = state.pages[pageIndex];
  if (!p) return;
  state.draft = {
    widthPt: p.targetWidthPt,
    heightPt: p.targetHeightPt,
    contentXPt: p.contentXPt,
    contentYPt: p.contentYPt,
    contentWPt: p.contentWPt,
    contentHPt: p.contentHPt,
    scalingMode: p.scalingMode,
    anchor: p.anchor
  };
  syncInspectorInputsFromDraft();
}

function syncInspectorInputsFromDraft(skip) {
  if (skip !== els.inputWidth) els.inputWidth.value = formatInputVal(state.draft.widthPt);
  if (skip !== els.inputHeight) els.inputHeight.value = formatInputVal(state.draft.heightPt);
  if (skip !== els.inputContentX) els.inputContentX.value = formatInputVal(state.draft.contentXPt);
  if (skip !== els.inputContentY) els.inputContentY.value = formatInputVal(state.draft.contentYPt);
  if (skip !== els.inputContentW) els.inputContentW.value = formatInputVal(state.draft.contentWPt);
  if (skip !== els.inputContentH) els.inputContentH.value = formatInputVal(state.draft.contentHPt);

}

// --- Helper to recalculate content box when applying an auto-fit preset ---
function applyAutoFitToDraft(mode = state.draft.scalingMode, anchor = state.draft.anchor) {
  const page = state.pages[state.activePageIndex];
  if (!page) return;
  const placement = computeContentPlacement(
    page.origWidthPt,
    page.origHeightPt,
    state.draft.widthPt,
    state.draft.heightPt,
    mode,
    anchor
  );
  state.draft.scalingMode = mode;
  state.draft.anchor = anchor;
  state.draft.contentXPt = placement.x;
  state.draft.contentYPt = placement.y;
  state.draft.contentWPt = placement.drawW;
  state.draft.contentHPt = placement.drawH;
}

// --- Populate "Match Size to Another Page" Dropdown ---
function populateMatchPageDropdown() {
  const previous = els.matchPageSelect.value;
  els.matchPageSelect.innerHTML = '';
  state.pages.forEach((p, idx) => {
    const opt = document.createElement('option');
    opt.value = idx;
    const wStr = formatDim(p.targetWidthPt);
    const hStr = formatDim(p.targetHeightPt);
    opt.textContent = `Page ${idx + 1} (${wStr} × ${hStr})${idx === state.activePageIndex ? ' [Current]' : ''}`;
    els.matchPageSelect.appendChild(opt);
  });
  const other = state.pages.find(page => page.pageIndex !== state.activePageIndex);
  if (previous && Number(previous) !== state.activePageIndex && state.pages[Number(previous)]) {
    els.matchPageSelect.value = previous;
  } else if (other) {
    els.matchPageSelect.value = other.pageIndex;
  }

}

// --- Render Left Sidebar Thumbnails ---
function renderThumbnails() {
  els.pageThumbnailsList.innerHTML = '';

  state.pages.forEach((p, idx) => {
    const isActive = idx === state.activePageIndex;
    const isSelected = state.selectedPageIndices.has(idx);

    const card = document.createElement('div');
    card.dataset.active = String(isActive);
    card.dataset.pageIndex = idx;
    card.dataset.selected = String(isSelected);
    card.className = `page-card group relative rounded-xl p-2.5 border transition cursor-pointer shrink-0 w-44 lg:w-full flex flex-col gap-2 ${
      isActive
        ? 'bg-indigo-500/10 border-indigo-500 ring-1 ring-indigo-500/40'
        : isSelected
          ? 'bg-indigo-500/5 border-indigo-400/50'
          : 'bg-slate-50 dark:bg-studio-850 border-slate-200 dark:border-studio-800 hover:border-slate-300 dark:hover:border-studio-700'
    }`;

    // Top row: Checkbox + Page number + Modified badge
    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-1';
    header.innerHTML = `
      <div class="flex items-center gap-1.5">
        <input type="checkbox" ${isSelected ? 'checked' : ''} class="page-select-cb rounded border-slate-300 dark:border-studio-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer" />
        <span class="text-xs font-semibold text-slate-800 dark:text-slate-100">Page ${idx + 1}</span>
      </div>
      ${p.modified
        ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">Resized</span>`
        : `<span class="text-[10px] font-mono text-slate-400">Orig</span>`
      }
    `;

    // Thumbnail preview box proportional to page aspect ratio
    const thumbWrapper = document.createElement('div');
    thumbWrapper.className = 'h-24 w-full bg-slate-200/60 dark:bg-studio-950/70 rounded-lg flex items-center justify-center p-2 overflow-hidden';

    const thumbCanvas = document.createElement('canvas');
    const aspect = p.targetWidthPt / p.targetHeightPt;
    let tw = 68 * aspect;
    let th = 68;
    if (tw > 110) {
      tw = 110;
      th = 110 / aspect;
    }
    thumbCanvas.width = Math.max(1, Math.round(tw * 2));
    thumbCanvas.height = Math.max(1, Math.round(th * 2));
    thumbCanvas.style.width = `${Math.round(tw)}px`;
    thumbCanvas.style.height = `${Math.round(th)}px`;
    thumbCanvas.className = 'bg-white shadow-sm rounded-[2px] object-contain';
    const tCtx = thumbCanvas.getContext('2d');
    tCtx.fillStyle = '#fff';
    tCtx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
    const sx = thumbCanvas.width / p.targetWidthPt;
    const sy = thumbCanvas.height / p.targetHeightPt;
    tCtx.drawImage(p.previewCanvas, p.contentXPt * sx, p.contentYPt * sy, p.contentWPt * sx, p.contentHPt * sy);
    thumbWrapper.appendChild(thumbCanvas);

    // Dimensions footer
    const dimsFooter = document.createElement('div');
    dimsFooter.className = 'flex flex-col gap-0.5 text-[11px] font-mono';
    const curDimStr = `${formatDim(p.targetWidthPt)} × ${formatDim(p.targetHeightPt)}`;
    const origDimStr = `${formatDim(p.origWidthPt)} × ${formatDim(p.origHeightPt)}`;

    dimsFooter.innerHTML = `
      <div class="flex items-center justify-between text-slate-700 dark:text-slate-200 font-semibold">
        <span>${curDimStr}</span>
        <span class="text-[10px] text-slate-400">${Math.round(p.targetWidthPt)}×${Math.round(p.targetHeightPt)}pt</span>
      </div>
      ${p.modified ? `<div class="text-[10px] text-amber-600 dark:text-amber-400">Was: ${origDimStr}</div>` : ''}
    `;

    card.appendChild(header);
    card.appendChild(thumbWrapper);
    card.appendChild(dimsFooter);

    // Checkbox multi-select handler
    const cb = header.querySelector('.page-select-cb');
    cb.addEventListener('click', (e) => {
      e.stopPropagation();
      if (cb.checked) {
        state.selectedPageIndices.add(idx);
      } else if (state.selectedPageIndices.size > 1) {
        state.selectedPageIndices.delete(idx);
      } else {
        cb.checked = true;
      }
      renderThumbnails();
      syncInspectorInputsFromDraft();
    });

    // Card click selects active page
    card.addEventListener('click', (e) => {
      if (e.shiftKey || e.metaKey || e.ctrlKey) {
        if (state.selectedPageIndices.has(idx) && state.selectedPageIndices.size > 1) {
          state.selectedPageIndices.delete(idx);
        } else {
          state.selectedPageIndices.add(idx);
        }
      } else {
        state.selectedPageIndices = new Set([idx]);
      }
      activatePage(idx);
    });

    els.pageThumbnailsList.appendChild(card);
  });
}

// --- Compute Content Placement Rect inside Target Canvas (in Points) ---
function computeContentPlacement(origW, origH, targetW, targetH, mode, anchor) {
  let drawW = origW;
  let drawH = origH;

  if (mode === 'fit') {
    const scale = Math.min(targetW / origW, targetH / origH);
    drawW = origW * scale;
    drawH = origH * scale;
  } else if (mode === 'fill_crop') {
    const scale = Math.max(targetW / origW, targetH / origH);
    drawW = origW * scale;
    drawH = origH * scale;
  } else if (mode === 'stretch') {
    drawW = targetW;
    drawH = targetH;
  } else if (mode === 'keep') {
    drawW = origW;
    drawH = origH;
  }

  // Compute X offset (top-left coordinate system for DOM preview)
  let x = 0;
  if (anchor.includes('center') && !anchor.includes('left') && !anchor.includes('right')) {
    x = (targetW - drawW) / 2;
  } else if (anchor === 'center') {
    x = (targetW - drawW) / 2;
  } else if (anchor.includes('right')) {
    x = targetW - drawW;
  } else {
    x = 0;
  }

  // Compute Y offset (top-left coordinate system for DOM preview)
  let y = 0;
  if (anchor.startsWith('center') || anchor === 'center') {
    y = (targetH - drawH) / 2;
  } else if (anchor.startsWith('bottom')) {
    y = targetH - drawH;
  } else {
    y = 0;
  }

  return { x, y, drawW, drawH };
}

// --- Render Center Visual Workspace & Inch Rulers ---
function activatePage(index, reveal = false) {
  state.activePageIndex = index;
  setPhotoSelected(false);
  loadPageIntoDraft(index);
  renderThumbnails();
  populateMatchPageDropdown();
  renderActiveStage();
  if (reveal) els.pageThumbnailsList.querySelector(`[data-page-index="${index}"]`)
    ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

const grips = [...document.querySelectorAll('.content-resize-handle')];
const artwork = document.getElementById('pageArtwork');
const selectionFrame = document.getElementById('orangeSelectionFrame');
let displayedPreview;

function setPhotoSelected(selected) {
  photoSelected = selected;
  els.scaledContentLayer.hidden = !selected;
  if (selected) positionSelection();
  else if (document.activeElement === els.scaledContentLayer) els.scaledContentLayer.blur();
}

function positionSelection() {
  if (!photoSelected || !state.pages.length) return;
  const stage = els.stageContainer.getBoundingClientRect();
  const page = els.targetPageBox.getBoundingClientRect();
  const art = artwork.getBoundingClientRect();
  const inset = 12;
  for (const grip of grips) {
    const x = art.left + art.width * Number(grip.dataset.x);
    const y = art.top + art.height * Number(grip.dataset.y);
    const visibleX = Math.min(stage.right - inset, Math.max(stage.left + inset, x));
    const visibleY = Math.min(stage.bottom - inset, Math.max(stage.top + inset, y));
    grip.style.left = `${visibleX - page.left}px`;
    grip.style.top = `${visibleY - page.top}px`;
    grip.classList.toggle('at-stage-edge', Math.abs(x - visibleX) > 1 || Math.abs(y - visibleY) > 1);
  }
}

function renderActiveStage() {
  const page = state.pages[state.activePageIndex];
  if (!page) return;

  const origW = page.origWidthPt;
  const origH = page.origHeightPt;
  const targetW = Math.max(36, state.draft.widthPt);
  const targetH = Math.max(36, state.draft.heightPt);

  // Determine pixel-per-point display scale so canvas fits comfortably in center stage
  const stageRect = els.stageContainer.getBoundingClientRect();
  const availW = Math.max(80, stageRect.width - 110);
  const availH = Math.max(80, stageRect.height - 130);

  const maxBoxW = Math.max(targetW, origW);
  const maxBoxH = Math.max(targetH, origH);

  const basePxPerPt = Math.min(availW / maxBoxW, availH / maxBoxH);
  const pxPerPt = basePxPerPt * state.zoomMultiplier;

  const boxWidthPx = Math.round(targetW * pxPerPt);
  const boxHeightPx = Math.round(targetH * pxPerPt);

  // Size target canvas box
  els.targetPageBox.style.width = `${boxWidthPx}px`;
  els.targetPageBox.style.height = `${boxHeightPx}px`;

  if (displayedPreview !== page.previewCanvas) {
    const destCanvas = els.activePageRenderCanvas;
    destCanvas.width = page.previewCanvas.width;
    destCanvas.height = page.previewCanvas.height;
    destCanvas.getContext('2d').drawImage(page.previewCanvas, 0, 0);
    displayedPreview = page.previewCanvas;
  }

  for (const layer of [artwork, selectionFrame]) {
    layer.style.left = `${state.draft.contentXPt * pxPerPt}px`;
    layer.style.top = `${state.draft.contentYPt * pxPerPt}px`;
    layer.style.width = `${state.draft.contentWPt * pxPerPt}px`;
    layer.style.height = `${state.draft.contentHPt * pxPerPt}px`;
  }

  // Original Ghost Outline
  if (els.toggleOriginalGhost.checked) {
    els.originalGhostBox.classList.remove('hidden');
    els.originalGhostBox.style.width = `${origW * pxPerPt}px`;
    els.originalGhostBox.style.height = `${origH * pxPerPt}px`;
    els.originalGhostLabel.textContent = `Orig Canvas: ${formatDim(origW)} × ${formatDim(origH)}`;
  } else {
    els.originalGhostBox.classList.add('hidden');
  }

  // Render Top & Left Inch Rulers
  renderRulers(targetW, targetH, pxPerPt);

  // Update Header & Readout Badges
  els.activePageLabel.textContent = `Page ${state.activePageIndex + 1} of ${state.pages.length}`;
  const targetStr = `${formatDim(targetW)} × ${formatDim(targetH)}`;
  const contentStr = `${formatDim(state.draft.contentWPt)} × ${formatDim(state.draft.contentHPt)}`;
  els.readoutTargetSize.textContent = targetStr;
  els.readoutContentSize.textContent = contentStr;
  els.readoutScaleFactor.textContent = `Pos: (${formatDim(state.draft.contentXPt)}, ${formatDim(state.draft.contentYPt)})`;

  const isChanged = Math.abs(targetW - origW) > 0.5 ||
                    Math.abs(targetH - origH) > 0.5 ||
                    Math.abs(state.draft.contentXPt) > 0.5 ||
                    Math.abs(state.draft.contentYPt) > 0.5 ||
                    Math.abs(state.draft.contentWPt - origW) > 0.5 ||
                    Math.abs(state.draft.contentHPt - origH) > 0.5;
  if (isChanged) {
    els.dimensionDeltaBadge.classList.remove('hidden');
    els.dimensionDeltaBadge.classList.add('inline-flex');
    els.dimensionDeltaBadge.textContent = `Canvas: ${formatDim(origW)} → ${formatDim(targetW)}`;
  } else {
    els.dimensionDeltaBadge.classList.add('hidden');
    els.dimensionDeltaBadge.classList.remove('inline-flex');
  }

  els.zoomLevelText.textContent = state.zoomMultiplier === 1 ? 'Fit' : `${Math.round(state.zoomMultiplier * 100)}%`;
  positionSelection();
}

function renderRulers(targetWPt, targetHPt, pxPerPt) {
  const widthIn = targetWPt / PT_PER_INCH;
  const heightIn = targetHPt / PT_PER_INCH;
  const pxPerInch = PT_PER_INCH * pxPerPt;

  // Top Ruler
  els.topRuler.style.width = `${Math.round(targetWPt * pxPerPt)}px`;
  els.topRuler.style.marginLeft = '34px'; // offset for left ruler width + margin
  let topHtml = '';
  const maxTickX = Math.ceil(widthIn * 4);
  for (let q = 0; q <= maxTickX; q++) {
    const inchVal = q / 4;
    if (inchVal > widthIn + 0.01) break;
    const leftPx = inchVal * pxPerInch;
    const isWhole = q % 4 === 0;
    const isHalf = q % 2 === 0 && !isWhole;
    const tickH = isWhole ? 'h-3' : isHalf ? 'h-2' : 'h-1';
    topHtml += `<div style="left:${leftPx}px" class="absolute bottom-0 border-l border-slate-400/70 dark:border-slate-500 ${tickH}"></div>`;
    if (isWhole && (pxPerInch > 26 || q % 8 === 0)) {
      topHtml += `<span style="left:${leftPx + 3}px" class="absolute top-0.5 text-[9px] leading-none">${inchVal}"</span>`;
    }
  }
  els.topRuler.innerHTML = topHtml;

  // Left Ruler
  els.leftRuler.style.height = `${Math.round(targetHPt * pxPerPt)}px`;
  let leftHtml = '';
  const maxTickY = Math.ceil(heightIn * 4);
  for (let q = 0; q <= maxTickY; q++) {
    const inchVal = q / 4;
    if (inchVal > heightIn + 0.01) break;
    const topPx = inchVal * pxPerInch;
    const isWhole = q % 4 === 0;
    const isHalf = q % 2 === 0 && !isWhole;
    const tickW = isWhole ? 'w-3' : isHalf ? 'w-2' : 'w-1';
    leftHtml += `<div style="top:${topPx}px" class="absolute right-0 border-t border-slate-400/70 dark:border-slate-500 ${tickW}"></div>`;
    if (isWhole && (pxPerInch > 26 || q % 8 === 0)) {
      leftHtml += `<span style="top:${topPx + 2}px" class="absolute left-0.5 text-[9px] leading-none">${inchVal}"</span>`;
    }
  }
  els.leftRuler.innerHTML = leftHtml;
}

// --- History / Undo Snapshot ---
function pushUndoSnapshot() {
  const snap = state.pages.map(p => ({
    pageIndex: p.pageIndex,
    targetWidthPt: p.targetWidthPt,
    targetHeightPt: p.targetHeightPt,
    contentXPt: p.contentXPt,
    contentYPt: p.contentYPt,
    contentWPt: p.contentWPt,
    contentHPt: p.contentHPt,
    scalingMode: p.scalingMode,
    anchor: p.anchor,
    modified: p.modified
  }));
  state.history.push(snap);
  if (state.history.length > 25) state.history.shift();
  updateUndoButton();
}

function updateUndoButton() {
  els.btnUndo.disabled = busy || state.history.length === 0;
}

function updateDocumentActions() {
  els.btnExportPdf.disabled = busy || !state.pages.length;
  els.btnResetAll.disabled = busy || !state.pages.length;
  els.inspectorControlsBody.inert = busy || !state.pages.length;
  updateUndoButton();
}

function undoLastChange() {
  if (state.history.length === 0) return;
  const snap = state.history.pop();
  snap.forEach(item => {
    const p = state.pages[item.pageIndex];
    if (p) {
      p.targetWidthPt = item.targetWidthPt;
      p.targetHeightPt = item.targetHeightPt;
      p.contentXPt = item.contentXPt;
      p.contentYPt = item.contentYPt;
      p.contentWPt = item.contentWPt;
      p.contentHPt = item.contentHPt;
      p.scalingMode = item.scalingMode;
      p.anchor = item.anchor;
      p.modified = item.modified;
    }
  });
  loadPageIntoDraft(state.activePageIndex);
  renderThumbnails();
  populateMatchPageDropdown();
  renderActiveStage();
  updateUndoButton();
  showToast('Reverted last change', 'info');
}

function savePageEdits(indices = [state.activePageIndex]) {
  const draft = state.draft;
  const values = {
    targetWidthPt: draft.widthPt,
    targetHeightPt: draft.heightPt,
    contentXPt: draft.contentXPt,
    contentYPt: draft.contentYPt,
    contentWPt: draft.contentWPt,
    contentHPt: draft.contentHPt,
    scalingMode: draft.scalingMode,
    anchor: draft.anchor
  };
  const pages = indices.map(index => state.pages[index]).filter(Boolean);
  const fields = Object.keys(values);
  if (!pages.some(page => fields.some(field => page[field] !== values[field]))) return;

  if (!editSession?.saved) {
    pushUndoSnapshot();
    if (editSession) editSession.saved = true;
  }
  for (const page of pages) {
    Object.assign(page, values);
    page.modified = Math.abs(page.targetWidthPt - page.origWidthPt) > .001 ||
      Math.abs(page.targetHeightPt - page.origHeightPt) > .001 ||
      Math.abs(page.contentXPt) > .001 || Math.abs(page.contentYPt) > .001 ||
      Math.abs(page.contentWPt - page.origWidthPt) > .001 ||
      Math.abs(page.contentHPt - page.origHeightPt) > .001;
  }
  clearTimeout(pageRefreshTimer);
  pageRefreshTimer = setTimeout(() => {
    renderThumbnails();
    populateMatchPageDropdown();
  }, 140);
}

function renderEdit() {
  savePageEdits();
  renderActiveStage();
}
