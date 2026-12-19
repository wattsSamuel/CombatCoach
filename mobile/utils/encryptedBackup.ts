import * as SecureStore from "expo-secure-store";

const DEVICE_KEY = "combat-coach-backup-key-v1";
const ITERATIONS = 120_000;

export type EncryptedEnvelope = {
  format: "combat-coach-encrypted-backup";
  version: 1;
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
};

async function crypto() {
  return (await import("react-native-quick-crypto")).default;
}

function keyFromPassword(QuickCrypto: Awaited<ReturnType<typeof crypto>>, password: string, salt: string) {
  return QuickCrypto.pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256");
}

export function isEncryptedBackup(contents: string) {
  try {
    return JSON.parse(contents)?.format === "combat-coach-encrypted-backup";
  } catch {
    return false;
  }
}

export async function encryptBackup(contents: string, password: string) {
  const QuickCrypto = await crypto();
  if (password.length < 12) throw new Error("Use a backup password of at least 12 characters.");
  const salt = QuickCrypto.randomBytes(16);
  const iv = QuickCrypto.randomBytes(12);
  const key = keyFromPassword(QuickCrypto, password, salt.toString("base64"));
  const cipher = QuickCrypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = QuickCrypto.Buffer.concat([cipher.update(contents, "utf8"), cipher.final()]);
  const envelope: EncryptedEnvelope = {
    format: "combat-coach-encrypted-backup",
    version: 1,
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
  return JSON.stringify(envelope);
}

export async function decryptBackup(contents: string, password: string) {
  const QuickCrypto = await crypto();
  const envelope = JSON.parse(contents) as Partial<EncryptedEnvelope>;
  if (
    envelope.format !== "combat-coach-encrypted-backup" ||
    envelope.version !== 1 ||
    !envelope.salt ||
    !envelope.iv ||
    !envelope.tag ||
    !envelope.ciphertext
  ) {
    throw new Error("This is not a supported encrypted Combat Coach backup.");
  }
  try {
    const key = keyFromPassword(QuickCrypto, password, envelope.salt);
    const decipher = QuickCrypto.createDecipheriv(
      "aes-256-gcm",
      key,
      QuickCrypto.Buffer.from(envelope.iv, "base64")
    );
    decipher.setAuthTag(QuickCrypto.Buffer.from(envelope.tag, "base64"));
    return QuickCrypto.Buffer.concat([
      decipher.update(QuickCrypto.Buffer.from(envelope.ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error("The backup password is incorrect or the backup is damaged.");
  }
}

export async function deviceBackupPassword() {
  const QuickCrypto = await crypto();
  let password = await SecureStore.getItemAsync(DEVICE_KEY);
  if (!password) {
    password = QuickCrypto.randomBytes(32).toString("base64");
    await SecureStore.setItemAsync(DEVICE_KEY, password);
  }
  return password;
}

export async function clearDeviceBackupKey() {
  await SecureStore.deleteItemAsync(DEVICE_KEY);
}
