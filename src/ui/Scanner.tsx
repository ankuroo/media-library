import { useEffect, useRef, useState } from "react";
import { toIsbn13 } from "../metadata/isbn";
import { getDetector } from "../scan/detector";

type CamState = { kind: "starting" } | { kind: "scanning" } | { kind: "off"; message: string };

function cameraMessage(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (!window.isSecureContext) return "The camera needs a secure (https) connection. Type the ISBN below.";
  if (name === "ReaderUnavailable") return "The barcode reader downloads the first time it is used, so it needs a connection once. Type the ISBN below.";
  if (name === "NotAllowedError") return "Camera access is off for this app. Allow it in the browser's site settings, or type the ISBN below.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera found. Type the ISBN below.";
  return "The camera could not start. Type the ISBN below.";
}

/**
 * Camera view that reads a book barcode, with manual ISBN entry underneath.
 * The camera runs only while this is on screen.
 */
export function Scanner({ onIsbn, busy }: { onIsbn: (isbn: string) => void; busy?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [cam, setCam] = useState<CamState>({ kind: "starting" });
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState(false);
  const report = useRef(onIsbn);
  useEffect(() => {
    report.current = onIsbn;
  }, [onIsbn]);

  useEffect(() => {
    if (busy) return;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let stopped = false;
    const stop = () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
        const detector = await getDetector().catch(() => {
          throw new DOMException("", "ReaderUnavailable");
        });
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        stream = s;
        if (stopped) return stop();
        const v = video.current!;
        v.srcObject = s;
        await v.play();
        if (stopped) return;
        setCam({ kind: "scanning" });
        const tick = async () => {
          if (stopped) return;
          try {
            if (v.readyState >= 2) {
              const [isbn] = await detector.detect(v);
              if (isbn && !stopped) {
                navigator.vibrate?.(30);
                stop();
                report.current(isbn);
                return;
              }
            }
          } catch {
            // a frame that could not be read; try the next one
          }
          timer = window.setTimeout(tick, 250);
        };
        void tick();
      } catch (e) {
        stop();
        setCam({ kind: "off", message: cameraMessage(e) });
      }
    })();
    return stop;
  }, [busy]);

  const submitTyped = () => {
    const isbn = toIsbn13(typed);
    if (!isbn) return setTypedError(true);
    setTypedError(false);
    onIsbn(isbn);
  };

  return (
    <div>
      <div className="scanview">
        <video ref={video} muted playsInline aria-hidden="true" />
        {cam.kind === "scanning" && !busy && (
          <>
            <div className="scanview__frame" />
            <div className="scanview__line" />
          </>
        )}
        {cam.kind === "starting" && !busy && <p className="scanview__msg label">Starting camera</p>}
        {busy && <p className="scanview__msg label">Looking up</p>}
        {cam.kind === "off" && !busy && <p className="scanview__msg">{cam.message}</p>}
      </div>
      <p className="note" style={{ margin: "10px 0 12px" }}>
        Point at the barcode on the back cover.
      </p>
      <form
        style={{ display: "flex", gap: 10, alignItems: "flex-end" }}
        onSubmit={(e) => {
          e.preventDefault();
          submitTyped();
        }}
      >
        <label className="field" style={{ flex: 1, margin: 0 }}>
          <span className="label">Or type the ISBN</span>
          <input
            className="input mono"
            inputMode="numeric"
            autoComplete="off"
            value={typed}
            aria-invalid={typedError || undefined}
            onChange={(e) => {
              setTyped(e.target.value);
              setTypedError(false);
            }}
            placeholder="978…"
          />
        </label>
        <button type="submit" className="btn" style={{ marginBottom: 3 }} disabled={busy || !typed.trim()}>
          Look up
        </button>
      </form>
      {typedError && (
        <p className="note" role="alert" style={{ color: "var(--danger-text)", marginTop: 6 }}>
          That is not a valid ISBN. Check the digits.
        </p>
      )}
    </div>
  );
}
