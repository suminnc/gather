import { peers } from "../net/connection";
import { useStore } from "../store";
import { Icon } from "./Icon";

export function MediaControls() {
  const media = useStore((s) => s.media);
  const blocked = "Camera and microphone are blocked";
  const mic = media.micOn ? "Mute microphone" : "Unmute microphone";
  const cam = media.camOn ? "Turn camera off" : "Turn camera on";
  const share = media.sharing ? "Stop sharing" : "Share your screen";

  return (
    <div className="media-controls">
      <button
        disabled={!media.hasMedia}
        className={media.micOn ? "" : "muted"}
        aria-label={mic}
        title={media.hasMedia ? mic : blocked}
        onClick={() => peers?.setMic(!media.micOn)}
      >
        <Icon name={media.micOn ? "mic" : "micOff"} />
      </button>
      <button
        disabled={!media.hasMedia}
        className={media.camOn ? "" : "muted"}
        aria-label={cam}
        title={media.hasMedia ? cam : blocked}
        onClick={() => peers?.setCam(!media.camOn)}
      >
        <Icon name="video" struck={!media.camOn} />
      </button>
      <button
        className={media.sharing ? "active" : ""}
        aria-label={share}
        title={share}
        onClick={() =>
          media.sharing ? peers?.stopScreenShare() : void peers?.startScreenShare()
        }
      >
        <Icon name="monitor" />
      </button>
    </div>
  );
}
