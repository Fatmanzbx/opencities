import { PHOTO_ATLAS_GRID, PHOTO_PAD, PHOTO_SIZE } from "./scenery-format.mjs";

/** Late afternoon light, shared by every city. */
export const LIGHT = { sky: "#4a80b4", mid: "#9dbfd6", horizon: "#ecdcc6", storm: "#a3abb4", water: "#3d6278" };
/** Where the sun is: east, up, south. Shadows on the ground use the same direction. */
export const SUN = [-0.62, 0.6, 0.5] as const;

export type Look = { walls: string[]; roofs: string[]; ground: string; road: string; green: string; /** The country beyond an inland map's edge. */ wild?: string; /** Colors of pitched tile roofs, where small buildings usually have them. */ tiles?: string[]; /** Pines and firs instead of trees with round crowns. */ conifers?: boolean; /** Country roads: no sidewalks, crossings, street lamps or traffic lights. */ country?: boolean; /** How common glass fronts are, where 1 is typical and 0.5 is half as many. */ glass?: number; /** How much of the aerial photo shows on streets and roofs, where 1 is all of it. In narrow streets a photo mostly shows leaning buildings. Parks always show it. */ photo?: number; /** The color of bare cliffs in high mountains, where snow in the photo stays white on them. Without it, cliffs are pale granite. */ rock?: string; /** How far the air is clear in a park, or in a city in the mountains, in meters, where 11,000 is typical. Thin mountain air is clearer. */ clear?: number; /** The far edge of the country around a park fades into the sky, for a map seen from high up in clear air. */ fades?: boolean };

/** The time of day. See light.ts. */
const day = /* glsl */ `
  uniform vec3 uSun; uniform vec3 uDisc; uniform vec3 uBeam; uniform vec3 uShade; uniform vec3 uGround; uniform vec3 uGlare; uniform float uDark; uniform float uNight;
`;

export const fog = /* glsl */ `
  ${day}
  uniform vec3 uHorizon;
  uniform float uFar;
  uniform float uSnow;
  vec3 haze(vec3 c, float d) { return mix(c, uHorizon, smoothstep(uFar * 0.32, uFar * 1.25, d)); }
`;

/** The real ground from above, sharpest near the center, or wherever the sharper photos were taken. Used only where a city has photos. */
const photo = /* glsl */ `
  #ifdef PHOTO
  uniform sampler2D uPhotoNear; uniform sampler2D uPhotoMid; uniform sampler2D uPhotoFar; uniform float uPhoto; uniform float uTown; uniform vec3 uWidth; uniform vec2 uNearAt; uniform vec2 uMidAt;
  #ifdef STREAMED_SCENERY
    uniform sampler2D uPhotoAtlas; uniform sampler2D uPhotoLookup; uniform vec3 uPhotoGrid; uniform float uPhotoLookupSize;
    vec3 photoAt(sampler2D base, vec2 uv, float grid, float band) {
      vec2 point = vec2(uv.x, 1.0 - uv.y) * grid;
      vec2 cell = floor(point);
      if (min(cell.x, cell.y) >= 0.0 && max(cell.x, cell.y) < grid) {
        vec2 address = (cell + vec2(0.5, band * uPhotoLookupSize + 0.5)) / vec2(uPhotoLookupSize, 3.0 * uPhotoLookupSize);
        float slot = floor(texture2D(uPhotoLookup, address).r * 255.0 + 0.5) - 1.0;
        if (slot >= 0.0) {
          const float columns = ${PHOTO_ATLAS_GRID}.0, stride = ${PHOTO_SIZE + PHOTO_PAD * 2}.0;
          vec2 start = vec2(mod(slot, columns), floor(slot / columns)) * stride + ${PHOTO_PAD}.0;
          return texture2D(uPhotoAtlas, (start + fract(point) * ${PHOTO_SIZE}.0) / (columns * stride)).rgb;
        }
      }
      return texture2D(base, uv).rgb;
    }
  #endif
  #ifdef TILED
  // On the shared map each tile has one photo: its west and north edge, then how wide and deep it is.
  uniform sampler2D uPhotoTile; uniform vec4 uTile;
  vec2 onTile(vec2 at) { return vec2((at.x - uTile.x) / uTile.z, 1.0 - (at.y - uTile.y) / uTile.w); }
  vec3 fromAbove(vec2 at) { return texture2D(uPhotoTile, onTile(at)).rgb; }
  #else
  vec3 fromAbove(vec2 at) {
    vec2 to = vec2(at.x, -at.y);
    vec2 mid = to - uMidAt, near = to - uNearAt;
    float outMid = max(abs(mid.x), abs(mid.y)), outNear = max(abs(near.x), abs(near.y));
    #ifdef STREAMED_SCENERY
    vec3 c = photoAt(uPhotoFar, to / (2.0 * uWidth.z) + 0.5, uPhotoGrid.z, 2.0);
    c = mix(c, photoAt(uPhotoMid, mid / (2.0 * uWidth.y) + 0.5, uPhotoGrid.y, 1.0), 1.0 - smoothstep(0.86 * uWidth.y, 0.993 * uWidth.y, outMid));
    return mix(c, photoAt(uPhotoNear, near / (2.0 * uWidth.x) + 0.5, uPhotoGrid.x, 0.0), 1.0 - smoothstep(0.833 * uWidth.x, 0.992 * uWidth.x, outNear));
    #else
    vec3 c = texture2D(uPhotoFar, to / (2.0 * uWidth.z) + 0.5).rgb;
    c = mix(c, texture2D(uPhotoMid, mid / (2.0 * uWidth.y) + 0.5).rgb, 1.0 - smoothstep(0.86 * uWidth.y, 0.993 * uWidth.y, outMid));
    return mix(c, texture2D(uPhotoNear, near / (2.0 * uWidth.x) + 0.5).rgb, 1.0 - smoothstep(0.833 * uWidth.x, 0.992 * uWidth.x, outNear));
    #endif
  }
  #endif
  #endif
`;
/** Whether the sun reaches a spot, or another building is in the way. */
export const sunlight = /* glsl */ `
  #ifdef PHOTO
  uniform sampler2D uSunMap; uniform mat4 uSunView; uniform float uShaded;
  #ifdef HILLS
  // On slopes, shadows can't be flattened onto the ground, so a second, wider map carries them to the edge of the city.
  uniform sampler2D uWideMap; uniform mat4 uWideView;
  float wide(vec3 p) {
    vec3 s = (uWideView * vec4(p, 1.0)).xyz * 0.5 + 0.5;
    if (max(abs(s.x - 0.5), abs(s.y - 0.5)) > 0.495) return 1.0;
    vec2 size = vec2(textureSize(uWideMap, 0)), at = s.xy * size - 0.5, f = fract(at);
    float open = 0.0;
    for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) open += (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y) * step(s.z - 0.0002, texture2D(uWideMap, (floor(at) + 0.5 + vec2(float(i), float(j))) / size).r);
    return open;
  }
  #endif
  float reached(vec3 p, vec3 n) {
    vec3 s = (uSunView * vec4(p + n * 1.6, 1.0)).xyz * 0.5 + 0.5;
    float edge = max(abs(s.x - 0.5), abs(s.y - 0.5));
    #ifdef HILLS
    if (uShaded < 0.5) return 1.0;
    float past = edge > 0.42 ? wide(p + n * 1.6) : 1.0;
    if (edge > 0.495) return past;
    #else
    float past = 1.0;
    if (uShaded < 0.5 || edge > 0.495) return 1.0;
    #endif
    float open = 0.0;
    // The outer samples count by how far the spot sits into its cell, so an edge is a smooth line instead of steps.
    vec2 size = vec2(textureSize(uSunMap, 0)), at = s.xy * size - 0.5, f = fract(at);
    for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) open += (i == -1 ? 1.0 - f.x : i == 2 ? f.x : 1.0) * (j == -1 ? 1.0 - f.y : j == 2 ? f.y : 1.0) * step(s.z - 0.0002, texture2D(uSunMap, (floor(at) + 0.5 + vec2(float(i), float(j))) / size).r);
    return mix(open / 9.0, past, smoothstep(0.42, 0.495, edge));
  }
  #endif
`;

