import { useQuery } from '@tanstack/react-query';
import { aiApi } from '../api/endpoints';

// Whether the backend has an AI provider configured. AI entry points hide or disable themselves when it doesn't.
export function useAIConfig() {
  const { data, isLoading } = useQuery({
    queryKey: ['ai-config'],
    queryFn: aiApi.config,
    staleTime: 5 * 60_000,
  });
  return { enabled: Boolean(data?.enabled), isLoading };
}
