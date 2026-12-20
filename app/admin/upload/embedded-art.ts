// Reads the cover art embedded in an MP3 (ID3v2 tag) or M4A (MP4 "covr" atom)
// in the browser, without uploading anything. Returns null when there is none.

const MAX_TAG_BYTES = 20 * 1024 * 1024;

async function readBytes(file: Blob, start: number, end: number) {
  return new Uint8Array(await file.slice(start, end).arrayBuffer());
}

function ascii(b: Uint8Array, start: number, len: number) {
  let s = '';
  for (let i = start; i < start + len && i < b.length; i++) s += String.fromCharCode(b[i]);
  return s;
}

function u32(b: Uint8Array, o: number) {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}

function syncsafe(b: Uint8Array, o: number) {
  return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
}

// Undo ID3 "unsynchronisation": every FF 00 pair becomes FF.
function unsync(b: Uint8Array) {
  const out = new Uint8Array(b.length);
  let j = 0;
  for (let i = 0; i < b.length; i++) {
    out[j++] = b[i];
    if (b[i] === 0xff && b[i + 1] === 0x00) i++;
  }
  return out.subarray(0, j);
}

// Trust the bytes, not the label in the tag.
function sniffImageType(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'image/webp';
  return null;
}

function toFile(data: Uint8Array): File | null {
  const type = sniffImageType(data);
  if (!type) return null;
  const ext = type === 'image/jpeg' ? 'jpg' : type.split('/')[1];
  return new File([data.slice()], `cover.${ext}`, { type });
}

// Skip a text string terminated by a null (or a double null for UTF-16).
function skipText(b: Uint8Array, o: number, encoding: number) {
  if (encoding === 1 || encoding === 2) {
    while (o + 1 < b.length && !(b[o] === 0 && b[o + 1] === 0)) o += 2;
    return o + 2;
  }
  while (o < b.length && b[o] !== 0) o++;
  return o + 1;
}

async function fromId3(file: File): Promise<File | null> {
  const head = await readBytes(file, 0, 10);
  if (ascii(head, 0, 3) !== 'ID3') return null;
  const version = head[3];
  const flags = head[5];
  const size = syncsafe(head, 6);
  if (version < 2 || version > 4 || size > MAX_TAG_BYTES) return null;

  let tag = await readBytes(file, 10, 10 + size);
  if (flags & 0x80 && version < 4) tag = unsync(tag);

  let o = 0;
  if (flags & 0x40 && version >= 3) {
    // Extended header: skip it.
    o = version === 4 ? syncsafe(tag, 0) : u32(tag, 0) + 4;
  }

  const idLen = version === 2 ? 3 : 4;
  const headLen = version === 2 ? 6 : 10;
  let fallback: Uint8Array | null = null;

  while (o + headLen <= tag.length) {
    const id = ascii(tag, o, idLen);
    if (!/^[A-Z0-9]+$/.test(id)) break; // padding
    const frameSize =
      version === 2
        ? (tag[o + 3] << 16) | (tag[o + 4] << 8) | tag[o + 5]
        : version === 4
          ? syncsafe(tag, o + 4)
          : u32(tag, o + 4);
    const formatFlags = version === 2 ? 0 : tag[o + 9];
    const start = o + headLen;
    o = start + frameSize;
    if (frameSize <= 0 || o > tag.length) break;
    if (id !== 'APIC' && id !== 'PIC') continue;

    // Compressed or encrypted frames are rare; skip them.
    if (version === 3 && formatFlags & 0xc0) continue;
    if (version === 4 && formatFlags & 0x0c) continue;

    let frame = tag.subarray(start, o);
    if (version === 4) {
      if (formatFlags & 0x01) frame = frame.subarray(4); // data length indicator
      if (formatFlags & 0x02) frame = unsync(frame);
    }

    const encoding = frame[0];
    let p: number;
    if (id === 'PIC') {
      p = 4; // encoding, 3-letter format, then picture type
    } else {
      p = 1;
      while (p < frame.length && frame[p] !== 0) p++; // MIME type
      p += 1;
    }
    const pictureType = frame[p];
    p = skipText(frame, p + 1, encoding);
    const data = frame.subarray(p);
    if (!sniffImageType(data)) continue;
    if (pictureType === 3) return toFile(data); // front cover
    fallback ??= data;
  }
  return fallback ? toFile(fallback) : null;
}

type Box = { type: string; start: number; end: number; body: number };

function* boxes(b: Uint8Array, from: number, to: number): Generator<Box> {
  let o = from;
  while (o + 8 <= to) {
    let size = u32(b, o);
    const type = ascii(b, o + 4, 4);
    let body = o + 8;
    if (size === 1) {
      size = u32(b, o + 8) * 2 ** 32 + u32(b, o + 12);
      body = o + 16;
    } else if (size === 0) {
      size = to - o;
    }
    if (size < 8 || o + size > to) return;
    yield { type, start: o, end: o + size, body };
    o += size;
  }
}

function child(b: Uint8Array, parent: { body: number; end: number }, type: string) {
  for (const box of boxes(b, parent.body, parent.end)) if (box.type === type) return box;
  return null;
}

async function fromMp4(file: File): Promise<File | null> {
  // Find "moov" among the top-level boxes by reading only their headers,
  // since it can sit at the end of the file.
  let o = 0;
  let moov: { start: number; size: number } | null = null;
  while (o + 8 <= file.size) {
    const h = await readBytes(file, o, o + 16);
    let size = u32(h, 0);
    const type = ascii(h, 4, 4);
    if (size === 1) size = u32(h, 8) * 2 ** 32 + u32(h, 12);
    else if (size === 0) size = file.size - o;
    if (o === 0 && type !== 'ftyp') return null;
    if (size < 8) return null;
    if (type === 'moov') {
      moov = { start: o, size };
      break;
    }
    o += size;
  }
  if (!moov || moov.size > MAX_TAG_BYTES * 2) return null;

  const b = await readBytes(file, moov.start, moov.start + moov.size);
  const root = boxes(b, 0, b.length).next().value;
  if (!root) return null;
  const udta = child(b, root, 'udta');
  const meta = udta && child(b, udta, 'meta');
  if (!meta) return null;
  // "meta" usually has 4 bytes of version/flags first, but not always.
  const metaBody = ascii(b, meta.body + 4, 4) === 'hdlr' ? meta.body : meta.body + 4;
  const ilst = child(b, { body: metaBody, end: meta.end }, 'ilst');
  const covr = ilst && child(b, ilst, 'covr');
  const data = covr && child(b, covr, 'data');
  if (!data) return null;
  // data box: 4 bytes type, 4 bytes locale, then the image.
  return toFile(b.subarray(data.body + 8, data.end));
}

export async function readEmbeddedArt(file: File): Promise<File | null> {
  try {
    return (await fromId3(file)) ?? (await fromMp4(file));
  } catch {
    return null;
  }
}
