<h1 align="center">Flutter Inlay</h1>
<p align="center"><strong>나비 한 마리를 자른 삼각형 24개가 팔각별이 됩니다.</strong><br>
내 SVG를 글자, 그림, 클릭할 수 있는 버튼으로 바꾸는 브라우저 편집기입니다.</p>

<p align="center">
  <a href="https://dbwls99706.github.io/flutter-inlay/"><strong>편집기 열기 ↗</strong></a> ·
  <a href="https://dbwls99706.github.io/flutter-inlay/motion.svg">애니메이션 SVG 보기</a> ·
  <a href="./README.md">English</a>
</p>

<a href="https://dbwls99706.github.io/flutter-inlay/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="./assets/still.svg">
    <img src="./assets/flight.svg" width="100%" alt="주황색 나비를 이루던 삼각형 24개가 흩어졌다가 가운데가 빈 팔각별로 모입니다.">
  </picture>
</a>

**예제 → 팔각별**을 열고 **조각 추적**을 켜 보세요. 재생 막대를 천천히 끌면 날개에 있던 삼각형 하나가 별의 어느 부분으로 가는지 보입니다. **펼쳐 보기**를 누르면 조각이 흩어진 순간에 멈춥니다.

## 검은 로고가 안 보일 때

1. **시작 모양**에서 검정 물고기를 고르거나 [BlackFish.svg](./examples/BlackFish.svg)를 열어 보세요.
2. 미리보기 아래 **배경 → 자동**을 누르면 검정은 그대로 두고 배경을 아이보리 `#F4F1E9`로 바꿉니다. 흰색 로고는 어두운 배경을 고릅니다. 흑백이 섞여 있으면 회색도 후보가 됩니다.
3. 실제 사이트에서 쓸 배경색이 있다면 색상표나 색상 선택기를 쓰거나 HEX 값을 붙여 넣으세요. 다른 파일을 열어도 직접 고른 색을 유지합니다. **대비 낮음** 표시가 뜨면 **자동**을 눌러 다시 추천받을 수 있습니다.

자동 배경은 투명도를 반영해 보이는 픽셀과 배경의 대비를 비교합니다. **원본 색·무늬**에서는 처음 그림의 색과 무늬가 조각을 따라갑니다. 도착할 때 목표 그림의 색을 쓰려면 **장면별 색상**을 선택하세요.

## 내 그림으로 만들기

| 만들고 싶은 효과 | 방법 |
| --- | --- |
| 로고에서 다른 로고로 | **시작 모양**에 파일 두 개를 함께 넣으세요. SVG, PNG, WebP를 지원합니다. |
| 나비에서 한글로 | **예제 → 고딕 봄**을 고르세요. 원하는 글자는 **다음 모양 → 글자**에 입력하고 <kbd>Enter</kbd>를 누르세요. |
| 한 글자씩 이어지는 문장 | **글자 분리**에서 **한 글자씩 변신**을 고르세요. <kbd>Shift</kbd> + <kbd>Enter</kbd>로 여러 줄을 입력하고 한 줄씩 변신시킬 수도 있습니다. |
| 직접 그린 모양으로 | **다음 모양 → 그리기**에서 마우스나 손가락으로 그린 뒤 **추가**를 누르세요. |
| 클릭하면 펼쳐지는 메뉴 | 상단 **버튼 UI**에서 버튼을 구성하고 HTML 위젯으로 저장하세요. |

투명 배경의 단순한 그림부터 시작하면 조각의 움직임이 잘 보입니다. 단색 여백까지 함께 잘리면 **단색 배경 제거**를 켜세요. 파일과 글꼴은 브라우저 안에서 처리합니다. [HTML 파일을 내려받으면](https://github.com/dbwls99706/flutter-inlay/raw/refs/heads/main/docs/index.html) 오프라인에서도 실행할 수 있습니다.

## 사이트에 넣기

| 내보내기 | 쓰임새 |
| --- | --- |
| [애니메이션 SVG](./docs/motion.svg) | 랜딩 페이지에서 반복 재생하는 로고. **자유 변신**에서 **이동과 회전**을 고르고 장면을 두 개 이상 넣어야 합니다. |
| 현재 장면 SVG | 원하는 순간에 멈춰 저장하는 이미지. 두 SVG 모두 기본은 투명 배경입니다. 배경까지 저장하려면 **SVG에 배경 포함**을 켜세요. 무늬는 PNG로 들어갈 수 있습니다. |
| [HTML 위젯](./examples/Showcase.html) | 클릭이나 마우스 동작에 반응하는 모션. 선택한 배경과 재생 설정도 함께 저장합니다. |

처음 장면과 애니메이션을 각각 저장한 뒤 아래처럼 사용하세요. 기기에서 동작 줄이기를 설정한 사용자는 정지 화면을 봅니다.

```html
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="logo-still.svg">
  <img src="logo-motion.svg" width="480" height="235"
       alt="나비가 팔각별로 바뀌는 로고">
</picture>
```

사이트 버튼으로 다음 장면을 재생하려면 [위젯 제어 예시](./README.md#put-it-on-a-website)를 참고하세요.

## 조각 수와 일치율 읽기

기본 **이동과 회전** 모드에서는 재생 전에 전체 장면에 쓸 조각을 정합니다. 재생 중 각 조각의 윤곽은 유지됩니다. 장면을 추가하거나 순서를 바꾸면 전체 조합을 다시 계산할 수 있습니다.

| 테스트 입력 | 실제 조각 수 |
| --- | ---: |
| 나비 → 팔각별 | 24 |
| 나비 → 봄 | 67 |
| 나비 → 먹결 | 153 |

**자동 · 정밀**은 탐색한 배치 중 윤곽을 채우면서 조각이 적은 쪽을 고릅니다. 모든 경우의 최솟값을 보장하지는 않습니다. 곡선이 많거나 여러 글자를 넣으면 조각 수가 크게 늘어날 수 있습니다. 고정 개수를 선택하면 빈틈이나 돌출이 생길 수 있습니다.

일치율은 같은 면적으로 맞춘 다각형 윤곽과 조립 결과의 교집합 면적을 합집합 면적으로 나눈 값입니다. 곡선을 다각형으로 바꾸는 과정과 기기 글꼴에 따라 입력과 차이가 생기며, 표시값은 반올림됩니다.

## 개발하기

[Rattle 코드](./src/main.rt)는 조각 배분과 짝짓기, 회전한 윤곽의 위치 탐색에 쓰입니다. 컴파일된 [WebAssembly](./dist/fold.wasm)가 포함되어 있어 Python 3.10 이상으로 편집기를 묶을 수 있습니다.

```sh
python3 tools/pack.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

[로컬 편집기](http://127.0.0.1:8000/)를 여세요. [web/](./web/)의 소스를 고친 뒤 다시 묶으면 `Flutter_Inlay.html`과 GitHub Pages용 `docs/index.html`이 함께 갱신됩니다.

[테스트와 기여 방법](./CONTRIBUTING.md) · [문제 제보](https://github.com/dbwls99706/flutter-inlay/issues) · [런타임 고지](./licenses/THIRD_PARTY.txt) · [기하 라이브러리 고지](./licenses/geometry.txt)
