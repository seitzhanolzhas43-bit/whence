import { useEffect, useRef, type ReactNode } from "react";

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto max-h-[92vh] w-[min(680px,94vw)] overflow-y-auto rounded-xl bg-white text-ink shadow-2xl"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-white px-5 py-3">
        <h2 className="font-semibold">{title}</h2>
        <button onClick={() => ref.current?.close()} className="rounded-lg border border-line px-3 py-1 text-sm hover:bg-mist">Close</button>
      </header>
      {children}
    </dialog>
  );
}
