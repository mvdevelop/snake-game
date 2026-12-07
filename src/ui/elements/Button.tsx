import React from 'react';
import './button.css';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** Renders a fully rounded pill (default true for primary, false for others). */
  pill?: boolean;
}

/**
 * Design-system button with 4 variants. Touch target >= 44px on mobile.
 */
export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  pill,
  className = '',
  type = 'button',
  ...rest
}) => {
  const classes = ['ui-btn', `ui-btn--${variant}`, pill === undefined ? '' : `ui-btn--${pill ? 'pill' : 'square'}`, className]
    .filter(Boolean)
    .join(' ');
  return <button type={type} className={classes} {...rest} />;
};
