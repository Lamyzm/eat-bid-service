/** @module 책임: 표의 끝이 가까워지면 다음 줄을 붙이게 알린다. 단추도 남겨 자판으로 닿는다. */
'use client';

import { useEffect, useRef } from 'react';

import { Button } from '@/shared/ui/button';

export function TableEnd({ onNear }: { readonly onNear: () => void }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (end.current === null) return;
    const box = end.current.closest('[data-slot=day-table]');
    // 휴대폰의 표는 화면과 함께 흐르고, 넓은 창의 표는 제 상자 안에서 흐른다.
    const root = box !== null && getComputedStyle(box).overflowY === 'auto' ? box : null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) onNear();
      },
      { root, rootMargin: '0px 0px 800px 0px' }
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [onNear]);
  return (
    <div ref={end} className='grid justify-items-center py-3'>
      <Button variant='neutral' onClick={onNear}>
        더 보기
      </Button>
    </div>
  );
}
