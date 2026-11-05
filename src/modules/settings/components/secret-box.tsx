/** A value shown once: selectable, monospaced and able to wrap at any width. */
export function SecretBox({ children }: { children: React.ReactNode }) {
  return (
    <code className="block rounded-lg border border-divider bg-subtle px-3 py-2 font-mono text-[13px] leading-5 select-all [overflow-wrap:anywhere]">
      {children}
    </code>
  );
}
