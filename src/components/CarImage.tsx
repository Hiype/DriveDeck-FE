import React, { useEffect, useState } from 'react';
import { Car } from 'lucide-react';

interface CarImageProps {
  src?: string;
  alt: string;
  className?: string;
  eager?: boolean;
  fetchPriority?: 'high' | 'low' | 'auto';
}

export const CarImage: React.FC<CarImageProps> = ({
  src,
  alt,
  className = '',
  eager = false,
  fetchPriority,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#14171D] text-[#A1A8B3] select-none ${className}`}
      >
        <Car className="w-11 h-11 mb-2 opacity-45" strokeWidth={1.5} />
        <span className="text-xs text-[#A1A8B3] px-4 text-center line-clamp-2 max-w-[220px]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={fetchPriority}
      decoding="async"
      draggable={false}
    />
  );
};
