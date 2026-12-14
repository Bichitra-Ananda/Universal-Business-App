import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

/**
 * Abstracts client file downloads and file uploads cleanly out of Angular components.
 *
 * Phase 7 (Electron) and Phase 8 (Capacitor) can extend or override file transfer
 * behavior behind this service without altering feature UI components.
 */
@Injectable({ providedIn: 'root' })
export class FileTransferService {
  private readonly document = inject(DOCUMENT);

  /**
   * Triggers a local file download from UTF-8 text or binary bytes.
   */
  downloadFile(filename: string, data: string | Uint8Array, mimeType: string): void {
    const win = this.document.defaultView;
    if (!win) {
      return;
    }

    let blobPart: BlobPart;
    if (typeof data === 'string') {
      blobPart = data;
    } else {
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      blobPart = copy.buffer;
    }

    const blob = new Blob([blobPart], { type: mimeType });
    const url = win.URL.createObjectURL(blob);

    try {
      const anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = 'none';
      this.document.body.appendChild(anchor);
      anchor.click();
      this.document.body.removeChild(anchor);
    } finally {
      win.URL.revokeObjectURL(url);
    }
  }

  /**
   * Reads a selected `File` into UTF-8 text.
   */
  readAsText(file: File): Promise<string> {
    return file.text();
  }

  /**
   * Reads a selected `File` into a `Uint8Array`.
   */
  async readAsBytes(file: File): Promise<Uint8Array> {
    const buffer = await file.arrayBuffer();
    return new Uint8Array(buffer);
  }
}
