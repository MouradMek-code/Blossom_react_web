import { Fragment, useCallback, useEffect, useMemo, useState, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import styles from "./ChatPage.module.css";
import PageNav from "../components/PageNav";
import ConversationList from "../components/ConversationList";
import { useWide } from "../api/useWide";
import { Icon } from "../ui";
import FirstMoveCard from "../components/FirstMoveCard";

import { BASE_URL } from "../api/config";
import { postJson } from "../api/errors";
import { IMG } from "../api/images";
import { categoryEmoji, categoryGradient, shortPlace } from "../api/categories";
import { formatDeadline } from "../api/offers";
import { firstRiskyMessageId } from "../api/chatSafety";
import { fetchChat, sendChatPhoto, sendTyping } from "../api/chatLive";
import { activeLabel, clockTime, dayLabel, isActiveNow, startsDay } from "../api/chatTime";
import { isImageFile } from "../api/photoUpload";
import { getAuth } from "../api/session";

// While the box is changing, "typing..." is sent at most this often.
const TYPING_EVERY_MS = 3000;
// What a message can get as a reaction (the server has the same list).
const REACTIONS = ["❤️", "😂", "😮", "😢", "👍"];
// Messages each before the chat suggests meeting at a date spot.
const NUDGE_AFTER = 10;

// A quoted message in one line: its text, "📷 Photo" or the spot's name.
function snippetOf(message, t) {
  if (!message) return t("messages.replyMissing");
  if (message.image_url || message.photo) return t("messages.photo");
  if (message.date_spot) return `📍 ${message.date_spot.name}`;
  return message.content || "";
}

function nudgeKey(conversationId) {
  return `spotNudgeOff:${conversationId}`;
}

function readNudgeOff(conversationId) {
  try {
    return localStorage.getItem(nudgeKey(conversationId)) === "1";
  } catch {
    return false;
  }
}

// After a good back-and-forth: from chatting to meeting.
function SpotNudge({ name, onSuggest, onLater }) {
  const { t } = useTranslation();
  return (
    <div className={styles.nudge} role="note">
      <strong className={styles.nudgeTitle}>{t("messages.nudgeTitle")}</strong>
      <p className={styles.nudgeText}>{t("messages.nudgeText", { name })}</p>
      <div className={styles.nudgeActions}>
        <button type="button" className={styles.nudgeBtn} onClick={onSuggest}>
          📍 {t("messages.nudgeButton")}
        </button>
        <button type="button" className={styles.nudgeLater} onClick={onLater}>
          {t("messages.nudgeLater")}
        </button>
      </div>
    </div>
  );
}

// A photo in the chat. Theirs stays blurred until clicked - nobody gets a
// picture in their face they didn't choose to see; then a click opens it big.
function PhotoMessage({ message, mine, revealed, onReveal, onOpen }) {
  const { t } = useTranslation();
  const hidden = !mine && !revealed;
  if (message.pending) {
    return (
      <span className={styles.photoWrap}>
        <img src={message.localUrl} alt="" className={styles.photo} />
        <span className={styles.photoVeil}>
          <span className={styles.photoSpinner} aria-hidden="true" />
        </span>
      </span>
    );
  }
  return (
    <button
      type="button"
      className={styles.photoWrap}
      onClick={hidden ? onReveal : onOpen}
      aria-label={hidden ? t("messages.photoTap") : t("messages.photoOpen")}
    >
      <img
        src={hidden ? IMG.hidden(message.image_url) : IMG.card(message.image_url)}
        alt=""
        className={`${styles.photo} ${hidden ? styles.photoHidden : ""}`}
        loading="lazy"
      />
      {hidden && (
        <span className={styles.photoVeil}>
          <Icon name="eye" size={24} />
          {t("messages.photoTap")}
        </span>
      )}
    </button>
  );
}

// A date spot sent with "Invite a match": the message text plus a tappable
// card for the place. The invited person answers "I'm in"; when the spot has
// a venue promotion, that gets them both a code.
function InviteCard({ message, mine, partnerName, onAccept, accepting }) {
  const { t, i18n } = useTranslation();
  const spot = message.date_spot;
  const offer = spot.offer;
  const voucher = message.voucher;
  const accepted = Boolean(message.accepted_at);
  const deadline = (value) => formatDeadline(value, i18n.language);
  return (
    <div className={styles.invite}>
      <p className={styles.inviteText}>{message.content}</p>
      <Link
        to={`/date-spots/${spot.id}`}
        className={`${styles.inviteCard} ${mine ? styles.inviteCardMine : ""}`}
      >
        {spot.image_url ? (
          <img className={styles.inviteImage} src={IMG.card(spot.image_url)} alt={spot.name} />
        ) : (
          <div
            className={styles.inviteImage}
            style={{ background: `linear-gradient(135deg, ${categoryGradient(spot.category).join(", ")})` }}
          >
            <span aria-hidden="true">{categoryEmoji(spot.category)}</span>
          </div>
        )}
        <div className={styles.inviteInfo}>
          <span className={styles.inviteEyebrow}>💌 {t("dateSpots.dateIdea")}</span>
          <strong className={styles.inviteName}>{spot.name}</strong>
          <span className={styles.invitePlace}><Icon name="map-pin" size={14} style={{ verticalAlign: "-2px", marginInlineEnd: 4 }} />{shortPlace(spot)}</span>
          <span className={styles.inviteCta}>{t("dateSpots.viewSpot")} →</span>
        </div>
      </Link>

      {voucher ? (
        <Link to={`/promotions?highlight=${voucher.id}`} className={styles.voucherBox}>
          <strong className={styles.voucherTitle}>🎁 {voucher.title}</strong>
          <span className={styles.voucherLabel}>{t("offers.yourCode")}</span>
          <span className={styles.voucherCode}>{voucher.code}</span>
          <span className={`${styles.voucherDeadline} ${voucher.status !== "active" ? styles.voucherDone : ""}`}>
            {voucher.status === "used"
              ? t("offers.usedOn", { date: deadline(voucher.used_at) })
              : voucher.status === "expired"
                ? t("offers.expiredOn", { date: deadline(voucher.expires_at) })
                : t("offers.useBefore", { date: deadline(voucher.expires_at) })}
          </span>
        </Link>
      ) : offer && !accepted ? (
        <p className={styles.offerStrip}>
          🎁{" "}
          {mine
            ? t("offers.ifTheySayYes", { title: offer.title, name: partnerName })
            : t("offers.ifYouSayYes", { title: offer.title })}
        </p>
      ) : null}

      {accepted ? (
        <p className={styles.inStatus}>
          {mine ? t("offers.theyreIn", { name: partnerName }) : t("offers.youreIn")}
        </p>
      ) : !mine ? (
        <button type="button" className={styles.imInBtn} onClick={() => onAccept(message)} disabled={accepting}>
          {accepting ? "…" : t("offers.imIn")}
        </button>
      ) : null}
    </div>
  );
}

// "Suggest a spot" from the chat: spots with a venue promotion first, one
// click sends the invite card.
function SpotSuggester({ partner, token, onClose, onSent }) {
  const { t } = useTranslation();
  const [spots, setSpots] = useState(null);
  const [search, setSearch] = useState("");
  const [sending, setSending] = useState(null);
  const [error, setError] = useState("");

  // Logged in, the list says which spots I saved (♡): those come first.
  useEffect(() => {
    fetch(`${BASE_URL}/date_spots`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : []))
      .then(setSpots)
      .catch(() => setSpots([]));
  }, [token]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (spots || [])
      .filter((s) => !q || `${s.name} ${s.city} ${s.neighborhood || ""}`.toLowerCase().includes(q))
      .sort((a, b) => Number(Boolean(b.offer)) - Number(Boolean(a.offer)));
  }, [spots, search]);
  const savedShown = shown.filter((s) => s.saved);
  const otherShown = shown.filter((s) => !s.saved);

  function row(spot) {
    return (
      <button key={spot.id} type="button" className={styles.suggestRow} onClick={() => suggest(spot)} disabled={!!sending}>
        {spot.image_url ? (
          <img className={styles.suggestImage} src={IMG.thumb(spot.image_url)} alt="" />
        ) : (
          <span className={styles.suggestImage}>{categoryEmoji(spot.category)}</span>
        )}
        <span className={styles.suggestText}>
          <strong>{spot.name}</strong>
          <span><Icon name="map-pin" size={14} style={{ verticalAlign: "-2px", marginInlineEnd: 4 }} />{shortPlace(spot)}</span>
          {spot.offer && <span className={styles.suggestOffer}>🎁 {spot.offer.title}</span>}
        </span>
        <span aria-hidden="true">{sending === spot.id ? "…" : "💌"}</span>
      </button>
    );
  }

  async function suggest(spot) {
    if (sending) return;
    setSending(spot.id);
    setError("");
    const result = await postJson(`${BASE_URL}/date_spots/${spot.id}/invite`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ profile_id: partner.id, content: t("dateSpots.inviteMessage", { name: spot.name }) }),
    });
    setSending(null);
    if (!result.ok) {
      setError(result.message || t("offers.inviteFailed"));
      return;
    }
    onSent(result.data.message);
  }

  return (
    <div className={styles.suggestOverlay} onClick={onClose}>
      <div className={styles.suggestSheet} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("offers.suggestTitle")}>
        <div className={styles.suggestHead}>
          <strong>{t("offers.suggestTitle")}</strong>
          <button type="button" onClick={onClose} aria-label="Close">
            <Icon name="x" size={20} />
          </button>
        </div>
        <p className={styles.suggestHint}>{t("offers.suggestHint")}</p>
        <input
          className={styles.suggestSearch}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("offers.searchSpot")}
          autoFocus
        />
        {error && <p className={styles.suggestError}>{error}</p>}
        <div className={styles.suggestList}>
          {spots === null ? (
            "…"
          ) : (
            <>
              {savedShown.length > 0 && <p className={styles.suggestGroup}>{t("offers.suggestSaved")}</p>}
              {savedShown.map(row)}
              {savedShown.length > 0 && otherShown.length > 0 && (
                <p className={styles.suggestGroup}>{t("offers.suggestAll")}</p>
              )}
              {otherShown.map(row)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ChatPage() {
  const { t, i18n } = useTranslation();
  const { conversationId } = useParams();
  const wide = useWide();
  const navigate = useNavigate();

  const token = getAuth("token");

  const [messages, setMessages] = useState([]);
  // Messages already shown in the chat but still on their way to the server.
  const [pending, setPending] = useState([]);
  const [details, setDetails] = useState(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  // The invite being answered with "I'm in", and what it got the couple.
  const [accepting, setAccepting] = useState(null);
  const [notice, setNotice] = useState(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  // From the poll: "typing...", when they were last on Blossom, photos allowed.
  const [typing, setTyping] = useState(false);
  const [lastActiveAt, setLastActiveAt] = useState(null);
  const [photosAllowed, setPhotosAllowed] = useState(false);
  const [sendingPhoto, setSendingPhoto] = useState(false);
  // Their photos the reader chose to see, and the one open full screen.
  const [revealed, setRevealed] = useState(() => new Set());
  const [viewer, setViewer] = useState(null);
  const lastTypingPing = useRef(0);
  const fileRef = useRef(null);

  const listRef = useRef(null);
  // Following the newest message: true at the bottom, false once you scroll
  // up to read older ones - then nothing pulls you back down (polling, "Seen",
  // "typing..."), and a "New messages" button appears instead.
  const atBottom = useRef(true);
  const autoScrollUntil = useRef(0);
  const shownCount = useRef(0);
  const [newBelow, setNewBelow] = useState(false);
  const inputRef = useRef(null);
  // Answering one message (↩ next to it).
  const [replyTo, setReplyTo] = useState(null);
  // On a touch screen, the message tapped shows its ☺ and ↩ buttons; the
  // emoji choice opened from ☺; a tapped quote's original, flashing.
  const [selectedId, setSelectedId] = useState(null);
  const [pickerFor, setPickerFor] = useState(null);
  const [flashId, setFlashId] = useState(null);
  // "Suggest a date spot?" closed with "Not now" in this chat.
  const [nudgeOff, setNudgeOff] = useState(() => readNudgeOff(conversationId));
  // Mirrors `text` synchronously. A double click fires send twice before React
  // re-renders, and both calls would otherwise read the same text and post it
  // twice; reading and clearing through the ref lets only the first through.
  const textRef = useRef("");

  function updateText(value) {
    textRef.current = value;
    setText(value);
    // "typing..." for them, every few seconds while the box changes.
    const now = Date.now();
    if (value.trim() && now - lastTypingPing.current > TYPING_EVERY_MS) {
      lastTypingPing.current = now;
      sendTyping(conversationId);
    }
  }

  // Who's on the other side (name + photo for the header), and our own
  // profile id - more reliable than the locally stored one for deciding which
  // bubbles are ours.
  useEffect(() => {
    let alive = true;
    fetch(`${BASE_URL}/messages/conversation/${conversationId}/details`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive && data) setDetails(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [conversationId, token]);

  const profileId = details?.me_profile_id ?? getAuth("profile_id");
  const partner = details?.profile;
  // Empty chat, a man with a woman: she writes first - his box waits.
  const waitingForHer = messages.length === 0 && details?.first_move === "them";
  // WhatsApp, crypto, money...: a warning under the first such message.
  const riskyId = useMemo(() => firstRiskyMessageId(messages, profileId), [messages, profileId]);

  // "I'm in" on a date spot invite. With a venue promotion on the spot, the
  // couple gets a code - or a word on why not.
  async function acceptInvite(message) {
    if (accepting) return;
    setAccepting(message.id);
    setError("");
    const result = await postJson(`${BASE_URL}/offers/invites/${message.id}/accept`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    setAccepting(null);
    if (!result.ok) {
      setError(result.message || t("offers.acceptFailed"));
      return;
    }
    const updated = result.data.message;
    setMessages((cur) => cur.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
    const voucher = result.data.voucher;
    const reason = result.data.reason;
    if (voucher) {
      setNotice({
        title: t("offers.gotTitle"),
        text: t("offers.gotText", {
          title: voucher.title,
          spot: voucher.spot?.name || message.date_spot.name,
          date: formatDeadline(voucher.expires_at, i18n.language),
        }),
        voucherId: voucher.id,
      });
    } else if (reason && reason !== "no_offer") {
      setNotice({ title: t("offers.dateOn"), text: t(`offers.reason_${reason}`) });
    }
  }

  // Unmatching lives here now that there's no separate matches page. The
  // server deletes the conversation with it, so there's a confirmation first.
  async function handleUnmatch() {
    const question = `${t("messages.unmatchTitle", { name: partner.first_name })}\n\n${t(
      "messages.unmatchMessage",
    )}`;
    if (!window.confirm(question)) return;
    try {
      const resp = await fetch(`${BASE_URL}/matches/unmatch/${partner.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`unmatch failed with ${resp.status}`);
      navigate("/messages");
    } catch {
      setError(t("messages.unmatchFailed"));
    }
  }

  const loadMessages = useCallback(async () => {
    try {
      const live = await fetchChat(conversationId);
      if (!live) return;
      setMessages(live.messages);
      setTyping(live.typing);
      setLastActiveAt(live.lastActiveAt);
      setPhotosAllowed(live.photosAllowed);
    } catch {
      // Keep showing what we have; the next poll will retry.
    }
  }, [conversationId]);

  useEffect(() => {
    loadMessages();

    const interval = setInterval(loadMessages, 3000);
    return () => clearInterval(interval);
  }, [loadMessages]);

  const scrollToLatest = useCallback((smooth = true) => {
    atBottom.current = true;
    setNewBelow(false);
    const list = listRef.current;
    if (!list) return;
    // Our own smooth scroll passes through "not at the bottom" on the way.
    autoScrollUntil.current = Date.now() + 700;
    list.scrollTo({ top: list.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  function onListScroll() {
    const list = listRef.current;
    if (!list) return;
    const near = list.scrollHeight - list.scrollTop - list.clientHeight < 120;
    if (near) {
      atBottom.current = true;
      setNewBelow(false);
    } else if (Date.now() > autoScrollUntil.current) {
      atBottom.current = false;
    }
  }

  // Another conversation: start at its newest message, nothing half-done
  // from the last one.
  useEffect(() => {
    atBottom.current = true;
    shownCount.current = 0;
    setNewBelow(false);
    setReplyTo(null);
    setSelectedId(null);
    setPickerFor(null);
    setNudgeOff(readNudgeOff(conversationId));
  }, [conversationId]);

  // The emoji choice closes with a click elsewhere, or Escape.
  useEffect(() => {
    if (pickerFor == null) return undefined;
    const onDown = (e) => {
      if (!e.target.closest(`.${styles.msgActions}`)) setPickerFor(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setPickerFor(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerFor]);

  useEffect(() => {
    const count = messages.length + pending.length;
    const firstFill = shownCount.current === 0;
    const grew = count > shownCount.current;
    shownCount.current = count;
    if (atBottom.current) scrollToLatest(!firstFill);
    else if (grew) setNewBelow(true);
  }, [messages, pending, typing, scrollToLatest]);

  // The big photo closes with Escape.
  useEffect(() => {
    if (!viewer) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setViewer(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewer]);

  // Sends feel instant: the input clears and the bubble appears straight away
  // (faded, "Sending…"), then turns solid once the server confirms. On failure
  // the bubble goes away and the text is put back so nothing is lost.
  async function sendMessage(e) {
    e?.preventDefault();
    const content = textRef.current.trim();
    if (!content) return;
    updateText("");
    setError("");
    inputRef.current?.focus();
    // Sending ends "typing..." on the server; the next words start it again.
    lastTypingPing.current = 0;

    const tempId = `pending-${Date.now()}-${Math.random()}`;
    const afterId = messages.reduce((max, m) => Math.max(max, Number(m.id) || 0), 0);
    const replying = replyTo;
    setReplyTo(null);
    atBottom.current = true; // your own message: always shown
    setPending((cur) => [...cur, { id: tempId, content, afterId, reply_to_id: replying?.id }]);

    const result = await postJson(`${BASE_URL}/messages/conversation/${conversationId}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content, reply_to_id: replying?.id }),
    });

    setPending((cur) => cur.filter((m) => m.id !== tempId));
    if (!result.ok) {
      setError(result.message);
      if (!textRef.current) updateText(content);
      if (replying) setReplyTo(replying);
      return;
    }
    setMessages((cur) =>
      cur.some((m) => m.id === result.data.id) ? cur : [...cur, result.data],
    );
  }

  // A reaction on their message (null takes it back). Shown at once; put
  // back as it was if the server says no.
  async function react(message, emoji) {
    setPickerFor(null);
    if (!message || message.pending) return;
    const before = message.reaction ?? null;
    const put = (value) => setMessages((cur) => cur.map((m) => (m.id === message.id ? { ...m, reaction: value } : m)));
    put(emoji);
    const result = await postJson(`${BASE_URL}/messages/${message.id}/reaction`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    });
    if (!result.ok) {
      put(before);
      setError(t("messages.reactFailed"));
    }
  }

  function startReply(message) {
    if (!message || message.pending) return;
    setReplyTo(message);
    setSelectedId(null);
    setPickerFor(null);
    inputRef.current?.focus();
  }

  // A quote clicked: to the message it answers, which flashes.
  function jumpTo(id) {
    const target = document.getElementById(`msg-${id}`);
    if (!target) return;
    atBottom.current = false;
    autoScrollUntil.current = 0;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlashId(id);
    setTimeout(() => setFlashId((cur) => (cur === id ? null : cur)), 1600);
  }

  // A tap on a message (touch screens) shows its ☺ and ↩; links, buttons and
  // photos inside keep their own click.
  function onBubbleClick(e, message) {
    if (e.target.closest("a, button")) return;
    setSelectedId((cur) => (cur === message.id ? null : message.id));
  }

  function hideNudge() {
    setNudgeOff(true);
    try {
      localStorage.setItem(nudgeKey(conversationId), "1");
    } catch {
      // Not saved: it just shows again next time.
    }
  }

  // Photos wait until both have written (the server says so on each poll).
  function choosePhoto() {
    if (sendingPhoto) return;
    if (!photosAllowed) {
      setNotice({ title: t("messages.photoLockedTitle"), text: t("messages.photoLocked") });
      return;
    }
    fileRef.current?.click();
  }

  // The bubble shows at once, with a spinner, while the photo goes up.
  async function sendPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!isImageFile(file)) {
      setError(t("photos.notImage", { defaultValue: t("messages.photoFailed") }));
      return;
    }
    setError("");
    setSendingPhoto(true);
    const tempId = `pending-photo-${Date.now()}`;
    const localUrl = URL.createObjectURL(file);
    const afterId = messages.reduce((max, m) => Math.max(max, Number(m.id) || 0), 0);
    atBottom.current = true;
    setPending((cur) => [...cur, { id: tempId, content: "", localUrl, photo: true, afterId, pending: true }]);
    const result = await sendChatPhoto(conversationId, file);
    setPending((cur) => cur.filter((m) => m.id !== tempId));
    URL.revokeObjectURL(localUrl);
    setSendingPhoto(false);
    if (!result.ok) {
      setError(result.message || t("messages.photoFailed"));
      return;
    }
    setMessages((cur) => (cur.some((m) => m.id === result.data.id) ? cur : [...cur, result.data]));
  }

  // The 3s poll can deliver a message before its own send call returns; don't
  // show the pending copy next to the real one in that moment.
  const visiblePending = pending.filter(
    (p) =>
      !messages.some(
        (m) =>
          m.id > p.afterId &&
          Number(m.sender_profile_id) === Number(profileId) &&
          (p.photo ? Boolean(m.image_url) : m.content === p.content),
      ),
  );
  // "Sent" / "Seen" goes under my message when it's the last one in the chat.
  const lastMessage = messages[messages.length - 1];
  const statusId =
    lastMessage && visiblePending.length === 0 && Number(lastMessage.sender_profile_id) === Number(profileId)
      ? lastMessage.id
      : null;
  // Under the name: "typing..." or "Active 5 min ago".
  const presence = typing ? t("messages.typing") : activeLabel(lastActiveAt, t);
  // For the quotes above replies.
  const byId = new Map(messages.map((m) => [m.id, m]));
  const isMineMessage = (m) => Boolean(m?.pending) || Number(m?.sender_profile_id) === Number(profileId);
  const nameOf = (m) => (isMineMessage(m) ? t("messages.you") : partner?.first_name || "");
  // A good back-and-forth and no date spot yet: "Suggest a date spot?".
  const mineCount = messages.filter((m) => Number(m.sender_profile_id) === Number(profileId)).length;
  const theirCount = messages.length - mineCount;
  const showNudge =
    Boolean(partner) &&
    !nudgeOff &&
    !waitingForHer &&
    mineCount >= NUDGE_AFTER &&
    theirCount >= NUDGE_AFTER &&
    !messages.some((m) => m.date_spot_id || m.date_spot);

  // The quote above a reply: who, and what they said.
  const quoteOf = (message, mine) =>
    message.reply_to_id ? (
      <button
        type="button"
        className={`${styles.quote} ${mine ? styles.quoteMine : styles.quoteTheirs}`}
        onClick={() => jumpTo(message.reply_to_id)}
      >
        <span className={styles.quoteName}>
          {byId.has(message.reply_to_id) ? nameOf(byId.get(message.reply_to_id)) : ""}
        </span>
        <span className={styles.quoteText}>{snippetOf(byId.get(message.reply_to_id), t)}</span>
      </button>
    ) : null;

  const page = (
    <>
      <div className={`${styles.chatContainer} ${wide ? styles.chatInSplit : ""}`}>
        {/* No bottom tab bar here: the message box needs the bottom. */}
        {!wide && <PageNav hideTabBar />}
        <div className={styles.header}>
          {!wide && (
            <Link to="/messages" className={styles.back} aria-label={t("messages.back")}>
              <Icon name="arrow-left" size={22} />
            </Link>
          )}
          {partner ? (
            <div className={styles.partner}>
              {/* state: tells their profile page this is a match (Unmatch). */}
              <Link
                to={`/profile/${partner.id}`}
                state={{ matched: true }}
                className={styles.partnerPhotoLink}
              >
                {partner.photo ? (
                  <img
                    className={styles.partnerPhoto}
                    src={IMG.thumb(partner.photo)}
                    alt={partner.first_name}
                  />
                ) : (
                  <span className={`${styles.partnerPhoto} ${styles.partnerPhotoEmpty}`}>🌸</span>
                )}
                {isActiveNow(lastActiveAt) && <span className={styles.onlineDot} aria-hidden="true" />}
              </Link>
              <span className={styles.partnerText}>
                <Link
                  to={`/profile/${partner.id}`}
                  state={{ matched: true }}
                  className={styles.partnerName}
                >
                  {partner.first_name}
                  {partner.age ? `, ${partner.age}` : ""}
                </Link>
                {presence && (
                  <span className={`${styles.presence} ${typing ? styles.presenceTyping : ""}`} aria-live="polite">
                    {presence}
                  </span>
                )}
                {/* Both actions in plain sight, right under the name. */}
                <span className={styles.partnerActions}>
                  <Link
                    to={`/profile/${partner.id}`}
                    state={{ matched: true }}
                    className={styles.partnerHint}
                  >
                    {t("messages.viewProfile")}
                  </Link>
                  <span className={styles.dot} aria-hidden="true">·</span>
                  <button type="button" className={styles.unmatchLink} onClick={handleUnmatch}>
                    💔 {t("messages.unmatch")}
                  </button>
                </span>
              </span>
            </div>
          ) : (
            <span className={styles.partnerName}>💬</span>
          )}
        </div>

        {details?.event && (
          <Link to={`/events/${details.event.id}`} className={styles.eventBanner}>
            {t("events.matchedThrough", { title: details.event.title })}
          </Link>
        )}

        <div className={styles.messagesContainer} ref={listRef} onScroll={onListScroll}>
          {messages.length === 0 && details?.first_move && (
            <FirstMoveCard
              move={details.first_move}
              name={partner?.first_name || ""}
              onPick={(line) => {
                updateText(line);
                inputRef.current?.focus();
              }}
            />
          )}
          {messages.map((message, index) => {
            const isMine =
              Number(message.sender_profile_id) === Number(profileId);
            const isPhoto = Boolean(message.image_url);

            return (
              <Fragment key={message.id}>
              {startsDay(message, messages[index - 1]) && (
                <div className={styles.dayRow} role="separator">
                  <span className={styles.dayText}>{dayLabel(message.created_at, t, i18n.language)}</span>
                </div>
              )}
              <div
                id={`msg-${message.id}`}
                className={`${styles.row} ${isMine ? styles.right : styles.left} ${
                  message.reaction ? styles.rowReacted : ""
                } ${selectedId === message.id || pickerFor === message.id ? styles.rowSelected : ""}`}
              >
                <div
                  className={`${styles.bubble} ${
                    isMine ? styles.mine : styles.theirs
                  } ${message.date_spot ? styles.bubbleInvite : ""} ${isPhoto ? styles.bubblePhoto : ""} ${
                    flashId === message.id ? styles.bubbleFlash : ""
                  }`}
                  onClick={(e) => onBubbleClick(e, message)}
                  // Double click on theirs: ❤️ (again: takes it back).
                  onDoubleClick={
                    !isMine && !isPhoto && !message.date_spot
                      ? () => react(message, message.reaction === "❤️" ? null : "❤️")
                      : undefined
                  }
                  onMouseDown={(e) => {
                    if (e.detail > 1 && !isMine) e.preventDefault(); // no word selected by the double click
                  }}
                >
                  {quoteOf(message, isMine)}
                  {isPhoto ? (
                    <PhotoMessage
                      message={message}
                      mine={isMine}
                      revealed={revealed.has(message.id)}
                      onReveal={() => setRevealed((cur) => new Set(cur).add(message.id))}
                      onOpen={() => setViewer({ url: message.image_url, mine: isMine, id: message.id })}
                    />
                  ) : message.date_spot ? (
                    <InviteCard
                      message={message}
                      mine={isMine}
                      partnerName={partner?.first_name || ""}
                      onAccept={acceptInvite}
                      accepting={accepting === message.id}
                    />
                  ) : (
                    message.content
                  )}
                  <time className={styles.time} dateTime={message.created_at}>
                    {clockTime(message.created_at)}
                  </time>
                  {message.reaction && (
                    <span
                      className={`${styles.reactionBadge} ${isMine ? styles.reactionOnMine : styles.reactionOnTheirs}`}
                      aria-label={t("messages.reactionLabel", { emoji: message.reaction })}
                    >
                      {message.reaction}
                    </span>
                  )}
                </div>
                {/* ☺ (theirs) and ↩ beside the message: on hover, or once tapped. */}
                <div className={styles.msgActions}>
                  {!isMine && (
                    <button
                      type="button"
                      className={styles.msgAction}
                      onClick={() => setPickerFor((cur) => (cur === message.id ? null : message.id))}
                      aria-label={t("messages.react")}
                      aria-expanded={pickerFor === message.id}
                      title={t("messages.react")}
                    >
                      <Icon name="smile" size={17} />
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.msgAction}
                    onClick={() => startReply(message)}
                    aria-label={t("messages.reply")}
                    title={t("messages.reply")}
                  >
                    <Icon name="corner-up-left" size={17} />
                  </button>
                  {pickerFor === message.id && (
                    <div className={styles.picker} role="menu">
                      {REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          role="menuitem"
                          className={`${styles.pickerEmoji} ${message.reaction === emoji ? styles.pickerEmojiOn : ""}`}
                          onClick={() => react(message, message.reaction === emoji ? null : emoji)}
                          aria-label={t("messages.reactionLabel", { emoji })}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {message.id === statusId && (
                <span className={`${styles.readStatus} ${message.is_read ? styles.readStatusSeen : ""}`}>
                  {message.is_read ? `✓✓ ${t("messages.seen")}` : `✓ ${t("messages.sent")}`}
                </span>
              )}
              {message.id === riskyId && (
                <div className={styles.safety}>
                  <span className={styles.safetyRow}>
                    <Icon name="alert-triangle" size={17} />
                    {t("chatSafety.text")}
                  </span>
                  {partner && (
                    <Link to={`/profile/${partner.id}`} className={`${styles.safetyRow} ${styles.safetyLink}`}>
                      <Icon name="flag" size={16} />
                      {t("chatSafety.report")}
                    </Link>
                  )}
                </div>
              )}
              </Fragment>
            );
          })}

          {visiblePending.map((message) => (
            <div key={message.id} className={`${styles.row} ${styles.right}`}>
              {message.photo ? (
                <div className={`${styles.bubble} ${styles.mine} ${styles.bubblePhoto}`}>
                  <PhotoMessage message={message} mine />
                  <span className={styles.pendingStatus}>{t("messages.photoSending")}</span>
                </div>
              ) : (
                <div className={`${styles.bubble} ${styles.mine} ${styles.pending}`}>
                  {quoteOf(message, true)}
                  {message.content}
                  <span className={styles.pendingStatus}>{t("messages.sending")}</span>
                </div>
              )}
            </div>
          ))}

          {showNudge && (
            <SpotNudge
              name={partner?.first_name || ""}
              onSuggest={() => setSuggestOpen(true)}
              onLater={hideNudge}
            />
          )}

          {typing && (
            <div
              className={`${styles.row} ${styles.left}`}
              role="status"
              aria-label={t("messages.typingLabel", { name: partner?.first_name || "" })}
            >
              <div className={`${styles.bubble} ${styles.theirs} ${styles.typingBubble}`}>
                <span className={styles.typingDots} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            </div>
          )}

          {newBelow && (
            <button type="button" className={styles.newBelow} onClick={() => scrollToLatest()}>
              {t("messages.newBelow")}
              <Icon name="chevron-down" size={16} />
            </button>
          )}
        </div>

        {error !== "" && (
          <p style={{ color: "var(--primary)", textAlign: "center", padding: "0 12px" }}>
            {error}
          </p>
        )}

        {notice && (
          <div className={styles.notice} role="status">
            <strong>{notice.title}</strong>
            <span>{notice.text}</span>
            <div className={styles.noticeActions}>
              {notice.voucherId && (
                <Link to={`/promotions?highlight=${notice.voucherId}`}>{t("offers.myPromos")}</Link>
              )}
              <button type="button" onClick={() => setNotice(null)}>OK</button>
            </div>
          </div>
        )}

        {replyTo && (
          <div className={styles.replyBar}>
            <span className={styles.replyBarLine} aria-hidden="true" />
            <span className={styles.replyBarBody}>
              <strong className={styles.replyBarTitle}>{t("messages.replyingTo", { name: nameOf(replyTo) })}</strong>
              <span className={styles.replyBarText}>{snippetOf(replyTo, t)}</span>
            </span>
            <button
              type="button"
              className={styles.replyBarClose}
              onClick={() => setReplyTo(null)}
              aria-label={t("messages.replyCancel")}
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        )}

        {/* A form so Enter sends too. The button is disabled while the box is
            empty - which it is right after a send, so a second click can't
            post the same message again. */}
        <form className={styles.inputBox} onSubmit={sendMessage}>
          {partner && !waitingForHer && (
            <button
              type="button"
              className={styles.suggestBtn}
              onClick={() => setSuggestOpen(true)}
              title={t("offers.suggestSpot")}
              aria-label={t("offers.suggestSpot")}
            >
              <Icon name="map-pin" size={20} />
            </button>
          )}
          {partner && !waitingForHer && (
            <>
              <button
                type="button"
                className={`${styles.photoBtn} ${photosAllowed ? "" : styles.photoBtnLocked}`}
                onClick={choosePhoto}
                disabled={sendingPhoto}
                title={t("messages.sendPhoto")}
                aria-label={t("messages.sendPhoto")}
              >
                <Icon name="image" size={20} />
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={sendPhoto} />
            </>
          )}
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => updateText(e.target.value)}
            placeholder={
              waitingForHer ? t("firstMove.waitPlaceholder", { name: partner?.first_name || "" }) : t("messages.placeholder")
            }
            className={styles.input}
            autoComplete="off"
            disabled={waitingForHer}
          />
          <button type="submit" className={styles.button} disabled={!text.trim()}>
            {t("messages.send")}
          </button>
        </form>

        {viewer && (
          <div className={styles.viewer} role="dialog" aria-modal="true" onClick={() => setViewer(null)}>
            <img src={IMG.full(viewer.url)} alt="" className={styles.viewerImage} onClick={(e) => e.stopPropagation()} />
            <div className={styles.viewerBar}>
              {!viewer.mine && partner ? (
                // Reporting lives on their profile, like for any message.
                <Link to={`/profile/${partner.id}`} state={{ matched: true }} className={styles.viewerAction}>
                  <Icon name="flag" size={17} />
                  {t("messages.photoReport")}
                </Link>
              ) : (
                <span />
              )}
              <button
                type="button"
                className={styles.viewerClose}
                onClick={() => setViewer(null)}
                aria-label={t("messages.photoClose")}
                autoFocus
              >
                <Icon name="x" size={26} />
              </button>
            </div>
            {viewer.id && (
              // A photo can be loved and answered too.
              <div className={styles.viewerBottom} onClick={(e) => e.stopPropagation()}>
                {!viewer.mine && (
                  <button
                    type="button"
                    className={styles.viewerHeart}
                    onClick={() => {
                      const photo = byId.get(viewer.id);
                      react(photo, photo?.reaction === "❤️" ? null : "❤️");
                    }}
                    aria-label={t("messages.react")}
                  >
                    {byId.get(viewer.id)?.reaction === "❤️" ? "❤️" : "🤍"}
                  </button>
                )}
                <button
                  type="button"
                  className={styles.viewerAction}
                  onClick={() => {
                    const photo = byId.get(viewer.id);
                    setViewer(null);
                    startReply(photo);
                  }}
                >
                  <Icon name="corner-up-left" size={18} />
                  {t("messages.reply")}
                </button>
              </div>
            )}
          </div>
        )}

        {suggestOpen && partner && (
          <SpotSuggester
            partner={partner}
            token={token}
            onClose={() => setSuggestOpen(false)}
            onSent={(message) => {
              setSuggestOpen(false);
              atBottom.current = true;
              setMessages((cur) => (cur.some((m) => m.id === message.id) ? cur : [...cur, message]));
            }}
          />
        )}
      </div>
    </>
  );

  // On a computer: the chat list on the left, like WhatsApp Web.
  if (!wide) return page;
  return (
    <div className={styles.desktopPage}>
      <PageNav hideTabBar />
      <div className={styles.desktopBody}>
        <aside className={styles.side}>
          <ConversationList compact activeConversationId={conversationId} />
        </aside>
        <div className={styles.desktopMain}>{page}</div>
      </div>
    </div>
  );
}

export default ChatPage;
