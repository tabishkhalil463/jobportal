"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode, type SetStateAction } from "react";

export const feedbackDuration = 5000;

export function useTimedFeedback<T>(initial: T) {
  const [value, setValue] = useState(initial);
  const empty = useRef(initial);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const publish = useCallback((next: SetStateAction<T>) => {
    window.clearTimeout(timer.current);
    setValue(next);
    timer.current = window.setTimeout(() => setValue(empty.current), feedbackDuration);
  }, []);

  return [value, publish] as const;
}

export function TimedNotice({ children, role = "alert" }: { children: ReactNode; role?: "alert" | "status" }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), feedbackDuration);
    return () => window.clearTimeout(timer);
  }, []);
  return visible ? <span role={role}>{children}</span> : null;
}
