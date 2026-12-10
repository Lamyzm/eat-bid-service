/** @module 책임: 확장 버전 판정 controller를 앱 모듈 그래프에 붙인다. 판정은 운영 설정만 읽어 DB·인증 모듈에 기대지 않는다. */
import { Module } from "@nestjs/common";
import { ExtensionCompatibilityController } from "./extension-compatibility.controller";

@Module({ controllers: [ExtensionCompatibilityController] })
export class ExtensionModule {}
