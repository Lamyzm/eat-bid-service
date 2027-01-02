'use client';
/**
 * @module 책임: 누르면 넘겨받은 값을 클립보드에 복사하고 그 사실을 눈과 낭독기 둘 다에 알리는 손잡이를 그린다. 투찰은 eaT에서
 * 일어나므로 이 값은 사용자가 eaT 입력칸에 직접 붙여 넣는 것이다 — 화면은 붙여 넣지 않는다(AGENTS 8).
 */
import { useState, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

export function CopyValue({
  value,
  label,
  children,
  className,
  chip = false,
  chipClassName
}: {
  /** 클립보드에 들어갈 값이다. 금액이면 쉼표·단위 없는 숫자다 — 보이는 글자(`children`)와 다를 수 있다. */
  readonly value: string;
  /** 낭독기가 읽을 대상 이름이다. "{label} 복사"로 읽힌다. */
  readonly label: string;
  readonly children: ReactNode;
  readonly className?: string;
  /**
   * 값 옆에 "복사" 표시를 늘 보인다. 값 자체가 단추라는 것은 눈으로 알 수 없어서, 손으로 옮겨 치면 사고가 나는 값(투찰 금액)에는
   * 켠다. 표시는 눈을 위한 것이라 낭독기에는 숨기고, 복사 결과는 아래 status가 그대로 알린다.
   */
  readonly chip?: boolean;
  /** 흰 바탕이 아닌 곳에 둘 때 복사 표시의 색이다. */
  readonly chipClassName?: string;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    // 클립보드가 막힌 브라우저(권한 거부·비보안 문맥)에서는 조용히 실패한다. 값은 여전히 화면에 있어 손으로 옮길 수 있다.
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button
      type='button'
      onClick={copy}
      onBlur={() => setCopied(false)}
      className={
        className ??
        'inline-flex items-baseline gap-1 rounded tabular-nums hover:text-foreground hover:underline'
      }
    >
      {/* 이름은 "무엇을 하는 버튼인가"와 "어느 값인가"다. 값만 읽어 주면 복사 손잡이인지 모르고, 동사만 읽어 주면 어느
          값인지 모른다. 눈에는 값만 보인다. */}
      <span className='sr-only'>{label} 복사 </span>
      {children}
      {chip ? (
        <span
          data-slot='copy-chip'
          aria-hidden='true'
          className={cn(
            'self-center rounded bg-primary/10 px-1.5 py-1 text-[11px] leading-none font-bold tracking-normal text-primary sm:py-px sm:leading-normal',
            chipClassName
          )}
        >
          {copied ? '복사됨' : '복사'}
        </span>
      ) : null}
      <span role='status' className={copied && !chip ? 'font-semibold text-foreground' : 'sr-only'}>
        {copied ? '복사됨' : ''}
      </span>
    </button>
  );
}
