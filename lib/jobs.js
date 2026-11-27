// Pobieranie zdalnych ofert pracy z publicznych, darmowych API.
// Każde źródło jest normalizowane do wspólnego formatu:
// { id, source, title, company, url, location, tags[], type, seniority,
//   salaryMin, salaryMax, currency, date, description }

import { SAMPLE_JOBS } from './sample-jobs.js';

const UA = 'Mozilla/5.0 (compatible; PlanerKariery/1.0; +https://github.com/)';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 h
const REMOTIVE_TTL_MS = 6 * 60 * 60 * 1000; // Remotive prosi o rzadkie odpytywanie
const cache = new Map();

function stripHtml(html = '') {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h\d|div)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function toIso(v) {
  if (!v) return null;
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function parseSalaryText(text) {
  // np. "$60,000 - $80,000", "€50k-70k", "60000-90000 USD"
  if (!text) return {};
  const t = String(text).replace(/,/g, '');
  const currency = /€|eur/i.test(t) ? 'EUR' : /£|gbp/i.test(t) ? 'GBP' : /\$|usd/i.test(t) ? 'USD' : null;
  const nums = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(k)?/gi)]
    .map((m) => Number(m[1]) * (m[2] ? 1000 : 1))
    .filter((n) => n >= 1000);
  if (!nums.length) return { currency };
  return { salaryMin: Math.min(...nums), salaryMax: Math.max(...nums), currency };
}

async function getJson(url, ttl = CACHE_TTL_MS) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    cache.set(url, { at: Date.now(), data });
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// --- Źródła ---------------------------------------------------------------

async function fromRemotive(queries) {
  const urls = queries.length
    ? queries.map((q) => `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(q)}&limit=60`)
    : ['https://remotive.com/api/remote-jobs?limit=150'];
  const out = [];
  for (const url of urls) {
    const data = await getJson(url, REMOTIVE_TTL_MS);
    for (const j of data.jobs || []) {
      out.push({
        id: `remotive-${j.id}`,
        source: 'Remotive',
        title: j.title,
        company: j.company_name,
        url: j.url,
        location: j.candidate_required_location || 'Worldwide',
        tags: [...(j.tags || []), j.category].filter(Boolean),
        type: j.job_type || '',
        seniority: '',
        ...parseSalaryText(j.salary),
        date: toIso(j.publication_date),
        description: stripHtml(j.description),
      });
    }
  }
  return out;
}

async function fromRemoteOK() {
  const data = await getJson('https://remoteok.com/api');
  return (Array.isArray(data) ? data : [])
    .filter((j) => j && j.id && j.position)
    .map((j) => ({
      id: `remoteok-${j.id}`,
      source: 'RemoteOK',
      title: j.position,
      company: j.company,
      url: j.url || `https://remoteok.com/remote-jobs/${j.slug || j.id}`,
      location: j.location || 'Worldwide',
      tags: j.tags || [],
      type: '',
      seniority: '',
      salaryMin: num(j.salary_min),
      salaryMax: num(j.salary_max),
      currency: num(j.salary_min) ? 'USD' : null,
      date: toIso(j.date || j.epoch),
      description: stripHtml(j.description),
    }));
}

async function fromArbeitnow() {
  const data = await getJson('https://www.arbeitnow.com/api/job-board-api');
  return (data.data || [])
    .filter((j) => j.remote)
    .map((j) => ({
      id: `arbeitnow-${j.slug}`,
      source: 'Arbeitnow',
      title: j.title,
      company: j.company_name,
      url: j.url,
      location: j.location ? `${j.location} (remote)` : 'Remote',
      tags: [...(j.tags || []), ...(j.job_types || [])],
      type: (j.job_types || []).join(', '),
      seniority: '',
      date: toIso(j.created_at),
      description: stripHtml(j.description),
    }));
}

async function fromJobicy(queries) {
  const urls = queries.length
    ? queries.map((q) => `https://jobicy.com/api/v2/remote-jobs?count=50&tag=${encodeURIComponent(q)}`)
    : ['https://jobicy.com/api/v2/remote-jobs?count=100'];
  const out = [];
  for (const url of urls) {
    const data = await getJson(url);
    for (const j of data.jobs || []) {
      out.push({
        id: `jobicy-${j.id}`,
        source: 'Jobicy',
        title: stripHtml(j.jobTitle),
        company: j.companyName,
        url: j.url,
        location: j.jobGeo || 'Anywhere',
        tags: [...(j.jobIndustry || []), ...(j.jobType || [])].map(stripHtml),
        type: (j.jobType || []).join(', '),
        seniority: j.jobLevel || '',
        salaryMin: num(j.annualSalaryMin),
        salaryMax: num(j.annualSalaryMax),
        currency: j.salaryCurrency || null,
        date: toIso(j.pubDate),
        description: stripHtml(j.jobDescription || j.jobExcerpt),
      });
    }
  }
  return out;
}

async function fromHimalayas() {
  const data = await getJson('https://himalayas.app/jobs/api?limit=100');
  return (data.jobs || []).map((j) => ({
    id: `himalayas-${j.guid || j.applicationLink || j.title}`,
    source: 'Himalayas',
    title: j.title,
    company: j.companyName,
    url: j.applicationLink || j.guid,
    location: (j.locationRestrictions || []).length ? j.locationRestrictions.join(', ') : 'Worldwide',
    tags: [...(j.categories || []), ...(j.parentCategories || [])],
    type: j.employmentType || '',
    seniority: (j.seniority || []).join(', '),
    salaryMin: num(j.minSalary),
    salaryMax: num(j.maxSalary),
    currency: j.currency || (num(j.minSalary) ? 'USD' : null),
    date: toIso(j.pubDate),
    description: stripHtml(j.description || j.excerpt),
  }));
}

export const SOURCES = ['Remotive', 'RemoteOK', 'Arbeitnow', 'Jobicy', 'Himalayas'];

/**
 * Pobiera oferty ze wszystkich źródeł równolegle. Błędy pojedynczych źródeł
 * są raportowane, ale nie przerywają wyszukiwania. Gdy żadne źródło nie
 * odpowie, zwracane są oferty przykładowe (demo: true).
 */
export async function fetchAllJobs(queries = []) {
  const q = [...new Set(queries.map((s) => s.trim()).filter(Boolean))].slice(0, 3);
  const tasks = {
    Remotive: () => fromRemotive(q),
    RemoteOK: () => fromRemoteOK(),
    Arbeitnow: () => fromArbeitnow(),
    Jobicy: () => fromJobicy(q),
    Himalayas: () => fromHimalayas(),
  };
  const entries = Object.entries(tasks);
  const results = await Promise.allSettled(entries.map(([, fn]) => fn()));

  const status = {};
  let jobs = [];
  results.forEach((r, i) => {
    const name = entries[i][0];
    if (r.status === 'fulfilled') {
      status[name] = { ok: true, count: r.value.length };
      jobs.push(...r.value);
    } else {
      status[name] = { ok: false, error: String(r.reason?.message || r.reason) };
    }
  });

  let demo = false;
  if (!jobs.length) {
    jobs = SAMPLE_JOBS.map((j) => ({ ...j }));
    demo = true;
  }

  // Usuwanie duplikatów (ta sama firma + stanowisko w kilku serwisach)
  const seen = new Set();
  jobs = jobs.filter((j) => {
    if (!j.title || !j.url) return false;
    const key = `${(j.company || '').toLowerCase()}|${j.title.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return { jobs, status, demo };
}
