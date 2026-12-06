/* Loading messages, error reporting, notification cards and Sonic Arcade audio. */

// --- Loading & Error Overlay Helpers ---
function showLoading(title = 'Working...', subtitle = 'Please wait a moment') {
  if (!els.appLoadingOverlay) return;
  els.loadingTitle.textContent = title;
  els.loadingSubtitle.textContent = subtitle;
  els.appLoadingOverlay.classList.add('is-loading');
}

function hideLoading() {
  els.appLoadingOverlay?.classList.remove('is-loading');
}

function showError(title, message) {
  hideLoading();
  showToast(`${title}. ${message}`, 'error');
}

// Global Safety Nets so uncaught script errors never leave a frozen spinner
window.addEventListener('error', (e) => {
  console.error('Runtime Error:', e.error || e.message);
  hideLoading();
});
window.addEventListener('unhandledrejection', (e) => {
  console.error('Unhandled Promise Rejection:', e.reason);
  hideLoading();
});

// Sonic Arcade note sequences and envelopes, played at its production volume.
const sonicNotes = {"toggle-on":{"frequencies":[550,825.0],"duration":0.13,"spacing":0.08,"gain":0.35},"task-complete":{"frequencies":[600,750.0,900.0],"duration":0.22,"spacing":0.12,"gain":0.3},"all-done":{"frequencies":[550,687.5,825.0,1100],"duration":0.22,"spacing":0.12,"gain":0.3}};
let soundContext;
let soundMaster;

function unlockAudio() {
  if (!soundContext) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    soundContext = new Audio();
    soundMaster = soundContext.createGain();
    soundMaster.gain.value = .32;
    soundMaster.connect(soundContext.destination);
  }
  if (soundContext.state === 'running') return;
  void soundContext.resume().catch(() => {});
}

function playSound(name) {
  unlockAudio();
  if (!soundContext) return;
  const play = () => {
    const { frequencies, duration, spacing, gain } = sonicNotes[name];
    const start = soundContext.currentTime + .015;
    frequencies.forEach((frequency, index) => {
      const at = start + index * spacing;
      const oscillator = soundContext.createOscillator();
      const envelope = soundContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, at);
      envelope.gain.setValueAtTime(.0001, at);
      envelope.gain.exponentialRampToValueAtTime(gain, at + .008);
      envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
      oscillator.connect(envelope);
      envelope.connect(soundMaster);
      oscillator.onended = () => envelope.disconnect();
      oscillator.start(at);
      oscillator.stop(at + duration + .02);
    });
  };
  if (soundContext.state === 'running') play();
  else if (navigator.userActivation?.isActive) void soundContext.resume().then(play).catch(() => {});
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = 'wiz-toast px-3.5 py-2.5 text-xs font-medium';
  toast.dataset.type = type;
  const mark = document.createElement('span');
  mark.className = 'notice-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = type === 'error' || type === 'warning' ? '!' : '✓';
  const text = document.createElement('span');
  text.textContent = message;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'notice-close';
  close.setAttribute('aria-label', 'Dismiss notification');
  close.textContent = '×';
  const previousFocus = document.activeElement;
  let timer;
  function dismiss() {
    if (!toast.isConnected || toast.classList.contains('is-leaving')) return;
    clearTimeout(timer);
    if (document.activeElement === close && previousFocus?.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 320);
  }
  close.addEventListener('click', dismiss);
  toast.append(mark, text, close);
  els.toastContainer.replaceChildren(toast);
  timer = setTimeout(dismiss, type === 'error' ? 6500 : 3200);
}
