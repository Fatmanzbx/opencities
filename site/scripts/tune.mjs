// Puts a place's own tune in the music store: sets its loudness and format, checks it, uploads it and adds it to the list. The file never goes into the repository.
//   npm run tune -- it/rome tune.mp3              or a web address in place of the file
//   npm run tune -- us/scottsdale new.mp3 --replace
//   npm run tune -- it/rome tune.mp3 --dry        only makes and checks the file
// Needs ffmpeg, the Vercel command line, and the store's key (BLOB_READ_WRITE_TOKEN) in .env.local. Listen to the file, because this can't tell whether it is good.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { must, run } from "./pull-request.mjs";
import { nameOf, withTune } from "./tune-list.mjs";

const stop = (m) => { console.error(m); process.exit(1); }, here = resolve(import.meta.dirname, "../.."), root = dirname(await must("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: here }));
const { values: { replace, dry }, positionals: [place, from] } = parseArgs({ allowPositionals: true, options: { replace: { type: "boolean" }, dry: { type: "boolean" } } });
if (!/^[a-z]{2}\/[a-z0-9-]+$/.test(place ?? "") || !from || !existsSync(join(here, "places", place, "place.json"))) stop("Name a place in this folder and a file, such as: npm run tune -- it/rome tune.mp3");
const listFile = join(here, "site/src/lib/music.ts"), list = (() => { try { return withTune(readFileSync(listFile, "utf8"), place, replace); } catch (e) { return stop(e.message); } })(), name = nameOf(list, place);
const store = /https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com/.exec(readFileSync(join(here, "site/next.config.ts"), "utf8"))[0];

const temp = mkdtempSync(join(tmpdir(), "tune-"));
try {
  const raw = join(temp, "raw"), made = join(temp, `${name}.m4a`);
  if (/^https:\/\//.test(from)) { const r = await fetch(from, { signal: AbortSignal.timeout(120_000) }); if (!r.ok) throw new Error(`${new URL(from).host} answered ${r.status}`); writeFileSync(raw, Buffer.from(await r.arrayBuffer())); } else writeFileSync(raw, readFileSync(from));
  const LOUD = "loudnorm=I=-22:TP=-2:LRA=20", first = await run("ffmpeg", ["-hide_banner", "-i", raw, "-af", `${LOUD}:print_format=json`, "-f", "null", "-"]);
  if (!first.ok) throw new Error(`This isn't music that ffmpeg can read.\n${first.out.slice(-400)}`);
  const m = JSON.parse(first.out.slice(first.out.lastIndexOf("{"), first.out.lastIndexOf("}") + 1));
  await must("ffmpeg", ["-y", "-v", "error", "-i", raw, "-vn", "-map_metadata", "-1", "-af", `${LOUD}:linear=true:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}`, "-ar", "44100", "-ac", "2", "-c:a", "aac", "-b:a", "112k", "-movflags", "+faststart", made]);
  const long = Number(await must("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", made])), heard = (await run("ffmpeg", ["-hide_banner", "-i", made, "-af", "silencedetect=n=-50dB:d=2,ebur128=framelog=quiet", "-f", "null", "-"])).out;
  const loud = Number(/I:\s+(-?[\d.]+) LUFS/.exec(heard)?.[1]), quiet = [...heard.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map(([, end, d]) => ({ end: Number(end), d: Number(d) })).filter((q) => q.d > 5 || q.end < long - 0.5);
  const bad = [!(long >= 100 && long <= 140) && `it is ${Math.round(long)} seconds long, not about 120`, !(Math.abs(loud + 22) <= 1) && `its loudness is ${loud} LUFS, not -22`, quiet.length && `it is silent for ${quiet.map((q) => `${q.d.toFixed(1)} s, until ${q.end.toFixed(0)} s`).join(" and for ")}`].filter(Boolean);
  if (bad.length) throw new Error(`This tune can't be used: ${bad.join(", ")}.`);
  console.log(`✓ ${Math.round(long)} seconds, ${loud} LUFS`);
  const keep = join(root, ".cache/tunes"), kept = join(keep, `${name}.m4a`);
  mkdirSync(keep, { recursive: true });
  writeFileSync(kept, readFileSync(made));

  if (!dry) {
    const path = `music/places/${name}.m4a`, url = `${store}/${path}`, stored = async () => { const r = await fetch(`${url}?${Date.now()}`, { signal: AbortSignal.timeout(60_000) }); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; }, mine = readFileSync(made), before = await stored();
    if (before && !before.equals(mine)) throw new Error(`The store already has another ${path}. Browsers keep a tune for a year, so use --replace for a new name.`);
    if (!before) {
      const env = join(root, ".env.local"), key = process.env.BLOB_READ_WRITE_TOKEN ?? (existsSync(env) ? /^BLOB_READ_WRITE_TOKEN="?([^"\r\n]+)"?/m.exec(readFileSync(env, "utf8"))?.[1] : null);
      if (!key) throw new Error("The store's key, BLOB_READ_WRITE_TOKEN, isn't in .env.local.");
      // From an empty folder and with only this key, because the command line reads any project settings it finds.
      const put = await run("vercel", ["blob", "put", made, "--access", "public", "--pathname", path, "--content-type", "audio/mp4", "--cache-control-max-age", "31536000"], { cwd: temp, env: { BLOB_READ_WRITE_TOKEN: key } });
      if (!put.ok) throw new Error(`The upload failed.\n${put.out.replaceAll(key, "KEY")}`);
      if (!(await stored())?.equals(mine)) throw new Error("The stored file isn't the same as this one.");
    }
    writeFileSync(listFile, list);
    console.log(`✓ stored as ${path}, and added to site/src/lib/music.ts. Commit that file.`);
  }
  console.log(`Listen to it: ${kept}`);
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { rmSync(temp, { recursive: true, force: true }); }
