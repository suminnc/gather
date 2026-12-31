import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { AVATARS } from "@gather/shared";
import {
  customAvatarId,
  DEFAULT_CUSTOM_COLORS,
  parseAvatarId,
  type AvatarColors,
} from "./game/customAvatar";
import {
  connect,
  fetchConfig,
  fetchSpaces,
  type ServerConfig,
  type SpaceListing,
} from "./net/connection";
import {
  getStoredAuth,
  renderGoogleButton,
  signOut,
  storeAuth,
  type AuthInfo,
} from "./auth";
import { useStore } from "./store";
import { GameCanvas } from "./game/GameCanvas";
import { AvatarSprite } from "./ui/AvatarSprite";
import { Icon } from "./ui/Icon";
import { Hud } from "./ui/Hud";
import { ChatPanel } from "./ui/ChatPanel";
import { VideoDock } from "./ui/VideoDock";
import { MediaControls } from "./ui/MediaControls";
import { TouchControls } from "./ui/TouchControls";
import { TheaterOverlay } from "./ui/TheaterOverlay";
import { DoorButton } from "./ui/DoorButton";
import { EmoteBar } from "./ui/EmoteBar";
import { KartButton } from "./ui/KartButton";
import { SpeakerPanel } from "./ui/SpeakerPanel";
import { PeoplePanel } from "./ui/PeoplePanel";
import { EditorPanel } from "./editor/EditorPanel";

// Three.js only loads for the join screen, after the form is usable.
const OfficeDiorama = lazy(() => import("./join/OfficeDiorama"));

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 32);

