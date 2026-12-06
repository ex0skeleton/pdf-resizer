/* Input, keyboard, pointer, drag and resize handlers. */

// --- Initialize All UI Event Listeners ---
function initEvents() {
  const pagesPanel = document.getElementById('pagesPanel');
  const previewPanel = document.getElementById('previewPanel');
  function updateControl(event) {
    if (pagesPanel.contains(event.target)) els.dropZone.dataset.control = 'pages';
    else if (previewPanel.contains(event.target)) els.dropZone.dataset.control = 'preview';
    else if (event.target.closest('#resizeInspector')) els.dropZone.dataset.control = 'inspector';
  }
  document.addEventListener('pointerdown', updateControl, true);
  document.addEventListener('focusin', updateControl);
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  document.addEventListener('keydown', unlockAudio, { once: true });
  document.addEventListener('click', event => {
    const button = event.target.closest('button, label[for="pdfFileInput"], .page-card, #toggleSnapGuides, #toggleOriginalGhost');
    if (button && !button.disabled && button !== els.btnExportPdf) playSound('toggle-on');
  }, true);
  const help = document.getElementById('helpDialog');
  document.getElementById('helpButton').addEventListener('click', () => help.showModal());
  help.addEventListener('click', event => {
    if (event.target === help) {
      const bounds = help.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) help.close();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      setPhotoSelected(false);
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) ||
        els.dropZone.dataset.control !== 'pages' || help.open || busy ||
        event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest('input:not([type="checkbox"]), select, textarea, [contenteditable="true"]')) return;
    const count = state.pages.length;
    if (count < 2) return;
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    const next = (state.activePageIndex + direction + count) % count;
    if (state.selectedPageIndices.size === 1) state.selectedPageIndices = new Set([next]);
    event.preventDefault();
    activatePage(next, true);
  });

  // File Input Upload
  els.pdfFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const arrayBuf = await file.arrayBuffer();
    await loadPdfFromBytes(new Uint8Array(arrayBuf), file.name);
    e.target.value = '';
  });

  // Drag & Drop PDF File onto Window
  let dragCounter = 0;
  window.addEventListener('dragenter', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
      dragCounter++;
      els.dragOverlay.classList.remove('hidden');
    }
  });
  window.addEventListener('dragleave', () => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) els.dragOverlay.classList.add('hidden');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    dragCounter = 0;
    els.dragOverlay.classList.add('hidden');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showToast('Please drop a valid .PDF file.', 'warning');
      return;
    }
    const arrayBuf = await file.arrayBuffer();
    await loadPdfFromBytes(new Uint8Array(arrayBuf), file.name);
  });

  // Unit Switcher (in / mm / pt)
  document.querySelectorAll('.unit-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.unit = btn.dataset.unit;
      positionUnitPill();
      document.querySelectorAll('.unit-label').forEach(el => {
        el.textContent = state.unit;
      });
      syncInspectorInputsFromDraft();
      renderThumbnails();
      populateMatchPageDropdown();
      renderActiveStage();
    });
  });

  // Aspect Ratio Lock Toggle
  els.btnAspectLock.addEventListener('click', () => {
    state.aspectLocked = !state.aspectLocked;
    els.btnAspectLock.setAttribute('aria-pressed', String(state.aspectLocked));
    els.btnAspectLock.title = state.aspectLocked ? 'Canvas dimensions linked' : 'Canvas dimensions unlinked';
  });

  for (const input of els.inspectorControlsBody.querySelectorAll('input[type="number"]')) {
    input.addEventListener('focus', () => { editSession = { saved: false }; });
    input.addEventListener('blur', () => {
      editSession = null;
      syncInspectorInputsFromDraft();
    });
  }

  // Width & Height Input Live Updates (Target Canvas)
  els.inputWidth.addEventListener('input', () => {
    const val = parseFloat(els.inputWidth.value);
    if (!val || val <= 0) return;
    const ratio = state.draft.heightPt / state.draft.widthPt;

    state.draft.widthPt = Math.max(36, unitToPt(val), state.aspectLocked ? 36 / ratio : 0);
    if (state.aspectLocked) {
      state.draft.heightPt = state.draft.widthPt * ratio;
      els.inputHeight.value = formatInputVal(state.draft.heightPt);
    }
    if (state.draft.scalingMode !== 'custom') {
      applyAutoFitToDraft(state.draft.scalingMode, state.draft.anchor);
      syncInspectorInputsFromDraft(document.activeElement);
    }
    renderEdit();
  });

  els.inputHeight.addEventListener('input', () => {
    const val = parseFloat(els.inputHeight.value);
    if (!val || val <= 0) return;
    const ratio = state.draft.widthPt / state.draft.heightPt;

    state.draft.heightPt = Math.max(36, unitToPt(val), state.aspectLocked ? 36 / ratio : 0);
    if (state.aspectLocked) {
      state.draft.widthPt = state.draft.heightPt * ratio;
      els.inputWidth.value = formatInputVal(state.draft.widthPt);
    }
    if (state.draft.scalingMode !== 'custom') {
      applyAutoFitToDraft(state.draft.scalingMode, state.draft.anchor);
      syncInspectorInputsFromDraft(document.activeElement);
    }
    renderEdit();
  });

  // Orange Selection Direct Numeric Inputs (X, Y, Content Width, Content Height)
  els.inputContentX.addEventListener('input', () => {
    const val = parseFloat(els.inputContentX.value);
    if (Number.isNaN(val)) return;
    state.draft.contentXPt = unitToPt(val);
    state.draft.scalingMode = 'custom';
    renderEdit();
  });

  els.inputContentY.addEventListener('input', () => {
    const val = parseFloat(els.inputContentY.value);
    if (Number.isNaN(val)) return;
    state.draft.contentYPt = unitToPt(val);
    state.draft.scalingMode = 'custom';
    renderEdit();
  });

  els.inputContentW.addEventListener('input', () => {
    const val = parseFloat(els.inputContentW.value);
    if (!val || val <= 0) return;
    const ratio = state.draft.contentHPt / state.draft.contentWPt;
    state.draft.contentWPt = unitToPt(val);
    if (state.aspectLocked) {
      state.draft.contentHPt = state.draft.contentWPt * ratio;
      els.inputContentH.value = formatInputVal(state.draft.contentHPt);
    }
    state.draft.scalingMode = 'custom';
    renderEdit();
  });

  els.inputContentH.addEventListener('input', () => {
    const val = parseFloat(els.inputContentH.value);
    if (!val || val <= 0) return;
    const ratio = state.draft.contentWPt / state.draft.contentHPt;
    state.draft.contentHPt = unitToPt(val);
    if (state.aspectLocked) {
      state.draft.contentWPt = state.draft.contentHPt * ratio;
      els.inputContentW.value = formatInputVal(state.draft.contentWPt);
    }
    state.draft.scalingMode = 'custom';
    renderEdit();
  });

  // Quick Presets (in inches)
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const wIn = parseFloat(btn.dataset.presetW);
      const hIn = parseFloat(btn.dataset.presetH);
      state.draft.widthPt = wIn * PT_PER_INCH;
      state.draft.heightPt = hIn * PT_PER_INCH;
      if (state.draft.scalingMode !== 'custom') {
        applyAutoFitToDraft(state.draft.scalingMode, state.draft.anchor);
      }
      syncInspectorInputsFromDraft();
      renderEdit();
    });
  });

  // Match Page Size (Exact Width & Height)
  els.btnApplyMatchPage.addEventListener('click', () => {
    const targetIdx = parseInt(els.matchPageSelect.value, 10);
    const refPage = state.pages[targetIdx];
    if (!refPage) return;
    state.draft.widthPt = refPage.targetWidthPt;
    state.draft.heightPt = refPage.targetHeightPt;
    if (state.draft.scalingMode !== 'custom') {
      applyAutoFitToDraft(state.draft.scalingMode, state.draft.anchor);
    }
    syncInspectorInputsFromDraft();
    renderEdit();
    showToast(`Matched Page ${targetIdx + 1} size (${formatDim(refPage.targetWidthPt)} × ${formatDim(refPage.targetHeightPt)})`, 'info');
  });

  // Match Width Only
  els.btnMatchWidthOnly.addEventListener('click', () => {
    const targetIdx = parseInt(els.matchPageSelect.value, 10);
    const refPage = state.pages[targetIdx];
    const curPage = state.pages[state.activePageIndex];
    if (!refPage || !curPage) return;

    const aspect = curPage.origHeightPt / curPage.origWidthPt;
    state.draft.widthPt = refPage.targetWidthPt;
    state.draft.heightPt = refPage.targetWidthPt * aspect;
    if (state.draft.scalingMode !== 'custom') {
      applyAutoFitToDraft(state.draft.scalingMode, state.draft.anchor);
    }
    syncInspectorInputsFromDraft();
    renderEdit();
    showToast(`Matched width to ${formatDim(refPage.targetWidthPt)} (aspect preserved)`, 'info');
  });

  // Auto-Fit Photo Presets
  document.querySelectorAll('.fit-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.fitPreset;
      applyAutoFitToDraft(mode, 'center');
      syncInspectorInputsFromDraft();
      renderEdit();
    });
  });

  // Quick Align Photo on Canvas Buttons
  document.querySelectorAll('.quick-align-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const align = btn.dataset.align;
      if (align === 'left') state.draft.contentXPt = 0;
      if (align === 'center-h') state.draft.contentXPt = (state.draft.widthPt - state.draft.contentWPt) / 2;
      if (align === 'right') state.draft.contentXPt = state.draft.widthPt - state.draft.contentWPt;
      if (align === 'top') state.draft.contentYPt = 0;
      if (align === 'center-v') state.draft.contentYPt = (state.draft.heightPt - state.draft.contentHPt) / 2;
      if (align === 'bottom') state.draft.contentYPt = state.draft.heightPt - state.draft.contentHPt;
      state.draft.scalingMode = 'custom';
      syncInspectorInputsFromDraft();
      renderEdit();
    });
  });

  // =========================================================================
  // FREE DRAG & CORNER RESIZE FOR THE ORANGE SELECTION BOX INSIDE THE CANVAS
  // =========================================================================
  let contentInteractionMode = null; // 'move' | 'nw' | 'ne' | 'sw' | 'se'
  let contentStartClientX = 0;
  let contentStartClientY = 0;
  let contentStartXPt = 0;
  let contentStartYPt = 0;
  let contentStartWPt = 0;
  let contentStartHPt = 0;

  const hideSnapGuides = () => {
    els.snapGuideV.classList.add('hidden');
    els.snapGuideH.classList.add('hidden');
  };

  const startContentInteraction = (mode, clientX, clientY) => {
    contentInteractionMode = mode;
    contentStartClientX = clientX;
    contentStartClientY = clientY;
    contentStartXPt = state.draft.contentXPt;
    contentStartYPt = state.draft.contentYPt;
    contentStartWPt = state.draft.contentWPt;
    contentStartHPt = state.draft.contentHPt;
    editSession = { saved: false };
  };

  const moveContentInteraction = (clientX, clientY, shiftHeld = false) => {
    if (!contentInteractionMode) return;
    state.draft.scalingMode = 'custom';
    const boxWidthPx = parseFloat(els.targetPageBox.style.width) || 300;
    const pxPerPt = boxWidthPx / state.draft.widthPt;
    const dxPt = (clientX - contentStartClientX) / pxPerPt;
    const dyPt = (clientY - contentStartClientY) / pxPerPt;

    const canvasW = state.draft.widthPt;
    const canvasH = state.draft.heightPt;

    if (contentInteractionMode === 'move') {
      let nextX = contentStartXPt + dxPt;
      let nextY = contentStartYPt + dyPt;

      // Keep at least 0.25" inside the canvas so the orange box is never lost off-screen
      const minVisiblePt = 18;
      nextX = Math.max(-state.draft.contentWPt + minVisiblePt, Math.min(canvasW - minVisiblePt, nextX));
      nextY = Math.max(-state.draft.contentHPt + minVisiblePt, Math.min(canvasH - minVisiblePt, nextY));

      // Smart Magnetic Snapping to Canvas Edges & Center (unless Shift is held)
      const useSnap = els.toggleSnapGuides.checked && !shiftHeld;
      const snapThresholdPt = 8 / pxPerPt; // 8 screen pixels tolerance
      let snappedV = null;
      let snappedH = null;

      if (useSnap) {
        const centerX = (canvasW - state.draft.contentWPt) / 2;
        const rightX = canvasW - state.draft.contentWPt;
        if (Math.abs(nextX - 0) < snapThresholdPt) {
          nextX = 0;
          snappedV = 0;
        } else if (Math.abs(nextX - centerX) < snapThresholdPt) {
          nextX = centerX;
          snappedV = canvasW / 2;
        } else if (Math.abs(nextX - rightX) < snapThresholdPt) {
          nextX = rightX;
          snappedV = canvasW;
        }

        const centerY = (canvasH - state.draft.contentHPt) / 2;
        const bottomY = canvasH - state.draft.contentHPt;
        if (Math.abs(nextY - 0) < snapThresholdPt) {
          nextY = 0;
          snappedH = 0;
        } else if (Math.abs(nextY - centerY) < snapThresholdPt) {
          nextY = centerY;
          snappedH = canvasH / 2;
        } else if (Math.abs(nextY - bottomY) < snapThresholdPt) {
          nextY = bottomY;
          snappedH = canvasH;
        }
      }

      if (snappedV !== null) {
        els.snapGuideV.classList.remove('hidden');
        els.snapGuideV.style.left = `${Math.min(boxWidthPx - 1, Math.max(0, snappedV * pxPerPt))}px`;
      } else {
        els.snapGuideV.classList.add('hidden');
      }

      if (snappedH !== null) {
        const boxHeightPx = parseFloat(els.targetPageBox.style.height) || 300;
        els.snapGuideH.classList.remove('hidden');
        els.snapGuideH.style.top = `${Math.min(boxHeightPx - 1, Math.max(0, snappedH * pxPerPt))}px`;
      } else {
        els.snapGuideH.classList.add('hidden');
      }

      state.draft.contentXPt = nextX;
      state.draft.contentYPt = nextY;
    } else {
      hideSnapGuides();
      const west = contentInteractionMode.includes('w');
      const east = contentInteractionMode.includes('e');
      const north = contentInteractionMode.includes('n');
      const south = contentInteractionMode.includes('s');
      const horizontal = east || west;
      const vertical = north || south;
      const ratio = contentStartHPt / contentStartWPt;
      let width = horizontal ? Math.max(18, contentStartWPt + (east ? dxPt : -dxPt)) : contentStartWPt;
      let height = vertical ? Math.max(18, contentStartHPt + (south ? dyPt : -dyPt)) : contentStartHPt;
      if (state.aspectLocked) {
        if (horizontal) {
          width = Math.max(width, 18 / ratio);
          height = width * ratio;
        } else {
          height = Math.max(height, 18 * ratio);
          width = height / ratio;
        }
      }
      state.draft.contentXPt = contentStartXPt + (west ? contentStartWPt - width : horizontal ? 0 : (contentStartWPt - width) / 2);
      state.draft.contentYPt = contentStartYPt + (north ? contentStartHPt - height : vertical ? 0 : (contentStartHPt - height) / 2);
      state.draft.contentWPt = width;
      state.draft.contentHPt = height;
    }

    syncInspectorInputsFromDraft();
    renderEdit();
  };

  const endContentInteraction = () => {
    contentInteractionMode = null;
    editSession = null;
    hideSnapGuides();
  };

  let contentPointer = null;
  els.targetPageBox.addEventListener('pointerdown', event => {
    if (event.button !== 0 || busy || contentPointer !== null) return;
    if (!event.target.closest('#pageArtwork, [data-content-handle]')) {
      setPhotoSelected(false);
      return;
    }
    event.preventDefault();
    setPhotoSelected(true);
    els.scaledContentLayer.focus({ preventScroll: true });
    const grip = event.target.closest('[data-content-handle]');
    contentPointer = event.pointerId;
    els.targetPageBox.setPointerCapture(contentPointer);
    startContentInteraction(grip?.dataset.contentHandle || 'move', event.clientX, event.clientY);
  });
  els.targetPageBox.addEventListener('pointermove', event => {
    if (event.pointerId === contentPointer) moveContentInteraction(event.clientX, event.clientY, event.shiftKey);
  });
  els.targetPageBox.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== contentPointer) return;
    contentPointer = null;
    endContentInteraction();
  });
  els.stageContainer.addEventListener('scroll', positionSelection, { passive: true });
  document.addEventListener('pointerdown', event => {
    if (!els.targetPageBox.contains(event.target)) setPhotoSelected(false);
  });

  // Arrow-key precision nudging when Orange Selection Box is focused
  els.scaledContentLayer.addEventListener('keydown', (e) => {
    if (!photoSelected || busy || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const stepPt = (e.shiftKey ? 0.25 : 0.05) * PT_PER_INCH;
    if (e.key === 'ArrowLeft') state.draft.contentXPt -= stepPt;
    if (e.key === 'ArrowRight') state.draft.contentXPt += stepPt;
    state.draft.scalingMode = 'custom';
    syncInspectorInputsFromDraft();
    renderEdit();
  });

  // Interactive Corner Drag Handle on White Page Canvas Stage
  let isDraggingCanvas = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartWPt = 0;
  let dragStartHPt = 0;
  let canvasDragScale = 1;

  const startCanvasDrag = (clientX, clientY) => {
    isDraggingCanvas = true;
    editSession = { saved: false };
    canvasDragScale = parseFloat(els.targetPageBox.style.width) / state.draft.widthPt;
    dragStartX = clientX;
    dragStartY = clientY;
    dragStartWPt = state.draft.widthPt;
    dragStartHPt = state.draft.heightPt;
  };

  const moveCanvasDrag = (clientX, clientY) => {
    if (!isDraggingCanvas) return;
    const dxPt = (clientX - dragStartX) / canvasDragScale;
    const dyPt = (clientY - dragStartY) / canvasDragScale;

    let newW = Math.max(72, dragStartWPt + dxPt);
    let newH = Math.max(72, dragStartHPt + dyPt);

    if (state.aspectLocked) {
      const ratio = dragStartHPt / dragStartWPt;
      newH = newW * ratio;
    }

    // Snap gently to 0.25 inch increments
    const snapPt = PT_PER_INCH * 0.25;
    newW = Math.round(newW / snapPt) * snapPt;
    newH = state.aspectLocked ? newW * (dragStartHPt / dragStartWPt) : Math.round(newH / snapPt) * snapPt;

    state.draft.widthPt = newW;
    state.draft.heightPt = newH;
    if (state.draft.scalingMode !== 'custom') {
      applyAutoFitToDraft(state.draft.scalingMode, state.draft.anchor);
    }
    syncInspectorInputsFromDraft();
    renderEdit();
  };

  els.canvasDragHandle.addEventListener('pointerdown', event => {
    if (event.button !== 0 || busy || isDraggingCanvas) return;
    event.preventDefault();
    event.stopPropagation();
    setPhotoSelected(false);
    els.canvasDragHandle.setPointerCapture(event.pointerId);
    startCanvasDrag(event.clientX, event.clientY);
  });
  els.canvasDragHandle.addEventListener('pointermove', event => {
    if (els.canvasDragHandle.hasPointerCapture(event.pointerId)) moveCanvasDrag(event.clientX, event.clientY);
  });
  els.canvasDragHandle.addEventListener('lostpointercapture', () => {
    isDraggingCanvas = false;
    editSession = null;
  });

  // Optional bulk resize
  els.btnApplyAllPages.addEventListener('click', () => {
    savePageEdits(state.pages.map((_, index) => index));
    showToast('Copied size and placement to all pages', 'success');
  });

  // Select All Pages
  els.btnSelectAllPages.addEventListener('click', () => {
    if (!state.pages.length) return;
    if (state.selectedPageIndices.size === state.pages.length) {
      state.selectedPageIndices = new Set([state.activePageIndex]);
    } else {
      state.selectedPageIndices = new Set(state.pages.map((_, i) => i));
    }
    renderThumbnails();
    syncInspectorInputsFromDraft();
  });

  // Undo & Reset All
  els.btnUndo.addEventListener('click', undoLastChange);
  els.btnResetAll.addEventListener('click', () => {
    if (!state.pages.length) return;
    pushUndoSnapshot();
    state.pages.forEach(p => {
      p.targetWidthPt = p.origWidthPt;
      p.targetHeightPt = p.origHeightPt;
      p.contentXPt = 0;
      p.contentYPt = 0;
      p.contentWPt = p.origWidthPt;
      p.contentHPt = p.origHeightPt;
      p.scalingMode = 'fit';
      p.anchor = 'center';
      p.modified = false;
    });
    loadPageIntoDraft(state.activePageIndex);
    renderThumbnails();
    populateMatchPageDropdown();
    renderActiveStage();
    showToast('All pages restored to original PDF sizes', 'info');
  });

  // Ghost Outline Toggle & Stage Zoom Controls
  els.toggleOriginalGhost.addEventListener('change', renderActiveStage);
  els.btnZoomIn.addEventListener('click', () => {
    state.zoomMultiplier = Math.min(2.5, state.zoomMultiplier + 0.2);
    renderActiveStage();
  });
  els.btnZoomOut.addEventListener('click', () => {
    state.zoomMultiplier = Math.max(0.4, state.zoomMultiplier - 0.2);
    renderActiveStage();
  });
  els.btnZoomFit.addEventListener('click', () => {
    state.zoomMultiplier = 1.0;
    renderActiveStage();
  });

  // Export PDF
  els.btnExportPdf.addEventListener('click', exportResizedPdf);

  // Responsive window resize redraw
  window.addEventListener('resize', () => {
    if (state.pages.length) renderActiveStage();
  });
}
