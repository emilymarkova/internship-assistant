import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { list } from '@ia/shared';

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');
const control = 'w-full min-w-0 min-h-10 rounded-md border border-line bg-surface px-3 py-2 text-ink placeholder:text-mute/70';

export function Button({ kind = 'plain', className, ...p }: ComponentProps<'button'> & { kind?: 'primary' | 'plain' | 'danger' }) {
  const look = {
    primary: 'bg-accent border-accent text-on-accent font-semibold hover:opacity-90',
    plain: 'bg-surface border-line hover:border-mute',
    danger: 'bg-surface border-line text-need hover:border-need',
  }[kind];
  return <button type="button" {...p} className={cx('rounded-md border px-3.5 py-2 disabled:opacity-50', look, className)} />;
}

export function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={cx('grid content-start gap-1', className)}>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children(id)}
      {hint && <p className="text-sm text-mute">{hint}</p>}
    </div>
  );
}

type TextProps = { label: string; hint?: string; className?: string; value: string; onValue: (v: string) => void };
export function Input({ label, hint, className, onValue, ...p }: TextProps & Omit<ComponentProps<'input'>, 'value' | 'className'>) {
  return <Field label={label} hint={hint} className={className}>{(id) => <input id={id} className={control} onChange={(e) => onValue(e.target.value)} {...p} />}</Field>;
}
export function Area({ label, hint, className, onValue, rows = 4, ...p }: TextProps & Omit<ComponentProps<'textarea'>, 'value' | 'className'>) {
  return <Field label={label} hint={hint} className={className}>{(id) => <textarea id={id} rows={rows} className={cx(control, 'resize-y')} onChange={(e) => onValue(e.target.value)} {...p} />}</Field>;
}
export function Select<T extends string>({ label, hint, className, value, onValue, options }: {
  label: string; hint?: string; className?: string; value: T; onValue: (v: T) => void; options: readonly (readonly [T, string])[];
}) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id) => <select id={id} className={control} value={value} onChange={(e) => onValue(e.target.value as T)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}
    </Field>
  );
}

/** Comma-separated list. Keeps what you typed until blur, so trailing commas don't vanish mid-word. */
export function ListInput({ value, onValue, ...p }: Omit<TextProps, 'value' | 'onValue'> & { value: string[]; onValue: (v: string[]) => void; placeholder?: string }) {
  const [text, setText] = useState(value.join(', '));
  const key = value.join('|');
  useEffect(() => { setText((t) => (list(t).join('|') === key ? t : value.join(', '))); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Input {...p} value={text} onValue={(t) => { setText(t); onValue(list(t)); }} onBlur={() => setText(value.join(', '))} />;
}

export function Page({ title, intro, action, children }: { title: string; intro?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {intro && <p className="mt-1 text-mute">{intro}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

export function Section({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line pt-5 md:grid-cols-[13rem_1fr] md:gap-8">
      <div><h2 className="font-semibold">{title}</h2>{intro && <div className="mt-1 text-sm text-mute">{intro}</div>}</div>
      <div className="grid min-w-0 gap-4">{children}</div>
    </section>
  );
}

export const Empty = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="grid justify-items-start gap-3 rounded-lg border border-dashed border-line px-6 py-10">
    <p className="font-semibold">{title}</p>
    <div className="grid max-w-prose justify-items-start gap-4 text-mute">{children}</div>
  </div>
);

export const Tags = ({ tags }: { tags: string[] }) => tags.length > 0 && (
  <ul className="flex flex-wrap gap-1.5">{tags.map((t) => <li key={t} className="rounded bg-ground px-2 py-0.5 text-sm text-mute ring-1 ring-line">{t}</li>)}</ul>
);

export const Notice = ({ tone = 'plain', children }: { tone?: 'plain' | 'error'; children: ReactNode }) => (
  <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-md border bg-surface px-4 py-3', tone === 'error' ? 'border-need' : 'border-line')}>{children}</div>
);

/** Modal form. Escape and Cancel both close without saving. */
export function Editor({ title, onClose, onSave, onDelete, children }: { title: string; onClose: () => void; onSave: () => Promise<void>; onDelete?: () => Promise<void>; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); }, []);
  const run = async (f: () => Promise<void>) => { try { await f(); onClose(); } catch (e) { setError((e as Error).message); } };
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} className="m-auto w-[min(44rem,calc(100vw-1.5rem))] rounded-xl bg-surface p-0 text-ink">
      <form className="grid max-h-[calc(100dvh-3rem)] grid-rows-[auto_1fr_auto]" onSubmit={(e) => { e.preventDefault(); void run(onSave); }}>
        <h2 className="border-b border-line px-5 py-4 text-lg font-semibold">{title}</h2>
        <div className="grid content-start gap-4 overflow-y-auto px-5 py-5">{children}{error && <Notice tone="error">{error}</Notice>}</div>
        <div className="flex flex-wrap gap-2 border-t border-line px-5 py-4">
          <Button type="submit" kind="primary">Save</Button>
          <Button onClick={() => ref.current!.close()}>Cancel</Button>
          {onDelete && <Button kind="danger" className="ml-auto" onClick={() => (confirming ? void run(onDelete) : setConfirming(true))}>{confirming ? 'Delete permanently' : 'Delete'}</Button>}
        </div>
      </form>
    </dialog>
  );
}

export const monthRange = (a: string, b: string, current: boolean) => {
  const f = (ym: string) => (ym ? new Date(`${ym}-15`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '');
  return [f(a), current ? 'Present' : f(b)].filter(Boolean).join(' to ');
};
