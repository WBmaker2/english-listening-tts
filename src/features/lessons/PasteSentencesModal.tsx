import { useMemo, useRef, useState } from 'react';
import type { Lesson } from '../../types';
import { parseSentencePaste } from '../../lib/sentenceImport';
import { newSentence } from '../../lib/utils';
import { useAppStore } from '../../state/AppStore';
import { Icon } from '../../components/icons';
import { Modal } from '../../components/Modal';

type PasteSentencesModalProps = {
  lesson: Lesson;
  onClose: () => void;
};

export function PasteSentencesModal({ lesson, onClose }: PasteSentencesModalProps) {
  const { updateLesson, showToast } = useAppStore();
  const [text, setText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const isDialogue = lesson.settings.dialogueMode;
  const unitLabel = isDialogue ? '대사' : '문장';
  const unitObject = isDialogue ? '대사를' : '문장을';
  const parsed = useMemo(
    () => parseSentencePaste(text, lesson.sentences),
    [text, lesson.sentences],
  );

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const content = await file.text();
      setText((previous) => (previous.trim() ? `${previous}\n${content}` : content));
    } catch {
      showToast('파일을 읽지 못했습니다.', 'error');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleImport = () => {
    if (parsed.rows.length === 0) {
      showToast(`추가할 ${unitLabel}이 없습니다.`, 'error');
      return;
    }
    const newRows = parsed.rows.map((row) => ({ ...newSentence(row.text), ...row }));
    updateLesson(lesson.id, (current) => ({
      ...current,
      sentences: [...current.sentences, ...newRows],
    }));
    showToast(
      `${parsed.rows.length}개 ${unitObject} 추가했습니다.${
        parsed.duplicates > 0 ? ` 중복 ${parsed.duplicates}개는 제외했습니다.` : ''
      }`,
      'success',
    );
    onClose();
  };

  return (
    <Modal
      title={isDialogue ? '여러 대사 붙여넣기' : '여러 문장 붙여넣기'}
      eyebrow="Bulk input"
      size="lg"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={parsed.rows.length === 0}
            onClick={handleImport}
          >
            <Icon name="plus" size={18} />
            {parsed.rows.length}{unitLabel} 추가
          </button>
        </>
      }
    >
      <div className="paste-help">
        <p>
          <strong>한 줄에 한 {unitLabel}</strong>씩 붙여넣으세요. 탭으로 구분하면
          뜻·메모·발음 텍스트·간격·반복까지 한 번에 넣을 수 있습니다.
        </p>
        <code>
          I usually walk to school. {'\t'} 나는 보통 걸어서 학교에 간다. {'\t'} 메모 {'\t'} I
          usually walk to school. {'\t'} 5 {'\t'} 1
        </code>
        <p className="muted">
          CSV는 첫 줄에 <code>text,translation,note,speakText,gap,repeat</code> 헤더를
          넣으면 열 이름을 알아서 찾습니다. 문장에 쉼표가 있으면 헤더 없이 한 줄씩
          붙여넣는 것이 안전합니다.
        </p>
      </div>

      <label className="field">
        <span className="field-label">{unitLabel} 목록</span>
        <textarea
          className="input paste-textarea"
          rows={10}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={
            'I usually walk to school.\nHow long does it take to get there?\nIt takes about fifteen minutes.'
          }
        />
      </label>

      <div className="paste-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => fileRef.current?.click()}
        >
          <Icon name="upload" size={17} />
          CSV · TSV · TXT 파일
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          className="visually-hidden"
          onChange={(event) => handleFile(event.target.files?.[0])}
        />
        <span className="paste-count">
          추가 예정 <strong>{parsed.rows.length}</strong>{unitLabel}
          {parsed.duplicates > 0 ? ` · 중복 ${parsed.duplicates}개 제외` : ''}
        </span>
      </div>

      {parsed.errors.length > 0 ? (
        <div className="inline-message inline-message-error" role="alert">
          <div>
            {parsed.errors.slice(0, 4).map((error) => (
              <div key={error}>{error}</div>
            ))}
            {parsed.errors.length > 4 ? <div>외 {parsed.errors.length - 4}건</div> : null}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
