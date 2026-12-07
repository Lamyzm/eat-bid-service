/** @module 책임: 루트 진입을 로그인 첫 화면인 결과(/today)로 넘기는 redirect만 담당한다. */
import { redirect } from 'next/navigation';

export default async function Page() {
  redirect('/today');
}
