import { requestDm, requestLocate, useStore } from "../store";
import { AvatarSprite } from "./AvatarSprite";
import { FloatingPanel } from "./FloatingPanel";
import { Icon } from "./Icon";

/** Who's in the space, with locate-on-map and direct-message shortcuts. */
export function PeoplePanel({ onClose }: { onClose: () => void }) {
  const players = useStore((s) => s.players);
  const sessionId = useStore((s) => s.sessionId);
  const map = useStore((s) => s.map);

  const zoneName = (zoneId: string) =>
    zoneId ? map?.zones.find((z) => z.id === zoneId)?.name : undefined;

  const rows = [...players.entries()].sort(([aId, a], [bId, b]) => {
    if (aId === sessionId) return -1;
    if (bId === sessionId) return 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <FloatingPanel
      id="people"
      className="people-panel"
      defaultRect={{ x: 12, y: 72, w: 288, h: 260 }}
    >
      <div className="people-header fp-drag">
        <span>People</span>
        <button className="quiet" aria-label="Close people" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <div className="people-list">
        {rows.map(([id, p]) => (
          <div key={id} className="people-row">
            <AvatarSprite id={p.avatar} />
            <span className="people-who">
              <span className="people-name">
                {p.name}
                {id === sessionId ? " (you)" : ""}
              </span>
              {zoneName(p.zoneId) && (
                <span className="people-zone">{zoneName(p.zoneId)}</span>
              )}
            </span>
            {p.riding ? (
              <span className="people-status" title="Driving a go-kart">
                <Icon name="car" size={18} />
              </span>
            ) : p.sitting ? (
              <span className="people-status" title="Sitting down">
                <Icon name="sofa" size={18} />
              </span>
            ) : null}
            {!p.micOn && (
              <span className="people-status off" title="Microphone off">
                <Icon name="micOff" size={18} />
              </span>
            )}
            <button
              className="quiet"
              aria-label={`Show ${p.name} on the map`}
              title="Show on map"
              onClick={() => requestLocate(id)}
            >
              <Icon name="mapPin" />
            </button>
            {id !== sessionId && (
              <button
                className="quiet"
                aria-label={`Message ${p.name}`}
                title="Message directly"
                onClick={() => requestDm(id)}
              >
                <Icon name="message" />
              </button>
            )}
          </div>
        ))}
      </div>
    </FloatingPanel>
  );
}
