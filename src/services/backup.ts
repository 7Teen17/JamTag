import {
  exportLibrary,
  parseLibraryBackup,
  type LibraryBackup,
} from "@/src/db/db";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import Storage from "expo-sqlite/kv-store";

export const LAST_BACKUP_KEY = "last_backup_at";

/**
 * Writes every tag and tagged song to a JSON file and opens the share sheet,
 * so the user can save it to Files or Drive or send it to themselves. Returns
 * the time it was saved as the last backup.
 */
export async function backUpLibrary() {
  // UTC date, so a backup made late in the evening may be named for tomorrow.
  const date = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `jamtag-backup-${date}.json`);
  file.create({ overwrite: true });
  file.write(JSON.stringify(exportLibrary(), null, 2));

  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    UTI: "public.json",
    dialogTitle: "Back up tags",
  });
  // The share sheet doesn't say whether the file was saved, so this records
  // when the backup was offered.
  const backedUpAt = Date.now();
  await Storage.setItem(LAST_BACKUP_KEY, String(backedUpAt));
  return backedUpAt;
}

/**
 * Lets the user pick a backup file and reads it. Returns null if they cancel;
 * throws a message fit to show the user if the file can't be restored.
 */
export async function pickBackup(): Promise<LibraryBackup | null> {
  // Any file type: some Android file providers don't label JSON correctly,
  // and parseLibraryBackup checks the contents anyway.
  const picked = await File.pickFileAsync();
  if (picked.canceled) return null;
  return parseLibraryBackup(await picked.result.text());
}
