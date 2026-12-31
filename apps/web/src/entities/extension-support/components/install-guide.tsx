/**
 * @module 책임: 설치 단계 자료를 위에서 아래로 그린다 — 번호와 제목, 짧은 글, 누를 곳 하나를 두른 사진. 어느 화면에서 쓰든 자료
 * (`install-steps`)만 넘기면 같은 꼴이다.
 */
import Image from 'next/image';

import type { InstallPhoto, InstallStep } from '../utils/install-steps';

/** 번호 목록의 한 칸으로 옮겨 가는 주소(`#…`)다. 단계 이름 목록이 같은 이름을 쓴다. */
export function installStepId(index: number): string {
  return `install-step-${index + 1}`;
}

function StepSentence({ text }: { readonly text: string }) {
  // `**…**`로 감싼 조각은 홀수 자리에 온다. 같은 글의 고정 순서라 자리가 곧 정체성이다.
  return text.split('**').map((part, index) =>
    index % 2 === 1 ? (
      <strong key={index} className='font-bold text-ink-1'>
        {part}
      </strong>
    ) : (
      part
    )
  );
}

function share(value: number, whole: number): string {
  return `${((value / whole) * 100).toFixed(3)}%`;
}

function StepPhoto({ photo, eager }: { readonly photo: InstallPhoto; readonly eager: boolean }) {
  const { mark, width, height } = photo;
  return (
    <span
      className='relative block w-full overflow-hidden rounded-control border border-line bg-white'
      style={{ maxWidth: Math.min(width, 640) }}
    >
      <Image
        src={photo.src}
        alt={photo.alt}
        width={width}
        height={height}
        unoptimized
        loading={eager ? 'eager' : 'lazy'}
        className='block h-auto w-full'
      />
      {mark === null ? null : (
        // 두른 테와 둘레의 옅은 그늘은 꾸밈이다. 무엇을 누를지는 단계 제목과 사진의 대체 글이 말한다.
        <span
          aria-hidden
          data-slot='install-mark'
          className='pointer-events-none absolute rounded-chip ring-4 ring-caution outline-2000 outline-offset-4 outline-black/30'
          style={{
            left: share(mark[0], width),
            top: share(mark[1], height),
            width: share(mark[2], width),
            height: share(mark[3], height)
          }}
        />
      )}
    </span>
  );
}

export function InstallGuide({ steps }: { readonly steps: readonly InstallStep[] }) {
  return (
    <ol className='grid gap-4'>
      {steps.map((step, index) => (
        <li
          key={step.title}
          id={installStepId(index)}
          className='grid gap-3 rounded-panel bg-panel p-4 shadow-panel sm:p-6'
        >
          <h2 className='flex items-center gap-3 text-heading font-bold break-keep text-ink-1'>
            {/* 몇째 단계인지는 `ol`이 낭독기에 준다. */}
            <span
              aria-hidden
              className='inline-flex size-8 flex-none items-center justify-center rounded-full bg-brand text-label font-bold text-white tabular-nums'
            >
              {index + 1}
            </span>
            {step.title}
          </h2>
          {step.texts.map((text) => (
            <p key={text} className='text-body break-keep text-ink-2'>
              <StepSentence text={text} />
            </p>
          ))}
          {step.photos.map((photo) => (
            <div key={photo.src} className='grid gap-1.5'>
              {photo.caption === undefined ? null : (
                <p className='text-label font-semibold text-ink-2'>{photo.caption}</p>
              )}
              <StepPhoto photo={photo} eager={index === 0} />
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}
