import { useState } from "react";
import { enterEditor, exitEditor, useStore } from "../store";
import { Icon } from "./Icon";

export function Hud({
  peopleOpen,
  onTogglePeople,
}: {
  peopleOpen: boolean;
  onTogglePeople: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const spaceId = useStore((s) => s.spaceId);
  const inviteToken = useStore((s) => s.inviteToken);
  const connected = useStore((s) => s.connected);
  const editing = useStore((s) => s.editor.active);
  const headcount = useStore((s) => s.players.size);
  const zoneName = useStore((s) => {
    const me = s.players.get(s.sessionId);
    if (!me || !me.zoneId || !s.map) return null;
    return s.map.zones.find((z) => z.id === me.zoneId)?.name ?? null;
  });

  const copyInvite = () => {
    // With auth enabled the link carries a signed invite token so the
    // recipient is admitted (and remembered as a member) on join.
    const url = inviteToken
      ? `${location.origin}/space/${spaceId}?invite=${inviteToken}`
      : location.href;
    const markCopied = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    };
    // Clipboard API can reject (permissions, focus loss); fall back to
    // the legacy selection-based copy so the button never fails silently.
    navigator.clipboard.writeText(url).then(markCopied, () => {
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      if (ok) markCopied();
    });
  };

  return (
    <header className="hud">
      <div className="hud-place">
        <span
          className={`dot ${connected ? "on" : "off"}`}
          title={connected ? "Connected" : "Disconnected"}
        />
        <span className="hud-space">{spaceId}</span>
        {zoneName && <span className="hud-zone">{zoneName}</span>}
      </div>
      <button
        className={peopleOpen ? "active" : ""}
        aria-pressed={peopleOpen}
        aria-label={`People, ${headcount} here`}
        title="See who's here"
        onClick={onTogglePeople}
      >
        <Icon name="users" />
        <span className="count">{headcount}</span>
      </button>
      <button
        aria-label="Invite"
        title="Copy an invite link to this workspace"
        onClick={copyInvite}
      >
        <Icon name={copied ? "check" : "link"} />
        <span className="hud-label" aria-live="polite">
          {copied ? "Link copied" : "Invite"}
        </span>
      </button>
      <button
        className={editing ? "active" : ""}
        aria-label={editing ? "Exit editor" : "Edit map"}
        title={editing ? "Leave without saving" : "Change this workspace's map"}
        onClick={() => (editing ? exitEditor() : enterEditor())}
      >
        <Icon name={editing ? "close" : "map"} />
        <span className="hud-label">{editing ? "Exit editor" : "Edit map"}</span>
      </button>
    </header>
  );
}
