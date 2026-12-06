import LaunchAnnouncement, { shouldShowLaunchNote } from "@/components/LaunchAnnouncement";
import { dailyTitle } from "@/lib/daily100";
import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { usePortalHost } from "@/hooks/usePortalHost";
import { toast } from "sonner";
import AutoFitText from "@/components/AutoFitText";
import {
  RAW,
  COLORS,
  SPACE,
  BORDER,
  RADIUS,
  MOTION,
  textStyle,
  TEXT,
  FONT_FAMILY,
  FONT_WEIGHT,
  buttonStyle,
  panelStyle,
  CONTROL_H,
  TOUCH_MIN,
  BUTTON_TRANSITION,
} from "@/lib/tokens";

import { AppButton } from "@/components/ui/AppButton";
import { useIsMobile } from "@/hooks/use-mobile";
import { joinRoomSessionSigned, fetchRoomMemberNames, fetchSignKeys } from "@/lib/rooms";
import { KeyDirectory, createVerifier, generateSigningKey } from "@/lib/channelSigning";
import type { ChannelSecurity } from "@/hooks/useRoomPresence";
import { getVisitorId, getDisplayName, setDisplayName, DISPLAY_NAME_MAX } from "@/lib/visitor";
import { DISPLAY_NAME_ERROR, sliceDisplayName, validateDisplayName } from "@/lib/displayName";
import { resolveDisplayName } from "@/lib/profile";
import { umbrellaOn, useUmbrella } from "@/lib/launch";
import { getDailyNumber, getDailySeed, loadDailyResult } from "@/lib/daily";
import { fetchFirstAttempt } from "@/lib/dailyResults";
import { getSessionEmail, onAccountChange, whenAccountReady } from "@/lib/account";
import { hasUpdatesSubscription } from "@/lib/updatesSubscriptionStatus";
import { trackEvent } from "@/lib/analytics";
import HomeControl from "@/components/HomeControl";
import HomeEmailSignup from "@/components/HomeEmailSignup";
import SubscribeChip from "@/components/SubscribeChip";
import PreorderCardsPhoto from "@/components/PreorderCardsPhoto";
import { homeIrlStage, showHomeIrl } from "@/lib/homeIrl";
import { hasCompletedAnyDaily, homeSignupEligible } from "@/lib/homeSignup";
import { useSubscriberStatus } from "@/hooks/useSubscriberStatus";
import { useDailyStreakState } from "@/hooks/useDailyStreak";
import { useRoomPresence } from "@/hooks/useRoomPresence";
import {
  ACTIVE_TABLE_KEY,
  hostLiveness,
  registerSeatsWithRetry,
  skippableSeats,
  tableUrl,
  isClassicPath,
  TABLE_RETURN_PATH_KEY,
} from "@/lib/classicReliability";

// Keep the table in the URL (and remember it for this tab) so a reload
// returns to the same table. replaceState: the back button isn't polluted.
// Leaving (or never joining) keeps the player where they were: Home stays
// Home, so a reload after "Back" doesn't jump to /classic.html.
function rememberTable(code: string | null) {
  try {
    const here = window.location.pathname;
    let leavePath = here;
    if (code) {
      if (!isClassicPath(here)) sessionStorage.setItem(TABLE_RETURN_PATH_KEY, here);
    } else {
      if (isClassicPath(here)) leavePath = sessionStorage.getItem(TABLE_RETURN_PATH_KEY) ?? "/classic.html";
      sessionStorage.removeItem(TABLE_RETURN_PATH_KEY);
    }
    window.history.replaceState(window.history.state, "", tableUrl(window.location.search, code, leavePath));
    if (code) sessionStorage.setItem(ACTIVE_TABLE_KEY, code.toUpperCase());
    else sessionStorage.removeItem(ACTIVE_TABLE_KEY);
  } catch { /* non-fatal */ }
}
import { useMultiplayerHost, useMultiplayerJoiner, useTransientEvents, type SeatMapEntry } from "@/hooks/useMultiplayerGame";
import { useHeartbeatSender, useHeartbeatMonitor } from "@/hooks/useHeartbeat";
import { useTableServer } from "@/hooks/useTableServer";
import { hostUsesTableServer, type TableState } from "@/lib/tableServer";
import { serverNow } from "@/hooks/useServerClock";
import { setTimingTableMode } from "@/lib/classicTiming";
import DailyFrame from "@/components/DailyFrame";
import { GAME_COLUMN_MAX_W, GAME_SIDE_PAD } from "@/lib/layout";
import DailyLogoLockup, { lockupStills } from "@/components/DailyLogoLockup";
import spookLightLogo from "@/assets/spook/spook-logo-light.svg?url";
import spookNightLogo from "@/assets/spook/spook-logo-night.svg?url";
import { SPOOK_AT_LOAD } from "@/lib/skin";
import { SNOW_AT_LOAD } from "@/lib/snowSkin";
import { useThemeMode } from "@/lib/nightMode";
import EntryReveal from "@/components/EntryReveal";
import { PATTERN_URL } from "@/components/DailyShapeRule";
import { useEntryReady } from "@/hooks/useEntryReady";

/**
 * What the entry screen must have decoded before it appears: the logo still
 * it actually shows, in the current theme only, plus the pattern strip.
 * (It used to wait on both themes of the Classic lockup, which Home never
 * shows, so the logo on screen wasn't part of the wait.)
 */
const entryAssetsFor = (variant: "plain" | "classic", night: boolean): readonly string[] => {
  if (SPOOK_AT_LOAD) return [night ? spookNightLogo : spookLightLogo, PATTERN_URL];
  const [still, cream] = lockupStills(variant);
  return [night ? cream : still, PATTERN_URL];
};

import SettingsSheet from "@/components/SettingsSheet";
import { BarChart3, HelpCircle, Settings as SettingsIcon } from "lucide-react";
import { useViewportHeight, compressionFactor, lerpCompress } from "@/hooks/useViewportHeight";
import { preloadGameArt } from "@/lib/preloadArt";
import { useSoloGame } from "@/hooks/useSoloGame";
import { useClassicResultRecorder } from "@/hooks/useClassicResultRecorder";
import { rememberHostedTable } from "@/lib/playerStats";

import { hasSeenClassicDemo } from "@/lib/classicDemoSeen";
import { afterFirstContent } from "@/lib/deferredWork";

// The game board and both How to Play flows load on demand, so Home paints
// without them. They are fetched once Home has painted (see the prefetch in
// MultiplayerWindow), so a tap on Solo or How to Play rarely waits.
const loadGameView = () => import("@/components/MultiplayerGameView");
const loadClassicDemo = () => import("@/components/ClassicDemo");
const loadDailyHowTo = () => import("@/components/DailyHowToSteps");
const MultiplayerGameView = React.lazy(loadGameView);
const ClassicDemo = React.lazy(loadClassicDemo);
const DailyHowToSteps = React.lazy(loadDailyHowTo);
import HowToChooser from "@/components/HowToChooser";
import DailyLegalFooter from "@/components/DailyLegalFooter";


/**
 * Fits an entry screen's column into the frame without scrolling. The column is
 * measured at its natural size and, when it is taller than the space between
 * the pattern strips, uniformly scaled down from the top. This is the same
 * "measure then scale" approach the board uses for cards, and it keeps the
 * entry screens whole at 390x520 instead of clipping them.
 */
const FitColumn: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const measure = () => {
      const avail = box.clientHeight;
      const natural = inner.scrollHeight;
      if (!avail || !natural) return;
      setScale(Math.min(1, avail / natural));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [children]);

  return (
    <div
      ref={boxRef}
      style={{ width: "100%", flex: "1 1 auto", minHeight: 0, display: "flex", justifyContent: "center" }}
    >
      <div
        ref={innerRef}
        style={{
          width: "100%",
          transform: scale < 1 ? `scale(${scale})` : undefined,
          transformOrigin: "center center",
          alignSelf: "center",
        }}
      >
        {children}
      </div>
    </div>
  );
};

/**
 * The in-game column. Multiplayer has no site header any more, so the 420px
 * cap and the desktop safe-area padding that used to live on the page wrapper
 * live here, around the board only.
 */
/**
 * Table server pause: fewer than two players are present, so the board is
 * frozen until someone comes back. Names who we are waiting for and how long
 * before the game ends.
 */
