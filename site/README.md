# 홈페이지와 안내 웹 페이지

여행 가이드 홈페이지, 회사 홈페이지, 앱에서 여는 약관 페이지다. HTML과 CSS만 쓴다. Flutter 앱의 웹 버전이 아니다.

공개 주소: `https://littleboy111-lee.github.io/travel-guide-site`

| 주소 | 파일 |
|---|---|
| `/` 여행 가이드 홈페이지 | `public/index.html` |
| `/company/` 회사 홈페이지 | `public/company/index.html` |
| `/privacy` 개인정보 처리방침 | `public/privacy.html` |
| `/terms` 이용약관 | `public/terms.html` |
| `/account-deletion` 계정 삭제 안내 | `public/account-deletion.html` |

## 회사 이름, 이메일 바꾸기

`site.json`만 고친다. 여기에 적은 값은 누구나 볼 수 있다.

| 항목 | 뜻 |
|---|---|
| `operator` | 회사 이름이자 약관의 운영자 이름 |
| `email` | 문의 이메일. 비어 있으면 GitHub Issues로 연결하고, 계정 삭제 접수는 "준비 중"으로 표시한다 |
| `date` | 약관·처리방침 시행일. 앱의 `policyVersion`(`consent_box.dart`)과 같게 둔다 |
| `draft` | `true`면 약관과 처리방침에 초안이라고 표시한다. 이메일 없이는 `false`로 바꿀 수 없다 |
| `base` | 사이트가 놓이는 경로. 자기 도메인을 쓰면 빈 값으로 바꾼다 |

## 올리기

`main`에 병합하면 `.github/workflows/deploy-site.yml`이 자동으로 올린다. 미리 확인하려면 `powershell -ExecutionPolicy Bypass -File site\build.ps1`을 실행하고 `build/site`를 본다. 끊긴 링크가 있으면 빌드가 실패한다.

- 외부 글꼴·스크립트를 추가하지 않는다. 예외는 Travelpayouts 스크립트(`head-script.html`) 하나이며, `build.ps1`이 운영자 페이지를 뺀 모든 페이지에 넣는다. 운영자 페이지(`/admin/`)에는 비밀번호 입력이 있으므로 절대 넣지 않는다. GitHub Pages는 응답 헤더를 바꿀 수 없어 보안 정책(CSP)은 meta 태그로 넣는다. 다른 사이트의 프레임 안에 표시되는 것은 막지 못한다.
- 앱이 다루는 정보가 바뀌면 처리방침도 함께 고친다. 특히 AI, 포인트, 소셜 로그인, 계정 삭제 기능을 켜거나 추가할 때 확인한다.
- 약관과 처리방침은 초안이다. 출시 전에 전문가 검토가 필요하다.
