/** @module 책임: 전역 provider·글꼴·toast·navigation progress를 static root HTML에 조립하고 명암 상태, 지원 하한 밖 브라우저 안내, 뒤로 가기로 돌아온 표지, 주소의 `#` 이름이 고른 칸의 표지는 첫 paint 전 inline script로만 적용한다. */
import { NAMED_VIEW_SCRIPT } from '@/shared/lib/named-view';
import { RETURN_MARK_SCRIPT } from '@/shared/ui/entry-roll';
import { Toaster } from '@/shared/ui/notify';
import { AppProviders } from '@/shell/providers/app-providers';
import { constructRootMetadata } from '@/shell/site/metadata';
import { buildOldBrowserGuardScript } from '@/shell/site/old-browser-guard';
import { META_THEME_COLORS } from '@/shell/theme/meta-theme-color';
import { ThemeProvider } from '@/shell/theme/theme-provider';
import type { Viewport } from 'next';
import localFont from 'next/font/local';
import NextTopLoader from 'nextjs-toploader';
import '../styles/globals.css';

// 글꼴은 저장소에 둔 Pretendard 가변 글꼴 하나다(SIL OFL 1.1, 글꼴 파일 안에 사용 허락 문구가 있다). 외부 CDN에 기대면 그 서버를
// 못 받는 곳에서 맑은 고딕으로 떨어져 글자 폭이 달라지고, 화면 대조의 기준이 흔들린다(#305). next/font가 파일을
// 해시 주소로 내보내고 미리 받게 하며, 이름은 `--font-pretendard`로 테마의 글꼴 목록 맨 앞에 선다(eatbid.css).
const pretendard = localFont({
  src: '../styles/fonts/PretendardVariable.woff2',
  weight: '45 920',
  display: 'swap',
  variable: '--font-pretendard',
  // 첫 불러오기의 글꼴 교체가 글줄을 밀지 않게(CLS 0, #912) 두 가지를 기본값에 기대지 않고 적는다. preload는 첫 paint 전에 파일을
  // 받게 하고, adjustFontFallback은 받기 전 잠깐 쓰는 대체 글꼴의 크기·줄 높이를 Pretendard 치수에 맞춘 `@font-face`를 만든다.
  preload: true,
  adjustFontFallback: 'Arial'
});

// 주소창 색은 viewport의 media 두 값이 운영체제 명암을 따라 바꾼다. 사용자가 밝게·어둡게를 직접 고른 경우에만 첫 paint 전에 두 meta를
// 그 색으로 덮는다 — media 값만으로는 운영체제와 다르게 고른 명암을 알 수 없다.
const META_THEME_COLOR_SCRIPT = `try{var t=localStorage.theme;if(t==='dark'||t==='light'){var c=t==='dark'?'${META_THEME_COLORS.dark}':'${META_THEME_COLORS.light}';document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute('content',c)})}}catch(_){}`;

// 지원 하한보다 오래된 브라우저는 안내 한 장으로 바꾼다. head의 첫 사용자 script라 React가 끌어올린 CSS·번들 script 뒤에 서지만, 하이드레이션보다는 먼저 돈다(#1115).
const OLD_BROWSER_GUARD_SCRIPT = buildOldBrowserGuardScript();

// 사이트 기본 제목·template·공유 카드는 메타데이터 함수 하나가 짓는다. 화면은 같은 함수에 제목만 넘긴다.
export const metadata = constructRootMetadata();

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: META_THEME_COLORS.light },
    { media: '(prefers-color-scheme: dark)', color: META_THEME_COLORS.dark }
  ]
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang='ko' className={pretendard.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: OLD_BROWSER_GUARD_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: META_THEME_COLOR_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: RETURN_MARK_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: NAMED_VIEW_SCRIPT }} />
      </head>
      <body className='bg-background text-foreground overflow-x-clip font-sans antialiased'>
        <NextTopLoader color='var(--primary)' showSpinner={false} />
        <ThemeProvider
          attribute='class'
          defaultTheme='system'
          enableSystem
          disableTransitionOnChange
          enableColorScheme
        >
          <AppProviders>
            <Toaster />
            {children}
          </AppProviders>
        </ThemeProvider>
      </body>
    </html>
  );
}
