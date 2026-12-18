// Ideas for the dare giver, shown only on their phone. The giver still says
// the dare out loud and can ignore these. Every idea is safe for a mixed-age
// table: no drinking, no touching anyone, nothing that needs a phone, nothing
// that makes fun of a person.
export const DARE_IDEAS = [
  "Talk like a pirate until the next round starts.",
  "Sing the first line of any song.",
  "Tell a joke. If nobody laughs, tell another.",
  "Do 10 jumping jacks.",
  "Act out an animal until someone guesses it.",
  "Give a 20-second speech on why socks matter.",
  "Say the alphabet backwards as far as you can.",
  "Hold a plank for 20 seconds.",
  "Say one kind thing about every player.",
  "Do a robot dance for 10 seconds.",
  "Whisper everything until the next round starts.",
  "Make up a two-line poem about the player on your left.",
  "Replay how you voted, in slow motion.",
  "Say “red lorry, yellow lorry” three times fast.",
  "Hum a song until someone names it.",
  "Describe the next minute like a nature show.",
  "Strike a superhero pose and hold it for 15 seconds.",
  "Do your best villain laugh.",
  "Show everyone your most useless talent.",
  "Read this round’s result like a news anchor.",
  "Speak only in questions until the next round starts.",
  "Swap seats with the player across from you.",
  "Walk across the room like a runway model.",
  "Make the funniest face you can and hold it for 5 seconds.",
] as const;

/** A random idea, never the same as the last one shown. */
export function nextDare(previous?: string): string {
  const pool = DARE_IDEAS.filter((d) => d !== previous);
  return pool[Math.floor(Math.random() * pool.length)];
}
