export interface CompressedImageResult {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  width: number;
  height: number;
  sizeBytes: number;
}

export type ResolvedMedia =
  | { kind: 'none' }
  | { kind: 'image'; src: string }
  | { kind: 'video'; src: string }
  | { kind: 'embed'; src: string; provider: 'youtube' | 'vimeo' | 'loom' };

const MAX_DATA_URL_LENGTH = 380_000;
const MAX_DIMENSION = 1080;

export function compressImageFile(file: File): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select an image file (JPG, PNG, WebP, or GIF).'));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error('Image is too large. Please choose a file under 15 MB.'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
          const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Your browser could not process this image.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > MAX_DATA_URL_LENGTH && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > MAX_DATA_URL_LENGTH) {
          const smallerScale = 0.72;
          canvas.width = Math.max(1, Math.round(width * smallerScale));
          canvas.height = Math.max(1, Math.round(height * smallerScale));
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
          width = canvas.width;
          height = canvas.height;
        }

        if (dataUrl.length > 410_000) {
          reject(new Error('Image could not be compressed small enough. Try a smaller photo.'));
          return;
        }

        resolve({
          dataUrl,
          mimeType: 'image/jpeg',
          width,
          height,
          sizeBytes: Math.round((dataUrl.length * 3) / 4),
        });
      } catch {
        reject(new Error('Unable to compress this image.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image.'));
    };
    img.src = objectUrl;
  });
}

export function isSafeMediaSrc(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^\/(?!\/)/.test(trimmed)) return true;
  if (/^data:image\/(jpeg|webp|png|gif);base64,/i.test(trimmed)) return true;
  if (/^blob:/i.test(trimmed)) return true;
  return false;
}

export function resolveMedia(mediaUrl?: string, mediaType?: '' | 'image' | 'video'): ResolvedMedia {
  const raw = (mediaUrl || '').trim();
  if (!raw || !isSafeMediaSrc(raw)) {
    return { kind: 'none' };
  }

  if (mediaType === 'image' || /^data:image\//i.test(raw)) {
    return { kind: 'image', src: raw };
  }

  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

      // YouTube
      if (host === 'youtube.com' || host === 'm.youtube.com') {
        const videoId = parsed.searchParams.get('v');
        if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
          return {
            kind: 'embed',
            src: `https://www.youtube-nocookie.com/embed/${videoId}`,
            provider: 'youtube',
          };
        }
        const shortsMatch = parsed.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,20})/);
        if (shortsMatch) {
          return {
            kind: 'embed',
            src: `https://www.youtube-nocookie.com/embed/${shortsMatch[1]}`,
            provider: 'youtube',
          };
        }
      }
      if (host === 'youtu.be') {
        const id = parsed.pathname.replace(/^\//, '').split('/')[0];
        if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
          return {
            kind: 'embed',
            src: `https://www.youtube-nocookie.com/embed/${id}`,
            provider: 'youtube',
          };
        }
      }

      // Vimeo
      if (host === 'vimeo.com') {
        const id = parsed.pathname.replace(/^\//, '').split('/')[0];
        if (id && /^\d{5,15}$/.test(id)) {
          return {
            kind: 'embed',
            src: `https://player.vimeo.com/video/${id}`,
            provider: 'vimeo',
          };
        }
      }

      // Loom
      if (host === 'loom.com') {
        const match = parsed.pathname.match(/^\/share\/([a-zA-Z0-9]{12,64})/);
        if (match) {
          return {
            kind: 'embed',
            src: `https://www.loom.com/embed/${match[1]}`,
            provider: 'loom',
          };
        }
      }

      // Direct video file
      if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(parsed.pathname)) {
        return { kind: 'video', src: raw };
      }
    } catch {
      return { kind: 'none' };
    }
  }

  if (mediaType === 'video' || /^blob:/i.test(raw)) {
    return { kind: 'video', src: raw };
  }

  return { kind: 'image', src: raw };
}

