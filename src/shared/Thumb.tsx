import { useState } from 'react';
import type { ImgHTMLAttributes } from 'react';
import { noteMissingThumb, pictureUrl, thumbUrl } from '../services/pictures';

/** A list picture: the small copy when there is one, otherwise the full picture. Loads only when near the screen. */
export function Thumb({ path, ...rest }: { path: string } & Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'>) {
  const [full, setFull] = useState(false);
  return (
    <img
      alt=""
      loading="lazy"
      decoding="async"
      {...rest}
      src={full ? pictureUrl(path) : thumbUrl(path)}
      onError={() => { if (!full) { noteMissingThumb(path); setFull(true); } }}
    />
  );
}
