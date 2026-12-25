import { fog, sunlight } from "./shaders.ts";

export const nearVertex = /* glsl */ `
  attribute vec4 aColor; attribute vec2 aPicture; attribute float aKind;
  varying vec3 vPos; varying vec3 vNear; varying vec3 vNormal2; varying vec4 vColor2; varying vec2 vPicture; varying float vDist; flat varying int vKind; flat varying int vSpot;
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.0);
    vPos = at.xyz; vNear = position * modelMatrix[0][0]; vNormal2 = normal; vColor2 = aColor; vPicture = aPicture * 32.0;
    int kind = int(aKind + 0.5);
    vKind = kind & 15; vSpot = kind >> 4;
    vec4 mv = viewMatrix * at;
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

/** 0 stone blocks, 1 smooth stone, 2 brick, 3 slate and lead, 4 paint, 5 metal, 6 gold, 7 dull things, 8 glass, 9 lamps, 10 a picture that is lit after dark, 11 any other picture. */
export const nearFragment = /* glsl */ `
  ${fog}
  ${sunlight}
  uniform vec3 uTone[4]; uniform float uHelp; uniform float uStorm; uniform vec3 uSky; uniform vec3 uMid;
  uniform sampler2D uSheet; uniform sampler2D uOwnMap; uniform mat4 uOwnView; uniform float uOwnCell; uniform float uFoot;
  varying vec3 vPos; varying vec3 vNear; varying vec3 vNormal2; varying vec4 vColor2; varying vec2 vPicture; varying float vDist; flat varying int vKind; flat varying int vSpot;
  uniform vec4 uSpots[16];
  float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float own(vec3 p, vec3 n) {
    vec3 s = (uOwnView * vec4(p + n * uOwnCell * 1.6, 1.0)).xyz * 0.5 + 0.5;
    // Paving can reach far beyond the light shape that the shadow picture covers. Nothing there is in the landmark's own shadow.
    if (max(abs(s.x - 0.5), abs(s.y - 0.5)) > 0.495 || s.z > 1.0) return 1.0;
    vec2 size = vec2(textureSize(uOwnMap, 0)), at = s.xy * size - 0.5, f = fract(at);
    float open = 0.0;
    for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) open += (i == -1 ? 1.0 - f.x : i == 2 ? f.x : 1.0) * (j == -1 ? 1.0 - f.y : j == 2 ? f.y : 1.0) * step(s.z - 0.0006, texture2D(uOwnMap, (floor(at) + 0.5 + vec2(float(i), float(j))) / size).r);
    return open / 9.0;
  }
  void main() {
    vec3 n = normalize(vNormal2), eye = normalize(cameraPosition - vPos), paint = vColor2.rgb;
    // Which way the triangle itself faces decides which side is seen.
    vec3 flat2 = normalize(cross(dFdx(vPos), dFdy(vPos)));
    if (dot(flat2, eye) < 0.0) flat2 = -flat2;
    if (dot(n, flat2) < 0.0) n = -n;
    float open = clamp(vColor2.a * 255.0 / 248.0, 0.0, 1.0), px = max(length(dFdx(vNear)), length(dFdy(vNear))), rough = 0.9, shine = 0.0, lamp = 0.0, cover = 1.0;
    bool wall = abs(n.y) < 0.6;
    vec2 along = normalize(vec2(-n.z, n.x) + 1e-5), at = vec2(dot(vNear.xz, along), vNear.y);
    if (vKind >= 10) {
      // A picture can repeat. From far away it stays inside its own spot on the sheet.
      vec4 spot = uSpots[vSpot]; vec2 dx = dFdx(vPicture), dy = dFdy(vPicture); float wide = max(1.0, 8.0 * max(length(dx), length(dy)));
      vec4 c = textureGrad(uSheet, spot.xy + fract(vPicture) * spot.zw, dx * spot.zw / wide, dy * spot.zw / wide);
      // Smaller than that, a pattern would shimmer, so it fades to its average.
      float blur = smoothstep(1.0, 3.0, wide);
      if (blur > 0.0) {
        vec4 all = vec4(0.0);
        for (int i = 0; i < 16; i++) { vec4 one = textureGrad(uSheet, spot.xy + (vec2(float(i % 4), float(i / 4)) + 0.5) * 0.25 * spot.zw, vec2(spot.z * 0.125, 0.0), vec2(0.0, spot.w * 0.125)); all += vec4(one.rgb * one.a, one.a); }
        c = mix(c, vec4(all.rgb / max(all.a, 0.001), all.a / 16.0), blur);
      }
      // Up close the edge of a cutout is sharp. Far away a mesh lets part of the light through.
      cover = mix(clamp((c.a - 0.5) / max(fwidth(c.a), 0.001) + 0.5, 0.0, 1.0), c.a, max(blur, smoothstep(0.02, 0.1, max(length(dx), length(dy)))));
      if (cover < 0.05) discard;
      paint *= c.rgb; rough = 0.5; lamp = 0.9;
    } else if (vKind <= 3 || vKind == 7) {
      // Weather: broad patches, streaks under ledges, and a fine grain up close.
      float broad = noise(vNear * 0.21) * 0.6 + noise(vNear * 0.9) * 0.4, grain = 1.0 - smoothstep(0.03, 0.12, px);
      paint *= 0.95 + 0.2 * broad;
      // Limestone is warmer than the open sky makes it look.
      if (vKind < 2) paint = pow(paint, vec3(0.86)) * vec3(1.03, 1.0, 0.94);
      if (wall) paint *= 1.0 - 0.12 * smoothstep(0.55, 0.85, noise(vNear * vec3(1.1, 0.1, 1.1)));
      if (grain > 0.0) paint *= 1.0 + (noise(vNear * 11.0) - 0.5) * 0.16 * grain;
      if (wall && (vKind == 0 || vKind == 2)) {
        vec2 block = vKind == 0 ? vec2(1.1, 0.42) : vec2(0.225, 0.075);
        float row = floor(at.y / block.y), sharp = 1.0 - smoothstep(block.y * 0.16, block.y * 0.5, px);
        if (sharp > 0.0) {
          vec2 q = vec2(at.x / block.x + mod(row, 2.0) * 0.5, at.y / block.y), f = fract(q), gap = min(f, 1.0 - f) * block;
          float joint = 1.0 - smoothstep(0.0, max(block.y * 0.06, px * 1.2), min(gap.x, gap.y)), one = hash(vec3(floor(q.x), row, 5.0));
          paint *= 1.0 + (one - 0.5) * (vKind == 0 ? 0.13 : 0.36) * sharp;
          paint *= 1.0 - joint * 0.26 * sharp;
        }
      }
      if (vKind == 3) {
        float seam = fract(at.x / 0.6), sharp = 1.0 - smoothstep(0.08, 0.3, px);
        paint *= 1.0 - 0.2 * sharp * (1.0 - smoothstep(0.03, 0.09, min(seam, 1.0 - seam)));
        rough = 0.6; shine = 0.12;
      }
      // Rain washes what it reaches and leaves soot where it doesn't.
      paint *= mix(vec3(0.88, 0.86, 0.82), vec3(1.0), smoothstep(0.05, 0.5, open));
    } else if (vKind == 4) { rough = 0.35; shine = 0.14; paint *= 0.95 + 0.1 * noise(vNear * 0.8); }
    else if (vKind == 5) { rough = 0.4; shine = 0.4; }
    else if (vKind == 6) { rough = 0.3; shine = 0.55; paint *= 0.9 + 0.2 * noise(vNear * 1.3); }
    else if (vKind == 8) { rough = 0.08; shine = 0.5; vec3 room = floor(vNear * vec3(0.62, 0.3, 0.62) + n * 0.01); lamp = step(0.55, hash(room)) * (0.4 + 0.6 * hash(room + 7.0)); }
    else lamp = 1.0;
    paint = mix(paint, vec3(dot(paint, vec3(0.3, 0.59, 0.11))), 0.12);
    if (n.y > 0.35) paint = mix(paint, vec3(1.1), uSnow * 0.9 * open * smoothstep(0.35, 0.7, n.y));

    vec3 tone = uTone[3];
    paint = mix(paint, tone, uHelp * 0.6);

    float facing = max(dot(n, uSun), 0.0), sun = facing * (1.0 - uStorm * 0.75);
    if (sun > 0.0) {
      sun *= own(vPos, flat2);
      #ifdef PHOTO
      // Other buildings' shadows, looked up a little way out so the plain shape doesn't shade the detailed one.
      if (sun > 0.0) sun *= reached(vPos + uSun * 6.0, n);
      #endif
    }
    float sky = mix(0.5, 1.24, sqrt(open));
    vec3 ambient = uShade * mix(vec3(0.50, 0.52, 0.57), vec3(0.62, 0.67, 0.76), 0.5 + 0.5 * n.y) * sky;
    // Light the ground sends back up warms the underside of ledges.
    ambient += uBeam * vec3(0.10, 0.085, 0.06) * (0.5 - 0.5 * n.y) * open;
    vec3 lit = paint * (ambient + uBeam * sun * 0.68);
    // Pale stone in full sun keeps its joints and carving instead of turning white.
    lit = mix(lit, 0.72 + 0.3 * (1.0 - exp(-(lit - 0.72) / 0.3)), step(0.72, lit));
    if (shine > 0.0) {
      vec3 r = reflect(-eye, n), seen = r.y > 0.0 ? mix(mix(uHorizon, uMid, smoothstep(0.0, 0.3, r.y)), uSky, smoothstep(0.25, 0.8, r.y) * (1.0 - uStorm)) : mix(uHorizon, uGround * 0.35, smoothstep(0.0, 0.25, -r.y));
      float graze = pow(1.0 - max(dot(n, eye), 0.0), 4.0), much = clamp(shine + (1.0 - shine) * graze * (1.0 - rough), 0.0, 1.0) * mix(0.4, 1.0, open);
      bool metal = vKind == 5 || vKind == 6;
      lit = mix(lit, seen * (metal ? paint * 1.35 : vec3(0.85)), much * (metal ? 0.8 : 0.7));
      lit += uGlare * (metal ? paint : vec3(1.0)) * pow(max(dot(r, normalize(uDisc)), 0.0), mix(160.0, 12.0, rough)) * step(0.001, sun) * shine * 1.3 * (1.0 - uStorm);
    }
    float over = vPos.y - uFoot;
    lit *= mix(0.82, 1.0, smoothstep(0.0, 8.0, over));
    // After dark: lit windows and lamps, and floodlights from below.
    if (uNight > 0.0) {
      vec3 warm = vec3(1.0, 0.76, 0.46);
      if (vKind == 10) lit = mix(lit, paint * vec3(1.0, 0.95, 0.82), uNight * lamp);
      else if (vKind == 9) lit = mix(lit, mix(paint, warm, 0.42) * (0.78 + 0.37 * abs(n.x * 0.8 + n.z * 0.6)), uNight);
      else if (vKind == 8) lit += warm * lamp * uNight * 0.7;
      else lit += paint * vec3(1.0, 0.72, 0.42) * uNight * (0.22 + 0.5 * exp(-max(over, 0.0) / 22.0)) * mix(0.35, 1.0, open) * (0.65 - 0.35 * n.y);
    }
    gl_FragColor = vec4(haze(lit, vDist), cover);
  }
`;
