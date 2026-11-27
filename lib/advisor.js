// Doradztwo bez AI: analiza profilu regułami (test zainteresowań RIASEC
// Hollanda, poziom doświadczenia, luki kompetencyjne z rynku) oraz szablon planu.
// Używane, gdy nie skonfigurowano klucza ANTHROPIC_API_KEY.

import { userLevel } from './match.js';

export const RIASEC = {
  R: {
    name: 'Realistyczny (praktyk)',
    desc: 'Lubisz konkretne, namacalne efekty, pracę z narzędziami, sprzętem i systemami technicznymi.',
    roles: ['DevOps / SRE', 'Administrator systemów', 'Inżynier QA (automatyzacja)', 'Specjalista wsparcia technicznego', 'Inżynier CAD / modelowania 3D'],
  },
  I: {
    name: 'Badawczy (analityk)',
    desc: 'Motywuje Cię rozwiązywanie złożonych problemów, analiza danych i zrozumienie, jak coś działa.',
    roles: ['Analityk danych', 'Data scientist / ML engineer', 'Programista backend', 'Badacz UX', 'Analityk bezpieczeństwa'],
  },
  A: {
    name: 'Artystyczny (twórca)',
    desc: 'Cenisz swobodę, kreatywność i wyrażanie siebie przez projekt, tekst, obraz lub dźwięk.',
    roles: ['Product / UX/UI designer', 'Copywriter / content writer', 'Grafik / motion designer', 'Frontend developer', 'Twórca kursów online'],
  },
  S: {
    name: 'Społeczny (pomocnik)',
    desc: 'Daje Ci energię pomaganie innym, uczenie, wspieranie i praca z ludźmi.',
    roles: ['Customer success manager', 'Trener / edukator online', 'Specjalista HR / People', 'Community manager', 'Coach / mentor'],
  },
  E: {
    name: 'Przedsiębiorczy (lider)',
    desc: 'Lubisz wpływać, przekonywać, prowadzić projekty i ludzi oraz brać odpowiedzialność za wynik.',
    roles: ['Project / product manager', 'Account executive / sprzedaż B2B', 'Growth / performance marketer', 'Team lead', 'Własna działalność / freelancing'],
  },
  C: {
    name: 'Konwencjonalny (organizator)',
    desc: 'Dobrze czujesz się w uporządkowanych procesach, pracy z liczbami, dokumentacją i szczegółem.',
    roles: ['Księgowość / finanse zdalnie', 'Operations specialist', 'Analityk biznesowy', 'Specjalista ds. compliance', 'Wirtualny asystent / administracja'],
  },
};

export function topRiasec(riasec = {}) {
  return Object.entries(riasec)
    .filter(([k, v]) => RIASEC[k] && Number.isFinite(Number(v)))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, v]) => ({ code: k, score: Number(v), ...RIASEC[k] }));
}

const LEVEL_NAMES = ['początkujący (staż / pierwsza praca)', 'junior', 'mid / regular', 'senior', 'lead / ekspert'];

const list = (arr) => (arr && arr.length ? arr.join(', ') : 'nie podano');

export function offlineReport(p, gaps = []) {
  const top = topRiasec(p.riasec);
  const lvl = userLevel(p.yearsExperience);
  const english = (p.languages || []).find((l) => /ang|eng/i.test(l.lang));
  const lines = [];

  lines.push(`## Wstępna diagnoza${p.name ? ` dla: ${p.name}` : ''}`);
  lines.push('');
  lines.push(`Na podstawie wywiadu Twój obecny poziom to: **${LEVEL_NAMES[lvl]}** (${p.yearsExperience || 0} lat doświadczenia${p.currentRole ? `, ostatnio: ${p.currentRole}` : ''}).`);
  lines.push('');

  if (top.length) {
    lines.push('### Twój profil zainteresowań (RIASEC)');
    lines.push(`Kod: **${top.map((t) => t.code).join('')}**`);
    for (const t of top) lines.push(`- **${t.name}** (${t.score.toFixed(1)}/5): ${t.desc}`);
    lines.push('');
    lines.push('### Kierunki zdalne zgodne z Twoimi zainteresowaniami');
    const roles = [...new Set(top.flatMap((t) => t.roles.slice(0, 3)))];
    for (const r of roles) lines.push(`- ${r}`);
    lines.push('');
  }

  lines.push('### Twoje mocne strony');
  lines.push(`- Umiejętności twarde: ${list(p.hardSkills)}`);
  lines.push(`- Narzędzia: ${list(p.tools)}`);
  lines.push(`- Kompetencje miękkie: ${list(p.softSkills)}`);
  if ((p.values || []).length) lines.push(`- Najważniejsze dla Ciebie wartości: ${p.values.join(', ')}`);
  lines.push('');

  lines.push('### Na co zwrócić uwagę');
  if (!english || ['A1', 'A2', 'B1'].includes(english.level)) {
    lines.push('- **Język angielski**: większość zdalnych ofert międzynarodowych wymaga poziomu co najmniej B2. To prawdopodobnie najważniejsza inwestycja na start.');
  }
  if (!(p.targetRoles || []).length) lines.push('- Nie wskazano docelowych stanowisk. Wybierz 1-2 z kierunków powyżej, aby wyszukiwanie ofert było trafniejsze.');
  if ((p.hardSkills || []).length < 4) lines.push('- Lista umiejętności jest krótka. Dopisz wszystkie narzędzia i technologie, których używasz, bo od nich zależy dopasowanie ofert.');
  if (gaps.length) {
    lines.push(`- **Luki względem rynku**: w najlepiej dopasowanych ofertach najczęściej pojawiają się umiejętności, których nie masz w profilu: ${gaps.slice(0, 6).map((g) => `${g.skill} (${g.count})`).join(', ')}.`);
  }
  if (p.concerns) lines.push(`- Twoje obawy: „${p.concerns}”. Warto omówić je z doradcą zawodowym lub mentorem z branży.`);
  lines.push('');
  lines.push('> To automatyczna analiza oparta na regułach. Pełną, rozmowną konsultację z doradcą AI włączysz, ustawiając klucz `ANTHROPIC_API_KEY` (instrukcja w README).');
  return lines.join('\n');
}

