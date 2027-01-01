import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Copy,
  Image,
  Keyboard,
  Mic,
  MoreVertical,
  Palette,
  Pin,
  Plus,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Share2,
  Square,
  Tag,
  Trash2,
  Undo2,
  UserPlus,
  X,
} from 'lucide-react';
import { EDITOR_COLORS, type ChecklistItem, type NoteItem } from '../data/notes';
import { NOTE_LIMITS } from '../lib/crypto';
import { DrawingPad } from './DrawingPad';
import {
  ShuffledKeyboard,
  createShuffledKeyMap,
} from './ShuffledKeyboard';

export interface NoteDraft {
  id?: string;
  title: string;
  body: string;
  checklist?: ChecklistItem[];
  color: string;
  pinned: boolean;
  label: string;
}

interface NoteEditorProps {
  open: boolean;
  note: NoteItem | null;
  startAsChecklist?: boolean;
  onClose: () => void;
  onSave: (draft: NoteDraft) => void;
  onDelete: (noteId?: string) => void;
  onRestore?: (noteId: string) => void;
  onCopy: (draft: Omit<NoteDraft, 'id' | 'pinned'>) => void;
  onArchive: (draft: NoteDraft) => void;
  onShare: (title: string, body: string, image?: string, audio?: string, video?: string) => void;
  onSendLabel: (title: string, body: string, image?: string, audio?: string, video?: string) => void;
  onToast: (msg: string) => void;
}

const MAX_VOICE_SECS = 18;
const MAX_VIDEO_SECS = 10;
const MAX_RAW_VIDEO_BYTES = 440_000;
const MAX_VIDEO_DATA_URL_LEN = 600_000;

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function pickAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
}

const IMAGE_COMPRESSION_STEPS: ReadonlyArray<[number, number]> = [
  [720, 0.62],
  [640, 0.52],
  [540, 0.44],
  [460, 0.36],
  [380, 0.3],
  [320, 0.25],
  [260, 0.22],
];

async function compressImageForChannel(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load image'));
      el.src = objectUrl;
    });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    let lastDataUrl = '';
    for (const [maxDim, quality] of IMAGE_COMPRESSION_STEPS) {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      lastDataUrl = canvas.toDataURL('image/jpeg', quality);
      if (lastDataUrl.length <= 29000) {
        return lastDataUrl;
      }
    }
    return lastDataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function pickVideoMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file'));
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(blob);
  });
}

function normalizeVideoMime(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.startsWith('video/mp4')) return 'video/mp4';
  if (lower.startsWith('video/quicktime')) return 'video/quicktime';
  if (lower.startsWith('video/3gpp')) return 'video/3gpp';
  return 'video/webm';
}

async function compressVideoForChannel(
  file: File,
  isCancelled: () => boolean,
): Promise<string> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video compression is not supported on this device');
  }
  const mimeType = pickVideoMimeType();
  if (!mimeType) {
    throw new Error('Video compression is not supported on this browser');
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.playsInline = true;
  video.preload = 'auto';
  video.muted = false;

  let audioCtx: AudioContext | null = null;
  let canvasStream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let rafId = 0;
  let stopTimer: number | null = null;
  let safetyTimer: number | null = null;

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('Unable to read video'));
      };
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onError);
      };
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('error', onError);
      video.load();
    });

    if (isCancelled()) throw new Error('Cancelled');

    const srcW = video.videoWidth || 320;
    const srcH = video.videoHeight || 240;
    const maxDim = 360;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    // Keep even dimensions for encoder compatibility
    const w = Math.max(2, Math.round((srcW * scale) / 2) * 2);
    const h = Math.max(2, Math.round((srcH * scale) / 2) * 2);

    const rawDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : MAX_VIDEO_SECS;
    const clipSecs = Math.min(rawDuration, MAX_VIDEO_SECS);
    const targetBytes = 385_000;
    const totalBps = Math.floor((targetBytes * 8) / Math.max(1, clipSecs));
    const audioBps = 24_000;
    const videoBps = Math.max(80_000, Math.min(260_000, totalBps - audioBps));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    canvasStream = canvas.captureStream(15);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Route audio via AudioContext without connecting to speakers so compression stays silent
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);
        const aTrack = dest.stream.getAudioTracks()[0];
        if (aTrack) combinedTracks.push(aTrack);
      }
    } catch {
      video.muted = true;
    }

    const mixedStream = new MediaStream(combinedTracks);
    const chunks: Blob[] = [];
    const mediaRecorder = new MediaRecorder(mixedStream, {
      mimeType,
      videoBitsPerSecond: videoBps,
      audioBitsPerSecond: audioBps,
    });
    recorder = mediaRecorder;
    const blobPromise = new Promise<Blob>((resolve, reject) => {
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      mediaRecorder.onerror = () => reject(new Error('Video compression failed'));
      mediaRecorder.onstop = () => {
        const cleanType = normalizeVideoMime(mediaRecorder.mimeType || mimeType);
        resolve(new Blob(chunks, { type: cleanType }));
      };
    });

    const drawFrame = () => {
      if (isCancelled() || video.paused || video.ended) return;
      ctx.drawImage(video, 0, 0, w, h);
      rafId = requestAnimationFrame(drawFrame);
    };

    const stopAll = () => {
      if (stopTimer) {
        window.clearTimeout(stopTimer);
        stopTimer = null;
      }
      if (safetyTimer) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      video.pause();
      if (mediaRecorder.state !== 'inactive') {
        try {
          mediaRecorder.stop();
        } catch {
          // Ignore stop errors
        }
      }
    };

    video.currentTime = 0;
    ctx.drawImage(video, 0, 0, w, h);
    mediaRecorder.start(250);
    video.onended = stopAll;
    stopTimer = window.setTimeout(stopAll, clipSecs * 1000 + 150);
    safetyTimer = window.setTimeout(stopAll, (MAX_VIDEO_SECS + 5) * 1000);

    try {
      await video.play();
    } catch {
      video.muted = true;
      await video.play();
    }
    drawFrame();

    const blob = await blobPromise;
    if (isCancelled()) throw new Error('Cancelled');
    if (blob.size === 0) throw new Error('Could not encode video');
    const dataUrl = await readBlobAsDataUrl(blob);
    if (!dataUrl || dataUrl.length > MAX_VIDEO_DATA_URL_LEN) {
      throw new Error('Video is too large — keep it under 10 seconds');
    }
    return dataUrl;
  } finally {
    if (stopTimer) window.clearTimeout(stopTimer);
    if (safetyTimer) window.clearTimeout(safetyTimer);
    if (rafId) cancelAnimationFrame(rafId);
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    video.onended = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    canvasStream?.getTracks().forEach((t) => t.stop());
    if (audioCtx) {
      void audioCtx.close().catch(() => undefined);
    }
    URL.revokeObjectURL(objectUrl);
  }
}

