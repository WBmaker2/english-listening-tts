# 영어 듣기 플레이어

수업 전에 영어 문장을 입력해 두고, 수업 중 버튼 한 번으로 원어민 발음으로 들려주는 교실용 웹앱입니다.

- **사용 안내**: [docs/USER_GUIDE.md](docs/USER_GUIDE.md)
- **Gemini API 키 안내**: [docs/GEMINI_API_KEY_GUIDE.md](docs/GEMINI_API_KEY_GUIDE.md)
- **설계 문서**: [docs/DESIGN.md](docs/DESIGN.md)
- **남녀 대화형 TTS 계획·구현**: [docs/DIALOGUE_TTS_PLAN.md](docs/DIALOGUE_TTS_PLAN.md)
- **업데이트 내역**: [docs/UPDATELOG.md](docs/UPDATELOG.md)
- **v0.3.0 구현 계획**: [docs/IMPLEMENTATION_PLAN_2026-12-14.md](docs/IMPLEMENTATION_PLAN_2026-12-14.md)
- **QA 점검표**: [docs/QA_CHECKLIST.md](docs/QA_CHECKLIST.md)
- **현재 상태**: v0.4.0 구현·배포 완료
- **배포 주소**: https://wbmaker2.github.io/english-listening-tts/

## 주요 기능

- 문장 세트 만들기·편집·복제·삭제, 자동 저장
- **남녀 대화 모드**: 줄(Enter) 단위 자동 교대, 남성/여성 목소리 선택, 줄별 화자 지정, 수업 중 대화 목소리 변경
- **기존 한 목소리 읽기**: 대화 모드를 끄면 지금처럼 한 목소리로 재생
- **삭제 되돌리기**: 세트·문장·전체 삭제 후 토스트의 `실행 취소` 또는 `Ctrl/Cmd+Z`
- **자료 목록 검색·정렬**: 제목·문장·뜻으로 검색, 최근 수정순·제목순·만든 날짜순
- 문장별 미리 듣기, 전체 재생, 간격·반복·속도·순서 섞기
- **문장별 간격·반복 설정, 발음 교정용 읽기 텍스트**
- **목소리 선택 정리**: 교육용 추천 음성을 먼저 보여 주고, 나머지는 ‘더 많은 목소리’로 접어서 표시. 장난스러운 음성은 목록에서 제외
- **여러 문장 붙여넣기·CSV/TSV 가져오기·중복 제외·끌어서 순서 변경**
- 수업 모드(큰 화면), 문제 모드(텍스트 가리기·정답 보기)
- **평가용 답안 작성 타이머, 시험 잠금, 정답 확인, 답안지·정답지 인쇄**
- **수업 모드 문장 크기 3단계(보통·크게·아주 크게)**
- **수업 중 다른 세트로 바로 전환**
- **앱 안 도움말(`?`)**: 전체 단축키와 수업 팁
- **이어 듣기(정지 위치부터 다시 재생)**
- 키보드 단축키, 전체 화면, 화면 꺼짐 방지
- 무료 브라우저 음성(Web Speech API)
- 선택형 Gemini 3.8 Flash-Lite / Flash TTS
  - 사용자가 발급받은 API 키를 설정에 입력
  - 서버·잠금 코드 없이 브라우저에서 직접 호출
  - IndexedDB 오디오 캐시, 다음 문장 미리 불러오기
  - **세트 오디오 미리 준비(오프라인 수업 팩)**
  - 실패·무료 한도 초과 시 브라우저 음성 자동 대체
- JSON 전체/개별 내보내기·가져오기 (API 키는 포함하지 않음)
- **PWA: 앱 설치·오프라인 앱 화면 실행**
- 업데이트 내역 모달

## 로컬 실행

```bash
npm install
npm run dev
```

- 터미널에 표시되는 주소(기본 http://127.0.0.1:5173)를 엽니다.
- Node.js 20 이상 권장

## 테스트와 빌드

```bash
npm test
npm run build
```

- 단위 테스트 72개
- `tsc --noEmit` 타입 검사 + Vite 프로덕션 빌드

## GitHub Pages 배포

1. 이 폴더를 GitHub 저장소 `english-listening-tts`에 올립니다.
2. 저장소 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정합니다.
3. `main` 브랜치에 push하면 `.github/workflows/deploy.yml`이 테스트·빌드·배포를 실행합니다.
4. 배포 주소는 `https://wbmaker2.github.io/english-listening-tts/`가 됩니다.
5. 배포 후 이 README와 `docs/USER_GUIDE.md`에 실제 주소를 적습니다.

> API 키는 GitHub Actions, 저장소, 빌드 파일에 넣지 않습니다. 각 사용자가 앱 설정에서 자기 키를 입력합니다.

## 데이터와 개인정보

- 문장 세트와 설정은 브라우저 `localStorage`에만 저장됩니다.
- Gemini 음성을 쓸 때만 문장 텍스트가 Google Gemini로 전송됩니다.
- 학생 개인정보, 점수, 음성 녹음을 수집하지 않습니다.
- 무료 티어는 입력 내용이 Google 제품 개선에 사용될 수 있습니다. 민감한 문장은 브라우저 음성을 사용하세요.

## 브라우저

- Chrome·Edge 최신 버전
- Safari 17 이상, iPadOS 17 이상
- Android Chrome

브라우저 음성의 종류와 품질은 운영체제에 따라 다릅니다. Windows Edge의 Natural 음성이나 macOS의 Premium 음성을 권장합니다.

## PWA · 오프라인

- 한 번 방문한 뒤 브라우저의 설치/홈 화면 추가를 사용하면 앱처럼 실행할 수 있습니다.
- 앱 화면은 서비스 워커가 캐시하므로 인터넷이 끊겨도 열립니다.
- Gemini 음성은 `오디오 준비`로 세트별 오디오를 미리 IndexedDB에 저장해 두면 네트워크 없이 재생할 수 있습니다.
- 브라우저 데이터를 지우면 저장된 오디오와 문장 세트도 함께 삭제됩니다.
