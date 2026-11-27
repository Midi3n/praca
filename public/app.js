// ===== Stan aplikacji (zapisywany tylko w tej przeglądarce) =====
const KEY = 'planer-kariery.v1';
const defaults = () => ({ profile: {}, chat: [], plan: '', planChecks: {}, saved: {}, gaps: [], step: 0 });
let state = defaults();
try {
  const raw = localStorage.getItem(KEY);
  if (raw) state = { ...defaults(), ...JSON.parse(raw) };
} catch { /* brak dostępu do localStorage: działamy w pamięci */ }
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignoruj */ }
};

let AI = false;
let lastJobs = [];

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ===== Minimalny renderer Markdown (z bezpiecznym escapowaniem) =====
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/(^|\s)_([^_]+)_(?=\s|$|[.,;:!?)])/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function md(text, { tasks = false } = {}) {
  const lines = String(text || '').split('\n');
  let html = '';
  let list = null;
  let taskIdx = 0;
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const line of lines) {
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)/))) { close(); const n = Math.min(4, m[1].length); html += `<h${n}>${inline(m[2])}</h${n}>`; }
    else if ((m = line.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)/))) {
      if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; }
      const i = taskIdx++;
      const done = tasks ? !!state.planChecks[i] : m[1].toLowerCase() === 'x';
      html += `<li class="task ${done ? 'done' : ''}"><label><input type="checkbox" data-task="${i}" ${done ? 'checked' : ''} ${tasks ? '' : 'disabled'}><span>${inline(m[2])}</span></label></li>`;
    }
    else if ((m = line.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = line.match(/^>\s?(.*)/))) { close(); html += `<blockquote>${inline(m[1])}</blockquote>`; }
    else if (/^\s*(---|\*\*\*)\s*$/.test(line)) { close(); html += '<hr>'; }
    else if (!line.trim()) { close(); }
    else { close(); html += `<p>${inline(line)}</p>`; }
  }
  close();
  return html;
}

// ===== Komunikacja z serwerem =====
async function postStream(url, body, onText) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    onText(data.text || '');
    return { offline: !!data.offline, text: data.text || '' };
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let full = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      if (!chunk.startsWith('data: ')) continue;
      const ev = JSON.parse(chunk.slice(6));
      if (ev.type === 'text') { full += ev.text; onText(full); }
      if (ev.type === 'error') throw new Error(ev.error);
    }
  }
  return { offline: false, text: full };
}

// ===== Nawigacja =====
function showTab(name) {
  $$('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  $$('.tab').forEach((t) => t.classList.toggle('active', t.id === `tab-${name}`));
  if (name === 'start') renderSummary();
  if (name === 'interview') renderStep();
  if (name === 'consult') openConsult();
  if (name === 'plan') renderPlan();
  if (name === 'saved') renderSaved();
  window.scrollTo({ top: 0 });
}
$$('.tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-goto]');
  if (g) showTab(g.dataset.goto);
});

// ===== Wywiad =====
const RIASEC_Q = [
  ['R', 'Lubię naprawiać, konfigurować lub budować rzeczy (sprzęt, systemy, urządzenia).'],
  ['I', 'Lubię analizować dane i szukać przyczyn problemów.'],
  ['A', 'Potrzebuję w pracy przestrzeni na kreatywność i własne pomysły.'],
  ['S', 'Daje mi satysfakcję pomaganie innym i tłumaczenie im różnych rzeczy.'],
  ['E', 'Lubię przekonywać innych, negocjować i podejmować decyzje.'],
  ['C', 'Lubię porządek, jasne procedury i dokładność.'],
  ['R', 'Wolę zadania z widocznym, praktycznym efektem niż dyskusje i teorię.'],
  ['I', 'Chętnie zgłębiam złożone zagadnienia, nawet bez natychmiastowego zastosowania.'],
  ['A', 'Lubię projektować, pisać, tworzyć grafikę, wideo lub inne treści.'],
  ['S', 'Dobrze czuję się w pracy z klientami, uczniami lub zespołem.'],
  ['E', 'Chętnie biorę odpowiedzialność za projekt, ludzi lub wynik finansowy.'],
  ['C', 'Dobrze pracuje mi się z liczbami, tabelami i dokumentacją.'],
];
const VALUES = ['Wysokie zarobki', 'Elastyczne godziny', 'Stabilność zatrudnienia', 'Rozwój i nauka', 'Sensowna misja firmy', 'Autonomia', 'Równowaga praca-życie', 'Awans i prestiż', 'Praca zespołowa', 'Kreatywność', 'Praca z dowolnego miejsca (digital nomad)'];
const EMP = [['full_time', 'Pełny etat'], ['part_time', 'Część etatu'], ['contract', 'Kontrakt / B2B'], ['freelance', 'Freelance'], ['internship', 'Staż']];
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'ojczysty'];

