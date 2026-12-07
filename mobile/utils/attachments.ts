export type Attachment = { uri: string; type: "image" | "video"; name: string };

export function parseAttachments(value: string | undefined): Attachment[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Attachment =>
        typeof item === "object" &&
        item !== null &&
        typeof item.uri === "string" &&
        (item.type === "image" || item.type === "video") &&
        typeof item.name === "string"
    );
  } catch {
    return [];
  }
}

export function serialiseAttachments(items: Attachment[]) {
  return JSON.stringify(items);
}

export function attachmentExtension(uri: string, type: Attachment["type"]) {
  const match = /\.([a-z0-9]{2,5})(?:\?|$)/i.exec(uri);
  return match ? match[1].toLowerCase() : type === "video" ? "mp4" : "jpg";
}
