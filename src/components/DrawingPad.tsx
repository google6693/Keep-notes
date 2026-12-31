import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Eraser, Trash2, Undo2 } from 'lucide-react';

interface DrawingPadProps {
  open: boolean;
  onClose: () => void;
  onDone: (dataUrl: string) => void;
}

const PEN_COLORS = [
  { hex: '#e3e3e3', label: 'White' },
  { hex: '#a8c7fa', label: 'Blue' },
  { hex: '#fdd663', label: 'Yellow' },
  { hex: '#f28b82', label: 'Red' },
  { hex: '#81c995', label: 'Green' },
] as const;

const PEN_SIZES = [
  { px: 2.5, label: 'Fine' },
  { px: 5, label: 'Medium' },
  { px: 10, label: 'Thick' },
] as const;

const BG_COLOR = '#1a1b1e';

const EXPORT_STEPS: ReadonlyArray<[number, number]> = [
  [720, 0.72],
  [640, 0.6],
  [540, 0.5],
  [460, 0.4],
  [380, 0.32],
];

export const DrawingPad: React.FC<DrawingPadProps> = ({ open, onClose, onDone }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<string[]>([]);
  const hasInkRef = useRef(false);

  const [color, setColor] = useState<string>(PEN_COLORS[0].hex);
  const [size, setSize] = useState<number>(PEN_SIZES[1].px);
  const [eraser, setEraser] = useState(false);
  const [canUndo, setCanUndo] = useState(false);

  useEffect(() => {
    if (!open) return;
    historyRef.current = [];
    hasInkRef.current = false;
    setCanUndo(false);
    setEraser(false);

    const initCanvas = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = BG_COLOR;
      ctx.fillRect(0, 0, rect.width, rect.height);
    };

    const raf = requestAnimationFrame(initCanvas);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  if (!open) return null;

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const snap = canvas.toDataURL('image/png');
      historyRef.current = [...historyRef.current.slice(-14), snap];
      setCanUndo(true);
    } catch {
      // Ignore snapshot errors
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const pt = getPoint(e);
    if (!canvas || !ctx || !pt) return;

    canvas.setPointerCapture(e.pointerId);
    pushSnapshot();
    drawingRef.current = true;
    lastPointRef.current = pt;
    hasInkRef.current = true;

    ctx.beginPath();
    ctx.fillStyle = eraser ? BG_COLOR : color;
    ctx.arc(pt.x, pt.y, (eraser ? size * 2.4 : size) / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    const pt = getPoint(e);
    const prev = lastPointRef.current;
    if (!ctx || !pt || !prev) return;

    ctx.beginPath();
    ctx.strokeStyle = eraser ? BG_COLOR : color;
    ctx.lineWidth = eraser ? size * 2.4 : size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = historyRef.current.pop();
    if (!canvas || !ctx || !prev) return;

    setCanUndo(historyRef.current.length > 0);
    const img = new window.Image();
    img.onload = () => {
      const rect = canvas.getBoundingClientRect();
      ctx.fillStyle = BG_COLOR;
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.drawImage(img, 0, 0, rect.width, rect.height);
    };
    img.src = prev;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushSnapshot();
    const rect = canvas.getBoundingClientRect();
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, rect.width, rect.height);
    hasInkRef.current = false;
  };

  const handleDone = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInkRef.current) {
      onClose();
      return;
    }

    const out = document.createElement('canvas');
    const octx = out.getContext('2d');
    if (!octx) {
      onClose();
      return;
    }

    let result = '';
    for (const [maxDim, quality] of EXPORT_STEPS) {
      const scale = Math.min(1, maxDim / Math.max(canvas.width || 1, canvas.height || 1));
      out.width = Math.max(1, Math.round(canvas.width * scale));
      out.height = Math.max(1, Math.round(canvas.height * scale));
      octx.fillStyle = BG_COLOR;
      octx.fillRect(0, 0, out.width, out.height);
      octx.drawImage(canvas, 0, 0, out.width, out.height);
      result = out.toDataURL('image/jpeg', quality);
      if (result.length <= 29000) break;
    }

    if (result) onDone(result);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[72] flex flex-col bg-[#131314]">
      <header className="flex h-15 shrink-0 items-center justify-between border-b border-white/8 px-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cancel drawing"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            aria-label="Undo stroke"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3] disabled:opacity-30"
          >
            <Undo2 className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear drawing"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#f28b82]"
          >
            <Trash2 className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            onClick={handleDone}
            aria-label="Attach drawing"
            className="ml-1 inline-flex h-9 items-center gap-1 rounded-full bg-[#2f4d78] px-3.5 text-xs font-medium text-[#d3e3fd] transition hover:brightness-110 active:scale-95"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Done</span>
          </button>
        </div>
      </header>

      <div ref={containerRef} className="relative flex-1 overflow-hidden bg-[#1a1b1e]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="h-full w-full touch-none"
        />
      </div>

      <footer className="pb-[calc(12px+env(safe-area-inset-bottom,0px))] flex shrink-0 items-center justify-between gap-2 border-t border-white/8 bg-[#131314] px-3 pt-3">
        <div className="flex items-center gap-2">
          {PEN_COLORS.map((c) => {
            const active = !eraser && color === c.hex;
            return (
              <button
                key={c.hex}
                type="button"
                aria-label={c.label}
                onClick={() => {
                  setEraser(false);
                  setColor(c.hex);
                }}
                style={{ backgroundColor: c.hex }}
                className={`h-7 w-7 rounded-full transition ${
                  active ? 'scale-110 ring-2 ring-[#a8c7fa] ring-offset-2 ring-offset-[#131314]' : 'opacity-80 hover:opacity-100'
                }`}
              />
            );
          })}
          <button
            type="button"
            aria-label="Eraser"
            onClick={() => setEraser((e) => !e)}
            className={`ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full transition ${
              eraser
                ? 'bg-[#2f4d78] text-[#d3e3fd]'
                : 'bg-[#1e1f22] text-[#c4c7c5] hover:bg-[#2a2b2f]'
            }`}
          >
            <Eraser className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {PEN_SIZES.map((s) => {
            const active = size === s.px;
            return (
              <button
                key={s.label}
                type="button"
                aria-label={`${s.label} stroke`}
                onClick={() => setSize(s.px)}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition ${
                  active ? 'bg-[#2f4d78]' : 'bg-[#1e1f22] hover:bg-[#2a2b2f]'
                }`}
              >
                <span
                  style={{ width: s.px + 2, height: s.px + 2 }}
                  className="rounded-full bg-[#e3e3e3]"
                />
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
};
