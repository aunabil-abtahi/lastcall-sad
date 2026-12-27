import React from "react";

export interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Custom circular Deep Harbor Navy (#162040) hourglass brand mark matching
 * the audited LastCall Figma & Stitch visual system (Signal Coral top sand,
 * Warm Ochre bottom sand, crisp white hourglass frame).
 */
export function BrandMark({ size = 34, className = "" }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <circle cx="20" cy="20" r="20" fill="#162040" />
      {/* Top & bottom caps */}
      <path
        d="M12.5 10.5H27.5M12.5 29.5H27.5"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Top coral sand */}
      <path d="M15.2 13.5H24.8L20 18.7L15.2 13.5Z" fill="#E6484D" />
      {/* Bottom warm ochre sand */}
      <path d="M20 22.8L24.8 27.5H15.2L20 22.8Z" fill="#F5B942" />
      {/* Hourglass outline */}
      <path
        d="M14 11.2V13.8C14 16.4 17.5 18.8 19.2 19.9C19.7 20.2 19.7 19.8 19.2 20.1C17.5 21.2 14 23.6 14 26.2V28.8M26 11.2V13.8C26 16.4 22.5 18.8 20.8 19.9C20.3 20.2 20.3 19.8 20.8 20.1C22.5 21.2 26 23.6 26 26.2V28.8"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Falling grain */}
      <circle cx="20" cy="21" r="1" fill="#F8DC76" />
    </svg>
  );
}

export default BrandMark;
