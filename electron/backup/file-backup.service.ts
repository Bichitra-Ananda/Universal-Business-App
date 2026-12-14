import { BrowserWindow, dialog } from 'electron';
import { writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { ElectronSaveFileRequest, ElectronSaveFileResult } from '../ipc/ipc-channels';

/**
 * Handles native Windows file save dialogs for local backups and SQLite exports.
 */
export async function saveBackupOrExportFile(
  parentWindow: BrowserWindow | null,
  request: ElectronSaveFileRequest,
): Promise<ElectronSaveFileResult> {
  const safeName = basename(request.defaultFilename || 'export.bin');
  const ext = extname(safeName).replace(/^\./, '').toLowerCase();

  const filters =
    ext === 'sqlite' || ext === 'db'
      ? [{ name: 'SQLite Database', extensions: ['sqlite', 'db'] }]
      : [{ name: 'UBA Backup JSON', extensions: ['json'] }];

  const saveResult = parentWindow
    ? await dialog.showSaveDialog(parentWindow, {
        title: 'Save Local File',
        defaultPath: safeName,
        filters,
      })
    : await dialog.showSaveDialog({
        title: 'Save Local File',
        defaultPath: safeName,
        filters,
      });

  if (saveResult.canceled || !saveResult.filePath) {
    return { saved: false, canceled: true };
  }

  const payload =
    typeof request.data === 'string'
      ? Buffer.from(request.data, 'utf8')
      : Buffer.from(request.data);

  writeFileSync(saveResult.filePath, payload);

  return {
    saved: true,
    canceled: false,
    filePath: saveResult.filePath,
  };
}
