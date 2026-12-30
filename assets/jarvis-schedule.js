const profileSelect = document.querySelector('#profileSelect');
const openButton = document.querySelector('#scheduleOpen');
const storagePrefix = 'jarvis.schedule.v1.';
const dialog = document.createElement('dialog');
dialog.className = 'jarvis-schedule';
dialog.setAttribute('aria-labelledby', 'scheduleTitle');
dialog.innerHTML = `
  <div class="js-head"><div><p class="js-eyebrow">JARVIS WORKSPACE</p><h2 id="scheduleTitle">Tasks &amp; schedule</h2></div><button class="js-close" type="button" aria-label="Close tasks">×</button></div>
  <p class="js-intro">Set a reminder or have JARVIS run a prompt on schedule. Tasks are saved in this browser profile.</p>
  <form class="js-form" id="scheduleForm">
    <label class="js-field">Task or reminder<textarea id="schedulePrompt" maxlength="4000" rows="3" required placeholder="For example: Help me prepare a focused plan for today"></textarea></label>
    <div class="js-row">
      <label class="js-field">Task type<select id="scheduleKind"><option value="assistant">Run with JARVIS</option><option value="reminder">Reminder only</option></select></label>
      <label class="js-field">Repeat<select id="scheduleRepeat"><option value="once">Once</option><option value="daily">Every day</option><option value="weekly">Every week</option></select></label>
    </div>
    <label class="js-field">Start at<input id="scheduleAt" type="datetime-local" required></label>
    <div class="js-form-actions"><button class="js-primary" type="submit">Add to schedule</button><button class="js-secondary" id="notificationsButton" type="button">Enable notifications</button></div>
  </form>
  <div class="js-list-head"><h3>Your tasks</h3><span id="scheduleCount"></span></div>
  <div class="js-list" id="scheduleList"></div>
  <p class="js-note">JARVIS runs scheduled prompts while this website is open and your provider is available. Each run uses your selected AI provider and may use paid API credits. Allow browser notifications for reminders in the background; without that permission, reminders appear here while the page is visible. Tasks cannot control other apps from this website; use the extension or desktop app for those actions.</p>
  <p class="js-status" id="scheduleStatus" role="status" aria-live="polite"></p>`;
document.body.append(dialog);

const form = dialog.querySelector('#scheduleForm');
const promptInput = dialog.querySelector('#schedulePrompt');
const kindInput = dialog.querySelector('#scheduleKind');
const repeatInput = dialog.querySelector('#scheduleRepeat');
const dateInput = dialog.querySelector('#scheduleAt');
const list = dialog.querySelector('#scheduleList');
const count = dialog.querySelector('#scheduleCount');
const status = dialog.querySelector('#scheduleStatus');
const running = new Set();
let tasks = [];
let activeProfile = '';

function profileId() {
  return profileSelect?.value || 'default';
}

function storageKey() {
  return storagePrefix + profileId();
}

function persist() {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(tasks));
    return true;
  } catch {
    status.textContent = 'Browser storage is full. Remove old tasks or export your browser data before adding more.';
    return false;
  }
}

function loadTasks() {
  activeProfile = profileId();
  try {
    const value = JSON.parse(localStorage.getItem(storageKey()) || '[]');
    tasks = Array.isArray(value) ? value.filter(task => task && typeof task.id === 'string' && typeof task.text === 'string' && Number.isFinite(task.nextAt) && ['assistant', 'reminder'].includes(task.kind) && ['once', 'daily', 'weekly'].includes(task.repeat) && ['scheduled', 'running', 'done', 'paused'].includes(task.state)).slice(0, 100) : [];
  } catch {
    tasks = [];
  }
  for (const task of tasks) {
    if (task.state === 'running') {
      task.state = 'paused';
      task.enabled = false;
      task.lastMessage = 'JARVIS closed during this run. Review it, then resume or run it again.';
    }
  }
  persist();
  render();
}

function dateValue(time) {
  const date = new Date(time - new Date().getTimezoneOffset() * 60_000);
  return date.toISOString().slice(0, 16);
}

