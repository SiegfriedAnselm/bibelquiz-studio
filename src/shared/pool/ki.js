// KI-Anbindung für „Quiz nach Thema“: Was der Fragenpool zu einem Thema nicht hergibt, schreibt Claude (Anthropic) dazu.
//
// Läuft im Desktop-Programm und im Browser. Es gibt hier keinen Build-Schritt, darum wird die Messages-API direkt
// per fetch aufgerufen (statt über das npm-Paket @anthropic-ai/sdk).
// Den API-Schlüssel gibt man einmal im Dialog „Quiz nach Thema“ ein; er bleibt nur auf diesem Rechner (localStorage).
// Achtung Browser-Version: Andere Seiten unter derselben github.io-Adresse könnten ihn auslesen. Darum in der
// Anthropic-Konsole ein niedriges Ausgabenlimit setzen (Anleitung) – dann kann ein Schlüssel nie viel kosten.

export const KI_MODEL = 'claude-opus-5-5';
const API_URL = 'https://api.anthropic.com/v1/messages';
const KEY_STORAGE = 'bibelquiz-ki-schluessel';

/** Gespeicherter API-Schlüssel (oder ''). */
export function loadKey(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function saveKey(key, storage = globalThis.localStorage) {
  try {
    if (key) storage?.setItem(KEY_STORAGE, key);
    else storage?.removeItem(KEY_STORAGE);
  } catch {
    // privater Modus o. ä. – dann eben nur für diese Sitzung
  }
}

/** So soll eine Frage je Fragetyp aussehen (steht so im Auftrag an die KI). */
const TYPE_HELP = {
  standard: 'normale Frage: "prompt" = Frage, "answer" = kurze, eindeutige Antwort; "hints" und "options" leer, "value" leer.',
  reveal: '„Wer bin ich?“-Rätsel: "prompt" = "Wer bin ich?" (bei Orten "Welcher Ort ist gesucht?"), "hints" = 4 bis 5 Hinweise in Ich-Form, vom schwersten zum leichtesten, "answer" = Name; "options" leer, "value" leer.',
  emoji: 'Emoji-Rätsel: "prompt" = "Welche Geschichte ist das?" (bei Gleichnissen "Welches Gleichnis ist das?"), "hints" = 4 bis 5 kurze Emoji-Gruppen (nur Emojis, kein Text), die die Geschichte der Reihe nach erzählen, "answer" = Name der Geschichte; "options" leer, "value" leer.',
  choice: 'Entweder-Oder mit vier Möglichkeiten: "prompt" = Frage, "options" = genau 4 verschiedene Möglichkeiten, die ERSTE ist die richtige, "answer" = genau die erste Möglichkeit; "hints" leer, "value" leer.',
  estimate: 'Schätzfrage: "prompt" = Frage nach einer Zahl, "value" = die Zahl als Ziffern (z. B. "969"), "answer" = Antwort mit Einheit (z. B. "969 Jahre"); "hints" und "options" leer.',
};

const SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          prompt: { type: 'string' },
          answer: { type: 'string' },
          reference: { type: 'string' },
          hints: { type: 'array', items: { type: 'string' } },
          options: { type: 'array', items: { type: 'string' } },
          value: { type: 'string' },
        },
        required: ['id', 'prompt', 'answer', 'reference', 'hints', 'options', 'value'],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
};

const SYSTEM = `Du schreibst Fragen für ein Bibelquiz einer evangelischen Freikirche in Deutschland (Gemeindeabend, Beamer, Teams gegeneinander).
Regeln:
- Alles auf Deutsch. Namen und Orte wie in der Lutherbibel (z. B. Elia, Elisa, Nebukadnezar, Bethlehem).
- Jede Frage muss sich mit der Bibel belegen lassen. "reference" = Bibelstelle im Format "1. Mose 6,14" oder "Lukas 2,8–20". Keine Legenden, keine Tradition, die nicht in der Bibel steht.
- Antworten kurz und eindeutig – es darf nur eine richtige Antwort geben.
- Schwierigkeit 1 = fast jeder weiß es, 5 = nur Bibelkenner. Kinderfragen: für Kinder von 6 bis 10 Jahren, kurz und einfach.
- Keine Antwort doppelt, und keine der Antworten, die schon im Quiz sind.
- Bleib beim Thema der Kategorie und beim Thema des Quiz.`;