export const buildingVertex = /* glsl */ `
  attribute vec2 aWall; // window bays along the wall, meters up (up is -1 on roofs)
  attribute vec4 aTurn; attribute vec2 aLow; // which way it faces, with what is known (0 to 3) and the facade in one number, then seed and height in meters
  #ifdef PAINT
  attribute vec4 aPaint; flat varying vec3 vPaint; // its real color, or below 0 when nobody recorded one, which the fourth number of aPaint says
  #endif
  varying vec2 vWall; flat varying vec4 vBuild; varying vec3 vNormal2; varying vec3 vPos; varying float vDist;
  void main() {
    vWall = aWall; vPos = position;
    float both = floor(aTurn.w * 32767.0 + 0.5), known = floor(both / 8.0);
    vBuild = vec4(aLow.x, known, both - known * 8.0, aLow.y); vNormal2 = aTurn.xyz;
    #ifdef PAINT
    vPaint = aPaint.a > 0.5 ? aPaint.rgb : vec3(-1.0);
    #endif
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

/** Facades. The map doesn't say which one a real building has, so each is picked by height. */
export const FACADE = { punched: 0, glass: 1, ribbon: 2, piers: 3, plant: 4, plain: 5, lit: 6 } as const;

export const buildingFragment = /* glsl */ `
  #ifdef MODEL
  #define ROOF 0.25
  #else
  #define ROOF 0.9
  #endif
  ${fog}
  ${photo}
  ${sunlight}
  uniform vec3 uTone[4]; uniform float uHelp; uniform float uShow; uniform vec3 uWalls[6]; uniform vec3 uRoofs[3]; uniform float uStorm; uniform vec3 uSky; uniform vec3 uMid;
  varying vec2 vWall; flat varying vec4 vBuild; varying vec3 vNormal2; varying vec3 vPos; varying float vDist;
  #ifdef PAINT
  flat varying vec3 vPaint;
  #endif
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  // How much of a pixel this wide falls between a and b in each repeat. Far away it settles on the average, so walls never shimmer.
  float upTo(float x, float a, float b) { return floor(x) * (b - a) + clamp(fract(x) - a, 0.0, b - a); }
  float band(float x, float a, float b, float w) { w = max(w, 0.001); return (upTo(x + w * 0.5, a, b) - upTo(x - w * 0.5, a, b)) / w; }
  void main() {
    float seed = vBuild.x, kind = vBuild.y, facade = vBuild.z, tall = vBuild.w;
    vec3 n = normalize(vNormal2), eye = normalize(cameraPosition - vPos);
    bool roof = vWall.y < 0.0;
    // The back of a parapet, seen across the roof.
    bool inner = !roof && dot(n, eye) < 0.0;
    if (inner) n = -n;
    float sun = max(dot(n, uSun), 0.0) * (1.0 - uStorm * 0.75);
    #ifdef PHOTO
    if (sun > 0.0) sun *= reached(vPos, n);
    #endif
    float pick = hash(vec3(seed, 1.7, 4.2));
    vec3 paint = roof ? uRoofs[0] : uWalls[0];
    if (roof) { for (int i = 1; i < 3; i++) if (pick * 3.0 >= float(i)) paint = uRoofs[i]; }
    else { for (int i = 1; i < 6; i++) if (pick * 6.0 >= float(i)) paint = uWalls[i]; }
    paint *= 0.93 + 0.14 * hash(vec3(seed, 8.1, 2.6));
    // Towers are mostly stone, concrete and metal, rarely brick.
    if (!roof) paint = mix(paint, vec3(1.03, 1.0, 0.95) * (dot(paint, vec3(0.3, 0.59, 0.11)) * 0.7 + 0.2), smoothstep(40.0, 75.0, tall) * 0.8);
    if (facade > 3.5 && facade < 4.5) paint = vec3(0.60, 0.61, 0.62) * (0.85 + 0.3 * pick);
    bool known = false;
    #ifdef PAINT
    known = vPaint.x >= 0.0;
    // Recorded colors are often stronger than the real thing.
    if (known) paint = mix(vPaint, vec3(dot(vPaint, vec3(0.3, 0.59, 0.11))), 0.25);
    #endif

    vec3 glass = vec3(0.0);
    float pane = 0.0, lamp = 0.0;
    if (roof) {
      #ifdef PHOTO
      // Low roofs show the real one. Photos lean on tall buildings, so those keep a typical roof.
      if (!known && facade < 3.5 && n.y > ROOF) paint = mix(paint, fromAbove(vPos.xz), uPhoto * uTown * 0.92 * (1.0 - smoothstep(26.0, 48.0, tall)));
      #endif
      // Weathering, which fades before it could shimmer.
      float close = 1.0 - smoothstep(500.0, 1800.0, vDist);
      paint *= 1.0 + close * (facade > 2.5 && facade < 3.5 ? 0.0 : 0.045) * sin(vPos.x * 0.31 + 2.0 * sin(vPos.z * 0.17 + seed)) * sin(vPos.z * 0.27 + seed);
      paint = mix(paint, vec3(1.14, 1.13, 1.12), uSnow * 0.92);
    } else if (inner) paint *= 0.9;
    else if (facade > 3.5) {
      float w = fwidth(vWall.y / 0.6);
      if (facade < 4.5) paint *= 1.0 - 0.3 * band(vWall.y / 0.6, 0.0, 0.45, w);
    } else {
      // Taller buildings have a higher ground floor. The rest divides into whole floors under the parapet.
      float base = tall > 12.0 ? 4.6 : 0.0, top = tall > 7.0 ? 1.2 : 0.3;
      float span = max(2.6, tall - base - top), floors = max(1.0, floor(span / 3.5 + 0.5));
      vec2 at = vec2(vWall.x, (vWall.y - base) / span * floors);
      vec2 px = fwidth(at);
      float near = 1.0 - smoothstep(0.35, 0.9, max(px.x, px.y));
      vec4 hole = facade < 0.5 ? vec4(0.27, 0.73, 0.28, 0.80) : facade < 1.5 ? vec4(0.035, 0.965, 0.0, 1.0) : facade < 2.5 ? vec4(0.02, 0.98, 0.36, 0.86) : vec4(0.2, 0.8, 0.0, 1.0);
      float body = smoothstep(-0.02, 0.02, at.y) * (1.0 - smoothstep(floors - 0.02, floors + 0.02, at.y));
      pane = band(at.x, hole.x, hole.y, px.x) * band(at.y, hole.z, hole.w, px.y) * body;

      // Glass takes its color from the sky it faces, brighter toward the top and at a glancing angle.
      float tint = hash(vec3(seed, 5.3, 9.4));
      glass = tint < 0.35 ? vec3(0.21, 0.29, 0.36) : tint < 0.6 ? vec3(0.23, 0.30, 0.31) : tint < 0.8 ? vec3(0.17, 0.20, 0.24) : vec3(0.34, 0.44, 0.52);
      if (known && facade > 0.5 && facade < 1.5) glass = mix(glass, paint * vec3(0.56, 0.64, 0.70), 0.75);
      float rise = clamp(vWall.y / max(tall, 30.0), 0.0, 1.0), graze = pow(1.0 - max(dot(n, eye), 0.0), 3.0);
      vec3 mirrored = mix(mix(uHorizon, uMid, smoothstep(0.0, 0.55, rise)), uSky, smoothstep(0.5, 1.1, rise) * (1.0 - uStorm));
      mirrored = mix(mirrored, uHorizon * 0.95, uStorm * 0.6);
      vec2 cell = floor(at);
      float odd = hash(vec3(cell, seed));
      glass = mix(glass, mirrored, (facade > 0.5 && facade < 1.5 ? 0.34 : 0.2) + 0.45 * graze + (odd - 0.5) * 0.22 * near);
      glass += uGlare * vec3(1.0, 0.965, 0.933) * pow(max(dot(reflect(-eye, n), normalize(uDisc * vec3(1.0, 0.8333, 1.0))), 0.0), 10.0) * 0.35 * (1.0 - uStorm);
      // The slab edge behind the glass, at every floor.
      if (facade > 0.5 && facade < 1.5) glass *= 1.0 - 0.3 * band(at.y, 0.0, 0.24, px.y);
      if (facade > 2.5) glass = mix(glass, paint * 0.62, band(at.y, 0.0, 0.32, px.y));
      // Blinds drawn in some windows, and a lamp on in a few.
      vec2 within = fract(at);
      if (hash(vec3(cell.yx, seed + 6.0)) > 0.72) glass = mix(glass, vec3(0.70, 0.68, 0.63), near * (facade > 0.5 && facade < 1.5 ? 0.2 : 0.45) * smoothstep(0.5, 0.54, within.y));
      if (hash(vec3(cell.yx, seed + 3.0)) > 0.982) glass = mix(glass, vec3(0.93, 0.80, 0.60), near * 0.6);
      // After dark, some buildings are busier than others, and some floors are empty. Further away, windows join into larger patches, so a tower always sparkles instead of blurring.
      if (uNight > 0.0) {
        float busy = 0.12 + 0.4 * hash(vec3(seed, 3.3, 7.7)), lod = max(0.0, log2(max(px.x, px.y) * 2.2)), step0 = floor(lod);
        for (int i = 0; i < 2; i++) {
          float size = exp2(step0 + float(i)); vec2 patch2 = floor(at / size);
          float share = busy * (hash(vec3(patch2.y, seed, 1.1)) > 0.3 ? 1.25 : 0.4), one = step(1.0 - share, hash(vec3(patch2.yx, seed + 3.0))) * (0.55 + 0.45 * hash(vec3(patch2, seed)));
          lamp += (i == 0 ? 1.0 - fract(lod) : fract(lod)) * mix(busy * 0.45, one, 1.0 / (1.0 + 0.3 * (step0 + float(i))));
        }
      }
      // Windows sit back from the wall, so its edge shades them.
      if (facade < 0.5 || facade > 1.5) glass *= 1.0 - near * 0.45 * max(smoothstep(hole.w - 0.13, hole.w, within.y) * step(hole.w, 0.95), 1.0 - smoothstep(hole.x, hole.x + 0.09, within.x));
      // A sill or slab line catches the light under each row.
      if (facade < 0.5 || (facade > 1.5 && facade < 2.5)) paint *= 1.0 + 0.12 * band(at.y, hole.z - 0.09, hole.z, px.y) - 0.10 * band(at.y, 0.0, 0.06, px.y);
      if (facade > 0.5 && facade < 1.5) paint = mix(paint, vec3(0.55, 0.60, 0.64), known ? 0.2 : 0.75);

      // Shopfronts and lobbies along the street.
      if (base > 0.0 && vWall.y < base) {
        float w = fwidth(vWall.y), shop = band(vWall.x * 0.5, 0.06, 0.94, px.x * 0.5) * smoothstep(0.5 - w, 0.5 + w, vWall.y) * (1.0 - smoothstep(3.6 - w, 3.6 + w, vWall.y));
        pane = shop;
        glass = mix(vec3(0.17, 0.20, 0.23), vec3(0.80, 0.66, 0.46), 0.42 * hash(vec3(floor(vWall.x * 0.5), seed, 2.0)) * near);
        lamp = 0.3 + 0.6 * hash(vec3(floor(vWall.x * 0.5), seed, 2.0));
      }
      // A cap along the top, with its shadow just below.
      float w = fwidth(vWall.y), cap = smoothstep(tall - top - w, tall - top + w, vWall.y);
      paint *= 1.0 + 0.10 * cap;
      paint *= 1.0 - 0.16 * smoothstep(tall - top - 0.7 - w, tall - top - 0.1, vWall.y) * (1.0 - cap);
    }

    // The "needs help" view tints each building by how much is known about it.
    vec3 tone = uTone[0];
    for (int i = 1; i < 4; i++) if (kind > float(i) - 0.5) tone = uTone[i];
    paint = mix(paint, tone, uHelp * (roof ? 0.8 : 0.6)); glass = mix(glass, tone, uHelp * 0.35);

    vec3 ambient = uShade * mix(vec3(0.50, 0.54, 0.62), vec3(0.64, 0.68, 0.75), 0.5 + 0.5 * n.y);
    vec3 light = ambient + uBeam * sun * 0.62;
    vec3 lit = mix(paint * light, glass * (0.72 * uShade + 0.34 * light), pane);
    // Ceiling lights are brighter than the floor beneath them.
    lamp *= 0.72 + 0.4 * smoothstep(0.0, 1.0, fract(max(vWall.y, 0.0) / 3.5));
    float warm = hash(vec3(seed, 2.9, 5.1));
    vec3 lamps = mix(vec3(1.0, 0.72, 0.40), vec3(0.86, 0.90, 0.92), warm * warm) * lamp * pane * uNight;
    // Walls darken near the street, where less sky reaches them.
    #ifdef HILLS
    float over = roof || (facade > 3.5 && facade < 4.5) ? tall : vWall.y;
    #else
    float over = vPos.y;
    #endif
    lit *= mix(0.72, 1.0, smoothstep(0.0, 14.0, over));
    // Street lamps wash the lowest floors.
    if (!roof) lit += paint * vec3(0.55, 0.36, 0.19) * uNight * exp(-max(over, 0.0) / 7.0) * (1.0 - pane);
    // Floodlights on the crowns of some tall towers.
    if (!roof && tall > 90.0 && pick > 0.5) lit += mix(vec3(1.0, 0.84, 0.62), vec3(0.80, 0.88, 1.0), step(0.8, pick)) * (0.25 + paint) * uNight * 0.55 * smoothstep(tall - 16.0, tall, vWall.y);
    // A landmark whose whole frame is lit after dark, in the same light as its detailed version.
    if (facade > 5.5) lit = mix(lit, mix(paint, vec3(1.0, 0.76, 0.46), 0.42) * (0.78 + 0.37 * abs(n.x * 0.8 + n.z * 0.6)), uNight);
    gl_FragColor = vec4(haze(lit, vDist) + lamps * (1.0 - smoothstep(uFar * 0.5, uFar * 1.6, vDist)), uShow);
  }