function JoinScreen({
  spaceId,
  invited,
  invite,
}: {
  spaceId: string;
  invited: boolean;
  invite: string | null;
}) {
  const [name, setName] = useState(
    () => localStorage.getItem("gather:name") ?? ""
  );
  const [avatar, setAvatar] = useState(
    () => localStorage.getItem("gather:avatar") ?? AVATARS[0]
  );
  // Non-null while the custom (make-your-own) avatar is selected.
  const [custom, setCustom] = useState<AvatarColors | null>(() =>
    parseAvatarId(localStorage.getItem("gather:avatar") ?? "")
  );
  const pickCustom = (colors: AvatarColors) => {
    setCustom(colors);
    setAvatar(customAvatarId(colors));
  };
  const [space, setSpace] = useState(spaceId);
  const [spaces, setSpaces] = useState<SpaceListing[]>([]);
  // "waking" until the first listing succeeds: on free hosting the server
  // may be cold-starting, which must read differently than "nobody online".
  const [serverUp, setServerUp] = useState<boolean | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // null while the server hasn't answered /api/config yet.
  const [cfg, setCfg] = useState<ServerConfig | null>(null);
  const [auth, setAuth] = useState<AuthInfo | null>(getStoredAuth);
  const [guest, setGuest] = useState(
    () => sessionStorage.getItem("gather:guest") === "1"
  );
  const googleBtn = useRef<HTMLDivElement>(null);

  // Keep the invite token for this tab so a guest's ?rejoin=1 reload (which
  // strips the query string) can still present it.
  useEffect(() => {
    if (invite) sessionStorage.setItem(`gather:invite:${spaceId}`, invite);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const inviteFor = (target: string) =>
    (target === spaceId ? invite : null) ??
    sessionStorage.getItem(`gather:invite:${target}`) ??
    undefined;

  useEffect(() => {
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      fetchConfig()
        .then((c) => alive && setCfg(c))
        .catch(() => {
          if (!alive) return;
          setServerUp(false);
          retry = setTimeout(load, 5000);
        });
    load();
    return () => {
      alive = false;
      clearTimeout(retry);
    };
  }, []);

  useEffect(() => {
    if (!cfg || (cfg.auth && !auth)) return;
    let alive = true;
    const load = () =>
      fetchSpaces(auth?.idToken)
        .then((list) => {
          if (!alive) return;
          setSpaces(list);
          setServerUp(true);
        })
        .catch((err) => {
          if (!alive) return;
          if (err instanceof Error && err.message === "401") {
            storeAuth(null);
            setAuth(null);
          } else {
            setServerUp((up) => up && false);
          }
        });
    load();
    const timer = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [cfg, auth]);

  // `guest` must be a dependency: leaving guest mode re-mounts the button
  // container, and without a re-run the gate shows an empty gap.
  useEffect(() => {
    if (!cfg?.auth || auth || guest || !googleBtn.current) return;
    const clientId =
      cfg.googleClientIds?.[location.origin] ?? cfg.googleClientId;
    renderGoogleButton(clientId, googleBtn.current, setAuth).catch(() =>
      setError("Google sign-in didn't load. Check your connection and reload.")
    );
  }, [cfg, auth, guest]);

  // Default the display name to the Google profile name.
  useEffect(() => {
    if (auth && !name) setName(auth.name.slice(0, 24));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);

  const join = async (targetId?: string) => {
    const trimmed = name.trim();
    const target = targetId ?? (slugify(space) || "lobby");
    if (!trimmed || joining) return;
    if (cfg?.auth && !auth && !guest) return;
    setJoining(true);
    setError(null);
    localStorage.setItem("gather:name", trimmed);
    localStorage.setItem("gather:avatar", avatar);
    history.replaceState(null, "", `/space/${target}`);
    try {
      await connect(target, trimmed, avatar, {
        idToken: auth?.idToken,
        invite: inviteFor(target),
        guest: !auth && guest,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "failed to connect";
      if (msg.includes("not_invited")) {
        setError(
          "You need an invite for this workspace. Ask a member to send you a link."
        );
      } else if (msg.includes("sign_in_to_create")) {
        setError(
          "Guests can't create workspaces. Sign in with Google to create one."
        );
      } else if (msg.includes("sign_in_required")) {
        setError("Your sign-in expired. Sign in again to continue.");
        storeAuth(null);
        setAuth(null);
      } else {
        setError(msg);
      }
      setJoining(false);
    }
  };

  // A tab that got disconnected while backgrounded reloads itself with
  // ?rejoin=1 (see connection.ts); rejoin silently so the person stays
  // present in the space they invited others to. Waits for /api/config so
  // it knows whether a token is required.
  const rejoinPending = useRef(
    new URLSearchParams(location.search).has("rejoin")
  );
  useEffect(() => {
    if (!rejoinPending.current || !cfg) return;
    rejoinPending.current = false;
    history.replaceState(null, "", location.pathname);
    if (name.trim() && (!cfg.auth || auth || guest)) void join();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg]);

  const target = slugify(space) || "lobby";
  // An invited slug always says "Join": the room is created on demand
  // server-side, and "Create" reads like a broken link to someone who was
  // just sent this URL.
  const joinsExisting =
    spaces.some((s) => s.spaceId === target) || (invited && target === spaceId);
  const waking =
    "Waking the server up. It sleeps when nobody's around, so this can take a minute.";
  const canEnter = !!name.trim() && !joining;

  return (
    <div className="join-screen">
      <Suspense fallback={<div className="diorama" />}>
        <OfficeDiorama avatar={avatar} name={name} entering={joining} />
      </Suspense>
      <main className="join-card">
        <h1>gather</h1>
        {cfg === null ? (
          <p className="join-note" role="status">
            {serverUp === false ? waking : "Connecting…"}
          </p>
        ) : cfg.auth && !auth && !guest ? (
          <div className="auth-gate">
            <p className="join-note">
              {invited
                ? `Sign in to join ${spaceId}.`
                : "Sign in to see your workspaces."}
            </p>
            <div ref={googleBtn} className="google-btn" />
            <button
              className="linklike"
              onClick={() => {
                sessionStorage.setItem("gather:guest", "1");
                setGuest(true);
                setError(null);
              }}
            >
              Continue as guest
            </button>
          </div>
        ) : (
          <>
            {cfg.auth && (
              <p className="auth-line">
                <span className="auth-who">
                  {auth ? auth.email : "Joining as a guest"}
                </span>
                <button
                  className="linklike"
                  onClick={() => {
                    if (auth) {
                      signOut();
                      setAuth(null);
                    } else {
                      sessionStorage.removeItem("gather:guest");
                      setGuest(false);
                    }
                    setError(null);
                  }}
                >
                  {auth ? "Sign out" : "Sign in instead"}
                </button>
              </p>
            )}
            <label className="field">
              <span>Your name</span>
              <input
                autoFocus
                autoComplete="nickname"
                value={name}
                maxLength={24}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void join();
                }}
              />
            </label>
            <div className="field">
              <span id="avatar-label">Your character</span>
              <div
                className="avatar-grid"
                role="group"
                aria-labelledby="avatar-label"
              >
                {AVATARS.map((a, i) => (
                  <button
                    key={a}
                    className={`avatar-opt ${avatar === a ? "selected" : ""}`}
                    aria-pressed={avatar === a}
                    aria-label={`Character ${i + 1}`}
                    onClick={() => {
                      setAvatar(a);
                      setCustom(null);
                    }}
                  >
                    <AvatarSprite id={a} />
                  </button>
                ))}
                <button
                  className={`avatar-opt avatar-own ${custom ? "selected" : ""}`}
                  aria-pressed={!!custom}
                  onClick={() => pickCustom(custom ?? DEFAULT_CUSTOM_COLORS)}
                >
                  <AvatarSprite
                    id={customAvatarId(custom ?? DEFAULT_CUSTOM_COLORS)}
                  />
                  Make my own
                </button>
              </div>
              {custom && (
                <div className="custom-colors">
                  {(["skin", "shirt", "hair", "pants"] as const).map((part) => (
                    <label key={part}>
                      <input
                        type="color"
                        value={custom[part]}
                        onChange={(e) =>
                          pickCustom({ ...custom, [part]: e.target.value })
                        }
                      />
                      {part}
                    </label>
                  ))}
                </div>
              )}
            </div>
            {spaces.length > 0 ? (
              <div className="field">
                <span id="spaces-label">
                  {auth ? "Your workspaces" : "Open workspaces"}
                </span>
                {/* Click one to walk straight in (name/avatar above apply). */}
                <div
                  className="space-list"
                  role="group"
                  aria-labelledby="spaces-label"
                >
                  {spaces.map((s) => (
                    <button
                      key={s.spaceId}
                      className="space-row"
                      disabled={!canEnter}
                      title={
                        name.trim()
                          ? `Enter ${s.spaceId}`
                          : "Enter your name first"
                      }
                      onClick={() => void join(s.spaceId)}
                    >
                      <span className="space-name">{s.spaceId}</span>
                      {s.role === "owner" && (
                        <span className="space-owner" title="You own this one">
                          <Icon name="crown" size={18} />
                        </span>
                      )}
                      <span className="space-meta">
                        {s.members
                          ? `${s.members} member${s.members === 1 ? "" : "s"}`
                          : ""}
                      </span>
                      <span className={`space-live ${s.clients > 0 ? "on" : ""}`}>
                        {s.clients > 0 ? `${s.clients} here now` : "Empty"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="join-note" role="status">
                {cfg.auth && !auth && guest
                  ? invited && inviteFor(spaceId)
                    ? "You're invited. Pick a name and walk in."
                    : "Guests can only enter workspaces they have an invite link for."
                  : serverUp
                    ? invited
                      ? "Nobody's here yet. You'll be the first one in."
                      : cfg.auth
                        ? "You have no workspaces yet. Name one below to create it."
                        : "Nobody's online yet. Name a workspace below and invite people to it."
                    : serverUp === null
                      ? "Checking who's here…"
                      : waking}
              </p>
            )}
            <div className="join-row">
              <label className="field">
                <span>{auth ? "New workspace" : "Workspace name"}</span>
                <input
                  value={space}
                  maxLength={32}
                  onChange={(e) => setSpace(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void join();
                  }}
                />
              </label>
              <button
                className="primary join-btn"
                disabled={!canEnter}
                title={name.trim() ? undefined : "Enter your name first"}
                onClick={() => void join()}
              >
                {joining
                  ? "Entering…"
                  : `${joinsExisting ? "Join" : "Create"} ${target}`}
              </button>
            </div>
          </>
        )}
        {error && (
          <p className="join-error" role="alert">
            {error}
          </p>
        )}
      </main>
    </div>
  );
}

function SpaceView() {
  const map = useStore((s) => s.map);
  const editing = useStore((s) => s.editor.active);
  const toast = useStore((s) => s.editor.toast);
  const connected = useStore((s) => s.connected);
  const [peopleOpen, setPeopleOpen] = useState(false);

  // Clicking anywhere outside a text box leaves typing mode — the game
  // canvas swallows focus changes, so an explicit blur is needed.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const active = document.activeElement;
      if (
        !(active instanceof HTMLInputElement) &&
        !(active instanceof HTMLTextAreaElement)
      )
        return;
      if (e.target === active) return;
      active.blur();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  if (!map) return <div className="loading">Opening the office…</div>;

  return (
    <div className={`space-view ${editing ? "editing" : ""}`}>
      <GameCanvas />
      {!editing && <TheaterOverlay />}
      <Hud
        peopleOpen={peopleOpen}
        onTogglePeople={() => setPeopleOpen(!peopleOpen)}
      />
      <VideoDock />
      <ChatPanel />
      {/* Stays mounted while editing so the room music keeps playing. */}
      <SpeakerPanel />
      {peopleOpen && <PeoplePanel onClose={() => setPeopleOpen(false)} />}
      <div className="bottom-stack">
        {!editing && <KartButton />}
        {!editing && <DoorButton />}
        <div className="dock">
          <MediaControls />
          {!editing && <EmoteBar />}
        </div>
      </div>
      <TouchControls />
      {editing && <EditorPanel />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {!connected && (
        <div className="disconnected" role="alert">
          <p>You've been disconnected.</p>
          <button className="primary" onClick={() => location.reload()}>
            Reload to rejoin
          </button>
        </div>
      )}
    </div>
  );
}

export default function App({
  spaceId,
  invited,
  invite,
}: {
  spaceId: string;
  invited: boolean;
  invite: string | null;
}) {
  const joined = useStore((s) => s.sessionId !== "");
  return joined ? (
    <SpaceView />
  ) : (
    <JoinScreen spaceId={spaceId} invited={invited} invite={invite} />
  );
}
