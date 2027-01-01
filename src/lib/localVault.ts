import {
  isSafeAudioDataUrl,
  isSafeImageDataUrl,
  isSafeVideoDataUrl,
  type ReplyTarget,
  type SecretMessageEntry,
} from './crypto';

export type VaultDirection = 'sent' | 'received';

export interface VaultEntry extends SecretMessageEntry {
  id: string;
  direction: VaultDirection;
  savedAt: string;
}

interface VaultConfigRecord {
  key: 'config';
  salt: string;
  iv: string;
  encryptedPrivateKey: string;
  publicKeySpki: string;
  createdAt: string;
}

interface VaultCipherRecord {
  id: string;
  dedupeHash: string;
  ts: number;
  iv: string;
  wrappedKey: string;
  ciphertext: string;
}

interface VaultExportPayload {
  format: 'keep-local-vault-v1';
  exportedAt: string;
  config: VaultConfigRecord;
  records: VaultCipherRecord[];
}

const DB_NAME = 'keep_notes_local_vault_v1';
const DB_VERSION = 1;
const STORE_META = 'meta';
const STORE_RECORDS = 'records';
const PBKDF2_ITERATIONS = 150_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        const store = db.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
        store.createIndex('dedupeHash', 'dedupeHash', { unique: true });
        store.createIndex('ts', 'ts', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open vault'));
  });
}

async function getMetaConfig(db: IDBDatabase): Promise<VaultConfigRecord | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get('config');
    req.onsuccess = () => resolve((req.result as VaultConfigRecord | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to read vault config'));
  });
}

async function putMetaConfig(db: IDBDatabase, config: VaultConfigRecord): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(config);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to write vault config'));
  });
}

async function getAllCipherRecords(db: IDBDatabase): Promise<VaultCipherRecord[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readonly');
    const req = tx.objectStore(STORE_RECORDS).getAll();
    req.onsuccess = () => resolve((req.result as VaultCipherRecord[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('Failed to read records'));
  });
}

async function hasDedupeHash(db: IDBDatabase, dedupeHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readonly');
    const index = tx.objectStore(STORE_RECORDS).index('dedupeHash');
    const req = index.getKey(dedupeHash);
    req.onsuccess = () => resolve(req.result !== undefined);
    req.onerror = () => reject(req.error ?? new Error('Failed to check duplicate'));
  });
}

async function putCipherRecord(db: IDBDatabase, record: VaultCipherRecord): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    const req = tx.objectStore(STORE_RECORDS).add(record);
    req.onerror = () => {
      // Ignore duplicate unique index constraint errors cleanly
      tx.abort();
      resolve();
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => resolve();
  });
}

async function deriveWrappingKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function importPublicKey(spkiB64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'spki',
    base64ToBytes(spkiB64),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt'],
  );
}

async function decryptPrivateKey(
  config: VaultConfigRecord,
  passphrase: string,
): Promise<CryptoKey> {
  const wrapKey = await deriveWrappingKey(passphrase, base64ToBytes(config.salt));
  const pkcs8 = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(config.iv) },
    wrapKey,
    base64ToBytes(config.encryptedPrivateKey),
  );
  return crypto.subtle.importKey(
    'pkcs8',
    pkcs8,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['decrypt'],
  );
}

