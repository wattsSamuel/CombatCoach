import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";

import { Attachment, attachmentExtension } from "./attachments";

const dir = () => `${FileSystem.documentDirectory}attachments/`;

// Copies a picked photo or video into app storage so it survives the picker clearing its cache.
export async function storeAttachment(sourceUri: string, type: Attachment["type"], name: string): Promise<Attachment> {
  const info = await FileSystem.getInfoAsync(dir());
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir(), { intermediates: true });
  const uri = `${dir()}${Crypto.randomUUID()}.${attachmentExtension(sourceUri, type)}`;
  await FileSystem.copyAsync({ from: sourceUri, to: uri });
  return { uri, type, name };
}

export async function deleteAttachmentFiles(items: Attachment[]) {
  await Promise.all(items.map((item) => FileSystem.deleteAsync(item.uri, { idempotent: true }).catch(() => undefined)));
}

export async function deleteAllAttachments() {
  await FileSystem.deleteAsync(dir(), { idempotent: true });
}
