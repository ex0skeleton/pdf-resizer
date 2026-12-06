/* PDF.js import and previews, followed by pdf-lib export. */

// Safe Icon Renderer
function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    try {
      window.lucide.createIcons();
    } catch (err) {
      console.warn('Lucide icon render skipped:', err);
    }
  }
}

// Configure pdf.js safely for sandboxed iframes
function configurePdfJs() {
  if (typeof window.pdfjsLib === 'undefined') return false;
  try {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      new URL('./assets/vendor/pdf.worker.min.js', document.baseURI).href;
  } catch (e) {
    console.warn('Could not set pdf.js workerSrc, will use inline fallback:', e);
  }
  return true;
}

// --- Load PDF Bytes into Workspace (with Sandboxed Worker Fallback) ---
async function loadPdfFromBytes(bytes, fileName = 'Document.pdf') {
  const loadId = ++loadSequence;
  busy = true;
  updateDocumentActions();
  showLoading('Opening PDF Document...', `Rendering pages for "${fileName}"`);
  try {
    await pdfToolsReady;
    if (!configurePdfJs()) {
      throw new Error('The bundled PDF rendering library could not start.');
    }

    let pdfJsDoc;
    try {
      // Try standard worker first
      const loadingTask = window.pdfjsLib.getDocument({ data: bytes.slice(0) });
      pdfJsDoc = await loadingTask.promise;
    } catch (workerErr) {
      // Fallback for sandboxed iframes that block cross-origin Web Workers
      console.warn('Standard pdf.js worker failed, retrying with disableWorker:', workerErr);
      const fallbackTask = window.pdfjsLib.getDocument({
        data: bytes.slice(0),
        disableWorker: true
      });
      pdfJsDoc = await fallbackTask.promise;
    }

    const numPages = pdfJsDoc.numPages;
    const loadedPages = [];

    for (let i = 1; i <= numPages; i++) {
      if (loadId !== loadSequence) {
        void pdfJsDoc.destroy();
        return;
      }
      els.loadingSubtitle.textContent = `Rendering page ${i} of ${numPages}...`;
      const page = await pdfJsDoc.getPage(i);
      const viewport1 = page.getViewport({ scale: 1.0 });
      const origWidthPt = viewport1.width;
      const origHeightPt = viewport1.height;

      const maxDim = Math.max(origWidthPt, origHeightPt);
      const renderScale = Math.min(2.2, Math.max(1.1, 1050 / maxDim));
      const renderViewport = page.getViewport({ scale: renderScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(renderViewport.width);
      canvas.height = Math.round(renderViewport.height);
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;

      loadedPages.push({
        pageIndex: i - 1,
        origWidthPt,
        origHeightPt,
        targetWidthPt: origWidthPt,
        targetHeightPt: origHeightPt,
        contentXPt: 0,
        contentYPt: 0,
        contentWPt: origWidthPt,
        contentHPt: origHeightPt,
        scalingMode: 'fit',
        anchor: 'center',
        modified: false,
        previewCanvas: canvas
      });
    }

    if (loadId !== loadSequence) {
      void pdfJsDoc.destroy();
      return;
    }
    const previousDocument = state.pdfJsDoc;
    state.pdfJsDoc = pdfJsDoc;
    if (previousDocument) void previousDocument.destroy();
    state.originalPdfBytes = bytes;
    state.fileName = fileName;
    state.history = [];
    state.zoomMultiplier = 1;
    state.pages = loadedPages;
    editSession = null;
    setPhotoSelected(false);
    state.selectedPageIndices = new Set([0]);
    state.activePageIndex = 0;

    els.docFileName.textContent = `${fileName} (${numPages} page${numPages > 1 ? 's' : ''})`;
    els.pageCountBadge.textContent = numPages;
    els.emptyWelcomeState.classList.add('hidden');
    els.visualCanvasWrapper.classList.remove('hidden');
    els.inspectorControlsBody.classList.remove('opacity-50', 'pointer-events-none');
    els.inspectorControlsBody.inert = false;


    loadPageIntoDraft(0);
    renderThumbnails();
    populateMatchPageDropdown();
    renderActiveStage();
    hideLoading();

    playSound('task-complete');
    showToast(`Loaded "${fileName}" (${numPages} pages)`, 'success');
  } catch (err) {
    if (loadId !== loadSequence) return;
    console.error('PDF Load Error:', err);
    hideLoading();
    showError(
      'Could Not Open PDF File',
      `Reason: ${err.message || 'Invalid or protected PDF file.'} Try opening another PDF.`
    );
  } finally {
    if (loadId === loadSequence) {
      busy = false;
      updateDocumentActions();
    }
  }
}

// --- Export Vector/Lossless Resized PDF using pdf-lib ---
async function exportResizedPdf() {
  if (!state.pages.length || busy) return;
  busy = true;
  updateDocumentActions();
  const exportName = state.fileName;
  const exportLoadId = loadSequence;
  const exportPages = state.pages.map(page => ({ ...page }));

  showLoading('Exporting Resized PDF...', 'Building high-resolution PDF file for download');
  try {
    if (typeof window.PDFLib === 'undefined') {
      throw new Error('The bundled PDF export library could not start. Reload PDFWiz and try again.');
    }
    const { PDFDocument } = window.PDFLib;
    const outDoc = await PDFDocument.create();

    {
      const srcDoc = await PDFDocument.load(state.originalPdfBytes);

      for (let i = 0; i < exportPages.length; i++) {
        const pState = exportPages[i];
        const srcPage = srcDoc.getPage(i);

        if (!pState.modified) {
          const [copiedPage] = await outDoc.copyPages(srcDoc, [i]);
          outDoc.addPage(copiedPage);
        } else {
          const newPage = outDoc.addPage([pState.targetWidthPt, pState.targetHeightPt]);
          const embeddedPage = await outDoc.embedPage(srcPage);
          const pdfY = pState.targetHeightPt - pState.contentYPt - pState.contentHPt;

          newPage.drawPage(embeddedPage, {
            x: pState.contentXPt,
            y: pdfY,
            width: pState.contentWPt,
            height: pState.contentHPt
          });
        }
      }
    }

    const outBytes = await outDoc.save();
    const blob = new Blob([outBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const cleanName = (exportName || 'Resized_Document.pdf').replace(/\.pdf$/i, '');
    link.href = url;
    link.download = `${cleanName}_resized.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    if (loadSequence === exportLoadId) {
      hideLoading();
      playSound('all-done');
      showToast('Exported resized PDF successfully!', 'success');
    }
  } catch (err) {
    console.error('Export Error:', err);
    hideLoading();
    if (loadSequence === exportLoadId) showError('PDF Export Failed', err.message || 'An unexpected error occurred while generating the PDF.');
  } finally {
    if (loadSequence === exportLoadId) busy = false;
    updateDocumentActions();
  }
}
