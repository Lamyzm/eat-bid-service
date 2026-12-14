/**
 * @module 책임: 자동 반영 멈춤 하나를 소유한다. 멈춤은 탭 수명 동안만이다 — 주소·저장소에 남기지 않아 새로 열면 늘 켜져 있다(02 §2.4).
 *
 * 멈춰도 표지 읽기와 새 줄 받기는 계속한다. 멈춤은 "화면에 끼우지 않음"만 뜻하고, 받은 줄은 `use-live-rows`가 기다리게 한다.
 */
import { useCallback, useState } from 'react';

export interface PauseControl {
  readonly paused: boolean;
  readonly toggle: () => void;
  readonly resume: () => void;
}

export function usePause(): PauseControl {
  const [paused, setPaused] = useState(false);
  const toggle = useCallback(() => setPaused((current) => !current), []);
  const resume = useCallback(() => setPaused(false), []);
  return { paused, toggle, resume };
}
