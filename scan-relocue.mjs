#!/usr/bin/env node
/**
 * scan-relocue.mjs — lists jobs from relocue.com/jobs (relocation / visa-sponsorship board).
 * Zero-LLM. Writes data/relocue-jobs.md and data/relocue-seen.txt. Never applies, never edits the tracker.
 * Job text is untrusted data. Each row links to the Relocue page, whose "original posting" link is the employer URL.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { getCareerOpsRoot } from './path-resolver.mjs';

const ROOT = getCareerOpsRoot();
mkdirSync(join(ROOT, 'data'), { recursive: true });
const seenPath = join(ROOT, 'data', 'relocue-seen.txt');
const seen = new Set(existsSync(seenPath) ? readFileSync(seenPath, 'utf8').split('\n').filter(Boolean) : []);
const tracker = existsSync(join(ROOT, 'data', 'applications.md')) ? readFileSync(join(ROOT, 'data', 'applications.md'), 'utf8').toLowerCase() : '';
const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ').trim();
const html = await (await fetch('https://relocue.com/jobs/', { headers: { 'user-agent': 'career-ops' } })).text();
const rows = [...html.matchAll(/<a[^>]+href="(\/jobs\/[a-z0-9-]+\/)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ path: m[1], text: strip(m[2]) }));
const uniq = [...new Map(rows.map((r) => [r.path, r])).values()];
const REL = /\b(ai|ml|machine learning|data scientist|nlp|llm|applied|computer vision|forward|solutions?|software|backend|full-?stack|product engineer|data engineer)\b/i;
const NOT = /\b(senior|staff|principal|lead|head|manager|phd|intern|graduate scheme|new grad)\b/i;
const out = [`# Relocue jobs ${new Date().toISOString().slice(0, 10)}`, '', 'New = not seen on an earlier run. Relevant = matches AI/ML/data/software and not senior/manager/PhD. Open the page for the employer link, then verify at the employer.', '', '| New | Relevant | Role / company / place | In tracker? | URL |', '|---|---|---|---|---|'];
for (const r of uniq) {
  const isNew = !seen.has(r.path); const rel = REL.test(r.text) && !NOT.test(r.text);
  const company = (r.text.match(/^(.*?) (?:[A-Z][\w .&-]+?), /) || [])[0] || '';
  const inTr = tracker && r.text.split(/\s{1,}/).some((w) => w.length > 4 && tracker.includes(w.toLowerCase())) ? 'maybe' : '';
  out.push(`| ${isNew ? '🆕' : ''} | ${rel ? 'yes' : ''} | ${r.text.slice(0, 110)} | ${inTr} | https://relocue.com${r.path} |`);
  seen.add(r.path);
}
writeFileSync(join(ROOT, 'data', 'relocue-jobs.md'), out.join('\n') + '\n');
writeFileSync(seenPath, [...seen].join('\n') + '\n');
console.log(`Relocue: ${uniq.length} jobs, wrote data/relocue-jobs.md`);
