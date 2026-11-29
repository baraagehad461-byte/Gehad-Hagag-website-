import React from 'react';

interface BrandLogoProps {
  variant?: 'inline' | 'stacked';
  href?: string;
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
  href,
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

  const handleAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onClick) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onClick();
  };

  if (variant === 'stacked') {
    const stackedClass = `group inline-flex flex-col items-start text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B2945D] rounded-sm ${className}`;
    const content = (
      <>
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
      </>
    );

    if (href) {
      return (
        <a
          href={href}
          onClick={handleAnchorClick}
          aria-label="الكاتب جهاد حجاج — الصفحة الرئيسية"
          className={stackedClass}
        >
          {content}
        </a>
      );
    }

    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="الكاتب جهاد حجاج — الصفحة الرئيسية"
        className={stackedClass}
      >
        {content}
      </button>
    );
  }

  const inlineClass = `group inline-flex items-baseline gap-1.5 text-right whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B2945D] rounded-sm ${className}`;
  const inlineContent = (
    <>
      <span className={`font-editorial text-lg sm:text-xl font-normal whitespace-nowrap shrink-0 ${titleColor}`}>
        الكاتب
      </span>
      <span
        className={`font-editorial text-xl sm:text-2xl font-bold whitespace-nowrap shrink-0 ${nameColor} group-hover:text-[#193D33] dark:group-hover:text-[#C8AA72] transition-colors`}
      >
        جهاد{'\u00A0'}حجاج
      </span>
    </>
  );

  if (href) {
    return (
      <a
        href={href}
        onClick={handleAnchorClick}
        aria-label="الكاتب جهاد حجاج — الصفحة الرئيسية"
        className={inlineClass}
      >
        {inlineContent}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="الكاتب جهاد حجاج — الصفحة الرئيسية"
      className={inlineClass}
    >
      {inlineContent}
    </button>
  );
};
