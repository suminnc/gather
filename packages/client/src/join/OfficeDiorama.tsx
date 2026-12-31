import { useEffect, useRef } from "react";
import gsap from "gsap";
import * as THREE from "three";
import { AVATARS, type MapDoc } from "@gather/shared";
import defaultMap from "../../../server/data/maps/default.json";
import { drawAvatarSheet, parseAvatarId } from "../game/customAvatar";

const map = defaultMap as unknown as MapDoc;
const T = 32;
const GRASS = "#7bad2c";
const WALL_H = 0.85;
/** Rows of the avatar sheet, as in game/customAvatar.ts. */
const ROW = { down: 0, left: 1, right: 2, up: 3 };

type Stop = { x: number; y: number; wait?: number };
/** A lap of the default office: plaza, meeting room, plaza, lounge. */
const LAP: Stop[] = [
  { x: 20, y: 12 },
  { x: 8, y: 12 },
  { x: 8, y: 9, wait: 2.5 },
  { x: 8, y: 12 },
  { x: 20, y: 12 },
  { x: 20, y: 14, wait: 4 },
  { x: 20, y: 12 },
  { x: 33, y: 12 },
  { x: 33, y: 8, wait: 2.5 },
  { x: 33, y: 12 },
  { x: 20, y: 12 },
  { x: 20, y: 14, wait: 4 },
];

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
};

const pixelTexture = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Everything the React side can poke once the scene has loaded. */
interface Diorama {
  setAvatar(id: string): Promise<void>;
  setName(name: string): void;
  enter(): void;
  dispose(): void;
}

