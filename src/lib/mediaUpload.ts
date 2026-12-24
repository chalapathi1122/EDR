import { auth } from './firebase';

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export interface UploadResult {
  url: string;
  mediaType: 'image' | 'video';
}

export async function uploadAdminMedia(
  file: File,
  kind: 'image' | 'video' | 'any' = 'any'
): Promise<UploadResult> {
  const mime = (file.type || '').toLowerCase();
  const isImage = ALLOWED_IMAGE_TYPES.has(mime);
  const isVideo = ALLOWED_VIDEO_TYPES.has(mime);

  if (kind === 'image' && !isImage) {
    throw new Error('Please choose a JPG, PNG, WebP, or GIF image file.');
  }
  if (kind === 'video' && !isVideo) {
    throw new Error('Please choose an MP4, WebM, or MOV video file.');
  }
  if (kind === 'any' && !isImage && !isVideo) {
    throw new Error('Unsupported file. Please choose a JPG, PNG, WebP, GIF image or MP4, WebM, MOV video.');
  }

  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 25 MB upload limit. Please compress it and try again.');
  }

  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in as administrator before uploading media.');
  }
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      'Content-Type': mime,
      Authorization: `Bearer ${idToken}`,
    },
    body: file,
  });

  const data = (await resp.json().catch(() => ({}))) as {
    url?: string;
    mediaType?: 'image' | 'video';
    error?: string;
  };

  if (!resp.ok || !data.url) {
    throw new Error(data.error || 'Upload failed. Please try again.');
  }

  return {
    url: data.url,
    mediaType: data.mediaType || (isVideo ? 'video' : 'image'),
  };
}

export async function deleteAdminUploadedMedia(url: string): Promise<void> {
  if (!url.startsWith('/uploads/')) return;
  const filename = url.slice('/uploads/'.length);
  if (!filename) return;
  const user = auth.currentUser;
  if (!user) return;
  const idToken = await user.getIdToken();
  await fetch(`/api/upload/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  }).catch(() => {
    // Non-fatal cleanup error
  });
}
