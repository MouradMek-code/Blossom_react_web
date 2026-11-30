// Dating, language exchange or both - what someone is on Blossom for.
// "both" is the default, and what older profiles have.
export const CONNECTION_TYPES = ["dating", "language", "both"];

export const CONNECTION_EMOJI = { dating: "💘", language: "🌍", both: "💘🌍" };

// The colour dots on the Browse cards: rose for dating, sky blue for language
// exchange, both for both.
export const CONNECTION_DOTS = {
  dating: ["#FF8FB1"],
  language: ["#8FD3FF"],
  both: ["#FF8FB1", "#8FD3FF"],
};

export function connectionOf(profile) {
  const value = profile?.connection_type;
  return CONNECTION_TYPES.includes(value) ? value : "both";
}

// With its emoji, e.g. "🌍 Language exchange".
export function connectionLabel(type, t) {
  return `${CONNECTION_EMOJI[type]} ${t(`connection.${type}`)}`;
}

// "🗣️ French, Arabic · 📚 English" for the cards of people open to language
// exchange. At most two of each, so it stays on one line.
export function languagesLine(profile) {
  const names = (list) =>
    (list || []).map((l) => l?.language_name || l).filter(Boolean).slice(0, 2);
  const speaks = names(profile?.languages);
  const learning = names(profile?.learning_languages);
  const parts = [];
  if (speaks.length) parts.push(`🗣️ ${speaks.join(", ")}`);
  if (learning.length) parts.push(`📚 ${learning.join(", ")}`);
  return parts.join("  ·  ");
}

// What two people's languages give each other - the badge on a card:
//   "exchange": each speaks what the other is learning (the best case)
//   "teach":    they're learning a language you speak
//   "learn":    they speak a language you're learning
//   "shared":   a language you both speak (not English: nearly everyone has it)
// null when nothing lines up. Names as saved ("French").
const TOO_COMMON = new Set(["english"]);

export function languageMatch(me, them) {
  if (!me || !them) return null;
  const names = (list) =>
    (list || []).map((l) => String(l?.language_name || l || "").trim()).filter(Boolean);
  const has = (list) => {
    const set = new Set(list.map((n) => n.toLowerCase()));
    return (name) => set.has(name.toLowerCase());
  };
  const iSpeak = has(names(me.languages));
  const iLearn = has(names(me.learning_languages));
  const theySpeak = names(them.languages);
  const teach = names(them.learning_languages).find(iSpeak);
  const learn = theySpeak.find(iLearn);
  if (teach && learn) return { kind: "exchange", teach, learn };
  if (teach) return { kind: "teach", teach };
  if (learn) return { kind: "learn", learn };
  const shared = theySpeak.find((name) => iSpeak(name) && !TOO_COMMON.has(name.toLowerCase()));
  return shared ? { kind: "shared", shared } : null;
}

// The sign-up questions that apply: someone here only for language exchange
// skips the dating ones (marked "for" in questions.json).
export function questionsFor(questions, connectionType) {
  const type = CONNECTION_TYPES.includes(connectionType) ? connectionType : "both";
  return questions.filter((q) => !q.for || q.for.includes(type));
}


// Blossom's rule (the server's too): in a dating match between a woman and a
// man, she sends the first message. From `me`'s side: "you", "them" or null.
export function firstMove(me, them) {
  if (!me || !them) return null;
  if (connectionOf(me) === "language" || connectionOf(them) === "language") return null;
  if (me.gender === "Woman" && them.gender === "Man") return "you";
  if (me.gender === "Man" && them.gender === "Woman") return "them";
  return null;
}
