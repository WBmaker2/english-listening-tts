import { Modal } from '../../components/Modal';

const SHORTCUTS = [
  { keys: ['Space'], label: '재생 / 일시정지' },
  { keys: ['←', '→'], label: '이전 / 다음 문장' },
  { keys: ['R'], label: '현재 문장 다시' },
  { keys: ['A'], label: '전체 재생 / 정지' },
  { keys: ['H'], label: '텍스트 가리기 / 보이기' },
  { keys: ['F'], label: '전체 화면' },
  { keys: ['?'], label: '이 도움말 열기 / 닫기' },
  { keys: ['Ctrl', 'Z'], label: '마지막 삭제 되돌리기 (Mac은 Cmd+Z)' },
  { keys: ['Esc'], label: '전체 화면·창 닫기' },
];

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="도움말"
      eyebrow="Help"
      size="md"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          확인
        </button>
      }
    >
      <div className="help-content">
        <section className="help-section">
          <h3>수업 중 단축키</h3>
          <p className="help-note">
            입력창에 커서가 있을 때는 단축키가 동작하지 않습니다.
          </p>
          <dl className="help-shortcuts">
            {SHORTCUTS.map((shortcut) => (
              <div className="help-shortcut" key={shortcut.label}>
                <dt>
                  {shortcut.keys.map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </dt>
                <dd>{shortcut.label}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="help-section">
          <h3>수업 팁</h3>
          <ul className="help-list">
            <li>
              <strong>문제 모드</strong>는 수업 모드에서 <em>텍스트 가리기</em>를 누른 뒤
              답안 시간을 고르면 됩니다. 평가 중에는 <em>시험 잠금</em>을 켜 두세요.
            </li>
            <li>
              <strong>실수로 삭제</strong>했다면 화면 아래 <em>실행 취소</em>를 누르거나
              입력창 밖에서 <kbd>Ctrl</kbd>+<kbd>Z</kbd>를 누르세요.
            </li>
            <li>
              수업 중 다른 세트로 옮길 때는 상단의 <em>다른 세트</em> 버튼을 사용하세요.
            </li>
            <li>
              프로젝터에서 문장이 작으면 화면 아래 <em>문장 크기</em>를{' '}
              <em>크게</em> 또는 <em>아주 크게</em>로 바꾸세요.
            </li>
          </ul>
        </section>

        <section className="help-section">
          <h3>수업 전 확인</h3>
          <ul className="help-list">
            <li>스피커 볼륨과 브라우저 음소거를 확인합니다.</li>
            <li>전체 재생으로 문장 순서와 간격을 한 번 미리 들어 봅니다.</li>
            <li>Gemini 음성을 쓴다면 설정의 연결 테스트와 남은 사용량을 확인합니다.</li>
          </ul>
        </section>
      </div>
    </Modal>
  );
}
