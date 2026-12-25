/**
 * @module 책임: 줄 끝 `eaT에서 열기` 링크를 그린다. 웹에서 확장으로 공고 열기를 보내는 통로(X1)가 생기기 전이라 eaT 첫 화면을 새 창으로 연다
 * (03-work §3.4) — eaT는 공고마다 주소가 없어 공고 화면까지는 열지 못한다. 웹은 eaT 칸을 채우지 않는다(ADR 0077).
 */
import { EAT_SITE_URL } from '@/shared/lib/external-urls';
import { Icons } from '@/shared/ui/icons';

export function OpenInEat({ label }: { readonly label: string }) {
  return (
    <a
      href={EAT_SITE_URL}
      target='_blank'
      rel='noopener noreferrer'
      // 공고마다 주소가 없어 eaT 첫 화면이 열린다. 이름이 그 공고를 연다고 말하지 않게 가는 곳을 적고, 어느 줄인지는 뒤에 붙인다.
      aria-label={`eaT에서 열기, 첫 화면이 새 창으로 열림 (${label})`}
      className='inline-flex h-chip items-center justify-end gap-1 rounded-chip px-1 text-table font-semibold text-ink-3 hover:text-ink-1'
    >
      <span className='work-open-text'>eaT에서 열기</span>
      <Icons.externalLink aria-hidden className='size-3.5 shrink-0' />
    </a>
  );
}
