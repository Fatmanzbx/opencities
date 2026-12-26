// Pretend people for trying things out: npm run crowd -w opencities-live -- us/new-york 11
// They walk, fly and ride around the first real person in the room, and send an emoji now and then. Only for a server on this computer.
import { WAYS } from "opencities/kit";
import { EMOJI, OUTFITS, pack, PEOPLE, unpack } from "../src/rules.ts";

const [place = "us/new-york", many = "11"] = process.argv.slice(2);
/** Pretend people stay quiet until someone real has moved, so the first one heard is real. */
let leader = null, lead = null;
for (let i = 0; i < Number(many); i++) {
  const socket = new WebSocket(`ws://localhost:8787/${place}`, { headers: { Origin: "http://localhost:3517" } }), send = (m) => { if (socket.readyState === 1) socket.send(JSON.stringify(m)); };
  const outfit = OUTFITS[i % 4], way = WAYS[i % WAYS.length], r = 5 + (i % 6) * 4, pace = [1.5, 14, 0, 6][i % 4], up = i % 5 === 4 ? 6 : 0;
  socket.onopen = () => { send({ t: "join", avatar: PEOPLE[i % 9] + (outfit === "hoodie" ? "" : `+${outfit}`), ...(i % 4 !== 3 && { name: (i * 7) % 100 }) }); console.log(`${i}: ${way}, ${outfit}`); };
  socket.onclose = (e) => console.log(`${i}: closed`, e.code, e.reason);
  if (!i) socket.onmessage = ({ data }) => {
    const m = JSON.parse(data), said = m.t === "hello" ? m.people[0] : m.t === "at" ? m : null;
    if (said && (!leader || said.id === leader)) { leader = said.id; lead = unpack(said.at); }
    if (m.t === "gone" && m.id === leader) leader = lead = null;
  };
  setTimeout(() => setInterval(() => {
    if (!lead) return;
    const a = i * 2.4 + (Date.now() / 1000) * (pace / r);
    send({ t: "at", at: pack({ lat: lead.lat + (Math.cos(a) * r) / 111320, lon: lead.lon + (Math.sin(a) * r) / (111320 * Math.cos((lead.lat * Math.PI) / 180)), y: lead.y + up, turn: Math.atan2(Math.cos(a), Math.sin(a)), air: up > 0, hover: up > 0, way, coat: "blue" }) });
    if (Math.random() < 0.04) send({ t: "emoji", n: Math.floor(Math.random() * EMOJI.length) });
  }, 250), i * 20);
}
