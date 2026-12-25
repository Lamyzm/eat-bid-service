/** @module 책임: 로컬 개발에서만 시드 계정 이메일 폼을 로그인 화면 위에 띄운다. 운영 화면은 이 폼의 코드를 받지 않는다. */
import { getCurrentSessionFromServer } from '@/api/account/server';
import { RETURN_PATH_PARAMETER, safeReturnPath } from '@/shell/auth/return-path';

import { isDevAutoLoginEnabled, isDevLoginEnabled } from '../utils/dev-login';
import { EmailLoginForm } from './email-login-form';
import './email-login-form.css';

export async function DevLogin({ searchParams }: Pick<PageProps<'/login'>, 'searchParams'>) {
  // 환경은 module load가 아니라 요청 시점에 읽어 배포 runtime 주입을 따른다. 판정은 RSC에서만 한다.
  const search = await searchParams;
  const environment = {
    nodeEnv: process.env.NODE_ENV,
    devLogin: process.env.EATBID_DEV_LOGIN
  };
  if (!isDevLoginEnabled(environment)) return null;
  const read = await getCurrentSessionFromServer();
  // 이미 로그인한 사람은 곧 다른 화면으로 간다. 그사이 자동 로그인이 시드 계정으로 바꾸지 않게 폼을 내지 않는다.
  if (read.kind === 'session' && read.response.state !== 'unauthenticated') return null;
  return (
    <div className='login-dev'>
      <EmailLoginForm
        returnPath={safeReturnPath(search[RETURN_PATH_PARAMETER])}
        disabled={read.kind === 'auth-unavailable'}
        autoSubmit={isDevAutoLoginEnabled({
          ...environment,
          devAutoLogin: process.env.EATBID_DEV_AUTO_LOGIN
        })}
      />
    </div>
  );
}
