import { useEffect, useRef, useState } from "react";

export function useReplayTransport(count: number, initial: number, suspended: boolean) {
  const [sequence, setSequence] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const timer = useRef<number | undefined>(undefined);
  const running = playing && sequence < count && !suspended;
  function seek(next: number) {
    pause();
    setSequence(Math.max(1, Math.min(count, next)));
  }
  function pause() {
    window.clearTimeout(timer.current);
    setPlaying(false);
  }
  useEffect(() => {
    if (suspended) setPlaying(false);
  }, [suspended]);
  useEffect(() => {
    const pauseWhenHidden = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => document.removeEventListener("visibilitychange", pauseWhenHidden);
  }, []);
  useEffect(() => {
    if (!running || document.hidden) return;
    const task = window.setTimeout(() => {
      setSequence(sequence + 1);
      if (sequence + 1 === count) setPlaying(false);
    }, 1500 / speed);
    timer.current = task;
    return () => window.clearTimeout(task);
  }, [running, count, sequence, speed]);
  return { sequence, running, speed, setSpeed, seek, toggle: () => running ? pause() : setPlaying(true), pause };
}
