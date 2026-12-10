/** @module 책임: 전역 provider·글꼴·toast·navigation progress를 static root HTML에 조립하고 명암 상태는 첫 paint 전 inline script로만 적용한다. */
import { Toaster } from '@/shared/ui/sonner';
import { AppProviders } from '@/shell/providers/app-providers';
import { SITE_URL } from '@/shell/site/site-url';
import { META_THEME_COLORS } from '@/shell/theme/meta-theme-color';
import { ThemeProvider } from '@/shell/theme/theme-provider';
import type { Metadata, Viewport } from 'next';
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
  variable: '--font-pretendard'
});

// 주소창 색은 viewport의 media 두 값이 운영체제 명암을 따라 바꾼다. 사용자가 밝게·어둡게를 직접 고른 경우에만 첫 paint 전에 두 meta를
// 그 색으로 덮는다 — media 값만으로는 운영체제와 다르게 고른 명암을 알 수 없다.
const META_THEME_COLOR_SCRIPT = `try{var t=localStorage.theme;if(t==='dark'||t==='light'){var c=t==='dark'?'${META_THEME_COLORS.dark}':'${META_THEME_COLORS.light}';document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute('content',c)})}}catch(_){}`;

export const metadata: Metadata = {
  // 메신저 공유 카드는 그림 주소가 절대 주소여야 읽는다. 주소의 권위는 `shell/site/site-url` 하나다.
  metadataBase: SITE_URL,
  applicationName: 'eatbid',
  title: {
    default: 'eatbid — 학교급식 입찰 기록',
    template: '%s | eatbid'
  },
  description: 'eaT 급식 공고마다 eatbid 값과 개찰 결과를 보여 줘요.',
  openGraph: {
    title: 'eatbid — 학교급식 입찰 기록',
    description: 'eaT 급식 공고마다 eatbid 값과 개찰 결과를 보여 줘요.',
    siteName: 'eatbid',
    locale: 'ko_KR',
    type: 'website'
  },
  twitter: {
    card: 'summary_large_image',
    title: 'eatbid — 학교급식 입찰 기록',
    description: 'eaT 급식 공고마다 eatbid 값과 개찰 결과를 보여 줘요.'
  }
};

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
        <script dangerouslySetInnerHTML={{ __html: META_THEME_COLOR_SCRIPT }} />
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
