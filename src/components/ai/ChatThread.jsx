import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, RotateCcw, Sparkles, X } from 'lucide-react';
import { cn } from '../../utils/cn';
import MessageContent from './MessageContent';

export function AssistantAvatar({ size = 'md' }) {
  return (
    <div
      className={cn('bg-[#111111] flex items-center justify-center flex-shrink-0', size === 'sm' ? 'w-5 h-5' : 'w-6 h-6')}
      style={{ borderRadius: '4px' }}
    >
      <Sparkles className={cn('text-white', size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5')} />
    </div>
  );
}

function Bubble({ role, children, muted }) {
  if (role === 'user') {
    return (
      <div className="flex justify-end">
        <div
          className={cn(
            'max-w-[85%] px-3 py-2 text-sm whitespace-pre-wrap break-words',
            muted ? 'bg-zinc-200 text-zinc-600' : 'bg-[#111111] text-white',
          )}
          style={{ borderRadius: '6px' }}
        >
          {children}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <AssistantAvatar />
      <div
        className="max-w-[85%] bg-white border border-black/10 px-3 py-2 text-[#333333] break-words"
        style={{ borderRadius: '6px' }}
      >
        {children}
      </div>
    </div>
  );
}

function Thinking({ label }) {
  return (
    <div className="flex items-center gap-2" role="status" aria-live="polite">
      <AssistantAvatar />
      <div className="flex items-center gap-2 bg-white border border-black/10 px-3 py-2" style={{ borderRadius: '6px' }}>
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map(i => (
            <motion.span
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-zinc-400"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </span>
        <span className="text-xs text-zinc-500">{label}</span>
      </div>
    </div>
  );
}

/**
 * Message list for an AI conversation.
 * `renderAttachment(message)` can add a card (e.g. a proposal) under a message;
 * `footer` renders after the last message.
 */
export default function ChatThread({
  messages, pending, failed, onRetry, onDiscard, thinkingLabel = 'Thinking…',
  renderAttachment, footer, className,
}) {
  const scrollRef = useRef(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages?.length, pending, failed, footer]);

  return (
    <div ref={scrollRef} className={cn('overflow-y-auto space-y-3 p-4', className)} aria-live="polite">
      {messages.map(message => (
        <div key={message.id} className="space-y-2">
          <Bubble role={message.role}>
            {message.role === 'assistant' ? <MessageContent text={message.content} /> : message.content}
          </Bubble>
          {renderAttachment?.(message)}
        </div>
      ))}

      {pending !== null && pending !== undefined && (
        <>
          <Bubble role="user">{pending}</Bubble>
          <Thinking label={thinkingLabel} />
        </>
      )}

      {failed && (
        <div className="space-y-1.5">
          <Bubble role="user" muted>{failed.content}</Bubble>
          <div className="flex items-center justify-end gap-2 text-xs" role="alert">
            <AlertCircle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
            <span className="text-red-600">{failed.message}</span>
            <button onClick={onRetry} className="flex items-center gap-1 font-semibold text-[#111111] hover:underline">
              <RotateCcw className="w-3 h-3" /> Retry
            </button>
            <button onClick={onDiscard} className="text-zinc-400 hover:text-[#111111]" aria-label="Dismiss error">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {footer}
    </div>
  );
}
