// The improvement workspace deliberately targets these interface files only.
export const webImprovementFiles = ['assets/jarvis-mobile.css', 'assets/jarvis-voice.js'];
export const improvementFiles = [...webImprovementFiles, 'apps/desktop/jarvis_desktop/ears.py', 'apps/desktop/jarvis_desktop/mouth.py'];
export const proposalFormat = 'jarvis-improvement-v1';
export const defaultImprovementGoal = 'Find and improve one concrete usability or reliability issue while preserving existing behavior.';
export function extractReplacement(reply) {
  const matches = [...String(reply).matchAll(/```[^\n]*\n([\s\S]*?)\n```/g)];
  if (matches.length !== 1 || !matches[0][1].trim()) throw new Error('The model must return one complete fenced code block. Try a smaller change.');
  return matches[0][1] + '\n';
}
export function improvementPrompt(file, source, goal) {
  if (!improvementFiles.includes(file)) throw new Error('Choose a supported interface file.');
  if (source.length > 10500) throw new Error('This file is too large for the improvement workspace.');
  return `Improve the JARVIS file ${file}. Goal: ${goal.slice(0, 700)}\nReturn exactly one fenced code block containing the COMPLETE replacement file. Preserve existing behavior and public identifiers unless the goal requires a change. Do not include explanations.\n\nBEGIN CURRENT FILE\n${source}\nEND CURRENT FILE`;
}
export function validateProposal(p) {
  if (!p || Object.keys(p).some(key => !['format','file','baseHash','content','goal'].includes(key)) || p.format !== proposalFormat || !improvementFiles.includes(p.file) || !/^[a-f0-9]{64}$/.test(p.baseHash || '') || typeof p.content !== 'string' || !p.content.trim() || p.content.length > 100000 || typeof p.goal !== 'string' || !p.goal.trim() || p.goal.length > 700) throw new Error('Invalid JARVIS improvement proposal.');
  return p;
}
export async function sourceHash(source) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source.replace(/\r\n/g, '\n')));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