`;

export const flatVertex = /* glsl */ `
  varying vec3 vPos; varying float vDist;
  void main() {
    vPos = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

// Far water mirrors the sky near the horizon when it is seen from low down, and shows its own color from above. The sea and the rivers painted on the ground share this, so they match.
const water = /* glsl */ `
  vec3 mirrored(vec3 c, vec3 at, float far) {
    float low = 1.0 - clamp(normalize(cameraPosition - at).y, 0.0, 1.0);
    return mix(c, uHorizon, smoothstep(150.0, 2200.0, far) * 0.55 * low * low * low * low);
  }
`;

export const flatFragment = /* glsl */ `
  ${fog}
  ${water}
  ${photo}
  uniform vec3 uColor; uniform float uWater; uniform float uLamp; uniform float uTime;
  varying vec3 vPos; varying float vDist;
  void main() {
    vec3 c = uColor;
    if (uWater > 0.5) {
      float w = sin(vPos.x * 0.055 + uTime * 0.5) * sin(vPos.z * 0.11 - uTime * 0.7) + 0.6 * sin(vPos.x * 0.021 - vPos.z * 0.05 + uTime * 0.35);
      float fade = 1.0 - smoothstep(300.0, 1400.0, vDist);
      c += vec3(0.32, 0.33, 0.32) * smoothstep(0.75, 1.5, w) * 0.4 * fade;
      c = mirrored(c * uGround, vPos, vDist);
    }
    #ifdef PHOTO
    if (uWater < 0.5) {
      float seen = uPhoto * (1.0 - smoothstep(0.89 * uWidth.z, 0.992 * uWidth.z, max(abs(vPos.x), abs(vPos.z))));
      vec3 real = fromAbove(vPos.xz);
      // Fine grain up close, where the photo runs out of detail.
      float grain = fract(sin(dot(floor(vPos.xz * 2.5), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      real *= 1.0 + 0.07 * grain * (1.0 - smoothstep(150.0, 420.0, vDist));
      c = mix(c, real, seen * (uColor.g > uColor.r * 1.05 ? 1.0 : uTown));
    }
    #endif
    if (uWater < 0.5) {
      c = mix(c, vec3(0.90, 0.92, 0.95), uSnow * 0.8) * uGround;
      c += uLamp * uNight * vec3(0.30, 0.17, 0.07);
    } else {
      // Broad, faint variation, so open ground doesn't look like one sheet of paper.
      c *= 1.0 + 0.045 * sin(vPos.x * 0.021 + 1.3 * sin(vPos.z * 0.013)) * sin(vPos.z * 0.027 + sin(vPos.x * 0.017));
    }
    #ifdef EDGE
    c = mix(c, uHorizon, smoothstep(EDGE * 0.68, EDGE * 0.98, max(abs(vPos.x), abs(vPos.z))));
    #endif
    gl_FragColor = vec4(haze(c, vDist), 1.0);
  }
`;

/** Hills: the photo, or the map's own colors before it arrives, lit by slope and shaded by the buildings on them. */
export const terrainVertex = /* glsl */ `
  varying vec3 vPos; varying vec3 vNormal2; varying float vDist;
  void main() {
    vPos = position; vNormal2 = normal;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const terrainFragment = /* glsl */ `
  ${fog}
  ${water}
  ${photo}
  ${sunlight}
  #ifdef TUNNELS
  uniform vec4 uEntry[TUNNELS], uExit[TUNNELS];
  #endif
  #ifdef PITS
  uniform vec4 uPit[PITS], uPitBox;
  #endif
  uniform sampler2D uPaint; uniform vec3 uWaterColor; uniform vec3 uRoadColor; uniform float uHalf; uniform float uStorm;
  varying vec3 vPos; varying vec3 vNormal2; varying float vDist;
  #ifdef ROCK
  uniform vec3 uRock;
  #endif
  #ifdef CLIFFS
  float dots(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dots(i), dots(i + vec2(1.0, 0.0)), f.x), mix(dots(i + vec2(0.0, 1.0)), dots(i + vec2(1.0, 1.0)), f.x), f.y); }
  float rough(vec2 p) { return soft(p) * 0.5 + soft(p * 2.1 + 5.0) * 0.27 + soft(p * 4.3 + 11.0) * 0.15 + soft(p * 8.9 + 17.0) * 0.08; }
  /** Granite seen from the side, at a spot along the wall and up it: broad stains, streaks that water left, and ledges. */
  float granite(vec2 p, float d) {
    // Bent a little everywhere, so no line is ever straight.
    vec2 q = p + 26.0 * (vec2(rough(p / 90.0), rough(p / 90.0 + 40.0)) - 0.5);
    float broad = rough(q / vec2(150.0, 230.0)), streak = rough(q / vec2(17.0, 330.0) + 31.0), slab = rough(q / vec2(60.0, 38.0) + 3.0);
    float near = 1.0 - smoothstep(500.0, 2600.0, d), fine = rough(q / vec2(5.0, 11.0)) - 0.5;
    return 0.66 + 0.56 * broad - 0.30 * smoothstep(0.52, 0.72, streak) * smoothstep(0.35, 0.6, broad) + 0.26 * (slab - 0.5) + 0.34 * fine * near;
  }
  #endif
  void main() {
    #ifdef TUNNELS
    for (int i = 0; i < TUNNELS; i++) {
      vec4 a = uEntry[i], b = uExit[i];
      vec2 axis = b.xy - a.xy, p = vPos.xz - a.xy;
      float len = length(axis), t = dot(p, axis) / (len * len);
      float height = vPos.y - mix(a.z, b.z, t);
      if (t * len > -APPROACH && (t - 1.0) * len < APPROACH &&
          abs(dot(p, vec2(axis.y, -axis.x))) < a.w * len && height > -1.0 && height < b.w) discard;
    }
    #endif
    #ifdef PITS
    if (vPos.x > uPitBox.x && vPos.z > uPitBox.y && vPos.x < uPitBox.z && vPos.z < uPitBox.w) {
      bool open = false;
      for (int i = 0; i < PITS; i++) {
        vec4 s = uPit[i];
        if ((s.y > vPos.z) != (s.w > vPos.z) && vPos.x < (s.z - s.x) * (vPos.z - s.y) / (s.w - s.y) + s.x) open = !open;
      }
      if (open) discard;
    }
    #endif
    #ifdef TILED
    vec4 plain = texture2D(uPaint, onTile(vPos.xz));
    #else
    vec4 plain = texture2D(uPaint, vec2(vPos.x, -vPos.z) / (2.0 * uHalf) + 0.5);
    #endif
    if (plain.a < 0.5) discard;
    vec3 n = normalize(vNormal2), c = plain.rgb;
    vec3 real = fromAbove(vPos.xz);
    float grain = fract(sin(dot(floor(vPos.xz * 2.5), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    #ifndef CLIFFS
    real *= 1.0 + 0.07 * grain * (1.0 - smoothstep(150.0, 420.0, vDist));
    #else
    float wild = 1.0;
    #ifndef COUNTRY
    // In a city, only what is green in the photo.
    wild = smoothstep(0.98, 1.12, real.g / max(max(real.r, real.b), 0.001));
    #endif
    #ifdef ROCK
    // Snow is smooth, and stays on walls where the photo shows it.
    float white = smoothstep(0.34, 0.62, min(real.r, real.g));
    // Sunlit snow keeps some room below pure white, so its shape shows.
    real *= 1.0 - 0.13 * white;
    vec3 snowy = real;
    wild = 1.0 - 0.85 * white;
    #endif
    // Blades and clumps of grass, close up.
    real *= 1.0 + wild * (0.55 * (rough(vPos.xz * 3.0) - 0.5) + 0.3 * (rough(vPos.xz * 0.7) - 0.5)) * (1.0 - smoothstep(20.0, 160.0, vDist));
    // A photo from above is only a smear on a wall, so steep rock is drawn, in the color the photo has around it.
    float steep = n.y;
    #ifndef COUNTRY
    // City ground is coarser, so the foot of a rock face is broken up, or it would follow the triangles.
    steep += 0.34 * (rough(vPos.xz / 14.0) - 0.5);
    #endif
    float wall = 1.0 - smoothstep(0.42, 0.66, steep);
    // Brush, stones and grass, where the photo runs out of detail.
    real *= 1.0 + wild * (0.42 * (rough(vPos.xz / 3.5) - 0.5) + 0.34 * (rough(vPos.xz / 16.0 + 9.0) - 0.5)) * (1.0 - smoothstep(700.0, 3200.0, vDist));
    if (wall > 0.0) {
      vec3 around = texture2D(uPhotoFar, vec2(vPos.x, -vPos.z) / (2.0 * uWidth.z) + 0.5, 4.0).rgb;
      vec2 side = abs(n.xz) / max(0.001, abs(n.x) + abs(n.z));
      float rock = granite(vPos.zy, vDist) * side.x + granite(vPos.xy, vDist) * side.y;
      #ifdef ROCK
      real = mix(real, mix(mix(uRock, real, 0.45) * rock, snowy * (0.86 + 0.14 * rock), white), wall * 0.9);
      #else
      real = mix(real, mix(vec3(0.74, 0.71, 0.66), around, 0.3) * rock, wall * 0.9);
      #endif
    }
    #endif
    // Rivers and lakes are painted in one color, which tells them apart. A photo of one is often murky, so it keeps only some of it.
    float dry = smoothstep(0.02, 0.07, distance(plain.rgb, uWaterColor));
    #ifdef CLIFFS
    // Water on a wall is a waterfall, which is drawn on its own.
    dry = max(dry, wall);
    #endif
    c = mix(c, mix(mix(real, uWaterColor, 0.6), real, dry), uPhoto * mix(uTown, 0.4 + 0.6 * uTown, max(1.0 - dry, smoothstep(1.02, 1.12, plain.g / max(plain.r, 0.001)))));
    // Snow settles on land.
    c = mix(c, vec3(0.90, 0.92, 0.95), uSnow * 0.8 * dry);
    // Slopes that face the sun are brighter, which is what makes a hill look like one.
    float facing = dot(n, uSun) / uSun.y;
    c *= mix(1.0, clamp(facing, 0.45, 1.4), 0.55 * (1.0 - uStorm * 0.6));
    c = mix(c, vec3(0.13, 0.16, 0.24), uDark * (1.0 - uStorm * 0.8) * (1.0 - reached(vPos, n))) * uGround;
    c = mix(mirrored(c, vPos, vDist), c, dry);
    #ifndef COUNTRY
    c += (1.0 - smoothstep(0.015, 0.05, distance(plain.rgb, uRoadColor))) * uNight * vec3(0.30, 0.17, 0.07);
    #endif
    gl_FragColor = vec4(haze(c, vDist), 1.0);
  }
`;

/** The country beyond a mountain map's edge, seen only from far away. */
export const beyondFragment = /* glsl */ `
  ${fog}
  uniform sampler2D uBeyond; uniform float uSeen; uniform vec3 uWild; uniform float uHalf; uniform float uStorm;
  varying vec3 vPos; varying vec3 vNormal2; varying float vDist;
  void main() {
    #ifdef SHORE
    if (vPos.y < SHORE) discard;
    #endif
    vec3 c = mix(uWild, texture2D(uBeyond, vec2(vPos.x, -vPos.z) / (2.0 * uHalf) + 0.5).rgb, uSeen);
    c = mix(c, vec3(0.90, 0.92, 0.95), uSnow * 0.8);
    c *= mix(1.0, clamp(dot(normalize(vNormal2), uSun) / uSun.y, 0.45, 1.4), 0.55 * (1.0 - uStorm * 0.6)) * uGround;
    #ifdef EDGE
    // In clear air the far edge would show, so it fades into the sky.
    c = mix(c, uHorizon, smoothstep(EDGE * 0.68, EDGE * 0.98, max(abs(vPos.x), abs(vPos.z))));
    #endif
    gl_FragColor = vec4(haze(c, vDist), 1.0);
  }
`;

export const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const skyFragment = /* glsl */ `
  ${day}
  uniform vec3 uSky; uniform vec3 uMid; uniform vec3 uHorizon; uniform float uStorm;
  varying vec3 vDir;
  void main() {
    float up = vDir.y;
    vec3 c = mix(uHorizon, mix(uMid, uHorizon * 0.88, uStorm), smoothstep(-0.01, 0.12, up));
    c = mix(c, mix(uSky, uHorizon * 0.68, uStorm), smoothstep(0.08, 0.4, up));
    float sun = max(dot(vDir, uDisc), 0.0);
    c += uGlare * (pow(sun, 60.0) * 0.35 + pow(sun, 6.0) * 0.12) * (1.0 - uStorm);
    // The moon, and stars that thin out toward the city's glow.
    float dusk = smoothstep(0.6, 1.0, uNight) * (1.0 - uStorm);
    if (dusk > 0.0) {
      vec3 at = vDir * 170.0, cell = floor(at);
      float star = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      c += vec3(0.85, 0.9, 1.0) * step(0.9965, star) * (star - 0.9965) * 285.0 * (1.0 - smoothstep(0.1, 0.45, length(fract(at) - 0.5))) * smoothstep(0.05, 0.4, up) * dusk;
      c = mix(c, vec3(0.93, 0.94, 0.90), smoothstep(0.99972, 0.9998, sun) * dusk);
    }
    // A little noise hides the bands a slow gradient would show.
    c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
    gl_FragColor = vec4(c, 1.0);
  }
`;

/** Round soft lights: cars and ballpark floodlights. */
export const lightVertex = /* glsl */ `
  attribute vec3 aColor; attribute float aSize;
  uniform float uScale; uniform float uFade;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vColor = aColor * (1.0 - smoothstep(uFade * 0.25, uFade, -mv.z));
    gl_PointSize = clamp(aSize * uScale / -mv.z, 1.5, 260.0);
    gl_Position = projectionMatrix * mv;
  }
`;

export const lightFragment = /* glsl */ `
  uniform float uLevel;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 2.2);
    gl_FragColor = vec4(vColor * uLevel, a * uLevel);
  }
