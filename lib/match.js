// Ocena dopasowania oferty do profilu użytkownika (0-100) wraz z uzasadnieniem.

export function norm(s = '') {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l')
    .trim();
}

const SYNONYMS = {
  js: 'javascript', ts: 'typescript', 'react.js': 'react', reactjs: 'react',
  'node.js': 'node', nodejs: 'node', 'vue.js': 'vue', postgres: 'postgresql',
  k8s: 'kubernetes', gcp: 'google cloud', ml: 'machine learning', ai: 'artificial intelligence',
  'power bi': 'powerbi', golang: 'go', 'ux/ui': 'ux', 'ui/ux': 'ux',
};
const canon = (s) => SYNONYMS[norm(s)] || norm(s);

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function hasPhrase(text, phrase) {
  if (!phrase) return false;
  const re = new RegExp(`(^|[^a-z0-9+#.])${escapeRe(phrase)}($|[^a-z0-9+#])`, 'i');
  return re.test(text);
}

const STOP = new Set(['and', 'or', 'the', 'of', 'in', 'for', 'a', 'i', 'w', 'z', 'do', 'ds', 'na', 'oraz', '-', '&', '/']);
const significantWords = (s) => norm(s).split(/[^a-z0-9+#]+/).filter((w) => w.length > 1 && !STOP.has(w));

// Orientacyjne kursy do przeliczania widełek na USD (tylko do porównań).
const TO_USD = { USD: 1, EUR: 1.08, GBP: 1.27, PLN: 0.25, CHF: 1.13, CAD: 0.73, AUD: 0.66 };
const toUsd = (v, cur) => (v && TO_USD[cur || 'USD'] ? v * TO_USD[cur || 'USD'] : null);

// Regiony, do których należy dany kraj (słowa wyszukiwane w polu "lokalizacja" oferty).
const COUNTRY_REGIONS = {
  polska: ['poland', 'polska', 'europe', 'eu', 'eea', 'emea', 'cet', 'cee', 'central europe', 'eastern europe'],
  poland: ['poland', 'polska', 'europe', 'eu', 'eea', 'emea', 'cet', 'cee', 'central europe', 'eastern europe'],
  niemcy: ['germany', 'deutschland', 'europe', 'eu', 'emea', 'cet', 'dach'],
  germany: ['germany', 'deutschland', 'europe', 'eu', 'emea', 'cet', 'dach'],
  'wielka brytania': ['uk', 'united kingdom', 'england', 'europe', 'emea', 'gmt'],
  uk: ['uk', 'united kingdom', 'england', 'europe', 'emea', 'gmt'],
  usa: ['usa', 'us', 'united states', 'america', 'north america', 'americas'],
  'stany zjednoczone': ['usa', 'us', 'united states', 'america', 'north america', 'americas'],
  kanada: ['canada', 'north america', 'americas'],
  canada: ['canada', 'north america', 'americas'],
  hiszpania: ['spain', 'europe', 'eu', 'emea', 'cet'],
  portugalia: ['portugal', 'europe', 'eu', 'emea'],
  holandia: ['netherlands', 'europe', 'eu', 'emea', 'cet'],
  francja: ['france', 'europe', 'eu', 'emea', 'cet'],
  irlandia: ['ireland', 'europe', 'eu', 'emea'],
  ukraina: ['ukraine', 'europe', 'emea', 'eastern europe'],
  czechy: ['czech', 'czechia', 'europe', 'eu', 'emea', 'cet', 'cee'],
};
const ANYWHERE = ['worldwide', 'anywhere', 'global', 'world', 'remote', 'everywhere'];
const KNOWN_PLACES = [
  'usa', 'us', 'united states', 'canada', 'uk', 'united kingdom', 'europe', 'eu', 'emea', 'apac', 'asia',
  'latam', 'latin america', 'americas', 'north america', 'germany', 'france', 'spain', 'india', 'australia',
  'brazil', 'mexico', 'poland', 'netherlands', 'ireland', 'israel', 'singapore', 'philippines', 'africa',
];

export function userRegions(country) {
  const c = norm(country);
  if (!c) return [];
  return COUNTRY_REGIONS[c] || [c];
}

function locationFit(location, regions) {
  const loc = norm(location);
  if (!loc || ANYWHERE.some((w) => hasPhrase(loc, w))) return { score: 10, ok: true, label: 'cały świat' };
  if (!regions.length) return { score: 6, ok: null, label: location };
  if (regions.some((r) => hasPhrase(loc, r))) return { score: 10, ok: true, label: location };
  if (KNOWN_PLACES.some((p) => hasPhrase(loc, p))) return { score: 0, ok: false, label: location };
  return { score: 5, ok: null, label: location };
}

const LEVELS = ['intern', 'junior', 'mid', 'senior', 'lead'];
function jobLevel(job) {
  const t = norm(`${job.title} ${job.seniority || ''}`);
  if (/\b(intern|internship|trainee|stazysta|praktykant)\b/.test(t)) return 0;
  if (/\b(junior|entry|graduate|jr)\b/.test(t)) return 1;
  if (/\b(head|director|principal|staff|lead|manager of|vp)\b/.test(t)) return 4;
  if (/\b(senior|sr|expert)\b/.test(t)) return 3;
  if (/\b(mid|middle|regular|intermediate)\b/.test(t)) return 2;
  return null;
}
export function userLevel(years) {
  const y = Number(years) || 0;
  if (y < 1) return 0;
  if (y < 2.5) return 1;
  if (y < 5) return 2;
  if (y < 8) return 3;
  return 4;
}

const TYPE_MAP = [
  ['full_time', /full|pelny|staly|permanent/],
  ['part_time', /part|czesc/],
  ['contract', /contract|b2b|kontrakt/],
  ['freelance', /freelanc/],
  ['internship', /intern/],
];
function jobTypes(job) {
  const t = norm(job.type || '');
  return TYPE_MAP.filter(([, re]) => re.test(t)).map(([k]) => k);
}

const GERMAN_WORDS = /\b(und|wir|sie|mit|fur|bei|eine|einen|deine|ihre|kenntnisse|erfahrung|aufgaben)\b/g;
function looksGerman(text) {
  const m = norm(text).slice(0, 3000).match(GERMAN_WORDS);
  return (m?.length || 0) >= 8;
}

export function profileSkills(p) {
  return [...new Set([...(p.hardSkills || []), ...(p.tools || []), ...(p.softSkills || [])].map(canon).filter(Boolean))];
}

export function scoreJob(job, p) {
  const title = norm(job.title);
  const tagsText = (job.tags || []).map(canon).join(' | ');
  const full = `${title} | ${tagsText} | ${norm(job.description).slice(0, 8000)}`;
  const reasons = [];
  const warnings = [];

  // 1. Stanowisko (0-35)
  const roles = [...(p.targetRoles || []), p.currentRole].filter(Boolean);
  let roleFrac = 0;
  let roleHit = '';
  for (const r of roles) {
    const words = significantWords(r);
    if (!words.length) continue;
    const frac = words.filter((w) => hasPhrase(title, w)).length / words.length;
    if (frac > roleFrac) { roleFrac = frac; roleHit = r; }
  }
  const titleScore = Math.round(35 * roleFrac);
  if (roleFrac >= 0.5) reasons.push(`Stanowisko pasuje do: „${roleHit}”`);

  // 2. Umiejętności (0-35)
  const skills = profileSkills(p);
  const matched = skills.filter((s) => hasPhrase(full, s));
  const skillScore = Math.round(35 * Math.min(1, matched.length / Math.max(1, Math.min(5, skills.length))));
  if (matched.length) reasons.push(`Twoje umiejętności w ofercie: ${matched.slice(0, 6).join(', ')}`);

  const have = new Set(skills);
  const missing = [...new Set((job.tags || []).map(canon))]
    .filter((t) => t && t.length < 30 && !have.has(t) && !/time|remote|contract|full|part|freelance/.test(t))
    .slice(0, 6);

  // 3. Poziom doświadczenia (0-10)
  const jl = jobLevel(job);
  const ul = userLevel(p.yearsExperience);
  let levelScore = 6;
  if (jl !== null) {
    const diff = Math.abs(jl - ul);
    levelScore = diff === 0 ? 10 : diff === 1 ? 6 : 0;
    if (diff === 0) reasons.push(`Poziom ${LEVELS[jl]} odpowiada Twojemu doświadczeniu`);
    else if (jl > ul + 1) warnings.push(`Oferta dla poziomu ${LEVELS[jl]}, wyżej niż Twoje obecne doświadczenie`);
    else if (jl < ul - 1) warnings.push(`Oferta dla poziomu ${LEVELS[jl]}, poniżej Twoich kwalifikacji`);
  }

  // 4. Lokalizacja (0-10)
  const loc = locationFit(job.location, userRegions(p.country));
  if (loc.ok === true) reasons.push(`Dostępna dla Twojej lokalizacji (${loc.label})`);
  if (loc.ok === false) warnings.push(`Ograniczenie lokalizacji: ${loc.label}`);

  // 5. Forma zatrudnienia (0-5)
  const jt = jobTypes(job);
  const wanted = p.employmentTypes || [];
  let typeScore = 3;
  if (jt.length && wanted.length) {
    typeScore = jt.some((t) => wanted.includes(t)) ? 5 : 0;
    if (!typeScore) warnings.push(`Forma zatrudnienia: ${job.type}`);
  }

  // 6. Wynagrodzenie (0-5)
  let salaryScore = 3;
  const userMinUsd = toUsd(Number(p.salaryMin) || 0, p.salaryCurrency);
  const jobMaxUsd = toUsd(job.salaryMax || job.salaryMin, job.currency);
  if (userMinUsd && jobMaxUsd) {
    if (jobMaxUsd >= userMinUsd) { salaryScore = 5; reasons.push('Widełki spełniają Twoje oczekiwania'); }
    else { salaryScore = 0; warnings.push('Widełki poniżej Twojego minimum'); }
  }

  // Kary
  let penalty = 0;
  const speaksGerman = (p.languages || []).some((l) => /niem|german|deutsch/.test(norm(l.lang)));
  if (looksGerman(job.description) && !speaksGerman) {
    penalty += 15;
    warnings.push('Ogłoszenie po niemiecku (prawdopodobnie wymagany niemiecki)');
  }
  if (loc.ok === false) penalty += 20;

  const score = Math.max(0, Math.min(100, titleScore + skillScore + levelScore + loc.score + typeScore + salaryScore - penalty));
  return { score, reasons, warnings, matchedSkills: matched, missingSkills: missing };
}

export function rankJobs(jobs, profile, { minScore = 0, limit = 150 } = {}) {
  return jobs
    .map((job) => ({ ...job, match: scoreJob(job, profile) }))
    .filter((j) => j.match.score >= minScore)
    .sort((a, b) => b.match.score - a.match.score || String(b.date).localeCompare(String(a.date)))
    .slice(0, limit);
}

/** Umiejętności najczęściej wymagane w najlepiej dopasowanych ofertach, których brakuje w profilu. */
export function skillGaps(rankedJobs, profile, top = 40) {
  const have = new Set(profileSkills(profile));
  const counts = new Map();
  for (const j of rankedJobs.slice(0, top)) {
    for (const s of j.match.missingSkills) counts.set(s, (counts.get(s) || 0) + 1);
  }
  return [...counts.entries()]
    .filter(([s]) => !have.has(s))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([skill, count]) => ({ skill, count }));
}

/** Zapytania do API wyszukiwania na podstawie profilu. */
export function buildQueries(p) {
  const q = [...(p.targetRoles || [])];
  if (p.currentRole) q.push(p.currentRole);
  q.push(...(p.hardSkills || []).slice(0, 2));
  return q.filter(Boolean).slice(0, 3);
}
