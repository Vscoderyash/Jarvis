import { webImprovementFiles, proposalFormat, defaultImprovementGoal, improvementPrompt, extractReplacement, validateProposal, sourceHash } from './jarvis-improve-core.mjs';

const dialog = document.createElement('dialog');
dialog.className = 'improve-dialog'; dialog.setAttribute('aria-label', 'Improve JARVIS');
dialog.innerHTML = `<h2>Improve JARVIS</h2><p>Describe an interface improvement. JARVIS will send the selected source file and goal to your current chat provider, then prepare a replacement for review.</p>
  <label>Interface file<select class="improve-file"></select></label>
  <label>What should improve? (optional)<textarea class="improve-goal" maxlength="700" placeholder="Leave blank for JARVIS to suggest an improvement"></textarea></label>
  <p class="improve-status" role="status" aria-live="polite"></p>
  <div class="improve-preview" hidden><section>Current source<pre class="improve-before"></pre></section><section>Proposed source<pre class="improve-after"></pre></section></div>
  <p>After downloading, open your local JARVIS repository and run <code>npm run improve -- review &lt;proposal.json&gt;</code>, then <code>npm run improve -- apply &lt;proposal.json&gt;</code> when ready.</p>
  <div class="improve-actions"><button class="primary improve-generate" type="button">Generate proposal</button><button class="improve-download" type="button" hidden>Download proposal</button><button class="improve-close" type="button">Close</button></div>`;
document.body.append(dialog);
const find = s => dialog.querySelector(s);
const file = find('.improve-file'), goal = find('.improve-goal'), status = find('.improve-status');
const generate = find('.improve-generate'), download = find('.improve-download');
for (const name of webImprovementFiles) { const option = document.createElement('option'); option.value = name; option.textContent = name; file.append(option); }
let proposal = null, working = false;
function discard() { proposal = null; download.hidden = true; find('.improve-preview').hidden = true; status.textContent = ''; }
file.onchange = goal.oninput = discard;
function open() { if (!dialog.open) dialog.showModal(); }
const entry = document.createElement('button'); entry.type = 'button'; entry.textContent = 'Improve JARVIS'; entry.onclick = open;
document.querySelector('.sbbot')?.append(entry);
if (typeof commandItems !== 'undefined') commandItems.unshift({ title:'Improve JARVIS', detail:'Propose and review an interface code change', icon:'◇', keys:'self improve code proposal', run:open });
find('.improve-close').onclick = () => { if (!working) dialog.close(); };
dialog.addEventListener('cancel', e => { if (working) e.preventDefault(); });
generate.onclick = async () => {
  if (working) return;
  const target = file.value, request = goal.value.trim() || defaultImprovementGoal;
  if (typeof busy !== 'undefined' && busy) { status.textContent = 'Wait for the current chat reply.'; return; }
  working = true; proposal = null; download.hidden = true; find('.improve-preview').hidden = true;
  generate.disabled = file.disabled = goal.disabled = true; status.textContent = 'Preparing proposal…';
  try {
    const response = await fetch('/' + target, { cache:'no-store' });
    if (!response.ok) throw new Error('Could not load the deployed source file.');
    const source = await response.text(), hash = await sourceHash(source);
    const prompt = improvementPrompt(target, source, request);
    const previous = typeof cur !== 'undefined' ? cur?.messages.at(-1) : null;
    await send(prompt, []);
    const reply = typeof cur !== 'undefined' ? cur?.messages.at(-1) : null;
    if (!reply || reply === previous || reply.role !== 'assistant') throw new Error('The chat did not return a proposal. Check the chat response and try again.');
    proposal = validateProposal({ format:proposalFormat, file:target, baseHash:hash, content:extractReplacement(reply.content), goal:request });
    find('.improve-before').textContent = source; find('.improve-after').textContent = proposal.content;
    find('.improve-preview').hidden = false; download.hidden = false;
    status.textContent = 'Review both versions. Download the proposal, then use the local improvement command to apply it.';
  } catch (e) { status.textContent = e.message || 'Could not generate a proposal.'; }
  finally { working = false; generate.disabled = file.disabled = goal.disabled = false; }
};
download.onclick = () => {
  if (!proposal) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(proposal, null, 2)], { type:'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'jarvis-improvement.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
