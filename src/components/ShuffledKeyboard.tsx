import React, { useState } from 'react';
import {
  ArrowBigUp,
  ChevronDown,
  ClipboardList,
  CornerDownLeft,
  Delete,
  Globe,
  LayoutGrid,
  Mic,
  Settings,
  Smile,
} from 'lucide-react';

export const QWERTY_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
] as const;

const TOP_ROW_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;

const SYMBOL_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['@', '#', '$', '_', '&', '-', '+', '(', ')'],
  ['*', '"', "'", ':', ';', '!', '?'],
] as const;

export const ALL_QWERTY_LETTERS = QWERTY_ROWS.flat();

export function createShuffledKeyMap(): Record<string, string> {
  const letters = [...ALL_QWERTY_LETTERS];
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  const map: Record<string, string> = {};
  for (let i = 0; i < ALL_QWERTY_LETTERS.length; i++) {
    map[ALL_QWERTY_LETTERS[i]] = letters[i];
  }
  return map;
}

interface ShuffledKeyboardProps {
  keyMap: Record<string, string>;
  onKey: (displayedChar: string, realChar: string) => void;
  onBackspace: () => void;
  onClose: () => void;
}

export const ShuffledKeyboard: React.FC<ShuffledKeyboardProps> = ({
  keyMap,
  onKey,
  onBackspace,
  onClose,
}) => {
  const [shifted, setShifted] = useState(false);
  const [symbolsMode, setSymbolsMode] = useState(false);

  const handlePress = (
    e: React.PointerEvent<HTMLButtonElement>,
    action: () => void,
  ) => {
    e.preventDefault();
    action();
  };

  const emitLetter = (qwertyKey: string) => {
    const mapped = keyMap[qwertyKey] ?? qwertyKey;
    const displayed = shifted ? mapped.toUpperCase() : mapped;
    const real = shifted ? qwertyKey.toUpperCase() : qwertyKey;
    onKey(displayed, real);
    if (shifted) setShifted(false);
  };

  const keyBase =
    'relative flex h-[48px] min-w-0 flex-1 select-none items-center justify-center rounded-[8px] bg-[#2a2b2f] text-[22px] font-normal text-[#e3e3e3] transition-transform active:scale-95 active:bg-[#3f4d6b]';

  const sideActionKey =
    'flex h-[48px] w-[52px] shrink-0 select-none items-center justify-center rounded-[12px] bg-[#3c4557] text-[#e3e3e3] transition-transform active:scale-95 active:brightness-110';

  const bottomSymbolKey =
    'flex h-[46px] w-[42px] shrink-0 select-none items-center justify-center rounded-[12px] bg-[#2a2b2f] text-[20px] text-[#e3e3e3] transition-transform active:scale-95 active:bg-[#3c4557]';

  return (
    <div
      className="fixed right-0 bottom-0 left-0 z-[55] bg-[#16171a] pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom,0px))] select-none"
      role="group"
      aria-label="Custom keyboard"
    >
      {/* Top Gboard-style utility strip */}
      <div className="mx-auto mb-1.5 flex h-10 max-w-[600px] items-center justify-between px-4">
        <button
          type="button"
          onPointerDown={(e) => handlePress(e, onClose)}
          aria-label="Switch to standard keyboard"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 active:scale-95"
        >
          <LayoutGrid className="h-5 w-5" />
        </button>
        <span className="inline-flex h-8 w-8 items-center justify-center text-[#c4c7c5]">
          <ClipboardList className="h-5 w-5" />
        </span>
        <button
          type="button"
          onPointerDown={(e) => handlePress(e, onClose)}
          aria-label="Switch to system keyboard"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 active:scale-95"
        >
          <Settings className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => handlePress(e, onClose)}
          aria-label="Standard keyboard"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#2a2b2f] text-[#c4c7c5] transition hover:bg-[#35373c] active:scale-95"
        >
          <Mic className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Main key grid — full width & Gboard proportions */}
      <div className="mx-auto flex max-w-[600px] flex-col gap-[9px] px-[5px]">
        {symbolsMode ? (
          <>
            <div className="flex gap-[6px]">
              {SYMBOL_ROWS[0].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onPointerDown={(e) => handlePress(e, () => onKey(sym, sym))}
                  className={keyBase}
                >
                  {sym}
                </button>
              ))}
            </div>
            <div className="flex gap-[6px] px-[16px]">
              {SYMBOL_ROWS[1].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onPointerDown={(e) => handlePress(e, () => onKey(sym, sym))}
                  className={keyBase}
                >
                  {sym}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-[6px]">
              <button
                type="button"
                aria-label="Letters"
                onPointerDown={(e) => handlePress(e, () => setSymbolsMode(false))}
                className={`${sideActionKey} text-[14px] font-medium`}
              >
                ABC
              </button>
              {SYMBOL_ROWS[2].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onPointerDown={(e) => handlePress(e, () => onKey(sym, sym))}
                  className={keyBase}
                >
                  {sym}
                </button>
              ))}
              <button
                type="button"
                aria-label="Backspace"
                onPointerDown={(e) => handlePress(e, onBackspace)}
                className={sideActionKey}
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Row 1 (10 keys with subtle 1-0 superscripts) */}
            <div className="flex gap-[6px]">
              {QWERTY_ROWS[0].map((qwertyKey, idx) => {
                const label = keyMap[qwertyKey] ?? qwertyKey;
                return (
                  <button
                    key={qwertyKey}
                    type="button"
                    onPointerDown={(e) =>
                      handlePress(e, () => emitLetter(qwertyKey))
                    }
                    className={keyBase}
                  >
                    <span className="pointer-events-none absolute top-[3px] right-[5px] text-[10px] leading-none text-[#9aa0a6]">
                      {TOP_ROW_DIGITS[idx]}
                    </span>
                    <span className="pt-[3px]">
                      {shifted ? label.toUpperCase() : label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Row 2 (9 keys, indented like Gboard) */}
            <div className="flex gap-[6px] px-[18px]">
              {QWERTY_ROWS[1].map((qwertyKey) => {
                const label = keyMap[qwertyKey] ?? qwertyKey;
                return (
                  <button
                    key={qwertyKey}
                    type="button"
                    onPointerDown={(e) =>
                      handlePress(e, () => emitLetter(qwertyKey))
                    }
                    className={keyBase}
                  >
                    {shifted ? label.toUpperCase() : label}
                  </button>
                );
              })}
            </div>

            {/* Row 3 (Shift + 7 keys + Backspace) */}
            <div className="flex items-center gap-[6px]">
              <button
                type="button"
                aria-label="Shift"
                onPointerDown={(e) =>
                  handlePress(e, () => setShifted((prev) => !prev))
                }
                className={`${sideActionKey} ${
                  shifted ? '!bg-[#a8c7fa] !text-[#131314]' : ''
                }`}
              >
                <ArrowBigUp
                  className="h-6 w-6"
                  fill={shifted ? 'currentColor' : 'none'}
                />
              </button>
              {QWERTY_ROWS[2].map((qwertyKey) => {
                const label = keyMap[qwertyKey] ?? qwertyKey;
                return (
                  <button
                    key={qwertyKey}
                    type="button"
                    onPointerDown={(e) =>
                      handlePress(e, () => emitLetter(qwertyKey))
                    }
                    className={keyBase}
                  >
                    {shifted ? label.toUpperCase() : label}
                  </button>
                );
              })}
              <button
                type="button"
                aria-label="Backspace"
                onPointerDown={(e) => handlePress(e, onBackspace)}
                className={sideActionKey}
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>
          </>
        )}

        {/* Bottom row matching Gboard pill proportions */}
        <div className="flex items-center gap-[6px]">
          <button
            type="button"
            onPointerDown={(e) =>
              handlePress(e, () => setSymbolsMode((prev) => !prev))
            }
            className="flex h-[46px] w-[58px] shrink-0 select-none items-center justify-center rounded-full bg-[#3c4557] text-[15px] font-medium text-[#e3e3e3] transition-transform active:scale-95 active:brightness-110"
          >
            {symbolsMode ? 'ABC' : '?123'}
          </button>
          <button
            type="button"
            onPointerDown={(e) => handlePress(e, () => onKey(',', ','))}
            className={bottomSymbolKey}
          >
            ,
          </button>
          <button
            type="button"
            onPointerDown={(e) => handlePress(e, onClose)}
            aria-label="Switch back to normal keyboard"
            className="flex h-[46px] w-[42px] shrink-0 select-none items-center justify-center rounded-full bg-[#2a2b2f] text-[#e3e3e3] transition-transform active:scale-95 active:bg-[#3c4557]"
          >
            <Smile className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Space"
            onPointerDown={(e) => handlePress(e, () => onKey(' ', ' '))}
            className="flex h-[46px] flex-1 select-none items-center justify-center rounded-[12px] bg-[#2a2b2f] text-[13px] text-[#9aa0a6] transition-transform active:scale-[0.98] active:bg-[#3c4557]"
          />
          <button
            type="button"
            onPointerDown={(e) => handlePress(e, () => onKey('.', '.'))}
            className={bottomSymbolKey}
          >
            .
          </button>
          <button
            type="button"
            aria-label="Enter"
            onPointerDown={(e) => handlePress(e, () => onKey('\n', '\n'))}
            className="flex h-[46px] w-[58px] shrink-0 select-none items-center justify-center rounded-full bg-[#3c4557] text-[#e3e3e3] transition-transform active:scale-95 active:brightness-110"
          >
            <CornerDownLeft className="h-5 w-5" />
          </button>
        </div>

        {/* Bottom system-style row to switch back to original keyboard */}
        <div className="flex h-8 items-center justify-between px-6 pt-0.5 text-[#9aa0a6]">
          <button
            type="button"
            onPointerDown={(e) => handlePress(e, onClose)}
            aria-label="Hide custom keyboard"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/8 active:scale-95"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => handlePress(e, onClose)}
            aria-label="Use standard keyboard"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/8 active:scale-95"
          >
            <Globe className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
