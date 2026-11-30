import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import FormSignUp from "../components/FormSignUp";
import PageNav from "../components/PageNav";
import styles from "./Homepage.module.css";
import own from "./SignUp.module.css";
import StartProfile from "../components/StartProfile";
import MultiImageUpload from "../components/MultiImageUpload";
import Localisation from "../components/Localisation";
import Footer from "../components/Footer";
import { BASE_URL } from "../api/config";
import { getSignupDraft, clearSignupDraft } from "../api/signupDraft";
import { getAuth, setAuth, clearSession } from "../api/session";
// The browser's time zone, e.g. "Europe/Paris" (sent with a new profile).
function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

function SignUp() {
  const { t } = useTranslation();
  const [isregistered, setRegistered] = useState(false);
  const [error, setError] = useState("");
  const [questionEnded, setQuestionEnded] = useState(false);
  const [answer, setAnswer] = useState({});
  const [photos, setPhoto] = useState(false);
  const [located, setlocated] = useState(false);
  const [verify, setVerified] = useState(false);
  const [checkingResume, setCheckingResume] = useState(true);
  const [resumeIndex, setResumeIndex] = useState(0);
  const [resumeAutoStart, setResumeAutoStart] = useState(false);
  const [prefill, setPrefill] = useState(null);
  // Making the profile after the last question: "" while it goes, or what
  // failed ("profile" / "languages"); each "Try again" bumps the attempt.
  const [createFailed, setCreateFailed] = useState("");
  const [createAttempt, setCreateAttempt] = useState(0);
  const [profileMade, setProfileMade] = useState(false);
  const savedLanguages = useRef(new Set());

  const token = getAuth("token");
  const istokenundefined = token === undefined || token === null || token === "undefined";

  // A token alone means signup + email/OTP verification already
  // succeeded in a previous visit - figure out how much further they got
  // before resuming instead of restarting at the signup form.
  useEffect(() => {
    async function checkResume() {
      if (istokenundefined) {
        // No real token yet, but they may have already sent themselves an OTP
        // and stepped away to fetch the code from their email - resume straight
        // back on the verification screen so they can just paste it, instead of
        // making them retype name/email/phone and request a new code.
        const draft = getSignupDraft();
        if (draft?.stage === "verify_otp") {
          setVerified(true);
          setPrefill({
            username: draft.username,
            email: draft.email,
            phoneNumber: draft.phoneNumber,
            dateOfBirth: draft.dateOfBirth,
          });
        } else if (draft?.stage === "form") {
          // The form as they left it (never the password).
          setPrefill({
            username: draft.username,
            email: draft.email,
            phoneNumber: draft.phoneNumber,
            dateOfBirth: draft.dateOfBirth,
          });
        }
        setCheckingResume(false);
        return;
      }
      try {
        const resp = await fetch(`${BASE_URL}/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resp.status === 200) {
          // Profile already exists, so localisation + every question were
          // already answered (CreateProfile only runs after the last
          // question) - only the photo step could still be unfinished.
          clearSignupDraft();
          setRegistered(true);
          setlocated(true);
          setPhoto(true);
        } else {
          const draft = getSignupDraft();
          setRegistered(true);
          if (draft) {
            setAnswer(draft.answer || {});
            setlocated(!!draft.located);
            setResumeIndex(draft.questionIndex || 0);
            setResumeAutoStart(!!draft.started);
          }
        }
      } catch (err) {
        // Network hiccup while checking resume state - fall back to a
        // fresh start rather than getting stuck on a loading screen.
      } finally {
        setCheckingResume(false);
      }
    }
    checkResume();
    // Intentionally only on mount - token/istokenundefined change later
    // (right after FormSignUp succeeds) is the normal fresh-signup path,
    // not a resume.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Spoken and learning languages. Each one the server confirmed is
  // remembered, so "Try again" only sends the ones that failed.
  const SaveLanguages = useCallback(async () => {
    const jobs = [
      ...(answer?.language_name || []).map((name) => ["profile_language", name]),
      ...(answer?.learning_language_name || []).map((name) => ["profile_learning_language", name]),
    ].filter(([path, name]) => !savedLanguages.current.has(`${path}:${name}`));
    const results = await Promise.all(
      jobs.map(async ([path, name]) => {
        try {
          const resp = await fetch(`${BASE_URL}/${path}`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${getAuth("token")}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ language_name: name }),
          });
          if (resp.ok) savedLanguages.current.add(`${path}:${name}`);
          return resp.ok;
        } catch {
          return false;
        }
      }),
    );
    return results.every(Boolean);
  }, [answer]);

  // "ok", "removed" (a country Blossom isn't open to), "expired" (logged
  // out) or "failed" (no connection, server trouble - try again).
  const CreateProfile = useCallback(async () => {
    const auth = { Authorization: `Bearer ${getAuth("token")}` };
    // The profile already on the server (the answer to a first try got
    // lost on the way): found, it counts as made.
    async function findSaved() {
      try {
        const resp = await fetch(`${BASE_URL}/profile`, { headers: auth });
        if (resp.status !== 200) return false;
        const profile = await resp.json();
        if (!profile?.id) return false;
        setAuth("profile_id", profile.id);
        return true;
      } catch {
        return false;
      }
    }
    let resp;
    try {
      resp = await fetch(`${BASE_URL}/profile`, {
      method: "POST",
      headers: {
        ...auth,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        age: answer?.age,
        bio: answer?.bio,
        drinking: answer?.drinking,
        education: answer?.education,
        exercise_frequency: answer?.exercise_frequency,
        gender: answer?.gender,
        has_children: answer?.has_children,
        has_pets: answer?.has_pets,
        height_cm: answer?.height_cm,
        occupation: answer?.occupation,
        personality_type: answer?.personality_type,
        relationship_goal: answer?.relationship_goal,
        first_date_preference: answer?.first_date_preference,
        past_relationships_count: answer?.past_relationships_count,
        last_breakup_reason: answer?.last_breakup_reason,
        sexual_orientation: answer?.sexual_orientation,
        smoking: answer?.smoking,
        wants_children: answer?.wants_children,
        city: answer?.city,
        country: answer?.country,
        // Dating, language exchange or both (the default).
        connection_type: answer?.connection_type || "both",
        // India's time zone means the account is removed (server).
        timezone: browserTimezone(),
      }),
      });
    } catch {
      return (await findSaved()) ? "ok" : "failed";
    }
    // From a country Blossom isn't open to: the server removed the account.
    if (resp.status === 403) return "removed";
    if (resp.status === 401) return "expired";
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      if (data?.id) {
        setAuth("profile_id", data.id);
        return "ok";
      }
    }
    return (await findSaved()) ? "ok" : "failed";
  }, [answer]);

  // The answers are on the server: on to the photos.
  const goToPhotos = useCallback(() => {
    setCreateFailed("");
    // The profile now exists, so the nav should switch to the logged-in
    // links. Set it here rather than only when a photo is picked, so a
    // user who skips photos doesn't end up seeing "Login" afterwards.
    setAuth("profilecreated", "yes");
    setPhoto(true);
    setQuestionEnded(false);
    clearSignupDraft();
  }, []);

  // After the last question: the profile, then the languages. Nothing is
  // lost when either fails - a message, "Try again", and the answers stay
  // saved in the tab until the profile is made.
  useEffect(() => {
    if (!questionEnded || istokenundefined) return undefined;
    let gone = false;
    async function submit() {
      setCreateFailed("");
      if (!profileMade) {
        const outcome = await CreateProfile();
        if (gone) return;
        if (outcome === "removed") {
          clearSession();
          window.alert(`${t("location.removedTitle")}\n\n${t("location.removedText")}`);
          window.location.assign("/");
          return;
        }
        if (outcome === "expired") {
          clearSession();
          window.location.assign("/login");
          return;
        }
        if (outcome !== "ok") {
          setCreateFailed("profile");
          return;
        }
        setProfileMade(true);
      }
      const languagesSaved = await SaveLanguages();
      if (gone) return;
      if (!languagesSaved) {
        setCreateFailed("languages");
        return;
      }
      goToPhotos();
    }
    submit();
    return () => {
      gone = true;
    };
    // Runs once per finished questionnaire, and again on each "Try again".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionEnded, createAttempt]);

  // The server refused the answers, or they want to change one: back to the
  // first question, every answer still filled in.
  function changeAnswers() {
    setCreateFailed("");
    setResumeIndex(0);
    setResumeAutoStart(true);
    setQuestionEnded(false);
  }

  if (checkingResume) {
    return (
      <div className={styles.head}>
        <PageNav />
        <p style={{ color: "#fff", textAlign: "center", marginTop: "40px" }}>
          Loading...
        </p>
      </div>
    );
  }

  return (
    <>
    <div className={styles.head}>
      {/* Hide the nav links only while the profile is actually being built
          (location -> questions). Once the profile exists and we're on the
          photo step, show the full logged-in nav so the user can head to
          Browse / Matches / Likes / Profile. */}
      {/* Minimal through the photo step too: no way to Browse without a photo. */}
      <PageNav minimal={isregistered === true} />
      {isregistered === false && (
        <FormSignUp
          setRegistered={setRegistered}
          error={error}
          setError={setError}
          setVerified={setVerified}
          verify={verify}
          prefill={prefill}
        />
      )}
      {isregistered === true && located === false && (
        <Localisation
          setlocated={setlocated}
          setAnswer={setAnswer}
          answer={answer}
        />
      )}
      {located === true &&
        isregistered === true &&
        questionEnded === false &&
        photos === false && (
          <StartProfile
            answer={answer}
            setAnswer={setAnswer}
            setQuestionEnded={setQuestionEnded}
            initialIndex={resumeIndex}
            autoStart={resumeAutoStart}
          />
        )}
      {questionEnded === true && photos === false && (
        <div className={own.saving} role="status">
          {createFailed ? (
            <>
              <p className={own.savingText}>
                {createFailed === "languages" ? t("signupFlow.languagesFailed") : t("signupFlow.profileFailed")}
              </p>
              <button type="button" className={own.savingButton} onClick={() => setCreateAttempt((n) => n + 1)}>
                {t("signupFlow.tryAgain")}
              </button>
              <button
                type="button"
                className={own.savingLink}
                onClick={createFailed === "languages" ? goToPhotos : changeAnswers}
              >
                {createFailed === "languages" ? t("signupFlow.continueWithout") : t("signupFlow.changeAnswers")}
              </button>
            </>
          ) : (
            <>
              <span className={own.spinner} aria-hidden="true" />
              <p className={own.savingText}>{t("signupFlow.savingProfile")}</p>
            </>
          )}
        </div>
      )}
      {photos === true && <MultiImageUpload />}
    </div>
    <Footer />
    </>
  );
}

export default SignUp;
