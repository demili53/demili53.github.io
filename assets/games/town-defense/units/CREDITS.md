# 우리동네 디펜스 유닛·이펙트 그림 출처

2026-12-05 태민 요청으로 이 폴더의 그림 28장을 모두 FLUX.2 [dev]로 새로 만들었다(이전에는 Microsoft Fluent Emoji 3D를 썼다).

- 모델: FLUX.2 [dev] (`flux2_dev_fp8mixed.safetensors`) + Flux.2 Turbo LoRA, 8스텝, euler, guidance 4.0, 시드 7101. PC5080의 ComfyUI에서 생성.
- 워크플로: `D:\compy\ComfyUI (1)\ComfyUI\user\default\workflows\town-characters.json`, `town-effects.json`. 같은 폴더의 `town-flux-gen.py`(프롬프트 전체와 일괄 생성), `town-flux-proc.py`(배경 지우기·크기 맞춤).
- 라이선스: FLUX.2 [dev] Non-Commercial License는 모델 자체의 상업적 사용을 제한하지만 생성 결과물(Outputs)은 상업적으로 쓸 수 있다고 정한다. 모델 파일은 저장소에 넣지 않는다.

| 파일 | 내용 | 후처리 |
| --- | --- | --- |
| bunsik, hardware, conv, taekwon, laundry, chicken | 사장님 6명 | 단색 배경 제거, 192px |
| bag, flyer, scrap, bin, umbrella, tire, wardrobe | 괴물 7종 | 단색 배경 제거, 192px |
| fridge | 보스 폐냉장고 대왕 | 단색 배경 제거, 256px |
| megaphone, hydrant, delivery | 동네 스킬 아이콘 | 단색 배경 제거, 192px |
| fx_fire, fx_spike, fx_ice, fx_whirl, fx_steam, fx_hit, fx_wave, fx_water, fx_poof, fx_party, fx_boost | 공격·필살기·스킬·퇴치 이펙트 | 검은 배경을 밝기로 투명 처리, 256px(fx_spike는 가로 384px) |

모든 파일은 용량을 줄이려고 256색으로 줄였다.
