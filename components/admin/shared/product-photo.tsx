'use client';

import React, { useEffect, useState } from 'react';
import { productImage } from '@/lib/admin/store';

interface ProductPhotoProps {
  src: string;
  name: string;
  className?: string;
}

export function ProductPhoto({ src, name, className = '' }: ProductPhotoProps) {
  const fallbackSrc = productImage(0);
  const [currentSrc, setCurrentSrc] = useState(src || fallbackSrc);
  const [hasFallenBack, setHasFallenBack] = useState(false);

  useEffect(() => {
    setCurrentSrc(src || fallbackSrc);
    setHasFallenBack(false);
  }, [src, fallbackSrc]);

  return (
    <img
      className={`product-photo ${className}`}
      src={currentSrc}
      alt={name}
      loading="lazy"
      onError={() => {
        // Prevent infinite loop if the fallback image also fails.
        if (hasFallenBack || currentSrc === fallbackSrc) return;
        setHasFallenBack(true);
        setCurrentSrc(fallbackSrc);
      }}
    />
  );
}
