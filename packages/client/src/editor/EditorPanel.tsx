import { useState } from "react";
import { validateMap, type CustomTile } from "@gather/shared";
import { sendMapSave } from "../net/connection";
import {
  bumpDraft,
  exitEditor,
  patchEditor,
  showEditorToast,
  useStore,
  type EditorTool,
} from "../store";
import { FloatingPanel } from "../ui/FloatingPanel";
import { Icon } from "../ui/Icon";
import { TileDesigner } from "./TileDesigner";

const FLOOR_GIDS = [0, 1, 2, 3, 4, 5, 6, 7];
const WALL_GIDS = [8, 9, 10, 11, 12, 13, 14, 15];
const OBJECT_GIDS = [
  16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32,
];

/** Hover names for the curated tileset (see scripts/build-tileset.mjs). */
const GID_NAMES: Record<number, string> = {
  0: "Wood floor",
  1: "Gray stone floor",
  2: "Beige floor",
  3: "Grass",
  4: "Terracotta floor",
  5: "Teal floor",
  6: "Dark wood floor",
  7: "Dark gray floor",
  8: "Beige wall",
  9: "Gray wall",
  10: "Blue-gray wall",
  11: "Stone brick wall",
  12: "Beige stone wall",
  13: "Stone block wall",
  14: "Gray brick wall",
  15: "Beige brick wall",
  16: "Chair, facing down. Step on it to sit",
  17: "Chair, facing up. Step on it to sit",
  18: "Armchair. Step on it to sit",
  19: "White chair. Step on it to sit",
  20: "Small table",
  21: "Bookshelf",
  22: "Piano",
  23: "Screen (left)",
  24: "Screen (middle)",
  25: "Screen (right)",
  26: "Speaker. Plays music for its room",
  27: "Potted plant",
  28: "Door. Locks from inside",
  29: "Tree",
  30: "Pine tree",
  31: "Bush",
  32: "Go-kart. Step on to ride, E to hop off",
};

function TileSwatch({
  gid,
  custom,
  selected,
  onClick,
  onDelete,
}: {
  gid: number;
  /** Data URL when this is a user design (rendered from the image). */
  custom?: string;
  selected: boolean;
  onClick: () => void;
  onDelete?: () => void;
}) {
  return (
    <button
      className={`swatch ${selected ? "selected" : ""}`}
      title={custom ? `Your design #${gid - 999}` : GID_NAMES[gid] ?? `Tile ${gid}`}
      onClick={onClick}
    >
      {/* The tile renders in an inner 32×32 span so the button's border
          doesn't crop the sprite or shift its background origin. */}
      <span
        className="swatch-img"
        style={
          custom
            ? // Custom designs are stored above swatch size; scale to fit.
              { backgroundImage: `url(${custom})`, backgroundSize: "100% 100%" }
            : {
                backgroundImage: "url(/assets/tiles/tiles.png)",
                backgroundPosition: `-${(gid % 8) * 32}px -${Math.floor(gid / 8) * 32}px`,
              }
        }
      />
      {onDelete && (
        <span
          className="swatch-delete"
          title="Delete design"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        >
          <Icon name="close" size={12} />
        </span>
      )}
    </button>
  );
}

function SwatchRow({
  title,
  gids,
  tool,
  kind,
}: {
  title: string;
  gids: number[];
  tool: EditorTool;
  kind: CustomTile["kind"];
}) {
  const editor = useStore((s) => s.editor);
  const customs = (editor.draft?.customTiles ?? []).filter(
    (c) => c.kind === kind
  );
  const deleteCustom = (gid: number) => {
    const { draft } = useStore.getState().editor;
    if (!draft?.customTiles) return;
    draft.customTiles = draft.customTiles.filter((c) => c.gid !== gid);
    bumpDraft();
  };
  return (
    <div className="editor-section">
      <div className="editor-section-title">{title}</div>
      <div className="swatch-row">
        {gids.map((gid) => (
          <TileSwatch
            key={gid}
            gid={gid}
            selected={editor.tool === tool && editor.gid === gid}
            onClick={() => patchEditor({ tool, gid })}
          />
        ))}
        {customs.map((c) => (
          <TileSwatch
            key={c.gid}
            gid={c.gid}
            custom={c.data}
            selected={editor.tool === tool && editor.gid === c.gid}
            onClick={() => patchEditor({ tool, gid: c.gid })}
            onDelete={() => deleteCustom(c.gid)}
          />
        ))}
      </div>
    </div>
  );
}

function ToolButton({ tool, label }: { tool: EditorTool; label: string }) {
  const active = useStore((s) => s.editor.tool === tool);
  return (
    <button
      className={active ? "active" : ""}
      onClick={() => patchEditor({ tool })}
    >
      {label}
    </button>
  );
}

