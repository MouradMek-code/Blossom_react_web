import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { getAuth } from "../api/session";
import styles from "./GoOutSwitch.module.css";

// "📍 Spots | 📅 Events" at the top of both pages: they share one tab, as in
// the app, now that ❤️ Likes has the other. Members only - visitors get the
// date spots without it.
function GoOutSwitch() {
  const { t } = useTranslation();
  if (!getAuth("token") || getAuth("profilecreated") !== "yes") return null;
  const link = ({ isActive }) => `${styles.item} ${isActive ? styles.itemOn : ""}`;
  return (
    <nav className={styles.switch} aria-label={t("tabs.spots")}>
      <NavLink to="/date-spots" end className={link}>
        📍 {t("tabs.spots")}
      </NavLink>
      <NavLink to="/events" end className={link}>
        📅 {t("tabs.events")}
      </NavLink>
    </nav>
  );
}

export default GoOutSwitch;
