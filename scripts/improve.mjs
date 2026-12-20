import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Script } from 'node:vm';
import { improvementFiles, proposalFormat, defaultImprovementGoal, improvementPrompt, extractReplacement, validateProposal, sourceHash } from '../assets/jarvis-improve-core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [action, argument, ...goalParts] = process.argv.slice(2);
async function main() {
  if (action === 'list') { console.log(improvementFiles.join('\n')); return; }
  if (action === 'propose') {
    const goal = goalParts.join(' ').trim().slice(0, 700) || defaultImprovementGoal;
    if (!improvementFiles.includes(argument)) throw new Error('Usage: npm run improve -- propose <file> ["<goal>"]');
    const source = await readFile(resolve(root, argument), 'utf8');
    const prompt = improvementPrompt(argument, source, goal);
    const response = await fetch(process.env.JARVIS_CHAT_URL || 'https://jarvisv02.vercel.app/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'nvidia', power: 'deep', workMode: 'code', messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) throw new Error(`JARVIS returned ${response.status}: ${(await response.text()).slice(0, 400)}`);
    const content = extractReplacement(await response.text());
    const proposal = validateProposal({ format: proposalFormat, file: argument, baseHash: await sourceHash(source), content, goal });
    const dir = resolve(root, '.jarvis-proposals'); await mkdir(dir, { recursive: true });
    const path = join(dir, `${Date.now()}.json`); await writeFile(path, JSON.stringify(proposal, null, 2), 'utf8');
    console.log(`Proposal saved: ${path}\nReview: npm run improve -- review "${path}"`); return;
  }
  if (action !== 'review' && action !== 'apply' || !argument) throw new Error('Usage: npm run improve -- list | propose <file> "<goal>" | review <proposal.json> | apply <proposal.json>');
  const proposal = validateProposal(JSON.parse(await readFile(resolve(argument), 'utf8')));
  const target = resolve(root, proposal.file), current = await readFile(target, 'utf8');
  if (await sourceHash(current) !== proposal.baseHash) throw new Error('The source changed since this proposal was created. Generate a new proposal.');
  if (action === 'review') {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-review-'));
    try {
      const replacement = join(dir, 'replacement'); await writeFile(replacement, proposal.content, 'utf8');
      const diff = spawnSync('git', ['diff', '--no-index', '--', target, replacement], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
      if (diff.error) throw diff.error;
      if (diff.status > 1) throw new Error(diff.stderr || 'Could not display the diff.');
      console.log(diff.stdout || 'No changes.');
    } finally { await rm(dir, { recursive: true, force: true }); }
    return;
  }
  if (proposal.file.endsWith('.js')) new Script(proposal.content, { filename: proposal.file });
  const content = current.includes('\r\n') ? proposal.content.replace(/\r?\n/g, '\r\n') : proposal.content.replace(/\r\n/g, '\n');
  if (proposal.file.endsWith('.py')) {
    const check = spawnSync('python', ['-c', 'import sys; compile(sys.stdin.read(), "proposal.py", "exec")'], { input: content, encoding:'utf8' });
    if (check.error || check.status !== 0) throw new Error('Python syntax check failed: ' + (check.error?.message || check.stderr || 'Python is unavailable.'));
  }
  await writeFile(target, content, 'utf8');
  console.log(`Applied ${proposal.file}. Review the working tree and run npm run check before committing.`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
