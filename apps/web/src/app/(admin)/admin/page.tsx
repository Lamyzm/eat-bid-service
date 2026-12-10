/**
 * @module 책임: 운영 영역의 입구 `/admin`을 첫 탭인 고객 목록으로 보낸다. 위 머리 `운영` 메뉴가 이 주소를 가리켜야 고객·설정 어느 탭에
 * 있든 메뉴가 현재 위치로 켜진다(current-route는 앞부분 일치).
 */
import { redirect } from 'next/navigation';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({ title: '운영' });

export default function AdminEntryPage() {
  redirect('/admin/customers');
}
