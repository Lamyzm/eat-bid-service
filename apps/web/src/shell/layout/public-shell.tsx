/**
 * @module 책임: 로그인 없이 읽는 공개 화면(약관·방침)에 로고만 있는 위 머리와 바닥글을 둘러 업무 셸과 같은 폭·여백으로 세운다.
 *
 * 공개 화면은 세션을 읽지 않으므로 메뉴·계정 자리를 두지 않는다. 메뉴를 누르면 로그인으로 튕기는 링크를 보이지 않기 위해서다.
 */
import { BrandLink } from './brand-link';
import { SiteFooter } from './site-footer';
import './workspace-layout.css';

export function PublicShell({ children }: { readonly children: React.ReactNode }) {
  return (
    <div data-workspace-shell className='flex min-h-dvh flex-col bg-background'>
      <a
        href='#main-content'
        className='sr-only rounded-control bg-panel px-3 py-2 text-label font-semibold focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:ring-2 focus:ring-ring'
      >
        본문으로 건너뛰기
      </a>
      <header data-slot='workspace-header' className='border-b border-line bg-panel'>
        <div data-slot='workspace-header-inner' className='flex h-full items-center px-4 sm:px-8'>
          <BrandLink />
        </div>
      </header>
      <main id='main-content' tabIndex={-1} className='flex-1 scroll-mt-17 outline-none'>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
