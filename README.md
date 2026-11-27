# Planer Kariery Zdalnej

Aplikacja webowa, która pomaga zaplanować przyszłość zawodową i wyszukuje **zdalne oferty pracy z całego świata** najlepiej dopasowane do Twojego profilu.

## Co potrafi

1. **Wywiad wstępny** (6 kroków): dane podstawowe i języki, doświadczenie, umiejętności, test zainteresowań zawodowych RIASEC (model Hollanda), wartości i warunki pracy, cele.
2. **Konsultacja zawodowa**: doradca analizuje profil, przedstawia wstępną diagnozę, kierunki kariery, ryzyka i luki, a potem odpowiada na Twoje pytania w formie czatu.
3. **Plan kariery**: plan na 0-3 miesiące, 3-6 miesięcy, 6-12 miesięcy i 1-3 lata z zadaniami do odhaczania (postęp jest zapamiętywany), z możliwością druku / zapisu do PDF.
4. **Oferty pracy zdalnej**: równoległe przeszukiwanie serwisów Remotive, RemoteOK, Arbeitnow, Jobicy i Himalayas, ocena dopasowania 0-100% z uzasadnieniem (stanowisko, umiejętności, poziom doświadczenia, ograniczenia lokalizacji, forma zatrudnienia, widełki, język ogłoszenia).
5. **Luki kompetencyjne z rynku**: lista umiejętności, które najczęściej pojawiają się w ofertach dla Ciebie, a których nie masz w profilu. Trafiają do konsultacji i planu.
6. **Analiza konkretnej oferty**: ocena dopasowania, wskazówki do aplikacji i szkic listu motywacyjnego po angielsku (tryb AI).
7. **Moje aplikacje**: zapisane oferty ze statusem (aplikowano, rozmowa, oferta…) i notatkami.

Dane profilu są przechowywane wyłącznie w Twojej przeglądarce (localStorage). Możesz je wyeksportować i zaimportować jako plik JSON.

## Dwa tryby doradcy

| Tryb | Jak włączyć | Co dostajesz |
|---|---|---|
| **Podstawowy** | domyślnie | analiza regułami: profil RIASEC, sugerowane kierunki, mocne strony, luki, plan z szablonu |
| **Doradca AI (Claude)** | ustaw zmienną `ANTHROPIC_API_KEY` | rozmowna konsultacja, plan w pełni dopasowany do Ciebie, analiza ofert i listy motywacyjne |

Klucz API uzyskasz na https://console.anthropic.com/ (korzystanie z API jest płatne według zużycia). Domyślny model to `claude-opus-5-5`; możesz go zmienić zmienną `CLAUDE_MODEL`.

## Uruchomienie

Wymagany Node.js 18 lub nowszy.

```bash
npm install
```

Tryb podstawowy:

```bash
npm start
```

Z doradcą AI (Linux / macOS):

```bash
ANTHROPIC_API_KEY=twoj-klucz npm start
```

Z doradcą AI (Windows PowerShell):

```powershell
$env:ANTHROPIC_API_KEY="twoj-klucz"; npm start
```

Następnie otwórz http://localhost:3000.

Zmienne opcjonalne: `PORT` (domyślnie 3000), `HOST` (domyślnie 127.0.0.1), `CLAUDE_MODEL`.

## Testy

```bash
npm test
```

## Uwagi

- Oferty pochodzą z publicznych API wymienionych serwisów. Każda oferta prowadzi do oryginalnego ogłoszenia; aplikujesz bezpośrednio u źródła. Odpowiedzi są buforowane (1 h, Remotive 6 h), żeby nie obciążać serwisów.
- Jeśli żaden serwis nie odpowie (np. brak internetu), aplikacja pokaże wyraźnie oznaczone **fikcyjne oferty demonstracyjne**.
- Ocena dopasowania to heurystyka oparta na słowach kluczowych, a przeliczanie walut używa orientacyjnych, stałych kursów (`lib/match.js`). Traktuj ją jako sortowanie, a nie wyrocznię.
- Porady AI nie zastępują konsultacji z księgowym lub prawnikiem w sprawach umów i podatków przy pracy dla zagranicznych firm.

## Struktura

```
server.js            serwer Express i API
lib/jobs.js          pobieranie i normalizacja ofert z 5 serwisów
lib/match.js         algorytm dopasowania i luki kompetencyjne
lib/advisor.js       doradztwo bez AI (RIASEC, plan z szablonu)
lib/ai.js            doradca AI (Claude, strumieniowanie odpowiedzi)
lib/sample-jobs.js   oferty demonstracyjne (tryb offline)
public/              interfejs (HTML, CSS, JS bez kroku budowania)
test/                testy jednostkowe
```
