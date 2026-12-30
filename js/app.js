/**
 * Taman Hiburan Gratis PSTORE
 * Main Photobooth Controller (iPad Landscape • Minimalist Figma UI • Nonstop Kiosk)
 */

import {
  BUILTIN_FRAMES,
  loadFrameImage,
  composeStripToCanvas
} from './frame-engine.js?v=10';
import { GPUCameraPipeline, PHOTOBOOTH_FILTERS } from './gpu-pipeline.js?v=10';
import {
  unlockAudio,
  playCountdownTick,
  playShutterSound,
  playSuccessChime
} from './audio-fx.js?v=10';
import { createFramedLiveGifBlob } from './gif-encoder.js?v=10';
import { renderQRToCanvas } from './qr-generator.js?v=10';

const EDGE_FLASH_COLORS = [
  { id: 'warm',  name: 'Warm',  hex: '#FFE0B5' },
  { id: 'white', name: 'White', hex: '#FFFFFF' },
  { id: 'cool',  name: 'Cool',  hex: '#D6EEFF' },
  { id: 'rose',  name: 'Rose',  hex: '#FFD1DF' },
  { id: 'gold',  name: 'Gold',  hex: '#FFC966' },
  { id: 'lilac', name: 'Lilac', hex: '#E5D4FF' }
];

const SESSION_DURATION_SECONDS = 180; // 3 menit penuh per sesi (mulai foto pertama -> retake -> unduh/selesai)

const state = {
  folderFrames: [],
  frames: [],
  activeFrame: BUILTIN_FRAMES[0],
  photos: [],
  slotMotionClips: [],
  currentSlotIndex: 0,
  retakeOnlySlot: null,

  timerSeconds: 3,
  isCapturing: false,
  abortCapture: false,

  sessionActive: false,
  sessionRemainingSec: SESSION_DURATION_SECONDS,
  sessionIntervalId: 0,

  activeRightDrawer: null, // null | 'filters' | 'beautify' | 'flash'

  filterId: 'original',
  beautifyOn: true,
  beautifyStrength: 0.78,

  flashOn: false,
  flashColorHex: '#FFE0B5',
  flashIntensity: 85,

  isMirrored: true,

  currentGifBlob: null,
  currentGifObjectUrl: null,
  qrSessionSeq: 0
};

const dom = {
  video: document.getElementById('camera-video'),
  gpuCanvas: document.getElementById('camera-gpu-canvas'),
  cameraShell: document.getElementById('camera-frame-shell'),
  camBox: document.querySelector('.cam-frame-box'),
  parkOwnerImg: document.getElementById('park-owner-img'),
  edgeFlash: document.getElementById('camera-edge-flash'),
  shutterFlash: document.getElementById('camera-shutter-flash'),

  // Header
  timerBtns: document.querySelectorAll('.timer-btn'),
  sessionTimerPill: document.getElementById('session-timer-pill'),
  sessionTimerText: document.getElementById('session-timer-text'),
  btnFullscreen: document.getElementById('btn-fullscreen'),

  // Left Dock
  dockBtnFrame: document.getElementById('dock-btn-frame'),
  dockBtnFilter: document.getElementById('dock-btn-filter'),
  dockBtnBeautify: document.getElementById('dock-btn-beautify'),
  dockBtnFlash: document.getElementById('dock-btn-flash'),
  dockFlashDot: document.getElementById('dock-flash-dot'),
  dockBtnMirror: document.getElementById('dock-btn-mirror'),

  // Camera Overlays
  countdownOverlay: document.getElementById('countdown-overlay'),
  countdownNumber: document.getElementById('countdown-number'),
  permState: document.getElementById('camera-permission-state'),
  btnRetryCamera: document.getElementById('btn-retry-camera'),

  // Capture Footer
  poseDotsBar: document.getElementById('pose-dots-bar'),
  btnStartCapture: document.getElementById('btn-start-capture'),
  startCaptureLabel: document.getElementById('start-capture-label'),

  // Right Panels
  rightPanelSlot: document.getElementById('right-panel-slot'),
  panelFilters: document.getElementById('right-panel-filters'),
  filterOptionsGrid: document.getElementById('filter-options-grid'),

  panelBeautify: document.getElementById('right-panel-beautify'),
  btnBeautifySwitch: document.getElementById('btn-beautify-switch'),
  beautifyLevelBtns: document.querySelectorAll('.level-option-btn'),

  panelFlash: document.getElementById('right-panel-flash'),
  btnFlashSwitch: document.getElementById('btn-flash-switch'),
  flashColorsGrid: document.getElementById('flash-colors-grid'),
  flashIntensitySlider: document.getElementById('flash-intensity-slider'),
  flashIntensityVal: document.getElementById('flash-intensity-val'),

  // Frame Overlay
  frameOverlay: document.getElementById('frame-picker-overlay'),
  frameOverlayGrid: document.getElementById('frame-overlay-grid'),
  btnCloseFrameOverlay: document.getElementById('btn-close-frame-overlay'),

  // Result Modal
  resultOverlay: document.getElementById('result-overlay'),
  resultSessionPill: document.getElementById('result-session-pill'),
  resultTimerText: document.getElementById('result-timer-text'),
  tabView4R: document.getElementById('tab-view-4r'),
  tabViewGif: document.getElementById('tab-view-gif'),
  stage4RWrap: document.getElementById('stage-4r-wrap'),
  stageGifWrap: document.getElementById('stage-gif-wrap'),
  finalResultCanvas: document.getElementById('final-result-canvas'),
  slotRetakeLayer: document.getElementById('slot-retake-layer'),
  gifPreviewImg: document.getElementById('gif-preview-img'),

  qrCanvas: document.getElementById('qr-code-canvas'),
  qrLoadingMask: document.getElementById('qr-loading-mask'),
  qrCaptionLabel: document.getElementById('qr-caption-label'),

  btnDownload4R: document.getElementById('btn-download-4r'),
  btnDownloadGif: document.getElementById('btn-download-gif'),
  btnPrint4R: document.getElementById('btn-print-4r'),
  btnNewSession: document.getElementById('btn-new-session'),
  printImage4R: document.getElementById('print-image-4r')
};