async function computeDedupeHash(
  entry: SecretMessageEntry,
  direction: VaultDirection,
): Promise<string> {
  const seed = [
    direction,
    entry.sentAt ?? '',
    (entry.title ?? '').slice(0, 80),
    (entry.body ?? '').slice(0, 120),
    entry.image ? String(entry.image.length) : '0',
    entry.image ? entry.image.slice(-24) : '',
    entry.audio ? String(entry.audio.length) : '0',
    entry.audio ? entry.audio.slice(-24) : '',
    entry.video ? String(entry.video.length) : '0',
    entry.video ? entry.video.slice(-24) : '',
  ].join('|');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function encryptRecordForPublicKey(
  publicKey: CryptoKey,
  payload: {
    direction: VaultDirection;
    title: string;
    body: string;
    image?: string;
    audio?: string;
    video?: string;
    sentAt?: string;
    savedAt: string;
    replyTo?: ReplyTarget;
  },
  dedupeHash: string,
  ts: number,
): Promise<VaultCipherRecord> {
  const dataKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt'],
  );
  const rawDataKey = await crypto.subtle.exportKey('raw', dataKey);
  const wrappedKey = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicKey,
    rawDataKey,
  );
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    dataKey,
    encoded,
  );
  const id = `v_${ts.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    dedupeHash,
    ts,
    iv: bytesToBase64(iv),
    wrappedKey: bytesToBase64(new Uint8Array(wrappedKey)),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

function sanitizeVaultEntry(
  id: string,
  raw: Record<string, unknown>,
  fallbackTs: number,
): VaultEntry {
  const direction: VaultDirection = raw.direction === 'sent' ? 'sent' : 'received';
  const title = typeof raw.title === 'string' ? raw.title : '';
  const body = typeof raw.body === 'string' ? raw.body : '';
  const image =
    typeof raw.image === 'string' && isSafeImageDataUrl(raw.image)
      ? raw.image
      : undefined;
  const audio =
    typeof raw.audio === 'string' && isSafeAudioDataUrl(raw.audio)
      ? raw.audio
      : undefined;
  const video =
    typeof raw.video === 'string' && isSafeVideoDataUrl(raw.video)
      ? raw.video
      : undefined;
  const sentAt = typeof raw.sentAt === 'string' ? raw.sentAt : undefined;
  const savedAt =
    typeof raw.savedAt === 'string' ? raw.savedAt : new Date(fallbackTs).toISOString();
  const rawReply =
    raw.replyTo && typeof raw.replyTo === 'object'
      ? (raw.replyTo as Record<string, unknown>)
      : null;
  const replyTo: ReplyTarget | undefined =
    rawReply &&
    (typeof rawReply.title === 'string' || typeof rawReply.body === 'string')
      ? {
          ...(typeof rawReply.title === 'string' && rawReply.title.trim()
            ? { title: rawReply.title.trim().slice(0, 120) }
            : {}),
          ...(typeof rawReply.body === 'string' && rawReply.body.trim()
            ? { body: rawReply.body.trim().slice(0, 200) }
            : {}),
        }
      : undefined;

  return {
    id,
    direction,
    title,
    body,
    ...(image ? { image } : {}),
    ...(audio ? { audio } : {}),
    ...(video ? { video } : {}),
    ...(sentAt ? { sentAt } : {}),
    savedAt,
    ...(replyTo ? { replyTo } : {}),
  };
}

async function decryptRecordWithPrivateKey(
  privateKey: CryptoKey,
  record: VaultCipherRecord,
): Promise<VaultEntry> {
  const rawDataKey = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    privateKey,
    base64ToBytes(record.wrappedKey),
  );
  const dataKey = await crypto.subtle.importKey(
    'raw',
    rawDataKey,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(record.iv) },
    dataKey,
    base64ToBytes(record.ciphertext),
  );
  const parsed = JSON.parse(new TextDecoder().decode(plaintext)) as Record<
    string,
    unknown
  >;
  return sanitizeVaultEntry(record.id, parsed, record.ts);
}

export async function isLocalVaultConfigured(): Promise<boolean> {
  try {
    const db = await openVaultDb();
    try {
      const cfg = await getMetaConfig(db);
      return Boolean(cfg && cfg.publicKeySpki && cfg.encryptedPrivateKey);
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export async function setupLocalVault(passphrase: string): Promise<CryptoKey> {
  const trimmed = passphrase;
  if (trimmed.length < 6) {
    throw new Error('Passphrase must be at least 6 characters.');
  }
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt'],
  );
  const spki = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const wrapKey = await deriveWrappingKey(trimmed, salt);
  const encryptedPrivateKey = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrapKey,
    pkcs8,
  );

  const config: VaultConfigRecord = {
    key: 'config',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    encryptedPrivateKey: bytesToBase64(new Uint8Array(encryptedPrivateKey)),
    publicKeySpki: bytesToBase64(new Uint8Array(spki)),
    createdAt: new Date().toISOString(),
  };

  const db = await openVaultDb();
  try {
    await putMetaConfig(db, config);
  } finally {
    db.close();
  }

  return crypto.subtle.importKey(
    'pkcs8',
    pkcs8,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['decrypt'],
  );
}

export async function unlockLocalVault(passphrase: string): Promise<CryptoKey> {
  const db = await openVaultDb();
  try {
    const config = await getMetaConfig(db);
    if (!config) {
      throw new Error('Backup is not enabled on this device.');
    }
    return await decryptPrivateKey(config, passphrase);
  } finally {
    db.close();
  }
}

export async function saveVaultMessageIfEnabled(
  entry: SecretMessageEntry,
  direction: VaultDirection,
): Promise<boolean> {
  if (!entry.title && !entry.body && !entry.image && !entry.audio && !entry.video) {
    return false;
  }
  try {
    const db = await openVaultDb();
    try {
      const config = await getMetaConfig(db);
      if (!config?.publicKeySpki) return false;
      const dedupeHash = await computeDedupeHash(entry, direction);
      if (await hasDedupeHash(db, dedupeHash)) return false;

      const publicKey = await importPublicKey(config.publicKeySpki);
      const parsedTime = entry.sentAt ? Date.parse(entry.sentAt) : NaN;
      const ts = Number.isFinite(parsedTime) ? parsedTime : Date.now();
      const record = await encryptRecordForPublicKey(
        publicKey,
        {
          direction,
          title: entry.title ?? '',
          body: entry.body ?? '',
          ...(entry.image ? { image: entry.image } : {}),
          ...(entry.audio ? { audio: entry.audio } : {}),
          ...(entry.video ? { video: entry.video } : {}),
          ...(entry.sentAt ? { sentAt: entry.sentAt } : {}),
          savedAt: new Date().toISOString(),
          ...(entry.replyTo ? { replyTo: entry.replyTo } : {}),
        },
        dedupeHash,
        ts,
      );
      await putCipherRecord(db, record);
      return true;
    } finally {
      db.close();
    }
  } catch {
    // Never interrupt messaging if local storage is unavailable
    return false;
  }
}

export async function listVaultMessages(privateKey: CryptoKey): Promise<VaultEntry[]> {
  const db = await openVaultDb();
  try {
    const records = await getAllCipherRecords(db);
    const decrypted: VaultEntry[] = [];
    for (const rec of records) {
      try {
        decrypted.push(await decryptRecordWithPrivateKey(privateKey, rec));
      } catch {
        // Skip unreadable record
      }
    }
    decrypted.sort((a, b) => {
      const ta = Date.parse(a.sentAt ?? a.savedAt) || 0;
      const tb = Date.parse(b.sentAt ?? b.savedAt) || 0;
      return tb - ta;
    });
    return decrypted;
  } finally {
    db.close();
  }
}

export async function exportEncryptedVault(): Promise<Blob> {
  const db = await openVaultDb();
  try {
    const config = await getMetaConfig(db);
    if (!config) {
      throw new Error('Backup is not enabled on this device.');
    }
    const records = await getAllCipherRecords(db);
    const payload: VaultExportPayload = {
      format: 'keep-local-vault-v1',
      exportedAt: new Date().toISOString(),
      config,
      records,
    };
    return new Blob([JSON.stringify(payload)], { type: 'application/octet-stream' });
  } finally {
    db.close();
  }
}

export async function importEncryptedVault(
  fileText: string,
  passphrase: string,
  existingPrivateKey?: CryptoKey | null,
): Promise<{ importedCount: number; privateKey: CryptoKey }> {
  let parsed: VaultExportPayload;
  try {
    parsed = JSON.parse(fileText) as VaultExportPayload;
  } catch {
    throw new Error('Invalid backup file.');
  }
  if (
    !parsed ||
    parsed.format !== 'keep-local-vault-v1' ||
    !parsed.config?.publicKeySpki ||
    !parsed.config?.encryptedPrivateKey ||
    !Array.isArray(parsed.records)
  ) {
    throw new Error('Invalid backup file format.');
  }

  let importPrivateKey: CryptoKey;
  try {
    importPrivateKey = await decryptPrivateKey(parsed.config, passphrase);
  } catch {
    throw new Error('Incorrect passphrase for this backup file.');
  }

  const db = await openVaultDb();
  try {
    const existingConfig = await getMetaConfig(db);
    if (!existingConfig) {
      await putMetaConfig(db, parsed.config);
      let count = 0;
      for (const rec of parsed.records) {
        if (!rec?.id || !rec.dedupeHash || !rec.iv || !rec.wrappedKey || !rec.ciphertext) {
          continue;
        }
        if (!(await hasDedupeHash(db, rec.dedupeHash))) {
          await putCipherRecord(db, rec);
          count += 1;
        }
      }
      return { importedCount: count, privateKey: importPrivateKey };
    }

    // Merge into existing local vault by re-encrypting under the local public key
    const localPublicKey = await importPublicKey(existingConfig.publicKeySpki);
    let count = 0;
    for (const rec of parsed.records) {
      if (!rec?.dedupeHash || (await hasDedupeHash(db, rec.dedupeHash))) {
        continue;
      }
      try {
        const entry = await decryptRecordWithPrivateKey(importPrivateKey, rec);
        const reEncrypted = await encryptRecordForPublicKey(
          localPublicKey,
          {
            direction: entry.direction,
            title: entry.title,
            body: entry.body,
            ...(entry.image ? { image: entry.image } : {}),
            ...(entry.audio ? { audio: entry.audio } : {}),
            ...(entry.video ? { video: entry.video } : {}),
            ...(entry.sentAt ? { sentAt: entry.sentAt } : {}),
            savedAt: entry.savedAt,
            ...(entry.replyTo ? { replyTo: entry.replyTo } : {}),
          },
          rec.dedupeHash,
          rec.ts || Date.now(),
        );
        await putCipherRecord(db, reEncrypted);
        count += 1;
      } catch {
        // Skip corrupt record
      }
    }
    const localPrivateKey =
      existingPrivateKey ?? (await decryptPrivateKey(existingConfig, passphrase));
    return { importedCount: count, privateKey: localPrivateKey };
  } finally {
    db.close();
  }
}

export async function clearVaultMessages(): Promise<void> {
  const db = await openVaultDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDS, 'readwrite');
      tx.objectStore(STORE_RECORDS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear messages'));
    });
  } finally {
    db.close();
  }
}

export async function wipeLocalVault(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportReadableVaultHtml(entries: VaultEntry[]): Blob {
  const rows = entries
    .map((entry) => {
      const isSent = entry.direction === 'sent';
      const rawDate = new Date(entry.sentAt ?? entry.savedAt);
      const dateLabel = Number.isNaN(rawDate.getTime())
        ? ''
        : rawDate.toLocaleString([], {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          });
      const replyPreview = entry.replyTo
        ? [entry.replyTo.title, entry.replyTo.body].filter(Boolean).join(' — ')
        : '';
      const replyHtml = replyPreview
        ? `<div class="reply">${escapeHtml(replyPreview)}</div>`
        : '';
      const imgHtml =
        entry.image && isSafeImageDataUrl(entry.image)
          ? `<img class="photo" src="${escapeHtml(entry.image)}" alt="" />`
          : '';
      const audioHtml =
        entry.audio && isSafeAudioDataUrl(entry.audio)
          ? `<audio class="audio" controls src="${escapeHtml(entry.audio)}"></audio>`
          : '';
      const videoHtml =
        entry.video && isSafeVideoDataUrl(entry.video)
          ? `<video class="photo" controls playsinline src="${escapeHtml(entry.video)}"></video>`
          : '';
      const titleHtml = entry.title
        ? `<div class="title">${escapeHtml(entry.title)}</div>`
        : '';
      const bodyHtml = entry.body
        ? `<div class="body">${escapeHtml(entry.body)}</div>`
        : '';

      return `<article class="msg">
  <div class="meta">
    <span class="badge ${isSent ? 'sent' : 'recv'}">${isSent ? '↗ Sent' : '↙ Received'}</span>
    <span class="time">${escapeHtml(dateLabel)}</span>
  </div>
  ${replyHtml}
  ${imgHtml}
  ${videoHtml}
  ${audioHtml}
  ${titleHtml}
  ${bodyHtml}