function PendingZoneForm() {
  const pending = useStore((s) => s.editor.pendingZone);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#7c3aed");
  const [theater, setTheater] = useState(false);
  if (!pending) return null;

  const confirm = () => {
    const { draft } = useStore.getState().editor;
    if (!draft || !name.trim()) return;
    draft.zones.push({
      id: `z${Math.random().toString(36).slice(2, 8)}`,
      name: name.trim().slice(0, 32),
      color,
      ...(theater ? { kind: "theater" as const } : {}),
      ...pending,
    });
    patchEditor({ pendingZone: null });
    bumpDraft();
    setName("");
    setTheater(false);
  };

  return (
    <div className="editor-section pending-zone">
      <div className="editor-section-title">
        New zone ({pending.w}×{pending.h})
      </div>
      <input
        autoFocus
        placeholder="Zone name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onFocus={() => useStore.setState({ typingLock: true })}
        onBlur={() => useStore.setState({ typingLock: false })}
        onKeyDown={(e) => {
          if (e.key === "Enter") confirm();
        }}
      />
      <label className="zone-theater-toggle">
        <input
          type="checkbox"
          checked={theater}
          onChange={(e) => setTheater(e.target.checked)}
        />
        Movie theater with a shared screen
      </label>
      <div className="zone-form-row">
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
        <button onClick={confirm} disabled={!name.trim()}>
          Add
        </button>
        <button onClick={() => patchEditor({ pendingZone: null })}>
          Discard
        </button>
      </div>
    </div>
  );
}

export function EditorPanel() {
  // draftRev subscription keeps the zone/spawn lists fresh as the scene
  // mutates the draft in place.
  useStore((s) => s.editor.draftRev);
  const draft = useStore((s) => s.editor.draft);
  const tool = useStore((s) => s.editor.tool);
  const [designing, setDesigning] = useState(false);
  if (!draft) return null;

  const save = () => {
    if (!validateMap(draft)) {
      showEditorToast("Add a spawn point on open floor before saving");
      return;
    }
    sendMapSave(draft);
  };

  const deleteZone = (id: string) => {
    draft.zones = draft.zones.filter((z) => z.id !== id);
    bumpDraft();
  };

  return (
    <FloatingPanel
      id="editor"
      className="editor-panel"
      defaultRect={{ x: -12, y: 12, w: 328 }}
    >
      <div className="editor-header fp-drag">
        <span>Map editor</span>
        <div>
          <button onClick={exitEditor}>Cancel</button>
          <button className="primary" onClick={save}>
            Save map
          </button>
        </div>
      </div>

      <SwatchRow title="Floor" gids={FLOOR_GIDS} tool="floor" kind="floor" />
      <SwatchRow title="Walls" gids={WALL_GIDS} tool="wall" kind="wall" />
      <SwatchRow
        title="Objects"
        gids={OBJECT_GIDS}
        tool="object"
        kind="object"
      />

      <div className="editor-section">
        <button onClick={() => setDesigning(!designing)}>
          <Icon name="pencil" />
          {designing ? "Close tile designer" : "Design your own tile"}
        </button>
      </div>
      {designing && <TileDesigner onClose={() => setDesigning(false)} />}

      <div className="editor-section">
        <div className="editor-section-title">Tools</div>
        <div className="tool-row">
          <ToolButton tool="eraseWall" label="Erase wall" />
          <ToolButton tool="eraseObject" label="Erase object" />
          <ToolButton tool="zone" label="Draw zone" />
          <ToolButton tool="spawn" label="Spawns" />
        </div>
        <div className="editor-hint">
          {tool === "zone"
            ? "Drag a rectangle on the map to mark out a zone."
            : tool === "spawn"
              ? `Click a floor tile to add or remove a spawn point (${draft.spawns.length} placed).`
              : tool === "eraseWall" || tool === "eraseObject"
                ? "Click or drag on the map to erase."
                : "Click or drag on the map to paint."}{" "}
          Move around with WASD or the arrow keys.
        </div>
      </div>

      <PendingZoneForm />

      {draft.zones.length > 0 && (
        <div className="editor-section">
          <div className="editor-section-title">Zones</div>
          {draft.zones.map((z) => (
            <div key={z.id} className="zone-row">
              <span className="zone-color" style={{ background: z.color }} />
              <span className="zone-name">
                {z.name}
                {z.kind === "theater" && <Icon name="tv" size={18} />}
              </span>
              <button
                className="quiet"
                aria-label={`Delete zone ${z.name}`}
                title="Delete zone"
                onClick={() => deleteZone(z.id)}
              >
                <Icon name="close" />
              </button>
            </div>
          ))}
        </div>
      )}
    </FloatingPanel>
  );
}
