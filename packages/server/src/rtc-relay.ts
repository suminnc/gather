import type { IceServer } from "@gather/shared";

/**
 * TURN relay for calls between peers that can't connect directly. The
 * provider is whichever env vars are set; with none, calls are direct-only.
 *
 *   METERED_TURN_APP + METERED_TURN_API_KEY
 *     Free plan, no card. <app> is the "<app>.metered.live" subdomain.
 *   CLOUDFLARE_TURN_KEY_ID + CLOUDFLARE_TURN_KEY_SECRET
 *     Bills per GB past the monthly free allowance; it does not stop there.
 *
 * Credentials spend the owner's quota, so they are only handed to players
 * who have already been admitted to a room, never served over plain HTTP.
 */
const CF_ID = process.env.CLOUDFLARE_TURN_KEY_ID;
const CF_SECRET = process.env.CLOUDFLARE_TURN_KEY_SECRET;
const METERED_APP = process.env.METERED_TURN_APP;
const METERED_KEY = process.env.METERED_TURN_API_KEY;

/** Cloudflare's maximum lifetime. */
const TTL_S = 48 * 3600;
/** Reused well short of the TTL so a session joined late still has a day+. */
const REUSE_MS = 12 * 3600 * 1000;
const RETRY_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

export const relayProvider =
  METERED_APP && METERED_KEY
    ? "metered"
    : CF_ID && CF_SECRET
      ? "cloudflare"
      : null;

let cached: IceServer[] = [];
let refreshAt = 0;
let inFlight: Promise<IceServer[]> | null = null;

async function requestServers(): Promise<IceServer[]> {
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const res =
    relayProvider === "metered"
      ? await fetch(
          `https://${METERED_APP}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(METERED_KEY!)}`,
          { signal }
        )
      : await fetch(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${CF_ID}/credentials/generate-ice-servers`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${CF_SECRET}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ ttl: TTL_S }),
            signal,
          }
        );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as unknown;
  const list = Array.isArray(body)
    ? body
    : (body as { iceServers?: unknown } | null)?.iceServers;
  const servers = (Array.isArray(list) ? list : []).filter(
    (s): s is IceServer => !!(s as IceServer | null)?.urls
  );
  if (servers.length === 0) throw new Error("no ICE servers in response");
  return servers;
}

/** Relay servers for a joining player; [] when unset or unavailable. */
export async function relayServers(): Promise<IceServer[]> {
  if (!relayProvider || Date.now() < refreshAt) return cached;
  inFlight ??= requestServers()
    .then((servers) => {
      cached = servers;
      refreshAt = Date.now() + REUSE_MS;
      return cached;
    })
    .catch((err: Error) => {
      // Log the message only: the Metered URL carries the API key.
      console.error(`${relayProvider} call relay unavailable: ${err.message}`);
      refreshAt = Date.now() + RETRY_MS;
      return cached;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