const STEPS = [
  {
    title: 'O Tobie',
    intro: 'Zacznijmy od podstaw. Kraj zamieszkania jest ważny, bo wiele ofert zdalnych ogranicza się do wybranych regionów.',
    fields: [
      { key: 'name', type: 'text', label: 'Imię', hint: 'Opcjonalnie, aby doradca mógł się do Ciebie zwracać.' },
      { key: 'country', type: 'text', label: 'Kraj zamieszkania', placeholder: 'np. Polska' },
      { key: 'timezone', type: 'text', label: 'Strefa czasowa', placeholder: 'np. CET (UTC+1)' },
      { key: 'languages', type: 'languages', label: 'Języki obce i poziom', hint: 'Dla pracy w międzynarodowych firmach kluczowy jest zwykle angielski.' },
    ],
  },
  {
    title: 'Doświadczenie',
    intro: 'Opowiedz o swojej dotychczasowej drodze zawodowej.',
    fields: [
      { key: 'currentRole', type: 'text', label: 'Obecne lub ostatnie stanowisko', placeholder: 'np. Specjalista ds. marketingu' },
      { key: 'yearsExperience', type: 'number', label: 'Lata doświadczenia zawodowego', min: 0, max: 50 },
      { key: 'industries', type: 'tags', label: 'Branże, w których pracowałeś(-aś)', placeholder: 'np. e-commerce, finanse…' },
      { key: 'achievements', type: 'textarea', label: 'Największe osiągnięcia zawodowe', hint: 'Najlepiej z liczbami: „zwiększyłem sprzedaż o 20%”, „wdrożyłam system dla 50 osób”.' },
      { key: 'education', type: 'text', label: 'Wykształcenie', placeholder: 'np. mgr ekonomii, UEK' },
      { key: 'certificates', type: 'text', label: 'Certyfikaty i kursy' },
    ],
  },
  {
    title: 'Umiejętności',
    intro: 'Im dokładniej wypiszesz umiejętności, tym lepiej aplikacja dopasuje oferty. Wpisz i naciśnij Enter lub przecinek.',
    fields: [
      { key: 'hardSkills', type: 'tags', label: 'Umiejętności twarde / technologie', placeholder: 'np. SQL, Python, SEO, księgowość, React…' },
      { key: 'tools', type: 'tags', label: 'Narzędzia i programy', placeholder: 'np. Excel, Figma, Jira, Salesforce…' },
      { key: 'softSkills', type: 'tags', label: 'Kompetencje miękkie', placeholder: 'np. komunikacja, negocjacje, zarządzanie zespołem…' },
    ],
  },
  {
    title: 'Zainteresowania (test RIASEC)',
    intro: 'Krótki test oparty na modelu zainteresowań zawodowych Hollanda. Oceń, na ile zgadzasz się z każdym zdaniem (1: zupełnie nie, 5: całkowicie tak).',
    fields: [{ key: 'riasecAnswers', type: 'likert' }],
  },
  {
    title: 'Wartości i warunki pracy',
    intro: 'Co jest dla Ciebie naprawdę ważne w pracy?',
    fields: [
      { key: 'values', type: 'multi', options: VALUES.map((v) => [v, v]), label: 'Najważniejsze wartości (wybierz do 4)', max: 4 },
      { key: 'employmentTypes', type: 'multi', options: EMP, label: 'Akceptowane formy zatrudnienia' },
      { key: 'salaryMin', type: 'number', label: 'Minimalne roczne wynagrodzenie brutto', hint: 'Służy do odfiltrowania ofert z za niskimi widełkami. Możesz zostawić puste.', min: 0 },
      { key: 'salaryCurrency', type: 'select', label: 'Waluta', options: [['PLN', 'PLN'], ['EUR', 'EUR'], ['USD', 'USD'], ['GBP', 'GBP']] },
      { key: 'openToChange', type: 'select', label: 'Czy rozważasz przebranżowienie?', options: [['', 'wybierz…'], ['tak', 'Tak, chętnie'], ['może', 'Może, jeśli ma to sens'], ['nie', 'Nie, chcę rozwijać się w obecnej dziedzinie']] },
    ],
  },
  {
    title: 'Cele',
    intro: 'Na koniec: dokąd zmierzasz? Nie musisz mieć pewności, doradca pomoże to doprecyzować.',
    fields: [
      { key: 'targetRoles', type: 'tags', label: 'Docelowe stanowiska (po angielsku dają lepsze wyniki wyszukiwania)', placeholder: 'np. Data Analyst, Customer Success Manager…' },
      { key: 'goal1y', type: 'textarea', label: 'Gdzie chcesz być za rok?' },
      { key: 'goal5y', type: 'textarea', label: 'Gdzie chcesz być za 3-5 lat?' },
      { key: 'learningHours', type: 'number', label: 'Ile godzin tygodniowo możesz poświęcić na naukę i rozwój?', min: 0, max: 60 },
      { key: 'concerns', type: 'textarea', label: 'Obawy, ograniczenia, pytania do doradcy', hint: 'np. opieka nad dziećmi, brak dyplomu, stres przed rozmowami po angielsku…' },
    ],
  },
];

