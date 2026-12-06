/* Shared editor state and DOM references. Loaded first. */

let pdfToolsReady = Promise.resolve();
let loadSequence = 0;
let busy = false;
let editSession = null;
let pageRefreshTimer;
let photoSelected = false;

const PT_PER_INCH = 72;
const MM_PER_INCH = 25.4;

const state = {
  fileName: '',
  originalPdfBytes: null,
  pdfJsDoc: null,
  pages: [],
  selectedPageIndices: new Set([0]),
  activePageIndex: 0,
  unit: 'in', // 'in' | 'mm' | 'pt'
  aspectLocked: true,
  zoomMultiplier: 1.0,
  history: [],
  draft: {
    widthPt: 432,
    heightPt: 576,
    contentXPt: 0,
    contentYPt: 0,
    contentWPt: 432,
    contentHPt: 576,
    scalingMode: 'fit',
    anchor: 'center'
  }
};

// --- DOM Elements ---
const els = {
  appLoadingOverlay: document.getElementById('appLoadingOverlay'),
  loadingTitle: document.getElementById('loadingTitle'),
  loadingSubtitle: document.getElementById('loadingSubtitle'),
  docFileName: document.getElementById('docFileName'),
  pdfFileInput: document.getElementById('pdfFileInput'),
  btnUndo: document.getElementById('btnUndo'),
  btnResetAll: document.getElementById('btnResetAll'),
  btnExportPdf: document.getElementById('btnExportPdf'),
  dropZone: document.getElementById('dropZone'),
  dragOverlay: document.getElementById('dragOverlay'),
  pageCountBadge: document.getElementById('pageCountBadge'),
  btnSelectAllPages: document.getElementById('btnSelectAllPages'),
  pageThumbnailsList: document.getElementById('pageThumbnailsList'),
  activePageLabel: document.getElementById('activePageLabel'),
  dimensionDeltaBadge: document.getElementById('dimensionDeltaBadge'),
  toggleSnapGuides: document.getElementById('toggleSnapGuides'),
  toggleOriginalGhost: document.getElementById('toggleOriginalGhost'),
  btnZoomOut: document.getElementById('btnZoomOut'),
  btnZoomIn: document.getElementById('btnZoomIn'),
  btnZoomFit: document.getElementById('btnZoomFit'),
  zoomLevelText: document.getElementById('zoomLevelText'),
  stageContainer: document.getElementById('stageContainer'),
  emptyWelcomeState: document.getElementById('emptyWelcomeState'),
  visualCanvasWrapper: document.getElementById('visualCanvasWrapper'),
  topRuler: document.getElementById('topRuler'),
  leftRuler: document.getElementById('leftRuler'),
  targetPageBox: document.getElementById('targetPageBox'),
  scaledContentLayer: document.getElementById('scaledContentLayer'),
  activePageRenderCanvas: document.getElementById('activePageRenderCanvas'),
  snapGuideV: document.getElementById('snapGuideV'),
  snapGuideH: document.getElementById('snapGuideH'),
  originalGhostBox: document.getElementById('originalGhostBox'),
  originalGhostLabel: document.getElementById('originalGhostLabel'),
  canvasDragHandle: document.getElementById('canvasDragHandle'),
  readoutTargetSize: document.getElementById('readoutTargetSize'),
  readoutContentSize: document.getElementById('readoutContentSize'),
  readoutScaleFactor: document.getElementById('readoutScaleFactor'),
  inspectorControlsBody: document.getElementById('inspectorControlsBody'),
  matchPageSelect: document.getElementById('matchPageSelect'),
  btnApplyMatchPage: document.getElementById('btnApplyMatchPage'),
  btnMatchWidthOnly: document.getElementById('btnMatchWidthOnly'),
  btnAspectLock: document.getElementById('btnAspectLock'),
  inputWidth: document.getElementById('inputWidth'),
  inputHeight: document.getElementById('inputHeight'),
  inputContentX: document.getElementById('inputContentX'),
  inputContentY: document.getElementById('inputContentY'),
  inputContentW: document.getElementById('inputContentW'),
  inputContentH: document.getElementById('inputContentH'),
  btnApplyAllPages: document.getElementById('btnApplyAllPages'),
  toastContainer: document.getElementById('toastContainer')
};
