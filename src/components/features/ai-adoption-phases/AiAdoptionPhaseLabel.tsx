import { Label } from '@primer/react';
import type { AIAdoptionPhase } from '../../../types/metrics';
import { formatAiAdoptionPhase } from '../../../utils/formatters';

interface AiAdoptionPhaseLabelProps {
  phase?: AIAdoptionPhase;
}

export default function AiAdoptionPhaseLabel({ phase }: AiAdoptionPhaseLabelProps) {
  return <Label variant="done">{formatAiAdoptionPhase(phase)}</Label>;
}
