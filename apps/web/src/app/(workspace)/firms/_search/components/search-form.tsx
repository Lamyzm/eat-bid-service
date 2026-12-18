/**
 * @module 책임: 업체 찾기 칸 — 업체 이름 검색어를 받아 `/firms?q=`로 보내는 GET 폼 — 을 그린다. 스크립트 없이도 주소로 검색이 되고, 스크립트가
 * 있으면 `next/form`이 화면을 다시 받지 않고 옮긴다.
 */
import Form from 'next/form';

import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

export function SearchForm({ q }: { readonly q: string }) {
  return (
    <Form action='/firms' role='search' aria-label='업체 찾기' className='flex gap-2'>
      <label htmlFor='firm-search-q' className='sr-only'>
        업체 이름
      </label>
      {/* 검색어가 바뀌면 칸을 새로 그려 주소의 검색어를 보인다 — 뒤로 가기로 돌아온 화면의 칸이 앞 글을 쥐지 않게 한다. */}
      <Input
        key={q}
        id='firm-search-q'
        name='q'
        type='search'
        defaultValue={q}
        placeholder='업체 이름 두 글자 이상'
        minLength={2}
        maxLength={64}
        required
        autoComplete='off'
        enterKeyHint='search'
        className='max-w-xl'
      />
      <Button type='submit' size='cta'>
        찾기
      </Button>
    </Form>
  );
}
