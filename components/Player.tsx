'use client';

import { useEffect, useRef } from 'react';

type Props = {
  stream: MediaStream | null;
  muted: boolean;
  children?: React.ReactNode;
};

export default function Player({ stream, muted, children }: Props) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.srcObject = stream;
    v.muted = muted;
    if (stream) v.play().catch(() => {});
  }, [stream, muted]);

  return (
    <div className="videobox">
      <video ref={ref} autoPlay playsInline muted={muted} />
      {children}
    </div>
  );
}