function checklistToText(items: ChecklistItem[]): string {
  return items
    .map((item) => item.text.trim())
    .filter(Boolean)
    .join('\n');
}

// Keep hidden real text in sync when editing via the normal system keyboard
function syncRealText(
  prevVisible: string,
  nextVisible: string,
  prevReal: string,
): string {
  if (prevVisible === prevReal) return nextVisible;
  let prefix = 0;
  const minLen = Math.min(prevVisible.length, nextVisible.length);
  while (prefix < minLen && prevVisible[prefix] === nextVisible[prefix]) {
    prefix++;
  }
  let suffix = 0;
  const prevRem = prevVisible.length - prefix;
  const nextRem = nextVisible.length - prefix;
  const maxSuffix = Math.min(prevRem, nextRem);
  while (
    suffix < maxSuffix &&
    prevVisible[prevVisible.length - 1 - suffix] ===
      nextVisible[nextVisible.length - 1 - suffix]
  ) {
    suffix++;
  }
  const inserted = nextVisible.slice(prefix, nextVisible.length - suffix);
  const realEnd = Math.max(prefix, prevReal.length - suffix);
  return prevReal.slice(0, prefix) + inserted + prevReal.slice(realEnd);
}

export const NoteEditor: React.FC<NoteEditorProps> = ({
  open,
  note,
  startAsChecklist = false,
  onClose,
  onSave,
  onDelete,
  onRestore,
  onCopy,
  onArchive,
  onShare,
  onSendLabel,
  onToast,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [checklist, setChecklist] = useState<ChecklistItem[] | null>(null);
  const [newItemText, setNewItemText] = useState('');
  const [color, setColor] = useState('#131314');
  const [pinned, setPinned] = useState(false);
  const [label, setLabel] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [labelEditorOpen, setLabelEditorOpen] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedAudio, setAttachedAudio] = useState<string | null>(null);
  const [attachedVideo, setAttachedVideo] = useState<string | null>(null);
  const [compressingVideo, setCompressingVideo] = useState(false);
  const [audioDuration, setAudioDuration] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [drawingOpen, setDrawingOpen] = useState(false);
  const [undoStack, setUndoStack] = useState<string[]>(['']);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  // Shuffled keypad state (shuffles fresh every time it opens)
  const [shuffleOpen, setShuffleOpen] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [keyMap, setKeyMap] = useState<Record<string, string>>(() =>
    createShuffledKeyMap(),
  );
  const [activeField, setActiveField] = useState<'title' | 'body' | 'item'>('body');

  // Parallel position-decoded text buffers sent on Labels / Share
  const realTitleRef = useRef('');
  const realBodyRef = useRef('');
  const realNewItemRef = useRef('');

  const menuRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const newItemRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const discardAudioRef = useRef(false);
  const recordSecsRef = useRef(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const videoCancelRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    const hasChecklist =
      Boolean(note?.checklist && note.checklist.length > 0) ||
      (!note && startAsChecklist);
    const initialTitle = note?.title ?? '';
    const initialBody = note?.body ?? '';
    const isDefault =
      !note?.color || note.color === '#202124' || note.color === '#131314';

    setTitle(initialTitle);
    setBody(initialBody);
    realTitleRef.current = initialTitle;
    realBodyRef.current = initialBody;
    realNewItemRef.current = '';

    setChecklist(
      hasChecklist
        ? note?.checklist
          ? note.checklist.map((i) => ({ ...i }))
          : []
        : null,
    );
    setNewItemText('');
    setColor(isDefault ? '#131314' : note!.color);
    setPinned(note?.pinned ?? false);
    setLabel(note?.label ?? '');
    setMenuOpen(false);
    setColorOpen(false);
    setLabelEditorOpen(false);
    videoCancelRef.current += 1;
    setAttachedImage(null);
    setAttachedAudio(null);
    setAttachedVideo(null);
    setCompressingVideo(false);
    setAudioDuration(0);
    setPreviewPlaying(false);
    setDrawingOpen(false);
    setShuffleOpen(false);
    setActiveField(hasChecklist ? 'item' : 'body');
    setUndoStack([initialBody]);
    setRedoStack([]);
    if (!note) {
      setTimeout(() => {
        if (startAsChecklist) {
          newItemRef.current?.focus();
        } else {
          bodyRef.current?.focus();
        }
      }, 60);
    }
  }, [open, note, startAsChecklist]);

  useEffect(() => {
    if (!open) {
      setKeyboardInset(0);
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;
    const updateInset = () => {
      const inset = Math.max(
        0,
        Math.round(window.innerHeight - (vv.height + vv.offsetTop)),
      );
      setKeyboardInset(inset > 40 ? inset : 0);
    };
    updateInset();
    vv.addEventListener('resize', updateInset);
    vv.addEventListener('scroll', updateInset);
    window.addEventListener('resize', updateInset);
    return () => {
      vv.removeEventListener('resize', updateInset);
      vv.removeEventListener('scroll', updateInset);
      window.removeEventListener('resize', updateInset);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      discardAudioRef.current = true;
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop errors
        }
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      setRecording(false);
      setRecordSecs(0);
      setPreviewPlaying(false);
      setDrawingOpen(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      videoCancelRef.current += 1;
      discardAudioRef.current = true;
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      previewAudioRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        moreBtnRef.current &&
        !moreBtnRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [menuOpen]);

  if (!open) return null;

  const isTrashed = Boolean(note?.trashed);
  const isDefaultBg = color === '#131314' || color === '#202124';

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    setPreviewPlaying(false);
  };

  const stopRecording = (discard = false) => {
    discardAudioRef.current = discard;
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors
      }
    } else {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      setRecording(false);
    }
  };

  const handleStartRecording = async () => {
    if (recording) {
      stopRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onToast('Voice recording is not supported on this device');
      return;
    }
    stopPreviewAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickAudioMimeType();
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 12000,
      });
      audioChunksRef.current = [];
      discardAudioRef.current = false;
      recordSecsRef.current = 0;
      setRecordSecs(0);
      setRecording(true);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setRecording(false);
        if (discardAudioRef.current) return;

        const blob = new Blob(audioChunksRef.current, {
          type: mimeType || recorder.mimeType || 'audio/webm',
        });
        audioChunksRef.current = [];
        if (blob.size === 0) return;

        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl || dataUrl.length > 44000) {
            onToast('Voice note was too long — keep it under 15s');
            return;
          }
          setAttachedAudio(dataUrl);
          setAudioDuration(Math.max(1, recordSecsRef.current));
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(250);
      recordTimerRef.current = window.setInterval(() => {
        recordSecsRef.current += 1;
        setRecordSecs(recordSecsRef.current);
        if (recordSecsRef.current >= MAX_VOICE_SECS) {
          stopRecording(false);
        }
      }, 1000);
    } catch {
      onToast('Microphone permission denied');
    }
  };

  const handleTogglePreviewAudio = () => {
    if (!attachedAudio) return;
    if (previewPlaying && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewPlaying(false);
      return;
    }
    stopPreviewAudio();
    const audio = new Audio(attachedAudio);
    previewAudioRef.current = audio;
    audio.onended = () => setPreviewPlaying(false);
    audio.onerror = () => setPreviewPlaying(false);
    void audio.play().then(
      () => setPreviewPlaying(true),
      () => setPreviewPlaying(false),
    );
  };

  const resetBuffers = () => {
    stopRecording(true);
    stopPreviewAudio();
    setTitle('');
    setBody('');
    realTitleRef.current = '';
    realBodyRef.current = '';
    realNewItemRef.current = '';
    setChecklist(null);
    setNewItemText('');
    videoCancelRef.current += 1;
    setAttachedImage(null);
    setAttachedAudio(null);
    setAttachedVideo(null);
    setCompressingVideo(false);
    setAudioDuration(0);
    setDrawingOpen(false);
    setUndoStack(['']);
    setRedoStack([]);
    setColorOpen(false);
    setShuffleOpen(false);
  };

  const buildDraft = (): NoteDraft => {
    const cleanChecklist = checklist
      ? [
          ...checklist
            .map((item) => ({ ...item, text: item.text.trim() }))
            .filter((item) => item.text.length > 0),
          ...(newItemText.trim()
            ? [{ text: newItemText.trim(), done: false }]
            : []),
        ]
      : undefined;

    return {
      id: note?.id,
      title: title.slice(0, NOTE_LIMITS.TITLE_MAX),
      body: cleanChecklist ? '' : body.slice(0, NOTE_LIMITS.BODY_MAX),
      checklist: cleanChecklist,
      color: isDefaultBg ? '#131314' : color,
      pinned,
      label: label.trim().slice(0, NOTE_LIMITS.LABEL_MAX),
    };
  };

  const getDecodedBodyForSend = () => {
    if (checklist) {
      const items = [
        ...checklist.map((i) => i.text.trim()).filter(Boolean),
        ...(realNewItemRef.current.trim()
          ? [realNewItemRef.current.trim()]
          : []),
      ];
      return items.join('\n');
    }
    return realBodyRef.current.trim();
  };

  const handleSaveAndClose = () => {
    const draft = buildDraft();
    const hasContent =
      draft.title.trim().length > 0 ||
      draft.body.trim().length > 0 ||
      Boolean(draft.checklist && draft.checklist.length > 0);
    if (hasContent || note) {
      onSave(draft);
    }
    setShuffleOpen(false);
    onClose();
  };

  const handleTitleChange = (val: string) => {
    const clipped = val.slice(0, NOTE_LIMITS.TITLE_MAX);
    realTitleRef.current = syncRealText(title, clipped, realTitleRef.current);
    setTitle(clipped);
  };

  const handleBodyChange = (val: string) => {
    const clipped = val.slice(0, NOTE_LIMITS.BODY_MAX);
    realBodyRef.current = syncRealText(body, clipped, realBodyRef.current);
    setBody(clipped);
    setUndoStack((prev) => [...prev.slice(-49), clipped]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    if (checklist || undoStack.length <= 1) return;
    const nextUndo = undoStack.slice(0, -1);
    const popped = undoStack[undoStack.length - 1];
    setUndoStack(nextUndo);
    setRedoStack((prev) => [...prev, popped]);
    const restored = nextUndo[nextUndo.length - 1];
    realBodyRef.current = restored;
    setBody(restored);
  };

  const handleRedo = () => {
    if (checklist || redoStack.length === 0) return;
    const nextRedo = redoStack.slice(0, -1);
    const restored = redoStack[redoStack.length - 1];
    setRedoStack(nextRedo);
    setUndoStack((prev) => [...prev, restored]);
    realBodyRef.current = restored;
    setBody(restored);
  };

  const handleToggleShuffle = () => {
    if (shuffleOpen) {
      setShuffleOpen(false);
      setTimeout(() => {
        if (activeField === 'title') titleRef.current?.focus();
        else if (activeField === 'item' && checklist) newItemRef.current?.focus();
        else bodyRef.current?.focus();
      }, 40);
    } else {
      // Fresh random layout every time it opens
      setKeyMap(createShuffledKeyMap());
      setColorOpen(false);
      titleRef.current?.blur();
      bodyRef.current?.blur();
      newItemRef.current?.blur();
      setShuffleOpen(true);
    }
  };

  const handleShuffledKey = (displayedChar: string, realChar: string) => {
    if (activeField === 'title') {
      if (displayedChar === '\n') {
        setActiveField(checklist ? 'item' : 'body');
        return;
      }
      if (title.length >= NOTE_LIMITS.TITLE_MAX) return;
      realTitleRef.current = (realTitleRef.current + realChar).slice(
        0,
        NOTE_LIMITS.TITLE_MAX,
      );
      setTitle((prev) => (prev + displayedChar).slice(0, NOTE_LIMITS.TITLE_MAX));
      return;
    }

    if (activeField === 'item' && checklist) {
      if (displayedChar === '\n') {
        handleAddChecklistItem();
        return;
      }
      realNewItemRef.current += realChar;
      setNewItemText((prev) => prev + displayedChar);
      return;
    }

    if (body.length >= NOTE_LIMITS.BODY_MAX) return;
    const nextVisible = (body + displayedChar).slice(0, NOTE_LIMITS.BODY_MAX);
    realBodyRef.current = (realBodyRef.current + realChar).slice(
      0,
      NOTE_LIMITS.BODY_MAX,
    );
    setBody(nextVisible);
    setUndoStack((prev) => [...prev.slice(-49), nextVisible]);
    setRedoStack([]);
  };

  const handleShuffledBackspace = () => {
    if (activeField === 'title') {
      if (!title.length) return;
      realTitleRef.current = realTitleRef.current.slice(0, -1);
      setTitle((prev) => prev.slice(0, -1));
      return;
    }

    if (activeField === 'item' && checklist) {
      if (!newItemText.length) return;
      realNewItemRef.current = realNewItemRef.current.slice(0, -1);
      setNewItemText((prev) => prev.slice(0, -1));
      return;
    }

    if (!body.length) return;
    const nextVisible = body.slice(0, -1);
    realBodyRef.current = realBodyRef.current.slice(0, -1);
    setBody(nextVisible);
    setUndoStack((prev) => [...prev.slice(-49), nextVisible]);
    setRedoStack([]);
  };

  const handleAddChecklistItem = () => {
    const text = newItemText.trim();
    if (!text) {
      newItemRef.current?.focus();
      return;
    }
    setChecklist((prev) => [...(prev ?? []), { text, done: false }]);
    setNewItemText('');
    realNewItemRef.current = '';
    if (!shuffleOpen) {
      setTimeout(() => newItemRef.current?.focus(), 20);
    }
  };

  const handleToggleChecklistMode = () => {
    if (checklist) {
      const converted = checklistToText([
        ...checklist,
        ...(newItemText.trim()
          ? [{ text: newItemText.trim(), done: false }]
          : []),
      ]);
      setChecklist(null);
      setNewItemText('');
      realNewItemRef.current = '';
      realBodyRef.current = converted;
      setBody(converted);
      setActiveField('body');
      setUndoStack((prev) => [...prev.slice(-49), converted]);
      setRedoStack([]);
      if (!shuffleOpen) {
        setTimeout(() => bodyRef.current?.focus(), 40);
      }
    } else {
      const lines = body
        .split('\n')
        .map((line) => line.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean);
      setChecklist(lines.map((text) => ({ text, done: false })));
      setBody('');
      realBodyRef.current = '';
      setActiveField('item');
      if (!shuffleOpen) {
        setTimeout(() => newItemRef.current?.focus(), 40);
      }
    }
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageForChannel(file);
        if (!compressed || compressed.length > 42000) {
          onToast('Image is too large to attach');
          return;
        }
        setAttachedImage(compressed);
      } catch {
        onToast('Unable to load image');
      }
      return;
    }
    if (file.type.startsWith('video/')) {
      const cancelToken = ++videoCancelRef.current;
      const isCancelled = () => videoCancelRef.current !== cancelToken;
      const supportedDirectTypes = new Set([
        'video/mp4',
        'video/webm',
        'video/quicktime',
        'video/3gpp',
      ]);
      if (
        file.size <= MAX_RAW_VIDEO_BYTES &&
        supportedDirectTypes.has(file.type.toLowerCase())
      ) {
        try {
          const dataUrl = await readBlobAsDataUrl(file);
          if (isCancelled()) return;
          if (dataUrl && dataUrl.length <= MAX_VIDEO_DATA_URL_LEN) {
            setAttachedVideo(dataUrl);
            return;
          }
        } catch {
          // Fall through to compression
        }
      }
      setCompressingVideo(true);
      try {
        const compressed = await compressVideoForChannel(file, isCancelled);
        if (isCancelled()) return;
        setAttachedVideo(compressed);
      } catch (err) {
        if (!isCancelled()) {
          onToast(
            err instanceof Error && err.message !== 'Cancelled'
              ? err.message
              : 'Video is too large — keep it under 10 seconds',
          );
        }
      } finally {
        if (!isCancelled()) setCompressingVideo(false);
      }
      return;
    }
    onToast('Please choose an image or short video');
  };

  const handleShareClick = () => {
    const currentTitle = realTitleRef.current.trim();
    const currentBody = getDecodedBodyForSend();
    const currentImage = attachedImage ?? undefined;
    const currentAudio = attachedAudio ?? undefined;
    const currentVideo = attachedVideo ?? undefined;
    setMenuOpen(false);
    resetBuffers();
    onClose();
    onShare(currentTitle, currentBody, currentImage, currentAudio, currentVideo);
  };

  const handleLabelClick = () => {
    const currentTitle = realTitleRef.current.trim();
    const currentBody = getDecodedBodyForSend();
    const currentImage = attachedImage ?? undefined;
    const currentAudio = attachedAudio ?? undefined;
    const currentVideo = attachedVideo ?? undefined;
    setMenuOpen(false);
    resetBuffers();
    onClose();
    onSendLabel(currentTitle, currentBody, currentImage, currentAudio, currentVideo);
  };

  const headerPillClass =
    'inline-flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#242628] text-[#e3e3e3] transition hover:bg-[#2f3134] active:scale-95 disabled:bg-[#1c1e20] disabled:text-[#66696d]';

  return (
    <div
      style={{ backgroundColor: isDefaultBg ? '#131314' : color }}
      className="fixed inset-0 z-50 flex flex-col transition-colors duration-200"
    >
      <header className="relative flex h-16 items-center justify-between px-3">
        <button
          type="button"
          onClick={handleSaveAndClose}
          aria-label="Save and go back"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#e3e3e3] transition hover:bg-white/8"
        >
          <ArrowLeft className="h-[22px] w-[22px]" />
        </button>

        <div className="flex items-center gap-2">
          {!checklist && (
            <>
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length <= 1}
                aria-label="Undo"
                className={headerPillClass}
              >
                <Undo2 className="h-[19px] w-[19px]" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo"
                className={headerPillClass}
              >
                <Redo2 className="h-[19px] w-[19px]" />
              </button>
            </>
          )}

          {isTrashed && note && onRestore && (
            <button
              type="button"
              onClick={() => {
                onRestore(note.id);
                onClose();
              }}
              aria-label="Restore note"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#242628] text-[#a8c7fa] transition hover:bg-[#2f3134] active:scale-95"
            >
              <RotateCcw className="h-[19px] w-[19px]" />
            </button>
          )}

          {!isTrashed && (
            <>
              <button
                type="button"
                onClick={() => setPinned((p) => !p)}
                aria-label={pinned ? 'Unpin note' : 'Pin note'}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-[14px] transition active:scale-95 ${
                  pinned
                    ? 'bg-[#2f4d78] text-[#d3e3fd]'
                    : 'bg-[#242628] text-[#e3e3e3] hover:bg-[#2f3134]'
                }`}
              >
                <Pin className="h-[19px] w-[19px]" fill={pinned ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={() => onToast('Collaborators unavailable in guest mode')}
                aria-label="Add collaborator"
                className={headerPillClass}
              >
                <UserPlus className="h-[19px] w-[19px]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onArchive(buildDraft());
                  onClose();
                }}
                aria-label="Archive note"
                className={headerPillClass}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-[20px] w-[20px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.85"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="4" y="4" width="16" height="16" rx="2.5" />
                  <path d="M8.5 8.5h7" />
                  <path d="M12 11v5.5" />
                  <path d="M9.5 14 12 16.5 14.5 14" />
                </svg>
              </button>
            </>
          )}

          <button
            ref={moreBtnRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((m) => !m);
            }}
            aria-label="More options"
            className={headerPillClass}
          >
            <MoreVertical className="h-[20px] w-[20px]" />
          </button>
        </div>

        {menuOpen && (
          <div
            ref={menuRef}
            className="absolute top-15 right-3 z-[60] min-w-[196px] rounded-2xl border border-white/10 bg-[#1e1f22] py-1.5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete(note?.id);
                onClose();
              }}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <Trash2 className="h-4 w-4 text-[#9aa0a6]" />
              <span>{isTrashed ? 'Delete forever' : 'Delete'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                const draft = buildDraft();
                onCopy({
                  title: draft.title,
                  body: draft.body,
                  checklist: draft.checklist,
                  color: draft.color,
                  label: draft.label,
                });
              }}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <Copy className="h-4 w-4 text-[#9aa0a6]" />
              <span>Make a copy</span>
            </button>
            <button
              type="button"
              onClick={handleShareClick}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <Share2 className="h-4 w-4 text-[#9aa0a6]" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onToast('Collaborators unavailable in guest mode');
              }}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <UserPlus className="h-4 w-4 text-[#9aa0a6]" />
              <span>Collaborator</span>
            </button>
            <button
              type="button"
              onClick={handleLabelClick}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <Tag className="h-4 w-4 text-[#9aa0a6]" />
              <span>Labels</span>
            </button>
          </div>
        )}
      </header>

      <div
        className={`mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-y-auto px-5 pt-3 ${
          shuffleOpen ? 'pb-[calc(410px+env(safe-area-inset-bottom,0px))]' : 'pb-28'
        }`}
      >
        <input
          ref={titleRef}
          type="text"
          value={title}
          inputMode={shuffleOpen ? 'none' : 'text'}
          maxLength={NOTE_LIMITS.TITLE_MAX}
          onFocus={() => setActiveField('title')}
          onClick={() => setActiveField('title')}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="Title"
          autoComplete="off"
          className={`font-display mb-4 w-full bg-transparent text-[23px] font-medium text-[#e3e3e3] placeholder-[#8e918f] outline-none ${
            shuffleOpen && activeField === 'title'
              ? 'border-b border-[#a8c7fa]/40 pb-1'
              : ''
          }`}
        />

        {attachedImage && (
          <div className="relative mb-4 w-fit max-w-full overflow-hidden rounded-2xl border border-white/10 bg-black/25">
            <img
              src={attachedImage}
              alt="Selected attachment"
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="pointer-events-none block max-h-60 w-auto max-w-full select-none object-contain"
            />
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              aria-label="Remove image"
              className="absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-[#e3e3e3] transition hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {compressingVideo && (
          <div className="mb-4 flex w-full max-w-sm items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 text-[13px] text-[#c4c7c5]">
            <span className="animate-pulse">Compressing video...</span>
            <button
              type="button"
              onClick={() => {
                videoCancelRef.current += 1;
                setCompressingVideo(false);
              }}
              aria-label="Cancel video compression"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#9aa0a6] hover:bg-white/8 hover:text-[#e3e3e3]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {!compressingVideo && attachedVideo && (
          <div
            className="relative mb-4 w-fit max-w-full overflow-hidden rounded-2xl border border-white/10 bg-black/40"
            onContextMenu={(e) => e.preventDefault()}
          >
            <video
              src={attachedVideo}
              controls
              playsInline
              controlsList="nodownload noplaybackrate noremoteplayback"
              disablePictureInPicture
              onContextMenu={(e) => e.preventDefault()}
              className="block max-h-60 w-auto max-w-full object-contain"
            />
            <button
              type="button"
              onClick={() => setAttachedVideo(null)}
              aria-label="Remove video"
              className="absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-[#e3e3e3] transition hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {recording && (
          <div className="mb-4 flex w-full max-w-sm items-center justify-between gap-3 rounded-2xl border border-[#f28b82]/35 bg-[#1e1f22] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#f28b82]" />
              <span className="text-[13.5px] font-medium tabular-nums text-[#e3e3e3]">
                {formatTimer(recordSecs)} / {formatTimer(MAX_VOICE_SECS)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stopRecording(true)}
                aria-label="Cancel recording"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#9aa0a6] hover:bg-white/8 hover:text-[#e3e3e3]"
              >
                <X className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#2f4d78] px-3 text-xs font-medium text-[#d3e3fd] hover:brightness-110"
              >
                <Square className="h-3 w-3" fill="currentColor" />
                <span>Stop</span>
              </button>
            </div>
          </div>
        )}

        {!recording && attachedAudio && (
          <div className="mb-4 flex w-full max-w-sm items-center gap-2.5 rounded-2xl border border-white/10 bg-[#1e1f22] px-3 py-2">
            <button
              type="button"
              onClick={handleTogglePreviewAudio}
              aria-label={previewPlaying ? 'Pause' : 'Play'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2f4d78] text-[#d3e3fd] transition hover:brightness-110"
            >
              {previewPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px]" />
              )}
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="h-1 flex-1 rounded-full bg-white/15" />
              <span className="shrink-0 text-xs tabular-nums text-[#9aa0a6]">
                {formatTimer(audioDuration)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                stopPreviewAudio();
                setAttachedAudio(null);
                setAudioDuration(0);
              }}
              aria-label="Remove voice note"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] hover:bg-white/8 hover:text-[#e3e3e3]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {labelEditorOpen && (
          <div className="mb-3 flex items-center gap-2">
            <Tag className="h-4 w-4 shrink-0 text-[#9aa0a6]" />
            <input
              type="text"
              value={label}
              maxLength={NOTE_LIMITS.LABEL_MAX}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Add label (e.g. Personal, Food, Music)"
              className="w-full rounded-xl border border-[#444746] bg-black/25 px-3 py-1.5 text-sm text-[#e3e3e3] placeholder-[#8e918f] outline-none focus:border-[#a8c7fa]"
            />
          </div>
        )}

        {checklist ? (
          <div className="flex flex-col gap-1.5">
            {checklist.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2.5 py-1">
                <button
                  type="button"
                  onClick={() =>
                    setChecklist((prev) =>
                      (prev ?? []).map((entry, i) =>
                        i === idx ? { ...entry, done: !entry.done } : entry,
                      ),
                    )
                  }
                  aria-label={item.done ? 'Mark incomplete' : 'Mark complete'}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e3e3e3]"
                >
                  {item.done ? (
                    <CheckSquare className="h-5 w-5 text-[#a8c7fa]" />
                  ) : (
                    <Square className="h-5 w-5" />
                  )}
                </button>

                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setChecklist((prev) =>
                      (prev ?? []).map((entry, i) =>
                        i === idx ? { ...entry, text: nextVal } : entry,
                      ),
                    );
                  }}
                  placeholder="List item"
                  className={`min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder-[#8e918f] ${
                    item.done ? 'text-[#8e918f] line-through' : 'text-[#e3e3e3]'
                  }`}
                />

                <button
                  type="button"
                  onClick={() =>
                    setChecklist((prev) => (prev ?? []).filter((_, i) => i !== idx))
                  }
                  aria-label="Delete list item"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#f28b82]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}

            <div className="mt-1 flex items-center gap-2.5 border-t border-white/10 pt-2">
              <button
                type="button"
                onClick={handleAddChecklistItem}
                aria-label="Add list item"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e3e3e3]"
              >
                <Plus className="h-5 w-5" />
              </button>
              <input
                ref={newItemRef}
                type="text"
                value={newItemText}
                inputMode={shuffleOpen ? 'none' : 'text'}
                onFocus={() => setActiveField('item')}
                onClick={() => setActiveField('item')}
                onChange={(e) => {
                  const val = e.target.value;
                  realNewItemRef.current = syncRealText(
                    newItemText,
                    val,
                    realNewItemRef.current,
                  );
                  setNewItemText(val);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddChecklistItem();
                  }
                }}
                placeholder="List item"
                className="min-w-0 flex-1 bg-transparent text-[16px] text-[#e3e3e3] placeholder-[#8e918f] outline-none"
              />
              {newItemText.trim() && (
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  className="rounded-full bg-[#2f4d78] px-3 py-1 text-xs font-medium text-[#d3e3fd]"
                >
                  Add
                </button>
              )}
            </div>
          </div>
        ) : (
          <textarea
            ref={bodyRef}
            value={body}
            inputMode={shuffleOpen ? 'none' : 'text'}
            maxLength={NOTE_LIMITS.BODY_MAX}
            onFocus={() => setActiveField('body')}
            onClick={() => setActiveField('body')}
            onChange={(e) => handleBodyChange(e.target.value)}
            placeholder="Note"
            className="min-h-[220px] w-full flex-1 resize-none bg-transparent text-[16px] leading-relaxed text-[#e3e3e3] placeholder-[#8e918f] outline-none"
          />
        )}

        {label && !labelEditorOpen && (
          <button
            type="button"
            onClick={() => setLabelEditorOpen(true)}
            className="mt-4 w-fit rounded-lg border border-[#444746] bg-[#1e1f22] px-2.5 py-1 text-xs font-medium text-[#c4c7c5] transition hover:text-[#e3e3e3]"
          >
            {label}
          </button>
        )}
      </div>

      {colorOpen && (
        <div
          style={
            !shuffleOpen && keyboardInset > 0
              ? { bottom: `${keyboardInset + 72}px` }
              : undefined
          }
          className={`fixed right-4 left-4 z-[57] mx-auto flex max-w-md gap-2.5 overflow-x-auto rounded-2xl border border-white/10 bg-[#1e1f22] p-3 shadow-2xl ${
            shuffleOpen
              ? 'bottom-[calc(392px+env(safe-area-inset-bottom,0px))]'
              : keyboardInset > 0
                ? ''
                : 'bottom-[calc(84px+env(safe-area-inset-bottom,0px))]'
          }`}
        >
          {EDITOR_COLORS.map((swatch) => {
            const swatchBg = swatch.hex === '#202124' ? '#131314' : swatch.hex;
            const selected =
              (swatch.hex === '#202124' && isDefaultBg) || color === swatch.hex;
            return (
              <button
                key={swatch.hex}
                type="button"
                aria-label={`Color ${swatch.name}`}
                onClick={() => setColor(swatchBg)}
                style={{ backgroundColor: swatchBg }}
                className={`h-8 w-8 shrink-0 rounded-full border-2 transition ${
                  selected
                    ? 'scale-110 border-[#a8c7fa]'
                    : 'border-white/25 hover:scale-105'
                }`}
              />
            );
          })}
        </div>
      )}

      <div
        style={
          !shuffleOpen && keyboardInset > 0
            ? { bottom: `${keyboardInset + 10}px` }
            : undefined
        }
        className={`fixed right-2 left-2 z-[56] flex justify-center sm:right-4 sm:left-4 ${
          shuffleOpen
            ? 'bottom-[calc(330px+env(safe-area-inset-bottom,0px))] transition-[bottom] duration-150'
            : keyboardInset > 0
              ? ''
              : 'pb-safe bottom-4 transition-[bottom] duration-150'
        }`}
      >
        <div className="flex h-[54px] max-w-full items-center gap-0.5 rounded-full bg-[#242628] px-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] ring-1 ring-white/[0.05] sm:gap-1 sm:px-3">
          <button
            type="button"
            onClick={handleToggleChecklistMode}
            aria-label={checklist ? 'Switch to plain text' : 'Switch to checklist'}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/8 active:scale-95 ${
              checklist ? 'text-[#a8c7fa]' : 'text-[#e3e3e3]'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-[22px] w-[22px]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3.5 7.5 5.2 9.2 8.5 5.8" />
              <path d="M12 7.5h8" />
              <path d="M3.5 16.5 5.2 18.2 8.5 14.8" />
              <path d="M12 16.5h8" />
            </svg>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={(e) => void handlePickPhoto(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={compressingVideo}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Add image or video"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/8 active:scale-95 disabled:opacity-50 ${
              attachedImage || attachedVideo ? 'text-[#a8c7fa]' : 'text-[#e3e3e3]'
            }`}
          >
            <Image className="h-[21px] w-[21px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={() => void handleStartRecording()}
            aria-label={recording ? 'Stop recording' : 'Voice note'}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/8 active:scale-95 ${
              recording
                ? 'bg-[#f28b82]/20 text-[#f28b82]'
                : attachedAudio
                  ? 'text-[#a8c7fa]'
                  : 'text-[#e3e3e3]'
            }`}
          >
            <Mic className="h-[21px] w-[21px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={() => {
              setShuffleOpen(false);
              setColorOpen(false);
              setDrawingOpen(true);
            }}
            aria-label="Drawing"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#e3e3e3] transition hover:bg-white/8 active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-[22px] w-[22px]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 17c2.5-3 4.5 1 6.5-1.5S13 11 15 9" />
              <path d="M13.5 14.5 19.5 8.5a1.8 1.8 0 0 0-2.5-2.5l-6 6-.8 3.3 3.3-.8Z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setColorOpen((c) => !c)}
            aria-label="Background color"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/8 active:scale-95 ${
              colorOpen ? 'text-[#a8c7fa]' : 'text-[#e3e3e3]'
            }`}
          >
            <Palette className="h-[21px] w-[21px]" strokeWidth={1.85} />
          </button>

          <div className="mx-1 h-5.5 w-px bg-white/15" />

          <button
            type="button"
            onClick={handleToggleShuffle}
            aria-label="Toggle alternate keyboard"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/8 active:scale-95 ${
              shuffleOpen ? 'bg-[#2f4d78] text-[#d3e3fd]' : 'text-[#e3e3e3]'
            }`}
          >
            <Keyboard className="h-[21px] w-[21px]" strokeWidth={1.85} />
          </button>

          <button
            type="button"
            onClick={handleSaveAndClose}
            aria-label="Save note"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#e3e3e3] transition hover:bg-white/8 active:scale-95"
          >
            <Check className="h-[21px] w-[21px]" strokeWidth={2} />
          </button>
        </div>
      </div>

      {shuffleOpen && (
        <ShuffledKeyboard
          keyMap={keyMap}
          onKey={handleShuffledKey}
          onBackspace={handleShuffledBackspace}
          onClose={handleToggleShuffle}
        />
      )}

      <DrawingPad
        open={drawingOpen}
        onClose={() => setDrawingOpen(false)}
        onDone={(dataUrl) => setAttachedImage(dataUrl)}
      />
    </div>
  );
};