function computeRiasec(answers = {}) {
  const sums = {}; const counts = {};
  RIASEC_Q.forEach(([k], i) => {
    const v = Number(answers[i]);
    if (v) { sums[k] = (sums[k] || 0) + v; counts[k] = (counts[k] || 0) + 1; }
  });
  const out = {};
  for (const k of Object.keys(sums)) out[k] = sums[k] / counts[k];
  return out;
}

function tagInput(key, placeholder) {
  const wrap = document.createElement('div');
  wrap.className = 'tag-input';
  const input = document.createElement('input');
  input.placeholder = placeholder || 'wpisz i naciśnij Enter';
  const draw = () => {
    $$('.chip', wrap).forEach((c) => c.remove());
    for (const [i, t] of (state.profile[key] || []).entries()) {
      const c = document.createElement('span');
      c.className = 'chip';
      c.innerHTML = `${esc(t)} <button type="button" aria-label="usuń">✕</button>`;
      c.querySelector('button').onclick = () => { state.profile[key].splice(i, 1); save(); draw(); };
      wrap.insertBefore(c, input);
    }
  };
  const add = () => {
    const vals = input.value.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
    if (!vals.length) return;
    const cur = state.profile[key] || [];
    for (const v of vals) if (!cur.some((x) => x.toLowerCase() === v.toLowerCase())) cur.push(v);
    state.profile[key] = cur; input.value = ''; save(); draw();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
    if (e.key === 'Backspace' && !input.value && (state.profile[key] || []).length) { state.profile[key].pop(); save(); draw(); }
  });
  input.addEventListener('blur', add);
  wrap.appendChild(input);
  wrap.addEventListener('click', () => input.focus());
  draw();
  return wrap;
}

