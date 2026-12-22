#!/usr/bin/env node
/**
 * scan-api-jobs.mjs — job-board API scanner for career-ops (JSearch).
 *
 * Idea borrowed from the open-source "Dossier" app: query aggregator APIs for fresh postings.
 *   - JSearch (OpenWeb Ninja or RapidAPI): Google for Jobs, i.e. LinkedIn/Indeed/Glassdoor/company sites,
 *     full descriptions, free tier about 200 searches a month.
 *
 * Keys are read from the environment or config/job-apis.local.yml (never written by this script):
 *   JSEARCH_API_KEY (+ JSEARCH_HOST=openwebninja|rapidapi)
 * A source without a key is skipped. Postings pass the same filters as scan-web-leads (job-filters.mjs):
 * relevance, internship/senior, visa/residency, language. Aggregator rule (AGENTS.md): every result is
 * UNCONFIRMED until found on the employer page. Writes only data/api-jobs.md and data/api-jobs-seen.tsv.
 * Never touches the tracker, never sends or applies.
 *
 * Usage: node scan-api-jobs.mjs [--days 14] [--json] [--dry-run]
 */
import { readFileSync, writeFileSync, existsSync, appendFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import * as yaml from 'js-yaml';
import { getCareerOpsRoot } from './path-resolver.mjs';
import { REL, INTERN, SENIOR, BADLOC, US, REGION, visaBlocked, langBlocked } from './job-filters.mjs';

const ROOT = getCareerOpsRoot();
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const only = flag('--only', 'all');
const asJson = args.includes('--json');
const dry = args.includes('--dry-run');

const cfgPath = join(ROOT, 'config', 'api-jobs.yml');
if (!existsSync(cfgPath)) { console.error('config/api-jobs.yml not found'); process.exit(1); }
const cfg = yaml.load(readFileSync(cfgPath, 'utf8'));
const DAYS = Number(flag('--days', cfg.days || 14));
const keyPath = join(ROOT, 'config', 'job-apis.local.yml');
const local = existsSync(keyPath) ? (yaml.load(readFileSync(keyPath, 'utf8')) || {}) : {};
const creds = {
  jsKey: process.env.JSEARCH_API_KEY || local.jsearch_key || '',
  jsHost: process.env.JSEARCH_HOST || local.jsearch_host || 'openwebninja',
};

const now = new Date();
const today = now.toISOString().slice(0, 10);
const cutoff = now.getTime() - DAYS * 86400000;
const fail = { jsearch: 0, freehire: 0 };
const calls = { jsearch: 0, freehire: 0 };

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
const plain = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const money = (min, max, cur, per) => {
  if (!min && !max) return '';
  const f = (v) => Math.round(v).toLocaleString('en-US');
  return [cur, min && max && Math.round(min) !== Math.round(max) ? `${f(min)}-${f(max)}` : f(min || max), per].filter(Boolean).join(' ');
};

// ---------- JSearch ----------
const JS_BASE = { openwebninja: 'https://api.openwebninja.com/jsearch', rapidapi: 'https://jsearch.p.rapidapi.com' };
const JS_HEADERS = (k, h) => (h === 'rapidapi' ? { 'x-rapidapi-key': k, 'x-rapidapi-host': 'jsearch.p.rapidapi.com' } : { 'x-api-key': k });
const JS_DATE = days => (days <= 1 ? 'today' : days <= 3 ? '3days' : days <= 7 ? 'week' : 'month');
async function jsearch(q) {
  const u = new URL(`${JS_BASE[creds.jsHost]}/search-v2`);
  u.searchParams.set('query', q.query);
  u.searchParams.set('country', q.country || 'us');
  u.searchParams.set('date_posted', JS_DATE(DAYS));
  if (q.remote) u.searchParams.set('work_from_home', 'true');
  calls.jsearch++;
  try {
    const j = await getJson(u, JS_HEADERS(creds.jsKey, creds.jsHost));
    return (j?.data?.jobs || []).map((x) => {
      const opts = x.apply_options || [];
      const direct = opts.find((o) => o.is_direct && o.apply_link);
      return {
        source: 'JSearch', id: 'js:' + x.job_id, title: x.job_title || '', company: x.employer_name || '',
        place: String(x.job_location || [x.job_city, x.job_state, x.job_country].filter(Boolean).join(', ')).split('•')[0].trim(),
        remote: !!x.job_is_remote, salary: x.job_salary || x.job_salary_string || money(x.job_min_salary, x.job_max_salary, x.job_salary_currency, x.job_salary_period && x.job_salary_period.toLowerCase()),
        date: x.job_posted_at_datetime_utc ? x.job_posted_at_datetime_utc.slice(0, 10) : '',
        url: (direct && direct.apply_link) || x.job_apply_link || (opts[0] && opts[0].apply_link) || x.job_google_link || '',
        via: x.job_publisher || '', text: plain(x.job_description).slice(0, 20000), full: true,
      };
    });
  } catch (e) { fail.jsearch++; console.error('  jsearch failed:', q.query.slice(0, 50), e.message); return []; }
}

// ---------- freehire (keyless, https://freehire.me/openapi.yaml) ----------
// Endpoint is /api/v1/jobs/search. Facet params repeat (regions=eu&regions=uk); geography values join one OR-group.
// Fixed 2026-11-19: this source was configured in api-jobs.yml but had no code, so it never ran.
const csv = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
async function freehire(q) {
  const u = new URL('https://freehire.me/api/v1/jobs/search');
  u.searchParams.set('q', q.q);
  for (const r of csv(q.regions)) u.searchParams.append('regions', r);
  for (const c of csv(q.countries)) u.searchParams.append('countries', c);
  for (const w of csv(q.work_mode)) u.searchParams.append('work_mode', w);
  for (const s of csv(q.seniority)) u.searchParams.append('seniority', s);
  u.searchParams.set('posted_within_days', String(Math.min(DAYS, 30)));
  u.searchParams.set('limit', String(q.limit || 50));
  calls.freehire++;
  try {
    const j = await getJson(u, { 'user-agent': 'career-ops-scan' });
    return (j?.data || []).map((x) => ({
      source: 'freehire', id: 'fh:' + (x.public_slug || x.external_id), title: x.title || '', company: x.company || '',
      place: String(x.location || '').trim(), remote: false, salary: '',
      date: x.posted_at ? String(x.posted_at).slice(0, 10) : '',
      url: String(x.url || x.apply_url || '').replace(/[?&]utm_source=freehire\.me/, ''), via: x.source || '',
      text: plain(x.description).slice(0, 20000), full: true,
    }));
  } catch (e) { fail.freehire++; console.error('  freehire failed:', q.q.slice(0, 50), e.message); return []; }
}

// ---------- run ----------
const fhQ = cfg.freehire || [];
const useJs = (only === 'all' || only === 'jsearch') && !!creds.jsKey;
const useFh = (only === 'all' || only === 'freehire') && fhQ.length > 0;
const sources = [useJs && 'jsearch', useFh && 'freehire'].filter(Boolean);
const skipped = creds.jsKey ? [] : ['JSearch (no JSEARCH_API_KEY)'];
if (!sources.length) {
  console.log('Nothing to do: no JSearch key and no freehire queries in config/api-jobs.yml.');
  process.exit(0);
}
// Quota: JSearch free plan is about 200 searches a month. cfg.per_run queries run each day, rotating through
// the list by day of year so every query runs in turn.
const allQ = cfg.jsearch || [];
const perRun = Math.min(Number(cfg.per_run || allQ.length), allQ.length);
const dayNo = Math.floor(now.getTime() / 86400000);
const todays = Array.from({ length: perRun }, (_, i) => allQ[(dayNo * perRun + i) % allQ.length]);
if (dry) {
  console.log(`Dry run: would make ${useJs ? todays.length : 0} JSearch calls today (monthly budget about ${todays.length * 30} of 200): ${todays.map((q) => q.query).join(" | ")}; ${useFh ? fhQ.length : 0} freehire calls`);
  process.exit(0);
}

const seenPath = join(ROOT, 'data', 'api-jobs-seen.tsv');
mkdirSync(join(ROOT, 'data'), { recursive: true });
const seen = new Map(existsSync(seenPath) ? readFileSync(seenPath, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t')) : []);
const known = ['data/scan-history.tsv', 'data/applications.md', 'data/web-leads-seen.tsv'].map((p) => join(ROOT, p)).filter(existsSync).map((p) => readFileSync(p, 'utf8')).join('\n').toLowerCase();

let raw = [];
if (useJs) for (const q of todays) raw.push(...await jsearch(q));
if (useFh) for (const q of fhQ) { raw.push(...await freehire(q)); await new Promise((r) => setTimeout(r, 300)); }

const counts = { fetched: raw.length, dup: 0, old: 0, irrelevant: 0, intern: 0, senior: 0, badloc: 0, us: 0, visa: 0, lang: 0 };
const byId = new Map();
const kept = [];
for (const p of raw) {
  if (!p.url || byId.has(p.id)) { counts.dup++; continue; }
  byId.set(p.id, 1);
  if (p.date && new Date(p.date).getTime() < cutoff) { counts.old++; continue; }
  const blob = `${p.title} ${p.text}`;
  const head = `${p.title} ${p.place}`;
  if (!REL.test(p.title) && !REL.test(p.text.slice(0, 600))) { counts.irrelevant++; continue; }
  if (INTERN.test(p.title)) { counts.intern++; continue; }
  if (SENIOR.test(p.title)) { counts.senior++; continue; }
  if (BADLOC.test(head)) { counts.badloc++; continue; }
  if (US.test(blob)) { counts.us++; continue; }
  const v = visaBlocked(blob);
  if (v) { counts.visa++; continue; }
  const l = langBlocked(blob);
  if (l) { counts.lang++; continue; }
  const regions = REGION.filter(([, re]) => re.test(head + ' ' + p.text.slice(0, 400))).map(([n]) => n);
  kept.push({ ...p, regions, isNew: !seen.has(p.id) && !known.includes(p.url.toLowerCase()) });
}
kept.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

const esc = (s, n = 90) => String(s).replace(/\|/g, '/').slice(0, n);
const row = (p) => `| ${p.date || '—'} | ${p.isNew ? '🆕 ' : ''}${esc(p.title)} | ${esc(p.company, 40)} | ${esc(p.place, 40)}${p.remote ? ' (remote)' : ''} | ${p.salary || '—'} | ${p.source}${p.via ? ' via ' + esc(p.via, 20) : ''}${p.full ? '' : ' (snippet)'} | ${p.url} |`;
let md = `# API job leads (last ${DAYS} days) — ${today}\n\nFrom JSearch and freehire. UNCONFIRMED: find each role on the employer's own page (date, liveness, location) before it enters data/pipeline.md. "(snippet)" = Adzuna gives only the start of the posting, so visa and language conditions further down are not checked; read the full page. Nothing here is sent or submitted.\n\n`;
md += '| Posted | Role | Company | Place | Salary | Source | URL |\n|---|---|---|---|---|---|---|\n' + (kept.map(row).join('\n') || '| — | none | | | | | |') + '\n';
md += `\nFiltered out: ${JSON.stringify(counts)}\n`;
writeFileSync(join(ROOT, 'data', 'api-jobs.md'), md);
for (const p of kept) if (!seen.has(p.id)) { appendFileSync(seenPath, `${p.id}\t${today}\n`); seen.set(p.id, today); }

if (asJson) console.log(JSON.stringify({ counts, calls, kept }, null, 2));
else {
  console.log(`API jobs scan ${today} (window ${DAYS} days); sources: ${sources.join(', ')}; calls: ${JSON.stringify(calls)}`);
  console.log(`Kept ${kept.length} (new ${kept.filter((p) => p.isNew).length}); filtered: ${JSON.stringify(counts)}`);
  if (skipped.length) console.log('Skipped: ' + skipped.join('; '));
  if (fail.jsearch) console.log(`WARNING: failed calls ${JSON.stringify(fail)} (quota or network). Re-run later.`);
  console.log('Wrote data/api-jobs.md');
}
