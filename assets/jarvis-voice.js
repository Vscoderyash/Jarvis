(() => {
  const inputRow = document.querySelector('.compose-input');
  const controls = document.querySelector('.compose-controls');
  if (!inputRow || !controls) return;
  const makeButton = (label, className, svg) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = className;
    button.setAttribute('aria-label', label); button.title = label; button.innerHTML = svg;
    return button;
  };
  const voice = makeButton('Start voice conversation', 'voice-trigger', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"/></svg>');
  const options = makeButton('Show chat options', 'mobile-options', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>');
  const box = inputRow.closest('.box');
  options.setAttribute('aria-expanded', 'false');
  options.onclick = () => {
    const open = box.classList.toggle('options-open');
    options.setAttribute('aria-expanded', String(open));
    options.setAttribute('aria-label', open ? 'Hide chat options' : 'Show chat options');
  };
  controls.append(document.querySelector('#folderAttach'));
  inputRow.append(options, voice, document.querySelector('#go'));
  const panel = document.createElement('div');
  panel.className = 'voice-session'; panel.hidden = true;
  panel.innerHTML = '<span class="pulse" aria-hidden="true"></span><span class="voice-status" role="status" aria-live="polite"></span><button type="button" class="voice-interrupt" hidden>Interrupt</button><button type="button" class="voice-end">End voice</button>';
  box.before(panel);
  const status = panel.querySelector('.voice-status');
  const interrupt = panel.querySelector('.voice-interrupt');
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  let session = 0, active = false, listener = null, finishSpeech = null, retry = 0;
  let speakingTurn = 0, spokenLength = 0, muted = false, speechQueue = Promise.resolve();
  const state = (name, text) => {
    panel.dataset.state = name; status.textContent = text;
    interrupt.hidden = name !== 'speaking' && name !== 'thinking';
  };
  function end() {
    active = false; session++; speakingTurn = 0; muted = true;
    if (listener) { try { listener.abort(); } catch {} listener = null; }
    if (finishSpeech) { const done = finishSpeech; finishSpeech = null; done(); }
    if (synth) synth.cancel();
    panel.hidden = true; voice.setAttribute('aria-pressed', 'false');
  }
  function speak(text) {
    if (!synth || !window.SpeechSynthesisUtterance) return Promise.resolve();
    const plain = text.replace(/```[\s\S]*?```/g, ' Code is in the chat. ').replace(/[#*_`>]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
    if (!plain) return Promise.resolve();
    return new Promise(resolve => {
      const utterance = new SpeechSynthesisUtterance(plain.slice(0, 3500));
      utterance.lang = selectedReplyLanguage || selectedInputLanguage || navigator.language || 'en-US';
      const done = () => { finishSpeech = null; resolve(); };
      finishSpeech = done;
      utterance.onend = done; utterance.onerror = done;
      synth.speak(utterance);
    });
  }
  function queueSpeech(text, id) {
    if (!text.trim()) return;
    speechQueue = speechQueue.then(async () => {
      if (!active || session !== id || muted) return;
      state('speaking', 'JARVIS is speaking');
      await speak(text);
    }).catch(() => {});
  }
  window.addEventListener('jarvis:voice-text', event => {
    if (!speakingTurn || !active || muted || typeof event.detail !== 'string') return;
    const full = event.detail;
    // Wait for complete sentences; code blocks are summarized when the reply finishes.
    if (full.includes('```')) return;
    const rest = full.slice(spokenLength);
    const boundary = /[.!?](?:\s|$)/.exec(rest);
    if (!boundary) return;
    const end = spokenLength + boundary.index + 1;
    queueSpeech(full.slice(spokenLength, end), speakingTurn);
    spokenLength = end;
  });
  async function turn(words, id) {
    if (!active || session !== id) return;
    const liveCommand = new CustomEvent('jarvis:live-command', { cancelable:true, detail:{ words, result:null } });
    window.dispatchEvent(liveCommand);
    if (liveCommand.defaultPrevented) {
      const reply = await liveCommand.detail.result;
      if (!active || session !== id) return;
      speechQueue = Promise.resolve(); muted = false;
      if (reply) queueSpeech(reply, id);
      await speechQueue;
      if (active && session === id) listen(id);
      return;
    }
    state('thinking', 'Thinking…');
    const previous = document.querySelector('#msgs .m.a:last-child');
    speakingTurn = id; spokenLength = 0; muted = false; speechQueue = Promise.resolve();
    await send(words);
    if (!active || session !== id) return;
    speakingTurn = 0;
    const reply = document.querySelector('#msgs .m.a:last-child');
    if (reply && reply !== previous && reply.dataset.raw) {
      queueSpeech(reply.dataset.raw.slice(spokenLength), id);
    }
    await speechQueue;
    if (active && session === id) listen(id);
  }
  function listen(id) {
    if (!active || session !== id) return;
    const rec = new Speech(); listener = rec;
    rec.lang = selectedInputLanguage || navigator.language || 'en-US';
    rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 3;
    let words = '', fatal = false;
    state('listening', 'Listening…');
    rec.onresult = event => {
      if (!active || session !== id) return;
      const results = Array.from(event.results);
      words = results.filter(r => r.isFinal).map(r => r[0].transcript).join(' ').trim();
      const interim = results.filter(r => !r.isFinal).map(r => r[0].transcript).join(' ').trim();
      state('listening', interim || words || 'Listening…');
      if (words) { try { rec.stop(); } catch {} }
    };
    rec.onerror = event => {
      if (!active || session !== id) return;
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        fatal = true;
        state('error', event.error === 'not-allowed' ? 'Microphone access was denied. Allow it in your browser settings.' : 'Voice input unavailable: ' + event.error);
      }
    };
    rec.onend = () => {
      if (listener === rec) listener = null;
      if (!active || session !== id) return;
      if (fatal) { active = false; voice.setAttribute('aria-pressed', 'false'); return; }
      if (words) { retry = 0; void turn(words, id); }
      else if (++retry <= 5) setTimeout(() => listen(id), 400);
      else { state('error', 'No speech detected. End voice and start again when ready.'); active = false; voice.setAttribute('aria-pressed', 'false'); }
    };
    try { rec.start(); } catch {
      listener = null; active = false; voice.setAttribute('aria-pressed', 'false');
      state('error', 'Could not start the microphone. End voice and try again.');
    }
  }
  voice.setAttribute('aria-pressed', 'false');
  voice.onclick = () => {
    if (active) { end(); return; }
    panel.hidden = false;
    if (!Speech) { state('error', 'Voice input is unavailable in this browser. Try a browser with speech recognition.'); return; }
    if (typeof busy !== 'undefined' && busy) { state('error', 'Wait for the current reply to finish.'); return; }
    if (document.querySelector('#in').value.trim()) { state('error', 'Send or clear your draft before starting voice.'); return; }
    if (listener || (typeof recognition !== 'undefined' && recognition)) { state('error', 'Finish dictation before starting voice.'); return; }
    active = true; retry = 0; voice.setAttribute('aria-pressed', 'true'); listen(++session);
  };
  panel.querySelector('.voice-end').onclick = end;
  interrupt.onclick = () => {
    if (!active) return;
    muted = true;
    if (typeof activeController !== 'undefined' && activeController) activeController.abort();
    if (finishSpeech) { const done = finishSpeech; finishSpeech = null; done(); }
    if (synth) synth.cancel();
  };
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !active || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    if (!interrupt.hidden) interrupt.click();
    else end();
  });
  window.addEventListener('pagehide', end);
})();
