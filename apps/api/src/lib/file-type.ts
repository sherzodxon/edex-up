/** Fayl turini mazmunidan aniqlash (kengaytma va mime'ga ishonilmaydi). */
export type FileKind = 'zip' | 'mp4' | 'webm' | 'jpg' | 'png';

export function detectFileKind(head: Buffer): FileKind | null {
  // ZIP: lokal header yoki bo'sh arxiv
  if (head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && ((head[2] === 3 && head[3] === 4) || (head[2] === 5 && head[3] === 6)))
    return 'zip';
  // MP4/MOV oilasi: 4..8 baytda "ftyp"
  if (head.length >= 8 && head.toString('latin1', 4, 8) === 'ftyp') return 'mp4';
  // WebM/Matroska EBML
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'webm';
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpg';
  if (head.length >= 4 && head[0] === 0x89 && head.toString('latin1', 1, 4) === 'PNG') return 'png';
  return null;
}
