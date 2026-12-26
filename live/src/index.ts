import { DurableObject } from "cloudflare:workers";
import { type Connection, type ConnectionContext, getServerByName, Server } from "partyserver";
import { CROWD, deviceIn, EACH, FLOOD, FULL, type Heard, homeOf, limits, read, roomIn, type Said } from "./rules.ts";

type Env = { Room: DurableObjectNamespace<Room>; Door: DurableObjectNamespace<Door>; Board: DurableObjectNamespace<Board>; ORIGINS: string; JOINS: RateLimit };
/** All that is known about someone. It is kept with their connection, and is gone when they leave. */
type Who = { /** Came when there was no free place, and is about to be closed. */ full?: true; /** The doors they came through, of their browser and of their address, with a comma between, to tell them when they leave. */ home?: string; avatar?: string; name?: number; at?: Extract<Said, { t: "at" }>["at"] };

/** Browsers say this now and then. Cloudflare answers by itself, without waking the room. */
const PING = "ping", PONG = "pong", QUIET = 100_000, HOME = "x-home", REFUSED = "x-refused", HOUR = 3_600_000, AGAIN = 300_000;

/** Who came in through one door: the map of each id, and when. */
type Inside = Record<string, { room: string; since: number }>;

/**
 * Counts the people from one internet address, or the avatars of one browser, on all maps together.
 * The name of an address's door is a mark that hundreds of addresses share, so it leads back to none. A browser's door is named after a code made from the random id it sent, which is kept nowhere else.
 * A door keeps only random ids and their maps, and forgets them when they leave.
 */
export class Door extends DurableObject<Env> {
  #in() { return this.ctx.storage.kv.get<Inside>("in") ?? {}; }
  #keep(all: Inside) { this.ctx.storage.kv.put("in", all); }

