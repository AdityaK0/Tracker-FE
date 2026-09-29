import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage } from '../api/endpoints';

/**
 * Sends a chat turn and keeps the conversation query in sync.
 * The server returns the full conversation after every turn, so the cache is
 * replaced with it. While a request is in flight the user's text is shown as
 * `pending`; if it fails it moves to `failed` so the user can retry.
 */
export function useConversationChat(queryKey) {
  const qc = useQueryClient();
  const [pending, setPending] = useState(null);
  const [failed, setFailed] = useState(null);
  const lastRequest = useRef(null);

  const run = useCallback(async (request, displayText) => {
    lastRequest.current = { request, displayText };
    setFailed(null);
    setPending(displayText);
    try {
      const conversation = await request();
      qc.setQueryData(queryKey, conversation);
      return conversation;
    } catch (error) {
      setFailed({ content: displayText, message: apiErrorMessage(error, 'The assistant could not reply. Please try again.') });
      return null;
    } finally {
      setPending(null);
    }
  }, [qc, queryKey]);

  const retry = useCallback(() => {
    if (lastRequest.current) run(lastRequest.current.request, lastRequest.current.displayText);
  }, [run]);

  const discard = useCallback(() => setFailed(null), []);

  return { run, retry, discard, pending, failed, isSending: pending !== null };
}
