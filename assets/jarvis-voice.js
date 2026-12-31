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
  panel.innerHTML = '<span class="pulse" aria-hidden="true"></span><span class="voice-status" role="status" aria-live="polite"></span><button type="button" class="voice-interrupt">Interrupt</button><button type="button" class="voice-end">End voice</button>';
  box.before(panel);
  const status = panel.querySelector('.voice-status');
  const interrupt = panel.querySelector('.voice-interrupt');
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  let session = 0, active = false, listener = null, finishSpeech = null, restartTimer = 0;
  let speakingTurn = 0, spokenLength = 0, muted = false, speechQueue = Promise.resolve(), currentSpoken = '';
  let turnQueue = Promise.resolve(), playbackGeneration = 0, assistantTalking = false, assistantText = '';
  function state(name, text) {
    panel.dataset.state = name;
    status.textContent = text;
    interrupt.hidden = !active || !['speaking', 'thinking', 'duplex'].includes(name);
  }
  function plain(text) {
    return String(text || '').replace(/```[\s\S]*?```/g, ' Code is in the chat. ').replace(/[#*_>`]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
  }
  function normalize(text) { return plain(text).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim(); }
  function speechBoundary(text) {
    const boundaries = [];
    const sentence = /[.!?](?=\s|$)/.exec(text);
    if (sentence) boundaries.push(sentence.index + 1);
    for (const match of text.matchAll(/[,;:](?=\s|$)/g)) {
      if (text.slice(0, match.index).trim().split(/\s+/).length >= 7) { boundaries.push(match.index + 1); break; }
    }
    const words = [...text.matchAll(/\S+/g)];
    if (words.length >= 16) boundaries.push(words[13].index + words[13][0].length);
    if (!boundaries.length && text.length >= 110) {
      const space = text.lastIndexOf(' ', 96);
      if (space >= 60) boundaries.push(space);
    }
    return boundaries.length ? Math.min(...boundaries) : 0;
  }
  function isEcho(text) {
    const heard = normalize(text);
    if (heard.length < 9 || heard.split(' ').filter(Boolean).length < 3) return false;
    const output = normalize(currentSpoken);
    return output.length > 12 && (output.includes(heard) || heard.includes(output.slice(-Math.min(output.length, heard.length))));
  }
  function finishOutput() {
    assistantTalking = false;
    if (finishSpeech) { const done = finishSpeech; finishSpeech = null; done(); }
    if (synth) synth.cancel();
  }
  function interruptOutput(abortRequest = false) {
    playbackGeneration++;
    muted = true;
    speechQueue = Promise.resolve();
    finishOutput();
    if (abortRequest && typeof activeController !== 'undefined' && activeController) {
      activeController.jarvisBargeIn = true;
      activeController.abort();
    }
  }
  function end() {
    active = false; session++; speakingTurn = 0; muted = true;
    clearTimeout(restartTimer);
    if (listener) { const current = listener; listener = null; try { current.abort(); } catch {} }
    finishOutput();
    panel.hidden = true; voice.setAttribute('aria-pressed', 'false');
    panel.dataset.state = 'idle';
  }
  function speak(text, id, generation) {
    if (!synth || !window.SpeechSynthesisUtterance) return Promise.resolve();
    const speech = plain(text).slice(0, 3500);
    if (!speech) return Promise.resolve();
    return new Promise(resolve => {
      const utterance = new SpeechSynthesisUtterance(speech);
      currentSpoken = speech;
      utterance.lang = selectedReplyLanguage || selectedInputLanguage || navigator.language || 'en-US';
      let completed = false;
      const done = () => {
        if (completed) return;
        completed = true;
        currentSpoken = '';
        if (finishSpeech === done) finishSpeech = null;
        if (active && session === id && playbackGeneration === generation) {
          assistantTalking = false;
          state('listening', 'Listening while JARVIS replies. Speak anytime to interrupt.');
        }
        resolve();
      };
      finishSpeech = done;
      utterance.onend = done; utterance.onerror = done;
      assistantTalking = true;
      state('duplex', 'JARVIS is speaking · listening for you');
      synth.speak(utterance);
    });
  }
  function queueSpeech(text, id, generation = playbackGeneration) {
    if (!text.trim() || muted) return;
    speechQueue = speechQueue.then(async () => {
      if (!active || session !== id || generation !== playbackGeneration || muted) return;
      await speak(text, id, generation);
    }).catch(() => {});
  }
  window.addEventListener('jarvis:voice-text', event => {
    if (!speakingTurn || !active || muted || typeof event.detail !== 'string') return;
    const full = event.detail;
    assistantText = full;
    if (full.includes('```')) return;
    const rest = full.slice(spokenLength);
    const boundary = speechBoundary(rest);
    if (!boundary) return;
    const endAt = spokenLength + boundary;
    queueSpeech(full.slice(spokenLength, endAt), speakingTurn);
    spokenLength = endAt;
  });
  async function turn(words, id) {
    if (!active || session !== id) return;
    const liveCommand = new CustomEvent('jarvis:live-command', { cancelable:true, detail:{ words, result:null } });
    window.dispatchEvent(liveCommand);
    if (liveCommand.defaultPrevented) {
      state('thinking', 'Working on that…');
      const reply = await liveCommand.detail.result;
      if (!active || session !== id) return;
      muted = false;
      if (reply) queueSpeech(reply, id);
      await speechQueue;
      return;
    }
    if (busy && typeof activeController !== 'undefined' && activeController) {
      activeController.jarvisBargeIn = true;
      activeController.abort();
      state('thinking', 'Switching to your question…');
      const deadline = Date.now() + 5000;
      while (busy && active && session === id && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
      if (busy) { state('error', 'The previous response is still stopping. Try once more.'); return; }
    }
    if (!active || session !== id) return;
    muted = false;
    assistantText = '';
    spokenLength = 0;
    speakingTurn = id;
    state('thinking', 'Thinking · still listening…');
    queueSpeech('Okay, I’m on it.', id);
    const previous = document.querySelector('#msgs .m.a:last-child');
    const generation = playbackGeneration;
    await send(words, pendingFiles, [], null, true);
    if (!active || session !== id || generation !== playbackGeneration) return;
    speakingTurn = 0;
    const reply = document.querySelector('#msgs .m.a:last-child');
    if (reply && reply !== previous && reply.dataset.raw) queueSpeech(reply.dataset.raw.slice(spokenLength), id, generation);
    await speechQueue;
    if (active && session === id && generation === playbackGeneration) {
      state('listening', 'Listening while JARVIS replies. Speak anytime to interrupt.');
    }
  }
  window.addEventListener('jarvis:voice-error', event => {
    if (!active || !speakingTurn || typeof event.detail !== 'string') return;
    queueSpeech(`I could not finish that request. ${event.detail}`, speakingTurn);
  });
  function enqueue(words, id) {
    const text = String(words || '').trim();
    if (!text || !active || session !== id || isEcho(text)) return;
    if (busy || assistantTalking) {
      interruptOutput(busy);
      state('thinking', 'I heard you · switching now…');
    }
    turnQueue = turnQueue.then(() => turn(text, id)).catch(error => {
      if (active && session === id) state('error', error?.message || 'Voice turn failed. Keep speaking or try again.');
    });
  }
  function listen(id) {
    if (!active || session !== id || !Speech || listener) return;
    const rec = new Speech();
    listener = rec;
    rec.lang = selectedInputLanguage || navigator.language || 'en-US';
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    const finalized = new Set();
    let fatal = false, partial = '';
    if (!assistantTalking && !busy) state('listening', 'Listening…');
    rec.onresult = event => {
      if (!active || session !== id) return;
      let finalText = '';
      for (let i = Math.max(0, event.resultIndex); i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript?.trim() || '';
        if (result.isFinal && !finalized.has(i)) {
          finalized.add(i);
          finalText += (finalText ? ' ' : '') + transcript;
        } else if (!result.isFinal) partial = transcript;
      }
      if (finalText) {
        partial = '';
        enqueue(finalText, id);
      } else if (partial) {
        if ((busy || assistantTalking) && !isEcho(partial)) {
          // Pause spoken output as soon as speech is detected; wait for the
          // recognition service's final transcript before starting the next turn.
          if (!muted) interruptOutput(busy);
          state('listening', 'I heard you: ' + partial);
        } else if (!busy && !assistantTalking) state('listening', partial);
      }
    };
    rec.onerror = event => {
      if (!active || session !== id || event.error === 'no-speech' || event.error === 'aborted') return;
      fatal = ['not-allowed', 'service-not-allowed', 'audio-capture'].includes(event.error);
      state('error', event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? 'Microphone access was denied. Allow it in your browser settings.'
        : event.error === 'audio-capture'
          ? 'No microphone was found. Connect one and restart voice.'
          : 'Voice recognition had a connection issue. Reconnecting…');
    };
    rec.onend = () => {
      if (listener === rec) listener = null;
      if (!active || session !== id) return;
      if (fatal) { active = false; voice.setAttribute('aria-pressed', 'false'); return; }
      clearTimeout(restartTimer);
      restartTimer = setTimeout(() => listen(id), 140);
    };
    try { rec.start(); }
    catch {
      if (listener === rec) listener = null;
      if (active && session === id) {
        state('listening', 'Reconnecting microphone…');
        clearTimeout(restartTimer);
        restartTimer = setTimeout(() => listen(id), 350);
      }
    }
  }
  voice.setAttribute('aria-pressed', 'false');
  voice.onclick = () => {
    if (active) { end(); return; }
    panel.hidden = false;
    if (!Speech) { state('error', 'Voice input is unavailable in this browser. Try Chrome or Edge.'); return; }
    if (typeof busy !== 'undefined' && busy) { state('error', 'Wait for the current reply to finish.'); return; }
    if (document.querySelector('#in').value.trim()) { state('error', 'Send or clear your draft before starting voice.'); return; }
    if (listener || (typeof recognition !== 'undefined' && recognition)) { state('error', 'Finish dictation before starting voice.'); return; }
    active = true; muted = false; assistantText = ''; turnQueue = Promise.resolve();
    voice.setAttribute('aria-pressed', 'true');
    state('listening', 'Listening… speak naturally. JARVIS can be interrupted anytime.');
    listen(++session);
  };
  panel.querySelector('.voice-end').onclick = end;
  interrupt.onclick = () => {
    if (!active) return;
    interruptOutput(busy);
    state('listening', 'Interrupted. Go ahead — I’m listening.');
  };
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !active || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    if (!interrupt.hidden) interrupt.click();
    else end();
  });
  window.addEventListener('pagehide', end);
})();
