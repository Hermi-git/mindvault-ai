import { useQuery } from '@tanstack/react-query';
import { usableModel } from '@/lib/models';
import { modelApi } from '@/services/api';
import { useUiStore } from '@/stores/uiStore';

export const modelsQuery = {
  queryKey: ['models'],
  queryFn: modelApi.list,
  staleTime: 5 * 60_000,
};

/** The models this person can ask, and the one the next question goes to. */
export function useModels() {
  const chosen = useUiStore((state) => state.model);
  const models = useQuery(modelsQuery);
  return { ...models, model: usableModel(models.data?.providers, chosen) };
}
