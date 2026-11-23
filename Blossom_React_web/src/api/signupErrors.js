// Sign-up messages in the person's own language. The server answers in
// English: the answers someone can meet while signing up are recognised here
// and shown translated; anything else is shown as it came.
// (Same file in the app and on the website.)
const KNOWN = [
  [/username is already taken/i, "signupErrors.usernameTaken"],
  [/account with this email already exists/i, "signupErrors.emailTaken"],
  [/account with this phone number already exists/i, "signupErrors.phoneTaken"],
  [/account with these details already exists/i, "signupErrors.detailsTaken"],
  [/too many codes were sent/i, "signupErrors.tooManyCodes"],
  [/too many wrong codes/i, "signupErrors.tooManyTries"],
  [/otp not found/i, "signupErrors.codeNotFound"],
  [/otp expired/i, "signupErrors.codeExpired"],
  [/invalid otp/i, "signupErrors.codeWrong"],
  [/confirm your email with the code/i, "signupErrors.confirmFirst"],
  [/at least 18/i, "signupErrors.tooYoung"],
  [/password: .*at least 8/i, "signupErrors.passwordShort"],
  [/^phone number:/i, "signupErrors.phoneInvalid"],
  [/valid email/i, "signupErrors.emailInvalid"],
  [/can't reach the server|internet connection/i, "signupErrors.network"],
];

export function signupError(message, t) {
  const text = String(message || "").trim();
  const known = KNOWN.find(([pattern]) => pattern.test(text));
  if (known) return t(known[1]);
  return text || t("signupErrors.generic");
}

// Someone else took the username between the code being sent and the
// account being made.
export function isUsernameTaken(message) {
  return /username is already taken/i.test(String(message || ""));
}

// The email confirmation ran out (the account wasn't made within 30
// minutes of entering the code): the code has to be entered again.
export function needsCodeAgain(message) {
  return /confirm your email with the code/i.test(String(message || ""));
}

export const MIN_PASSWORD = 8;
