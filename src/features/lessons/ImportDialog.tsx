import { useState } from 'react';
import { useAppStore } from '../../state/AppStore';
import { Icon } from '../../components/icons';
import { Modal } from '../../components/Modal';

type ImportDialogProps = {
  file: File;
  onClose: () => void;
};

export function ImportDialog({ file, onClose }: ImportDialogProps) {
  const { importFile } = useAppStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleImport = async (replace: boolean) => {
    setBusy(true);
    setError('');
    try {
      await importFile(file, replace);
      onClose();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'JSON 파일을 가져오지 못했습니다.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="JSON 가져오기"
      eyebrow={file.name}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn btn-danger-ghost"
            disabled={busy}
            onClick={() => handleImport(true)}
          >
            전체 교체
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => handleImport(false)}
          >
            <Icon name="upload" size={18} />
            {busy ? '가져오는 중…' : '추가하기'}
          </button>
        </>
      }
    >
      <div className="import-summary">
        <span className="import-icon">
          <Icon name="upload" size={24} />
        </span>
        <div>
          <strong>{file.name}</strong>
          <p>
            <b>추가하기</b>는 지금 자료를 그대로 두고 새 세트를 더합니다.
            <br />
            <b>전체 교체</b>는 이 브라우저의 기존 자료를 모두 지우고 파일 내용으로
            바꿉니다.
          </p>
        </div>
      </div>
      {error ? (
        <p className="inline-message inline-message-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
