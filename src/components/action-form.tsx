"use client";

import { startTransition, useRef, type FormEvent, type ReactNode } from "react";

/**
 * Pengganti <form action={...}>. React 19 otomatis mengosongkan form setelah
 * action selesai, termasuk saat ada error, jadi isian user hilang. Komponen ini
 * mencegah itu. Untuk mengosongkan form setelah sukses, ganti `key` form-nya.
 */
export default function ActionForm({
  action,
  className,
  children,
  autoComplete,
}: {
  action: (f: FormData) => void;
  className?: string;
  children: ReactNode;
  autoComplete?: string;
}) {
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  return (
    <form onSubmit={onSubmit} className={className} autoComplete={autoComplete}>
      {children}
    </form>
  );
}

/** Kunci yang berubah setiap kali action sukses, untuk mengosongkan form. */
export function useResetKey(state: { ok?: string } | undefined): number {
  const ref = useRef<{ last: unknown; n: number }>({ last: undefined, n: 0 });
  if (state !== ref.current.last) {
    if (state?.ok) ref.current.n += 1;
    ref.current.last = state;
  }
  return ref.current.n;
}
