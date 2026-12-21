import React from 'react';
import { CarImage } from './CarImage';

interface DeckPhotoProps {
  src?: string;
  alt: string;
  className?: string;
  eager?: boolean;
  fetchPriority?: 'high' | 'low' | 'auto';
}

export const DeckPhoto: React.FC<DeckPhotoProps> = ({
  src,
  alt,
  className = '',
  eager = false,
  fetchPriority,
}) => {
  const [loadedImage, setLoadedImage] = React.useState<{
    src: string | undefined;
    isLandscape: boolean;
  } | null>(null);
  const isLandscape = loadedImage?.src === src && loadedImage.isLandscape;

  return (
    <div className={`relative overflow-hidden bg-[#0B0D11] ${className}`}>
      {isLandscape && src && (
        <>
          <CarImage
            src={src}
            alt=""
            className="absolute inset-[-14px] h-[calc(100%+28px)] w-[calc(100%+28px)] scale-105 object-cover blur-[8px]"
            eager
            fetchPriority="low"
          />
          <div className="absolute inset-0 bg-black/[0.22]" />
        </>
      )}
      <CarImage
        src={src}
        alt={alt}
        eager={eager}
        fetchPriority={fetchPriority}
        onImageLoad={(naturalWidth, naturalHeight) => {
          setLoadedImage({ src, isLandscape: naturalWidth > naturalHeight });
        }}
        className={`absolute inset-0 z-10 h-full w-full ${isLandscape ? 'object-contain object-[center_40%]' : 'object-cover'}`}
      />
    </div>
  );
};