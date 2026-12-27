import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { aiApi, apiErrorMessage } from '../../api/endpoints';
import { useConversationChat } from '../../hooks/useConversationChat';
import { toast } from '../ui/Toaster';
import LoadingSpinner from '../shared/LoadingSpinner';
import ChatThread, { AssistantAvatar } from './ChatThread';
import ChatComposer from './ChatComposer';
import TrackerChangeCard from './TrackerChangeCard';

const SUGGESTED_QUESTIONS = [
  'How am I doing?',
  'Which weekday do I struggle on?',
  'Note for today: felt great',
  'What changed recently?',
  'Why am I falling behind?',
  'Analyze my progress',
  'Help me get back on track',
];

export default function TrackerAssistantPanel({ trackerId, trackerName, open, onClose, initialConversationId = null }) {
  const qc = useQueryClient();
  const [conversationId, setConversationId] = useState(initialConversationId);

  useEffect(() => {
    if (open && initialConversationId) setConversationId(initialConversationId);
  }, [open, initialConversationId]);
  const startedRef = useRef(false);
  const composerRef = useRef(null);
  const conversationKey = ['ai-tracker-conversation', trackerId, conversationId];

  const { data: conversations, isError: listFailed } = useQuery({
    queryKey: ['ai-tracker-conversations', trackerId],
    queryFn: () => aiApi.listTrackerConversations(trackerId),
    enabled: open,
  });

  const startMutation = useMutation({
    mutationFn: () => aiApi.startTrackerConversation(trackerId),
    onSuccess: (conversation) => {
      qc.setQueryData(['ai-tracker-conversation', trackerId, conversation.id], conversation);
      qc.invalidateQueries({ queryKey: ['ai-tracker-conversations', trackerId] });
      setConversationId(conversation.id);
    },
    onError: (error) => toast.error(apiErrorMessage(error, 'Could not start a conversation')),
  });

  // Reopen the latest conversation for this tracker, or start one the first time.
  useEffect(() => {
    if (!open || conversationId || !conversations) return;
    if (conversations.length) {
      setConversationId(conversations[0].id);
    } else if (!startedRef.current) {
      startedRef.current = true;
      startMutation.mutate();
    }
  }, [open, conversations, conversationId, startMutation]);

  const { data: conversation, isLoading } = useQuery({
    queryKey: conversationKey,
    queryFn: () => aiApi.getTrackerConversation(trackerId, conversationId),
    enabled: open && Boolean(conversationId),
  });

  const chat = useConversationChat(conversationKey);

  const proposalMutation = useMutation({
    mutationFn: ({ proposalId, action }) => action === 'apply'
      ? aiApi.applyTrackerProposal(trackerId, conversationId, proposalId)
      : aiApi.dismissTrackerProposal(trackerId, conversationId, proposalId),
    onSuccess: (updated, { action }) => {
      qc.setQueryData(conversationKey, updated);
      if (action === 'apply') {
        qc.invalidateQueries({ queryKey: ['tracker', trackerId] });
        qc.invalidateQueries({ queryKey: ['trackers'] });
        qc.invalidateQueries({ queryKey: ['dashboard'] });
        toast.success('Tracker updated');
      }
    },
    onError: (error) => toast.error(apiErrorMessage(error, 'Could not update the tracker')),
  });

  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // The assistant can write today's day note, so refresh the tracker after each reply.
  const send = async (content) => {
    const updated = await chat.run(() => aiApi.sendTrackerMessage(trackerId, conversationId, content), content);
    if (updated) qc.invalidateQueries({ queryKey: ['tracker', trackerId] });
  };
  const proposalsById = new Map((conversation?.proposals ?? []).map(p => [p.id, p]));
  const hasUserMessages = conversation?.messages.some(m => m.role === 'user');
  const ready = Boolean(conversation) && !chat.isSending;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 bg-black/20 z-40 lg:hidden"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-label="Tracker assistant"
            className="fixed right-0 top-0 h-full w-full sm:w-[420px] z-50 bg-[#F7F7F7] border-l border-black/10 flex flex-col"
            style={{ boxShadow: '-4px 0 0 0 rgba(0,0,0,0.06)' }}
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
          >
            <header className="flex items-center gap-2.5 px-4 py-3 bg-white border-b border-zinc-100">
              <AssistantAvatar />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[#111111] leading-tight" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                  Tracker assistant
                </p>
                <p className="text-[11px] text-zinc-400 truncate">{trackerName}</p>
              </div>
              {hasUserMessages && (
                <button
                  onClick={() => startMutation.mutate()}
                  disabled={startMutation.isPending || chat.isSending}
                  className="btn-ghost px-2 py-1 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" /> New chat
                </button>
              )}
              <button onClick={onClose} className="btn-ghost p-1.5" aria-label="Close assistant">
                <X className="w-4 h-4" />
              </button>
            </header>

            {listFailed || startMutation.isError ? (
              <p className="p-6 text-sm text-red-600">
                {apiErrorMessage(startMutation.error, "Couldn't load the assistant. Close the panel and try again.")}
              </p>
            ) : !conversation || isLoading ? (
              <LoadingSpinner />
            ) : (
              <>
                <ChatThread
                  className="flex-1"
                  messages={conversation.messages}
                  pending={chat.pending}
                  failed={chat.failed}
                  onRetry={chat.retry}
                  onDiscard={chat.discard}
                  thinkingLabel="Looking at your tracker…"
                  renderAttachment={(message) => {
                    const proposal = message.proposal_id && proposalsById.get(message.proposal_id);
                    return proposal ? (
                      <TrackerChangeCard
                        proposal={proposal}
                        isBusy={proposalMutation.isPending}
                        onApply={() => proposalMutation.mutate({ proposalId: proposal.id, action: 'apply' })}
                        onDismiss={() => proposalMutation.mutate({ proposalId: proposal.id, action: 'dismiss' })}
                      />
                    ) : null;
                  }}
                  footer={!hasUserMessages && !chat.pending ? (
                    <div className="flex flex-wrap gap-1.5 pl-8">
                      {SUGGESTED_QUESTIONS.map(question => (
                        <button
                          key={question}
                          onClick={() => send(question)}
                          disabled={!ready}
                          className="text-xs px-2.5 py-1.5 bg-white border border-black/10 hover:border-black text-[#333333] transition-colors"
                          style={{ borderRadius: '4px' }}
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  ) : null}
                />
                <div className="p-3 bg-white border-t border-zinc-100">
                  <ChatComposer
                    ref={composerRef}
                    onSend={send}
                    disabled={!ready}
                    placeholder="Ask about this tracker…"
                  />
                  <p className="text-[10px] text-zinc-400 mt-1.5">
                    Answers are based on this tracker's data. Suggestions aren't medical advice.
                  </p>
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
