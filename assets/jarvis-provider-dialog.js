// Provider settings for the website. Keys and access tokens stay in this tab.
(() => {
  const dialog = document.querySelector('#apiKeyDialog');
  const find = id => document.getElementById(id);
  const provider = find('apiKeyProvider'), key = find('apiKeyInput');
  const status = find('apiKeyStatus'), save = find('apiKeySave');
  const remove = find('apiKeyRemove'), server = find('apiKeyServerConnect');
  const custom = find('customApiFields');
  const tokenField = document.createElement('div');
  tokenField.className = 'key-field';
  tokenField.hidden = true;
  tokenField.innerHTML = '<label for="serverAccessInput">Server access token</label><input id="serverAccessInput" type="password" autocomplete="off" placeholder="Enter JARVIS_ACCESS_TOKEN">';
  status.before(tokenField);
  const tokenInput = tokenField.querySelector('input');
  server.textContent = 'Server access';

  function sync() {
    const id = provider.value, datara = id === 'datara';
    key.value = providerKeys[id] || '';
    key.disabled = datara;
    key.placeholder = datara ? 'Connect from DATARA' : 'Paste your provider key';
    find('apiKeyField').hidden = datara;
    find('dataraProviderNote').hidden = !datara;
    custom.hidden = id !== 'custom';
    tokenField.hidden = true;
    tokenInput.value = '';
    server.textContent = 'Server access';
    save.textContent = 'Save key';
    save.hidden = datara;
    remove.textContent = datara ? 'Disconnect' : 'Remove';
    remove.hidden = false;
    remove.disabled = !providerKeys[id];
    server.hidden = id === 'custom' || datara;
    status.textContent = datara ? providerKeys.datara ? 'Connected for this browser tab. Choose the model on DATARA.' : 'Open DATARA, choose a model, then connect JARVIS there.' : providerKeys[id] ? 'A key is saved in this tab.' : 'Enter your key, or use server access if available.';
    if (id === 'custom') {
      find('customApiName').value = customProvider.name || '';
      find('customApiBase').value = customProvider.baseUrl || '';
      find('customApiModel').value = customProvider.model || '';
    }
  }
  find('accessBtn').onclick = () => {
    provider.value = selectedProvider;
    if (!provider.value) provider.value = 'nvidia';
    sync();
    dialog.showModal();
  };
  find('apiKeyClose').onclick = () => dialog.close();
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  provider.onchange = sync;
  save.onclick = () => {
    const id = provider.value;
    if (id === 'datara') { status.textContent = 'Manage the key and model on DATARA, then connect JARVIS from there.'; return; }
    const value = key.value.trim();
    if (!/^[A-Za-z0-9._~+/=-]{16,1024}$/.test(value)) {
      status.textContent = 'Enter a valid API key (16–1024 characters, no spaces).'; return;
    }
    if (id === 'custom') {
      let url;
      try { url = new URL(find('customApiBase').value.trim()); }
      catch { status.textContent = 'Enter a valid public HTTPS API base URL.'; return; }
      if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.port && url.port !== '443' || /^(localhost|.*\.(local|internal|test))$/i.test(url.hostname)) {
        status.textContent = 'Use a public HTTPS host without a custom port, login, query, or fragment.'; return;
      }
      const model = find('customApiModel').value.trim();
      if (!/^[A-Za-z0-9_./:+-]{1,200}$/.test(model)) { status.textContent = 'Enter the model ID from your provider.'; return; }
      customProvider = { name:find('customApiName').value.trim().slice(0, 40) || 'Custom API', baseUrl:url.origin + url.pathname.replace(/\/+$/, ''), model };
    }
    try {
      if (id === 'custom') sessionStorage.setItem(profileKey(CUSTOM_PROVIDER_KEY), JSON.stringify(customProvider));
      const next = { ...providerKeys, [id]:value };
      sessionStorage.setItem(profileKey(PROVIDER_KEYS_KEY), JSON.stringify(next));
      providerKeys = next;
      if (id === 'datara') {
        dataraKnowledgeEnabled = true;
        find('dataraKnowledgeToggle').checked = true;
      } else {
        selectedProvider = id; selectedModel = '';
      }
      saveComposerSettings(); dialog.close(); void loadModels();
    } catch { status.textContent = 'Could not save settings in this browser tab.'; }
  };
  remove.onclick = () => {
    const next = { ...providerKeys }; delete next[provider.value];
    try {
      sessionStorage.setItem(profileKey(PROVIDER_KEYS_KEY), JSON.stringify(next));
      providerKeys = next;
      if (provider.value === 'datara') {
        dataraKnowledgeEnabled = false;
        find('dataraKnowledgeToggle').checked = false;
        if (selectedProvider === 'datara') { selectedProvider = 'nvidia'; selectedModel = ''; }
        saveComposerSettings();
      }
      sync(); status.textContent = 'Key removed.'; void loadModels();
    } catch { status.textContent = 'Could not update browser storage.'; }
  };
  server.onclick = () => {
    if (tokenField.hidden) {
      tokenField.hidden = false; tokenInput.value = accessToken || '';
      server.textContent = 'Save access'; tokenInput.focus(); return;
    }
    const value = tokenInput.value.trim();
    try {
      if (value) sessionStorage.setItem(profileKey(ACCESS_KEY), value);
      else sessionStorage.removeItem(profileKey(ACCESS_KEY));
      accessToken = value; selectedProvider = provider.value; selectedModel = '';
      saveComposerSettings(); tokenField.hidden = true; server.textContent = 'Server access';
      dialog.close(); void loadModels();
    } catch { status.textContent = 'Could not save server access in this browser tab.'; }
  };
  dialog.addEventListener('close', () => { key.value = ''; tokenInput.value = ''; server.textContent = 'Server access'; });
})();
