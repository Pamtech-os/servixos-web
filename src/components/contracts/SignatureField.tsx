'use client';

import { useEffect, useRef, useState } from 'react';
import { Eraser, PenLine, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { signatureFromFile } from '@/lib/signature-image';
import { useT } from '@/i18n/I18nProvider';

interface SignatureFieldProps {
  /** PNG data URL of the signature, or null while there is none. */
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

type Mode = 'draw' | 'upload';

/** A signature drawn with the finger or mouse, or uploaded as a picture. */
export default function SignatureField({ value, onChange, disabled }: SignatureFieldProps) {
  const t = useT();
  const [mode, setMode] = useState<Mode>('draw');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drawing = useRef(false);
  const drew = useRef(false);

  // The canvas is sized to its box so strokes land under the pointer on any screen.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (mode !== 'draw' || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = rect.width * ratio;
    canvas.height = rect.height * ratio;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111827';
    drew.current = false;
  }, [mode]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const ctx = e.currentTarget.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const { x, y } = point(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext('2d');
    if (!ctx) return;
    const { x, y } = point(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    drew.current = true;
  };

  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (drew.current && canvasRef.current) onChange(canvasRef.current.toDataURL('image/png'));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    drew.current = false;
    onChange(null);
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      toast.error(t('signature.wrongType'));
      return;
    }
    try {
      onChange(await signatureFromFile(file));
    } catch {
      toast.error(t('signature.unreadable'));
    }
  };

  const switchTo = (next: Mode) => {
    setMode(next);
    onChange(null);
  };

  return (
    <div className='space-y-2'>
      <div className='flex gap-2'>
        <Button
          type='button'
          size='sm'
          variant={mode === 'draw' ? 'default' : 'outline'}
          className='gap-1.5'
          onClick={() => switchTo('draw')}
          disabled={disabled}
        >
          <PenLine size={14} /> {t('signature.draw')}
        </Button>
        <Button
          type='button'
          size='sm'
          variant={mode === 'upload' ? 'default' : 'outline'}
          className='gap-1.5'
          onClick={() => switchTo('upload')}
          disabled={disabled}
        >
          <Upload size={14} /> {t('signature.upload')}
        </Button>
      </div>

      {mode === 'draw' ? (
        <div className='space-y-1'>
          <canvas
            ref={canvasRef}
            aria-label={t('signature.drawHere')}
            className='h-36 w-full touch-none rounded-lg border-2 border-dashed border-muted-foreground/40 bg-white'
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerLeave={end}
          />
          <div className='flex items-center justify-between text-xs text-muted-foreground'>
            <span>{t('signature.drawHere')}</span>
            <Button type='button' size='sm' variant='ghost' className='gap-1' onClick={clear}>
              <Eraser size={14} /> {t('signature.clear')}
            </Button>
          </div>
        </div>
      ) : (
        <div className='space-y-2'>
          <input
            ref={fileRef}
            type='file'
            accept='image/png,image/jpeg,image/webp'
            className='hidden'
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type='button'
            onClick={() => fileRef.current?.click()}
            disabled={disabled}
            className='flex h-36 w-full items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/40 bg-white p-2'
          >
            {value ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={value} alt={t('signature.preview')} className='max-h-full max-w-full' />
            ) : (
              <span className='flex flex-col items-center gap-1 text-sm text-gray-500'>
                <Upload size={18} /> {t('signature.chooseImage')}
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
