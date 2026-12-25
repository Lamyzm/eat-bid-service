/** @module 책임: 로그인 화면으로 옮겨 오는 동안 로고가 펼쳐지기 직전의 흰 화면만 세운다. 완성된 화면을 먼저 보였다가 다시 펼치면 화면이 튄다. */
import './login-stage.css';

export function LoginScreenSkeleton() {
  return <div aria-busy className='login-stage login-stage-veiled' />;
}
