// Live visual workspace. Media is sent only when the user asks a question.
(() => {
  const tray = document.querySelector('#jarvisMediaTray');
  const controls = document.querySelector('.compose-controls');
  if (!tray || !controls) return;
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'screen-share live-workspace-toggle';
  toggle.textContent = 'Live workspace'; toggle.setAttribute('aria-expanded', 'false');
  controls.append(toggle);
  const panel = document.createElement('section');
  panel.className = 'live-workspace'; panel.hidden = true;
  panel.setAttribute('aria-label', 'Live workspace');
  panel.innerHTML = `<div class="live-workspace-head"><div><strong>Live workspace</strong><p class="live-workspace-status" role="status" aria-live="polite"></p></div><button type="button" class="live-close" aria-label="Close workspace">×</button></div>
    <div class="live-workspace-actions">
      <button type="button" data-live="screen">Share screen</button>
      <button type="button" data-live="camera">Camera</button>
      <button type="button" data-live="voice">Start voice</button>
      <button type="button" data-live="ask">Ask about view</button>
      <button type="button" data-live="mark">Save checkpoint</button>
      <button type="button" data-live="compare">Compare view</button>
      <button type="button" data-live="stop">Stop all</button>
    </div>
    <div class="live-workspace-label"><input maxlength="120" aria-label="Screen preview label" placeholder="Label on screen preview"><button type="button" data-live="label">Add label</button><button type="button" data-live="clear">Clear</button></div>
    <small>Preview stays on this device. Questions and comparisons send still images to your selected AI provider.</small>`;
  tray.before(panel);
  const status = panel.querySelector('.live-workspace-status');
  const label = panel.querySelector('input');
  const button = name => panel.querySelector(`[data-live="${name}"]`);
  let checkpoint = null, working = false;
  const voiceActive = () => document.querySelector('.voice-trigger')?.getAttribute('aria-pressed') === 'true';
  function update(message = '') {
    const sources = [screenStream && 'Screen', cameraStream && 'Camera', voiceActive() && 'Voice'].filter(Boolean);
    status.textContent = message || (sources.length ? sources.join(' · ') + ' active' : 'Start sharing or voice to begin.');
    button('screen').textContent = screenStream ? 'Stop screen' : 'Share screen';
    button('camera').textContent = cameraStream ? 'Stop camera' : 'Camera';
    button('voice').textContent = voiceActive() ? 'End voice' : 'Start voice';
    button('ask').disabled = button('mark').disabled = working || (!screenStream && !cameraStream);
    button('compare').disabled = working || !checkpoint || (checkpoint.name === 'shared-screen.jpg' ? !screenStream : !cameraStream);
    button('label').disabled = button('clear').disabled = !screenStream;
  }
  function open(value) {
    panel.hidden = !value; toggle.setAttribute('aria-expanded', String(value));
    if (value) update();
  }
  toggle.onclick = () => open(panel.hidden);
  panel.querySelector('.live-close').onclick = () => open(false);
  button('screen').onclick = () => document.querySelector('#screenShareButton').click();
  button('camera').onclick = () => document.querySelector('#cameraShareButton').click();
  button('voice').onclick = () => document.querySelector('.voice-trigger')?.click();
  button('label').onclick = () => { if (screenStream) applyScreenLabel(label.value.trim(), '', 'top'); };
  button('clear').onclick = () => { label.value = ''; applyScreenLabel(''); };
  label.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); button('label').click(); } };
  button('ask').onclick = () => {
    if (typeof busy !== 'undefined' && busy) return update('Wait for the current reply.');
    void send('Describe what you see in the shared view and suggest the next step.', []);
  };
  async function saveCheckpoint() {
    if (working) return 'A checkpoint is already being captured.';
    working = true; update('Saving a local checkpoint…');
    try {
      checkpoint = screenStream ? await captureScreenFrame() : await captureCameraFrame();
      const message = checkpoint ? 'Checkpoint saved locally.' : 'No shared view is active.';
      update(message); return message;
    } catch (e) { const message = e.message || 'Could not capture the view.'; update(message); return message; }
    finally { working = false; update(status.textContent); }
  }
  button('mark').onclick = () => void saveCheckpoint();
  window.addEventListener('jarvis:live-command', event => {
    const words = String(event.detail?.words || '').trim().toLowerCase().replace(/[.!?]+$/, '');
    if (/^(save|take|make) (a )?checkpoint$/.test(words)) {
      open(true); event.preventDefault(); event.detail.result = saveCheckpoint();
    } else if (/^(clear|remove) (the )?checkpoint$/.test(words)) {
      checkpoint = null; update('Checkpoint cleared.');
      event.preventDefault(); event.detail.result = Promise.resolve('Checkpoint cleared.');
    }
  });
  button('compare').onclick = () => {
    if (!checkpoint || typeof busy !== 'undefined' && busy) return update('Wait for the current reply.');
    void send('Compare the earlier checkpoint image with the current shared view. What changed?', [], [checkpoint]);
  };
  button('stop').onclick = () => {
    stopScreenShare(''); stopCameraShare('');
    if (voiceActive()) document.querySelector('.voice-end')?.click();
    if (typeof activeController !== 'undefined') activeController?.abort();
    checkpoint = null; label.value = ''; applyScreenLabel(''); update('Live session stopped.');
  };
  // Existing share controls also work outside this panel.
  const observer = new MutationObserver(() => {
    if (!screenStream && checkpoint?.name === 'shared-screen.jpg' || !cameraStream && checkpoint?.name === 'camera-preview.jpg') checkpoint = null;
    if (!panel.hidden && !working) update();
  });
  for (const element of [document.querySelector('#screenShareButton'), document.querySelector('#cameraShareButton'), document.querySelector('.voice-trigger')]) {
    if (element) observer.observe(element, { attributes:true, attributeFilter:['aria-pressed'] });
  }
  window.addEventListener('pagehide', () => { checkpoint = null; observer.disconnect(); });
})();
