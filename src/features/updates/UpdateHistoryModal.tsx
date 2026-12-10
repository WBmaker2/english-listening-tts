import updatelogRaw from '../../../docs/UPDATELOG.md?raw';
import { formatDate } from '../../lib/utils';
import { parseUpdateLog } from '../../lib/updates';
import { useAppStore } from '../../state/AppStore';
import { Icon } from '../../components/icons';
import { Modal } from '../../components/Modal';
import type { ReactNode } from 'react';

const sections = parseUpdateLog(updatelogRaw);

function inlineMarkdown(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }
    return <span key={index}>{part}</span>;
  });
}

export function UpdateHistoryModal() {
  const { updatesOpen, setUpdatesOpen } = useAppStore();
  if (!updatesOpen) return null;

  return (
    <Modal
      title="업데이트 내역"
      eyebrow="Since the first day"
      size="md"
      onClose={() => setUpdatesOpen(false)}
      footer={
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setUpdatesOpen(false)}
        >
          확인
        </button>
      }
    >
      <p className="update-intro">
        처음 앱을 만든 날부터 지금까지의 기록입니다. 수업에 필요한 변화가 있을 때마다
        이곳에 남깁니다.
      </p>
      <div className="timeline">
        {sections.map((section) => (
          <section key={section.date} className="timeline-item">
            <div className="timeline-date">
              <span className="timeline-dot" aria-hidden="true" />
              <time dateTime={section.date}>{formatDate(section.date)}</time>
            </div>
            <ul className="timeline-list">
              {section.items.map((item, index) => (
                <li key={`${section.date}-${index}`}>
                  <Icon name="check" size={15} />
                  <span>{inlineMarkdown(item)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