function prettyDate(time) {
  const delta = time - Date.now();
  if (delta <= 0) return 'Due now';
  const rel = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (delta < 60 * 60_000) return rel.format(Math.ceil(delta / 60_000), 'minute');
  if (delta < 24 * 60 * 60_000) return rel.format(Math.ceil(delta / (60 * 60_000)), 'hour');
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(time));
}

function makeButton(label, action, className = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.className = className;
  button.addEventListener('click', action);
  return button;
}

function render() {
  list.replaceChildren();
  const active = tasks.filter(task => task.enabled && task.state !== 'done').length;
  count.textContent = `${active} active`;
  if (!tasks.length) {
    const empty = document.createElement('div');
    empty.className = 'js-empty';
    empty.textContent = 'Nothing scheduled yet. Add a reminder or let JARVIS run a task for you.';
    list.append(empty);
    return;
  }

  for (const task of [...tasks].sort((a, b) => a.nextAt - b.nextAt)) {
    const card = document.createElement('article');
    card.className = 'js-task';
    const copy = document.createElement('div');
    copy.className = 'js-task-copy';
    const heading = document.createElement('div');
    heading.className = 'js-task-title';
    heading.textContent = task.text;
    const meta = document.createElement('p');
    meta.className = 'js-task-meta';
    const type = task.kind === 'assistant' ? 'JARVIS task' : 'Reminder';
    const repeat = task.repeat === 'daily' ? ' · Daily' : task.repeat === 'weekly' ? ' · Weekly' : '';
    meta.textContent = `${type}${repeat} · ${task.state === 'done' ? 'Completed' : task.state === 'paused' || !task.enabled ? 'Paused' : task.state === 'running' ? 'Running' : prettyDate(task.retryAt && task.retryAt > Date.now() ? task.retryAt : task.nextAt)}`;
    copy.append(heading, meta);
    if (task.lastMessage) {
      const message = document.createElement('p');
      message.className = 'js-task-message';
      message.textContent = task.lastMessage;
      copy.append(message);
    }
    const actions = document.createElement('div');
    actions.className = 'js-task-actions';
    if (task.state !== 'done') {
      actions.append(makeButton(task.enabled ? 'Pause' : 'Resume', () => toggleTask(task.id)));
      if (task.kind === 'assistant') actions.append(makeButton('Run now', () => runNow(task.id)));
    }
    actions.append(makeButton('Delete', () => deleteTask(task.id), 'js-delete'));
    card.append(copy, actions);
    list.append(card);
  }
}

function advance(task) {
  task.retryAt = 0;
  task.lastRunAt = Date.now();
  task.lastMessage = task.kind === 'assistant' ? 'Finished in a new JARVIS chat.' : 'Reminder shown.';
  if (task.repeat === 'once') {
    task.state = 'done';
    task.enabled = false;
    return;
  }
  const step = task.repeat === 'daily' ? 24 * 60 * 60_000 : 7 * 24 * 60 * 60_000;
  do task.nextAt += step; while (task.nextAt <= Date.now());
  task.state = 'scheduled';
  task.enabled = true;
}

function showToast(title, message) {
  const toast = document.createElement('div');
  toast.className = 'js-toast';
  const heading = document.createElement('strong');
  heading.textContent = title;
  const body = document.createElement('span');
  body.textContent = message;
  toast.append(heading, body);
  document.body.append(toast);
  setTimeout(() => toast.remove(), 7_000);
}

function remind(task) {
  const title = 'JARVIS reminder';
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      const notification = new Notification(title, { body: task.text, icon: '/icons/jarvis-192.png' });
      notification.onclick = () => window.focus();
    } catch {
      showToast(title, task.text);
    }
  } else showToast(title, task.text);
  advance(task);
}

function runTask(task) {
  running.add(task.id);
  task.state = 'running';
  task.lastMessage = '';
  persist();
  render();
  if (dialog.open) dialog.close();
  window.dispatchEvent(new CustomEvent('jarvis:schedule-run', { detail: { id: task.id, title: task.text, prompt: task.text } }));
}

