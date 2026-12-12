import { useState, useRef, useEffect } from 'react';
import './MessageInput.css';

function FileIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function MessageInput({ onSend }) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [fileError, setFileError] = useState('');
  const fileInputRef = useRef(null);
  const previewUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const clearFile = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setFile(null);
    setFilePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileSelect = (e) => {
    const selected = e.target.files?.[0];
    setFileError('');
    if (!selected) return;

    if (selected.size > MAX_FILE_SIZE) {
      setFileError('Файл больше 10 МБ');
      e.target.value = '';
      return;
    }

    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);

    setFile(selected);
    if (selected.type.startsWith('image/')) {
      const url = URL.createObjectURL(selected);
      previewUrlRef.current = url;
      setFilePreview(url);
    } else {
      setFilePreview(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = message.trim();
    if ((!trimmed && !file) || sending || !onSend) return;

    setSending(true);
    try {
      await onSend(trimmed, file);
      setMessage('');
      clearFile();
    } catch (err) {
      console.error('Send failed:', err);
    } finally {
      setSending(false);
    }
  };

  const canSend = (message.trim() || file) && !sending;

  return (
    <div className="message-input-wrap">
      {file && (
        <div className="attachment-preview">
          {filePreview ? (
            <img src={filePreview} alt="" className="attachment-thumb" />
          ) : (
            <span className="attachment-file-icon"><FileIcon /></span>
          )}
          <div className="attachment-info">
            <span className="attachment-name">{file.name}</span>
            <span className="attachment-size">{formatSize(file.size)}</span>
          </div>
          <button
            type="button"
            className="attachment-remove"
            aria-label="Удалить файл"
            onClick={clearFile}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      )}

      {fileError && <div className="attachment-error">{fileError}</div>}

      <form className="message-input" onSubmit={handleSubmit}>
        <input
          ref={fileInputRef}
          type="file"
          className="attach-input-hidden"
          onChange={handleFileSelect}
          disabled={sending}
        />
        <button
          type="button"
          className="icon-button"
          aria-label="Прикрепить файл"
          onClick={() => fileInputRef.current?.click()}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
          </svg>
        </button>

        <input
          type="text"
          placeholder="Сообщение"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="input-field"
          disabled={sending}
        />

      </form>
    </div>
  );
}

export default MessageInput;