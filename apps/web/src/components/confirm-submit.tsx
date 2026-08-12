'use client';

import type { ButtonHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

export function ConfirmSubmit({
  message,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { message: string }) {
  return (
    <button
      type="submit"
      className={cn('text-amber-300 hover:text-amber-200', className)}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
      {...props}
    />
  );
}
