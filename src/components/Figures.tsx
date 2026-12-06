import React from "react";

/**
 * A sentence with its figures in the mono face and its words in the body
 * face (quality bar, rule 2: the monospace face is for numbers and codes
 * only). "7 h 40 min on the road" sets 7 and 40 in `.num` and "h", "min"
 * and the rest in sans; set whole in `.num`, the units came out
 * wide-spaced inside a sans sentence (Gauntlet U3, round 1). Pure: the
 * digit runs of the text, nothing else, so a town with a number in its
 * name gets that number in mono, which is the rule.
 */
export default function Figures({ text }: { text: string }) {
  // Japanese inside a sentence ("a night near Kawagoe, Mie (川越町)", U56
  // J4b) is set in its own span with lang="ja", so a screen reader reads it
  // in a Japanese voice, as the stop cards' names are (U56 J4a). A sentence
  // with none renders exactly as before: one run, no wrapper.
  const runs = text.split(JA_RUN);
  if (runs.length === 1) return figuresOf(text);
  return (
    <>
      {runs.map((run, i) =>
        i % 2 === 1 ? (
          <span key={i} lang="ja">
            {run}
          </span>
        ) : (
          <React.Fragment key={i}>{figuresOf(run)}</React.Fragment>
        )
      )}
    </>
  );
}

/**
 * Text with each run of Japanese in a lang="ja" span and nothing else
 * changed: for lines that do not set their figures in mono (a roadside row's
 * "71 km along, in Odawara, Kanagawa (小田原市)", U56 J4b).
 */
export function WithJapanese({ text }: { text: string }) {
  const runs = text.split(JA_RUN);
  if (runs.length === 1) return <>{text}</>;
  return (
    <>
      {runs.map((run, i) =>
        i % 2 === 1 ? (
          <span key={i} lang="ja">
            {run}
          </span>
        ) : (
          run
        )
      )}
    </>
  );
}

/**
 * A run of Japanese: kana, kanji, Japanese punctuation and full-width forms
 * (the ideographic space of "道の駅　あやま" among them), with plain spaces
 * inside a run kept in it. The ranges are record.ts's hasJapanese
 * (U+3040 to U+30FF, U+3400 to U+9FFF) plus U+3000 to U+303F and
 * U+FF00 to U+FFEF. Captured, so the split keeps each run at an odd index.
 */
const JA = "\u3000-\u30ff\u3400-\u9fff\uff00-\uffef";
const JA_RUN = new RegExp(`([${JA}](?:[${JA} ]*[${JA}])?)`, "u");

function figuresOf(text: string) {
  // A capturing split puts every figure at an odd index; the empty strings
  // a leading or trailing one leaves render as nothing. A figure followed
  // by its unit ("6 h", "45 min", "494 mi") is kept on one line (Gauntlet
  // U28, critic: "Chicago to 45 min past Elizabethtown · 6" ended a line
  // with "h" alone on the next); the digits still set in mono, the unit in
  // the body face.
  const parts = text.split(/((?:· )?\d+ (?:h|min|mi|km)\b|\d+)/);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        // The separator before a figure travels with it ("· 6 h"), so no
        // line ends on a dangling "·" (U28, round 2).
        const unit = /^((?:· )?)(\d+) (h|min|mi|km)$/.exec(part);
        if (!unit) {
          return (
            <span key={i} className="num">
              {part}
            </span>
          );
        }
        return (
          <span key={i} className="whitespace-nowrap">
            {unit[1]}
            <span className="num">{unit[2]}</span> {unit[3]}
          </span>
        );
      })}
    </>
  );
}
