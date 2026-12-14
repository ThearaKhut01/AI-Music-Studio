import * as React from 'react';
import type { StudioController } from '@/controllers/StudioController';

interface WaveformVisualizerProps {
  controller: StudioController;
}

export function WaveformVisualizer({ controller }: WaveformVisualizerProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Center reference line
          ctx.strokeStyle = 'rgba(63, 63, 70, 0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const samples = controller.audio.getWaveformSamples();
          if (samples && samples.length > 1) {
            const grad = ctx.createLinearGradient(0, 0, w, 0);
            grad.addColorStop(0, '#10b981');
            grad.addColorStop(0.5, '#22d3ee');
            grad.addColorStop(1, '#34d399');

            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.75;
            ctx.beginPath();
            const step = w / (samples.length - 1);
            for (let i = 0; i < samples.length; i++) {
              const x = i * step;
              const y = h / 2 - samples[i] * (h * 0.44);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [controller]);

  return (
    <canvas
      ref={canvasRef}
      width={120}
      height={28}
      className="hidden h-7 w-[120px] rounded-md border border-zinc-800 bg-zinc-950/90 sm:block"
      aria-label="Live audio waveform"
    />
  );
}