function compressImageWithTarget(
  file: File,
  maxDimension: number,
  maxDataUrlLen: number,
): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      reject(new Error('Please choose a JPG, PNG, or WebP image.'));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error('Image is too large. Please choose a file under 15 MB.'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Your browser could not process this image.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxDataUrlLen && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > maxDataUrlLen) {
          const scale = 0.7;
          canvas.width = Math.max(1, Math.round(width * scale));
          canvas.height = Math.max(1, Math.round(height * scale));
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
          width = canvas.width;
          height = canvas.height;
        }

        if (dataUrl.length > 410_000) {
          reject(new Error('Image could not be compressed small enough. Try a smaller photo.'));
          return;
        }

        resolve({
          dataUrl,
          mimeType: 'image/jpeg',
          width,
          height,
          sizeBytes: Math.round((dataUrl.length * 3) / 4),
        });
      } catch {
        reject(new Error('Unable to compress this image.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image.'));
    };
    img.src = objectUrl;
  });
}

export function compressAvatarImageFile(file: File): Promise<CompressedImageResult> {
  return compressImageWithTarget(file, 480, 180_000);
}

export function compressCoverImageFile(file: File): Promise<CompressedImageResult> {
  return compressImageWithTarget(file, 1400, 320_000);
}

export const SAFE_DOC_MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

export const BLOCKED_DOC_EXTENSIONS = [
  'html', 'htm', 'svg', 'xml', 'js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx',
  'exe', 'dll', 'sh', 'bat', 'cmd', 'ps1', 'php', 'py', 'rb', 'jar', 'apk',
];

export const SAFE_DOC_ACCEPT =
  '.pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.pptx,.png,.jpg,.jpeg,.webp';

export function sanitizeFileName(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() || 'document';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'document').slice(0, 120);
}

export function formatFileSize(bytes: number): string {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function readDocumentAttachment(
  file: File,
  options: { isSignedIn: boolean },
): Promise<{
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  isLocalOnly: boolean;
}> {
  return new Promise((resolve, reject) => {
    const safeName = sanitizeFileName(file.name);
    const ext = safeName.includes('.') ? safeName.split('.').pop()!.toLowerCase() : '';

    if (BLOCKED_DOC_EXTENSIONS.includes(ext)) {
      reject(new Error(`.${ext} files are blocked for security. Share PDF, Office docs, TXT, CSV, or images.`));
      return;
    }

    const mappedMime = SAFE_DOC_MIME_BY_EXT[ext];
    if (!mappedMime) {
      reject(new Error('Unsupported file type. Allowed: PDF, DOC, DOCX, PPTX, XLSX, TXT, MD, CSV, PNG, JPG, WebP.'));
      return;
    }

    const maxBytes = options.isSignedIn ? 280 * 1024 : 5 * 1024 * 1024;
    if (file.size <= 0) {
      reject(new Error('This file is empty.'));
      return;
    }
    if (file.size > maxBytes) {
      reject(
        new Error(
          options.isSignedIn
            ? 'Cloud attachments are limited to 280 KB. Compress the PDF/file or share a secure https:// link (e.g. Google Drive/DocSend).'
            : 'Local preview files are limited to 5 MB.',
        ),
      );
      return;
    }

    if (!options.isSignedIn) {
      const blobUrl = URL.createObjectURL(file);
      resolve({
        fileName: safeName,
        mimeType: mappedMime,
        sizeBytes: file.size,
        dataUrl: blobUrl,
        isLocalOnly: true,
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64Idx = result.indexOf(';base64,');
      if (base64Idx === -1) {
        reject(new Error('Could not encode this file safely.'));
        return;
      }
      // Normalize data URL header strictly to the allow-listed MIME type
      const normalizedDataUrl = `data:${mappedMime};base64,${result.slice(base64Idx + 8)}`;
      if (normalizedDataUrl.length > 415_000) {
        reject(new Error('Encoded file exceeded the 280 KB cloud limit. Try a smaller file or share an https:// link.'));
        return;
      }
      resolve({
        fileName: safeName,
        mimeType: mappedMime,
        sizeBytes: file.size,
        dataUrl: normalizedDataUrl,
        isLocalOnly: false,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read file from your device.'));
    reader.readAsDataURL(file);
  });
}

export function triggerSafeDownload(src: string, fileName: string): void {
  const safeName = sanitizeFileName(fileName);
  if (
    !/^data:(application\/pdf|text\/plain|text\/markdown|text\/csv|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|image\/(jpeg|png|webp));base64,/i.test(src) &&
    !/^blob:/i.test(src) &&
    !/^https:\/\//i.test(src)
  ) {
    return;
  }
  const link = document.createElement('a');
  link.href = src;
  link.download = safeName;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
