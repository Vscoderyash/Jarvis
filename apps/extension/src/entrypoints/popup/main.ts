/// <reference types="chrome" />

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing popup element #${id}`);
  return element as T;
};

const accessInput = byId<HTMLInputElement>('a');
const message = byId<HTMLElement>('m');
byId<HTMLElement>('version').textContent = `Extension v${chrome.runtime.getManifest().version}`;
const language = byId<HTMLSelectElement>('l');
const replyLanguage = byId<HTMLSelectElement>('rl');
const voice = byId<HTMLSelectElement>('v');
const size = byId<HTMLSelectElement>('z');
const brain = byId<HTMLSelectElement>('br');
const trainingFile = byId<HTMLInputElement>('fi');
const taskInput = byId<HTMLTextAreaElement>('task');
const runButton = byId<HTMLButtonElement>('run');
const screenVision = byId<HTMLInputElement>('screenVision');
const activeSite = byId<HTMLElement>('activeSite');
let activeWindowId: number | null = null;
let currentTab: chrome.tabs.Tab | null = null;
const handControls = byId<HTMLButtonElement>('handControls');
handControls.disabled = true;
async function refreshActiveTab(): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    currentTab = tab || null;
    activeWindowId = typeof tab?.windowId === 'number' ? tab.windowId : null;
    const url = tab?.url || '';
    if (/^https?:\/\//i.test(url)) {
      try { activeSite.textContent = `On ${new URL(url).hostname}`; }
      catch { activeSite.textContent = 'Current website'; }
      handControls.disabled = activeWindowId === null || !chrome.sidePanel;
    } else {
      activeSite.textContent = 'Open a website to begin';
      handControls.disabled = true;
    }
  } catch {
    currentTab = null;
    activeWindowId = null;
    activeSite.textContent = 'Open a website to begin';
    handControls.disabled = true;
  }
}
void refreshActiveTab();
chrome.tabs.onActivated.addListener(() => { void refreshActiveTab(); });
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (tabId === currentTab?.id && (changeInfo.url || changeInfo.status === 'complete')) void refreshActiveTab();
});

async function getWebTab(): Promise<chrome.tabs.Tab | null> {
  await refreshActiveTab();
  if (typeof currentTab?.id !== 'number' || !/^https?:\/\//i.test(currentTab.url || '')) {
    message.textContent = 'Open a regular website tab first. Chrome settings, the Web Store, and built-in pages are protected.';
    return null;
  }
  return currentTab;
}

async function sendToCurrentTab(type: 'wake' | 'command', text = ''): Promise<boolean> {
  const tab = await getWebTab();
  if (!tab || typeof tab.id !== 'number') return false;
  const send = () => chrome.tabs.sendMessage(tab.id!, type === 'command' ? { type, text } : { type });
  try {
    await send();
  } catch {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content-scripts/content.js'] });
    await send();
  }
  return true;
}

taskInput.addEventListener('input', () => { runButton.disabled = !taskInput.value.trim(); });
taskInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); runButton.click(); }
});
runButton.onclick = async () => {
  const command = taskInput.value.trim();
  if (!command) return;
  runButton.disabled = true;
  runButton.textContent = '…';
  message.textContent = 'Sending your request to the active tab…';
  try {
    if (await sendToCurrentTab('command', command)) window.close();
    else { runButton.disabled = !taskInput.value.trim(); runButton.textContent = '↑'; }
  } catch (error) {
    message.textContent = `Could not access this website. Open Site access and allow JARVIS, then refresh the tab. ${error instanceof Error ? error.message : ''}`;
    runButton.disabled = false;
    runButton.textContent = '↑';
  }
};
handControls.onclick = () => {
  if (activeWindowId === null || !chrome.sidePanel) { message.textContent = 'Camera controls need Chrome 116 or newer.'; return; }
  void chrome.sidePanel.open({ windowId: activeWindowId }).then(() => window.close()).catch(() => { message.textContent = 'Could not open the Virtual Reality side panel. Try from a normal website tab.'; });
};
byId<HTMLButtonElement>('siteHelp').onclick = () => {
  void chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
};
const trainingKeys = ['skills', 'facts', 'aliases', 'exp', 'lessons'];
const getStored = async (keys: string | string[]): Promise<Record<string, unknown>> =>
  await chrome.storage.local.get(keys) as Record<string, unknown>;
