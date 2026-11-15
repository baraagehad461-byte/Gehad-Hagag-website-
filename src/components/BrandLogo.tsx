import React from 'react';

interface BrandLogoProps {
  variant?: 'inline' | 'stacked';
  onClick?: () => void;
  className?: string;
  light?: boolean;
}

/**
 * Official Brand Logo Component for الكاتب جهاد حجاج
 * Mandatory Typography Rule:
 * NEVER break the author's name "جهاد حجاج" between lines.
 * Acceptable:
 *   1) "الكاتب جهاد حجاج" (on one line)
 *   2) Stacked: "الكاتب" above "جهاد حجاج" (with "جهاد حجاج" strictly on one line)
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'inline',
  onClick,
  className = '',
  light = false,
}) => {
  const titleColor = light
    ? 'text-[#D4BE94]'
    : 'text-[#193D33] dark:text-[#C8AA72]';
  const nameColor = light
    ? 'text-[#F5F0E6]'
    : 'text-[#262724] dark:text-[#F2EFE9]';

  if (variant === 'stacked') {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="الكاتب جهاد حجاج — الصفحة الرئيسية"
        className={`group inline-flex flex-col items-start text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B2945D] rounded-sm ${className}`}
      >
        <span
          className={`text-xs sm:text-sm font-medium tracking-normal whitespace-nowrap shrink-0 leading-tight ${titleColor}`}
        >
          الكاتب
        </span>
        <span
          className={`font-editorial text-2xl sm:text-3xl font-bold whitespace-nowrap shrink-0 leading-none mt-0.5 ${nameColor} group-hover:text-[#193D33] dark:group-hover:text-[#C8AA72] transition-colors`}
        >
          جهاد{'\u00A0'}حجاج
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="الكاتب جهاد حجاج — الصفحة الرئيسية"
      className={`group inline-flex items-baseline gap-1.5 text-right whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B2945D] rounded-sm ${className}`}
    >
      <span className={`font-editorial text-lg sm:text-xl font-normal whitespace-nowrap shrink-0 ${titleColor}`}>
        الكاتب
      </span>
      <span
        className={`font-editorial text-xl sm:text-2xl font-bold whitespace-nowrap shrink-0 ${nameColor} group-hover:text-[#193D33] dark:group-hover:text-[#C8AA72] transition-colors`}
      >
        جهاد{'\u00A0'}حجاج
      </span>
    </button>
  );
};
