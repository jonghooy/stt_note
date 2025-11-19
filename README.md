# ElevenLabs STT V2 Test

ElevenLabs Scribe V2 API를 사용한 실시간 음성 인식(STT) 테스트 애플리케이션입니다.

## 주요 기능

- 🎤 **실시간 음성 인식** - 150ms 초저지연 (Scribe V2)
- 🌏 **한국어 지원** - 92개 이상 언어 지원
- 🎧 **다양한 오디오 입력**
  - 마이크 입력
  - 시스템 오디오 (YouTube, 음악 플레이어 등)
- 🔧 **VAD 설정** - Final 전사 감지 조정 가능
- 📊 **마이크 레벨 시각화** - 실시간 오디오 레벨 모니터링

## 설치 방법

### 1. 저장소 클론

```bash
git clone <repository-url>
cd elevenlabs-stt-test
```

### 2. 의존성 설치

```bash
npm install
```

### 3. 환경 변수 설정

`.env` 파일을 생성하고 ElevenLabs API 키를 입력:

```bash
ELEVENLABS_API_KEY=your_api_key_here
PORT=3005
```

ElevenLabs API 키는 [ElevenLabs 웹사이트](https://elevenlabs.io)에서 발급받을 수 있습니다.

### 4. 서버 실행

```bash
npm run dev
```

브라우저에서 http://localhost:3005 접속

## 사용 방법

### 🎤 마이크로 음성 인식

1. **🎤 마이크** 옵션 선택 (기본값)
2. 드롭다운에서 마이크 선택
3. "마이크 테스트" 버튼으로 레벨 확인
4. **Start Recording** 클릭
5. 한국어로 말하기
6. 실시간으로 전사 결과 확인

### 🔊 시스템 오디오로 전사 (YouTube 등)

1. **🔊 시스템 오디오** 옵션 선택
2. **Start Recording** 클릭
3. Chrome 화면 공유 팝업에서:
   - **"Chrome 탭"** 선택
   - YouTube 등 오디오가 있는 탭 선택
   - ☑️ **"탭 오디오 공유"** 체크 (중요!)
   - **"공유"** 클릭
4. 해당 탭에서 오디오 재생
5. 실시간 전사 확인

### ⚙️ VAD 설정 (Final 감지 조정)

"⚙️ VAD 설정" 펼치기:

- **침묵 지속 시간**: 짧게 설정하면 Final이 빠르게 확정 (권장: 500ms)
- **VAD 감도**: 낮게 설정하면 작은 소리도 감지 (권장: 0.4)
- **최소 음성 길이**: 너무 짧은 소리 필터링 (권장: 200ms)

## 기술 스택

- **Backend**: Node.js + Express
- **Frontend**: Vanilla JavaScript
- **STT API**: ElevenLabs Scribe V2
- **Audio**: Web Audio API + WebSocket

## 브라우저 호환성

### 권장 브라우저
- Chrome/Edge 최신 버전

### 시스템 오디오 캡처 지원
- **Chrome 탭 오디오**: ✅ Windows/Mac/Linux 모두 지원
- **전체 시스템 오디오**:
  - Windows 10+: ✅ 지원
  - macOS 13+: 제한적 지원
  - Linux: 제한적 지원

## 프로젝트 구조

```
elevenlabs-stt-test/
├── server.js           # Express 서버 (토큰 발급)
├── public/
│   ├── index.html     # UI
│   └── app.js         # STT 클라이언트 로직
├── .env               # 환경 변수 (git 제외)
├── .gitignore
├── package.json
└── README.md
```

## API 할당량 관련

ElevenLabs API는 사용량 제한이 있습니다:
- 무료 티어: 월별 제한
- 유료 플랜: 크레딧 기반

할당량 초과 시 [ElevenLabs Dashboard](https://elevenlabs.io/app/subscription)에서 확인하세요.

## 라이선스

MIT License

## 문제 해결

### "API 할당량 초과" 에러
- ElevenLabs 대시보드에서 사용량 확인
- 크레딧 추가 또는 플랜 업그레이드

### 시스템 오디오가 캡처되지 않음
- Chrome 화면 공유 시 "오디오 공유" 체크박스 확인
- Mac 사용자: Chrome 탭 공유 사용 권장

### Final 전사가 느림
- VAD 설정에서 "침묵 지속 시간"을 500ms로 낮추기
- VAD 감도를 0.4로 조정

## 기여

이슈 및 PR 환영합니다!

## 참고 링크

- [ElevenLabs API Documentation](https://elevenlabs.io/docs)
- [Scribe V2 소개](https://elevenlabs.io/blog/introducing-scribe-v2-realtime)
