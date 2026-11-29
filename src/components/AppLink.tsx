import React from 'react';
import { PublicRoute, routeToPathname } from '../lib/routes.ts';

export interface AppLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> {
  route: PublicRoute;
  onNavigate: (route: PublicRoute) => void;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

export const AppLink: React.FC<AppLinkProps> = ({
  route,
  onNavigate,
  onClick,
  children,
  ...rest
}) => {
  const href = routeToPathname(route);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <a href={href} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
};
