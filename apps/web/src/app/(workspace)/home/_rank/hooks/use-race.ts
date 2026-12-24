/** @module 책임: 순위 그림이 보일 달과 `처음부터 보기` 재생을 맡는다. 재생은 첫 달부터 한 달씩 넘기다 마지막 달에서 스스로 멈춘다. */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useEffect, useState } from 'react';

import { homeBeat } from '@/shared/lib/time-policy';

const MONTH: ElapsedMilliseconds = homeBeat.raceMonth;

export interface Race {
  /** 보고 있는 달의 차례다(0부터). */
  readonly at: number;
  readonly playing: boolean;
  readonly show: (index: number) => void;
  readonly toggle: () => void;
}

export function useRace(months: number): Race {
  const last = months - 1;
  const [at, setAt] = useState(last);
  const [running, setRunning] = useState(false);
  const playing = running && at < last;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setAt(at + 1), MONTH);
    return () => window.clearTimeout(timer);
  }, [at, playing]);
  return {
    at,
    playing,
    show(index) {
      setRunning(false);
      setAt(index);
    },
    toggle() {
      if (!playing) setAt(0);
      setRunning(!playing);
    }
  };
}
