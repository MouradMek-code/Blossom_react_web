// Persists in-progress signup state - the form as typed (never the
// password), the location, the question answers and which question - so
// someone who leaves mid-signup comes back to the same step, like in the app.
//
// Kept like the login: in this browser (localStorage) unless they chose not
// to stay logged in on a shared computer, then only in the tab. Forgotten
// after 7 days, when sign-up is finished, or on logging out.
import { getRemember } from "./session";

const DRAFT_KEY = "signup_draft";
const KEEP_FOR_MS = 7 * 24 * 60 * 60 * 1000;

function store() {
  return getRemember() ? localStorage : sessionStorage;
}

export function getSignupDraft() {
  try {
    const raw = store().getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (!draft || (draft.savedAt && Date.now() - draft.savedAt > KEEP_FOR_MS)) {
      clearSignupDraft();
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export function saveSignupDraft(partial) {
  try {
    const current = getSignupDraft() || {};
    store().setItem(DRAFT_KEY, JSON.stringify({ ...current, ...partial, savedAt: Date.now() }));
  } catch {
    // Storage blocked (private mode): sign-up still works, just not resumable.
  }
}

export function clearSignupDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}

// A sign-up started in this browser and not sent yet, or waiting for the
// email code: the homepage offers to continue it.
export function hasSignupToFinish() {
  const stage = getSignupDraft()?.stage;
  return stage === "form" || stage === "verify_otp";
}
