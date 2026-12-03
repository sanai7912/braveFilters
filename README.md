# braveFilters

티비몬·짭플릭스를 광고 배너 없이 보기 위한 두 가지 도구입니다.

- **바로가기 페이지** — <https://sanai7912.github.io/braveFilters/>
  주소가 자주 바뀌는 사이트의 현재 주소를 찾아 바로 이동합니다. 홈 화면에 앱으로 추가할 수 있습니다.
- **Brave 필터 목록** — <https://sanai7912.github.io/braveFilters/filters.txt>
  배너 이미지를 차단하고 배너 영역을 숨깁니다.

## Brave에 필터 넣기

1. Brave 주소창에 `brave://settings/shields/filters` 를 엽니다.
   (스마트폰: 설정 → Brave Shields 및 개인정보 보호 → 콘텐츠 필터링)
2. **사용자 지정 필터 목록 추가**에 위 필터 주소를 붙여 넣습니다.

한 번 등록하면 `filters.txt`가 바뀔 때 Brave가 알아서 새로 받아 옵니다.

## 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 바로가기 페이지 |
| `filters.txt` | Brave 필터 목록 |
| `sites.json` | 현재 사이트 주소 (자동 갱신) |
| `scripts/update-sites.mjs` | 살아 있는 주소를 찾아 `sites.json`을 갱신 |
| `.github/workflows/update-sites.yml` | 위 스크립트를 6시간마다 실행 |
| `manifest.json`, `icons/` | 홈 화면 앱 설정 |

## 주소가 바뀌었을 때

대부분은 손댈 필요가 없습니다. 주소 끝 번호가 올라가는 식으로 바뀌면 스크립트와 페이지가 다음 번호를 스스로 찾습니다.
전혀 다른 주소로 바뀐 경우에만 `sites.json`의 `url`을 직접 고치면 됩니다.

```sh
node scripts/update-sites.mjs   # 지금 바로 확인
```
