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