async function build(host: HTMLElement, still: boolean): Promise<Diorama> {
  const [tiles] = await Promise.all([
    loadImage("/assets/tiles/tiles.png"),
    document.fonts.load('600 32px "Pixelify Sans"').catch(() => []),
  ]);
  const { width: W, height: H } = map;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(GRASS);
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 200);

  const cell = (gid: number) => {
    const { c, ctx } = canvasOf(T, T);
    ctx.drawImage(tiles, (gid % 8) * T, Math.floor(gid / 8) * T, T, T, 0, 0, T, T);
    return c;
  };

  // Ground: the floor layer baked to one texture, with shadows painted in
  // so the scene needs no lights.
  const { c: ground, ctx: g } = canvasOf(W * T, H * T);
  map.layers.floor.forEach((gid, i) => {
    if (gid >= 0) g.drawImage(cell(gid), (i % W) * T, Math.floor(i / W) * T);
  });
  g.fillStyle = "rgb(24 44 40 / 0.26)";
  const isWall = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < W && y < H && map.layers.walls[y * W + x] >= 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!isWall(x, y) && isWall(x, y - 1)) g.fillRect(x * T, y * T, T, 14);
    }
  }
  for (const o of map.objects) g.fillRect(o.x * T + 5, o.y * T + 23, 22, 6);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshBasicMaterial({ map: pixelTexture(ground) })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(W / 2, 0, H / 2);
  scene.add(floor);

  // Walls: one instanced block per tile, sides shaded darker than the top.
  const byGid = new Map<number, number[]>();
  map.layers.walls.forEach((gid, i) => {
    if (gid >= 0) byGid.set(gid, [...(byGid.get(gid) ?? []), i]);
  });
  const block = new THREE.BoxGeometry(1, WALL_H, 1);
  for (const [gid, cells] of byGid) {
    const tex = pixelTexture(cell(gid));
    const face = (shade: number) =>
      new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color().setScalar(shade),
      });
    const [top, front, side] = [face(1), face(0.62), face(0.45)];
    const mesh = new THREE.InstancedMesh(
      block,
      [side, side, top, top, front, front],
      cells.length
    );
    const m = new THREE.Matrix4();
    cells.forEach((i, n) =>
      mesh.setMatrixAt(
        n,
        m.setPosition((i % W) + 0.5, WALL_H / 2, Math.floor(i / W) + 0.5)
      )
    );
    scene.add(mesh);
  }

  // Furniture and trees stand up like paper cut-outs.
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const lean = -0.35;
  const cardMats = new Map<number, THREE.Material>();
  for (const o of map.objects) {
    let mat = cardMats.get(o.gid);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        map: pixelTexture(cell(o.gid)),
        alphaTest: 0.5,
      });
      cardMats.set(o.gid, mat);
    }
    const mesh = new THREE.Mesh(card, mat);
    mesh.position.set(o.x + 0.5, 0.01, o.y + 0.85);
    mesh.rotation.x = lean;
    const tree = o.gid === 29 || o.gid === 30;
    mesh.scale.setScalar(tree ? 1.5 : 1);
    scene.add(mesh);
  }

  // You.
  const you = new THREE.Group();
  const { c: sheet, ctx: sheetCtx } = canvasOf(3 * T, 4 * T);
  const skin = pixelTexture(sheet);
  skin.minFilter = THREE.NearestFilter;
  skin.generateMipmaps = false;
  skin.repeat.set(1 / 3, 1 / 4);
  const body = new THREE.Mesh(
    card,
    new THREE.MeshBasicMaterial({ map: skin, alphaTest: 0.5 })
  );
  body.scale.setScalar(1.5);
  body.rotation.x = lean;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.85, 0.3),
    new THREE.MeshBasicMaterial({
      color: "#182c28",
      transparent: true,
      opacity: 0.3,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  const { c: tagCanvas, ctx: tagCtx } = canvasOf(512, 64);
  const tagTex = pixelTexture(tagCanvas);
  tagTex.minFilter = THREE.LinearFilter;
  tagTex.generateMipmaps = false;
  const tag = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false })
  );
  tag.scale.set(5.2, 0.65, 1);
  tag.position.y = 2.05;
  you.add(shadow, body, tag);
  you.position.set(20.5, 0, 14.8);
  scene.add(you);

  const setFrame = (row: number, frame: number) =>
    skin.offset.set(frame / 3, 1 - (row + 1) / 4);
  setFrame(ROW.down, 1);

  // ---- camera: trails you loosely, never letting you slip behind the form ----
  const view = { zoom: 1 };
  const look = new THREE.Vector3();
  const render = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    const portrait = w < 900;
    const dist = (portrait ? 27 : 34) / view.zoom;
    const follow = portrait ? 0.9 : 0.75 + (view.zoom - 1) * 0.3;
    look.set(
      20.5 + (you.position.x - 20.5) * Math.min(1, follow),
      0.4,
      13.4 + (you.position.z - 14.8) * Math.min(1, follow)
    );
    camera.position.set(look.x, dist * 0.72, look.z + dist * 0.7);
    camera.lookAt(look);
    renderer.render(scene, camera);
  };
  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Leave the left side of wide screens to the form.
    if (w >= 900) camera.setViewOffset(w, h, -220, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    render();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // ---- the walk ----
  const walk = gsap.timeline({ repeat: -1, delay: 3, paused: still });
  let at: Stop = { x: 20, y: 14 };
  for (const stop of LAP) {
    const dx = stop.x - at.x;
    const dy = stop.y - at.y;
    const steps = Math.abs(dx) + Math.abs(dy);
    const row = dx > 0 ? ROW.right : dx < 0 ? ROW.left : dy > 0 ? ROW.down : ROW.up;
    walk.to(you.position, {
      x: stop.x + 0.5,
      z: stop.y + 0.8,
      duration: steps * 0.3,
      ease: "none",
      onUpdate() {
        const beat = Math.floor(this.progress() * steps * 2) % 4;
        setFrame(row, [0, 1, 2, 1][beat]);
      },
      onComplete: () => setFrame(ROW.down, 1),
    });
    if (stop.wait) walk.to({}, { duration: stop.wait });
    at = stop;
  }
  if (!still) gsap.ticker.add(render);

  let disposed = false;
  let firstLook = true;
  return {
    async setAvatar(id) {
      const colors = parseAvatarId(id);
      const preset = (AVATARS as readonly string[]).includes(id) ? id : AVATARS[0];
      const img = colors ? null : await loadImage(`/assets/avatars/${preset}.png`);
      if (disposed) return;
      sheetCtx.clearRect(0, 0, sheet.width, sheet.height);
      if (colors) drawAvatarSheet(sheetCtx, colors);
      else sheetCtx.drawImage(img!, 0, 0);
      skin.needsUpdate = true;
      if (still) render();
      else if (!firstLook) {
        // A hop says "that's you now".
        gsap.killTweensOf(body.position);
        gsap
          .timeline()
          .to(body.position, { y: 0.55, duration: 0.14, ease: "power2.out" })
          .to(body.position, { y: 0, duration: 0.2, ease: "power2.in" });
      }
      firstLook = false;
    },
    setName(name) {
      const text = name.trim() || "You";
      tagCtx.clearRect(0, 0, 512, 64);
      tagCtx.font = '600 34px "Pixelify Sans", sans-serif';
      tagCtx.textAlign = "center";
      tagCtx.textBaseline = "middle";
      const w = Math.min(500, tagCtx.measureText(text).width + 28);
      tagCtx.fillStyle = "#12665f";
      tagCtx.fillRect(256 - w / 2, 8, w, 48);
      tagCtx.fillStyle = "#ffffff";
      tagCtx.fillText(text, 256, 33, 480);
      tagTex.needsUpdate = true;
      if (still) render();
    },
    enter() {
      if (still) return;
      gsap.to(view, { zoom: 1.9, duration: 1.4, ease: "power3.out" });
    },
    dispose() {
      disposed = true;
      ro.disconnect();
      gsap.ticker.remove(render);
      walk.kill();
      gsap.killTweensOf([view, body.position]);
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) {
          (m as THREE.MeshBasicMaterial).map?.dispose();
          m.dispose();
        }
      });
      renderer.dispose();
      // Phaser is about to ask for a context of its own.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

/**
 * The default office as a miniature behind the join form, with your chosen
 * avatar strolling around it. Decorative: if WebGL or an asset is missing
 * the page keeps its plain grass background.
 */
export default function OfficeDiorama({
  avatar,
  name,
  entering,
}: {
  avatar: string;
  name: string;
  entering: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const diorama = useRef<Diorama | null>(null);
  const latest = useRef({ avatar, name });
  latest.current = { avatar, name };

  useEffect(() => {
    let alive = true;
    const el = host.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    build(el, still)
      .then((d) => {
        if (!alive) return d.dispose();
        diorama.current = d;
        void d.setAvatar(latest.current.avatar);
        d.setName(latest.current.name);
        el.classList.add("ready");
      })
      .catch((err) => console.warn("office preview unavailable:", err));
    return () => {
      alive = false;
      diorama.current?.dispose();
      diorama.current = null;
    };
  }, []);

  useEffect(() => {
    void diorama.current?.setAvatar(avatar);
  }, [avatar]);
  useEffect(() => {
    diorama.current?.setName(name);
  }, [name]);
  useEffect(() => {
    if (entering) diorama.current?.enter();
  }, [entering]);

  return <div ref={host} className="diorama" aria-hidden="true" />;
}
