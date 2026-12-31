import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { SpaceScene } from "./SpaceScene";

export function GameCanvas() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let game: Phaser.Game | undefined;
    let alive = true;
    const start = () => {
      if (!alive) return;
      game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: hostRef.current!,
      // The grass tile, so the lawn runs on past the edge of the map.
      backgroundColor: "#7bad2c",
      pixelArt: true,
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: "100%",
        height: "100%",
      },
      scene: [SpaceScene],
    });
    };
    // Canvas text can't swap fonts later, so name tags wait for theirs.
    Promise.race([
      Promise.all([
        document.fonts.load('10px "Pixelify Sans"'),
        document.fonts.load('600 10px "Pixelify Sans"'),
      ]),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]).then(start, start);
    return () => {
      alive = false;
      game?.destroy(true);
    };
  }, []);

  return <div ref={hostRef} className="game-canvas" />;
}
