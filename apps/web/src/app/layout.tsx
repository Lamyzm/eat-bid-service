/** @module 책임: 전역 provider·글꼴·toast·navigation progress를 static root HTML에 조립하고 명암 상태는 첫 paint 전 inline script로만 적용한다. */
import { Toaster } from '@/shared/ui/sonner';
import { AppProviders } from '@/shell/providers/app-providers';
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

const META_THEME_COLOR_SCRIPT = `try{if(localStorage.theme==='dark'||((!('theme' in localStorage)||localStorage.theme==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.querySelector('meta[name="theme-color"]')?.setAttribute('content','${META_THEME_COLORS.dark}')}}catch(_){}`;

export const metadata: Metadata = {
  ...(process.env.NEXT_PUBLIC_APP_URL
    ? { metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL) }
    : {}),
  title: {
    default: 'eatbid — 학교급식 입찰 기록',
    template: '%s | eatbid'
  },
  description: '학교급식 공고와 개찰 결과를 정리해 보여줍니다. 낙찰을 예측하지 않습니다.',
  openGraph: {
    title: 'eatbid — 학교급식 입찰 기록',
    description: '학교급식 공고와 개찰 결과를 정리해 보여줍니다. 낙찰을 예측하지 않습니다.',
    siteName: 'eatbid',
    locale: 'ko_KR',
    type: 'website'
  },
  twitter: {
    card: 'summary',
    title: 'eatbid — 학교급식 입찰 기록',
    description: '학교급식 공고와 개찰 결과를 정리해 보여줍니다. 낙찰을 예측하지 않습니다.'
  }
};

export const viewport: Viewport = {
  themeColor: META_THEME_COLORS.light
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang='ko' className={pretendard.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: META_THEME_COLOR_SCRIPT }} />
      </head>
      <body className='bg-background text-foreground overflow-x-hidden overscroll-none font-sans antialiased'>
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
