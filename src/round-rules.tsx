import { Icon } from "./icons";
import type { RoundRule } from "./types";
import { appArt } from "./theme";

export const ROUND_RULES = {
  classic: {
    name: "Classic",
    headline: "Give a spoken clue.",
    short: "Give a spoken clue. Don’t say the word.",
    instruction: "Choose a clue linked to your word.",
    detail: "Keep the hidden word to yourself.",
    next: "Choose a topic together next.",
    reminder: "Spoken clues",
  },
  act_it: {
    name: "Act It",
    headline: "Show it silently.",
    short: "Act it out silently. No speaking or spelling.",
    instruction: "Act out a clue linked to your word.",
    detail: "Talking is allowed during discussion.",
    next: "Only act-ready topics come next.",
    reminder: "No words or sounds",
  },
  sound_only: {
    name: "Sound Only",
    headline: "Make some noise.",
    short: "Make a sound. No words or gestures.",
    instruction: "Make a sound linked to your word.",
    detail: "Talking is allowed during discussion.",
    next: "Only sound-ready topics come next.",
    reminder: "No words",
  },
  two_truths: {
    name: "Two Truths and a Lie", headline: "Keep them guessing.",
    short: "Say two true clues and one believable lie. Mix up the order.",
    instruction: "Say two true clues and one believable lie. Mix up the order.",
    detail: "Keep your lie to yourself until Results.", next: "Topic voting opens next", reminder: "Three short clues",
  },
  if_it_could_talk: {
    name: "If It Could Talk", headline: "Give it a voice.",
    short: "Become the secret word. Start with I or my.",
    instruction: "Speak as the word. Start with I or my.",
    detail: "Give one clue in first person.", next: "Topic voting opens next", reminder: "Speak in first person",
  },
  sell_it: {
    name: "Sell It", headline: "Make your pitch.",
    short: "Start with “You should buy it because…”",
    instruction: "You should buy it because…",
    detail: "Finish with one indirect selling point.", next: "Topic voting opens next", reminder: "One selling point",
  },
} satisfies Record<RoundRule, Record<string, string>>;

export function RuleArt({ rule }: { rule: RoundRule }) {
  // Engraved rule illustrations (app art A5), one per round rule.
  return (
    <img
      className="rule-art"
      src={appArt(`a5-rule-${rule.replace(/_/g, "-")}`)}
      alt=""
      draggable={false}
      decoding="async"
    />
  );
}

export function RuleIndicator({ rule }: { rule: RoundRule }) {
  return (
    <p className="round-rule-indicator">
      <Icon
        name={
          rule === "sound_only"
            ? "waveform"
            : rule === "act_it"
              ? "body"
              : "chat"
        }
        size={22}
      />
      <span>
        {ROUND_RULES[rule].name} · {ROUND_RULES[rule].reminder}
      </span>
    </p>
  );
}

export function RandomRulesSwitch({ checked, disabled, toggle }: { checked: boolean; disabled?: boolean; toggle: () => void }) {
  return <div className="round-settings-toggle kickoff-toggle">
    <strong>Random rules</strong>
    <button type="button" className="rule-switch" role="switch" aria-label="Random rules" aria-checked={checked} disabled={disabled} onClick={toggle} />
  </div>;
}
