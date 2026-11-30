import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageNav from "../components/PageNav";
import MatchCelebration from "../components/MatchCelebration";
import ProfileFilterModal from "../components/ProfileFilterModal";
import { matchesFilters, getDefaultFilters } from "../api/profileFilters";
import { seededShuffle } from "../api/shuffle";
import styles from "./Profiles.module.css";
import { BASE_URL } from "../api/config";
import { IMG } from "../api/images";
import { isNewMember } from "../api/newMember";
import { CONNECTION_DOTS, connectionOf, firstMove, languageMatch, languagesLine } from "../api/connection";
import { Button, EmptyState, Icon, SkeletonTiles } from "../ui";
import { getAuth, removeAuth } from "../api/session";

// How many passes Undo can bring back (the app keeps the same).
const UNDO_MAX = 10;

// One person in the Browse grid. Several photos: bars on top, and the left or
// right half of the photo shows the previous or next one.
function BrowseCard({ profile, me, latinScript, returning, onLike, onPass, onOpen }) {
  const { t } = useTranslation();
  const photos = profile.photos || [];
  const [index, setIndex] = useState(0);
  const photo = photos[Math.min(index, Math.max(photos.length - 1, 0))];
  // What your languages and theirs give each other: a reason to like, and a
  // first message.
  const match = languageMatch(me, profile);
  const matchText = match ? t(`browse.lang_${match.kind}`, { ...match, name: profile.first_name }) : "";

  function step(e, by) {
    e.stopPropagation();
    setIndex((cur) => Math.min(Math.max(cur + by, 0), photos.length - 1));
  }

  return (
    <div className={`${styles.card} ${returning ? styles.cardReturning : ""}`}>
      <img src={IMG.card(photo?.image_url)} alt={profile.first_name} className={styles.image} />

      {photos.length > 1 && (
        <>
          <div className={styles.bars} aria-hidden="true">
            {photos.map((p, i) => (
              <span key={p.id ?? i} className={`${styles.bar} ${i === index ? styles.barOn : ""}`} />
            ))}
          </div>
          <button
            type="button"
            className={`${styles.tapZone} ${styles.tapLeft}`}
            onClick={(e) => step(e, -1)}
            disabled={index === 0}
            aria-label={t("browse.previousPhoto")}
          />
          <button
            type="button"
            className={`${styles.tapZone} ${styles.tapRight}`}
            onClick={(e) => step(e, 1)}
            disabled={index >= photos.length - 1}
            aria-label={t("browse.nextPhoto")}
          />
        </>
      )}

      <button
        type="button"
        className={styles.loveButton}
        onClick={(e) => onLike(e, profile)}
        aria-label={`${t("browse.like")} ${profile.first_name}`}
      >
        <Icon name="heart" size={24} color="var(--primary)" strokeWidth={2.4} />
      </button>
      {/* Not for me: the card goes (Undo brings it back). */}
      <button
        type="button"
        className={styles.passButton}
        onClick={(e) => onPass(e, profile)}
        aria-label={`${t("browse.pass")} ${profile.first_name}`}
        title={t("browse.pass")}
      >
        <Icon name="x" size={22} color="var(--text-soft)" strokeWidth={2.4} />
      </button>

      {/* Joined less than a week ago. */}
      {isNewMember(profile) && (
        <span className={`${styles.newBadge} ${latinScript ? styles.smallCaps : ""}`}>
          <span className={styles.newDot} aria-hidden="true" />
          {t("browse.new")}
        </span>
      )}

      <div className={styles.overlay}>
        <div className={styles.profileInfo}>
          {/* What they're here for: dating, language exchange or both. */}
          <span className={styles.connection}>
            <span className={styles.dots} aria-hidden="true">
              {CONNECTION_DOTS[connectionOf(profile)].map((color) => (
                <span key={color} className={styles.dot} style={{ background: color }} />
              ))}
            </span>
            {t(`connection.${connectionOf(profile)}`)}
          </span>
          <h3>
            <span className={styles.nameLine}>
              {profile.first_name}
              {profile.verified && (
                <span className={styles.verified} title={t("verified.verifiedLabel")}>
                  <Icon name="check" size={14} strokeWidth={3.2} color="#fff" />
                </span>
              )}
            </span>
            <span>{profile.age}</span>
          </h3>

          <div className={styles.pills}>
            {(profile.city || profile.country) && (
              <span className={styles.pill}>
                <Icon name="map-pin" size={15} />
                {[profile.city, profile.country].filter(Boolean).join(", ")}
              </span>
            )}
            {profile.occupation && (
              <span className={styles.pill}>
                <Icon name="briefcase" size={15} />
                {profile.occupation}
              </span>
            )}
          </div>

          {matchText && <p className={styles.langMatch}>{matchText}</p>}

          {/* The languages matter to anyone open to language exchange. */}
          {connectionOf(profile) !== "dating" && languagesLine(profile) && (
            <p className={styles.languages}>{languagesLine(profile)}</p>
          )}

          <button type="button" className={styles.viewProfileButton} onClick={() => onOpen(profile)}>
            {t("browse.viewProfile")}
            <Icon name="arrow-right" size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

function Profiles() {
  const { t, i18n } = useTranslation();
  // Small caps with letter spacing for Latin scripts only: spacing breaks
  // Arabic's joined letters, and Chinese has no capitals.
  const latinScript = !/^(ar|zh)/.test(i18n.language || "");
  const navigate = useNavigate();
  const token = getAuth("token");
  const [profiles, setProfiles] = useState([]);
  const [ownPhoto, setOwnPhoto] = useState(null);
  const [ownProfile, setOwnProfile] = useState(null);
  const [matchedProfile, setMatchedProfile] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("blossom_filters") || "{}"); } catch { return {}; }
  });
  const [appliedFilters, setAppliedFilters] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("blossom_filters") || "{}"); } catch { return {}; }
  });
  const [loading, setLoading] = useState(true);
  // Bumped by "Refresh" at the end of the deck.
  const [reloadKey, setReloadKey] = useState(0);
  // One seed per mount: the deck order is random each visit but stays put
  // while browsing, even though a match triggers a re-fetch.
  const [deckSeed] = useState(() => Math.random());
  // This visit: people passed (✕) and liked leave the grid. The ones passed
  // since the last like can come back with Undo, newest last.
  const [passed, setPassed] = useState(() => new Set());
  const [liked, setLiked] = useState(() => new Set());
  const [undoStack, setUndoStack] = useState([]);
  const [returningId, setReturningId] = useState(null);

  function handlePass(e, profile) {
    e.stopPropagation();
    setPassed((cur) => new Set(cur).add(profile.id));
    setUndoStack((cur) => [...cur, profile.id].slice(-UNDO_MAX));
  }

  // The last person passed comes back, first in the grid.
  function undoPass() {
    const inDeck = new Set(profiles.map((p) => p.id));
    let at = undoStack.length - 1;
    while (at >= 0 && !inDeck.has(undoStack[at])) at -= 1;
    if (at < 0) {
      setUndoStack([]);
      return;
    }
    const id = undoStack[at];
    setUndoStack(undoStack.slice(0, at));
    setPassed((cur) => {
      const next = new Set(cur);
      next.delete(id);
      return next;
    });
    setProfiles((cur) => [cur.find((p) => p.id === id), ...cur.filter((p) => p.id !== id)]);
    setReturningId(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const canUndo = undoStack.some((id) => profiles.some((p) => p.id === id));

  async function handleLike(e, profile) {
    e.stopPropagation();
    try {
      const resp = await fetch(`${BASE_URL}/likes/${profile.id}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      const data = await resp.json();
      if (resp.status !== 200)
        throw new Error(
          `error happened on like service : ${data.detail?.[0]?.msg}`,
        );

      // Liked: off the grid (as in the app), and Undo starts over.
      setLiked((cur) => new Set(cur).add(profile.id));
      setUndoStack([]);
      // The match moment stays until they choose: write, or keep browsing.
      // "Send a message" then opens this chat straight away.
      if (data.matched) setMatchedProfile({ ...profile, conversationId: data.conversation_id });
    } catch (err) {}
  }

  useEffect(() => {
    if (!token) {
      navigate("/login");
      return;
    }

    async function fetchAll() {
      try {
        const [profilesResp, ownResp] = await Promise.all([
          fetch(`${BASE_URL}/profile/all_profile`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${BASE_URL}/profile`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        const data = await profilesResp.json();
        if (profilesResp.status !== 200)
          throw new Error(`error happened on login : ${data.detail?.[0]?.msg}`);
        // Randomise the deck so the same faces aren't always first.
        setProfiles(seededShuffle(data, deckSeed));

        if (ownResp.ok) {
          const ownData = await ownResp.json();
          setOwnPhoto(ownData.photos?.[0]?.image_url || null);
          setOwnProfile(ownData);
          const saved = (() => { try { return JSON.parse(sessionStorage.getItem("blossom_filters") || "null"); } catch { return null; } })();
          const defaults = getDefaultFilters(ownData);
          const initial = saved !== null ? saved : defaults;
          setDraftFilters(initial);
          setAppliedFilters(initial);
        }
      } catch (err) {
        removeAuth("token");
        navigate("/login");
      } finally {
        setLoading(false);
      }
    }

    fetchAll();
  }, [token, navigate, matchedProfile, deckSeed, reloadKey]);

  const filteredProfiles = useMemo(
    () => profiles.filter((p) => !passed.has(p.id) && !liked.has(p.id) && matchesFilters(p, appliedFilters)),
    [profiles, passed, liked, appliedFilters],
  );

  const activeFilterCount = Object.keys(appliedFilters).length;

  function openFilters() {
    setDraftFilters(appliedFilters);
    setFilterOpen(true);
  }

  function applyFilters() {
    setAppliedFilters(draftFilters);
    sessionStorage.setItem("blossom_filters", JSON.stringify(draftFilters));
    setFilterOpen(false);
  }

  const closeMatch = useCallback(() => setMatchedProfile(null), []);

  // Also brings back everyone passed this visit.
  function refresh() {
    setPassed(new Set());
    setUndoStack([]);
    setLoading(true);
    setReloadKey((k) => k + 1);
  }

  const toolbar = (
    <div className={styles.toolbar}>
      <h1 className={styles.pageTitle}>{t("browse.title")}</h1>
      <div className={styles.toolbarActions}>
      {canUndo && (
        <button
          type="button"
          className={styles.undoButton}
          onClick={undoPass}
          aria-label={t("browse.undoLabel")}
          title={t("browse.undoLabel")}
        >
          <Icon name="rotate-ccw" size={18} />
        </button>
      )}
      <button type="button" className={styles.filterButton} onClick={openFilters} disabled={loading}>
        <Icon name="sliders" size={18} />
        {t("browse.filters")}
        {activeFilterCount > 0 && <span className={styles.filterCount}>{activeFilterCount}</span>}
      </button>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="profile-page">
        <PageNav />
        {toolbar}
        <div className={styles.skeletonWrap}>
          <SkeletonTiles count={6} imageHeight={420} />
        </div>
      </div>
    );
  }

  return (
    <div className="profile-page">
      <MatchCelebration
        myPhoto={ownPhoto}
        them={matchedProfile}
        onClose={closeMatch}
        youWriteFirst={firstMove(ownProfile, matchedProfile) === "you"}
        theyWriteFirst={firstMove(ownProfile, matchedProfile) === "them"}
      />

      <PageNav />

      {toolbar}

      <ProfileFilterModal
        open={filterOpen}
        filters={draftFilters}
        onChange={setDraftFilters}
        onApply={applyFilters}
        onClose={() => setFilterOpen(false)}
        profiles={profiles}
      />

      <div className={styles.container}>
        {filteredProfiles.length === 0 && (
          <div className={styles.emptyWrap}>
            {activeFilterCount > 0 ? (
              <EmptyState
                icon="search"
                title={t("browse.noMatchTitle")}
                text={t("browse.noMatchText")}
                action={<Button icon="sliders" onClick={openFilters}>{t("browse.filters")}</Button>}
              />
            ) : (
              <EmptyState
                icon="users"
                title={t("browse.emptyTitle")}
                text={t("browse.emptyText")}
                action={<Button icon="refresh-cw" variant="secondary" onClick={refresh}>{t("browse.refresh")}</Button>}
              />
            )}
          </div>
        )}

        {filteredProfiles.map((profile) => (
          <BrowseCard
            key={profile.id}
            profile={profile}
            me={ownProfile}
            latinScript={latinScript}
            returning={profile.id === returningId}
            onLike={handleLike}
            onPass={handlePass}
            onOpen={(p) => navigate(`/profile/${p.id}`)}
          />
        ))}
      </div>
    </div>
  );
}

export default Profiles;