`;

/** Rain or snow in a box around the view. */
export const fallVertex = /* glsl */ `
  attribute float aEnd;
  uniform float uTime; uniform float uSpeed; uniform float uLength; uniform float uDrift; uniform float uScale;
  void main() {
    vec3 p = position;
    p.y = mod(p.y - uTime * uSpeed, 320.0);
    p.x += sin(uTime * 0.6 + position.z) * uDrift - p.y * 0.12 + aEnd * uLength * 0.12;
    p.y += aEnd * uLength;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp(2.0 * uScale / -mv.z, 1.5, 6.0);
    gl_Position = projectionMatrix * mv;
  }
`;

export const fallFragment = /* glsl */ `
  uniform float uLevel; uniform float uRound;
  void main() {
    if (uRound > 0.5 && length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(0.88, 0.93, 1.0, uLevel);
  }
`;

/** Every building flattened onto the ground along the sun's direction. */
export const shadowVertex = /* glsl */ `
  uniform vec3 uSun;
  varying float vDist;
  void main() {
    vec3 p = position;
    p.xz -= uSun.xz / uSun.y * p.y;
    p.y = 0.0;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

/** A tree: where it stands, how tall it is, and a number that varies its shape and color. */
const tree = /* glsl */ `
  attribute vec4 aTree;
  attribute vec3 aGround; // the ground's height there, and its slope east and south
  uniform float uGrown;
  vec3 stand(vec3 p, out mat2 turn) {
    float a = aTree.w * 43.0, wide = 0.85 + 0.4 * fract(aTree.w * 17.3);
    turn = mat2(cos(a), sin(a), -sin(a), cos(a));
    p.xz = turn * p.xz * wide;
    return p * aTree.z * uGrown + vec3(aTree.x, aGround.x, aTree.y);
  }
`;

export const treeVertex = /* glsl */ `
  ${tree}
  attribute float aLeaf;
  varying vec3 vPos; varying vec3 vNormal2; varying float vDist; varying float vLeaf; varying float vUp; varying float vSeed;
  void main() {
    mat2 turn;
    vPos = stand(position, turn);
    vNormal2 = normal; vNormal2.xz = turn * normal.xz;
    vLeaf = aLeaf; vUp = position.y; vSeed = fract(aTree.w * 91.7);
    vec4 mv = modelViewMatrix * vec4(vPos, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const treeFragment = /* glsl */ `
  ${fog}
  ${sunlight}
  uniform float uStorm;
  varying vec3 vPos; varying vec3 vNormal2; varying float vDist; varying float vLeaf; varying float vUp; varying float vSeed;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  void main() {
    vec3 n = normalize(vNormal2), eye = normalize(cameraPosition - vPos);
    float close = 1.0 - smoothstep(350.0, 1100.0, vDist), clump = noise(vPos * 1.5);
    // Leaves end raggedly, so the outline never looks like a ball.
    if (vLeaf > 0.5 && close > 0.0 && noise(vPos * 2.6 + 7.0) > 0.42 + 1.5 * abs(dot(n, eye)) + (1.0 - close)) discard;
    vec3 green = mix(vec3(0.22, 0.28, 0.15), vec3(0.34, 0.37, 0.21), vSeed);
    vec3 c = vLeaf > 0.5 ? green * (1.0 + close * (clump - 0.5) * 0.75) : vec3(0.34, 0.29, 0.24);
    c = mix(c, vec3(0.93, 0.95, 0.98), uSnow * smoothstep(-0.1, 0.6, n.y + (clump - 0.5) * 0.6) * 0.85);
    float sun = max(dot(n, uSun) * 0.75 + 0.25, 0.0) * (1.0 - uStorm * 0.75) * reached(vPos, n);
    c *= uShade * mix(vec3(0.50, 0.54, 0.62), vec3(0.64, 0.68, 0.75), 0.5 + 0.5 * n.y) + uBeam * sun * 0.72;
    c *= mix(0.62, 1.05, smoothstep(0.25, 0.85, vUp));
    gl_FragColor = vec4(haze(c, vDist), 1.0);
  }
`;

export const treeShadowVertex = /* glsl */ `
  ${tree}
  uniform vec3 uSun;
  varying float vDist;
  void main() {
    mat2 turn;
    vec3 p = stand(position, turn);
    // Slide along the sunlight until it meets the slope.
    vec2 ray = uSun.xz / uSun.y, off = p.xz - aTree.xy;
    p.xz -= ray * (p.y - aGround.x - dot(aGround.yz, off)) / max(0.3, 1.0 - dot(aGround.yz, ray));
    p.y = aGround.x + dot(aGround.yz, p.xz - aTree.xy) + (aGround.x == 0.0 ? 0.0 : 0.5);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const shadowFragment = /* glsl */ `
  uniform float uStorm; uniform float uFar; uniform float uDark; uniform vec3 uGround;
  varying float vDist;
  void main() { gl_FragColor = vec4(vec3(0.13, 0.16, 0.24) * uGround, uDark * (1.0 - uStorm * 0.8) * (1.0 - smoothstep(uFar * 0.4, uFar, vDist))); }
`;

/** Streets around a person. `aRoad` is how far across, how far from the nearest crossing, half the road's width, and how far along. */
export const streetVertex = /* glsl */ `
  attribute vec4 aRoad;
  varying vec4 vRoad; varying vec3 vPos; varying float vDist;
  void main() {
    vRoad = aRoad; vPos = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
export const streetFragment = /* glsl */ `
  ${fog}
  ${photo}
  ${sunlight}
  uniform float uWalk; uniform float uStorm;
  varying vec4 vRoad; varying vec3 vPos; varying float vDist;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
  // 1 between a and b, with edges one pixel soft.
  float within(float x, float a, float b) { float w = max(fwidth(x), 0.001); return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
  void main() {
    float across = vRoad.x, free = vRoad.y, half_ = vRoad.z, along = vRoad.w, off = abs(across), close = 1.0 - smoothstep(25.0, 90.0, vDist);
    float grain = (soft(vPos.xz * 9.0) - 0.5) * close + (soft(vPos.xz * 0.35) - 0.5) * 0.9;
    vec3 c;
    if (uWalk > 0.5) {
      c = vec3(0.60, 0.59, 0.57) * (1.0 + 0.10 * grain);
      // Slabs, and a lighter curb along the road.
      vec2 slab = vec2(off - half_, along) / 1.8;
      c *= 1.0 + 0.06 * (hash(floor(slab)) - 0.5) * close;
      c *= 1.0 - 0.16 * close * max(within(fract(slab.x), 0.0, 0.02), within(fract(slab.y), 0.0, 0.02));
      c = mix(c, vec3(0.71, 0.70, 0.67), within(off - half_, 0.0, 0.32));
    } else {
      c = vec3(0.245, 0.250, 0.262) * (1.0 + 0.22 * grain);
      c *= 1.0 - 0.28 * smoothstep(half_ - 0.55, half_, off) * step(0.0, free);
      float worn = 0.72 + 0.28 * soft(vPos.xz * 3.0), line = 0.0;
      // Dashes between lanes, which stop before a crossing.
      if (half_ >= 4.0) line = max(line, within(off, -1.0, 0.07) * within(fract(along / 9.0), 0.0, 0.34) * step(7.0, free));
      if (half_ >= 6.4) line = max(line, within(abs(off - half_ * 0.5), -1.0, 0.07) * within(fract(along / 9.0), 0.0, 0.34) * step(7.0, free));
      if (half_ >= 3.0) {
        line = max(line, within(free, 1.0, 4.0) * within(fract(across / 1.3), 0.25, 0.75) * step(off, half_ - 0.5));
        line = max(line, within(free, 5.2, 5.6) * step(off, half_ - 0.4));
      }
      c = mix(c, vec3(0.80, 0.80, 0.77), line * worn * 0.85);
    }
    c = mix(c, vec3(0.90, 0.92, 0.95), uSnow * (uWalk > 0.5 ? 0.85 : 0.55));
    c *= 1.0 - 0.18 * uStorm * (1.0 - uSnow);
    #ifdef HILLS
    c = mix(c, c * vec3(0.62, 0.64, 0.69), (1.0 - uStorm * 0.8) * (1.0 - reached(vPos, vec3(0.0, 1.0, 0.0))) * smoothstep(0.0, 0.3, uDark));
    #endif
    // Lamplight pools on the street after dark.
    c = c * uGround + c * uNight * vec3(0.62, 0.42, 0.22) * (0.6 + 0.4 * cos(along * 0.2417));
    gl_FragColor = vec4(haze(c, vDist), 1.0 - smoothstep(210.0, 270.0, vDist));
  }
`;

export const carVertex = /* glsl */ `
  varying vec3 vColor; varying vec3 vN; varying float vUp; varying float vEnd; varying float vDist; varying vec3 vAt;
  void main() {
    vColor = instanceColor; vAt = position;
    vN = normalize(mat3(instanceMatrix) * normal);
    vUp = position.y; vEnd = normal.z;
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const carFragment = /* glsl */ `
  ${day}
  uniform float uFar; uniform vec3 uHorizon;
  varying vec3 vColor; varying vec3 vN; varying float vUp; varying float vEnd; varying float vDist; varying vec3 vAt;
  void main() {
    // Dark glass around the upper half, body color on the roof and below.
    vec3 c = vN.y < 0.5 && vUp > 1.7 ? vec3(0.16, 0.19, 0.23) : vColor;
    c *= 0.62 * uShade + 0.45 * uBeam / vec3(1.0, 0.91, 0.76) * max(dot(vN, uSun), 0.0);
    #ifdef CLOSE
    if (vUp > 1.74 && vUp < 2.84) c = vec3(0.13, 0.16, 0.20) * (0.5 + 0.5 * uShade);
    // Tires, a bumper line, and lamps the size of real ones.
    if (vUp < 0.62 || abs(vAt.x) > 1.86) c = vec3(0.07) * (0.4 + uShade);
    bool lamp = abs(vEnd) > 0.5 && abs(vAt.x) > 1.05 && abs(vAt.x) < 1.75 && vUp > 1.05 && vUp < 1.5;
    if (lamp) c = vEnd > 0.0 ? vec3(0.85, 0.86, 0.84) : vec3(0.55, 0.08, 0.06);
    #else
    bool lamp = abs(vEnd) > 0.5 && vUp < 1.8;
    #endif
    // Headlights in front, tail lights behind.
    if (lamp) c = mix(c, vEnd > 0.0 ? vec3(1.0, 0.93, 0.78) : vec3(0.85, 0.10, 0.06), uNight);
    gl_FragColor = vec4(mix(c, uHorizon, smoothstep(uFar * 0.32, uFar * 1.25, vDist)), 1.0);
  }
`;
