// Generated code runs in an opaque-origin iframe: no allow-same-origin, so it cannot read this app's session or cookies.
export function SandboxPreview({ code, title }: { code: string; title: string }) {
  return (
    <iframe
      title={title}
      srcDoc={code}
      sandbox="allow-scripts allow-forms allow-modals allow-popups"
      className="h-full w-full rounded-lg border border-border bg-white"
    />
  );
}
