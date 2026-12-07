"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useTranslate } from "@/components/Language";

export function WolfHowl({ label }: { label?: string }) {
  const t = useTranslate();
  const howl = useRef<HTMLAudioElement>(null);
  const [howling, setHowling] = useState(false);
  const [soundError, setSoundError] = useState(false);

  useEffect(() => {
    const sound = howl.current;
    return () => sound?.pause();
  }, []);

  async function toggleHowl() {
    const sound = howl.current;
    if (!sound) return;
    if (!sound.paused) {
      sound.pause();
      return;
    }
    setSoundError(false);
    sound.currentTime = 0;
    try {
      await sound.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setSoundError(true);
    }
  }

  return (
    <>
      <button className={label ? "landing-nav-link" : "btn entry-sound"} type="button" aria-pressed={howling}
        aria-label={t(label ?? "Phát tiếng sói tru")}
        onClick={() => void toggleHowl()}>
        {howling ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
        {label && t(label)}
      </button>
      <audio ref={howl} src="/audio/wolf-howl.mp3" preload="none"
        onPlay={() => setHowling(true)} onPause={() => setHowling(false)} onEnded={() => setHowling(false)} />
      {soundError && <p className="entry-sound-error" role="status">{t("Không phát được âm thanh. Thử lại.")}</p>}
    </>
  );
}
