import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import styles from "./PageNav.module.css";
import Logo from "./Logo";
import NavIcon from "./NavIcon";
import { BASE_URL } from "../api/config";
import i18n from "../i18n";
import { formatDeadline } from "../api/offers";
import { getAuth, logOut } from "../api/session";

const LANGUAGES = [
  { code: "en", label: "EN", name: "English" },
  { code: "fr", label: "FR", name: "Français" },
  { code: "zh", label: "中文", name: "中文" },
  { code: "ar", label: "عربي", name: "العربية" },
];

function GlobeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
    </svg>
  );
}

// A small "🌐 EN ▾" picker instead of four buttons taking up the bar.
function LanguageMenu({ lang, onPick, label }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      if (!ref.current?.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className={styles.lang} ref={ref}>
      <button
        type="button"
        className={styles.langToggle}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
      >
        <GlobeIcon />
        <span>{current.label}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className={styles.langMenu} role="menu">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              role="menuitemradio"
              aria-checked={l.code === lang}
              className={`${styles.langItem} ${l.code === lang ? styles.langItemActive : ""}`}
              onClick={() => {
                onPick(l.code);
                setOpen(false);
              }}
            >
              {l.name}
              {l.code === lang && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// The four places to go once you're logged in, plus your own profile. "Likes
// you" is the heart next to the account button (and a circle atop Chats). Shown
// as links in the bar on a computer and as a bar of tabs at the bottom on a
// phone - the same five the app has.
// The same five as the app: the people who like you have a tab of their own,
// and events sit with the date spots (a Spots | Events switch on both pages).
const TABS = [
  { to: "/profiles", icon: "browse", label: "tabs.browse" },
  { to: "/liked_you", icon: "likes", label: "tabs.likes", badge: "likes" },
  { to: "/messages", icon: "chats", label: "tabs.chats", badge: "chats" },
  { to: "/date-spots", icon: "spots", label: "tabs.spots", also: ["/events"] },
  { to: "/profile", icon: "profile", label: "tabs.profile" },
];

// `minimal` renders just the logo + language switcher with no navigation
// links - used during profile creation, where the user should complete the
// flow rather than be offered Home/Login/Sign-up escape hatches.
// `hideTabBar` is for the chat page, whose message box needs the bottom.
// `overlay` is for pages whose header sits on the blossom photo (home, sign-up,
// log in): the bar is see-through with white text, and turns solid on scroll.
function PageNav({ minimal = false, hideTabBar = false, overlay = false }) {
  const { t } = useTranslation();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!overlay) return undefined;
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [overlay]);
  const onPhoto = overlay && !scrolled;
  const [lang, setLang] = useState(i18n.language?.slice(0, 2) || "en");

  function switchLang(code) {
    i18n.changeLanguage(code);
    setLang(code);
  }

  const navigate = useNavigate();
  const [token, setToken] = useState(getAuth("token"));
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [counts, setCounts] = useState({ matches: 0, likes: 0, messages: 0 });
  const [isAdmin, setIsAdmin] = useState(false);
  // Asked by an admin to verify (suspicious profile): the deadline.
  const [verifyBy, setVerifyBy] = useState(null);
  const onVerifyPage = useLocation().pathname === "/verify";
  const accountRef = useRef(null);
  const istokenundefined = token === "undefined" || token === null;
  const profileCreated = getAuth("profilecreated");
  const isLoggedInNav = !minimal && istokenundefined !== true && profileCreated === "yes";
  // Only offer Home/Sign-up/Login when there's no session at all. A token
  // without a finished profile means the user is mid-signup, so we show no
  // links rather than a misleading "Login".
  const isLoggedOutNav = !minimal && istokenundefined === true;
  const showTabBar = isLoggedInNav && !hideTabBar;
  // New matches and unread chats both live on the chats tab.
  const chatsBadge = counts.messages + counts.matches;
  // On the Likes page they're being seen: no number on the tab.
  const pathname = useLocation().pathname;
  const onLikesPage = pathname === "/liked_you";
  const likesBadge = onLikesPage ? 0 : counts.likes;
  // The Spots tab is also lit on the events pages (they share it).
  const alsoHere = (tab) => (tab.also || []).some((path) => pathname.startsWith(path));

  function HandleLogOut() {
    if (!window.confirm(t("settings.logoutTitle"))) return;
    logOut();
    setToken(null);
    setAccountOpen(false);
    setMenuOpen(false);
    navigate("/login");
  }

  function closeMenu() {
    setMenuOpen(false);
    setAccountOpen(false);
  }

  // Room at the bottom of the page so the tab bar never covers the last of
  // the content (phone widths only - see the stylesheet).
  useEffect(() => {
    if (!showTabBar) return undefined;
    document.body.classList.add("has-tabbar");
    return () => document.body.classList.remove("has-tabbar");
  }, [showTabBar]);

  // Clicking away from the account menu, or pressing Escape, closes it.
  useEffect(() => {
    if (!accountOpen) return undefined;
    function onPointerDown(event) {
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === "Escape") setAccountOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  useEffect(() => {
    const storedToken = getAuth("token");
    const storedTokenMissing =
      storedToken === "undefined" || storedToken === null;
    if (storedTokenMissing) return;

    const headers = { Authorization: `Bearer ${storedToken}` };

    // Backends from before /user/badges: the old four requests (the admin
    // check downloads the whole user list, hence the switch).
    async function legacyCounts() {
      const [matchedResp, likedResp, userResp, messagesResp] = await Promise.all([
        fetch(`${BASE_URL}/matches/unseen_count`, { headers }),
        fetch(`${BASE_URL}/likes/profile_likes/unseen_count`, { headers }),
        fetch(`${BASE_URL}/user/admin/users`, { headers }),
        fetch(`${BASE_URL}/messages/unread_count`, { headers }),
      ]);
      const matched = matchedResp.ok ? await matchedResp.json() : { count: 0 };
      const liked = likedResp.ok ? await likedResp.json() : { count: 0 };
      const unread = messagesResp.ok ? await messagesResp.json() : { count: 0 };
      return {
        matches: matched.count,
        likes: liked.count,
        messages: unread.count,
        is_admin: userResp.ok,
      };
    }

    // All three badges and the admin flag in one request.
    async function fetchCounts() {
      try {
        const resp = await fetch(`${BASE_URL}/user/badges`, { headers });
        // An old backend reads "badges" as a user id (422) or doesn't know it.
        const data = resp.ok ? await resp.json() : await legacyCounts();
        // A profile with no photo yet (sign-up left at the photo step): back
        // to that step - nobody sees it in Browse until it has one.
        if (data.has_profile && data.has_photo === false && !data.is_admin
            && window.location.pathname !== "/sign_up") {
          navigate("/sign_up");
          return;
        }
        setCounts({
          matches: data.matches || 0,
          likes: data.likes || 0,
          messages: data.messages || 0,
        });
        setIsAdmin(Boolean(data.is_admin));
        setVerifyBy(data.verify_by && !data.is_admin ? data.verify_by : null);
      } catch (err) {
        // Leave counts at 0 if the backend is unreachable - not worth
        // bouncing the user to login just because a badge couldn't load.
      }
    }

    fetchCounts();
    // Background tabs don't poll; coming back to the tab refreshes at once.
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") fetchCounts();
    }, 30000);
    function onVisible() {
      if (document.visibilityState === "visible") fetchCounts();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [navigate]);

  function badgeFor(tab) {
    if (tab.badge === "likes") return likesBadge;
    if (tab.badge === "chats") return chatsBadge;
    return 0;
  }

  return (
    <>
      <nav className={`${styles.head} ${overlay ? styles.overlay : ""} ${onPhoto ? styles.onPhoto : ""}`}>
        <div className={styles.bar}>
          <Logo light={onPhoto} />

          {isLoggedInNav && (
            <ul className={styles.mainLinks}>
              {TABS.filter((tab) => tab.to !== "/profile").map((tab) => (
                <li key={tab.to} className={styles.mainLinkItem}>
                  <NavLink
                    to={tab.to}
                    className={({ isActive }) => `${styles.mainLink} ${isActive || alsoHere(tab) ? "active" : ""}`}
                    onClick={closeMenu}
                  >
                    <NavIcon name={tab.icon} size={18} />
                    {t(tab.label)}
                  </NavLink>
                  {badgeFor(tab) > 0 && (
                    <span className={styles.badge}>
                      {badgeFor(tab) > 9 ? "9+" : badgeFor(tab)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {isLoggedInNav && (
            <div className={styles.account} ref={accountRef}>
              <button
                type="button"
                className={styles.accountBtn}
                onClick={() => setAccountOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                aria-label={t("menu.open")}
              >
                <NavIcon name="profile" size={20} />
              </button>

              {accountOpen && (
                <div className={styles.menu} role="menu">
                  <NavLink to="/profile" className={styles.menuItem} role="menuitem" onClick={closeMenu}>
                    <NavIcon name="profile" size={18} />
                    {t("menu.profile")}
                  </NavLink>
                  <NavLink to="/settings" className={styles.menuItem} role="menuitem" onClick={closeMenu}>
                    <NavIcon name="settings" size={18} />
                    {t("settings.title")}
                  </NavLink>
                  {isAdmin && <div className={styles.menuGroup}>{t("nav.adminGroup")}</div>}
                  {isAdmin && (
                    <NavLink to="/admin/dashboard" className={styles.menuItem} role="menuitem" onClick={closeMenu}>
                      {t("nav.dashboard")}
                    </NavLink>
                  )}
                  {isAdmin && (
                    <NavLink to="/admin" end className={styles.menuItem} role="menuitem" onClick={closeMenu}>
                      {t("nav.admin")}
                    </NavLink>
                  )}
                  {isAdmin && (
                    <NavLink to="/admin/promos" className={styles.menuItem} role="menuitem" onClick={closeMenu}>
                      {t("offers.tab")}
                    </NavLink>
                  )}
                  <button
                    type="button"
                    className={`${styles.menuItem} ${styles.menuDanger}`}
                    role="menuitem"
                    onClick={HandleLogOut}
                  >
                    <NavIcon name="logout" size={18} />
                    {t("settings.logout")}
                  </button>
                </div>
              )}
            </div>
          )}

          {!isLoggedInNav && (
            <>
              {isLoggedOutNav && (
                <ul className={styles.visitorLinks}>
                  <li>
                    <NavLink to="/date-spots" className={`${styles.visitorLink} ${styles.featureLink}`}>
                      <NavIcon name="spots" size={18} />
                      {t("nav.dateSpots")}
                    </NavLink>
                  </li>
                  <li>
                    <NavLink to="/events" className={`${styles.visitorLink} ${styles.featureLink}`}>
                      <NavIcon name="events" size={18} />
                      {t("nav.events")}
                    </NavLink>
                  </li>
                  <li>
                    <NavLink to="/business" className={`${styles.visitorLink} ${styles.featureLink}`}>
                      <NavIcon name="venue" size={18} />
                      {t("business.navLink")}
                      <span className={styles.navTag}>{t("business.noAccountTag")}</span>
                    </NavLink>
                  </li>
                </ul>
              )}
              <div className={styles.visitorActions}>
                <LanguageMenu lang={lang} onPick={switchLang} label={t("nav.language")} />
                {isLoggedOutNav && (
                  <NavLink to="/login" className={styles.loginLink}>
                    {t("nav.login")}
                  </NavLink>
                )}
                {isLoggedOutNav && (
                  <Link to="/sign_up" className={styles.joinBtn}>
                    {t("nav.joinFree")}
                  </Link>
                )}
                {isLoggedOutNav && (
                  <button
                    type="button"
                    className={styles.menuToggle}
                    aria-label={t("menu.open")}
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((open) => !open)}
                  >
                    <span className={`${styles.menuToggleBar} ${menuOpen ? styles.menuToggleBarTopOpen : ""}`} />
                    <span className={`${styles.menuToggleBar} ${menuOpen ? styles.menuToggleBarMidOpen : ""}`} />
                    <span className={`${styles.menuToggleBar} ${menuOpen ? styles.menuToggleBarBottomOpen : ""}`} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Phones: the visitor links in a panel under the bar. */}
        {isLoggedOutNav && menuOpen && (
          <div className={styles.mobilePanel}>
            <NavLink to="/date-spots" className={styles.mobileFeature} onClick={closeMenu}>
              <span className={styles.mobileFeatureIcon}>
                <NavIcon name="spots" size={20} />
              </span>
              {t("nav.dateSpots")}
            </NavLink>
            <NavLink to="/events" className={styles.mobileFeature} onClick={closeMenu}>
              <span className={styles.mobileFeatureIcon}>
                <NavIcon name="events" size={20} />
              </span>
              {t("nav.events")}
            </NavLink>
            <NavLink to="/business" className={styles.mobileFeature} onClick={closeMenu}>
              <span className={styles.mobileFeatureIcon}>
                <NavIcon name="venue" size={20} />
              </span>
              {t("business.navLink")}
              <span className={styles.navTag}>{t("business.noAccountTag")}</span>
            </NavLink>
            <NavLink to="/login" className={styles.mobileLink} onClick={closeMenu}>
              {t("nav.login")}
            </NavLink>
            <Link to="/sign_up" className={styles.mobileJoin} onClick={closeMenu}>
              {t("nav.joinFree")}
            </Link>
          </div>
        )}
      </nav>

      {verifyBy && !onVerifyPage && (
        <Link to="/verify" className={styles.verifyBanner}>
          ⚠️ {t("verified.deadline", { date: formatDeadline(verifyBy, i18n.language) })}{" "}
          <strong>{t("verified.warnNow")} ›</strong>
        </Link>
      )}

      {showTabBar && (
        <nav className={styles.tabBar} aria-label={t("menu.open")}>
          {TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) => `${styles.tab} ${isActive || alsoHere(tab) ? styles.tabActive : ""}`}
            >
              <span className={styles.tabIcon}>
                <NavIcon name={tab.icon} size={22} />
                {badgeFor(tab) > 0 && (
                  <span className={styles.tabBadge}>
                    {badgeFor(tab) > 9 ? "9+" : badgeFor(tab)}
                  </span>
                )}
              </span>
              <span className={styles.tabLabel}>{t(tab.label)}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </>
  );
}

export default PageNav;
