// E2E check that the server acknowledges every move, so clients can tell a
// stale position from a correction. Run against a dev server:
//   node packages/client/scripts/move-ack-test.mjs
import { Client } from "colyseus.js";

let fail = 0;
const check = (label, ok) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) fail++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const room = await new Client("ws://localhost:2567").joinOrCreate("space", {
  spaceId: "move-ack-test",
  name: "Ack",
  avatar: "avatar_0",
});
await sleep(300);
const me = () => room.state.players.get(room.sessionId);
const { x, y } = me();
check("starts at 0", me().moveSeq === 0);

room.send("move", { x, y, dir: "left", moving: false, seq: 1 });
await sleep(200);
check("accepted move is acknowledged", me().moveSeq === 1 && me().dir === "left");

room.send("move", { x: x + 9, y, dir: "right", moving: true, seq: 2 });
await sleep(200);
check("rejected move is acknowledged", me().moveSeq === 2);
check("rejected move leaves the position alone", me().x === x && me().y === y);

room.send("move", { x, y, dir: "up", moving: false });
await sleep(200);
check("older clients without seq still move", me().dir === "up" && me().moveSeq === 2);

await room.leave();
process.exit(fail ? 1 : 0);
