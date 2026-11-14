import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'solid' | 'secondary' | 'danger' | 'ghost';
const VARIANT: Record<Variant, string> = {
  primary: 'btn',
  solid: 'btn btn-solid',
  secondary: 'btn btn-quiet',
  danger: 'btn btn-danger',
  ghost: 'btn btn-ghost',
};

export function Button({
  variant = 'primary',
  size,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' }) {
  return <button {...props} className={cx(VARIANT[variant], size === 'sm' && 'btn-sm', className)} />;
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx('field', className)} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx('field', className)} />;
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="label block">{label}</span>
      {children}
      {hint && <span className="block text-sm leading-relaxed tracking-[0.04em] text-dim">{hint}</span>}
    </label>
  );
}

/** Outlined panel with its title set into the border, like the site's featured list. */
export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('panel', className)}>
      {title && <h2 className="panel-legend">{title}</h2>}
      {actions && <div className="-mt-2 mb-4 flex flex-wrap items-center justify-end gap-2">{actions}</div>}
      {children}
    </section>
  );
}

export function Badge({ color, on, children }: { color?: string; on?: boolean; children: ReactNode }) {
  return (
    <span className={cx('pill', on && 'pill-on')}>
      {color && <span className="dot !size-2" style={{ background: color }} />}
      {children}
    </span>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="notice shake bg-ink/30 font-medium">
      {children}
    </p>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="border-b border-line pb-4">
      <div className="label">{label}</div>
      <div className="mt-2 text-4xl font-medium leading-none tabular-nums sm:text-5xl">{value}</div>
      {sub && <div className="mt-2 text-sm tracking-[0.04em] text-dim">{sub}</div>}
    </div>
  );
}

export function Heading({ children, className }: { children: ReactNode; className?: string }) {
  return <h1 className={cx('heading text-center text-xl sm:text-2xl', className)}>{children}</h1>;
}