export function offlinePlan(p, gaps = []) {
  const target = (p.targetRoles || [])[0] || p.currentRole || 'wybrane stanowisko zdalne';
  const hours = Number(p.learningHours) || 5;
  const gapSkills = gaps.slice(0, 4).map((g) => g.skill);
  const english = (p.languages || []).find((l) => /ang|eng/i.test(l.lang));
  const weakEnglish = !english || ['A1', 'A2', 'B1'].includes(english.level);

  const L = [];
  L.push(`# Plan rozwoju zawodowego: ${target}`);
  L.push('');
  L.push(`Założenie: ok. **${hours} h tygodniowo** na rozwój. Cel długoterminowy: ${p.goal5y || 'do uzupełnienia w wywiadzie'}.`);
  L.push('');
  L.push('## Etap 1: 0-3 miesiące (fundamenty i widoczność)');
  L.push(`- [ ] Zdefiniuj 2-3 docelowe stanowiska i przeczytaj 20 ofert dla „${target}”, notując powtarzające się wymagania`);
  L.push('- [ ] Przygotuj CV po angielsku w formacie 1-2 stron, z wynikami liczbowymi przy każdym stanowisku');
  L.push('- [ ] Zaktualizuj profil LinkedIn (nagłówek z docelową rolą, sekcja „About”, „Open to work: Remote”)');
  if (weakEnglish) L.push('- [ ] Zacznij regularną naukę angielskiego (min. 3 x 30 min tygodniowo, w tym mówienie)');
  for (const s of gapSkills.slice(0, 2)) L.push(`- [ ] Zacznij naukę: **${s}** (kurs + mały projekt praktyczny)`);
  L.push('');
  L.push('## Etap 2: 3-6 miesięcy (portfolio i pierwsze aplikacje)');
  L.push('- [ ] Zbuduj 2 projekty / case studies pokazujące umiejętności z ofert (opublikuj je online)');
  for (const s of gapSkills.slice(2)) L.push(`- [ ] Uzupełnij lukę: **${s}**`);
  L.push('- [ ] Wysyłaj 5-10 dopasowanych aplikacji tygodniowo, każdą z krótkim, spersonalizowanym listem');
  L.push('- [ ] Przećwicz rozmowę rekrutacyjną po angielsku (pytania behawioralne, metoda STAR)');
  L.push('- [ ] Dołącz do 2 społeczności branżowych (Slack/Discord) i nawiąż 10 nowych kontaktów');
  L.push('');
  L.push('## Etap 3: 6-12 miesięcy (pierwsza praca zdalna i stabilizacja)');
  L.push('- [ ] Analizuj wyniki aplikacji co miesiąc (odsetek odpowiedzi) i poprawiaj CV');
  L.push('- [ ] Uporządkuj kwestie formalne pracy zdalnej dla zagranicznej firmy (umowa o pracę przez EOR vs B2B, podatki, ZUS) z księgowym');
  L.push('- [ ] Przygotuj stanowisko pracy i rytm dnia dopasowany do strefy czasowej zespołu');
  L.push('');
  L.push('## Etap 4: 1-3 lata (rozwój)');
  L.push(`- [ ] Cel na 1 rok: ${p.goal1y || 'do uzupełnienia'}`);
  L.push('- [ ] Zdobądź certyfikat lub specjalizację cenioną w Twojej ścieżce');
  L.push('- [ ] Negocjuj podwyżkę lub zmianę na wyższy poziom po 12-18 miesiącach, opierając się na wynikach');
  L.push('');
  L.push('> Plan wygenerowany z szablonu. Z kluczem API doradca AI przygotuje plan w pełni dopasowany do Ciebie.');
  return L.join('\n');
}
