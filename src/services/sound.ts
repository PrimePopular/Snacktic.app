/** A short cookie-bite crunch for taps, made from a quick burst of filtered noise. */
export function playCrunch(): void {
  const ctx = audio();
  if (!ctx) return;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * 0.09));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    const fade = 1 - i / frames;
    data[i] = (Math.random() * 2 - 1) * fade * fade;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800 + Math.random() * 1400;
  filter.Q.value = 0.9;
  const gain = ctx.createGain();
  gain.gain.value = 0.35;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
  note(ctx, 180, 0, 0.05, 'triangle', 0.08);
}