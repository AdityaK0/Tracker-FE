import { forwardRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { cn } from '../../utils/cn';

const MAX_CHARS = 2000;

// Enter sends, Shift+Enter adds a new line.
const ChatComposer = forwardRef(function ChatComposer({ onSend, disabled, placeholder = 'Type a message…', className }, ref) {
  const [text, setText] = useState('');
  const trimmed = text.trim();
  const canSend = !disabled && trimmed.length > 0 && trimmed.length <= MAX_CHARS;

  const submit = () => {
    if (!canSend) return;
    onSend(trimmed);
    setText('');
  };

  return (
    <div className={cn('flex items-end gap-2', className)}>
      <div className="flex-1">
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          rows={2}
          maxLength={MAX_CHARS}
          placeholder={placeholder}
          aria-label="Message"
          className="input-base resize-none leading-snug"
        />
        {text.length > MAX_CHARS - 200 && (
          <p className="text-[10px] text-zinc-400 mt-1 text-right">{text.length}/{MAX_CHARS}</p>
        )}
      </div>
      <button
        type="button"
        onClick={submit}
        disabled={!canSend}
        className="btn-primary h-10 w-10 p-0 flex-shrink-0"
        aria-label="Send message"
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    </div>
  );
});

export default ChatComposer;