function tick() {
  if (profileId() !== activeProfile) loadTasks();
  const now = Date.now();
  let changed = false;
  for (const task of tasks) {
    if (task.kind === 'reminder' && task.enabled && task.state === 'scheduled' && task.nextAt <= now) {
      remind(task);
      changed = true;
    }
  }
  if (changed) {
    persist();
    render();
  }
  const due = tasks.find(task => task.kind === 'assistant' && task.enabled && task.state === 'scheduled' && task.nextAt <= now && (!task.retryAt || task.retryAt <= now));
  if (due) runTask(due);
}

function toggleTask(id) {
  const task = tasks.find(item => item.id === id);
  if (!task || task.state === 'running') return;
  task.enabled = !task.enabled;
  task.state = task.enabled ? 'scheduled' : 'paused';
  task.retryAt = 0;
  task.lastMessage = '';
  persist();
  render();
}

function runNow(id) {
  const task = tasks.find(item => item.id === id);
  if (!task || task.kind !== 'assistant' || task.state === 'running') return;
  task.enabled = true;
  task.state = 'scheduled';
  task.nextAt = Date.now();
  task.retryAt = 0;
  persist();
  runTask(task);
}

function deleteTask(id) {
  tasks = tasks.filter(task => task.id !== id);
  running.delete(id);
  persist();
  render();
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const text = promptInput.value.trim();
  const nextAt = new Date(dateInput.value).getTime();
  if (!text || !Number.isFinite(nextAt)) {
    status.textContent = 'Add a task and choose a valid start time.';
    return;
  }
  if (tasks.length >= 100) {
    status.textContent = 'This profile already has 100 tasks. Delete a finished task before adding another.';
    return;
  }
  tasks.push({ id: crypto.randomUUID?.() || `task-${Date.now()}-${Math.random().toString(36).slice(2)}`, text: text.slice(0, 4000), kind: kindInput.value === 'reminder' ? 'reminder' : 'assistant', repeat: ['daily', 'weekly'].includes(repeatInput.value) ? repeatInput.value : 'once', nextAt, state: 'scheduled', enabled: true, createdAt: Date.now() });
  persist();
  render();
  promptInput.value = '';
  dateInput.value = dateValue(Date.now() + 60 * 60_000);
  status.textContent = 'Added to this browser profile.';
});

dialog.querySelector('.js-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
openButton?.addEventListener('click', () => {
  status.textContent = '';
  if (!dateInput.value) dateInput.value = dateValue(Date.now() + 60 * 60_000);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  render();
});
profileSelect?.addEventListener('change', loadTasks);
dialog.querySelector('#notificationsButton').addEventListener('click', async event => {
  const button = event.currentTarget;
  if (!('Notification' in window)) {
    status.textContent = 'This browser does not support desktop notifications. Reminders still appear while the page is open.';
    return;
  }
  try {
    const permission = await Notification.requestPermission();
    status.textContent = permission === 'granted' ? 'Desktop notifications are enabled.' : 'Notifications were not enabled. Reminders can still appear while this page is open.';
    button.textContent = permission === 'granted' ? 'Notifications enabled' : 'Enable notifications';
  } catch {
    status.textContent = 'Could not request notification permission in this browser.';
  }
});

window.addEventListener('jarvis:schedule-result', event => {
  const task = tasks.find(item => item.id === event.detail?.taskId);
  if (!task || !running.has(task.id)) return;
  running.delete(task.id);
  if (event.detail.status === 'done') {
    advance(task);
    status.textContent = task.lastMessage;
  } else if (event.detail.status === 'busy') {
    task.state = 'scheduled';
    task.retryAt = Date.now() + 15_000;
    task.lastMessage = 'JARVIS is finishing another reply. This task will retry shortly.';
  } else {
    task.state = 'paused';
    task.enabled = false;
    task.lastMessage = 'This run did not finish. Check the provider or connection, then resume it.';
  }
  persist();
  render();
});

loadTasks();
dateInput.value = dateValue(Date.now() + 60 * 60_000);
setInterval(tick, 15_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
tick();