const countKeys = (value: unknown): number => value !== null && typeof value === 'object' ? Object.keys(value).length : 0;
const countItems = (value: unknown): number => Array.isArray(value) ? value.length : 0;

void getStored('accessToken').then((value) => { accessInput.value = typeof value.accessToken === 'string' ? value.accessToken : ''; });
void getStored('screenVision').then((value) => { screenVision.checked = value.screenVision === true; });
screenVision.onchange = () => chrome.storage.local.set({ screenVision: screenVision.checked }).then(() => {
  message.textContent = screenVision.checked ? 'Screen awareness is on. Active tab images are sent during visual tasks.' : 'Screen awareness is off.';
});
byId<HTMLButtonElement>('s').onclick = () => chrome.storage.local.set({ accessToken: accessInput.value.trim() }).then(() => { message.textContent = 'Saved. Provider API keys stay on the server.'; });

byId<HTMLButtonElement>('t').onclick = async () => {
  message.textContent = 'Testing...';
  try {
    const response = await fetch('https://jarvisv02.vercel.app/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(accessInput.value.trim() ? { Authorization: `Bearer ${accessInput.value.trim()}` } : {}) },
      body: JSON.stringify({ mode: 'agent', messages: [{ role: 'user', content: JSON.stringify({ goal: 'say hello', url: 'about:blank', elements: [], history: [] }) }] }),
    });
    const text = await response.text();
    message.textContent = /\{[\s\S]*"action"/.test(text)
      ? 'Agent mode works.'
      : response.ok ? 'Server answered but is NOT in agent mode. Deploy the latest api/chat.js.' : `Error ${response.status}: ${text.slice(0, 120)}`;
  } catch (error) {
    message.textContent = `Cannot reach server: ${error instanceof Error ? error.message : String(error)}`;
  }
};

