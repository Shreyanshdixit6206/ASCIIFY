/**
 * Image ingestion (drag-and-drop, file picker, Ctrl/Cmd+V paste, sample) and file validation.
 * Main exports: MAX_FILE_SIZE_BYTES, ACCEPTED_IMAGE_MIME_TYPES, validateImageFile,
 *   decodeImageFile, createDropzone.
 * Implements PROJECT.md Section 4 (Image mode).
 */

export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;

export const ACCEPTED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export type AcceptedMimeType = (typeof ACCEPTED_IMAGE_MIME_TYPES)[number];

export interface FileValidationResult {
  readonly valid: boolean;
  readonly reason?: string;
}

export interface DecodedImagePayload {
  readonly bitmap: ImageBitmap;
  readonly fileName: string;
  readonly width: number;
  readonly height: number;
}

export interface DropzoneCallbacks {
  readonly onImageDecoded: (payload: DecodedImagePayload) => void;
  readonly onError: (message: string) => void;
}

export interface DropzoneController {
  readonly element: HTMLElement;
  loadSample: () => Promise<void>;
  handleFile: (file: File) => Promise<void>;
  destroy: () => void;
}

/** Validates file size (1 B .. 20 MB) and MIME type without DOM side effects. */
export function validateImageFile(file: Pick<File, 'size' | 'type' | 'name'>): FileValidationResult {
  if (file.size <= 0) {
    return {
      valid: false,
      reason: 'File is empty (0 bytes). Please choose a valid JPG, PNG, WebP, or GIF image.',
    };
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      reason: 'File exceeds the 20 MB limit. Please choose a smaller image.',
    };
  }

  const normalizedType = file.type.toLowerCase();
  const isAccepted = (ACCEPTED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedType);
  if (!isAccepted) {
    return {
      valid: false,
      reason: 'Unsupported file type. Please upload a JPG, PNG, WebP, or GIF image.',
    };
  }

  return { valid: true };
}

/** Decodes an image File to ImageBitmap with EXIF orientation ('from-image'). */
export async function decodeImageFile(file: Blob): Promise<ImageBitmap> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (err) {
      // Some older browsers reject the options dictionary; retry plain createImageBitmap if possible.
      if (err instanceof TypeError) {
        return await createImageBitmap(file);
      }
      throw err;
    }
  }

  // Fallback for environments lacking createImageBitmap
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await createImageBitmap(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Extracts an image file from a ClipboardEvent's clipboardData items. */
function extractClipboardImage(event: ClipboardEvent): File | null {
  const items = event.clipboardData?.items;
  if (!items) return null;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (item && item.kind === 'file' && item.type.startsWith('image/')) {
      return item.getAsFile();
    }
  }
  return null;
}

/** Builds and wires the upload dropzone, file picker, global Ctrl/Cmd+V paste, and sample trigger. */
export function createDropzone(
  callbacks: DropzoneCallbacks,
  extraDropTarget?: HTMLElement,
): DropzoneController {
  const root = document.createElement('div');
  root.className = 'dropzone-wrapper';

  const zone = document.createElement('div');
  zone.className = 'dropzone';
  zone.setAttribute('role', 'button');
  zone.setAttribute('tabindex', '0');
  zone.setAttribute('aria-label', 'Upload image by dropping, browsing, or pasting');

  const input = document.createElement('input');
  input.type = 'file';
  input.className = 'sr-only';
  input.accept = ACCEPTED_IMAGE_MIME_TYPES.join(',');
  input.setAttribute('aria-label', 'Choose image file');

  const primaryText = document.createElement('span');
  primaryText.className = 'dropzone-primary';
  primaryText.textContent = 'Drop image, browse, or paste (Ctrl+V)';

  const secondaryText = document.createElement('span');
  secondaryText.className = 'dropzone-hint';
  secondaryText.textContent = 'JPG, PNG, WebP, GIF · max 20 MB';

  zone.append(primaryText, secondaryText, input);

  const sampleBtn = document.createElement('button');
  sampleBtn.type = 'button';
  sampleBtn.className = 'btn btn-secondary dropzone-sample-btn';
  sampleBtn.textContent = 'Try sample image';
  sampleBtn.setAttribute('aria-label', 'Load sample image');

  root.append(zone, sampleBtn);

  let dragCounter = 0;

  async function handleFile(file: File): Promise<void> {
    const check = validateImageFile(file);
    if (!check.valid) {
      callbacks.onError(check.reason ?? 'Invalid image file.');
      return;
    }

    try {
      const bitmap = await decodeImageFile(file);
      callbacks.onImageDecoded({
        bitmap,
        fileName: file.name || 'image',
        width: bitmap.width,
        height: bitmap.height,
      });
    } catch {
      callbacks.onError(
        'Could not decode this image. The file may be corrupted or not a valid image.',
      );
    }
  }

  async function loadSample(): Promise<void> {
    try {
      const response = await fetch('/sample.jpg');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const sampleFile = new File([blob], 'sample.jpg', {
        type: blob.type || 'image/jpeg',
      });
      await handleFile(sampleFile);
    } catch {
      callbacks.onError('Failed to load sample image.');
    }
  }

  const onZoneClick = (): void => {
    input.click();
  };

  const onZoneKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      input.click();
    }
  };

  const onInputChange = (): void => {
    const file = input.files?.[0];
    if (file) {
      void handleFile(file);
    }
    input.value = '';
  };

  const onSampleClick = (): void => {
    void loadSample();
  };

  const onDragEnter = (event: DragEvent): void => {
    event.preventDefault();
    dragCounter += 1;
    zone.classList.add('is-dragover');
    extraDropTarget?.classList.add('is-dragover');
  };

  const onDragOver = (event: DragEvent): void => {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
  };

  const onDragLeave = (event: DragEvent): void => {
    event.preventDefault();
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) {
      zone.classList.remove('is-dragover');
      extraDropTarget?.classList.remove('is-dragover');
    }
  };

  const onDrop = (event: DragEvent): void => {
    event.preventDefault();
    dragCounter = 0;
    zone.classList.remove('is-dragover');
    extraDropTarget?.classList.remove('is-dragover');

    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const onPaste = (event: ClipboardEvent): void => {
    const file = extractClipboardImage(event);
    if (file) {
      event.preventDefault();
      void handleFile(file);
    }
  };

  zone.addEventListener('click', onZoneClick);
  zone.addEventListener('keydown', onZoneKeyDown);
  input.addEventListener('change', onInputChange);
  sampleBtn.addEventListener('click', onSampleClick);

  const dropTargets: HTMLElement[] = extraDropTarget ? [zone, extraDropTarget] : [zone];
  for (const target of dropTargets) {
    target.addEventListener('dragenter', onDragEnter);
    target.addEventListener('dragover', onDragOver);
    target.addEventListener('dragleave', onDragLeave);
    target.addEventListener('drop', onDrop);
  }
  window.addEventListener('paste', onPaste);

  return {
    element: root,
    loadSample,
    handleFile,
    destroy: () => {
      zone.removeEventListener('click', onZoneClick);
      zone.removeEventListener('keydown', onZoneKeyDown);
      input.removeEventListener('change', onInputChange);
      sampleBtn.removeEventListener('click', onSampleClick);
      for (const target of dropTargets) {
        target.removeEventListener('dragenter', onDragEnter);
        target.removeEventListener('dragover', onDragOver);
        target.removeEventListener('dragleave', onDragLeave);
        target.removeEventListener('drop', onDrop);
      }
      window.removeEventListener('paste', onPaste);
    },
  };
}