function renderField(f) {
  const p = state.profile;
  const box = document.createElement('label');
  box.className = 'field';
  if (f.label) box.innerHTML = `<span>${esc(f.label)}</span>${f.hint ? `<small>${esc(f.hint)}</small>` : ''}`;
  const set = (v) => { p[f.key] = v; save(); };

  if (f.type === 'text' || f.type === 'number') {
    const i = document.createElement('input');
    i.type = f.type; i.value = p[f.key] ?? ''; i.placeholder = f.placeholder || '';
    if (f.min !== undefined) i.min = f.min;
    if (f.max !== undefined) i.max = f.max;
    i.oninput = () => set(f.type === 'number' ? (i.value === '' ? '' : Number(i.value)) : i.value);
    box.appendChild(i);
  } else if (f.type === 'textarea') {
    const t = document.createElement('textarea');
    t.rows = 3; t.value = p[f.key] || ''; t.oninput = () => set(t.value);
    box.appendChild(t);
  } else if (f.type === 'select') {
    const s = document.createElement('select');
    s.innerHTML = f.options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    s.value = p[f.key] ?? f.options[0][0];
    if (p[f.key] === undefined) set(s.value);
    s.onchange = () => set(s.value);
    box.appendChild(s);
  } else if (f.type === 'tags') {
    box.appendChild(tagInput(f.key, f.placeholder));
  } else if (f.type === 'multi') {
    const d = document.createElement('div');
    d.className = 'options';
    const cur = new Set(p[f.key] || []);
    d.innerHTML = f.options.map(([v, l]) => `<label><input type="checkbox" value="${esc(v)}" ${cur.has(v) ? 'checked' : ''}> ${esc(l)}</label>`).join('');
    d.onchange = (e) => {
      const checked = $$('input:checked', d).map((x) => x.value);
      if (f.max && checked.length > f.max) { e.target.checked = false; return; }
      set(checked);
    };
    box.appendChild(d);
  } else if (f.type === 'languages') {
    const d = document.createElement('div');
    const draw = () => {
      const langs = p.languages || (p.languages = [{ lang: 'angielski', level: 'B2' }]);
      d.innerHTML = langs.map((l, i) => `
        <div class="lang-row">
          <input data-i="${i}" data-k="lang" value="${esc(l.lang)}" placeholder="język">
          <select data-i="${i}" data-k="level">${LEVELS.map((x) => `<option ${x === l.level ? 'selected' : ''}>${x}</option>`).join('')}</select>
          <button type="button" data-del="${i}" aria-label="usuń">✕</button>
        </div>`).join('') + '<button type="button" data-add>+ dodaj język</button>';
    };
    draw(); save();
    d.addEventListener('input', (e) => {
      const { i, k } = e.target.dataset;
      if (i !== undefined) { p.languages[i][k] = e.target.value; save(); }
    });
    d.addEventListener('click', (e) => {
      if (e.target.dataset.del !== undefined) { e.preventDefault(); p.languages.splice(Number(e.target.dataset.del), 1); save(); draw(); }
      if (e.target.hasAttribute('data-add')) { e.preventDefault(); p.languages.push({ lang: '', level: 'B1' }); save(); draw(); }
    });
    box.appendChild(d);
  } else if (f.type === 'likert') {
    const ans = p.riasecAnswers || (p.riasecAnswers = {});
    const d = document.createElement('div');
    d.innerHTML = RIASEC_Q.map(([, q], i) => `
      <div class="likert"><p>${i + 1}. ${esc(q)}</p><div class="scale">
        ${[1, 2, 3, 4, 5].map((v) => `<label><input type="radio" name="rq${i}" value="${v}" ${Number(ans[i]) === v ? 'checked' : ''}>${['zdecydowanie nie', 'raczej nie', 'trudno powiedzieć', 'raczej tak', 'zdecydowanie tak'][v - 1]}</label>`).join('')}
      </div></div>`).join('');
    d.onchange = (e) => {
      const i = Number(e.target.name.slice(2));
      ans[i] = Number(e.target.value);
      p.riasec = computeRiasec(ans);
      save();
    };
    return d;
  }
  return box;
}

function renderStep() {
  const i = Math.max(0, Math.min(STEPS.length - 1, state.step || 0));
  const s = STEPS[i];
  const el = $('#interview-step');
  el.innerHTML = `<h2>${esc(s.title)}</h2><p class="muted">${esc(s.intro)}</p>`;
  const body = document.createElement('div');
  const numeric = s.fields.filter((f) => ['salaryMin', 'salaryCurrency'].includes(f.key));
  if (numeric.length === 2) {
    for (const f of s.fields.filter((x) => !numeric.includes(x))) {
      if (f.key === 'openToChange') {
        const g = document.createElement('div'); g.className = 'grid2';
        numeric.forEach((n) => g.appendChild(renderField(n)));
        body.appendChild(g);
      }
      body.appendChild(renderField(f));
    }
  } else {
    s.fields.forEach((f) => body.appendChild(renderField(f)));
  }
  el.appendChild(body);
  $('#progress-bar').style.width = `${((i + 1) / STEPS.length) * 100}%`;
  $('#step-label').textContent = `Krok ${i + 1} z ${STEPS.length}`;
  $('#btn-prev').disabled = i === 0;
  $('#btn-next').textContent = i === STEPS.length - 1 ? 'Zakończ i przejdź do konsultacji →' : 'Dalej →';
}
$('#btn-prev').onclick = () => { state.step = Math.max(0, state.step - 1); save(); renderStep(); };
$('#btn-next').onclick = () => {
  if (state.step >= STEPS.length - 1) {
    state.profile.completedAt = new Date().toISOString();
    save();
    showTab('consult');
    return;
  }
  state.step += 1; save(); renderStep(); window.scrollTo({ top: 0 });
};

