import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { extname, join, resolve } from 'path';

export const ALLOWED_EVIDENCE_TYPES: Record<string, { ext: string[]; magic: number[][] }> = {
  'image/png': { ext: ['.png'], magic: [[0x89, 0x50, 0x4e, 0x47]] },
  'image/jpeg': { ext: ['.jpg', '.jpeg'], magic: [[0xff, 0xd8, 0xff]] },
  'application/pdf': { ext: ['.pdf'], magic: [[0x25, 0x50, 0x44, 0x46]] },
};

/** Multer's hard cap; the configurable MAX_UPLOAD_MB check happens in validateEvidence(). */
export const MULTER_HARD_LIMIT_BYTES = 20 * 1024 * 1024;

/**
 * Checks MIME type, extension AND the file's magic bytes, so a renamed .exe
 * cannot be uploaded as a .png. Throws 400 with a clear message.
 */
export function validateEvidence(file: Express.Multer.File | undefined, maxMb: number): string {
  if (!file) throw new BadRequestException(['file: A file is required (field name "file")']);
  const rule = ALLOWED_EVIDENCE_TYPES[file.mimetype];
  const ext = extname(file.originalname || '').toLowerCase();
  if (!rule || !rule.ext.includes(ext)) {
    throw new BadRequestException(['file: Only PNG, JPG and PDF files are allowed']);
  }
  if (file.size > maxMb * 1024 * 1024) {
    throw new BadRequestException([`file: File must be ${maxMb} MB or smaller`]);
  }
  const head = file.buffer?.subarray(0, 8) ?? Buffer.alloc(0);
  const magicOk = rule.magic.some((sig) => sig.every((byte, i) => head[i] === byte));
  if (!magicOk) throw new BadRequestException(['file: File content does not match its type']);
  return ext === '.jpeg' ? '.jpg' : ext;
}

export async function storeEvidence(
  uploadDir: string,
  buffer: Buffer,
  ext: string,
): Promise<string> {
  const dir = resolve(uploadDir);
  await fs.mkdir(dir, { recursive: true });
  const storedName = `${randomUUID()}${ext}`;
  await fs.writeFile(join(dir, storedName), buffer, { flag: 'wx' });
  return storedName;
}

export async function removeStoredFile(uploadDir: string, storedName: string): Promise<void> {
  await fs.rm(join(resolve(uploadDir), storedName), { force: true });
}

/** Strips path separators and control characters from a user-supplied file name. */
export function safeFileName(name: string): string {
  const cleaned = Array.from(name || 'evidence')
    .map((ch) => (ch.charCodeAt(0) < 32 || '/\\?%*:|"<>'.includes(ch) ? '_' : ch))
    .join('');
  return cleaned.slice(0, 200);
}
