import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import { aiApi, apiErrorMessage } from '../../api/endpoints';
import { useAIConfig } from '../../hooks/useAIConfig';
import { useConversationChat } from '../../hooks/useConversationChat';
import ChatThread from '../../components/ai/ChatThread';
import ChatComposer from '../../components/ai/ChatComposer';
import TrackerProposalCard from '../../components/ai/TrackerProposalCard';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import LoadingSpinner from '../../components/shared/LoadingSpinner';
import { toast } from '../../components/ui/Toaster';

const SUBTITLE = {
  discovery: 'Tell the assistant what you want to achieve',
  gathering_context: 'Answer a few questions so the plan fits your routine',
  awaiting_confirmation: 'Review your tracker',
  creating_tracker: 'Creating your tracker…',
  tracker_created: 'Your tracker is ready',
  abandoned: 'This draft was closed',
};

const PLACEHOLDER = {
  discovery: 'e.g. I want to lose weight, or read 20 books this year',
  gathering_context: 'Type your answer…',
  awaiting_confirmation: 'Tell me what to change…',
};

export default function AICreateTrackerPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const conversationId = Number(searchParams.get('c')) || null;
  const { enabled, isLoading: configLoading } = useAIConfig();
  const [initError, setInitError] = useState(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const initRef = useRef(false);
  const composerRef = useRef(null);
  const conversationKey = ['ai-creation', conversationId];

  // Resume the latest open draft, or start a new one.
  useEffect(() => {
    if (!enabled || conversationId || initRef.current) return;
    initRef.current = true;
    (async () => {
      try {
        const open = await aiApi.listCreationConversations('open');
        const target = open[0] ?? await aiApi.startCreationConversation();
        setSearchParams({ c: String(target.id) }, { replace: true });
      } catch (error) {
        setInitError(apiErrorMessage(error, 'Could not start the assistant.'));
      }
    })();
  }, [enabled, conversationId, setSearchParams]);

  const { data: conversation, isError, error } = useQuery({
    queryKey: conversationKey,
    queryFn: () => aiApi.getCreationConversation(conversationId),
    enabled: Boolean(conversationId),
    retry: false,
  });

  const chat = useConversationChat(conversationKey);

  const restartMutation = useMutation({
    mutationFn: async () => {
      if (conversationId) await aiApi.abandonCreationConversation(conversationId);
      return aiApi.startCreationConversation();
    },
    onSuccess: (fresh) => {
      qc.setQueryData(['ai-creation', fresh.id], fresh);
      chat.discard();
      setSearchParams({ c: String(fresh.id) }, { replace: true });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not start over')),
  });

  const saveMutation = useMutation({
    mutationFn: (payload) => aiApi.updateProposal(conversationId, payload),
    onSuccess: (updated) => {
      qc.setQueryData(conversationKey, updated);
      toast.success('Changes saved');
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not save your changes')),
  });

  const confirmMutation = useMutation({
    mutationFn: (version) => aiApi.confirmProposal(conversationId, version),
    onSuccess: ({ tracker_id, conversation: updated }) => {
      qc.setQueryData(conversationKey, updated);
      qc.invalidateQueries({ queryKey: ['trackers'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Tracker created!');
      navigate(`/trackers/${tracker_id}`);
    },
    onError: (err) => {
      qc.invalidateQueries({ queryKey: conversationKey });
      toast.error(apiErrorMessage(err, 'Could not create the tracker'));
    },
  });

  const header = (
    <div className="flex items-center gap-3 mb-5">
      <button onClick={() => navigate('/trackers/new')} className="btn-ghost p-2" aria-label="Back">
        <ChevronLeft className="w-4 h-4" />
      </button>
      <div className="flex-1 min-w-0">
        <h1 className="page-title flex items-center gap-2"><Sparkles className="w-5 h-5" /> Create with AI</h1>
        <p className="text-xs text-zinc-400 mt-0.5">{SUBTITLE[conversation?.status] ?? 'Starting the assistant…'}</p>
      </div>
      {conversation?.messages.some(m => m.role === 'user') && conversation.status !== 'tracker_created' && (
        <button onClick={() => setConfirmRestart(true)} className="btn-ghost text-xs">
          <RotateCcw className="w-3.5 h-3.5" /> Start over
        </button>
      )}
    </div>
  );

  if (!configLoading && !enabled) {
    return (
      <div className="max-w-2xl mx-auto">
        {header}
        <div className="card p-6 text-sm text-[#555555]">
          AI isn't set up on this server yet.{' '}
          <Link to="/trackers/new/manual" className="font-medium text-[#111111] underline">Create a tracker manually</Link> instead.
        </div>
      </div>
    );
  }

  if (initError || isError) {
    return (
      <div className="max-w-2xl mx-auto">
        {header}
        <div className="card p-6 text-sm space-y-3">
          <p className="text-red-600">{initError ?? apiErrorMessage(error, 'This conversation could not be loaded.')}</p>
          <button onClick={() => restartMutation.mutate()} disabled={restartMutation.isPending} className="btn-primary">
            Start a new conversation
          </button>
        </div>
      </div>
    );
  }

  if (!conversation) return <div className="max-w-2xl mx-auto">{header}<LoadingSpinner /></div>;

  const status = conversation.status;
  const proposal = conversation.current_proposal;
  const canChat = ['discovery', 'gathering_context', 'awaiting_confirmation'].includes(status);
  const busy = chat.isSending || confirmMutation.isPending;
  const send = (content) => chat.run(() => aiApi.sendCreationMessage(conversationId, content), content);
  const generate = () => chat.run(() => aiApi.generateProposal(conversationId), 'Draft my tracker now');

  return (
    <div className="max-w-2xl mx-auto">
      {header}

      <div className="card flex flex-col" style={{ height: 'min(72vh, 760px)' }}>
        <ChatThread
          className="flex-1"
          messages={conversation.messages}
          pending={chat.pending}
          failed={chat.failed}
          onRetry={chat.retry}
          onDiscard={chat.discard}
          thinkingLabel={status === 'awaiting_confirmation' ? 'Updating your plan…' : 'Thinking…'}
          footer={
            <>
              {proposal && ['awaiting_confirmation', 'creating_tracker'].includes(status) && !chat.pending && (
                <TrackerProposalCard
                  proposal={proposal}
                  disabled={busy}
                  isCreating={confirmMutation.isPending || status === 'creating_tracker'}
                  isSaving={saveMutation.isPending}
                  onCreate={() => confirmMutation.mutate(proposal.version)}
                  onSave={(payload) => saveMutation.mutateAsync(payload).then(() => true, () => false)}
                  onAskChange={() => composerRef.current?.focus()}
                  onStartOver={() => setConfirmRestart(true)}
                />
              )}
              {status === 'tracker_created' && conversation.tracker_id && (
                <div className="ml-8">
                  <Link to={`/trackers/${conversation.tracker_id}`} className="btn-primary">Open tracker</Link>
                </div>
              )}
            </>
          }
        />

        {canChat && (
          <div className="border-t border-zinc-100 p-3 space-y-2">
            {status === 'gathering_context' && !chat.isSending && (
              <button onClick={generate} className="btn-ghost text-xs px-2 py-1">
                <Wand2 className="w-3.5 h-3.5" /> Draft my tracker now
              </button>
            )}
            <ChatComposer
              ref={composerRef}
              onSend={send}
              disabled={busy}
              placeholder={PLACEHOLDER[status]}
            />
          </div>
        )}
        {status === 'abandoned' && (
          <div className="border-t border-zinc-100 p-4">
            <button onClick={() => restartMutation.mutate()} className="btn-primary">Start a new conversation</button>
          </div>
        )}
      </div>

      <p className="text-[11px] text-zinc-400 mt-3">
        The assistant helps plan habits. For medical or dietary conditions, check with a qualified professional.
      </p>

      <ConfirmDialog
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        onConfirm={() => { setConfirmRestart(false); restartMutation.mutate(); }}
        title="Start over?"
        description="This closes the current draft and starts a new conversation."
        confirmLabel="Start over"
        variant="warning"
      />
    </div>
  );
}
