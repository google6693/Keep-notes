export const SYNC_COLLECTION = 'keep_notes_sync';
export const SECRET_DOC_IDS = ['DR1124', 'DR2411'] as const;
export type SecretDocId = (typeof SECRET_DOC_IDS)[number];
export const SECRET_DOC_ID: SecretDocId = 'DR1124';

export function isSecretDocId(value: string): value is SecretDocId {
  return (SECRET_DOC_IDS as readonly string[]).includes(value);
}

export const NOTE_LIMITS = {
  TITLE_MAX: 200,
  BODY_MAX: 20000,
  LABEL_MAX: 40,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  HEX_COLOR_PATTERN: /^#[0-9a-fA-F]{6}$/,
  BASE64_PATTERN: /^[A-Za-z0-9+/=]+$/,
  PAYLOAD_MAX: 850000,
} as const;

export interface EncryptedEnvelope {
  v: 1;
  salt: string;
  iv: string;
  payload: string;
}

export interface ReplyTarget {
  title?: string;
  body?: string;
}

export interface SecretMessageEntry {
  title: string;
  body: string;
  image?: string;
  audio?: string;
  video?: string;
  sentAt?: string;
  replyTo?: ReplyTarget;
}

export interface SecretNoteContent {
  title: string;
  body: string;
  messages?: SecretMessageEntry[];
}

const IMAGE_DATA_URL_PATTERN = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const AUDIO_DATA_URL_PATTERN = /^data:audio\/(?:webm|mp4|ogg|mpeg|wav|aac)(?:;[^,]+)?;base64,[A-Za-z0-9+/=]+$/;
const VIDEO_DATA_URL_PATTERN = /^data:video\/(?:mp4|webm|quicktime|3gpp)(?:;[^,]+)?;base64,[A-Za-z0-9+/=]+$/;

export function isSafeImageDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 42000 &&
    IMAGE_DATA_URL_PATTERN.test(value)
  );
}

export function isSafeAudioDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 44000 &&
    AUDIO_DATA_URL_PATTERN.test(value)
  );
}

export function isSafeVideoDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 600000 &&
    VIDEO_DATA_URL_PATTERN.test(value)
  );
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.length; i++) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptMessage(
  obj: SecretNoteContent,
  passphrase: string,
): Promise<EncryptedEnvelope> {
  const saltBuf = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuf);
  crypto.getRandomValues(salt);

  const ivBuf = new ArrayBuffer(12);
  const iv = new Uint8Array(ivBuf);
  crypto.getRandomValues(iv);

  const key = await deriveKey(passphrase, salt);
  const sanitizedMessages: SecretMessageEntry[] | undefined = Array.isArray(obj.messages)
    ? obj.messages
        .map((m) => {
          const cleanReply =
            m.replyTo && (m.replyTo.title?.trim() || m.replyTo.body?.trim())
              ? {
                  ...(m.replyTo.title?.trim()
                    ? { title: m.replyTo.title.trim().slice(0, 120) }
                    : {}),
                  ...(m.replyTo.body?.trim()
                    ? { body: m.replyTo.body.trim().slice(0, 200) }
                    : {}),
                }
              : undefined;
          const cleanImage = isSafeImageDataUrl(m.image) ? m.image : undefined;
          const cleanAudio = isSafeAudioDataUrl(m.audio) ? m.audio : undefined;
          const cleanVideo = isSafeVideoDataUrl(m.video) ? m.video : undefined;
          return {
            title: (m.title ?? '').slice(0, NOTE_LIMITS.TITLE_MAX),
            body: (m.body ?? '').slice(0, NOTE_LIMITS.BODY_MAX),
            ...(cleanImage ? { image: cleanImage } : {}),
            ...(cleanAudio ? { audio: cleanAudio } : {}),
            ...(cleanVideo ? { video: cleanVideo } : {}),
            ...(m.sentAt ? { sentAt: m.sentAt } : {}),
            ...(cleanReply ? { replyTo: cleanReply } : {}),
          };
        })
        .filter(
          (m) =>
            m.title.length > 0 ||
            m.body.length > 0 ||
            Boolean(m.image) ||
            Boolean(m.audio) ||
            Boolean(m.video),
        )
    : undefined;

  const trimmedMessages = sanitizedMessages ? [...sanitizedMessages] : undefined;
  let encoded = '';
  while (true) {
    const latest =
      trimmedMessages && trimmedMessages.length > 0
        ? trimmedMessages[trimmedMessages.length - 1]
        : null;
    const sanitized: SecretNoteContent = {
      title: (latest ? latest.title : obj.title).slice(0, NOTE_LIMITS.TITLE_MAX),
      body: (latest ? latest.body : obj.body).slice(0, NOTE_LIMITS.BODY_MAX),
      ...(trimmedMessages && trimmedMessages.length > 0
        ? { messages: trimmedMessages }
        : {}),
    };
    encoded = JSON.stringify(sanitized);
    // AES-GCM adds 16-byte tag; base64 expands by ~4/3. Keep safely under PAYLOAD_MAX (850000).
    if (
      enc.encode(encoded).byteLength <= 620000 ||
      !trimmedMessages ||
      trimmedMessages.length <= 1
    ) {
      break;
    }
    trimmedMessages.shift();
  }

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(encoded),
  );
  const payload = toBase64(ciphertext);
  if (payload.length > NOTE_LIMITS.PAYLOAD_MAX) {
    throw new Error('Encrypted note exceeds maximum allowed size.');
  }
  return {
    v: 1,
    salt: toBase64(salt),
    iv: toBase64(iv),
    payload,
  };
}