let gpuPipeline = null;
let activeStream = null;
let wakeLockSentinel = null;

/* ==========================================================================
   INISIALISASI
   ========================================================================== */
async function initApp() {
  state.frames = [...BUILTIN_FRAMES];

  // Pasang seluruh event klik PALING PERTAMA agar tombol di iPad Pro dijamin 100% langsung merespons!
  renderFilterOptions();
  renderFlashColors();
  bindEvents();

  try {
    gpuPipeline = new GPUCameraPipeline(dom.gpuCanvas, dom.video);
    gpuPipeline.setBeautify(state.beautifyOn, state.beautifyStrength);
    gpuPipeline.setFilter(state.filterId);
    gpuPipeline.setMirrored(state.isMirrored);
  } catch (err) {
    console.warn('GPU pipeline fallback:', err);
  }

  if ('ResizeObserver' in window && dom.cameraShell) {
    const ro = new ResizeObserver(() => fitCameraBoxToSlotAspect());
    ro.observe(dom.cameraShell);
  }
  if (dom.parkOwnerImg) {
    dom.parkOwnerImg.addEventListener('load', fitCameraBoxToSlotAspect);
  }
  window.addEventListener('resize', fitCameraBoxToSlotAspect);

  await selectActiveFrame(state.frames[0]);
  await startRealCamera();

  window.addEventListener(
    'pointerdown',
    () => {
      unlockAudio();
      requestScreenWakeLock();
    },
    { once: true }
  );
}

/* ==========================================================================
   KAMERA LIVE STABIL (TANPA KAMERA SIMULASI)
   ========================================================================== */
function stopCurrentStream() {
  if (activeStream) {
    activeStream.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    activeStream = null;
  }
}

async function startRealCamera() {
  stopCurrentStream();
  dom.permState.classList.add('hidden');

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    dom.permState.classList.remove('hidden');
    return;
  }

  try {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });
    } catch {
      // Fallback murni untuk Safari iPadOS jika resolusi spesifik ditolak
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user' }
      });
    }

    activeStream = stream;
    const track = stream.getVideoTracks()[0];
    if (track) {
      track.onended = () => {
        if (!document.hidden) setTimeout(() => startRealCamera(), 600);
      };
    }

    dom.video.setAttribute('playsinline', '');
    dom.video.setAttribute('webkit-playsinline', '');
    dom.video.muted = true;
    dom.video.classList.toggle('unmirrored', !state.isMirrored);
    dom.video.srcObject = stream;
    await dom.video.play();

    gpuPipeline.setMirrored(state.isMirrored);
    gpuPipeline.start();
  } catch {
    dom.permState.classList.remove('hidden');
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    requestScreenWakeLock();
    const ended =
      !activeStream || activeStream.getVideoTracks().every((t) => t.readyState === 'ended');
    if (ended) startRealCamera();
    else dom.video.play().catch(() => {});
  }
});

async function requestScreenWakeLock() {
  if ('wakeLock' in navigator && !wakeLockSentinel) {
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    } catch {}
  }
}

/* ==========================================================================
   RASIO KAMERA & PILIH FRAME (TERKUNCI SETELAH MULAI FOTO)
   ========================================================================== */
function fitCameraBoxToSlotAspect() {
  if (!dom.cameraShell || !dom.camBox) return;
  const rect = dom.cameraShell.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const aspect = state.activeFrame?.slotAspect || 1.5;
  let w = rect.width;
  let h = w / aspect;
  if (h > rect.height) {
    h = rect.height;
    w = h * aspect;
  }
  const finalW = Math.floor(w);
  const finalH = Math.floor(h);
  dom.camBox.style.width = `${finalW}px`;
  dom.camBox.style.height = `${finalH}px`;

  // Hitung koordinat kiri & kanan kamera secara matematis langsung dari finalW (tanpa delay animasi CSS!)
  const camCenterX = rect.left + rect.width / 2;
  const exactCamLeft = camCenterX - finalW / 2;
  const exactCamRight = camCenterX + finalW / 2;

  // Posisikan Foto Owner PSTORE mepet rapi di sebelah kiri frame kamera (masih ada jarak tipis elegan)
  if (dom.parkOwnerImg && finalW > 0) {
    const ownerW = dom.parkOwnerImg.getBoundingClientRect().width || 225;
    const desiredOwnerLeft = Math.max(96, Math.round(exactCamLeft - ownerW - 4));
    dom.parkOwnerImg.style.left = `${desiredOwnerLeft}px`;
  }

  // Posisikan panel kanan menempel rapi di sebelah kanan kamera (tetap utuh 288-306px, tidak terpotong)
  if (dom.rightPanelSlot && window.innerWidth > 860) {
    const stageRect = dom.cameraShell.parentElement?.parentElement?.getBoundingClientRect();
    if (stageRect && finalW > 0) {
      const panelW = Math.min(304, Math.max(280, window.innerWidth - exactCamRight - 28));
      const desiredLeft = exactCamRight - stageRect.left + 14;
      const maxLeft = stageRect.width - panelW - 12;
      dom.rightPanelSlot.style.width = `${Math.floor(panelW)}px`;
      dom.rightPanelSlot.style.left = `${Math.max(0, Math.min(desiredLeft, maxLeft))}px`;
    }
  }
}

