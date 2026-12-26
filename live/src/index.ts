import { type Connection, getServerByName, Server } from "partyserver";
import { FLOOD, FULL, type Heard, limits, read, roomIn, type Said } from "./rules.ts";

type Env = { Room: DurableObjectNamespace<Room>; ORIGINS: string; JOINS: RateLimit };
/** All that is known about someone. It is kept with their connection, and is gone when they leave. */
type Who = { /** Came when the room was full, and is on the way to the next one. */ full?: true; avatar?: string; at?: Extract<Said, { t: "at" }>["at"] };

/** Browsers say this now and then. Cloudflare answers by itself, without waking the room. */
const PING = "ping", PONG = "pong", QUIET = 100_000;

/** Everyone who roams the same map. Nothing here is ever stored or logged. */
export class Room extends Server<Env> {
  static options = { hibernate: true };
  #limits = new Map<string, ReturnType<typeof limits>>();

  onStart() { this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG)); }

  onConnect(me: Connection<Who>) {
    const now = Date.now();
    let count = 0;
    for (const c of this.getConnections<Who>()) {
      if (c.id === me.id || c.state?.full) continue;
      // Someone whose computer went to sleep never said goodbye.
      const heard = this.ctx.getWebSocketAutoResponseTimestamp(c)?.getTime();
      if (heard !== undefined && now - heard > QUIET) { c.close(1001); this.#gone(c); } else count++;
    }
    if (count >= FULL) { me.setState({ full: true }); me.send(JSON.stringify({ t: "full" } satisfies Heard)); return me.close(1000, "full"); }
    const people = [...this.getConnections<Who>()].flatMap((c) => (c.id !== me.id && c.state?.avatar && c.state.at ? [{ id: c.id, avatar: c.state.avatar, at: c.state.at }] : []));
    me.send(JSON.stringify({ t: "hello", people } satisfies Heard));
  }

  onMessage(me: Connection<Who>, text: unknown) {
    let allow = this.#limits.get(me.id);
    if (!allow) this.#limits.set(me.id, allow = limits());
    const said = read(text), may = allow(said?.t ?? null, Date.now());
    if (may === "flood") return me.close(FLOOD, "flood");
    if (may === "skip" || !said) return;
    const who = me.state ?? {};
    if (who.full) return;
    if (said.t === "join") { if (!who.avatar) me.setState({ avatar: said.avatar }); return; }
    if (!who.avatar) return;
    if (said.t === "at") { me.setState({ avatar: who.avatar, at: said.at }); this.#tell({ t: "at", id: me.id, at: said.at, ...(!who.at && { avatar: who.avatar }) }, me); }
    else if (who.at) this.#tell({ t: "emoji", id: me.id, n: said.n }, me);
  }

  onClose(me: Connection<Who>) { this.#gone(me); }
  onError(me: Connection<Who>) { this.#gone(me); }

  #gone(who: Connection<Who>) { this.#limits.delete(who.id); if (who.state?.at) this.#tell({ t: "gone", id: who.id }, who); }
  #tell(what: Heard, except: Connection) { this.broadcast(JSON.stringify(what), [except.id]); }
}

export default {
  async fetch(request, env) {
    const room = roomIn(new URL(request.url).pathname);
    if (!room || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("Not found", { status: 404 });
    if (!env.ORIGINS.split(",").includes(request.headers.get("Origin") ?? "")) return new Response("Not allowed", { status: 403 });
    const { success } = await env.JOINS.limit({ key: request.headers.get("CF-Connecting-IP") ?? "" });
    if (!success) return new Response("Too many", { status: 429 });
    // Only what is needed to connect goes on to the room: no address, no id that a browser chose.
    const headers = new Headers();
    for (const [k, v] of request.headers) if (k === "upgrade" || k === "connection" || k.startsWith("sec-websocket-")) headers.set(k, v);
    return (await getServerByName(env.Room, room)).fetch(new Request(`https://room/?_pk=${crypto.randomUUID()}`, { headers }));
  },
} satisfies ExportedHandler<Env>;
