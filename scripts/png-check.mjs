import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const buf = readFileSync(process.argv[2] ?? 'public/pwa-icons/pwa-512.png');
console.log('size:', buf.length, 'magic:', buf.subarray(0, 8).toString('hex'));

let off = 8;
let idat = Buffer.alloc(0);
const table = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  table[n] = c >>> 0;
}
const crc = (body) => {
  let c = 0xffffffff;
  for (let i = 0; i < body.length; i++) c = table[(c ^ body[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
while (off < buf.length) {
  const len = buf.readUInt32BE(off);
  const type = buf.subarray(off + 4, off + 8).toString('ascii');
  const data = buf.subarray(off + 8, off + 8 + len);
  const crcStored = buf.readUInt32BE(off + 8 + len);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const ok = crcStored === crc(body);
  console.log(type, 'len', len, ok ? 'crc OK' : `CRC MISMATCH (stored ${crcStored} calc ${crc(body)})`);
  if (type === 'IDAT') idat = Buffer.concat([idat, data]);
  off += 12 + len;
}

const w = buf.readUInt32BE(16);
const h = buf.readUInt32BE(20);
console.log('IHDR:', w, 'x', h, 'bitdepth', buf[24], 'colortype', buf[25]);

const raw = inflateSync(idat);
console.log('inflated:', raw.length, 'expected', h * (1 + w * 4));
const px = (x, y) => {
  const o = y * (1 + w * 4) + 1 + x * 4;
  return [raw[o], raw[o + 1], raw[o + 2], raw[o + 3]];
};
console.log('center', px(w >> 1, h >> 1));
console.log('corner(0,0)', px(0, 0));
console.log('edge-mid', px(4, h >> 1));
console.log('row0 first 12:', raw.subarray(0, 12).join(' '));
