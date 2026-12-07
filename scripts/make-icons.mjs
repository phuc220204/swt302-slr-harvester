// Vẽ icon PNG 16/48/128 (kính lúp trên nền xanh) bằng zlib có sẵn của Node, không cần thư viện ảnh.
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5, size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// Hàm vẽ với khử răng cưa đơn giản bằng lấy mẫu 4x4.
function draw(px, py, s) {
  const SS = 4;
  let acc = [0, 0, 0, 0];
  for (let i = 0; i < SS; i++)
    for (let j = 0; j < SS; j++) {
      const x = (px - 0.5 + (i + 0.5) / SS) / s;
      const y = (py - 0.5 + (j + 0.5) / SS) / s;
      const c = shade(x, y);
      for (let k = 0; k < 4; k++) acc[k] += c[k];
    }
  return acc.map((v) => Math.round(v / (SS * SS)));
}
function shade(x, y) {
  // nền: hình vuông bo góc
  const r = 0.2;
  const dx = Math.max(Math.abs(x - 0.5) - (0.5 - r), 0);
  const dy = Math.max(Math.abs(y - 0.5) - (0.5 - r), 0);
  if (Math.hypot(dx, dy) > r) return [0, 0, 0, 0];
  const white = [255, 255, 255, 255];
  const blue = [31, 95, 191, 255];
  // tròng kính
  const d = Math.hypot(x - 0.43, y - 0.43);
  if (d > 0.2 && d < 0.29) return white;
  if (d <= 0.2) return [76, 140, 230, 255];
  // cán kính
  const t = ((x - 0.62) + (y - 0.62)) / 2;
  const off = Math.abs((x - 0.62) - (y - 0.62)) / Math.SQRT2;
  if (t > 0 && t < 0.2 && off < 0.065) return white;
  return blue;
}

mkdirSync("public/icons", { recursive: true });
for (const s of [16, 48, 128]) writeFileSync(`public/icons/icon${s}.png`, png(s, draw));
console.log("icons ok");