// ===== Podsumowanie profilu =====
function renderSummary() {
  const p = state.profile;
  const el = $('#profile-summary');
  if (!p.completedAt && !p.currentRole && !(p.hardSkills || []).length) {
    el.innerHTML = '<h2>Twój profil</h2><p class="muted">Profil jest pusty. Wypełnij wywiad, aby otrzymać konsultację, plan i dopasowane oferty.</p>';
    return;
  }
  const r = p.riasec || {};
  const top = Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k).join('');
  el.innerHTML = `
    <div class="row between"><h2>Twój profil</h2><button data-goto="interview">Edytuj wywiad</button></div>
    <p><b>${esc(p.name || 'Bez imienia')}</b>, ${esc(p.currentRole || 'brak stanowiska')}, ${esc(p.yearsExperience || 0)} lat doświadczenia, ${esc(p.country || 'kraj nieznany')}</p>
    ${top ? `<p>Kod zainteresowań RIASEC: <b>${top}</b></p>` : ''}
    <p>Cele: ${(p.targetRoles || []).map((t) => `<span class="chip">${esc(t)}</span>`).join(' ') || '<span class="muted">nie określono</span>'}</p>
    <div class="chips">${[...(p.hardSkills || []), ...(p.tools || [])].map((t) => `<span class="chip good">${esc(t)}</span>`).join('')}</div>`;
}

// ===== Konsultacja =====
const SUGGESTIONS = [
  'Jakie 3 ścieżki kariery zdalnej najbardziej do mnie pasują?',
  'Czego mi brakuje, żeby dostać pracę w międzynarodowej firmie?',
  'Jak przygotować CV pod oferty zdalne?',
  'Jak przygotować się do rozmowy rekrutacyjnej po angielsku?',
  'Umowa B2B czy etat przez EOR: na co uważać?',
  'Jak negocjować wynagrodzenie w zagranicznej firmie?',
];

function renderChat(streamingText) {
  const el = $('#chat');
  const msgs = state.chat.filter((m) => !m.hidden);
  el.innerHTML = msgs.map((m) => `<div class="msg ${m.role} ${m.error ? 'error' : ''} md">${m.role === 'user' ? esc(m.content) : md(m.content)}</div>`).join('');
  if (streamingText !== undefined) el.innerHTML += `<div class="msg assistant md typing">${md(streamingText) || '<p>Doradca analizuje Twój profil…</p>'}</div>`;
  if (streamingText !== undefined) el.scrollTop = el.scrollHeight;
  else if (el.lastElementChild) el.scrollTop = el.lastElementChild.offsetTop - el.offsetTop - 8;
  $('#chat-suggestions').innerHTML = AI ? SUGGESTIONS.map((s) => `<button class="chip" type="button">${esc(s)}</button>`).join('') : '';
  $('#chat-form').classList.toggle('hidden', !AI);
}

let chatBusy = false;
async function sendChat(text, { hidden = false } = {}) {
  if (chatBusy) return;
  chatBusy = true;
  if (text) state.chat.push({ role: 'user', content: text, hidden });
  save();
  renderChat('');
  try {
    const res = await postStream('/api/consult', {
      profile: state.profile,
      gaps: state.gaps,
      messages: state.chat.filter((m) => !m.error).map(({ role, content }) => ({ role, content })),
    }, (t) => renderChat(t));
    state.chat.push({ role: 'assistant', content: res.text, offline: res.offline });
  } catch (e) {
    state.chat.push({ role: 'assistant', content: `Błąd: ${e.message}`, error: true });
  }
  chatBusy = false;
  save();
  renderChat();
}

function openConsult() {
  if (!state.profile.completedAt && !(state.profile.hardSkills || []).length) {
    $('#chat').innerHTML = '<div class="msg assistant">Najpierw wypełnij wywiad wstępny, abym mógł przygotować konsultację. <button data-goto="interview">Przejdź do wywiadu</button></div>';
    $('#chat-form').classList.add('hidden');
    return;
  }
  if (!state.chat.length) {
    sendChat('Dzień dobry, proszę o wstępną konsultację na podstawie mojego wywiadu.', { hidden: true });
  } else {
    renderChat();
  }
}
$('#chat-form').onsubmit = (e) => {
  e.preventDefault();
  const t = $('#chat-input').value.trim();
  if (!t) return;
  $('#chat-input').value = '';
  sendChat(t);
};
$('#chat-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#chat-form').requestSubmit(); }
});
$('#chat-suggestions').onclick = (e) => { if (e.target.matches('button.chip')) sendChat(e.target.textContent); };
$('#btn-chat-reset').onclick = () => {
  if (!confirm('Rozpocząć nową konsultację? Obecna rozmowa zostanie usunięta.')) return;
  state.chat = []; save(); openConsult();
};

