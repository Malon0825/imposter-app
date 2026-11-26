// Canvas-drawn textures for the 3D mockup: felt, wood, name placards and
// power-card faces. Drawn with the app's own web fonts, so call after
// document.fonts.ready.
import * as THREE from "three";

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function toTexture(c: HTMLCanvasElement, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
  }
  return t;
}

/** Green baize with fibre noise and a lamp-shaped falloff baked in. */
export function feltTexture() {
  const [c, g] = canvas(1024, 1024);
  g.fillStyle = "#24402c";
  g.fillRect(0, 0, 1024, 1024);
  const img = g.getImageData(0, 0, 1024, 1024);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 22;
    img.data[i] += n;
    img.data[i + 1] += n * 1.1;
    img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const v = g.createRadialGradient(512, 512, 120, 512, 512, 520);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.55)");
  g.fillStyle = v;
  g.fillRect(0, 0, 1024, 1024);
  // A worn inner ring, like a betting line.
  g.strokeStyle = "rgba(214,245,107,0.10)";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(512, 512, 330, 0, Math.PI * 2);
  g.stroke();
  return toTexture(c);
}

/** Dark floorboards that fall into the fog. */
export function floorTexture() {
  const [c, g] = canvas(512, 512);
  for (let i = 0; i < 8; i++) {
    const l = 14 + Math.random() * 6;
    g.fillStyle = `hsl(28 22% ${l}%)`;
    g.fillRect(0, i * 64, 512, 64);
    g.fillStyle = "rgba(0,0,0,.5)";
    g.fillRect(0, i * 64, 512, 2);
    for (let k = 0; k < 40; k++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
      g.fillRect(0, i * 64 + Math.random() * 64, 512, 1);
    }
  }
  return toTexture(c, 6);
}

export type Seat = { name: string; points: number; tone: string };

/** A kraft tent card: initials, name and points, typewriter labels. */
export function placardTexture(p: Seat, n: number) {
  const [c, g] = canvas(512, 320);
  g.fillStyle = "#e8d9bc";
  g.fillRect(0, 0, 512, 320);
  for (let k = 0; k < 2500; k++) {
    g.fillStyle = `rgba(80,60,30,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * 512, Math.random() * 320, 2, 2);
  }
  g.strokeStyle = "#cdb98f";
  g.lineWidth = 6;
  g.strokeRect(10, 10, 492, 300);
  // Initials avatar
  g.fillStyle = p.tone;
  g.beginPath();
  g.arc(108, 160, 72, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#141916";
  g.font = "700 64px 'DM Sans Variable'";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(p.name.slice(0, 1), 108, 164);
  g.textAlign = "left";
  g.fillStyle = "#3b3326";
  g.font = "26px 'Special Elite'";
  g.fillText(`SUSPECT NO. ${String(n).padStart(2, "0")}`, 205, 96);
  g.fillStyle = "#1d1a14";
  g.font = "700 64px 'DM Sans Variable'";
  g.fillText(p.name, 203, 160);
  g.fillStyle = "#3b3326";
  g.font = "30px 'Special Elite'";
  g.fillText(`${p.points} PTS`, 205, 226);
  return toTexture(c);
}

const tierColour = { common: "#b4c8ad", rare: "#d6f56b", golden: "#e9c46a" } as const;

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, lh: number) {
  let line = "";
  for (const word of text.split(" ")) {
    const t = line ? `${line} ${word}` : word;
    if (g.measureText(t).width > w && line) {
      g.fillText(line, x, y);
      y += lh;
      line = word;
    } else line = t;
  }
  if (line) g.fillText(line, x, y);
}

/** A power card face: tier frame, engraved art, name and ability text. */
export function cardFaceTexture(
  art: HTMLImageElement,
  name: string,
  text: string,
  tier: "common" | "rare" | "golden",
) {
  const W = 600,
    H = 840;
  const [c, g] = canvas(W, H);
  g.fillStyle = "#171a18";
  g.fillRect(0, 0, W, H);
  const col = tierColour[tier];
  if (tier === "golden") {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, "#a87a22");
    gr.addColorStop(0.45, "#f8e6a6");
    gr.addColorStop(1, "#a87a22");
    g.strokeStyle = gr;
  } else g.strokeStyle = col;
  g.lineWidth = 14;
  g.strokeRect(14, 14, W - 28, H - 28);
  g.lineWidth = 2;
  g.strokeRect(34, 34, W - 68, H - 68);
  // Art
  const aw = 440,
    ah = (art.height / art.width) * aw;
  g.drawImage(art, (W - aw) / 2, 70, aw, Math.min(ah, 440));
  g.fillStyle = col;
  g.font = "24px 'Special Elite'";
  g.textAlign = "center";
  g.fillText(tier.toUpperCase(), W / 2, 548);
  g.fillStyle = "#f4f1e8";
  g.font = "56px Anton";
  g.fillText(name.toUpperCase(), W / 2, 616);
  g.fillStyle = "#d9d5c8";
  g.font = "500 30px 'DM Sans Variable'";
  wrap(g, text, W / 2, 668, W - 120, 38);
  return toTexture(c);
}

/** The private role card face: engraved portrait over an ivory word panel. */
export function roleFaceTexture(art: HTMLImageElement, role: string, line: string) {
  const W = 600,
    H = 840;
  const [c, g] = canvas(W, H);
  g.fillStyle = "#171a18";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "#d98672";
  g.lineWidth = 14;
  g.strokeRect(14, 14, W - 28, H - 28);
  g.drawImage(art, 40, 50, 520, 520);
  g.fillStyle = "#f4f1e8";
  g.fillRect(40, 590, 520, 210);
  g.fillStyle = "#3b3326";
  g.font = "26px 'Special Elite'";
  g.textAlign = "center";
  g.fillText("EYES ONLY", W / 2, 632);
  g.fillStyle = "#141916";
  g.font = "72px Anton";
  g.fillText(role.toUpperCase(), W / 2, 712);
  g.fillStyle = "#3b3326";
  g.font = "500 30px 'DM Sans Variable'";
  g.fillText(line, W / 2, 762);
  return toTexture(c);
}

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

/**
 * A character cut-out: scaled to `width`, alpha snapped to fully opaque inside
 * the figure, and trimmed just below the hands so the table edge meets them.
 */
export async function cutoutTexture(src: string, width = 512) {
  const img = await loadImage(src);
  const h = Math.round((img.height / img.width) * width);
  const [c, g] = canvas(width, h);
  g.drawImage(img, 0, 0, width, h);
  const data = g.getImageData(0, 0, width, h);
  let last = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4 + 3;
      if (data.data[i] >= 240) data.data[i] = 255;
      if (data.data[i] > 128) last = y;
    }
  g.putImageData(data, 0, 0);
  const [out, og] = canvas(width, last + 1);
  og.drawImage(c, 0, 0);
  return { tex: toTexture(out), aspect: (last + 1) / width };
}
