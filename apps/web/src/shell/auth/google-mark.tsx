/** @module 책임: Google 로그인 단추에 다는 Google 로고 하나를 그린다. 모양과 네 색은 Google 상표 지침이 정한 그대로다. */
export function GoogleMark() {
  return (
    <svg aria-hidden viewBox='0 0 18 18'>
      <path
        fill='var(--eb-google-blue)'
        d='M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z'
      />
      <path
        fill='var(--eb-google-green)'
        d='M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z'
      />
      <path
        fill='var(--eb-google-yellow)'
        d='M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z'
      />
      <path
        fill='var(--eb-google-red)'
        d='M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z'
      />
    </svg>
  );
}
