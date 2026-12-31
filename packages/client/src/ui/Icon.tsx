import car from "pixelarticons/svg/car.svg?raw";
import check from "pixelarticons/svg/check.svg?raw";
import close from "pixelarticons/svg/close.svg?raw";
import crown from "pixelarticons/svg/crown.svg?raw";
import grid from "pixelarticons/svg/grid-2x2-2.svg?raw";
import link from "pixelarticons/svg/link.svg?raw";
import lock from "pixelarticons/svg/lock.svg?raw";
import map from "pixelarticons/svg/map.svg?raw";
import mapPin from "pixelarticons/svg/map-pin.svg?raw";
import message from "pixelarticons/svg/message.svg?raw";
import mic from "pixelarticons/svg/mic.svg?raw";
import micOff from "pixelarticons/svg/mic-off.svg?raw";
import minus from "pixelarticons/svg/minus.svg?raw";
import monitor from "pixelarticons/svg/monitor.svg?raw";
import music from "pixelarticons/svg/music.svg?raw";
import pause from "pixelarticons/svg/pause.svg?raw";
import pencil from "pixelarticons/svg/pencil.svg?raw";
import play from "pixelarticons/svg/play.svg?raw";
import plus from "pixelarticons/svg/plus.svg?raw";
import sofa from "pixelarticons/svg/sofa.svg?raw";
import stop from "pixelarticons/svg/stop.svg?raw";
import tv from "pixelarticons/svg/tv.svg?raw";
import unlock from "pixelarticons/svg/unlock.svg?raw";
import users from "pixelarticons/svg/users.svg?raw";
import video from "pixelarticons/svg/video.svg?raw";
import volume from "pixelarticons/svg/volume-2.svg?raw";
import volumeOff from "pixelarticons/svg/volume-x.svg?raw";
import warning from "pixelarticons/svg/warning-diamond.svg?raw";

/** Pixelarticons (MIT), drawn on a 24px grid. */
const ICONS = {
  car, check, close, crown, grid, link, lock, map, mapPin, message, mic,
  micOff, minus, monitor, music, pause, pencil, play, plus, sofa, stop, tv,
  unlock, users, video, volume, volumeOff, warning,
};

export type IconName = keyof typeof ICONS;

/** Decorative by design: the control around it carries the label. */
export function Icon({
  name,
  size = 24,
  struck = false,
}: {
  name: IconName;
  /** 24 is pixel-perfect; smaller sizes are for inline status marks. */
  size?: number;
  /** Cross it out, for sets with no "off" glyph (the camera). */
  struck?: boolean;
}) {
  return (
    <span
      className={`icon ${struck ? "struck" : ""}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}
