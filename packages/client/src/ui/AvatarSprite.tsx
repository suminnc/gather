import { useEffect, useRef } from "react";
import { AVATARS } from "@gather/shared";
import { drawAvatarSheet, parseAvatarId } from "../game/customAvatar";

/** The idle, front-facing frame of a preset or custom avatar. */
export function AvatarSprite({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const colors = parseAvatarId(id);
  useEffect(() => {
    if (!colors || !ref.current) return;
    const sheet = document.createElement("canvas");
    sheet.width = 96;
    sheet.height = 128;
    drawAvatarSheet(sheet.getContext("2d")!, colors);
    const ctx = ref.current.getContext("2d")!;
    ctx.clearRect(0, 0, 32, 32);
    ctx.drawImage(sheet, 32, 0, 32, 32, 0, 0, 32, 32);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (colors) {
    return <canvas ref={ref} width={32} height={32} className="avatar-img" />;
  }
  const preset = (AVATARS as readonly string[]).includes(id) ? id : AVATARS[0];
  return (
    <span
      className="avatar-img"
      style={{ backgroundImage: `url(/assets/avatars/${preset}.png)` }}
    />
  );
}
