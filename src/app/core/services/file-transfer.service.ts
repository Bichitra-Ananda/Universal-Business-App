import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding } from '@capacitor/filesystem';
import { getElectronBridge } from '../database/adapters/electron-bridge.model';
import { CAPACITOR_FILESYSTEM_PLUGIN } from '../database/adapters/capacitor-sqlite.adapter';
import { uint8ArrayToBase64 } from '../database/crypto-hash.util';

/**
 * Abstracts client file downloads and file uploads cleanly out of Angular components.
 *
 * - **Electron Desktop**: opens native Windows Save As dialog via IPC.
 * - **Android (Capacitor)**: writes backup/export files into `Directory.Documents/UniversalBusinessApp/`.
 * - **Web**: triggers an offline Blob download via an anchor element.
 */
@Injectable({ providedIn: 'root' })
export class FileTransferService {
  private readonly document = inject(DOCUMENT);
  private readonly filesystem = inject(CAPACITOR_FILESYSTEM_PLUGIN);

  /**
   * Saves or downloads a local file, returning `false` if cancelled.
   */
  async downloadFile(
    filename: string,
    data: string | Uint8Array,
    mimeType: string,
  ): Promise<boolean> {
    const electronBridge = getElectronBridge();
    if (electronBridge) {
      const result = await electronBridge.files.saveFile({
        defaultFilename: filename,
        data,
        mimeType,
      });
      return result.saved;
    }

    if (Capacitor.isNativePlatform()) {
      const targetPath = `UniversalBusinessApp/${filename}`;
      if (typeof data === 'string') {
        await this.filesystem.writeFile({
          path: targetPath,
          data,
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
          recursive: true,
        });
      } else {
        await this.filesystem.writeFile({
          path: targetPath,
          data: uint8ArrayToBase64(data),
          directory: Directory.Documents,
          recursive: true,
        });
      }
      return true;
    }

    const win = this.document.defaultView;
    if (!win) {
      return false;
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
      return true;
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
