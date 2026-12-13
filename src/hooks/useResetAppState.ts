'use client';

import { useCallback } from 'react';
import { useMetrics } from '../components/MetricsContext';
import { useNavigation } from '../state/NavigationContext';

export function useResetAppState() {
  const { resetMetrics } = useMetrics();
  const { resetNavigation } = useNavigation();

  return useCallback(() => {
    resetMetrics();
    resetNavigation();
  }, [resetMetrics, resetNavigation]);
}
