import { useCallback, useMemo, useState } from 'react';
import { selectDayReportingQuality } from '../../../../read-models/userDetails';
import type { UserDetailedMetrics } from '../../../../types/aggregatedMetrics';
import type { UserDayData } from '../../../../types/metrics';
import { generateDateRange } from '../../../../utils/formatters';

function closedDialog(userId: number) {
  return { userId, isOpen: false, selectedDate: '', selectedMetrics: undefined };
}

export function useUserDayDialog(userId: number, userDetails: UserDetailedMetrics) {
  const { days, reportStartDay, reportEndDay } = userDetails;
  const [dialog, setDialog] = useState<{
    userId: number;
    isOpen: boolean;
    selectedDate: string;
    selectedMetrics?: UserDayData;
  }>(() => closedDialog(userId));
  if (dialog.userId !== userId) setDialog(closedDialog(userId));

  const reportDates = useMemo(() => generateDateRange(reportStartDay, reportEndDay), [reportStartDay, reportEndDay]);
  const dayMetrics = useMemo(() => new Map(days.map(day => [day.day, day])), [days]);
  const selectedIndex = dialog.isOpen ? reportDates.indexOf(dialog.selectedDate) : -1;

  const onNavigateDay = useCallback((direction: -1 | 1) => {
    setDialog(prev => {
      if (!prev.isOpen) return prev;
      const index = reportDates.indexOf(prev.selectedDate);
      if (index === -1) return prev;
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= reportDates.length) return prev;
      const selectedDate = reportDates[nextIndex];
      return { ...prev, selectedDate, selectedMetrics: dayMetrics.get(selectedDate) };
    });
  }, [reportDates, dayMetrics]);

  return {
    onDayClick: (selectedDate: string, selectedMetrics?: UserDayData) => {
      setDialog({ userId, isOpen: true, selectedDate, selectedMetrics });
    },
    modalProps: {
      isOpen: dialog.isOpen,
      onClose: () => setDialog(closedDialog(userId)),
      date: dialog.selectedDate,
      dayMetrics: dialog.selectedMetrics,
      reportingQuality: selectDayReportingQuality(userDetails, dialog.selectedDate),
      onNavigateDay,
      canNavigatePrevDay: selectedIndex > 0,
      canNavigateNextDay: selectedIndex >= 0 && selectedIndex < reportDates.length - 1,
    },
  };
}
