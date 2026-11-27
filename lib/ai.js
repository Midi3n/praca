// Doradca zawodowy AI (Claude). Działa tylko, gdy dostępne są dane
// uwierzytelniające Anthropic (np. zmienna ANTHROPIC_API_KEY).

import Anthropic from '@anthropic-ai/sdk';
import { topRiasec } from './advisor.js';

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
let client = null;

export function aiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

function getClient() {
  if (!client) client = new Anthropic();
  return client;
}

const SYSTEM = `Jesteś doświadczonym doradcą zawodowym i coachem kariery, specjalizującym się w pracy zdalnej dla międzynarodowych firm. Prowadzisz konsultacje po polsku.

Zasady:
- Opierasz się na profilu klienta z wywiadu oraz na danych z ofert pracy, które otrzymasz. Nie wymyślasz statystyk, stawek ani nazw firm. Jeśli czegoś nie wiesz lub dane są niepewne, mówisz to wprost i podpowiadasz, jak to sprawdzić.
- Jesteś szczery i konkretny: wskazujesz mocne strony, ale też realne ryzyka i luki. Unikasz ogólników.
- Proponujesz konkretne, wykonalne kroki z orientacyjnym czasem, dopasowane do liczby godzin, które klient może poświęcić na rozwój.
- Zadajesz pytania pogłębiające, gdy brakuje informacji potrzebnych do dobrej rady (maks. 2-3 pytania naraz).
- W kwestiach prawnych i podatkowych (umowa B2B, EOR, podatki za granicą) dajesz ogólną orientację i zalecasz konsultację z księgowym lub prawnikiem.
- Piszesz zwięźle, w Markdown (nagłówki ##, listy). Nie używasz długiego myślnika "—"; zamiast niego używasz przecinka, dwukropka lub zwykłego łącznika.`;

export function profileToText(p = {}, gaps = []) {
  const top = topRiasec(p.riasec);
  const langs = (p.languages || []).map((l) => `${l.lang} (${l.level})`).join(', ');
  return [
    `Imię: ${p.name || 'nie podano'}`,
    `Kraj zamieszkania: ${p.country || 'nie podano'}; strefa czasowa: ${p.timezone || 'nie podano'}`,
    `Języki: ${langs || 'nie podano'}`,
    `Obecne/ostatnie stanowisko: ${p.currentRole || 'brak'}; lata doświadczenia: ${p.yearsExperience ?? 'nie podano'}`,
    `Branże: ${(p.industries || []).join(', ') || 'nie podano'}`,
    `Osiągnięcia: ${p.achievements || 'nie podano'}`,
    `Umiejętności twarde: ${(p.hardSkills || []).join(', ') || 'brak'}`,
    `Narzędzia: ${(p.tools || []).join(', ') || 'brak'}`,
    `Kompetencje miękkie: ${(p.softSkills || []).join(', ') || 'brak'}`,
    `Wykształcenie: ${p.education || 'nie podano'}; certyfikaty: ${p.certificates || 'brak'}`,
    `Profil zainteresowań RIASEC (1-5): ${Object.entries(p.riasec || {}).map(([k, v]) => `${k}=${Number(v).toFixed(1)}`).join(', ') || 'brak'}${top.length ? `; dominujące: ${top.map((t) => t.name).join(', ')}` : ''}`,
    `Najważniejsze wartości w pracy: ${(p.values || []).join(', ') || 'nie podano'}`,
    `Preferowane formy zatrudnienia: ${(p.employmentTypes || []).join(', ') || 'dowolne'}`,
    `Minimalne wynagrodzenie roczne brutto: ${p.salaryMin ? `${p.salaryMin} ${p.salaryCurrency || ''}` : 'nie podano'}`,
    `Gotowość do przebranżowienia: ${p.openToChange || 'nie podano'}`,
    `Docelowe stanowiska: ${(p.targetRoles || []).join(', ') || 'nie określono'}`,
    `Cel za rok: ${p.goal1y || 'nie podano'}`,
    `Cel za 3-5 lat: ${p.goal5y || 'nie podano'}`,
    `Czas na naukę tygodniowo: ${p.learningHours || 'nie podano'} h`,
    `Obawy / ograniczenia: ${p.concerns || 'brak'}`,
    gaps.length ? `Umiejętności najczęściej wymagane w dopasowanych ofertach, których brak w profilu (umiejętność: liczba ofert): ${gaps.map((g) => `${g.skill}: ${g.count}`).join(', ')}` : '',
  ].filter(Boolean).join('\n');
}