export async function decryptMessage(
  record: Pick<EncryptedEnvelope, 'salt' | 'iv' | 'payload'>,
  passphrase: string,
): Promise<SecretNoteContent> {
  const salt = fromBase64(record.salt);
  const iv = fromBase64(record.iv);
  const ciphertext = fromBase64(record.payload);
  const key = await deriveKey(passphrase, salt);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext,
  );
  const parsed = JSON.parse(dec.decode(plainBuf)) as Partial<SecretNoteContent>;
  const title = typeof parsed.title === 'string' ? parsed.title : '';
  const body = typeof parsed.body === 'string' ? parsed.body : '';
  const messages: SecretMessageEntry[] = Array.isArray(parsed.messages)
    ? parsed.messages
        .filter(
          (m): m is SecretMessageEntry =>
            Boolean(m) &&
            typeof m === 'object' &&
            (typeof m.title === 'string' || typeof m.body === 'string'),
        )
        .map((m) => {
          const replyTo =
            m.replyTo &&
            typeof m.replyTo === 'object' &&
            ((typeof m.replyTo.title === 'string' && m.replyTo.title.trim()) ||
              (typeof m.replyTo.body === 'string' && m.replyTo.body.trim()))
              ? {
                  ...(typeof m.replyTo.title === 'string' && m.replyTo.title.trim()
                    ? { title: m.replyTo.title.trim().slice(0, 120) }
                    : {}),
                  ...(typeof m.replyTo.body === 'string' && m.replyTo.body.trim()
                    ? { body: m.replyTo.body.trim().slice(0, 200) }
                    : {}),
                }
              : undefined;
          const image = isSafeImageDataUrl(m.image) ? m.image : undefined;
          const audio = isSafeAudioDataUrl(m.audio) ? m.audio : undefined;
          const video = isSafeVideoDataUrl(m.video) ? m.video : undefined;
          return {
            title: typeof m.title === 'string' ? m.title : '',
            body: typeof m.body === 'string' ? m.body : '',
            ...(image ? { image } : {}),
            ...(audio ? { audio } : {}),
            ...(video ? { video } : {}),
            ...(typeof m.sentAt === 'string' ? { sentAt: m.sentAt } : {}),
            ...(replyTo ? { replyTo } : {}),
          };
        })
        .filter(
          (m) =>
            m.title.length > 0 ||
            m.body.length > 0 ||
            Boolean(m.image) ||
            Boolean(m.audio) ||
            Boolean(m.video),
        )
    : title.length > 0 || body.length > 0
      ? [{ title, body }]
      : [];
  return { title, body, messages };
}
