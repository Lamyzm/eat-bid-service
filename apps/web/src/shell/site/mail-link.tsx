/**
 * @module 책임: 공개 화면(바닥글·개인정보처리방침)이 사업자 문의 메일을 같은 모양의 `mailto:` 링크로 보이게 한다(#709).
 */

export function MailLink({
  email,
  className = ''
}: {
  readonly email: string;
  readonly className?: string;
}) {
  return (
    <a
      href={`mailto:${email}`}
      className={['underline-offset-4 hover:underline', className].filter(Boolean).join(' ')}
    >
      {email}
    </a>
  );
}
