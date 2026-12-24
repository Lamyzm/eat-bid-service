/**
 * @module 책임: 사용자가 목록을 읽는 중인지(목록 머리를 지나 내렸거나 줄에 초점이 있음) 알아낸다. 읽는 동안 새 줄은 끼우지 않고
 * `새 공고 N건 · 맨 위로` 뒤에서 기다린다(L3 결정, web redesign 02 §2.4) — 보던 줄이 발밑에서 밀리지 않게 한다.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

export interface ReadingProbe {
  /** 목록 맨 위 바로 앞에 두는 1px 표식. 이것이 화면 위로 사라지면 목록을 내린 것이다. */
  readonly topRef: RefObject<HTMLDivElement | null>;
  /** 목록 판. 안에 초점이 있으면 읽는 중이다. */
  readonly listRef: RefObject<HTMLDivElement | null>;
}

export function useReading(onChange: (reading: boolean) => void): ReadingProbe {
  const topRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [scrolledPast, setScrolledPast] = useState(false);
  const [focusInside, setFocusInside] = useState(false);

  useEffect(() => {
    const top = topRef.current;
    if (top === null || typeof IntersectionObserver === 'undefined') return;
    // 문서 화면과 목록을 품은 가장 가까운 스크롤 판을 둘 다 본다. 어느 쪽에서든 표식이 위로 지나갔으면 읽는 중이다.
    // 문서만 보면 쪽 가운데서 시작하는 안쪽 스크롤 판(오늘 수집의 고정 판)을 내려도 놓치고, 가까운 판만 보면 가로로만 스크롤되는
    // 표 감쌈(`overflow-x: auto`는 세로 계산값도 auto가 된다)을 판으로 잘못 골라 문서 스크롤을 놓친다.
    const roots = [null, scrollParentOf(top)].filter(
      (root, index, all): root is HTMLElement | null => all.indexOf(root) === index
    );
    const passed = roots.map(() => false);
    const observers = roots.map(
      (root, index) =>
        new IntersectionObserver(
          ([entry]) => {
            if (entry === undefined) return;
            const rootTop = entry.rootBounds?.top ?? 0;
            passed[index] = !entry.isIntersecting && entry.boundingClientRect.top < rootTop;
            setScrolledPast(passed.some(Boolean));
          },
          { root }
        )
    );
    for (const observer of observers) observer.observe(top);
    return () => {
      for (const observer of observers) observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (list === null) return;
    // 머리(`맨 위로`·멈춤)로 초점이 옮겨도 읽는 중으로 본다. 아니면 칩을 누르는 순간 초점이 목록을 떠나 자동 반영이 먼저 돌고,
    // 칩이 사라져 누름이 허공에 떨어진다. 머리와 목록을 함께 감싼 화면 판이 `data-live-region`을 단다.
    const region = list.closest<HTMLElement>('[data-live-region]') ?? list;
    const enter = () => setFocusInside(true);
    const leave = (event: FocusEvent) => {
      if (!(event.relatedTarget instanceof Node) || !region.contains(event.relatedTarget)) {
        setFocusInside(false);
      }
    };
    list.addEventListener('focusin', enter);
    region.addEventListener('focusout', leave);
    return () => {
      list.removeEventListener('focusin', enter);
      region.removeEventListener('focusout', leave);
      // 줄을 눌러 다른 화면으로 떠나면 초점이 나갔다는 사건이 오지 않는다. 여기서 거두지 않으면 돌아온 뒤에도 읽는 중으로 남는다.
      setFocusInside(false);
    };
  }, []);

  const reading = scrolledPast || focusInside;
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  });
  useEffect(() => {
    report.current(reading);
  }, [reading]);

  return { topRef, listRef };
}

/** 세로로 스크롤되는 가장 가까운 조상. 없으면 `null`(문서 화면)이다. */
function scrollParentOf(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    if (node === document.body || node === document.documentElement) return null;
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay') return node;
  }
  return null;
}
