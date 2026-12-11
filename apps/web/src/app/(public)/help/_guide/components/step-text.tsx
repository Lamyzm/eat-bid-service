/**
 * @module 책임: 도움말 단계 글의 표시(`**…**` 화면 이름은 굵게, `[글](열쇠)`는 바깥 주소 링크)를 그린다. 고객이 화면에서 찾을 글자를
 * 본문과 가르고, 글 데이터에는 주소 대신 열쇠만 두어 바깥 주소가 `external-urls` 한 곳에 남게 한다.
 */
import { EAT_SITE_URL, EXTENSION_STORE_URL } from '@/shared/lib/external-urls';

import type { HelpLinkKey } from '../utils/help-guide';

// 스토어 항목을 내리면 주소가 `null`이다. 그때는 갈 곳 없는 링크 대신 글만 남긴다.
const LINKS: Readonly<Record<HelpLinkKey, string | null>> = {
  store: EXTENSION_STORE_URL,
  eat: EAT_SITE_URL
};

const TOKEN = /(\*\*[^*]+\*\*|\[[^\]]+\]\([a-z]+\))/;

export function StepText({ text }: { readonly text: string }) {
  // 쪼갠 조각은 같은 글의 고정 순서라 자리가 곧 정체성이다.
  return text.split(TOKEN).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className='font-semibold text-ink-1'>
          {part.slice(2, -2)}
        </strong>
      );
    }
    const link = /^\[([^\]]+)\]\(([a-z]+)\)$/.exec(part);
    if (link !== null) {
      const [, label, key] = link;
      const href = LINKS[key as HelpLinkKey];
      if (href === null) {
        return label;
      }
      return (
        <a
          key={index}
          href={href}
          target='_blank'
          rel='noreferrer'
          className='font-semibold text-brand-strong underline underline-offset-4'
        >
          {label}
          <span className='sr-only'> (새 탭)</span>
        </a>
      );
    }
    return part;
  });
}
