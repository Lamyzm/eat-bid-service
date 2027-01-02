/** @module 책임: 그림 속 eatbid 사이트 화면 — 로그인, 처음 시작하기, 사업장 등록, 그 밖의 화면 — 을 그린다(#1713). 단추와 칸의 글자는 실제 화면과 같다. */
import type { ReactNode } from 'react';

import { GoogleMark } from '@/shell/auth/google-mark';
import { BrandMark } from '@/shell/layout/brand-mark';

import { EXAMPLE } from '../utils/example-notice';
import { From, Hit, Line, Until } from './picture-parts';
import './site-page.css';

export function SitePage({
  title,
  children
}: {
  readonly title?: string;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='site-page'>
      <p data-slot='site-brand'>
        <BrandMark className='size-5' />
        eatbid
      </p>
      <div data-slot='site-content'>
        {title === undefined ? null : <p data-slot='site-title'>{title}</p>}
        {children}
      </div>
    </div>
  );
}

function SiteButton({
  look,
  children
}: {
  readonly look: 'blue' | 'sky' | 'ink';
  readonly children: ReactNode;
}) {
  return (
    <span data-slot='site-button' data-look={look}>
      {children}
    </span>
  );
}

export function LoginPage() {
  return (
    <SitePage title='로그인 · 가입'>
      <p>가입도 Google 계정으로 해요.</p>
      <div data-slot='picture-swap'>
        <Until>
          <Hit place='site-button'>
            <SiteButton look='blue'>
              <i data-slot='site-google'>
                <GoogleMark />
              </i>
              Google로 로그인
            </SiteButton>
          </Hit>
        </Until>
        <From>
          <SiteButton look='blue'>Google로 이동 중…</SiteButton>
        </From>
      </div>
      <SiteButton look='sky'>확장 설치</SiteButton>
    </SitePage>
  );
}

const Tile = ({ name }: { readonly name: string }) => (
  <div data-slot='site-tile'>
    <b>{name}</b>
    <Line wide='long' />
  </div>
);

export function BeginPage() {
  return (
    <>
      <Until>
        <SitePage title='내 계정'>
          <div data-slot='site-card'>
            <b>시작하기</b>
            <Line wide='long' />
            <Hit place='site-button'>
              <SiteButton look='blue'>시작하기</SiteButton>
            </Hit>
          </div>
        </SitePage>
      </Until>
      <From>
        <SitePage title='내 계정'>
          <div data-slot='site-tiles'>
            <Tile name='사업장' />
            <Tile name='이용권' />
            <Tile name='확장' />
            <Tile name='로그인과 연락처' />
          </div>
        </SitePage>
      </From>
    </>
  );
}

export function RegisterPage() {
  return (
    <SitePage title='사업장'>
      <div data-slot='site-card'>
        <span>사업자등록번호</span>
        <div data-slot='picture-swap'>
          <Until>
            <span data-slot='site-field'>{EXAMPLE.businessNumber}</span>
          </Until>
          <From>
            <span data-slot='site-field' data-empty=''>
              숫자 10자리
            </span>
          </From>
        </div>
        <Hit place='site-button'>
          <SiteButton look='ink'>사업장 추가</SiteButton>
        </Hit>
      </div>
      <p data-slot='site-business' data-from=''>
        <b>{EXAMPLE.firm}</b>
        <span>{EXAMPLE.businessNumber}</span>
      </p>
    </SitePage>
  );
}
