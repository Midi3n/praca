import './lib/env.js';
import express from 'express';
import { exec } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchAllJobs, SOURCES } from './lib/jobs.js';
import { rankJobs, skillGaps, buildQueries } from './lib/match.js';
import { offlineReport, offlinePlan } from './lib/advisor.js';
import { aiEnabled, streamToSse, consultSystem, planPrompt, jobFitPrompt, profileToText } from './lib/ai.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(here, 'public')));

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

const cleanMessages = (msgs) =>
  (Array.isArray(msgs) ? msgs : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-30)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 20000) }));

app.get('/api/status', (_req, res) => {
  res.json({ ai: aiEnabled(), sources: SOURCES });
});

// Wyszukiwanie i ranking ofert dla profilu
app.post('/api/jobs/search', async (req, res) => {
  try {
    const profile = req.body.profile || {};
    const extra = String(req.body.query || '').trim();
    const queries = extra ? [extra, ...buildQueries(profile)] : buildQueries(profile);
    const { jobs, status, demo } = await fetchAllJobs(queries);

    let pool = jobs;
    if (extra) {
      const q = extra.toLowerCase();
      const filtered = jobs.filter((j) => `${j.title} ${(j.tags || []).join(' ')} ${j.description}`.toLowerCase().includes(q));
      if (filtered.length) pool = filtered;
    }
    const ranked = rankJobs(pool, profile, { minScore: Number(req.body.minScore) || 0 });
    const gaps = skillGaps(ranked, profile);
    res.json({
      total: jobs.length,
      demo,
      status,
      gaps,
      jobs: ranked.map((j) => ({ ...j, description: j.description.slice(0, 6000) })),
    });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

// Konsultacja zawodowa (czat)
app.post('/api/consult', async (req, res) => {
  const { profile = {}, gaps = [], messages } = req.body;
  if (!aiEnabled()) {
    return res.json({ offline: true, text: offlineReport(profile, gaps) });
  }
  const msgs = cleanMessages(messages);
  if (!msgs.length || msgs[0].role !== 'user') {
    msgs.unshift({ role: 'user', content: 'Dzień dobry, proszę o wstępną konsultację na podstawie mojego wywiadu.' });
  }
  await streamToSse(res, { system: consultSystem(profile, gaps), messages: msgs });
});

// Plan kariery
app.post('/api/plan', async (req, res) => {
  const { profile = {}, gaps = [], notes = '' } = req.body;
  if (!aiEnabled()) {
    return res.json({ offline: true, text: offlinePlan(profile, gaps) });
  }
  const extra = notes ? `\n\nDodatkowe ustalenia z konsultacji:\n${String(notes).slice(0, 8000)}` : '';
  await streamToSse(res, {
    system: consultSystem(profile, gaps),
    messages: [{ role: 'user', content: planPrompt() + extra }],
    maxTokens: 32000,
  });
});

// Analiza dopasowania do konkretnej oferty
app.post('/api/job-fit', async (req, res) => {
  const { profile = {}, job } = req.body;
  if (!job) return res.status(400).json({ error: 'Brak oferty' });
  if (!aiEnabled()) {
    return res.json({ offline: true, text: 'Szczegółowa analiza oferty i szkic listu motywacyjnego wymagają doradcy AI (klucz `ANTHROPIC_API_KEY`).' });
  }
  await streamToSse(res, {
    system: consultSystem(profile, []),
    messages: [{ role: 'user', content: jobFitPrompt(job) }],
  });
});

// Profil w formie tekstu (np. do skopiowania dla doradcy/mentora)
app.post('/api/profile-text', (req, res) => {
  res.type('text/plain').send(profileToText(req.body.profile || {}, req.body.gaps || []));
});

const URL_APP = `http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`;

function openBrowser() {
  if (!process.env.OPEN_BROWSER) return;
  const cmd = process.platform === 'win32' ? `start "" "${URL_APP}"`
    : process.platform === 'darwin' ? `open "${URL_APP}"` : `xdg-open "${URL_APP}"`;
  exec(cmd, () => {});
}

const server = app.listen(PORT, HOST, () => {
  console.log(`Planer kariery działa: ${URL_APP}`);
  console.log(aiEnabled() ? 'Doradca AI: włączony' : 'Doradca AI: tryb podstawowy (aby włączyć AI, wpisz klucz API do pliku klucz.txt)');
  console.log('Aby zamknąć aplikację, zamknij to okno (lub naciśnij Ctrl+C).');
  openBrowser();
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`Port ${PORT} jest zajęty, prawdopodobnie aplikacja już działa. Otwieram ${URL_APP}`);
    openBrowser();
    setTimeout(() => process.exit(0), 1500);
  } else {
    throw err;
  }
});