const TablePausedNotice: React.FC<{ state: TableState; mobile: boolean }> = ({ state, mobile }) => {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(t);
  }, []);
  const names = state.waitingFor
    .map((seat) => state.seatMap.find((e) => e.seat === seat)?.display_name)
    .filter((n): n is string => !!n);
  const who = names.length ? names.join(" and ") : "a player";
  const left = state.pauseEndsAt ? Math.max(0, Math.ceil((state.pauseEndsAt - serverNow()) / 1000)) : null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "absolute",
        top: SPACE[8],
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 50,
        padding: `${SPACE[4]}px ${SPACE[8]}px`,
        borderRadius: RADIUS.sm,
        ...panelStyle("panel", 8),
        ...textStyle("control", mobile),
        fontStyle: "italic",
        color: COLORS.ink,
        pointerEvents: "none",
        whiteSpace: "nowrap",
      }}
    >
      Waiting for {who}…{left !== null ? ` ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : ""}
    </div>
  );
};

const GameShell: React.FC<{ mobile: boolean; children: React.ReactNode }> = ({ mobile, children }) => (
  <div
    style={{
      width: "100%",
      maxWidth: 420,
      height: "var(--ww-vh)",
      margin: "0 auto",
      padding: mobile
        ? 0
        : "calc(8px + env(safe-area-inset-top)) calc(8px + env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) calc(8px + env(safe-area-inset-left))",
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
    }}
  >
    <React.Suspense fallback={null}>{children}</React.Suspense>
  </div>
);

const SoloView: React.FC<{ onLeave: () => void; mobile: boolean }> = ({ onLeave, mobile }) => {
  // Every digital game is 3x3. Grid expansion stays a physical-game concept.
  const solo = useSoloGame(FIXED_GRID);
  // Record the finished solo game. Read-only: no dispatch, no reducer change.
  useClassicResultRecorder({
    snapshot: {
      phase: solo.publicState.phase,
      settleKind: solo.publicState.settleKind,
      settleBy: solo.statsSettleBy,
      settleToken: solo.statsSettleToken,
      scores: solo.publicState.scores,
      names: solo.publicState.seatMap.map((e) => e.display_name),
      roundNum: solo.publicState.roundNum,
      gameId: solo.gameId,
      messageType: solo.publicState.messageType,
    },
    isSolo: true,
    enabled: true,
    visitorId: getVisitorId(),
  });

  return (
    <GameShell mobile={mobile}>
    <MultiplayerGameView
      publicState={solo.publicState}
      mySeat={solo.mySeat}
      events={solo.events}
      rollCommit={solo.rollCommit}
      onIntent={solo.onIntent}
      onLeave={onLeave}
      mobile={mobile}
      roomId={solo.roomId}
      visitorId={solo.visitorId}
      isHost={true}
      soloMode={true}
      soloLevel={solo.level}
      onSoloLevel={solo.setLevel}
    />
    </GameShell>
  );
};

import { toPublicState } from "@/lib/publicState";
import {
  createRoom,
  findRoomByCode,
  isValidRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type RoomRow,
} from "@/lib/rooms";

import { startTheme, stopTheme, leaveThemeZone, unlockAudio, CLASSIC_THEME_FILE } from "@/lib/sounds";
import { getSupabase } from "@/lib/db";
import MaterialIcon from "@/components/MaterialIcon";


interface MultiplayerWindowProps {
  initialRoomCode?: string;
  /** Optional deep-link mode from `?mode=` — skips the idle play-style chooser. */
  initialMode?: "solo" | "multiplayer";
  introStatus?: "running" | "skipped" | "complete" | "timeout" | "none";
  /** Umbrella root: reuse the Classic idle lobby and add the Daily destination. */
  home?: boolean;
}

const nextMidnight = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();

export function hoursToNextPuzzle(now: Date = new Date()): number {
  return Math.max(1, Math.ceil((nextMidnight(now) - now.getTime()) / 3_600_000));
}

export function formatNextPuzzle(now: Date = new Date()): string {
  return `Next puzzle in ${hoursToNextPuzzle(now)}h`;
}

export function formatNextDaily(now: Date = new Date()): { visible: string; spoken: string } {
  const minutes = Math.max(1, Math.ceil((nextMidnight(now) - now.getTime()) / 60_000));
  if (minutes < 60) {
    return {
      visible: `Next Daily in ${minutes}min`,
      spoken: `Next Daily in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`,
    };
  }
  const hours = Math.ceil(minutes / 60);
  return {
    visible: `Next Daily in ${hours}${hours === 1 ? "hr" : "hrs"}`,
    spoken: `Next Daily in ${hours} ${hours === 1 ? "hour" : "hours"}`,
  };
}

/** Daily tile icon clock: sun 06:00–17:59 local, moon otherwise. Independent of theme. */
export function isDaytime(now: Date = new Date()): boolean {
  const h = now.getHours();
  return h >= 6 && h < 18;
}

/** The only grid the digital rules are calibrated for. */
const FIXED_GRID = "3x3" as const;

const ROOM_CAPACITY = 6;

/** Renders children into a stable body-level host so position:fixed overlays
    escape FitColumn's scaled/transformed column and cover the full screen. */
const BodyPortal: React.FC<{ name: string; children: React.ReactNode }> = ({ name, children }) => {
  const host = usePortalHost(name);
  return host ? createPortal(children, host) : null;
};

type PendingAction =
  | { kind: "create" }
  | { kind: "join-code"; code: string }
  | { kind: "join-link"; code: string };

type View =
  | { kind: "idle"; error?: string }
  | { kind: "solo" }
  | { kind: "peeps-chooser" }
  /** Display name screen. The table-code field appears on the peeps path only. */
  | { kind: "name-prompt"; intent: "solo" | "peeps"; action?: "create" | "join"; via?: "link"; error?: string }
  | { kind: "host"; room: RoomRow }
  | { kind: "joiner"; room: RoomRow }
  | { kind: "full"; code: string }
  | { kind: "host-left" };

const sanitizeCodeInput = (raw: string): string => {
  const upper = raw.toUpperCase();
  let out = "";
  for (const ch of upper) {
    if (ROOM_CODE_ALPHABET.includes(ch)) out += ch;
    if (out.length >= ROOM_CODE_LENGTH) break;
  }
  return out;
};

const MultiplayerWindow: React.FC<MultiplayerWindowProps> = ({
  initialRoomCode,
  initialMode,
  introStatus = "none",
  home = false,
}) => {
  const mobile = useIsMobile();
  const umbrella = useUmbrella();
  const { theme } = useThemeMode();
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [account, setAccount] = useState<string | null>(() => getSessionEmail());
  const [now, setNow] = useState(() => new Date());
  const [launchNoteOpen, setLaunchNoteOpen] = useState(() => shouldShowLaunchNote());
  const [updatesSubscribed] = useState(() => hasUpdatesSubscription());
  const puzzleNumber = getDailyNumber(now);
  const locallyPlayed = useMemo(() => loadDailyResult(getDailySeed(now)) !== null, [now]);
  const [dailyPlayed, setDailyPlayed] = useState(locallyPlayed);
  // Home email signup: finished ≥1 Daily and not subscribed (ON Home only).
  // The trigger disappears after a successful signup; confirmation remains in
  // the shared modal for its normal success hold.
  const [historyKey, setHistoryKey] = useState(0);
  const { subscribed: reminderSubscribed, email: historyEmail, markLocal: markSubscriberLocal, forgetLocal: forgetHistoryLocal } = useSubscriberStatus();
  const { streak: homeStreak } = useDailyStreakState(puzzleNumber, umbrella && home, historyKey);
  const [completedAnyDaily] = useState(() => hasCompletedAnyDaily());
  // Lobby Subscribe chip: anyone not yet subscribed or signed in (ON only).
  const showSubscribeChip = umbrella && !reminderSubscribed;
  // IRL entry (opens /preorder); stage frozen at load. Banner: subscribers
  // only. Tile (after the pre-order launch): everyone.
  const [irlStage] = useState(() => homeIrlStage());
  const showIrl = umbrella && showHomeIrl(irlStage, reminderSubscribed || updatesSubscribed);
  const showHomeSignup = umbrella && home && !showSubscribeChip && homeSignupEligible(completedAnyDaily, reminderSubscribed);
  const homeViewedRef = useRef(false);
  const [view, setView] = useState<View>(() => {
    // Join-by-link wins over ?mode=; the room-code effect below handles it.
    if (initialRoomCode) return { kind: "idle" };
    if (initialMode === "solo") return { kind: "solo" };
    if (initialMode === "multiplayer") return umbrellaOn() ? { kind: "peeps-chooser" } : { kind: "name-prompt", intent: "peeps" };
    return { kind: "idle" };
  });
  useEffect(() => {
    if (view.kind === "host" || view.kind === "joiner" || view.kind === "solo") preloadGameArt();
  }, [view.kind]);
  useEffect(() => {
    if (!umbrella || !home || view.kind !== "idle" || homeViewedRef.current) return;
    homeViewedRef.current = true;
    trackEvent("home_viewed", { metadata: { played: dailyPlayed } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [umbrella, home, view.kind]);
  const [busy, setBusy] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [nameInput, setNameInput] = useState<string>(() => getDisplayName());
  const [memberNames, setMemberNames] = useState<Array<{ pub_id: string; display_name: string; is_host: boolean }>>([]);
  // True once the player has typed this session. While false the value is an
  // untouched prefill — the first keystroke replaces it instead of appending.
  const [nameTouched, setNameTouched] = useState(false);
  const [nameFocused, setNameFocused] = useState(false);
  // Game-started state — seat freeze lives here on the HOST. Joiners learn
  // seats from the wire via PublicState.seatMap.
  const [frozenSeats, setFrozenSeats] = useState<SeatMapEntry[] | null>(null);
  // Host-minted game id. Scopes the arbiter's UNIQUE (room, game, window)
  // constraint so consecutive games in the same room don't collide.
  const [gameId, setGameId] = useState<string>("");
  const rematchBusyRef = useRef(false);
  const [starting, setStarting] = useState(false);
  // Seat registration failed twice: stay on "Starting…" and offer a retry.
  const [startFailed, setStartFailed] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [shareFlash, setShareFlash] = useState(false);
  const [codeFlash, setCodeFlash] = useState(false);
  // How to Play stepper. `gate` fires once per browser on the first play click
  // and carries the action to run when it closes; `reference` is the header link.
  const [howTo, setHowTo] = useState<{ mode: "gate" | "reference"; then?: () => void } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const shareFlashTimerRef = useRef<number | null>(null);
  const codeFlashTimerRef = useRef<number | null>(null);

  useEffect(() => onAccountChange(setAccount), []);

  useEffect(() => {
    let live = true;
    void whenAccountReady().then((email) => {
      if (!live) return;
      setAccount(email);
    });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!home || !umbrella) return;
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [home, umbrella]);

  useEffect(() => {
    if (!home || !umbrella) return;
    setDailyPlayed(locallyPlayed);
    if (locallyPlayed) return;
    let live = true;
    void whenAccountReady()
      .then(() => fetchFirstAttempt(puzzleNumber, null))
      .then((result) => { if (live && result) setDailyPlayed(true); });
    return () => { live = false; };
  }, [home, umbrella, locallyPlayed, puzzleNumber]);



  // This browser's id goes only to the server, over this browser's own
  // requests. It never appears on the shared room channel.
  const browserId = useMemo(() => getVisitorId(), []);
  // Per-session player key: a SECRET that goes only to the server, over this
  // tab's own requests. It never appears on the shared channel.
  const sessionKey = useMemo(
    () => (typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`),
    [],
  );
  const activeRoom = view.kind === "host" || view.kind === "joiner" ? view.room : null;
  const isHostView = view.kind === "host";
  const displayName = getDisplayName();
  const activeRoomId = activeRoom?.id ?? null;
  // Per-join signing: a fresh non-extractable key pair, its public half
  // registered with the server, and a server-issued public id. Presence waits
  // for this so every message this tab sends is signed.
  const [security, setSecurity] = useState<(ChannelSecurity & { directory: KeyDirectory }) | null>(null);
  const [dirHostPid, setDirHostPid] = useState<string | null>(null);
  useEffect(() => {
    setSecurity(null);
    setDirHostPid(null);
    if (!activeRoomId) return;
    // A stored name that fails validation (e.g. symbol-only, saved before the
    // rule existed) would be rejected by the server and retry silently.
    // Send the player back to the name screen with the error instead.
    if (!validateDisplayName(getDisplayName()).ok) {
      setNameInput(getDisplayName());
      setView({ kind: "name-prompt", intent: "peeps", error: DISPLAY_NAME_ERROR });
      return;
    }
    let cancelled = false;
    let unsub: (() => void) | null = null;
    void (async () => {
      // Keeps trying (with a growing pause) until it joins or the player
      // leaves, so a thrown step can never strand the table on "connecting".
      for (let attempt = 0; !cancelled; attempt++) {
        try {
        const key = await generateSigningKey();
        const joined = await joinRoomSessionSigned(activeRoomId, browserId, sessionKey, key.publicKeyB64, getDisplayName());
        if (cancelled) return;
        if (!joined) { await new Promise((r) => setTimeout(r, Math.min(1500 * (attempt + 1), 8000))); continue; }
        setDisplayName(joined.display_name);
        setNameInput(joined.display_name);
        const directory = new KeyDirectory(() => fetchSignKeys(activeRoomId, browserId, sessionKey));
        await directory.refresh(true);
        if (cancelled) return;
        unsub = directory.onChange(() => setDirHostPid(directory.hostPid));
        setDirHostPid(directory.hostPid);
        setSecurity({
          roomId: activeRoomId,
          pid: joined.pub_id,
          privateKey: key.privateKey,
          directory,
          verify: createVerifier({ roomId: activeRoomId, role: isHostView ? "host" : "joiner", directory }),
        });
        return;
        } catch (e) {
          console.warn("[room] secure join failed, retrying", e);
          if (cancelled) return;
          await new Promise((r) => setTimeout(r, Math.min(1500 * (attempt + 1), 8000)));
        }
      }
    })();
    return () => { cancelled = true; unsub?.(); };
  }, [activeRoomId, browserId, sessionKey, isHostView]);
  // This tab's PUBLIC id — the only identity on the shared channel. (Named
  // visitorId below for continuity with the channel code.)
  const visitorId = security?.pid ?? "";
  const { participants, status: presenceStatus, channel, onBroadcast, connectEpoch } = useRoomPresence(
    activeRoom && security?.roomId === activeRoom.id ? activeRoom.id : null,
    visitorId,
    displayName,
    isHostView,
    security,
  );
  useEffect(() => {
    setMemberNames([]);
    if (!activeRoomId || !security) return;
    let live = true;
    let busy = false;
    // One request at a time: a slow reply is never overtaken by a newer poll.
    const refresh = async () => {
      if (busy) return;
      busy = true;
      try {
        const rows = await fetchRoomMemberNames(activeRoomId, browserId, sessionKey);
        if (live) setMemberNames(rows);
      } catch {
        // keep the last names
      } finally {
        busy = false;
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 1000);
    return () => { live = false; window.clearInterval(timer); };
  }, [activeRoomId, browserId, sessionKey, security, connectEpoch]);
  const canonicalParticipants = useMemo(() => {
    const names = new Map(memberNames.map((member) => [member.pub_id, member]));
    return participants.flatMap((participant) => {
      const canonical = names.get(participant.pid);
      return canonical ? [{ ...participant, display_name: canonical.display_name, is_host: canonical.is_host }] : [];
    }).sort((a, b) => a.is_host === b.is_host ? a.joined_at - b.joined_at : a.is_host ? -1 : 1);
  }, [participants, memberNames]);


  const hostVisitorId = useMemo(() => {
    if (isHostView) return visitorId || null;
    // The host's id comes from the server's key directory, never from
    // presence (anyone can claim is_host in presence).
    return dirHostPid;
  }, [isHostView, visitorId, dirHostPid]);

  // ---- Together on the table server (PartyKit plan, step 5) ----
  // Every phone in a room checks in with the table server while in the lobby,
  // so a server game can start with nobody left to catch up. The HOST decides
  // whether this table plays on the server; everyone else follows the host.
  const table = useTableServer({
    enabled: !!activeRoom && !!security && security.roomId === activeRoom.id,
    roomCode: activeRoom?.room_code ?? null,
    roomId: activeRoom?.id ?? null,
    pid: visitorId,
    visitorId: browserId,
    playerKey: sessionKey,
  });
  const [hostPicksServer, setHostPicksServer] = useState(false);
  useEffect(() => {
    if (!isHostView) return;
    let live = true;
    void hostUsesTableServer().then((yes) => { if (live) setHostPicksServer(yes); });
    return () => { live = false; };
  }, [isHostView]);
  // Set when the host starts (or tells us it started) a server game. The
  // server's own lobby also says so, which covers a phone that reloads.
  const [serverGame, setServerGame] = useState(false);
  // A server start that failed at this table: "Try again" plays on the host's
  // phone instead, so a table can never be stuck on Starting game.
  const serverStartFailedRef = useRef(false);
  useEffect(() => { setServerGame(false); serverStartFailedRef.current = false; }, [activeRoomId]);
  const onServer = !!activeRoom && (serverGame || table.started);
  useEffect(() => {
    setTimingTableMode(onServer);
    return () => setTimingTableMode(false);
  }, [onServer]);

  // Heartbeat: EVERY client (host + joiner) sends. The host also monitors
  // inbound heartbeats to detect crashed/slept peers that presence never
  // reports as gone. Merged into disconnectedSeats below via UNION with the
  // presence-derived set — either signal is sufficient.
  useHeartbeatSender(channel, visitorId, !!activeRoom);
  const watchedVisitorIds = useMemo(
    () => (frozenSeats ? frozenSeats.map((e) => e.pid) : []),
    [frozenSeats],
  );
  const {
    staleVisitors: heartbeatStaleVisitors,
    awayVisitors: heartbeatAwayVisitors,
    awaySkipVisitors: heartbeatAwaySkipVisitors,
    endGameVisitors: heartbeatEndGameVisitors,
    lastSeenSpreadMs,
  } = useHeartbeatMonitor({
    channel,
    onBroadcast,
    enabled: isHostView && frozenSeats !== null,
    watchedVisitorIds,
    hostVisitorId: visitorId,
  });

  // Server-verified rejoin. A reloaded tab arrives with a new player key; the
  // server rebinds that browser's own seat to the new key (join_room_session)
  // and the host adopts it only from the server's answer. Display names never
  // authorize a seat.
  const refreshSeatKeys = useCallback(async () => {
    if (!isHostView || !frozenSeats || !gameId || !security) return;
    await security.directory.refresh(true);
    const rows = security.directory.seatPids();
    if (rows.length === 0) return;
    setFrozenSeats((prev) => {
      if (!prev) return prev;
      let changed = false;
      const next = prev.map((e) => {
        const row = rows.find((r) => r.seat === e.seat);
        if (row?.pid && row.pid !== e.pid) {
          changed = true;
          return { ...e, pid: row.pid };
        }
        return e;
      });
      return changed ? next : prev;
    });
  }, [isHostView, frozenSeats, gameId, security]);
  const unknownPresentKeys = useMemo(() => {
    if (!frozenSeats) return "";
    const known = new Set(frozenSeats.map((e) => e.pid));
    return participants.filter((p) => !p.is_host && !known.has(p.pid)).map((p) => p.pid).sort().join(",");
  }, [participants, frozenSeats]);
  useEffect(() => {
    if (!unknownPresentKeys) return;
    void refreshSeatKeys();
    const t = setTimeout(() => void refreshSeatKeys(), 1500);
    return () => clearTimeout(t);
  }, [unknownPresentKeys, refreshSeatKeys]);
  useEffect(() => {
    if (!isHostView) return;
    return onBroadcast((msg) => {
      if ((msg.payload as { kind?: string } | null)?.kind === "seat_rekey") void refreshSeatKeys();
    });
  }, [isHostView, onBroadcast, refreshSeatKeys]);
  // A joiner nudges the host once its session is registered (no ids sent).
  useEffect(() => {
    if (isHostView || !channel) return;
    try { channel.send({ type: "broadcast", event: "msg", payload: { kind: "seat_rekey" } }); } catch { /* non-fatal */ }
  }, [isHostView, channel]);

  // Compute disconnected seats: union of
  //   (a) seats whose pid is no longer in the presence roster, and
  //   (b) seats whose heartbeat has gone stale past its applicable threshold,
  //       and
  //   (c) seats that have been reporting hidden for longer than the AWAY
  //       skip dwell (AWAY_SKIP_MS). The AWAY chip appears immediately on
  //       the first hidden heartbeat (see awaySeats below), but the reducer
  //       only sees a seat as skippable AFTER the dwell — this keeps a
  //       momentary tab switch from silently forfeiting a turn while still
  //       skipping a genuinely backgrounded player on the same 15s budget
  //       as a silent seat.
  // All three signals feed SET_DISCONNECTED, which uses REPLACE semantics —
  // resuming heartbeats or presence rejoin automatically un-marks a seat.
  // The stricter end-game set below is unchanged and still excludes AWAY.
  // Presence absence alone no longer counts: it only starts the grace period,
  // and heartbeat age decides when a seat is actually skippable.
  const disconnectedSeats = useMemo(() => {
    if (!frozenSeats) return [] as number[];
    return skippableSeats(frozenSeats, heartbeatStaleVisitors, heartbeatAwaySkipVisitors);
  }, [frozenSeats, heartbeatStaleVisitors, heartbeatAwaySkipVisitors]);

  const awaySeats = useMemo(() => {
    if (!frozenSeats) return [] as number[];
    const away = new Set(heartbeatAwayVisitors);
    return frozenSeats
      .filter((e) => away.has(e.pid))
      .map((e) => e.seat);
  }, [frozenSeats, heartbeatAwayVisitors]);

  // Diagnostic-only seat-number mirrors of the visitor-id sets the heartbeat
  // hook returns. Passed to the debug overlay so testers can see the
  // breakdown between presence-only absence, stale heartbeat, and away-skip
  // dwell before comparing with reducer.disconnected.
  const heartbeatStaleSeats = useMemo(() => {
    if (!frozenSeats) return [] as number[];
    const stale = new Set(heartbeatStaleVisitors);
    return frozenSeats.filter((e) => stale.has(e.pid)).map((e) => e.seat);
  }, [frozenSeats, heartbeatStaleVisitors]);

  const awaySkipSeats = useMemo(() => {
    if (!frozenSeats) return [] as number[];
    const away = new Set(heartbeatAwaySkipVisitors);
    return frozenSeats.filter((e) => away.has(e.pid)).map((e) => e.seat);
  }, [frozenSeats, heartbeatAwaySkipVisitors]);


  // Stricter set for the IRREVERSIBLE end-game guard. A seat is in here only
  // when we've heard NOTHING (visible or hidden) from it for the long window.
  // Presence-absent alone is NOT sufficient — presence has been observed to
  // hold ghost keys for over a minute, so relying on it to trigger a game
  // end would reproduce the very false-positive this fix exists to prevent.
  const endGameDisconnectedSeats = useMemo(() => {
    if (!frozenSeats) return [] as number[];
    const dead = new Set(heartbeatEndGameVisitors);
    return frozenSeats.filter((e) => dead.has(e.pid)).map((e) => e.seat);
  }, [frozenSeats, heartbeatEndGameVisitors]);

  // Host: game controller.
  const gameEnabled = isHostView && frozenSeats !== null;
  const host = useMultiplayerHost({
    channel,
    onBroadcast,
    seatMap: frozenSeats ?? [],
    hostVisitorId: visitorId,
    hostBrowserId: browserId,
    hostSessionKey: sessionKey,
    enabled: gameEnabled,
    gameId,
    gridSize: FIXED_GRID,
    roomId: activeRoom?.id ?? "",
    disconnectedSeats,
    awaySeats,
    endGameDisconnectedSeats,
    presenceStatus,
    lastSeenSpreadMs,
  });
  const hostEvents = useTransientEvents(channel, onBroadcast, gameEnabled);

  // Track claimWindow on the host in parallel to what useMultiplayerHost
  // broadcasts, so the local toPublicState render matches the wire payload.
  const hiddenNameInputRef = useRef<HTMLInputElement | null>(null);
  const hostClaimWindowRef = useRef(0);
  const hostPrevClaimByRef = useRef<number | null>(null);
  const hostPrevRoundRef = useRef<number>(host.state.roundNum);
  const hostPrevGameIdRef = useRef<string>(gameId);
  if (hostPrevGameIdRef.current !== gameId) {
    hostPrevGameIdRef.current = gameId;
    hostClaimWindowRef.current = 0;
    hostPrevRoundRef.current = host.state.roundNum;
    hostPrevClaimByRef.current = null;
  }
  if (host.state.roundNum !== hostPrevRoundRef.current) {
    hostPrevRoundRef.current = host.state.roundNum;
    hostClaimWindowRef.current += 1;
  }
  if (hostPrevClaimByRef.current !== null && host.state.claimBy === null) {
    hostClaimWindowRef.current += 1;
  }
  hostPrevClaimByRef.current = host.state.claimBy;

  // Joiner: pure receiver.
  const joinerEnabled = view.kind === "joiner" && !!channel && !onServer;
  const joiner = useMultiplayerJoiner({
    channel,
    onBroadcast,
    mySeat: null, // resolved from seatMap after first state msg
    visitorId,
    enabled: joinerEnabled,
    connectEpoch,
  });

  const joinerPublicState = joiner.publicState;

  const [howToChooser, setHowToChooser] = useState(false);
  const [dailyHowTo, setDailyHowTo] = useState(false);

  // ---- Classic music -----------------------------------------------------
  // The Classic theme plays on the entry screens and on the result screen.
  // Live play is effects-only, so while a game view is mounted that view owns
  // the music (it silences the theme and brings it back at game over). The How
  // to Play demo owns the music while it is open; this effect re-runs on close.
  const gameOnScreen =
    (umbrella && view.kind === "solo") ||
    (onServer && !!table.state) ||
    (isHostView && frozenSeats !== null && !!activeRoom) ||
    (view.kind === "joiner" && !!joinerPublicState && !!activeRoom);
  useEffect(() => {
    if (howTo || dailyHowTo) return; // the demo owns music while it is open
    if (gameOnScreen) return; // the game view owns music while it is mounted
    // Back from a game: crossfade from the results (or play) music.
    startTheme(CLASSIC_THEME_FILE, { fadeInMs: 600, fadeOutMs: 600 });
  }, [howTo, dailyHowTo, gameOnScreen]);
  // Route change or window close: nothing on the next screen wants this loop.
  useEffect(() => () => { if (umbrella) leaveThemeZone(); else stopTheme(); }, [umbrella]);


  const joinerSeat = useMemo(() => {
    if (!joinerPublicState) return null;
    const me = joinerPublicState.seatMap.find((e) => e.pid === visitorId);
    return me?.seat ?? null;
  }, [joinerPublicState, visitorId]);

  // Watch for host departure once a game is in progress. A host missing from
  // presence is only "waiting" — the game ends only when the host's heartbeat
  // goes stale by the existing thresholds.
  const watchHost = view.kind === "joiner" && !!joinerPublicState && !!hostVisitorId;
  const hostWatchIds = useMemo(() => (hostVisitorId ? [hostVisitorId] : []), [hostVisitorId]);
  const { staleVisitors: hostStaleKeys } = useHeartbeatMonitor({
    channel,
    onBroadcast,
    enabled: watchHost,
    watchedVisitorIds: hostWatchIds,
    hostVisitorId: visitorId, // the monitor skips its own key; here that's us
  });
  const hostState = hostLiveness({
    hostKey: hostVisitorId,
    presentKeys: participants.map((p) => p.pid),
    staleKeys: hostStaleKeys,
  });
  const waitingForHost = view.kind === "joiner" && !!joinerPublicState && hostState !== "here";
  useEffect(() => {
    if (view.kind !== "joiner" || !joinerPublicState) return;
    if (hostState === "gone") setView({ kind: "host-left" });
  }, [view.kind, joinerPublicState, hostState]);

  // Fire game_completed once when host reaches GAME_OVER normally (not on
  // host departure).
  const completedFiredRef = useRef(false);
  useEffect(() => {
    if (!gameEnabled) return;
    if (host.state.phase !== "GAME_OVER") return;
    if (completedFiredRef.current) return;
    completedFiredRef.current = true;
    const top = Math.max(...host.state.scores);
    const winners = host.state.scores
      .map((v, i) => (v === top ? i : -1))
      .filter((i) => i !== -1);
    trackEvent("game_completed", {
      roomCode: activeRoom?.room_code,
      metadata: {
        round_count: host.state.roundNum,
        winner_seat: winners.length === 1 ? winners[0] : null,
      },
    });
  }, [gameEnabled, host.state.phase, host.state.scores, host.state.roundNum, activeRoom]);

  // Record the completed multiplayer game — host only, once per game id.
  // Joiners pass through here with `enabled: false` and never write.
  const classicSnapshot = useMemo(
    () => ({
      phase: host.state.phase as string,
      settleKind: host.state.settleKind,
      scores: host.state.scores,
      names: (frozenSeats ?? []).length
        ? (frozenSeats ?? []).map((e) => e.display_name)
        : host.state.names,
      roundNum: host.state.roundNum,
      gameId,
      messageType: host.state.messageType,
    }),
    [
      host.state.phase,
      host.state.settleKind,
      host.state.scores,
      host.state.names,
      host.state.roundNum,
      host.state.messageType,
      frozenSeats,
      gameId,
    ],
  );
  useClassicResultRecorder({
    snapshot: classicSnapshot,
    isSolo: false,
    enabled: gameEnabled,
    visitorId: browserId,
    roomId: activeRoom?.id ?? null,
    playerKey: sessionKey,
  });



  // A reload of a table this tab was already at goes straight back in;
  // a fresh invite link still shows the name prompt first.
  const autoRejoinRef = useRef(false);
  useEffect(() => {
    if (!initialRoomCode) return;
    const normalized = initialRoomCode.toUpperCase();
    // Prefill the code so the player can see which table they are joining
    // before committing to it.
    setCodeInput(sanitizeCodeInput(normalized));
    let remembered: string | null = null;
    try { remembered = sessionStorage.getItem(ACTIVE_TABLE_KEY); } catch { /* ignore */ }
    if (remembered === normalized && getDisplayName().trim() && !autoRejoinRef.current) {
      autoRejoinRef.current = true;
      void enterRoom({ kind: "join-code", code: normalized });
      return;
    }
    setView({ kind: "name-prompt", intent: "peeps", via: "link" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRoomCode]);

  const enterRoom = useCallback(
    async (action: PendingAction) => {
      setBusy(true);
      try {
        if (action.kind === "create") {
          const room = await createRoom(browserId);
          if (umbrellaOn()) rememberHostedTable(room.room_code);
          trackEvent("room_created", { roomCode: room.room_code });
          setView({ kind: "host", room });
          rememberTable(room.room_code);
          return;
        }
        const code = action.code;
        const room = await findRoomByCode(code, browserId);
        if (!room) {
          setView({
            kind: "idle",
            error:
              action.kind === "join-link"
                ? `Table "${code}" doesn't exist or has ended.`
                : `Table "${code}" doesn't exist.`,
          });
          if (action.kind === "join-link") {
            trackEvent("invite_link_clicked", { roomCode: code, metadata: { room_found: false } });
          }
          return;
        }
        if (action.kind === "join-link") {
          trackEvent("invite_link_clicked", { roomCode: code, metadata: { room_found: true } });
        }
        rememberTable(room.room_code);
        if (room.is_host) {
          setView({ kind: "host", room });
        } else {
          setView({ kind: "joiner", room });
          trackEvent("room_joined", {
            roomCode: room.room_code,
            metadata: { via: action.kind === "join-link" ? "link" : "code" },
          });
        }
      } catch (e) {
        console.error("[multiplayer] enterRoom failed", e);
        if (action.kind === "join-link") {
          trackEvent("invite_link_clicked", { roomCode: action.code, metadata: { room_found: false, error: true } });
        }
        setView({ kind: "idle", error: "Couldn't reach the table. Check your connection and try again." });
      } finally {
        setBusy(false);
      }
    },
    [browserId],
  );

  const startRoomFlow = useCallback(() => {
    setNameInput(getDisplayName());
    setNameTouched(false);
    setView({ kind: "name-prompt", intent: "peeps" });
  }, []);

  useEffect(() => {
    // Umbrella Part 1: prefilling from the signed-in account's name is part
    // of the launch; until then the name box uses the device name only.
    if (!umbrellaOn()) return;
    let live = true;
    void resolveDisplayName().then((name) => {
      if (!live || !name) return;
      setNameInput(name);
    });
    return () => { live = false; };
  }, []);

  const startSoloFlow = useCallback(() => {
    unlockAudio();
    if (umbrellaOn()) {
      setView({ kind: "solo" });
      return;
    }
    setNameInput(getDisplayName());
    setNameTouched(false);
    setView({ kind: "name-prompt", intent: "solo" });
  }, []);

  /** First play click of the browser opens the gate; the action runs after. */
  const gateOr = useCallback((run: () => void) => {
    if (hasSeenClassicDemo()) {
      run();
      return;
    }
    setHowTo({ mode: "gate", then: run });
  }, []);

  const handleStartRoom = useCallback(() => {
    if (busy) return;
    gateOr(() => umbrellaOn() ? setView({ kind: "peeps-chooser" }) : startRoomFlow());
  }, [busy, gateOr, startRoomFlow]);

  const handlePlaySolo = useCallback(() => {
    if (busy) return;
    gateOr(startSoloFlow);
  }, [busy, gateOr, startSoloFlow]);

  const openHowToReference = useCallback(() => {
    if (umbrellaOn()) setHowToChooser(true);
    else setHowTo({ mode: "reference" });
  }, []);

  const howToChooserOverlay = howToChooser ? (
    <HowToChooser
      onClose={() => setHowToChooser(false)}
      onDaily={() => { setHowToChooser(false); setDailyHowTo(true); }}
      onClassic={() => { setHowToChooser(false); setHowTo({ mode: "reference" }); }}
    />
  ) : dailyHowTo ? (
    <DailyHowToSteps
      mode="reference"
      mobile={mobile}
      onStart={() => setDailyHowTo(false)}
      onClose={() => setDailyHowTo(false)}
    />
  ) : null;

  const howToOverlay = howTo ? (
    <ClassicDemo
      mode={howTo.mode}
      onStart={() => {
        const run = howTo.then;
        setHowTo(null);
        run?.();
      }}
      onClose={() => setHowTo(null)}
      onPlaySolo={() => {
        setHowTo(null);
        startSoloFlow();
      }}
      onPlayPeeps={() => {
        setHowTo(null);
        startRoomFlow();
      }}
    />
  ) : null;


  const handleConfirmName = useCallback(() => {
    if (view.kind !== "name-prompt" || busy) return;
    unlockAudio();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setView({ ...view, error: "Enter a name so others can see who you are." });
      return;
    }
    const checked = validateDisplayName(trimmed);
    if (!checked.ok) {
      setView({ ...view, error: DISPLAY_NAME_ERROR });
      return;
    }
    const stored = setDisplayName(checked.name);
    setNameInput(stored);
    if (view.intent === "solo") {
      setView({ kind: "solo" });
      return;
    }
    // Peeps path: a code joins that table, an empty field starts a new one.
    // Umbrella "Join a table" is join-only — an empty code is a mistake, not
    // an invitation to host, so it errors instead of silently creating.
    const code = codeInput.toUpperCase();
    if (umbrella && view.action === "join" && code.length === 0) {
      setView({ ...view, error: "Enter a table code to join." });
      return;
    }
    if (view.action === "create" || code.length === 0) {
      void enterRoom({ kind: "create" });
      return;
    }
    if (!isValidRoomCode(code)) {
      setView({ ...view, error: "That doesn't look like a valid table code." });
      return;
    }
    void enterRoom(view.via === "link" ? { kind: "join-link", code } : { kind: "join-code", code });
  }, [view, nameInput, codeInput, busy, umbrella, enterRoom]);

  // Capacity guard — fixed to `>=` per spec so the "full" state matches
  // rather than admitting a 7th before flipping. (See: prompt 8.1.)
  useEffect(() => {
    if (!activeRoom) return;
    if (view.kind !== "joiner") return;
    if (canonicalParticipants.length >= ROOM_CAPACITY + 1) {
      setView({ kind: "full", code: activeRoom.room_code });
    }
  }, [canonicalParticipants.length, activeRoom, view]);

  const handleStartGame = useCallback(async () => {
    if (!isHostView || canonicalParticipants.length < 2) return;
    if (starting && !startFailed) return;
    unlockAudio();
    const seatMap: SeatMapEntry[] = canonicalParticipants.slice(0, ROOM_CAPACITY).map((p, i) => ({
      seat: i,
      pid: p.pid,
      display_name: p.display_name,
    }));
    setStarting(true);
    setStartFailed(false);
    // A server table: the server registers the seats, deals and saves the
    // result. This phone only asks it to start with the frozen lobby.
    if (hostPicksServer && table.status === "connected" && !serverStartFailedRef.current) {
      try {
        channel?.send({ type: "broadcast", event: "msg", payload: { kind: "game_starting", server: true } });
      } catch {
        /* non-fatal: joiners also learn it from the server */
      }
      setServerGame(true);
      completedFiredRef.current = false;
      if (!table.start(seatMap)) setStartFailed(true);
      trackEvent("game_started", {
        roomCode: activeRoom?.room_code,
        metadata: { player_count: seatMap.length, grid_size: FIXED_GRID, table_server: true },
      });
      return;
    }
    // Host-phone game (also the fallback after a failed server start).
    setServerGame(false);
    const newGameId = crypto.randomUUID();
    // Persist the frozen seat map BEFORE the game exists: the claim arbiter
    // refuses every claim from a seat it has not registered, so a game that
    // starts ahead of this would have nobody able to WHOOP.
    if (!activeRoom?.id) { setStarting(false); return; }
    const roomId = activeRoom.id;
    const ok = await registerSeatsWithRetry(() =>
      getSupabase().then((sb) => sb.rpc("register_room_seats_by_pid", {
        p_room_id: roomId,
        p_game_id: newGameId,
        p_host_visitor_id: browserId,
        p_seats: seatMap.map((e) => ({ seat: e.seat, pid: e.pid })),
      })),
    );
    // Load the new game's seat keys before any intent can arrive.
    if (ok) await security?.directory.refresh(true);
    if (!ok) {
      setStartFailed(true);
      return;
    }
    // Notify joiners so they can show a loading state immediately.
    try {
      channel?.send({ type: "broadcast", event: "msg", payload: { kind: "game_starting" } });
    } catch {
      /* non-fatal */
    }
    setGameId(newGameId);
    setFrozenSeats(seatMap);
    completedFiredRef.current = false;
    // The reducer lives for the lifetime of this component, so after a first
    // game it is still sitting in GAME_OVER with the old scores. The re-INIT
    // on seat-count change does NOT fire when the same people play again, so
    // a fresh start must reset exactly like the rematch path does — otherwise
    // the new game opens on the previous game's results screen.
    host.dispatch({
      type: "INIT",
      slotCount: host.state.slotCount,
      seatCount: seatMap.length,
      names: seatMap.map((e) => e.display_name),
    });
    trackEvent("game_started", {
      roomCode: activeRoom?.room_code,
      metadata: { player_count: seatMap.length, grid_size: FIXED_GRID },
    });
  }, [isHostView, canonicalParticipants, activeRoom, starting, startFailed, channel, browserId, host.dispatch, host.state.slotCount, security, hostPicksServer, table.status, table.start]);

  // Server table: a refused start, any server error while starting, or no
  // game within 8 s offers "Try again", which then plays on the host's phone.
  useEffect(() => {
    if (!isHostView || !serverGame || !starting || startFailed || table.state) return;
    const fail = () => {
      serverStartFailedRef.current = true;
      setStartFailed(true);
    };
    if (table.lastError) {
      console.warn("[table-server] start failed", table.lastError);
      fail();
      return;
    }
    const t = window.setTimeout(() => {
      console.warn("[table-server] start timed out");
      fail();
    }, 8000);
    return () => window.clearTimeout(t);
  }, [isHostView, serverGame, starting, startFailed, table.state, table.lastError]);
  // The first server state ends "Starting…".
  useEffect(() => {
    if (onServer && table.state) setStarting(false);
  }, [onServer, table.state]);
  // game_completed, once per server game, from the host's phone.
  const serverCompletedRef = useRef<string>("");
  useEffect(() => {
    const st = table.state;
    if (!isHostView || !onServer || !st || st.phase !== "GAME_OVER") return;
    if (serverCompletedRef.current === st.gameId) return;
    serverCompletedRef.current = st.gameId;
    const top = Math.max(...st.scores);
    const winners = st.scores.map((v, i) => (v === top ? i : -1)).filter((i) => i !== -1);
    trackEvent("game_completed", {
      roomCode: activeRoom?.room_code,
      metadata: { round_count: st.roundNum, winner_seat: winners.length === 1 ? winners[0] : null, table_server: true },
    });
  }, [isHostView, onServer, table.state, activeRoom]);


  // Joiner: listen for the host's game_starting notice.
  useEffect(() => {
    if (view.kind !== "joiner") return;
    const unsub = onBroadcast(({ payload }) => {
      if (!payload || typeof payload !== "object") return;
      if ((payload as { kind?: string }).kind === "game_starting") {
        setStarting(true);
        // The host's choice decides the table, either way.
        setServerGame((payload as { server?: boolean }).server === true);
        // Drop the finished game's payload so the joiner can never render the
        // previous results screen while waiting for the first new broadcast.
        joiner.reset();
      }
    });
    return unsub;
  }, [view.kind, onBroadcast, joiner.reset]);


  const shareUrl = (code: string) =>
    // /classic.html?r=CODE, not /classic?r=CODE: the host answers extensionless
    // navigations with the Daily shell (SPA fallback), so only the .html
    // document carries the Classic link-preview tags for scrapers. The route
    // table renders the same page for both paths.
    typeof window !== "undefined"
      ? `${window.location.origin}/classic.html?r=${code}`
      : `/classic.html?r=${code}`;

  const flashShare = useCallback(() => {
    setShareFlash(true);
    if (shareFlashTimerRef.current) window.clearTimeout(shareFlashTimerRef.current);
    shareFlashTimerRef.current = window.setTimeout(() => setShareFlash(false), 1200);
  }, []);

  const flashCode = useCallback(() => {
    setCodeFlash(true);
    if (codeFlashTimerRef.current) window.clearTimeout(codeFlashTimerRef.current);
    codeFlashTimerRef.current = window.setTimeout(() => setCodeFlash(false), 1200);
  }, []);

  const copyText = useCallback(async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      throw new Error("no clipboard");
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        return true;
      } catch {
        return false;
      }
    }
  }, []);

  const handleShare = useCallback(async (code: string) => {
    const url = shareUrl(code);
    const shareData = {
      title: "Whoop! Whoop!",
      text: `Join my Whoop! Whoop! table — code ${code}`,
      url,
    };
    // Feature-detect Web Share API.
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        // User cancelled: don't fall back or toast.
        const name = (err as { name?: string })?.name;
        if (name === "AbortError") return;
        // Other error (e.g. share failed) — fall through to clipboard.
      }
    }
    const ok = await copyText(url);
    if (ok) {
      toast.success("Link copied");
      flashShare();
    } else {
      toast.error("Share failed — select the link manually.");
    }
  }, [copyText, flashShare]);

  const handleCopyCode = useCallback(async (code: string) => {
    const ok = await copyText(code);
    if (ok) {
      flashCode();
    } else {
      toast.error("Copy failed");
    }
  }, [copyText, flashCode]);

  useEffect(() => () => {
    if (shareFlashTimerRef.current) window.clearTimeout(shareFlashTimerRef.current);
    if (codeFlashTimerRef.current) window.clearTimeout(codeFlashTimerRef.current);
  }, []);

  const leaveToIdle = useCallback(() => {
    rememberTable(null);
    setStartFailed(false);
    setCodeInput("");
    setFrozenSeats(null);
    
    setGameId("");
    setStarting(false);
    setShowLeaveConfirm(false);
    setView({ kind: "idle" });
    // Launched site: the lobby lives at Home, so leaving a game opened on
    // /classic (e.g. Solo from Daily results) returns there, not the Classic entry.
    if (umbrella && !home) navigate("/", { replace: true });
  }, [umbrella, home, navigate]);


  // ---- Entry-screen chrome: the Daily's ready screen, copied ------------
  // Single centred 402px column on the themed ground, brand pattern strip top
  // and bottom (both from DailyFrame), the Classic lockup, one hero line, and
  // the Daily's chip cluster. No header, no stroked containers.
  const vh = useViewportHeight();
  const t = compressionFactor(vh);
  const entryMobile = mobile || (umbrella && home);
  const colGap = lerpCompress(t, 12, 36);
  const framePad = lerpCompress(t, 12, 24);
  const railGap = lerpCompress(t, 10, 24);
  const lockupMax = lerpCompress(t, 120, 251);
  // Shared load gate: Friend via document.fonts.ready, plus the Classic lockup
  // stills and the pattern strip decoded — capped so a slow link costs a beat
  // of cream ground, not a blank screen.
  const entryAssets = useMemo(
    () => entryAssetsFor(umbrella && home ? "plain" : "classic", theme === "night"),
    [umbrella, home, theme],
  );
  const entryReady = useEntryReady(entryAssets);
  // Fetch the game board and How to Play once Home has painted.
  useEffect(
    () =>
      afterFirstContent(() => {
        for (const load of [loadGameView, loadClassicDemo, loadDailyHowTo]) void load().catch(() => undefined);
      }),
    [],
  );

  // Lobby / solo-setup: the same compression rhythm applied to the stacked
  // sections so the whole screen still fits at 390x520 with no scrolling.
  const sectionGap = lerpCompress(t, 10, SPACE[8]);
  const innerGap = lerpCompress(t, 6, SPACE[4]);
  const tileH = lerpCompress(t, 52, 80);

  const inputStyle: React.CSSProperties = {
    ...textStyle("control", mobile),
    padding: `${SPACE[4]}px ${SPACE[5]}px`,
    border: BORDER.heavy,
    borderRadius: RADIUS.md,
    background: COLORS.surface,
    color: COLORS.ink,
    flex: 1,
    minWidth: 0,
    outline: "none",
  };

  /** Section title on an entry screen. */
  const titleStyle: React.CSSProperties = {
    ...textStyle("title", mobile),
    textAlign: "center",
    color: COLORS.ink,
  };

  /** Dark utility button (BACK / Cancel) — fixed 100px rail. */
  const railButtonStyle = (disabled = false): React.CSSProperties => ({
    ...buttonStyle("ink", "lg", { mobile, disabled }),
    flex: "0 0 100px",
    width: 100,
    height: "100%",
    padding: 0,
  });

  /** Big italic CTA. */
  const playButtonStyle = (disabled = false): React.CSSProperties => ({
    ...buttonStyle("play", "lg", { mobile, disabled }),
    position: "relative",
    overflow: "hidden",
    flex: "1 1 0",
    minWidth: 0,
    height: "100%",
    padding: 0,
    opacity: 1,
  });

  /** Inline error/alert strip. */
  const alertStyle: React.CSSProperties = {
    ...textStyle("body", mobile),
    alignSelf: "stretch",
    color: COLORS.redText,
    border: `1.5px solid ${COLORS.red}`,
    borderRadius: RADIUS.sm,
    padding: `${SPACE[4]}px ${SPACE[6]}px`,
    background: COLORS.surface,
  };

  // Same chip base the Daily ready screen uses, same class for hover/focus.
  const chipButtonBase: React.CSSProperties = {
    ...textStyle("chip", entryMobile),
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    boxSizing: "border-box",
    minHeight: 36,
    padding: "8px 16px",
    border: "none",
    borderRadius: RADIUS.sm,
  };

  const chipRow = (
    <div style={{ display: "inline-flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: SPACE[3] }}>
      <button
        type="button"
        className="ww-press daily-btn-howto"
        onClick={openHowToReference}
        style={chipButtonBase}
      >
        <HelpCircle size={16} aria-hidden="true" />
        How to Play
      </button>
      {showSubscribeChip ? (
        <SubscribeChip style={chipButtonBase} onSubscribed={(email) => markSubscriberLocal(email)} />
      ) : null}
      {/* Umbrella-gated: this chip must not appear before launch. */}
      {umbrella && account ? (
        <button
          type="button"
          className="ww-press daily-btn-howto"
          onClick={() => navigate("/you")}
          style={chipButtonBase}
        >
          <BarChart3 size={16} aria-hidden="true" />
          Your Stats
        </button>
      ) : null}
      <button
        type="button"
        className="ww-press daily-btn-howto"
        onClick={() => setShowSettings(true)}
        aria-label="Settings"
        title="Settings"
        style={chipButtonBase}
      >
        <SettingsIcon size={16} aria-hidden="true" />
      </button>
    </div>
  );

  // Only the first lobby screen (the play-style chooser) gets the Classic
  // lockup and the How to Play / Settings chips — every later screen drops
  // both so they live in exactly one place.
  const entryFrame = (opts: {
    headline?: React.ReactNode;
    logo?: boolean;
    chips?: boolean;
    /** Staggered entry reveal (the Daily's treatment), gated on assets/fonts. */
    reveal?: boolean;
    fade?: React.CSSProperties;
    /** Umbrella ON, off Home: the shared top-left Home control. */
    homeControl?: boolean;
    children: React.ReactNode;
  }) => {
    // Without `reveal` the element renders bare, exactly as before.
    const step = (index: number, node: React.ReactNode, style?: React.CSSProperties) =>
      opts.reveal ? (
        <EntryReveal index={index} ready={entryReady} style={{ width: "100%", ...style }}>
          {node}
        </EntryReveal>
      ) : (
        node
      );

    return (
    <>
      {umbrella && !home && opts.homeControl !== false ? <HomeControl /> : null}
      {umbrella && home && view.kind === "idle" && launchNoteOpen ? <LaunchAnnouncement onClose={() => setLaunchNoteOpen(false)} /> : null}
      <DailyFrame gap={colGap} pad={framePad} padX={GAME_SIDE_PAD} contentMaxWidth={GAME_COLUMN_MAX_W} railGap={railGap} fill noRails={umbrella && home && isMobile} topControl={umbrella && !home && opts.homeControl !== false}>
        <FitColumn>
        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: colGap,
            ...opts.fade,
          }}
        >
          {opts.logo &&
            step(
              0,
              SPOOK_AT_LOAD ? (
                <img
                  src={theme === "night" ? spookNightLogo : spookLightLogo}
                  alt="Spook Spook!"
                  style={{
                    width: "100%",
                    maxWidth: lockupMax,
                    height: "auto",
                    // The Spook artboard is taller: cap it at the classic slot.
                    maxHeight: lockupMax * (umbrella && home ? 131.24 / 166.15 : 211 / 251),
                    objectFit: "contain",
                  }}
                />
              ) : <DailyLogoLockup variant={umbrella && home ? "plain" : "classic"} style={{ maxWidth: lockupMax }} />,
              { display: "flex", justifyContent: "center" },
            )}
          {opts.logo && umbrella && home &&
            step(
              0,
              <a
                href="/about"
                data-testid="home-byline"
                className="ww-daily-link"
                style={{
                  // Friend italic: the byline is branded display copy, not UI metadata.
                  ...textStyle("captionItalic", entryMobile),
                  fontFamily: FONT_FAMILY,
                  fontWeight: FONT_WEIGHT.regular,
                  color: COLORS.inkMuted,
                  textDecoration: "none",
                  marginTop: -SPACE[2],
                }}
              >
                {SPOOK_AT_LOAD ? "A haunt by Oleeha & Co." : SNOW_AT_LOAD ? "A gift from Oleeha & Co." : "A game by Oleeha & Co."}
              </a>,
              { display: "flex", justifyContent: "center" },
            )}
          {opts.chips && step(1, chipRow, { display: "flex", justifyContent: "center" })}
          {opts.headline !== undefined &&
            step(
              1,
              <div style={{ ...textStyle("hero", entryMobile), textAlign: "center", color: COLORS.ink }}>
                {opts.headline}
              </div>,
            )}
          {step(2, opts.children)}
        </div>
        </FitColumn>
      </DailyFrame>

      <React.Suspense fallback={null}>
        {howToOverlay}
        {howToChooserOverlay}
      </React.Suspense>
      {showSettings && (
        <SettingsSheet
          product={home && umbrella ? "home" : "classic"}
          dailyHistory={home && umbrella ? {
            streak: homeStreak?.current ?? null,
            email: historyEmail,
            onForget: () => {
              forgetHistoryLocal();
              setHistoryKey((key) => key + 1);
            },
            onRestored: (email) => {
              markSubscriberLocal(email);
              setHistoryKey((key) => key + 1);
            },
          } : undefined}
          onClose={() => setShowSettings(false)}
          onHowTo={() => {
            setShowSettings(false);
            openHowToReference();
          }}
        />
      )}
    </>
    );
  };

  // Rematch: register a fresh server game id for the same frozen seats, so
  // every rematch is its own verified game (results, claim locks, signed
  // channel ordering all follow the new id — the same path "Let's Play!"
  // takes). If registration fails, the rematch still starts on the old id,
  // exactly as before; only its result won't be saved.
  async function startRematch() {
    if (rematchBusyRef.current) return;
    rematchBusyRef.current = true;
    try {
      const seats = frozenSeats;
      const roomId = activeRoom?.id;
      let nextId: string | null = null;
      if (seats && roomId) {
        const candidate = crypto.randomUUID();
        const ok = await registerSeatsWithRetry(() =>
          getSupabase().then((sb) => sb.rpc("register_room_seats_by_pid", {
            p_room_id: roomId,
            p_game_id: candidate,
            p_host_visitor_id: browserId,
            p_seats: seats.map((e) => ({ seat: e.seat, pid: e.pid })),
          })),
        );
        if (ok) {
          await security?.directory.refresh(true);
          nextId = candidate;
        }
      }
      if (nextId) setGameId(nextId);
      completedFiredRef.current = false;
      host.dispatch({
        type: "INIT",
        slotCount: host.state.slotCount,
        seatCount: host.state.seatCount,
        names: host.state.names,
      });
    } finally {
      rematchBusyRef.current = false;
    }
  }




  // ---------- SOLO ----------
  if (view.kind === "solo") {
    return <SoloView onLeave={leaveToIdle} mobile={mobile} />;
  }

  // ---------- GAME IN PROGRESS: TABLE SERVER (host and joiners alike) ----------
  if (onServer && table.state && activeRoom) {
    const st = table.state;
    // Rematches belong to the host; once the host has left the table (or the
    // last rematch went ahead without them), anyone still here can start one.
    // The server applies the same rule.
    const hostSeat = st.seatMap.find((e) => e.pid === hostVisitorId);
    const hostHere = !!hostSeat && !st.disconnectedSeats.includes(hostSeat.seat);
    return (
      <GameShell mobile={mobile}>
      <MultiplayerGameView
        publicState={st}
        mySeat={table.mySeat}
        events={table.events}
        rollCommit={table.rollCommit}
        lastClaimReject={table.lastClaimReject}
        onIntent={(action) => {
          // Debug tools and claim entry never travel: the server owns both.
          table.sendIntent(action);
        }}
        claim={table.claim}
        tableServer
        canRematch={isHostView || !hostHere}
        onLeave={leaveToIdle}
        mobile={mobile}
        roomId={activeRoom.id}
        visitorId={visitorId}
        isHost={isHostView}
        onInvite={() => handleShare(activeRoom.room_code)}
        presenceVisitorIds={participants.map((p) => p.pid)}
        presenceStatus={table.status}
      />
      {st.paused ? <TablePausedNotice state={st} mobile={mobile} /> : null}
      </GameShell>
    );
  }

  // ---------- GAME IN PROGRESS: HOST ----------
  if (isHostView && frozenSeats !== null && activeRoom) {
    const publicState = toPublicState(
      host.state,
      frozenSeats,
      hostClaimWindowRef.current,
      gameId,
      disconnectedSeats,
      awaySeats,
    );
    return (
      <GameShell mobile={mobile}>
      <MultiplayerGameView
        publicState={publicState}
        mySeat={0}
        events={hostEvents}
        rollCommit={host.rollCommit ?? null}
        lastClaimReject={host.lastClaimReject ?? null}
        onIntent={(action) => {
          if (action.type === "REQUEST_ROLL") {
            host.commitAndRoll(0);
            return;
          }
          if (action.type === "PLAYER_ENTER_CLAIM") {
            return;
          }
          // Debug-only controls. Host-local: they never travel the wire.
          // The reducer re-checks ?debug=1, so without the flag these are
          // no-ops even if a button somehow renders.
          if (action.type === "DEBUG_DRAIN_DECK") {
            host.dispatch({ type: "DEBUG_DRAIN_DECK" });
            return;
          }
          if (action.type === "DEBUG_FORCE_END_GAME") {
            host.dispatch({ type: "DEBUG_FORCE_END_GAME" });
            return;
          }
          if (action.type === "NEW_GAME") {
            // Rematch: same seats, same grid size, scores reset to zero.
            void startRematch();
            return;
          }
          if (action.type === "CANCEL_CLAIM") {
            host.dispatch({ type: "CANCEL_CLAIM", by: 0 });
          } else if (action.type === "PLAYER_SELECT_CARD") {
            host.dispatch({ type: "PLAYER_SELECT_CARD", by: 0, idx: action.idx });
          } else if (action.type === "PLAYER_RESOLVE_MATCH") {
            host.dispatch({ type: "PLAYER_RESOLVE_MATCH", by: 0 });
          } else if (action.type === "FLIP_START") {
            host.dispatch({ type: "FLIP_START", by: 0, idx: action.idx, token: action.token });
            setTimeout(() => {
              host.dispatch({ type: "FLIP_COMPLETE", token: action.token });
            }, 2000);
          }
        }}
        onLeave={leaveToIdle}
        mobile={mobile}
        roomId={activeRoom.id}
        visitorId={visitorId}
        browserId={browserId}
        playerKey={sessionKey}
        isHost={true}
        onInvite={() => handleShare(activeRoom.room_code)}
        presenceVisitorIds={participants.map((p) => p.pid)}
        heartbeatStale={heartbeatStaleSeats}
        awaySkip={awaySkipSeats}
        hostDisconnectedSeats={disconnectedSeats}
        presenceStatus={presenceStatus}
      />
      </GameShell>
    );
  }

  // ---------- GAME IN PROGRESS: JOINER ----------
  if (view.kind === "joiner" && joinerPublicState && activeRoom) {
    return (
      <GameShell mobile={mobile}>
      <MultiplayerGameView
        publicState={joinerPublicState}
        mySeat={joinerSeat}
        events={joiner.events}
        rollCommit={joiner.rollCommit ?? null}
        lastClaimReject={joiner.lastClaimReject ?? null}
        onIntent={joiner.sendIntent}
        onLeave={leaveToIdle}
        mobile={mobile}
        roomId={activeRoom.id}
        visitorId={visitorId}
        browserId={browserId}
        playerKey={sessionKey}
        isHost={false}
        onInvite={() => handleShare(activeRoom.room_code)}
        presenceVisitorIds={participants.map((p) => p.pid)}
        presenceStatus={presenceStatus}
      />
      {waitingForHost ? (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: "absolute",
            top: SPACE[8],
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 50,
            padding: `${SPACE[4]}px ${SPACE[8]}px`,
            borderRadius: RADIUS.sm,
            ...panelStyle("panel", 8),
            ...textStyle("control", mobile),
            fontStyle: "italic",
            color: COLORS.ink,
            pointerEvents: "none",
          }}
        >
          Waiting for the host…
        </div>
      ) : null}
      </GameShell>
    );
  }

  if (view.kind === "host-left") {
    return entryFrame({
      headline: "The host left the game.",
      children: (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: SPACE[8] }}>
          <div style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, textAlign: "center" }}>
            Games end when the host leaves. Start your own table to play again.
          </div>
          <AppButton roleStyle="utility" size="md" onClick={leaveToIdle} fullWidth>
            Back to Lobby
          </AppButton>
        </div>
      ),
    });
  }

  if (view.kind === "name-prompt") {
    const NAME_CAP = DISPLAY_NAME_MAX;
    const canContinue = !busy && nameInput.trim().length > 0;
    const showCodeField = view.intent === "peeps" && (!umbrellaOn() || view.action !== "create");

    // Small copy on Classic follows the Daily's rule: Geist for metadata and
    // helper lines, Friend for headlines and controls.
    const smallCopy: React.CSSProperties = {
      ...textStyle("caption", mobile),
    };

    return entryFrame({
      headline: umbrella && view.action === "join" && validateDisplayName(nameInput).ok
        ? "Join a table"
        : "Pick a display name",
      children: (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: SPACE[8] }}>
          {!(umbrella && view.action === "join" && validateDisplayName(nameInput).ok) ? (
            <div style={{ ...smallCopy, color: COLORS.inkMuted, textAlign: "center", whiteSpace: "pre-line" }}>
              {`Your display name is shown during game play.\nUp to ${NAME_CAP} characters.`}
            </div>
          ) : null}

          {view.error && (
            <div role="alert" style={alertStyle}>
              {view.error}
            </div>
          )}

          {/* One plain text input. The six-box row read as decoration and hid
              the caret; a single field with a clear focus ring is honest. */}
          {!(umbrella && view.action === "join" && validateDisplayName(nameInput).ok) ? <input
            ref={hiddenNameInputRef}
            value={nameInput}
            onChange={(e) => setNameInput(sliceDisplayName(e.target.value, NAME_CAP))}
            onKeyDown={(e) => {
              // First keystroke on an untouched prefill replaces the whole
              // value: clear before the character lands so typing "ALPHA"
              // over "BRAVO" yields "ALPHA", not "BRAVOA".
              if (!nameTouched && nameInput.length > 0) {
                if (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete") {
                  setNameTouched(true);
                  setNameInput("");
                  if (e.key === "Backspace" || e.key === "Delete") e.preventDefault();
                }
              }
              if (e.key === "Enter" && canContinue) handleConfirmName();
            }}
            onPaste={(e) => {
              if (!nameTouched) {
                e.preventDefault();
                setNameTouched(true);
                setNameInput(sliceDisplayName(e.clipboardData.getData("text"), NAME_CAP));
              }
            }}
            onFocus={() => setNameFocused(true)}
            onBlur={() => setNameFocused(false)}
            maxLength={NAME_CAP * 4}
            autoFocus
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="YOU"
            aria-label="Display name"
            style={{
              ...inputStyle,
              alignSelf: "stretch",
              flex: "none",
              width: "100%",
              boxSizing: "border-box",
              minHeight: CONTROL_H.lg,
              textAlign: "center",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              caretColor: COLORS.blue,
              border: nameFocused ? `3px solid ${COLORS.blue}` : BORDER.heavy,
              boxShadow: nameFocused ? `0 0 0 3px rgba(0,114,178,0.18)` : "none",
              transition: `box-shadow ${MOTION.fast}, border-color ${MOTION.fast}`,
            }}
          /> : null}

          {/* Table code — peeps path only. Empty starts a new table; a code
              joins an existing one. Arriving via /play/:roomCode prefills it.
              Brand orange marks it as the "join someone else" lane. */}
          {showCodeField && (
            <div
              style={{
                alignSelf: "stretch",
                display: "flex",
                flexDirection: "column",
                gap: SPACE[4],
                background: COLORS.orange,
                border: `2px solid ${RAW.warmBlack}`,
                borderRadius: RADIUS.md,
                padding: SPACE[6],
                boxSizing: "border-box",
              }}
            >
              <label
                htmlFor="table-code"
                style={{ ...smallCopy, color: RAW.warmBlack, textAlign: "center", whiteSpace: "pre-line" }}
              >
                {umbrella && view.action === "join"
                  ? "Enter the table code your friend shared."
                  : "Already have a table code?\nLeave it blank to start your own."}
              </label>
              <input
                id="table-code"
                value={codeInput}
                onChange={(e) => setCodeInput(sanitizeCodeInput(e.target.value))}
                placeholder="ABC123"
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={ROOM_CODE_LENGTH}
                aria-label="Table code"
                style={{
                  ...inputStyle,
                  alignSelf: "stretch",
                  flex: "none",
                  width: "100%",
                  boxSizing: "border-box",
                  minHeight: TOUCH_MIN,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  textAlign: "center",
                  color: COLORS.orange,
                  caretColor: COLORS.orange,
                  border: `2px solid ${RAW.warmBlack}`,
                }}
              />
            </div>
          )}

          {/* Button row */}
          <div style={{ alignSelf: "stretch", display: "flex", gap: SPACE[5], height: 72 }}>
            <button
              type="button"
              onClick={leaveToIdle}
              disabled={busy}
              style={{ ...railButtonStyle(busy), opacity: 1 }}
            >
              <AutoFitText minScale={0.6}>Back</AutoFitText>
            </button>
            <button
              type="button"
              onClick={handleConfirmName}
              disabled={!canContinue}
              className={canContinue ? "ww-press" : undefined}
              style={playButtonStyle(!canContinue)}
            >
              <AutoFitText minScale={0.55}>
                 {busy ? "Connecting…" : showCodeField ? "Join Table" : "Let's Play!"}
              </AutoFitText>
            </button>
          </div>
        </div>
      ),
    });
  }

  if (view.kind === "full") {
    return entryFrame({
      headline: `Table "${view.code}" is full.`,
      children: (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: SPACE[8] }}>
          <div style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, textAlign: "center" }}>
            Tables hold up to {ROOM_CAPACITY} players.
          </div>
          <AppButton roleStyle="utility" size="md" onClick={leaveToIdle} fullWidth>
            Back
          </AppButton>
        </div>
      ),
    });
  }

  if (view.kind === "peeps-chooser") {
    return entryFrame({
      headline: umbrellaOn() ? "Play Together" : "Play with Peeps",
      children: (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: SPACE[6] }}>
          <div style={{ display: "flex", gap: SPACE[5], width: "100%" }}>
            <div style={{ flex: "1 1 0", minWidth: 0 }}>
              <AppButton roleStyle="primary" size="lg" fullWidth style={{ height: "auto", minHeight: 96, padding: SPACE[6] }} onClick={() => {
                setCodeInput("");
                if (validateDisplayName(getDisplayName()).ok) void enterRoom({ kind: "create" });
                else setView({ kind: "name-prompt", intent: "peeps", action: "create" });
              }}><span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[4] }}><span style={{ color: SPOOK_AT_LOAD ? COLORS.onRed : COLORS.peepsTint, display: "flex" }}><MaterialIcon name="group_add" size={32} /></span>Start a table</span></AppButton>
            </div>
            <div style={{ flex: "1 1 0", minWidth: 0 }}>
              <AppButton roleStyle="secondary" size="lg" fullWidth style={{ height: "auto", minHeight: 96, padding: SPACE[6] }} onClick={() => {
                setCodeInput("");
                setView({ kind: "name-prompt", intent: "peeps", action: "join" });
              }}><span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[4] }}><span style={{ color: SPOOK_AT_LOAD ? COLORS.onBlue : COLORS.soloTint, display: "flex" }}><MaterialIcon name="login" size={32} /></span>Join a table</span></AppButton>
            </div>
          </div>
          <AppButton roleStyle="utility" size="md" fullWidth onClick={leaveToIdle}>Back</AppButton>
        </div>
      ),
    });
  }

  if (view.kind === "idle") {
    const introRunning = introStatus === "running";
    const introComplete = introStatus === "complete";
    // The intro's final frame lands on the lockup, so the column only fades in
    // once the intro has handed over. Nothing else animates.
    const fade: React.CSSProperties = introRunning
      ? { opacity: 0, pointerEvents: "none" }
      : introComplete
      ? { opacity: 1, transition: `opacity ${MOTION.base} 120ms` }
      : { opacity: 1 };

    const playModeTileStyle = (bg: string, fg: string = RAW.cream): React.CSSProperties => ({
      flex: 1,
      minHeight: 96,
      background: bg,
      border: BORDER.heavy,
      borderRadius: RADIUS.md,
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: SPACE[8],
      gap: SPACE[4],
      cursor: busy ? "default" : "pointer",
      color: fg,
      transition: BUTTON_TRANSITION,
    });
    const nextDaily = formatNextDaily(now);
    const playModeLabelStyle = (color: string): React.CSSProperties => ({
      ...textStyle("title", entryMobile),
      color,
      textAlign: "center",
    });

    return entryFrame({
      headline: "How do you want to play today?",
      logo: !umbrella || home,
      chips: true,
      reveal: true,
      fade,

      children: (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: SPACE[8] }}>
          {view.error && (
            <div role="alert" style={alertStyle}>
              {view.error}
            </div>
          )}

          <div
            className={umbrella && home ? (showIrl && irlStage === "tile" ? "ww-home-mode-grid ww-home-mode-grid--three" : "ww-home-mode-grid") : undefined}
            style={{ alignSelf: "stretch", display: umbrella && home ? undefined : "flex", gap: SPACE[8] }}
            role={umbrella && home ? "navigation" : undefined}
            aria-label={umbrella && home ? "Choose a game" : undefined}
          >
            {umbrella && home ? (
              <button
                type="button"
                onClick={() => { trackEvent("home_daily_tapped", { metadata: { played: dailyPlayed } }); navigate(`/daily${window.location.search}`, {
                  state: dailyPlayed ? { wwOpenResult: true } : undefined,
                }); }}
                disabled={busy}
                className="ww-home-daily-tile"
                style={{ ...playModeTileStyle(RAW.orange), color: RAW.warmBlack }}
                aria-label={dailyPlayed
                  ? `See today's results. ${nextDaily.spoken}`
                  : dailyTitle(puzzleNumber)}
                data-testid="home-daily"
                data-icon={isDaytime(now) ? "sun" : "moon"}
              >
                {isDaytime(now) ? (
                  <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
                    <circle cx="16" cy="16" r="5.5" fill="none" stroke={RAW.warmBlack} strokeWidth="2.5" />
                    <path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M25.2 6.8l-2.8 2.8M9.6 22.4l-2.8 2.8" fill="none" stroke={RAW.warmBlack} strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
                    <path d="M25 19.5A10 10 0 1 1 12.5 7a8 8 0 0 0 12.5 12.5z" fill="none" stroke={RAW.warmBlack} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                <div style={playModeLabelStyle(RAW.warmBlack)}>
                  {dailyPlayed ? "See Today's Results" : dailyTitle(puzzleNumber)}
                </div>
                {dailyPlayed ? (
                  <div style={{ ...textStyle("captionItalic", entryMobile), color: RAW.warmBlack, textAlign: "center" }}>
                    {nextDaily.visible}
                  </div>
                ) : null}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => { if (umbrella && home && !busy) trackEvent("home_solo_tapped"); handlePlaySolo(); }}
              disabled={busy}
              style={playModeTileStyle(COLORS.blue, COLORS.onBlue)}
              aria-label={umbrella && home ? "Solo" : "Play Solo"}
              data-testid={umbrella && home ? "home-solo" : undefined}
            >
              <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
                <circle cx="16" cy="11" r="5" fill="none" stroke={SPOOK_AT_LOAD ? COLORS.onBlue : COLORS.soloTint} strokeWidth="2.5" />
                <path d="M6 27c2-5 6-7 10-7s8 2 10 7" fill="none" stroke={SPOOK_AT_LOAD ? COLORS.onBlue : COLORS.soloTint} strokeWidth="2.5" strokeLinecap="round" />
              </svg>
              <div style={playModeLabelStyle(COLORS.onBlue)}>{umbrella && home ? "Solo" : "Play Solo"}</div>
            </button>

            <button
              type="button"
              onClick={() => { if (umbrella && home && !busy) trackEvent("home_peeps_tapped"); handleStartRoom(); }}
              disabled={busy}
              style={playModeTileStyle(COLORS.red, COLORS.onRed)}
              aria-label={umbrella && home ? "Together" : "Play with Peeps"}
              data-testid={umbrella && home ? "home-peeps" : undefined}
            >
              <svg width="64" height="32" viewBox="0 0 64 32" aria-hidden="true">
                <circle cx="16" cy="12" r="5" fill="none" stroke={SPOOK_AT_LOAD ? COLORS.onRed : COLORS.peepsTint} strokeWidth="2.5" />
                <path d="M6 28c2-5 5-7 10-7s8 2 10 7" fill="none" stroke={SPOOK_AT_LOAD ? COLORS.onRed : COLORS.peepsTint} strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="48" cy="12" r="5" fill="none" stroke={SPOOK_AT_LOAD ? COLORS.onRed : COLORS.peepsTint} strokeWidth="2.5" />
                <path d="M38 28c2-5 5-7 10-7s8 2 10 7" fill="none" stroke={SPOOK_AT_LOAD ? COLORS.onRed : COLORS.peepsTint} strokeWidth="2.5" strokeLinecap="round" />
              </svg>
              <div style={playModeLabelStyle(COLORS.onRed)}>{umbrella && home ? "Together" : "Play with Peeps"}</div>
            </button>

            {umbrella && home && showIrl ? (() => {
              const newTag: React.CSSProperties = {
                ...textStyle("label", entryMobile),
                fontSize: 11,
                lineHeight: 1,
                background: RAW.orange,
                color: RAW.warmBlack,
                padding: "4px 7px",
                borderRadius: RADIUS.sm,
              };
              const go = () => navigate("/preorder");
              return irlStage === "banner" ? (
                <button
                  type="button"
                  onClick={go}
                  disabled={busy}
                  className="ww-home-irl ww-home-irl--banner"
                  data-testid="home-irl"
                  aria-label="IRL. New. Play with real cards. Pre-order now."
                  style={{
                    ...playModeTileStyle(RAW.warmBlack),
                    gridColumn: "1 / -1",
                    flexDirection: "row",
                    justifyContent: "space-between",
                    gap: SPACE[4],
                    padding: `${SPACE[5]}px ${SPACE[6]}px`,
                    minHeight: 0,
                    overflow: "visible",
                    textAlign: "left",
                  }}
                >
                  <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: SPACE[2], flex: "0 0 44%" }}>
                    <span style={newTag}>NEW</span>
                    <span style={playModeLabelStyle(RAW.cream)}>IRL</span>
                    <span style={{ ...textStyle("caption", entryMobile), color: RAW.khaki, textAlign: "left" }}>
                      Play with real cards.<br />Pre-order now.
                    </span>
                  </span>
                  <span style={{ flex: "1 1 auto", margin: `-${SPACE[8]}px -${SPACE[4]}px -${SPACE[4]}px 0`, minWidth: 0 }}>
                    <PreorderCardsPhoto maxWidth={320} sizes="(max-width: 640px) 60vw, 320px" />
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={go}
                  disabled={busy}
                  className="ww-home-irl"
                  data-testid="home-irl"
                  aria-label="IRL. New. Play with real cards."
                  style={{ ...playModeTileStyle(RAW.warmBlack), position: "relative", overflow: "visible" }}
                >
                  <span aria-hidden="true" style={{ ...newTag, position: "absolute", top: -10, right: -6, transform: "rotate(6deg)", border: `1.5px solid ${RAW.warmBlack}` }}>NEW</span>
                  <svg width="40" height="32" viewBox="0 0 40 32" aria-hidden="true">
                    <rect x="3" y="8" width="15" height="21" rx="2.5" transform="rotate(-16 10.5 18.5)" fill={RAW.blue} stroke={RAW.cream} strokeWidth="2" />
                    <rect x="12" y="5" width="15" height="21" rx="2.5" transform="rotate(-3 19.5 15.5)" fill={RAW.red} stroke={RAW.cream} strokeWidth="2" />
                    <rect x="21" y="3" width="15" height="21" rx="2.5" transform="rotate(10 28.5 13.5)" fill={RAW.orange} stroke={RAW.cream} strokeWidth="2" />
                  </svg>
                  <div style={playModeLabelStyle(RAW.cream)}>IRL</div>
                </button>
              );
            })() : null}
          </div>

          {/* Quiet tail — the Daily link and the same legal line the Daily
              ready screen uses. Last step of the entry stagger. */}
          <EntryReveal index={3} ready={entryReady} style={{ width: "100%" }}>
            {!(umbrella && home) ? (
              <a
                href={umbrella ? "/daily" : "/"}
                style={{
                  ...textStyle("captionItalic", mobile),
                  color: COLORS.inkMuted,
                  textAlign: "center",
                  display: "block",
                  marginTop: sectionGap,
                  textDecoration: "none",
                }}
              >
                <span className="ww-daily-link">Looking for Whoop! Whoop! Daily?</span>
              </a>
            ) : showHomeSignup ? (
              <div style={{ marginTop: SPACE[2] }}>
                <HomeEmailSignup mobile={entryMobile} onSubscribed={(email) => markSubscriberLocal(email)} />
              </div>
            ) : null}
            <div style={{ marginTop: umbrella && home && showHomeSignup ? SPACE[2] : umbrella && home ? sectionGap : SPACE[4] }}>
              <DailyLegalFooter />
            </div>
          </EntryReveal>

        </div>

      ),
    });
  }

  // Host/Joiner LOBBY view (game not yet started).
  const room = (view as { room: RoomRow }).room;
  const isHost = view.kind === "host";
  const visibleParticipants = canonicalParticipants;
  const canStart = visibleParticipants.length >= 2;
  const link = shareUrl(room.room_code);

  const sectionTitleStyle = titleStyle;

  const sectionStyle: React.CSSProperties = {
    alignSelf: "stretch",
    display: "flex",
    flexDirection: "column",
    gap: innerGap,
  };

  // ---- Section 1: Your Table Info ----
  const codeTileLabel = codeFlash ? "Copied" : `Tap to copy code ${room.room_code}`;
  const tableInfoSection = (
    <div style={sectionStyle}>
      <div style={sectionTitleStyle}>Your Table Info</div>
      <div style={{ display: "flex", gap: SPACE[5], height: tileH, alignSelf: "stretch" }}>
        <button
          type="button"
          onClick={() => handleCopyCode(room.room_code)}
          aria-label={codeTileLabel}
          aria-live="polite"
          style={{
            ...buttonStyle("accent", "lg", { mobile }),
            ...textStyle("action", mobile),
            color: COLORS.ink,
            flex: "1 1 0",
            minWidth: 0,
            height: "100%",
            padding: 0,
            fontStyle: "normal",
            letterSpacing: "0.08em",
            userSelect: "none",
          }}
        >
          <AutoFitText minScale={0.5}>{codeFlash ? "Copied" : room.room_code}</AutoFitText>
        </button>
        {isHost ? (
          <button
            type="button"
            onClick={() => handleShare(room.room_code)}
            aria-live="polite"
            style={{
              ...buttonStyle(shareFlash ? "ink" : "secondary", "lg", { mobile }),
              flex: "0 0 100px",
              width: 100,
              height: "100%",
              padding: 0,
            }}
          >
            <AutoFitText minScale={0.5}>{shareFlash ? "Copied!" : "Share"}</AutoFitText>
          </button>
        ) : null}
      </div>
    </div>
  );


  // ---- Section 3: Players ----
  const seatSlots = Array.from({ length: ROOM_CAPACITY }, (_, i) => visibleParticipants[i] ?? null);

  const playersSection = (
    <div style={sectionStyle}>
      <div style={sectionTitleStyle}>Players (must have at least 2)</div>
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        gap: innerGap,
      }}>
        {seatSlots.map((p, i) => {
          const isYou = !!p && p.pid === visitorId;
          const name = p ? (p.display_name || p.pid.slice(0, 6)) : "---";
          const label = p ? (isYou ? `${name} (you)` : name) : "---";
          return (
            <div key={i} style={{
              height: lerpCompress(t, 30, CONTROL_H.sm),
              padding: innerGap,
              display: "flex",
              alignItems: "center",
              gap: SPACE[4],
              background: COLORS.surface,
              border: BORDER.heavy,
              borderRadius: RADIUS.sm,
              boxSizing: "border-box",
              minWidth: 0,
            }}>
              <div style={{
                ...textStyle("body", mobile),
                lineHeight: 1,
                width: SPACE[10],
                height: SPACE[10],
                background: COLORS.ink,
                borderRadius: 2,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                letterSpacing: "0.02em",
                color: COLORS.panel,
                flexShrink: 0,
              }}>
                {i + 1}
              </div>
              <div style={{
                ...textStyle("body", mobile),
                lineHeight: 1,
                letterSpacing: "0.04em",
                color: COLORS.ink,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                minWidth: 0,
                flex: 1,
              }}>
                {label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  // ---- Section 4: Buttons ----
  const startDisabled = !canStart || starting;
  const buttonsSection = (
    <div style={{ display: "flex", gap: SPACE[4], height: tileH, alignSelf: "stretch" }}>
      <button
        type="button"
        onClick={() => setShowLeaveConfirm(true)}
        disabled={starting}
        className="ww-press" style={railButtonStyle(starting)}
      >
        <AutoFitText minScale={0.6}>Back</AutoFitText>
      </button>
      {isHost ? (
        <button
          type="button"
          onClick={() => void handleStartGame()}
          disabled={startDisabled}
          aria-busy={starting}
          className={startDisabled ? undefined : "ww-press"} style={playButtonStyle(startDisabled)}
        >
          {!startDisabled ? (
            <>
              <span className="ww-shine-thin" aria-hidden="true" style={{ pointerEvents: "none", background: "#F8F2E9", transformOrigin: "0 0" }} />
              <span className="ww-shine-wide" aria-hidden="true" style={{ pointerEvents: "none", background: "#F8F2E9", transformOrigin: "0 0" }} />
            </>
          ) : null}
          <AutoFitText minScale={0.55}>{starting ? "Starting…" : "Let's Play!"}</AutoFitText>
        </button>
      ) : null}
    </div>
  );


  const statusBarStyle: React.CSSProperties = {
    ...textStyle("control", mobile),
    ...panelStyle("panel", 8),
    alignSelf: "stretch",
    borderRadius: RADIUS.sm,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE[6],
    fontStyle: "italic",
    color: COLORS.ink,
    textAlign: "center",
  };

  const startingBanner = starting && startFailed ? (
    <div role="status" aria-live="polite" style={statusBarStyle}>
      Starting…
        <AppButton roleStyle="primary" size="sm" onClick={() => void handleStartGame()}>
        Try again
      </AppButton>
    </div>
  ) : starting ? (
    <div role="status" aria-live="polite" style={statusBarStyle}>
      <span
        aria-hidden="true"
        style={{
          width: SPACE[8],
          height: SPACE[8],
          borderRadius: "50%",
          border: BORDER.heavy,
          borderTopColor: "transparent",
          animation: "spin 0.8s linear infinite",
          display: "inline-block",
        }}
        className="ww-progress-spinner"
      />
      Starting game…
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  ) : null;

  const leaveConfirmDialog = showLeaveConfirm ? (
    <BodyPortal name="mp-leave-confirm">
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-confirm-title"
      onClick={(e) => { if (e.target === e.currentTarget) setShowLeaveConfirm(false); }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(35, 31, 32, 0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: SPACE[8],
        zIndex: 1000,
      }}
    >
      <div style={{
        ...panelStyle("surface", 8),
        width: "100%",
        maxWidth: 340,
        display: "flex",
        flexDirection: "column",
        gap: SPACE[8],
      }}>
        <div
          id="leave-confirm-title"
          style={{ ...textStyle("title", mobile), fontStyle: "italic", color: COLORS.ink }}
        >
          Leave the table?
        </div>
        <div style={{ ...textStyle("body", mobile), color: COLORS.ink }}>
          {isHost
            ? "The table will end for everyone if you leave."
            : "You'll drop out of this lobby."}
        </div>
        <div style={{ display: "flex", gap: SPACE[5] }}>
          <button
            type="button"
            onClick={() => setShowLeaveConfirm(false)}
            autoFocus
            style={{
              ...buttonStyle(umbrella ? "secondary" : "quiet", "lg", { mobile }),
              flexGrow: 1,
              height: CONTROL_H.lg + SPACE[2],
              padding: 0,
            }}
          >
            <AutoFitText minScale={0.6}>Stay</AutoFitText>
          </button>
          <button
            type="button"
            onClick={leaveToIdle}
            style={{
              ...buttonStyle("dangerConfirm", "lg", { mobile }),
              fontStyle: "italic",
              flexGrow: 1,
              height: CONTROL_H.lg + SPACE[2],
              padding: 0,
            }}
          >
            <AutoFitText minScale={0.6}>Leave</AutoFitText>
          </button>
        </div>
      </div>
    </div>
    </BodyPortal>
  ) : null;


  const joinerStatusBar = !isHost ? (
    <div style={{ ...statusBarStyle, height: CONTROL_H.lg + SPACE[2] }}>
      Your host will start the game soon.
    </div>
  ) : null;

  return entryFrame({
    logo: false,
    homeControl: false,
    headline: isHost ? "Your table is ready." : "You're at the table.",
    children: (
      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: sectionGap }}>
        {joinerStatusBar}
        {startingBanner}
        {tableInfoSection}
        {playersSection}
        {buttonsSection}
        {leaveConfirmDialog}
      </div>
    ),
  });

};

export default MultiplayerWindow;
