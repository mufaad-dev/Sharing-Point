import "server-only";

export interface RecordingInfo {
  mime: "audio/webm" | "audio/mp4" | "audio/ogg";
  /** Null when the file doesn't say, or says it in a way this doesn't know. */
  ms: number | null;
}

/**
 * What a browser recorded and how long it runs, going by the bytes and not by what the sender
 * claims. Browsers write recordings live, so the total isn't in the header: it has to be added up
 * from the timestamps inside. Returns null for anything that isn't a recording.
 */
export function inspectRecording(data: Buffer): RecordingInfo | null {
  if (data.length < 64) return null;
  if (data.readUInt32BE(0) === 0x1a45dfa3) return { mime: "audio/webm", ms: measure(webmLength, data) };
  if (data.toString("latin1", 4, 8) === "ftyp") return { mime: "audio/mp4", ms: measure(mp4Length, data) };
  if (data.toString("latin1", 0, 4) === "OggS") return { mime: "audio/ogg", ms: measure(oggLength, data) };
  return null;
}

function measure(length: (data: Buffer) => number, data: Buffer) {
  try {
    const ms = Math.round(length(data));
    return ms > 0 && Number.isFinite(ms) ? ms : null;
  } catch {
    return null; // Ran off the end of a damaged or unusual file.
  }
}

/** Chrome, Edge and Firefox. Every block of sound has a time, counted from the start of its cluster. */
function webmLength(data: Buffer) {
  const SEGMENT = 0x18538067;
  const INFO = 0x1549a966;
  const CLUSTER = 0x1f43b675;
  const BLOCK_GROUP = 0xa0;
  let scale = 1_000_000; // nanoseconds per step
  let cluster = 0;
  let first = Infinity;
  let last = 0;
  // Sizes and ids start with as many zero bits as there are bytes to follow.
  const width = (at: number) => Math.clz32(data.readUInt8(at)) - 23;
  const number = (at: number, bytes: number) => (bytes > 0 ? data.readUIntBE(at, Math.min(bytes, 6)) : 0);

  for (let at = 0; at < data.length - 2; ) {
    const id = number(at, width(at));
    at += width(at);
    const sizeWidth = width(at);
    const size = [...data.subarray(at + 1, at + sizeWidth)].reduce((n, byte) => n * 256 + byte, data.readUInt8(at) & (0xff >> sizeWidth));
    at += sizeWidth;
    if (id === SEGMENT || id === INFO || id === CLUSTER || id === BLOCK_GROUP) continue; // step inside
    if (id === 0x2ad7b1) scale = number(at, size);
    if (id === 0xe7) cluster = number(at, size);
    if (id === 0xa3 || id === 0xa1) {
      const time = cluster + data.readInt16BE(at + width(at));
      first = Math.min(first, time);
      last = Math.max(last, time);
    }
    at += size;
  }
  return ((last - first) * scale) / 1_000_000;
}

/** Safari, and Chrome where it can. Either the header has the total, or each fragment lists its samples. */
function mp4Length(data: Buffer) {
  let scale = 0; // steps per second
  let header = 0;
  let usual = 0; // length of a sample that doesn't say
  let start = 0;
  let end = 0;

  const walk = (from: number, to: number) => {
    for (let at = from; at + 8 <= to; ) {
      const size = data.readUInt32BE(at) || to - at;
      const type = data.toString("latin1", at + 4, at + 8);
      if (size < 8) return;
      const body = at + 8;
      const wide = data[body] === 1; // version 1 has 64-bit times
      const time = (offset: number) => (wide ? Number(data.readBigUInt64BE(offset)) : data.readUInt32BE(offset));

      if (["moov", "trak", "mdia", "mvex", "moof", "traf"].includes(type)) walk(body, Math.min(at + size, to));
      if (type === "mdhd") {
        scale = data.readUInt32BE(body + (wide ? 20 : 12));
        header = time(body + (wide ? 24 : 16));
      }
      if (type === "trex") usual = data.readUInt32BE(body + 12);
      if (type === "tfhd") {
        const flags = data.readUIntBE(body + 1, 3);
        if (flags & 8) usual = data.readUInt32BE(body + 8 + (flags & 1 ? 8 : 0) + (flags & 2 ? 4 : 0));
      }
      if (type === "tfdt") start = time(body + 4);
      if (type === "trun") {
        const flags = data.readUIntBE(body + 1, 3);
        const samples = data.readUInt32BE(body + 4);
        const row = [0x100, 0x200, 0x400, 0x800].filter((flag) => flags & flag).length * 4;
        const rows = body + 8 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0);
        if (flags & 0x100) for (let i = 0; i < samples; i++) start += data.readUInt32BE(rows + i * row);
        else start += samples * usual;
        end = Math.max(end, start);
      }
      at += size;
    }
  };
  walk(0, data.length);
  return ((end || header) / scale) * 1000;
}

/** Older Firefox. The last page says how many samples came before its end, and Opus always counts 48,000 a second. */
const oggLength = (data: Buffer) => Number(data.readBigInt64LE(data.lastIndexOf("OggS") + 6)) / 48;