/** Auftrag an die KI für die gegebenen Lücken. */
export function buildRequest(gaps, { theme = '', avoid = [] } = {}) {
  const lines = gaps.map((g) => [
    `- id "${g.id}": Kategorie „${g.category}“${g.description ? ` (${g.description})` : ''}`,
    `  ${g.kids ? 'KINDERFRAGE, ' : ''}Schwierigkeit ${g.level} von 5, Typ ${g.type}: ${TYPE_HELP[g.type] || TYPE_HELP.standard}`,
  ].join('\n'));
  return [
    `Thema des Quiz: ${theme || 'quer durch die Bibel'}`,
    '',
    `Schreibe genau ${gaps.length} Fragen, eine für jede id:`,
    ...lines,
    '',
    avoid.length ? `Diese Antworten gibt es im Quiz schon (nicht noch einmal verwenden): ${avoid.slice(0, 200).join('; ')}` : '',
  ].join('\n');
}

/**
 * Fragt Claude nach Fragen für die Lücken. Liefert { id: Frage }.
 * Wirft einen Fehler mit deutscher Meldung, wenn es nicht klappt (kein Schlüssel, kein Internet …).
 */
export async function askClaude(gaps, context, { apiKey = loadKey(), fetchImpl = globalThis.fetch, model = KI_MODEL, timeoutMs = 180000 } = {}) {
  if (!apiKey) throw new Error('Kein KI-Schlüssel eingetragen.');
  // hängt die Verbindung, nach drei Minuten aufgeben – dann kommen die Fragen aus dem Pool
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await request();
  } finally {
    clearTimeout(timer);
  }

  async function request() {
    const signal = ctrl.signal;
    let res;
    try {
      res = await fetchImpl(API_URL, {
        method: 'POST',
        signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2026-10-21',
          'anthropic-beta': 'server-side-fallback-2026-07-01',
          // der Schlüssel gehört dem Nutzer selbst und bleibt auf seinem Rechner
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: 16000,
          system: SYSTEM,
          output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
          fallbacks: 'default',
          messages: [{ role: 'user', content: buildRequest(gaps, context) }],
        }),
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error('Die KI hat zu lange gebraucht.');
      throw new Error('Keine Verbindung zur KI (Internet?).');
    }
    if (!res.ok) {
      let detail = '';
      try {
        detail = (await res.json())?.error?.message || '';
      } catch { /* egal */ }
      if (res.status === 401) throw new Error('Der KI-Schlüssel stimmt nicht.');
      if (res.status === 429) throw new Error('Die KI ist gerade ausgelastet – bitte gleich noch einmal versuchen.');
      if (res.status === 400 && /credit|balance/i.test(detail)) throw new Error('Das KI-Guthaben ist aufgebraucht.');
      throw new Error(`Die KI hat mit Fehler ${res.status} geantwortet${detail ? `: ${detail}` : ''}.`);
    }
    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error('Die Antwort der KI war nicht lesbar (Internet-Anmeldeseite?).');
    }
    if (data.stop_reason === 'refusal') throw new Error('Die KI wollte diese Fragen nicht schreiben.');
    if (data.stop_reason === 'max_tokens') throw new Error('Die Antwort der KI war zu lang.');
    const textBlock = (data.content || []).find((b) => b.type === 'text');
    let parsed;
    try {
      parsed = JSON.parse(textBlock?.text || '');
    } catch {
      throw new Error('Die Antwort der KI war nicht lesbar.');
    }
    const out = {};
    for (const q of parsed?.questions || []) if (q && typeof q.id === 'string') out[q.id] = q;
    return out;
  }
}
