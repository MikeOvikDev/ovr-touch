/**
 * Screen Wake Lock med lokal fallback.
 * Fallbacken använder en tyst canvas-ström i sidan. Inga nätverksanrop.
 */

export type WakeLockMethod = "wake-lock" | "video-fallback" | "none";

export interface WakeLockHandle {
  method: WakeLockMethod;
  release: () => Promise<void>;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener?: (type: "release", listener: () => void) => void;
}

interface WakeLockNavigator {
  wakeLock?: {
    request: (type: "screen") => Promise<WakeLockSentinelLike>;
  };
}

export async function requestScreenWakeLock(
  nav: WakeLockNavigator | undefined = typeof navigator === "undefined" ? undefined : navigator,
  doc: Document | undefined = typeof document === "undefined" ? undefined : document
): Promise<WakeLockHandle> {
  if (nav?.wakeLock?.request) {
    try {
      const sentinel = await nav.wakeLock.request("screen");
      return {
        method: "wake-lock",
        release: async () => {
          await sentinel.release();
        },
      };
    } catch {
      // Fortsätt till fallback om webbläsaren nekar, t.ex. utan användargest.
    }
  }
  const fallback = startVideoFallback(doc);
  if (fallback) return fallback;
  return { method: "none", release: async () => undefined };
}

function startVideoFallback(doc: Document | undefined): WakeLockHandle | null {
  if (!doc) return null;
  const canvas = doc.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const capture = canvas.captureStream?.bind(canvas);
  if (!capture) return null;
  try {
    const stream = capture(1);
    const video = doc.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "true");
    video.srcObject = stream;
    video.style.position = "fixed";
    video.style.width = "1px";
    video.style.height = "1px";
    video.style.opacity = "0";
    video.style.pointerEvents = "none";
    doc.body.appendChild(video);
    void video.play().catch(() => undefined);
    return {
      method: "video-fallback",
      release: async () => {
        video.pause();
        video.srcObject = null;
        video.remove();
        for (const track of stream.getTracks()) track.stop();
      },
    };
  } catch {
    return null;
  }
}
