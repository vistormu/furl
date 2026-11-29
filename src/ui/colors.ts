// Pure colour maths for the 2000s colour picker: hex <-> hue/saturation/value.
export type Hsv = {h: number; s: number; v: number};

export const PRESET_BACKGROUNDS = ['#e7f0fb', '#efe7d2', '#def0e4', '#e9e7fa', '#ffffff', '#d4d4d4', '#3a4666', '#1a1a2e'] as const;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export const isHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

export function hexToHsv(hex: string): Hsv {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 0) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return {h: h * 60, s: max === 0 ? 0 : d / max, v: max};
}

export function hsvToHex({h, s, v}: Hsv): string {
  const hue = ((h % 360) + 360) % 360, sat = clamp(s, 0, 1), val = clamp(v, 0, 1);
  const f = (n: number) => {
    const k = (n + hue / 60) % 6;
    return val - val * sat * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
