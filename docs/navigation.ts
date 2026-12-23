export function sections(lang: string) {
  const ko = lang === 'ko';
  const page = (path: string, en: string, korean: string) => ({
    text: ko ? korean : en,
    link: (ko ? '/ko' : '') + path,
  });

  return [
    {
      text: ko ? '사용 가이드' : 'User guide',
      items: [
        page('/guides/install/', 'Install Sokgi', 'Sokgi 설치하기'),
        page('/tutorials/first-live-session/', 'Your first recording', '첫 녹음 시작하기'),
        page('/guides/system-audio-macos/', 'Record a meeting', '온라인 회의 녹음'),
        page('/guides/conversation-mode/', 'See who says what', '누가 말했는지 보기'),
        page('/guides/my-words/', 'Teach Sokgi your words', '내 단어 알려 주기'),
        page('/guides/transcribe-audio-files/', 'Transcribe a file', '오디오 파일 받아쓰기'),
        page('/guides/models-and-gguf/', 'Choose a model', '음성 인식 모델 선택'),
        page('/explanation/clean-vs-verbatim/', 'Clean or verbatim?', '깔끔하게와 그대로 비교'),
        page('/guides/audio-formats/', 'Recording formats and storage', '녹음 형식과 저장 공간'),
        page('/reference/keyboard-shortcuts/', 'Keyboard shortcuts', '키보드 단축키'),
      ],
    },
    {
      text: ko ? '개발 가이드' : 'Engineering',
      items: [
        page('/engineering/', 'Run Sokgi from source', '소스 코드로 실행하기'),
        page('/explanation/architecture/', 'Transcription pipeline', '음성 인식 처리 과정'),
        page('/reference/methods-and-events/', 'Methods and events', '메서드와 이벤트'),
        page('/reference/data-storage/', 'Storage and SQLite schema', '데이터 저장 위치와 SQLite 스키마'),
      ],
    },
  ];
}