byId<HTMLButtonElement>('w').onclick = async () => {
  const opener = byId<HTMLButtonElement>('w');
  opener.disabled = true;
  const originalText = opener.textContent || 'Open JARVIS';
  opener.textContent = 'Opening…';
  try {
    if (await sendToCurrentTab('wake')) window.close();
  } catch (error) {
    message.textContent = `Chrome could not give JARVIS access to this tab. Open the JARVIS extension details, set Site access to “On all sites”, then refresh the page. Chrome blocks its own settings and store pages. ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    opener.disabled = false;
    opener.textContent = originalText;
  }
};

void getStored('lang').then((value) => { language.value = typeof value.lang === 'string' ? value.lang : ''; });
language.onchange = () => chrome.storage.local.set({ lang: language.value }).then(() => { message.textContent = 'Voice language saved. Refresh your tabs.'; });
void getStored('replyLanguage').then((value) => { replyLanguage.value = typeof value.replyLanguage === 'string' ? value.replyLanguage : ''; });
replyLanguage.onchange = () => chrome.storage.local.set({ replyLanguage: replyLanguage.value }).then(() => { message.textContent = 'Reply and translation language saved.'; });

function fillVoices(): void {
  voice.textContent = '';
  const automatic = document.createElement('option');
  automatic.value = '';
  automatic.textContent = 'Auto (best male voice)';
  voice.appendChild(automatic);
  for (const item of speechSynthesis.getVoices()) {
    const option = document.createElement('option');
    option.value = item.name;
    option.textContent = `${item.name} (${item.lang})`;
    voice.appendChild(option);
  }
  void getStored('voiceName').then((value) => { voice.value = typeof value.voiceName === 'string' ? value.voiceName : ''; });
}

speechSynthesis.onvoiceschanged = fillVoices;
fillVoices();
voice.onchange = () => chrome.storage.local.set({ voiceName: voice.value });
void getStored('size').then((value) => { size.value = typeof value.size === 'string' ? value.size : 'auto'; });
size.onchange = () => chrome.storage.local.set({ size: size.value });
void getStored('companion').then((value) => { byId<HTMLElement>('c').textContent = value.companion ? 'Desktop JARVIS: connected ✓' : 'Desktop JARVIS: not running'; });

async function trainInfo(): Promise<void> {
  const data = await getStored(trainingKeys);
  byId<HTMLElement>('tr').textContent = `Learned: ${countKeys(data.skills)} shortcuts, ${countItems(data.facts)} facts, ${countKeys(data.aliases)} voice fixes, ${countItems(data.exp)} experiences, ${countItems(data.lessons)} lessons`;
}
void trainInfo();
chrome.storage.onChanged.addListener(() => { void trainInfo(); });
void getStored('brain').then((value) => { brain.value = typeof value.brain === 'string' ? value.brain : 'fast'; });
brain.onchange = () => chrome.storage.local.set({ brain: brain.value });

byId<HTMLButtonElement>('ex').onclick = async () => {
  const data = await getStored(trainingKeys);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = 'jarvis-training.json';
  link.click();
};
byId<HTMLButtonElement>('im').onclick = () => trainingFile.click();
function isTextMap(value: unknown): value is Record<string, string> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.entries(value).length <= 500
    && Object.entries(value).every(([key, item]) => !['__proto__', 'constructor', 'prototype'].includes(key)
      && key.length <= 160 && typeof item === 'string' && item.length <= 1000);
}
function isExperienceList(value: unknown): boolean {
  return Array.isArray(value) && value.length <= 100 && value.every((item) => item !== null && typeof item === 'object'
    && !Array.isArray(item) && typeof item.goal === 'string' && item.goal.length <= 1000
    && Array.isArray(item.steps) && item.steps.length <= 20
    && item.steps.every((step: unknown) => typeof step === 'string' && step.length <= 600)
    && (item.host === undefined || typeof item.host === 'string' && item.host.length <= 255)
    && (item.t === undefined || typeof item.t === 'number' && Number.isFinite(item.t))
    && (item.good === undefined || typeof item.good === 'boolean'));
}
function isLessonList(value: unknown): boolean {
  return Array.isArray(value) && value.length <= 100 && value.every((item) => item !== null && typeof item === 'object'
    && !Array.isArray(item) && typeof item.goal === 'string' && item.goal.length <= 1000
    && typeof item.lesson === 'string' && item.lesson.length <= 500);
}
trainingFile.onchange = async () => {
  try {
    const file = trainingFile.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) throw new Error('too large');
    const imported = JSON.parse(await file.text()) as Record<string, unknown>;
    if (!imported || typeof imported !== 'object' || Array.isArray(imported)) throw new Error('invalid format');
    if (Object.hasOwn(imported, 'skills') && !isTextMap(imported.skills)) throw new Error('invalid shortcuts');
    if (Object.hasOwn(imported, 'aliases') && !isTextMap(imported.aliases)) throw new Error('invalid voice fixes');
    if (Object.hasOwn(imported, 'facts') && (!Array.isArray(imported.facts) || imported.facts.length > 200 || !imported.facts.every((fact) => typeof fact === 'string' && fact.length <= 500))) throw new Error('invalid facts');
    if (Object.hasOwn(imported, 'exp') && !isExperienceList(imported.exp)) throw new Error('invalid examples');
    if (Object.hasOwn(imported, 'lessons') && !isLessonList(imported.lessons)) throw new Error('invalid lessons');
    const values: Record<string, unknown> = {};
    for (const key of trainingKeys) if (Object.hasOwn(imported, key)) values[key] = imported[key];
    if (Object.keys(values).length === 0) throw new Error('no learning data');
    await chrome.storage.local.set(values);
    message.textContent = 'Training imported.';
  } catch {
    message.textContent = 'That file is too large or does not contain valid JARVIS learning data.';
  } finally {
    trainingFile.value = '';
  }
};
byId<HTMLButtonElement>('rs').onclick = async () => {
  if (confirm('Erase everything JARVIS has learned?')) {
    await chrome.storage.local.remove(trainingKeys);
    message.textContent = 'Training erased.';
  }
};