// ===== Plan =====
function planProgress() {
  const total = (state.plan.match(/^\s*[-*]\s+\[( |x|X)\]/gm) || []).length;
  const done = Object.values(state.planChecks).filter(Boolean).length;
  $('#plan-progress').textContent = total ? `Wykonano ${done} z ${total} zadań (${Math.round((done / total) * 100)}%)` : '';
}
function renderPlan(streaming) {
  const el = $('#plan');
  if (streaming !== undefined) { el.innerHTML = md(streaming); el.classList.add('typing'); return; }
  el.classList.remove('typing');
  el.innerHTML = state.plan ? md(state.plan, { tasks: true }) : '<p class="muted">Nie masz jeszcze planu. Kliknij „Wygeneruj plan”. Najlepsze efekty da wcześniejsze wyszukanie ofert (luki kompetencyjne) i rozmowa z doradcą.</p>';
  $('#btn-plan').textContent = state.plan ? 'Wygeneruj nowy plan' : 'Wygeneruj plan';
  planProgress();
}
$('#plan').addEventListener('change', (e) => {
  if (!e.target.dataset.task) return;
  state.planChecks[e.target.dataset.task] = e.target.checked;
  e.target.closest('li').classList.toggle('done', e.target.checked);
  save(); planProgress();
});
$('#btn-plan').onclick = async () => {
  if (state.plan && !confirm('Nowy plan zastąpi obecny (wraz z odhaczonymi zadaniami). Kontynuować?')) return;
  const btn = $('#btn-plan');
  btn.disabled = true;
  const notes = state.chat.filter((m) => !m.hidden && !m.error).map((m) => `${m.role === 'user' ? 'Klient' : 'Doradca'}: ${m.content}`).join('\n\n').slice(-8000);
  try {
    const res = await postStream('/api/plan', { profile: state.profile, gaps: state.gaps, notes }, (t) => renderPlan(t));
    state.plan = res.text; state.planChecks = {};
  } catch (e) {
    alert(`Nie udało się wygenerować planu: ${e.message}`);
  }
  btn.disabled = false;
  save(); renderPlan();
};
$('#btn-plan-print').onclick = () => { showTab('plan'); window.print(); };

// ===== Oferty =====
const fmtMoney = (j) => {
  if (!j.salaryMin && !j.salaryMax) return '';
  const f = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : n);
  return `${j.salaryMin ? f(j.salaryMin) : ''}${j.salaryMax && j.salaryMax !== j.salaryMin ? `-${f(j.salaryMax)}` : ''} ${j.currency || ''}`.trim();
};
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('pl-PL') : '');

