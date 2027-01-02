/**
 * Zero-dependency client-side ZIP archive builder (STORE method 0 with IEEE CRC-32).
 * Binary 3D models (.fbx, .glb, .vrm) are already dense/compressed, so STORE keeps
 * packaging instant and avoids adding third-party zip libraries.
 */

export interface ZipEntry {
  /** Relative archive path using forward slashes, e.g. "models/avatar.fbx" */
  name: string;
  data: Uint8Array;
  modified?: Date;
}

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date: Date): { time: number; date: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  return {
    time: (hours << 11) | (minutes << 5) | seconds,
    date: ((year - 1980) << 9) | (month << 5) | day,
  };
}

function sanitizeZipPath(raw: string): string {
  const normalized = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/').filter((p) => p && p !== '.' && p !== '..');
  return parts.join('/') || 'file.bin';
}

export function buildZipBlob(entries: ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const centralDir: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const safeName = sanitizeZipPath(entry.name);
    const nameBytes = encoder.encode(safeName);
    const data = entry.data;
    const checksum = crc32(data);
    const { time, date } = toDosTimeDate(entry.modified ?? new Date());

    // Local file header (30 bytes + filename)
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Method: STORE (no compression)
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.byteLength, true);
    lv.setUint32(22, data.byteLength, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field length
    local.set(nameBytes, 30);

    chunks.push(local);
    chunks.push(data);

    // Central directory header (46 bytes + filename)
    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Method: STORE
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.byteLength, true);
    cv.setUint32(24, data.byteLength, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra length
    cv.setUint16(32, 0, true); // Comment length
    cv.setUint16(34, 0, true); // Disk start
    cv.setUint16(36, 0, true); // Internal attrs
    cv.setUint32(38, 0, true); // External attrs
    cv.setUint32(42, offset, true); // Relative offset of local header
    cd.set(nameBytes, 46);

    centralDir.push(cd);
    offset += local.byteLength + data.byteLength;
  }

  let cdSize = 0;
  for (const cd of centralDir) {
    chunks.push(cd);
    cdSize += cd.byteLength;
  }

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);
  chunks.push(eocd);

  return new Blob(chunks as BlobPart[], { type: 'application/zip' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildAvatarPackReadme(
  includedFiles: Array<{ path: string; format: string; sizeBytes: number; note?: string }>
): Uint8Array {
  const lines = [
    'ZEDCOM VideoAgent AI — 3D Avatar Pack',
    '=====================================',
    `Exported: ${new Date().toISOString()}`,
    '',
    'Included 3D Model Files:',
    ...includedFiles.map(
      (item, idx) =>
        `  ${idx + 1}. ${item.path} [${item.format.toUpperCase()}] (${formatFileSize(item.sizeBytes)})${
          item.note ? ` — ${item.note}` : ''
        }`
    ),
    '',
    'How to use in ZEDCOM VideoAgent AI:',
    '  - Open Studio > 3D Avatar Files (.FBX / .GLB / .GLTF / .VRM)',
    '  - Click "Import .FBX / .GLB" and pick one or more files from the models/ folder.',
    '',
    'Need an .FBX copy of an exported .GLB avatar?',
    '  Browsers export binary .GLB (glTF 2.0) natively.',
    '  To convert a .GLB to Autodesk .FBX in Blender (free):',
    '    1. File > Import > glTF 2.0 (.glb/.gltf)',
    '    2. File > Export > FBX (.fbx)',
    '',
  ];
  return new TextEncoder().encode(lines.join('\n'));
}