  /** Whether one more may come in, where `most` fit. */
  async enter(id: string, room: string, most: number) {
    if (Object.keys(this.#in()).length >= most) await this.#sweep();
    const all = this.#in();
    if (Object.keys(all).length >= most) return false;
    all[id] = { room, since: Date.now() };
    this.#keep(all);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + HOUR);
    return true;
  }

  async leave(id: string) {
    const all = this.#in();
    delete all[id];
    if (Object.keys(all).length) this.#keep(all); else { await this.ctx.storage.deleteAlarm(); this.ctx.storage.kv.delete("in"); }
  }

  /** Asks the maps who is still there, in case a goodbye got lost. Someone who came just now may still be on the way. */
  async #sweep() {
    const old = Object.entries(this.#in()).filter(([, x]) => Date.now() - x.since > 15_000);
    const gone = (await Promise.all(old.map(async ([id, x]) => ((await (await getServerByName(this.env.Room, x.room)).holds(id)) ? [] : [id])))).flat();
    for (const id of gone) await this.leave(id);
  }

  async alarm() {
    await this.#sweep();
    if (Object.keys(this.#in()).length) await this.ctx.storage.setAlarm(Date.now() + HOUR);
  }
}

/** How many people roam each map. The maps tell it when that changes, so one question answers for all of them, and empty maps stay asleep. */
export class Board extends DurableObject<Env> {
  #read() { return this.ctx.storage.kv.get<Record<string, { people: number; at: number }>>("maps") ?? {}; }

  set(room: string, people: number) {
    const all = this.#read();
    if (people) all[room] = { people, at: Date.now() }; else delete all[room];
    this.ctx.storage.kv.put("maps", all);
  }

  /** Now and then it asks a map again, because a computer that went to sleep never says goodbye. */
  async all() {
    const old = Object.entries(this.#read()).filter(([, x]) => Date.now() - x.at > AGAIN);
    await Promise.all(old.map(async ([room]) => this.set(room, await (await getServerByName(this.env.Room, room)).here())));
    return Object.fromEntries(Object.entries(this.#read()).map(([room, x]) => [room, x.people]));
  }
}

/** Everyone who roams the same map. Nothing here is ever stored or logged. */
export class Room extends Server<Env> {
  static options = { hibernate: true };
  #limits = new Map<string, ReturnType<typeof limits>>();

  onStart() { this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG)); }

  onConnect(me: Connection<Who>, { request }: ConnectionContext) {
    const home = request.headers.get(HOME) ?? "", refused = request.headers.has(REFUSED);
    let count = 0;
    for (const c of this.getConnections<Who>()) {
      if (c.id === me.id || c.state?.full) continue;
      if (this.#asleep(c)) { c.close(1001); this.#gone(c); } else count++;
    }
    if (refused || count >= FULL) {
      if (!refused) this.#leave(me.id, home);
      me.setState({ full: true });
      me.send(JSON.stringify({ t: "full" } satisfies Heard));
      return me.close(1000, "full");
    }
    me.setState({ home });
    const people = [...this.getConnections<Who>()].flatMap((c) => (c.id !== me.id && c.state?.avatar && c.state.at ? [{ id: c.id, avatar: c.state.avatar, name: c.state.name, at: c.state.at }] : []));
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
    if (said.t === "join") { if (!who.avatar) me.setState({ ...who, avatar: said.avatar, name: said.name }); return; }
    if (!who.avatar) return;
    if (said.t === "at") { me.setState({ ...who, at: said.at }); this.#tell({ t: "at", id: me.id, at: said.at, ...(!who.at && { avatar: who.avatar, name: who.name }) }, me); if (!who.at) this.#count(); }
    else if (who.at) this.#tell({ t: "emoji", id: me.id, n: said.n }, me);
  }

  onClose(me: Connection<Who>) { this.#gone(me); }
  onError(me: Connection<Who>) { this.#gone(me); }

  /** How many people others can see here now. */
  here(except?: string) { return [...this.getConnections<Who>()].filter((c) => c.id !== except && c.state?.at && !this.#asleep(c)).length; }
  #count(except?: string) { this.ctx.waitUntil(this.env.Board.get(this.env.Board.idFromName("all")).set(this.name, this.here(except))); }
  /** Whether someone is still here. Their door asks. */
  holds(id: string) { const c = this.getConnection<Who>(id); return Boolean(c && !c.state?.full && !this.#asleep(c)); }
  /** Someone whose computer went to sleep never said goodbye. */
  #asleep(c: Connection<Who>) { const heard = this.ctx.getWebSocketAutoResponseTimestamp(c)?.getTime(); return heard !== undefined && Date.now() - heard > QUIET; }
  #leave(id: string, home: string) { for (const door of home.split(",").filter(Boolean)) this.ctx.waitUntil(this.env.Door.get(this.env.Door.idFromName(door)).leave(id)); }
  #gone(who: Connection<Who>) {
    this.#limits.delete(who.id);
    if (who.state?.home) this.#leave(who.id, who.state.home);
    if (who.state?.at) { this.#tell({ t: "gone", id: who.id }, who); this.#count(who.id); }
  }
  #tell(what: Heard, except: Connection) { this.broadcast(JSON.stringify(what), [except.id]); }
}

/** A code made from a text: the first bytes of its SHA-256, in hex. */
const codeOf = async (text: string, bytes: number) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].slice(0, bytes).map((b) => b.toString(16).padStart(2, "0")).join("");

export default {
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url), room = roomIn(pathname);
    // The site asks how many people roam each map, about twice a minute for everybody together.
    if (pathname === "/" && request.method === "GET") return Response.json({ people: await env.Board.get(env.Board.idFromName("all")).all() });
    if (!room) return new Response("Not found", { status: 404 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("Not found", { status: 404 });
    if (!env.ORIGINS.split(",").includes(request.headers.get("Origin") ?? "")) return new Response("Not allowed", { status: 403 });
    const home = homeOf(request.headers.get("CF-Connecting-IP") ?? ""), { success } = await env.JOINS.limit({ key: home });
    if (!success) return new Response("Too many", { status: 429 });
    // Only what is needed to connect goes on to the room: no address, no id that a browser chose.
    const headers = new Headers();
    for (const [k, v] of request.headers) if (k === "upgrade" || k === "connection" || k.startsWith("sec-websocket-")) headers.set(k, v);
    const device = deviceIn(search), id = crypto.randomUUID();
    // A browser's door comes first, so that one browser with many windows doesn't use up the places of its address. A browser that sent no id of its own is counted with its address only.
    const doors: [name: string, most: number][] = [...(device ? [[`d:${await codeOf(device, 8)}`, EACH] as [string, number]] : []), [await codeOf(home, 3), CROWD]];
    const through: string[] = [];
    for (const [name, most] of doors) { if (await env.Door.get(env.Door.idFromName(name)).enter(id, room, most)) through.push(name); else break; }
    if (through.length < doors.length) { await Promise.all(through.map((name) => env.Door.get(env.Door.idFromName(name)).leave(id))); headers.set(REFUSED, "1"); }
    else headers.set(HOME, through.join(","));
    return (await getServerByName(env.Room, room)).fetch(new Request(`https://room/?_pk=${id}`, { headers }));
  },
} satisfies ExportedHandler<Env>;