function jobCard(j) {
  const s = j.match.score;
  const saved = !!state.saved[j.id];
  return `
  <article class="card job" data-id="${esc(j.id)}">
    <div class="score ${s >= 65 ? 'hi' : s >= 40 ? 'mid' : ''}" title="Dopasowanie do profilu">${s}%</div>
    <div>
      <h3>${esc(j.title)}</h3>
      <div class="meta">
        <span>🏢 ${esc(j.company || 'firma nieznana')}</span>
        <span>🌍 ${esc(j.location)}</span>
        ${fmtMoney(j) ? `<span>💰 ${esc(fmtMoney(j))}</span>` : ''}
        ${j.type ? `<span>📄 ${esc(j.type)}</span>` : ''}
        ${j.date ? `<span>📅 ${fmtDate(j.date)}</span>` : ''}
        <span>źródło: ${esc(j.source)}</span>
      </div>
      <ul class="reasons">
        ${j.match.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}
        ${j.match.warnings.map((r) => `<li class="w">${esc(r)}</li>`).join('')}
      </ul>
      ${j.match.missingSkills.length ? `<div class="chips"><span class="small muted">Warto znać:</span>${j.match.missingSkills.map((t) => `<span class="chip miss">${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="desc hidden">${esc(j.description)}</div>
      <div class="row">
        <a href="${esc(j.url)}" target="_blank" rel="noopener"><button type="button" class="primary">Otwórz ofertę ↗</button></a>
        <button type="button" data-act="desc">Pokaż opis</button>
        <button type="button" data-act="save">${saved ? '★ Zapisana' : '☆ Zapisz'}</button>
        <button type="button" data-act="fit">Analiza dopasowania ${AI ? 'AI' : ''}</button>
      </div>
    </div>
  </article>`;
}

function renderJobs() {
  const src = $('#jobs-source').value;
  const sort = $('#jobs-sort').value;
  const eligible = $('#jobs-eligible').checked;
  const min = Number($('#jobs-min').value);
  let list = lastJobs.filter((j) => j.match.score >= min && (!src || j.source === src));
  if (eligible) list = list.filter((j) => !j.match.warnings.some((w) => w.startsWith('Ograniczenie lokalizacji')));
  if (sort === 'date') list.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (sort === 'salary') list.sort((a, b) => (b.salaryMax || b.salaryMin || 0) - (a.salaryMax || a.salaryMin || 0));
  $('#jobs-list').innerHTML = list.length
    ? list.slice(0, 80).map(jobCard).join('')
    : (lastJobs.length ? '<div class="card muted">Brak ofert spełniających filtry. Obniż próg dopasowania lub zmień filtry.</div>' : '');
}

async function searchJobs() {
  const btn = $('#jobs-form button[type=submit]');
  btn.disabled = true;
  $('#jobs-status').textContent = 'Przeszukuję serwisy z pracą zdalną… (pierwsze wyszukiwanie może potrwać kilkanaście sekund)';
  try {
    const res = await fetch('/api/jobs/search', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: state.profile, query: $('#jobs-query').value }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    lastJobs = data.jobs;
    state.gaps = data.gaps; save();
    const st = Object.entries(data.status).map(([k, v]) => (v.ok ? `${k}: ${v.count}` : `${k}: niedostępne`)).join(' · ');
    $('#jobs-status').innerHTML = `${data.demo ? '<div class="banner">Żaden serwis z ofertami nie odpowiedział (brak internetu lub blokada). Pokazuję <b>fikcyjne oferty demonstracyjne</b>.</div>' : ''}Przeanalizowano ${data.total} ofert. ${esc(st)}`;
    const sel = $('#jobs-source');
    const cur = sel.value;
    sel.innerHTML = '<option value="">Wszystkie źródła</option>' + [...new Set(lastJobs.map((j) => j.source))].map((s) => `<option>${esc(s)}</option>`).join('');
    sel.value = cur;
    renderGaps(data.gaps);
    renderJobs();
  } catch (e) {
    $('#jobs-status').textContent = `Błąd wyszukiwania: ${e.message}`;
  }
  btn.disabled = false;
}
function renderGaps(gaps) {
  const el = $('#gaps');
  if (!gaps.length) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.innerHTML = `<h3>Czego szukają pracodawcy w ofertach dla Ciebie?</h3>
    <p class="small muted">Umiejętności najczęściej wymieniane w najlepiej dopasowanych ofertach, których nie ma w Twoim profilu (liczba ofert). Zostaną uwzględnione w konsultacji i planie.</p>
    <div class="chips">${gaps.map((g) => `<span class="chip miss">${esc(g.skill)} (${g.count})</span>`).join('')}</div>`;
}

$('#jobs-form').onsubmit = (e) => { e.preventDefault(); searchJobs(); };
$('#jobs-min').oninput = () => { $('#jobs-min-val').textContent = $('#jobs-min').value; renderJobs(); };
['#jobs-source', '#jobs-sort', '#jobs-eligible'].forEach((s) => $(s).addEventListener('change', renderJobs));
$('#jobs-list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const card = b.closest('.job');
  const job = lastJobs.find((j) => j.id === card.dataset.id);
  if (b.dataset.act === 'desc') { const d = $('.desc', card); d.classList.toggle('hidden'); b.textContent = d.classList.contains('hidden') ? 'Pokaż opis' : 'Ukryj opis'; }
  if (b.dataset.act === 'save') { toggleSave(job); b.textContent = state.saved[job.id] ? '★ Zapisana' : '☆ Zapisz'; }
  if (b.dataset.act === 'fit') jobFit(job);
});

function toggleSave(job) {
  if (state.saved[job.id]) delete state.saved[job.id];
  else {
    const { description, ...rest } = job;
    state.saved[job.id] = { job: { ...rest, description: description.slice(0, 3000) }, status: 'zapisana', note: '', savedAt: new Date().toISOString() };
  }
  save(); updateSavedCount();
}

async function jobFit(job) {
  const dlg = $('#modal');
  $('#modal-title').textContent = `${job.title} · ${job.company || ''}`;
  const body = $('#modal-body');
  const m = job.match;
  const local = `**Dopasowanie (algorytm): ${m.score}%**\n\n${m.reasons.map((r) => `- ${r}`).join('\n')}\n${m.warnings.map((r) => `- ⚠ ${r}`).join('\n')}\n\n${m.missingSkills.length ? `Umiejętności z oferty, których brak w Twoim profilu: ${m.missingSkills.join(', ')}` : ''}\n\n---\n`;
  body.innerHTML = md(local);
  dlg.showModal();
  try {
    await postStream('/api/job-fit', { profile: state.profile, job }, (t) => { body.innerHTML = md(local + t); });
  } catch (e) {
    body.innerHTML = md(`${local}\n\nBłąd: ${e.message}`);
  }
}
$('#modal-close').onclick = () => $('#modal').close();

// ===== Zapisane / aplikacje =====
const STATUSES = ['zapisana', 'aplikowano', 'rozmowa', 'zadanie rekrutacyjne', 'oferta', 'odrzucona', 'rezygnacja'];
function updateSavedCount() {
  const n = Object.keys(state.saved).length;
  $('#saved-count').textContent = n || '';
}
function renderSaved() {
  const items = Object.entries(state.saved).sort((a, b) => b[1].savedAt.localeCompare(a[1].savedAt));
  const el = $('#saved-list');
  if (!items.length) { el.innerHTML = '<p class="muted">Nie zapisano jeszcze żadnych ofert. Zapisuj je w zakładce „Oferty pracy”.</p>'; return; }
  const counts = STATUSES.map((s) => [s, items.filter(([, v]) => v.status === s).length]).filter(([, n]) => n);
  el.innerHTML = `<div class="chips">${counts.map(([s, n]) => `<span class="chip">${esc(s)}: ${n}</span>`).join('')}</div>` + items.map(([id, v]) => `
    <div class="saved-item" data-id="${esc(id)}">
      <div>
        <b><a href="${esc(v.job.url)}" target="_blank" rel="noopener">${esc(v.job.title)}</a></b>
        <div class="meta"><span>${esc(v.job.company || '')}</span><span>${esc(v.job.location)}</span><span>dopasowanie ${v.job.match?.score ?? '?'}%</span><span>zapisano ${fmtDate(v.savedAt)}</span></div>
      </div>
      <div class="row">
        <select data-k="status">${STATUSES.map((s) => `<option ${s === v.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <button data-del title="Usuń">✕</button>
      </div>
      <textarea data-k="note" rows="2" placeholder="Notatki: data aplikacji, osoba kontaktowa, kolejne kroki…">${esc(v.note)}</textarea>
    </div>`).join('');
}
$('#saved-list').addEventListener('input', (e) => {
  const item = e.target.closest('.saved-item');
  if (!item || !e.target.dataset.k) return;
  state.saved[item.dataset.id][e.target.dataset.k] = e.target.value;
  save();
  if (e.target.dataset.k === 'status') renderSaved();
});
$('#saved-list').addEventListener('click', (e) => {
  if (!e.target.hasAttribute('data-del')) return;
  delete state.saved[e.target.closest('.saved-item').dataset.id];
  save(); updateSavedCount(); renderSaved();
});

// ===== Eksport / import / reset =====
$('#btn-export').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `planer-kariery-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};
$('#file-import').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (typeof data !== 'object' || !data.profile) throw new Error('nieprawidłowy plik');
    state = { ...defaults(), ...data }; save(); updateSavedCount(); renderSummary();
    alert('Dane zaimportowane.');
  } catch (err) { alert(`Nie udało się zaimportować: ${err.message}`); }
};
$('#btn-reset').onclick = () => {
  if (!confirm('Usunąć wszystkie dane (profil, konsultację, plan, zapisane oferty)?')) return;
  state = defaults(); save(); updateSavedCount(); renderSummary();
};

// ===== Start =====
(async () => {
  try {
    const st = await (await fetch('/api/status')).json();
    AI = st.ai;
  } catch { AI = false; }
  const b = $('#ai-badge');
  b.textContent = AI ? 'Doradca AI: włączony' : 'Doradca AI: tryb podstawowy';
  b.className = `badge ${AI ? 'on' : 'off'}`;
  b.title = AI ? 'Konsultacja prowadzona przez Claude' : 'Brak klucza ANTHROPIC_API_KEY: analiza i plan generowane regułami';
  updateSavedCount();
  renderSummary();
})();