</article>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Saved Items</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px 16px 48px;
      background: #131314;
      color: #e3e3e3;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    main { max-width: 720px; margin: 0 auto; }
    .msg {
      padding: 16px 0;
      border-bottom: 1px solid rgba(255,255,255,0.1);
    }
    .meta {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
      font-size: 12px;
      color: #9aa0a6;
    }
    .badge {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
    }
    .sent { background: rgba(47,77,120,0.55); color: #a8c7fa; }
    .recv { background: rgba(255,255,255,0.08); color: #c4c7c5; }
    .reply {
      margin-bottom: 10px;
      padding: 6px 10px;
      border-left: 2px solid rgba(168,199,250,0.65);
      background: rgba(255,255,255,0.04);
      color: #9aa0a6;
      font-size: 13px;
      border-radius: 0 6px 6px 0;
    }
    .photo {
      display: block;
      max-width: 100%;
      max-height: 70vh;
      margin-bottom: 10px;
      border-radius: 12px;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .audio {
      display: block;
      width: 100%;
      max-width: 300px;
      margin-bottom: 10px;
    }
    .title {
      font-size: 19px;
      font-weight: 600;
      margin-bottom: 6px;
    }
    .body {
      font-size: 15px;
      line-height: 1.55;
      white-space: pre-wrap;
      word-break: break-word;
    }
  </style>
</head>
<body>
  <main>
    ${rows || '<p style="color:#9aa0a6;text-align:center;margin-top:64px;">No items</p>'}
  </main>
</body>
</html>`;

  return new Blob([html], { type: 'text/html;charset=utf-8' });
}