/**
 * Strumieniuje odpowiedź Claude jako zdarzenia SSE do odpowiedzi Express.
 * messages: [{role:'user'|'assistant', content:string}]
 */
export async function streamToSse(res, { system, messages, maxTokens = 16000 }) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  let aborted = false;
  res.on('close', () => { aborted = true; });

  try {
    const stream = getClient().beta.messages.stream({
      model: MODEL,
      max_tokens: maxTokens,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages,
    });
    for await (const event of stream) {
      if (aborted) { stream.abort(); return; }
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        send({ type: 'text', text: event.delta.text });
      }
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal') {
      send({ type: 'error', error: 'Model odmówił odpowiedzi na to pytanie. Spróbuj je przeformułować.' });
    } else if (final.stop_reason === 'max_tokens') {
      send({ type: 'text', text: '\n\n_(Odpowiedź została ucięta z powodu limitu długości.)_' });
    }
    send({ type: 'done' });
  } catch (err) {
    let msg = 'Błąd połączenia z doradcą AI.';
    if (err instanceof Anthropic.AuthenticationError) msg = 'Nieprawidłowy klucz API Anthropic.';
    else if (err instanceof Anthropic.RateLimitError) msg = 'Przekroczono limit zapytań do API. Spróbuj za chwilę.';
    else if (err instanceof Anthropic.APIError) msg = `Błąd API Anthropic (${err.status ?? 'brak statusu'}): ${err.message}`;
    else if (err instanceof Error) msg = `${msg} ${err.message}`;
    send({ type: 'error', error: msg });
  } finally {
    res.end();
  }
}

export function consultSystem(profile, gaps) {
  return `${SYSTEM}

Profil klienta z wywiadu wstępnego:
${profileToText(profile, gaps)}

Przebieg konsultacji: jeśli to pierwsza wiadomość, przedstaw wstępną diagnozę (mocne strony, dopasowanie do pracy zdalnej, 2-3 najbardziej obiecujące kierunki kariery z uzasadnieniem, główne ryzyka i luki), a na końcu zadaj 2-3 pytania pogłębiające. W kolejnych wiadomościach odpowiadaj na pytania klienta i pogłębiaj rozmowę.`;
}

export function planPrompt() {
  return `Przygotuj spersonalizowany plan rozwoju kariery dla tego klienta, nastawiony na zdobycie i rozwój pracy zdalnej w międzynarodowej firmie.

Wymagany format (Markdown):
# Plan rozwoju zawodowego: <docelowa rola>
Krótko (2-4 zdania): rekomendowana ścieżka i dlaczego, ewentualnie ścieżka alternatywna.
## Etap 1: 0-3 miesiące (...)
## Etap 2: 3-6 miesięcy (...)
## Etap 3: 6-12 miesięcy (...)
## Etap 4: 1-3 lata (...)
W każdym etapie 4-7 konkretnych zadań w formie listy zadań "- [ ] zadanie", z mierzalnym efektem, uwzględniających dostępny czas na naukę. Uwzględnij luki kompetencyjne z rynku.
## Jak mierzyć postępy
Kilka wskaźników (np. liczba aplikacji, odsetek odpowiedzi).
## Ryzyka i plan B
Nie wymyślaj nazw konkretnych kursów ani firm, jeśli nie masz pewności, że istnieją; opisuj rodzaj zasobu.`;
}

export function jobFitPrompt(job) {
  return `Oceń dopasowanie klienta do tej oferty pracy zdalnej. Odpowiedz zwięźle:
## Ocena dopasowania (x/10)
## Co przemawia za
## Czego brakuje i czy da się to szybko nadrobić
## Jak aplikować (3-5 wskazówek: co podkreślić w CV i liście, o co zapytać na rozmowie)
## Szkic listu motywacyjnego (po angielsku, ok. 150 słów)

Oferta:
Stanowisko: ${job.title}
Firma: ${job.company}
Lokalizacja kandydata: ${job.location}
Forma: ${job.type || 'nie podano'}; poziom: ${job.seniority || 'nie podano'}
Wynagrodzenie: ${job.salaryMin ? `${job.salaryMin}-${job.salaryMax || ''} ${job.currency || ''}` : 'nie podano'}
Tagi: ${(job.tags || []).join(', ')}
Opis:
${String(job.description || '').slice(0, 12000)}`;
}
