import { useEffect, useState, type ReactNode } from 'react';
import { CloseOutlined, FullscreenExitOutlined, FullscreenOutlined } from '@ant-design/icons';
import { Button, Modal } from 'antd';
import './document-preview.css';

export function DocumentPreviewModal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    if (!open) setMaximized(false);
  }, [open]);

  return (
    <Modal
      open={open}
      closable={false}
      wrapClassName={`document-preview-modal${maximized ? ' is-maximized' : ''}`}
      width={maximized ? 'calc(100vw - 16px)' : 1100}
      style={{ top: maximized ? 8 : 24 }}
      styles={{
        container: {
          display: 'flex',
          height: maximized ? 'calc(100dvh - 16px)' : '84dvh',
          maxHeight: maximized ? undefined : 960,
          flexDirection: 'column',
          overflow: 'hidden',
        },
        header: { flex: '0 0 auto' },
        body: {
          display: 'flex',
          minHeight: 0,
          flex: 1,
          flexDirection: 'column',
          overflow: 'hidden',
        },
      }}
      footer={null}
      onCancel={onClose}
      title={
        <div className="document-preview-title">
          <span>{title}</span>
          <div className="document-preview-actions">
            <Button
              type="text"
              aria-label={maximized ? 'Restore preview size' : 'Maximize preview'}
              title={maximized ? 'Restore preview size' : 'Maximize preview'}
              icon={maximized ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
              onClick={() => setMaximized((current) => !current)}
            />
            <Button
              type="text"
              aria-label="Close"
              title="Close"
              icon={<CloseOutlined />}
              onClick={onClose}
            />
          </div>
        </div>
      }
    >
      {children}
    </Modal>
  );
}
