import { useEffect, useState } from "react";
import { VenueNotice } from "./NoAccount";
import styles from "./FormSignUp.module.css";
import styles2 from "./VerifyPhone.module.css";
import { BASE_URL } from "../api/config";
import { getSignupDraft, saveSignupDraft, clearSignupDraft } from "../api/signupDraft";
import { postJson } from "../api/errors";
import { MIN_PASSWORD, isUsernameTaken, needsCodeAgain, signupError } from "../api/signupErrors";
import { useTranslation } from "react-i18next";
import FlowerProgress from "./FlowerProgress";
import { startSession } from "../api/session";

function FormSignUp({ setRegistered, error, setError, verify, setVerified, prefill }) {
  const { t } = useTranslation();
  const [username, setUsername] = useState(prefill?.username || "");
  const [email, setEmail] = useState(prefill?.email || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState(prefill?.phoneNumber || "");
  const [dateOfBirth, setDateOfBirth] = useState(prefill?.dateOfBirth || "");
  const [submitting, setSubmitting] = useState(false);

  // What's typed so far (never the password): leaving now and coming back
  // brings the form back filled in, as in the app.
  useEffect(() => {
    if (verify) return undefined;
    const timer = setTimeout(() => {
      if (username || email || phoneNumber || dateOfBirth) {
        saveSignupDraft({ stage: "form", username, email, phoneNumber, dateOfBirth });
      } else if (getSignupDraft()?.stage === "form") {
        clearSignupDraft();
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [verify, username, email, phoneNumber, dateOfBirth]);

  function FormHandler(e) {
    e.preventDefault();
    async function SignUp() {
      setError("");

      // Without the space a phone keyboard adds after a suggested word -
      // kept that way for the code screen and the account itself.
      const name = username.trim();
      const mail = email.trim();
      const phone = phoneNumber.trim();

      // Clear, instant client-side validation before hitting the server.
      if (!name) return setError(t("signupErrors.usernameMissing"));
      if (!mail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setError(t("signupErrors.emailInvalid"));
      // The server's rule: 8 characters.
      if (password.length < MIN_PASSWORD) return setError(t("signupErrors.passwordShort"));
      if (!phone || !/^\+?[0-9\s-]{7,}$/.test(phone)) return setError(t("signupErrors.phoneInvalid"));

      const today = new Date();
      const birth = new Date(dateOfBirth);
      const age =
        today.getFullYear() -
        birth.getFullYear() -
        (today.getMonth() < birth.getMonth() ||
        (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
          ? 1
          : 0);
      if (!dateOfBirth || isNaN(birth.getTime())) {
        return setError(t("signupErrors.dobMissing"));
      }
      if (age < 18) {
        return setError(t("signupErrors.tooYoung"));
      }

      setSubmitting(true);
      const result = await postJson(`${BASE_URL}/user/send_email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: name,
          email: mail,
          password: password,
          phone_number: phone,
          date_of_birth: dateOfBirth,
        }),
      });
      setSubmitting(false);

      if (!result.ok) {
        setError(signupError(result.message, t));
        return;
      }
      setUsername(name);
      setEmail(mail);
      setPhoneNumber(phone);
      // The account doesn't exist yet and there's no token until the
      // OTP is verified - save just enough (no password) to resume
      // straight at the verification screen if the user leaves now.
      saveSignupDraft({ stage: "verify_otp", username: name, email: mail, phoneNumber: phone, dateOfBirth });
      setVerified((c) => !c);
    }
    SignUp();
  }

  const filledCount = [username, email, password, phoneNumber, dateOfBirth].filter(Boolean).length;

  return (
    <div>
      <FlowerProgress filled={filledCount} verified={verify === true} />
      <h1 className={styles.title}>{t("signup.title")}</h1>
      {/* Sign-up is for dating; venues need no account. */}
      {verify === false && <VenueNotice />}
      {verify === false && (
        <form className={styles.container} onSubmit={(e) => FormHandler(e)}>
          {error !== "" && (
            <span className={styles.error}>{error.toString()}</span>
          )}
          <p className={styles.requiredNote}>{t("signupFlow.allRequired")}</p>
          <div className={styles.group}>
            <label>{t("signup.name")} <span className={styles.req}>*</span></label>
            <input
              type="text"
              value={username}
              required
              autoCapitalize="none"
              placeholder={t("signupFlow.usernamePlaceholder")}
              onChange={(e) => setUsername(e.target.value)}
            ></input>
          </div>
          <div className={styles.group}>
            <label>{t("signup.email")} <span className={styles.req}>*</span></label>
            <input
              type="email"
              value={email}
              required
              placeholder="you@example.com"
              onChange={(e) => setEmail(e.target.value)}
            ></input>
          </div>
          <div className={styles.group}>
            <label>{t("signup.password")} <span className={styles.req}>*</span></label>
            <div className={styles.passwordWrap}>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                required
                minLength={MIN_PASSWORD}
                placeholder={t("signupFlow.passwordPlaceholder")}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="button" className={styles.eyeBtn} onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? "🙈" : "👁️"}
              </button>
            </div>
          </div>
          <div className={styles.group}>
            <label>{t("signup.phoneNumber")} <span className={styles.req}>*</span></label>
            <input
              type="tel"
              value={phoneNumber}
              required
              placeholder={t("signupFlow.phonePlaceholder")}
              onChange={(e) => setPhoneNumber(e.target.value)}
            ></input>
          </div>
          <div className={styles.group}>
            <label>{t("signup.dateOfBirth")} <span className={styles.req}>*</span></label>
            <input
              type="date"
              value={dateOfBirth}
              required
              placeholder="YYYY-MM-DD"
              onChange={(e) => setDateOfBirth(e.target.value)}
            ></input>
            <small className={styles.hint}>{t("signupFlow.adultHint")}</small>
          </div>
          <div className={styles.registerform}>
            <button onClick={(e) => FormHandler(e)} disabled={submitting}>
              {submitting ? t("signupFlow.sendingCode") : t("signup.button")}
            </button>
          </div>
          <p style={{ textAlign: "center", fontSize: "12px", color: "#888", marginTop: "12px" }}>
            {t("signup.privacyPolicy")}{" "}
            <a href="/privacy-policy" target="_blank" rel="noopener noreferrer">
              {t("signup.privacyPolicyLink")}
            </a>
            .
          </p>
        </form>
      )}

      {verify === true && (
        <VerificationForm
          username={username}
          email={email}
          setEmail={setEmail}
          password={password}
          phoneNumber={phoneNumber}
          dateOfBirth={dateOfBirth}
          error={error}
          setError={setError}
          setRegistered={setRegistered}
        />
      )}
    </div>
  );
}
function VerificationForm({
  username,
  email,
  setEmail,
  password,
  phoneNumber,
  dateOfBirth,
  error,
  setError,
  setRegistered,
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const needsPassword = !password;
  const [resendState, setResendState] = useState("idle");
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  // Lets the user correct a mistyped address without restarting signup.
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailDraft, setEmailDraft] = useState(email);
  const [savingEmail, setSavingEmail] = useState(false);
  // The code was accepted, but making the account failed: trying again
  // doesn't need the code a second time.
  const [emailConfirmed, setEmailConfirmed] = useState(false);
  // Someone took the username in the meantime: another one, picked here.
  const [nameTaken, setNameTaken] = useState(false);
  const [newName, setNewName] = useState("");
  // Drafts saved by older versions could still hold a stray space.
  const mail = email.trim();
  const phone = phoneNumber.trim();

  async function handleChangeEmail() {
    if (savingEmail) return;
    setError("");
    const next = emailDraft.trim();
    if (!next || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) {
      return setError(t("signupErrors.emailInvalid"));
    }
    if (next.toLowerCase() === mail.toLowerCase()) {
      setEditingEmail(false);
      return;
    }

    setSavingEmail(true);
    const url =
      BASE_URL +
      "/user/resend_email?email=" +
      encodeURIComponent(next) +
      "&phone_number=" +
      encodeURIComponent(phone);
    const result = await postJson(url, { method: "POST" });
    setSavingEmail(false);

    if (!result.ok) {
      return setError(signupError(result.message, t));
    }

    // Point the rest of the flow (verify + account creation) at the new
    // address, and keep the resume draft in sync.
    setEmail(next);
    setEmailConfirmed(false);
    saveSignupDraft({ stage: "verify_otp", username, email: next, phoneNumber: phone, dateOfBirth });
    setEditingEmail(false);
    setCode("");
    setResendState("sent");
  }

  async function handleResend() {
    if (resendState === "sending" || cooldown > 0) return;
    setResendState("sending");
    setError("");
    const url = BASE_URL + "/user/resend_email?email=" + encodeURIComponent(mail) + "&phone_number=" + encodeURIComponent(phone);
    const result = await postJson(url, { method: "POST" });
    if (!result.ok) {
      setResendState("error");
      setError(result.message ? signupError(result.message, t) : t("signupErrors.resendFailed"));
      return;
    }
    setResendState("sent");
    setEmailConfirmed(false);
    let s = 60;
    setCooldown(s);
    const timer = setInterval(() => {
      s -= 1;
      setCooldown(s);
      if (s <= 0) { clearInterval(timer); setResendState("idle"); }
    }, 1000);
  }

  const SignUp = async () => {
    if (submitting) return;
    setError("");
    const effectivePassword = password || passwordInput;
    const name = (nameTaken ? newName : username).trim();

    if (!emailConfirmed && code.trim().length < 6) {
      return setError(t("signupErrors.codeMissing"));
    }
    if (needsPassword && passwordInput.length < MIN_PASSWORD) {
      return setError(t("signupErrors.passwordReenter"));
    }
    if (!name) return setError(t("signupErrors.usernameMissing"));

    setSubmitting(true);

    // Step 1 — confirm the emailed OTP (once).
    if (!emailConfirmed) {
      const verifyResult = await postJson(`${BASE_URL}/user/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone_number: phone, otp: code.trim(), email: mail }),
      });
      if (!verifyResult.ok) {
        setSubmitting(false);
        return setError(signupError(verifyResult.message, t));
      }
      setEmailConfirmed(true);
    }

    // Step 2 — create the account now that the email is verified.
    const createResult = await postJson(`${BASE_URL}/user`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: name,
        email: mail,
        password: effectivePassword,
        phone_number: phone,
        date_of_birth: dateOfBirth,
      }),
    });
    setSubmitting(false);
    if (!createResult.ok) {
      if (isUsernameTaken(createResult.message)) {
        setNameTaken(true);
        setNewName(name);
        return setError(t("signupErrors.usernameTakenLate"));
      }
      // Too long since the code was entered: it's needed again.
      if (needsCodeAgain(createResult.message)) {
        setEmailConfirmed(false);
        setCode("");
      }
      return setError(signupError(createResult.message, t));
    }

    // Logged in first, so the account is never made without the browser
    // knowing it.
    startSession(createResult.data.access_token);
    clearSignupDraft();
    setRegistered((c) => !c);
  };
  return (
    <div className={styles2.container}>
      <div className={styles2.card}>
        <div className={styles2.icon}>🔐</div>

        <h1 className={styles2.title}>{t("verify.title")}</h1>

        <p className={styles2.subtitle}>{t("verify.subtitle")}</p>

        {/* A wrong or expired code, no connection...: said here, where they are. */}
        {error !== "" && (
          <span className={styles.error} role="alert">{error.toString()}</span>
        )}

        {editingEmail ? (
          <div className={styles.emailEditBox}>
            <label className={styles.emailEditLabel}>{t("signupFlow.sendTo")}</label>
            <input
              className={styles.emailInput}
              type="email"
              value={emailDraft}
              placeholder="you@example.com"
              onChange={(e) => setEmailDraft(e.target.value)}
              autoFocus
            />
            <div className={styles.emailEditActions}>
              <button
                type="button"
                className={styles.emailCancelBtn}
                onClick={() => { setEmailDraft(email); setEditingEmail(false); }}
              >
                {t("signupFlow.cancel")}
              </button>
              <button
                type="button"
                className={styles.emailSaveBtn}
                onClick={handleChangeEmail}
                disabled={savingEmail}
              >
                {savingEmail ? t("signupFlow.sending") : t("signupFlow.sendNewCode")}
              </button>
            </div>
          </div>
        ) : (
          <p className={styles.emailRow}>
            <span className={styles.emailValue}>{email}</span>
            <button
              type="button"
              className={styles.emailChangeLink}
              onClick={() => { setEmailDraft(email); setEditingEmail(true); }}
            >
              {t("signupFlow.change")}
            </button>
          </p>
        )}

        <input
          className={styles2.input}
          placeholder="••••••"
          value={code}
          maxLength={6}
          inputMode="numeric"
          autoComplete="one-time-code"
          onChange={(e) => setCode(e.target.value)}
        />

        {needsPassword && (
          <input
            className={styles2.input}
            type="password"
            placeholder={t("verify.reenterPassword")}
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
          />
        )}

        {nameTaken && (
          <input
            className={styles2.input}
            type="text"
            autoCapitalize="none"
            placeholder={t("signupFlow.newUsername")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
          />
        )}

        <button className={styles2.button} onClick={SignUp} disabled={submitting}>
          {submitting ? t("signupFlow.verifying") : t("verify.button")}
        </button>

        <div className={styles2.footerText}>
          {t("verify.resend")}{" "}
          {cooldown > 0 ? (
            <span className={styles2.resendCooldown}>{cooldown}s</span>
          ) : (
            <button
              className={styles2.resendBtn}
              onClick={handleResend}
              disabled={resendState === "sending"}
            >
              {resendState === "sending" ? "..." : resendState === "sent" ? t("verify.resendSent") : t("verify.resendLink")}
            </button>
          )}
        </div>
        <p className={styles2.spamHint}>
          📬 {t("verify.spamHint")}
        </p>
      </div>
    </div>
  );
}

export default FormSignUp;