/* ==========================================================================
   TIMER SESI (DARI MULAI FOTO PERTAMA -> PREVIEW -> RETAKE -> SELESAI)
   ========================================================================== */
function formatMMSS(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function updateSessionTimerDisplay() {
  const formatted = formatMMSS(state.sessionRemainingSec);
  const isUrgent = state.sessionRemainingSec <= 30;

  dom.sessionTimerText.textContent = formatted;
  dom.resultTimerText.textContent = formatted;

  dom.sessionTimerPill.classList.toggle('hidden', !state.sessionActive);
  dom.resultSessionPill.classList.toggle('hidden', !state.sessionActive);

  dom.sessionTimerPill.classList.toggle('urgent', isUrgent);
  dom.resultSessionPill.classList.toggle('urgent', isUrgent);
}

function startSessionTimerIfNeeded() {
  if (state.sessionActive) return;
  state.sessionActive = true;
  state.sessionRemainingSec = SESSION_DURATION_SECONDS;
  updateSessionTimerDisplay();

  clearInterval(state.sessionIntervalId);
  state.sessionIntervalId = setInterval(() => {
    if (!state.sessionActive) return;
    state.sessionRemainingSec = Math.max(0, state.sessionRemainingSec - 1);
    updateSessionTimerDisplay();

    // Kunci ikon retake pada 15 detik terakhir agar sesi tidak menggantung di tengah retake
    if (state.sessionRemainingSec <= 15 && dom.slotRetakeLayer) {
      dom.slotRetakeLayer.classList.add('hidden');
    }

    if (state.sessionRemainingSec <= 0) {
      handleSessionTimeExpired();
    }
  }, 1000);
}

function stopSessionTimer() {
  state.sessionActive = false;
  clearInterval(state.sessionIntervalId);
  state.sessionIntervalId = 0;
  state.sessionRemainingSec = SESSION_DURATION_SECONDS;
  dom.sessionTimerPill.classList.add('hidden');
  dom.resultSessionPill.classList.add('hidden');
  dom.sessionTimerPill.classList.remove('urgent');
  dom.resultSessionPill.classList.remove('urgent');
  if (dom.slotRetakeLayer) {
    dom.slotRetakeLayer.classList.remove('hidden');
  }
}

async function handleSessionTimeExpired() {
  const allPhotosReady = state.photos.length > 0 && state.photos.every(Boolean);
  const isResultModalOpen = !dom.resultOverlay.classList.contains('hidden');

  // Jika waktu habis saat sedang proses Retake di kamera (padahal semua foto sudah lengkap),
  // batalkan retake dan tampilkan hasil akhirnya selama 15 detik ekstra untuk scan QR sebelum reset!
  if (state.isCapturing && state.retakeOnlySlot !== null && allPhotosReady) {
    state.abortCapture = true;
    state.retakeOnlySlot = null;
    state.sessionRemainingSec = 15;
    updateSessionTimerDisplay();
    if (dom.slotRetakeLayer) dom.slotRetakeLayer.classList.add('hidden');
    await openResultPreview();
    return;
  }

  // Jika sedang memotret sesi awal yang belum selesai atau waktu habis di layar hasil, reset ke sesi baru
  if (state.isCapturing) {
    state.abortCapture = true;
  }
  if (isResultModalOpen || !allPhotosReady) {
    finishAndResetSession();
  } else {
    // Jika semua foto sudah lengkap tapi belum sempat buka preview, beri 15 detik terakhir untuk unduh
    state.sessionRemainingSec = 15;
    updateSessionTimerDisplay();
    if (dom.slotRetakeLayer) dom.slotRetakeLayer.classList.add('hidden');
    await openResultPreview();
  }
}

function hasAnyTakenPhoto() {
  return state.photos.some(Boolean);
}

async function selectActiveFrame(frame) {
  state.activeFrame = frame;
  const slotCount = frame.slots.length;
  const slotAspect = frame.slotAspect || 1.5;

  if (gpuPipeline) {
    gpuPipeline.setTargetAspect(slotAspect);
  }
  fitCameraBoxToSlotAspect();

  releasePhotosMemory();
  state.photos = new Array(slotCount).fill(null);
  state.slotMotionClips = new Array(slotCount).fill(null);
  state.currentSlotIndex = 0;
  state.retakeOnlySlot = null;

  renderPoseDots();
  updateCaptureButtonState();
}

function freeClipArray(clip) {
  if (!Array.isArray(clip)) return;
  for (const c of clip) {
    if (c && c instanceof HTMLCanvasElement) {
      c.width = 0;
      c.height = 0;
    }
  }
}

function releasePhotosMemory() {
  for (const c of state.photos) {
    if (c && c instanceof HTMLCanvasElement) {
      c.width = 0;
      c.height = 0;
    }
  }
  if (Array.isArray(state.slotMotionClips)) {
    for (const clip of state.slotMotionClips) {
      freeClipArray(clip);
    }
  }
  if (state.currentGifObjectUrl) {
    URL.revokeObjectURL(state.currentGifObjectUrl);
    state.currentGifObjectUrl = null;
  }
  state.currentGifBlob = null;
}

async function openFramePickerOverlay() {
  // Tidak bisa ganti frame jika sedang memotret atau sudah mengambil foto
  if (state.isCapturing || hasAnyTakenPhoto()) return;

  await Promise.all(state.frames.map((f) => loadFrameImage(f)));
  dom.frameOverlayGrid.innerHTML = '';
  for (const frame of state.frames) {

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'frame-card' + (frame.id === state.activeFrame.id ? ' selected' : '');
    card.innerHTML = `
      <div class="frame-card-preview">
        <img src="${frame.src || frame.dataUrl}" alt="${escapeHtml(frame.name)}" />
      </div>
      <div class="frame-card-name">${escapeHtml(frame.name)}</div>
    `;

    card.addEventListener('click', async () => {
      await selectActiveFrame(frame);
      closeFramePickerOverlay();
    });

    dom.frameOverlayGrid.appendChild(card);
  }

  dom.frameOverlay.classList.remove('hidden');
}

function closeFramePickerOverlay() {
  dom.frameOverlay.classList.add('hidden');
}

/* ==========================================================================
   PANEL KANAN: FILTER, BEAUTIFY, & EDGE FLASH
   ========================================================================== */
function setRightDrawer(drawerName) {
  state.activeRightDrawer = drawerName;

  const isOpen = drawerName !== null;
  dom.rightPanelSlot.classList.toggle('is-open', isOpen);

  dom.panelFilters.classList.toggle('hidden', drawerName !== 'filters');
  dom.panelBeautify.classList.toggle('hidden', drawerName !== 'beautify');
  dom.panelFlash.classList.toggle('hidden', drawerName !== 'flash');

  dom.dockBtnFilter.classList.toggle('is-active', drawerName === 'filters');
  dom.dockBtnBeautify.classList.toggle('is-active', drawerName === 'beautify');
  dom.dockBtnFlash.classList.toggle('is-active', drawerName === 'flash');

  // Re-fit kamera setelah layout tengah menyesuaikan ruang panel kanan
  requestAnimationFrame(() => fitCameraBoxToSlotAspect());
}

function renderFilterOptions() {
  dom.filterOptionsGrid.innerHTML = '';
  for (const f of PHOTOBOOTH_FILTERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-tile' + (f.id === state.filterId ? ' active' : '');
    btn.dataset.filterId = f.id;
    btn.innerHTML = `
      <span class="swatch-circle" style="background:${f.swatch}"></span>
      <span>${escapeHtml(f.name)}</span>
    `;
    btn.addEventListener('click', () => {
      state.filterId = f.id;
      gpuPipeline.setFilter(f.id);
      dom.filterOptionsGrid.querySelectorAll('.option-tile').forEach((el) => {
        el.classList.toggle('active', el.dataset.filterId === f.id);
      });
    });
    dom.filterOptionsGrid.appendChild(btn);
  }
}

function applyBeautifyState(enabled) {
  state.beautifyOn = Boolean(enabled);
  gpuPipeline.setBeautify(state.beautifyOn, state.beautifyStrength);

  dom.dockBtnBeautify.classList.toggle('is-on', state.beautifyOn);
  dom.btnBeautifySwitch.textContent = state.beautifyOn ? 'ON' : 'OFF';
  dom.btnBeautifySwitch.className = 'pill-toggle ' + (state.beautifyOn ? 'on' : 'off');
}

function handleDockBeautifyClick() {
  if (!state.beautifyOn) {
    // Dipencet ON -> nyalakan & langsung tampilkan menu pilihan Natural / Halus / Mulus di kanan!
    applyBeautifyState(true);
    setRightDrawer('beautify');
  } else if (state.activeRightDrawer !== 'beautify') {
    // Sudah ON tapi panel kanan belum di Beautify -> buka menu Beautify di kanan
    setRightDrawer('beautify');
  } else {
    // Panel Beautify sedang terbuka & ditekan lagi -> matikan OFF & tutup menu
    applyBeautifyState(false);
    setRightDrawer(null);
  }
}

function hexToRgba(hex, alpha) {
  const clean = String(hex).replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 255;
  const g = parseInt(clean.slice(2, 4), 16) || 255;
  const b = parseInt(clean.slice(4, 6), 16) || 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function renderFlashColors() {
  dom.flashColorsGrid.innerHTML = '';
  for (const c of EDGE_FLASH_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-tile' + (c.hex === state.flashColorHex ? ' active' : '');
    btn.dataset.hex = c.hex;
    btn.innerHTML = `
      <span class="flash-ring-dot" style="color:${c.hex}; background:${c.hex}33;"></span>
      <span>${escapeHtml(c.name)}</span>
    `;
    btn.addEventListener('click', () => {
      state.flashColorHex = c.hex;
      setFlashEnabled(true);
      dom.flashColorsGrid.querySelectorAll('.option-tile').forEach((el) => {
        el.classList.toggle('active', el.dataset.hex === c.hex);
      });
    });
    dom.flashColorsGrid.appendChild(btn);
  }
  syncFlashVisuals();
}

function setFlashEnabled(enabled) {
  state.flashOn = Boolean(enabled);
  syncFlashVisuals();
}

function syncFlashVisuals() {
  document.documentElement.style.setProperty('--flash-color', state.flashColorHex);
  document.documentElement.style.setProperty(
    '--flash-boost-bg',
    hexToRgba(state.flashColorHex, 0.36)
  );
  document.documentElement.style.setProperty(
    '--flash-opacity',
    (state.flashIntensity / 100).toFixed(2)
  );

  dom.edgeFlash.classList.toggle('hidden', !state.flashOn);
  dom.dockBtnFlash.classList.toggle('is-on', state.flashOn);
  dom.dockFlashDot.style.background = state.flashOn ? state.flashColorHex : 'transparent';

  dom.btnFlashSwitch.textContent = state.flashOn ? 'ON' : 'OFF';
  dom.btnFlashSwitch.className = 'pill-toggle ' + (state.flashOn ? 'on' : 'off');
}

/* ==========================================================================
   PEMOTRETAN & RETAKE PER KOTAK
   ========================================================================== */
function renderPoseDots() {
  dom.poseDotsBar.innerHTML = '';
  const total = state.activeFrame.slots.length;
  for (let i = 0; i < total; i++) {
    const dot = document.createElement('span');
    dot.className =
      'pose-dot' +
      (state.photos[i] ? ' filled' : '') +
      (i === state.currentSlotIndex ? ' current' : '');
    dom.poseDotsBar.appendChild(dot);
  }
}

function updateCaptureButtonState() {
  const lockedFrame = state.isCapturing || hasAnyTakenPhoto();
  dom.dockBtnFrame.style.opacity = lockedFrame ? '0.4' : '1';
  dom.dockBtnFrame.style.pointerEvents = lockedFrame ? 'none' : 'auto';

  if (state.isCapturing) {
    dom.btnStartCapture.classList.add('is-shooting');
    dom.startCaptureLabel.textContent = 'Batal';
  } else {
    dom.btnStartCapture.classList.remove('is-shooting');
    dom.startCaptureLabel.textContent = 'Mulai Foto';
  }
}

function setShootingFullscreen(enabled) {
  document.body.classList.toggle('shooting-fullscreen', Boolean(enabled));
  requestAnimationFrame(() => {
    fitCameraBoxToSlotAspect();
    if (gpuPipeline) gpuPipeline.forceRedraw();
  });
}

async function handleStartCapture() {
  unlockAudio();
  requestScreenWakeLock();

  if (state.isCapturing) {
    state.abortCapture = true;
    return;
  }

  // Mulai hitung mundur waktu sesi saat pertama kali klik Mulai Foto (dan terus berjalan saat Retake!)
  startSessionTimerIfNeeded();

  if (state.activeRightDrawer !== null) {
    setRightDrawer(null);
  }

  state.isCapturing = true;
  state.abortCapture = false;
  setShootingFullscreen(true);
  updateCaptureButtonState();

  try {
    // Mode Foto Ulang 1 Slot Spesifik dari Layar Preview
    if (state.retakeOnlySlot !== null) {
      const targetIdx = state.retakeOnlySlot;
      state.currentSlotIndex = targetIdx;
      renderPoseDots();

      const ok = await runCountdownAndSnap(targetIdx);
      state.retakeOnlySlot = null;
      state.isCapturing = false;
      setShootingFullscreen(false);
      updateCaptureButtonState();

      // Baik berhasil maupun dibatalkan, langsung kembali ke layar Preview 4R!
      if (ok || state.photos.every(Boolean)) {
        await openResultPreview();
      }
      return;
    }

    // Pemotretan otomatis seluruh slot kosong
    // Buffer gerakan pre-countdown dimulai SEJAK jeda antar-foto agar momen ganti gaya terekam penuh seperti Live Photo iPhone!
    let preWarmFrames = [];
    while (!state.abortCapture) {
      const nextEmpty = state.photos.findIndex((p) => !p);
      if (nextEmpty === -1) break;

      state.currentSlotIndex = nextEmpty;
      renderPoseDots();
      updateCaptureButtonState();

      const snapped = await runCountdownAndSnap(nextEmpty, preWarmFrames);
      preWarmFrames = [];
      if (!snapped || state.abortCapture) break;

      const remaining = state.photos.findIndex((p) => !p);
      if (remaining === -1) {
        playSuccessChime();
        state.isCapturing = false;
        setShootingFullscreen(false);
        updateCaptureButtonState();
        await sleep(220);
        await openResultPreview();
        return;
      }

      state.currentSlotIndex = remaining;
      renderPoseDots();

      // Rekam gerakan natural ganti gaya selama jeda 1.05 detik sebelum angka countdown berikutnya muncul!
      const warmTimer = setInterval(() => {
        if (!state.abortCapture && gpuPipeline) {
          preWarmFrames.push(gpuPipeline.captureMiniFrameCanvas(340));
        }
      }, 95);
      const cont = await interruptibleSleep(1050);
      clearInterval(warmTimer);
      if (!cont) {
        freeClipArray(preWarmFrames);
        break;
      }
    }
  } finally {
    state.isCapturing = false;
    state.abortCapture = false;
    setShootingFullscreen(false);
    dom.countdownOverlay.classList.add('hidden');
    dom.edgeFlash.classList.remove('boost');
    updateCaptureButtonState();
  }
}

async function runCountdownAndSnap(slotIdx, initialPreFrames = []) {
  dom.countdownOverlay.classList.remove('hidden');

  // Rekam seluruh gerakan live dari awal ganti gaya + sepanjang countdown (~11 FPS),
  // lalu pilih 16 frame merata dari awal sampai akhir sebelum jepret (tidak membuang gerakan awal!)
  const rawClip = [...initialPreFrames];
  const pushMiniSample = () => {
    if (state.abortCapture || !gpuPipeline) return;
    // Batas aman 90 frame (~8.5 detik) agar RAM tetap ringan di timer 10s
    if (rawClip.length < 90) {
      rawClip.push(gpuPipeline.captureMiniFrameCanvas(340));
    }
  };

  pushMiniSample();
  const clipTimer = setInterval(pushMiniSample, 95);

  try {
    for (let sec = state.timerSeconds; sec >= 1; sec--) {
      if (state.abortCapture) {
        clearInterval(clipTimer);
        freeClipArray(rawClip);
        dom.countdownOverlay.classList.add('hidden');
        return false;
      }

      dom.countdownNumber.textContent = String(sec);
      dom.countdownNumber.style.animation = 'none';
      void dom.countdownNumber.offsetWidth;
      dom.countdownNumber.style.animation = '';

      playCountdownTick(sec === 1);

      if (sec === 1 && state.flashOn) {
        const ok1 = await interruptibleSleep(560);
        if (!ok1) {
          freeClipArray(rawClip);
          return false;
        }
        dom.edgeFlash.classList.add('boost');
        const ok2 = await interruptibleSleep(440);
        if (!ok2) {
          freeClipArray(rawClip);
          return false;
        }
      } else {
        const ok = await interruptibleSleep(1000);
        if (!ok) {
          freeClipArray(rawClip);
          return false;
        }
      }
    }
  } finally {
    clearInterval(clipTimer);
  }

  dom.countdownOverlay.classList.add('hidden');

  const prev = state.photos[slotIdx];
  if (prev) {
    prev.width = 0;
    prev.height = 0;
  }
  const finalSnap = gpuPipeline.capturePhotoCanvas();
  state.photos[slotIdx] = finalSnap;

  // Resample merata menjadi 16 frame video mulus dari awal gerak sampai sesaat sebelum jepret,
  // dan bebaskan frame sisanya dari memori
  const TARGET_VIDEO_FRAMES = 16;
  let selectedPreFrames = [];
  if (rawClip.length <= TARGET_VIDEO_FRAMES) {
    selectedPreFrames = rawClip;
  } else {
    const pickedIndices = new Set();
    for (let i = 0; i < TARGET_VIDEO_FRAMES; i++) {
      pickedIndices.add(Math.floor((i * rawClip.length) / TARGET_VIDEO_FRAMES));
    }
    rawClip.forEach((canvasItem, idx) => {
      if (pickedIndices.has(idx)) {
        selectedPreFrames.push(canvasItem);
      } else if (canvasItem) {
        canvasItem.width = 0;
        canvasItem.height = 0;
      }
    });
  }

  if (state.slotMotionClips[slotIdx]) {
    freeClipArray(state.slotMotionClips[slotIdx]);
  }
  state.slotMotionClips[slotIdx] = selectedPreFrames;

  playShutterSound();
  triggerShutterFlash();
  dom.edgeFlash.classList.remove('boost');

  renderPoseDots();
  return true;
}

function triggerShutterFlash() {
  dom.shutterFlash.classList.add('fire');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      dom.shutterFlash.classList.remove('fire');
    });
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function interruptibleSleep(ms) {
  const step = 50;
  let elapsed = 0;
  while (elapsed < ms) {
    if (state.abortCapture) return false;
    await sleep(Math.min(step, ms - elapsed));
    elapsed += step;
  }
  return !state.abortCapture;
}

/* ==========================================================================
   LAYAR PREVIEW HASIL: IKON RETAKE DI TIAP SLOT + GIF + BARCODE QR UNDUH
   ========================================================================== */
function switchResultTab(mode) {
  const isGif = mode === 'gif';
  dom.tabView4R.classList.toggle('active', !isGif);
  dom.tabViewGif.classList.toggle('active', isGif);
  dom.stage4RWrap.classList.toggle('hidden', isGif);
  dom.stageGifWrap.classList.toggle('hidden', !isGif);
}

function renderSlotRetakeIcons() {
  dom.slotRetakeLayer.innerHTML = '';
  if (state.sessionActive && state.sessionRemainingSec <= 15) {
    dom.slotRetakeLayer.classList.add('hidden');
  } else {
    dom.slotRetakeLayer.classList.remove('hidden');
  }
  state.activeFrame.slots.forEach((slot, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot-retake-icon-btn';
    btn.setAttribute('aria-label', 'Ulang');

    // Tempatkan presisi di pojok kanan atas masing-masing kotak foto dalam frame 4R
    const rightPct = (1 - (slot.x + slot.w)) * 100;
    const topPct = slot.y * 100;
    btn.style.right = `calc(${rightPct.toFixed(2)}% + 8px)`;
    btn.style.top = `calc(${topPct.toFixed(2)}% + 8px)`;

    btn.innerHTML = `
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
        <path d="M3 3v5h5"/>
      </svg>
    `;

    btn.addEventListener('click', () => {
      dom.resultOverlay.classList.add('hidden');
      state.retakeOnlySlot = idx;
      state.currentSlotIndex = idx;
      handleStartCapture();
    });

    dom.slotRetakeLayer.appendChild(btn);
  });
}

async function openResultPreview() {
  switchResultTab('4r');

  // 1. Render hasil 4R tajam (1600 x 2400)
  await composeStripToCanvas({
    frame: state.activeFrame,
    photos: state.photos,
    targetCanvas: dom.finalResultCanvas,
    mode: 'export'
  });

  // 2. Pasang tombol ikon retake langsung di atas tiap slot foto
  renderSlotRetakeIcons();

  // Tampilkan modal preview segera agar responsif instan
  dom.resultOverlay.classList.remove('hidden');

  // 3. Buat Animasi GIF & Siapkan QR Code Unduh secara paralel
  const seq = ++state.qrSessionSeq;
  dom.qrLoadingMask.textContent = 'Memuat QR';
  dom.qrLoadingMask.classList.remove('hidden');
  dom.btnDownloadGif.disabled = true;

  if (state.currentGifObjectUrl) {
    URL.revokeObjectURL(state.currentGifObjectUrl);
    state.currentGifObjectUrl = null;
  }

  // Coba terus sampai GIF jadi. Berhenti hanya kalau sesi ganti
  const gifBlob = await ulangiSampaiBerhasil(seq, 'Membuat GIF', buatGif);
  if (!gifBlob) return;

  state.currentGifBlob = gifBlob;
  state.currentGifObjectUrl = URL.createObjectURL(gifBlob);
  dom.gifPreviewImg.src = state.currentGifObjectUrl;
  dom.btnDownloadGif.disabled = false;

  await generateDownloadQRCode(seq, gifBlob);
}

// GIF dikecilkan otomatis kalau kebesaran untuk di-upload (batas Vercel 4,5 MB)
async function buatGif() {
  let blob;
  for (const height of [state.photos.length > 3 ? 520 : 740, 520, 420, 340]) {
    blob = await createFramedLiveGifBlob({
      frame: state.activeFrame,
      photos: state.photos,
      slotMotionClips: state.slotMotionClips,
      composeStripToCanvas,
      height,
      videoStepDelayMs: 80,
      finalHoldMs: 1150
    });
    if (blob.size <= 3_000_000) break;
  }
  return blob;
}

async function ulangiSampaiBerhasil(seq, label, tugas) {
  for (let ke = 1; seq === state.qrSessionSeq; ke++) {
    try {
      const hasil = await tugas();
      return seq === state.qrSessionSeq ? hasil : null;
    } catch (err) {
      console.warn(`${label} gagal (percobaan ${ke}):`, err);
      if (seq === state.qrSessionSeq) {
        dom.qrLoadingMask.textContent = `${label}, coba lagi (${ke})`;
      }
      await new Promise((r) => setTimeout(r, Math.min(ke * 2000, 10000)));
    }
  }
  return null;
}

async function kirimJson(url, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`Upload gagal (${res.status})`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function canvasToJpegBase64(sourceCanvas, maxHeight = 1800) {
  const ratio = sourceCanvas.width / sourceCanvas.height;
  const h = Math.min(maxHeight, sourceCanvas.height);
  const w = Math.round(h * ratio);

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d');
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const dataUrl = tmp.toDataURL('image/jpeg', 0.9);
  tmp.width = 0;
  tmp.height = 0;
  return dataUrl.split(',')[1];
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      resolve(res.split(',')[1] || '');
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function generateDownloadQRCode(seq, gifBlob) {
  const photoBase64 = await canvasToJpegBase64(dom.finalResultCanvas, 1800);
  const gifBase64 = await blobToBase64(gifBlob);

  const isLocalDev =
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1' ||
    /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(location.hostname);

  let qrUrl = '';

  if (isLocalDev) {
    const data = await ulangiSampaiBerhasil(seq, 'Menyiapkan QR', () =>
      kirimJson('./api/local-share', { photoBase64, gifBase64 })
    );
    if (!data) return;
    qrUrl = `${data.lanOrigin}/unduh.html?s=${encodeURIComponent(data.localId)}`;
  } else {
    // Foto dan GIF dikirim terpisah supaya tidak kena batas ukuran
    const foto = await ulangiSampaiBerhasil(seq, 'Upload foto', () =>
      kirimJson('./api/share', { photoBase64 })
    );
    if (!foto) return;
    const gif = await ulangiSampaiBerhasil(seq, 'Upload GIF', () =>
      kirimJson('./api/share', { gifBase64 })
    );
    if (!gif) return;
    const base = new URL('./unduh.html', location.href);
    base.searchParams.set('p', foto.p);
    base.searchParams.set('g', gif.g);
    qrUrl = base.toString();
  }

  if (seq !== state.qrSessionSeq) return;

  renderQRToCanvas(dom.qrCanvas, qrUrl);
  dom.qrLoadingMask.classList.add('hidden');
}

/* ==========================================================================
   UNDUH FOTO 4R, UNDUH GIF, CETAK, & SELESAI
   ========================================================================== */
function getFinal4RPngBlob() {
  return new Promise((resolve, reject) => {
    dom.finalResultCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Gagal membuat PNG'))),
      'image/png',
      1.0
    );
  });
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function handleDownload4R() {
  try {
    const blob = await getFinal4RPngBlob();
    const stamp = Date.now().toString().slice(-6);
    triggerBlobDownload(blob, `TamanHiburanGratis_PSTORE_${stamp}.png`);
  } catch (err) {
    console.error(err);
  }
}

function handleDownloadGif() {
  if (!state.currentGifBlob) return;
  const stamp = Date.now().toString().slice(-6);
  triggerBlobDownload(state.currentGifBlob, `TamanHiburanGratis_PSTORE_${stamp}.gif`);
}

async function handlePrint4R() {
  try {
    const blob = await getFinal4RPngBlob();
    const url = URL.createObjectURL(blob);
    dom.printImage4R.onload = () => {
      window.print();
      setTimeout(() => {
        URL.revokeObjectURL(url);
        dom.printImage4R.removeAttribute('src');
      }, 3000);
    };
    dom.printImage4R.src = url;
  } catch (err) {
    console.error(err);
  }
}

function finishAndResetSession() {
  state.qrSessionSeq++;
  stopSessionTimer();
  dom.resultOverlay.classList.add('hidden');
  releasePhotosMemory();

  state.photos = new Array(state.activeFrame.slots.length).fill(null);
  state.slotMotionClips = new Array(state.activeFrame.slots.length).fill(null);
  state.currentSlotIndex = 0;
  state.retakeOnlySlot = null;

  dom.finalResultCanvas.width = 1;
  dom.finalResultCanvas.height = 1;
  dom.gifPreviewImg.removeAttribute('src');

  renderPoseDots();
  updateCaptureButtonState();
}

/* ==========================================================================
   EVENT LISTENERS
   ========================================================================== */
function bindEvents() {
  // Timer 3s / 5s / 10s
  dom.timerBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.timerSeconds = Number(btn.dataset.timer) || 3;
      dom.timerBtns.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  // Fullscreen
  dom.btnFullscreen.addEventListener('click', () => {
    const el = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    }
  });

  // Dock Kiri: Frame, Filter, Beautify, Flash, Mirror
  dom.dockBtnFrame.addEventListener('click', openFramePickerOverlay);

  dom.dockBtnFilter.addEventListener('click', () => {
    setRightDrawer(state.activeRightDrawer === 'filters' ? null : 'filters');
  });

  dom.dockBtnBeautify.addEventListener('click', handleDockBeautifyClick);

  dom.btnBeautifySwitch.addEventListener('click', () => {
    const next = !state.beautifyOn;
    applyBeautifyState(next);
    if (!next) setRightDrawer(null);
  });

  dom.beautifyLevelBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.beautifyStrength = Number(btn.dataset.bStrength) || 0.78;
      applyBeautifyState(true);
      dom.beautifyLevelBtns.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  dom.dockBtnFlash.addEventListener('click', () => {
    if (state.activeRightDrawer !== 'flash') {
      if (!state.flashOn) setFlashEnabled(true);
      setRightDrawer('flash');
    } else {
      setRightDrawer(null);
    }
  });

  dom.btnFlashSwitch.addEventListener('click', () => {
    setFlashEnabled(!state.flashOn);
  });

  dom.flashIntensitySlider.addEventListener('input', (e) => {
    state.flashIntensity = Number(e.target.value) || 85;
    dom.flashIntensityVal.textContent = `${state.flashIntensity}%`;
    if (!state.flashOn) setFlashEnabled(true);
    else syncFlashVisuals();
  });

  dom.dockBtnMirror.addEventListener('click', () => {
    state.isMirrored = !state.isMirrored;
    dom.dockBtnMirror.classList.toggle('is-on', state.isMirrored);
    dom.video.classList.toggle('unmirrored', !state.isMirrored);
    gpuPipeline.setMirrored(state.isMirrored);
  });

  // Tombol tutup panel kanan
  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => setRightDrawer(null));
  });

  // Frame Overlay
  dom.btnCloseFrameOverlay.addEventListener('click', closeFramePickerOverlay);
  dom.frameOverlay.addEventListener('click', (e) => {
    if (e.target === dom.frameOverlay) closeFramePickerOverlay();
  });

  // Mulai Foto & Izin Kamera
  dom.btnStartCapture.addEventListener('click', handleStartCapture);
  dom.btnRetryCamera.addEventListener('click', startRealCamera);

  // Result Modal Tabs & Actions
  dom.tabView4R.addEventListener('click', () => switchResultTab('4r'));
  dom.tabViewGif.addEventListener('click', () => switchResultTab('gif'));
  dom.btnDownload4R.addEventListener('click', handleDownload4R);
  dom.btnDownloadGif.addEventListener('click', handleDownloadGif);
  dom.btnPrint4R.addEventListener('click', handlePrint4R);
  dom.btnNewSession.addEventListener('click', finishAndResetSession);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

window.__appJalan = true;
initApp().catch((err) => {
  console.error('Gagal menginisialisasi aplikasi:', err);
  window.__diag?.err.push('init: ' + err.message);
});