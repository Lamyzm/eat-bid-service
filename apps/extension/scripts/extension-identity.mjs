/**
 * @module 책임: 확장의 고정 id를 정하는 manifest 공개 키와, 그 키에서 크롬이 셈하는 id를 소유한다(#272).
 *
 * 압축해제로 설치한 확장은 manifest에 `key`가 없으면 설치한 폴더 경로에서 id를 셈해 PC마다 id가 다르다. 그러면 Server의 Origin
 * 허용 목록(ADR 0032 §9, `CORS_ORIGINS`)에 확장 origin을 정확히 적을 수 없어 확장이 상태를 바꾸는 요청을 보낼 수 없다. 공개 키를
 * manifest에 넣으면 어느 PC·어느 폴더에서도 같은 id다.
 *
 * 개인 키는 두지 않았다. 압축해제 설치와 id 셈에는 공개 키만 쓰고, 개인 키는 `.crx` 서명에만 필요한데 배포는 zip이다(ADR 0078 결정 6).
 * 공개 키라 저장소에 있어도 비밀이 아니다 — 같은 키로 다른 확장을 만들어도 사용자가 그것을 깔지 않는 한 웹 페이지는 이 origin을
 * 흉내 낼 수 없다.
 */
import { createHash } from "node:crypto";

export const EXTENSION_PUBLIC_KEY =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEArcE01T3eKHFOGPIV6KubAN4MEj+DHAxpuJyLUFHB0Hp2IbX/7tpzjVFx3mykwy3ZMVo1kDIO/DneWVphQ8ZB"
  + "+CujNy1kC66FgsxRXd17Q2nfp+9o3PuhZ+1MVzv8xJANyVb+IF4dNlUvYclK4roT6d0XK8QUcjUbeykPirmwakNX48lj6elW0Q6wcJlc4irMiFiv4L86N870/Ms+9fv"
  + "bnMr9eJIAG5F4ve6dAd9pH2X1tY0sPl0gav5i0lyFYvgvHiQsU8EzqWmqoHRKLn/QnsPuA04XIg8K1QHiSDwtfm7vkuHR6X9jzIcFCtcvZ0WfchRJFdmPO//sB2XIr6f"
  + "zYwIDAQAB";

/** 크롬의 셈이다: 공개 키(DER) sha256의 앞 16바이트를 16진 글자 0~f 대신 a~p로 쓴다. */
export function extensionIdOf(publicKeyBase64) {
  const hex = createHash("sha256").update(Buffer.from(publicKeyBase64, "base64")).digest("hex").slice(0, 32);
  return [...hex].map((digit) => String.fromCharCode(97 + Number.parseInt(digit, 16))).join("");
}

/** 운영 Server의 `CORS_ORIGINS`에 적는 값이다(`infra/envs/*`). */
export const EXTENSION_ID = extensionIdOf(EXTENSION_PUBLIC_KEY);
export const EXTENSION_ORIGIN = `chrome-extension://${EXTENSION_ID}`;
