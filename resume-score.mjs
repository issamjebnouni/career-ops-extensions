#!/usr/bin/env node
/**
 * resume-score.mjs — Resume Worded-style content score for a generated CV (HTML).
 *
 * Deterministic, offline, read-only. Scores writing quality (not ATS parsing; that is verify-ats.mjs):
 *   repetition (action verbs used 3+ times, repeated phrases), weak or missing action verbs,
 *   quantification, bullet length, pronouns, filler words, unexplained abbreviations, summary length,
 *   passive voice, bullet count balance.
 *
 * Usage: node resume-score.mjs <cv.html> [--json]
 * Exit 0 always (advisory). Never edits files and never invents content.
 */
import { readFileSync } from 'fs';

const file = process.argv[2];
const asJson = process.argv.includes('--json');
if (!file) { console.error('usage: node resume-score.mjs <cv.html> [--json]'); process.exit(1); }

const html = readFileSync(file, 'utf8');
const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const bullets = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => strip(m[1])).filter(Boolean);
const summaryMatch = html.match(/class="summary-text"[^>]*>([\s\S]*?)<\/(?:p|div)>/);
const summary = summaryMatch ? strip(summaryMatch[1]) : '';

const WEAK = new Set(['responsible', 'worked', 'helped', 'assisted', 'participated', 'involved', 'handled', 'tasked', 'did', 'made', 'used', 'utilized']);
const FILLER = ['highly', 'very', 'really', 'various', 'several', 'passionate', 'dynamic', 'results-driven', 'team player', 'hard-working', 'synergy', 'best-in-class', 'detail-oriented'];
const ABBR_OK = new Set(['AI', 'API', 'LLM', 'RAG', 'OCR', 'CV', 'CVs', 'MSc', 'XR', 'MMDetection', 'TAO', 'YOLOv8', 'GPU', 'CPU', 'PDF', 'CI', 'HTML', 'SQL', 'JSON', 'UI']);

const issues = [];
let penalty = 0;
const add = (category, points, message) => { penalty += points; issues.push({ category, points, message }); };

// 1. Repeated action verbs (first word of each bullet, bold lead stripped of markup)
const firstWords = bullets.map((b) => b.split(/[\s:]+/)[0].toLowerCase().replace(/[^a-z]/g, ''));
const verbCount = {};
firstWords.forEach((w) => { if (w) verbCount[w] = (verbCount[w] || 0) + 1; });
// also count the verb anywhere used as a sentence starter inside bullets ("; Built ...") and in the summary
const textAll = [summary, ...bullets].join(' ');
for (const w of Object.keys(verbCount)) {
  const re = new RegExp('(^|[.;:]\\s+)' + w + '\\b', 'gi');
  verbCount[w] = Math.max(verbCount[w], (textAll.match(re) || []).length);
}
for (const [w, n] of Object.entries(verbCount)) {
  if (n > 2) add('Repetition', 4 * (n - 2), `Action verb "${w}" starts ${n} sentences (limit 2).`);
}
const dupFirst = Object.entries(verbCount).filter(([, n]) => n === 2).map(([w]) => w);
if (dupFirst.length > 2) add('Repetition', 2, `Several verbs used twice (${dupFirst.join(', ')}); vary them where you can.`);

// 2. Repeated phrases (4-word shingles appearing 2+ times across summary + bullets)
const words = textAll.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean);
const shingles = {};
for (let i = 0; i + 4 <= words.length; i++) {
  const g = words.slice(i, i + 4).join(' ');
  shingles[g] = (shingles[g] || 0) + 1;
}
const repeated = Object.entries(shingles).filter(([, n]) => n >= 2).map(([g]) => g);
const merged = [];
for (const g of repeated) if (!merged.some((m) => m.includes(g) || g.includes(m))) merged.push(g);
merged.slice(0, 5).forEach((g) => add('Repetition', 3, `Phrase "${g}" appears more than once.`));

// 3. Weak / missing action verbs
bullets.forEach((b) => {
  const w = b.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, '');
  if (WEAK.has(w)) add('Verbs', 3, `Weak opener "${w}" in: "${b.slice(0, 50)}..."`);
  if (/ing$/.test(w) && w.length > 4) add('Verbs', 1, `Bullet starts with a gerund ("${w}"); prefer a past-tense action verb.`);
});

// 4. Quantification
const withNumbers = bullets.filter((b) => /\d/.test(b)).length;
const ratio = bullets.length ? withNumbers / bullets.length : 0;
if (ratio < 0.5) add('Impact', Math.round((0.5 - ratio) * 40), `Only ${withNumbers}/${bullets.length} bullets contain a number (aim for at least half).`);

// 5. Bullet length (words)
bullets.forEach((b) => {
  const n = b.split(/\s+/).length;
  if (n > 40) add('Length', 2, `Bullet too long (${n} words): "${b.slice(0, 45)}..."`);
  if (n < 8) add('Length', 1, `Bullet very short (${n} words): "${b.slice(0, 45)}..."`);
});

// 6. Pronouns and filler
if (/\b(I|my|we|our)\b/.test(textAll)) add('Style', 4, 'Personal pronouns found (I / my / we / our).');
FILLER.filter((f) => textAll.toLowerCase().includes(f)).forEach((f) => add('Style', 2, `Filler or buzzword: "${f}".`));

// 7. Abbreviations that are neither famous nor spelled out
const abbr = [...new Set((bullets.join(' ').match(/\b[A-Z]{3,}[a-z0-9]*\b/g) || []))].filter((a) => !ABBR_OK.has(a));
if (abbr.length) add('Clarity', Math.min(8, abbr.length * 2), `Abbreviations a non-specialist may not know: ${abbr.join(', ')}.`);

// 8. Summary
const sWords = summary.split(/\s+/).filter(Boolean).length;
if (summary && (sWords < 35 || sWords > 70)) add('Summary', 3, `Summary is ${sWords} words (aim 40-65, three lines).`);
if (!summary) add('Summary', 5, 'No summary found.');

// 9. Passive voice
bullets.forEach((b) => { if (/\b(was|were|been|being)\s+\w+ed\b/.test(b)) add('Voice', 2, `Passive voice in: "${b.slice(0, 50)}..."`); });

// 10. Balance
if (bullets.length < 8) add('Structure', 3, `Only ${bullets.length} bullets in total.`);

const score = Math.max(0, Math.min(100, 100 - penalty));
const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : 'D';
if (asJson) {
  console.log(JSON.stringify({ file, score, grade, bullets: bullets.length, quantified: withNumbers, issues }, null, 2));
} else {
  console.log(`Resume content score: ${score}/100 (${grade})  [${bullets.length} bullets, ${withNumbers} quantified]`);
  if (!issues.length) console.log('No issues found.');
  for (const i of issues) console.log(`- [${i.category} -${i.points}] ${i.message}`);
}
