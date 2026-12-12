'use client';

import { useState } from 'react';
import { getOptimizedImageUrl } from '@/src/lib/images';

export default function ImageLoupe({ src, alt }: { src: string; alt: string; }) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [showLoupe, setShowLoupe] = useState(false);

  const optimizedSrc = getOptimizedImageUrl(src, 1200);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 100;
    const y = ((e.clientY - top) / height) * 100;
    setPos({ x, y });
  };

  return (
    <div 
      className="relative w-full h-[60vh] md:h-[75vh] cursor-crosshair overflow-hidden group"
      onPointerEnter={() => setShowLoupe(true)}
      onPointerLeave={() => setShowLoupe(false)}
      onPointerMove={handlePointerMove}
    >
      {/* Base Image */}
      {/* eslint-disable-next-line @next/next/no-img-element -- src is already a /_next/image optimizer URL from getOptimizedImageUrl, reused as the loupe background */}
      <img src={optimizedSrc} alt={alt} className="w-full h-full object-cover mix-blend-multiply dark:mix-blend-normal" />
      
      {/* Magnifier overlay */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10"
        style={{
          backgroundImage: `url(${optimizedSrc})`,
          backgroundPosition: `${pos.x}% ${pos.y}%`,
          backgroundSize: '250%',
          backgroundRepeat: 'no-repeat',
        }}
      />
      
      {/* Loupe glass circle effect */}
      {showLoupe && (
        <div 
          className="absolute pointer-events-none w-48 h-48 border border-brand-accent/30 rounded-full shadow-2xl  z-20"
          style={{
            left: `calc(${pos.x}% - 6rem)`,
            top: `calc(${pos.y}% - 6rem)`,
            backgroundImage: `url(${optimizedSrc})`,
            backgroundPosition: `${pos.x}% ${pos.y}%`,
            backgroundSize: '300%', // Slightly larger than overlay
          }}
        />
      )}
    </div>
  );
}
