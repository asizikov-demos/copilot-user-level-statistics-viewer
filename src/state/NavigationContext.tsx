"use client";

import React, { createContext, useContext, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  ViewMode,
  VIEW_MODES,
  SelectedUser,
  NavigationState,
  NavigationActions,
  NavigateToOptions,
} from '../types/navigation';
import { ReportHistory, createMemoryHost } from './navigation/reportHistory';
import { formatPageTitle } from './navigation/routes';
import { usePageNavigationEffects } from './navigation/usePageNavigationEffects';

interface NavigationContextValue extends NavigationState, NavigationActions {}

const NavigationContext = createContext<NavigationContextValue | undefined>(undefined);
const ReportHistoryContext = createContext<ReportHistory | null>(null);
const EntryContext = createContext<{ id: number; key: object | undefined } | null>(null);

function createBrowserHistory(): ReportHistory {
  return new ReportHistory(typeof window === 'undefined' ? createMemoryHost() : window);
}

export const NavigationProvider: React.FC<{ children: React.ReactNode; history?: ReportHistory }> = ({
  children,
  history: providedHistory,
}) => {
  const [history] = useState(() => providedHistory ?? createBrowserHistory());
  useEffect(() => history.start(), [history]);
  const snapshot = useSyncExternalStore(history.subscribe, history.getSnapshot, history.getSnapshot);
  const { report: reportId, route } = snapshot;
  const entry = useMemo(() => ({ id: snapshot.entry, key: history.entryKey(snapshot.entry) }), [history, snapshot.entry]);
  const currentView = route.view;
  const selectedUser = currentView === VIEW_MODES.USER_DETAILS ? history.resolveUser(route.detail) : null;

  useEffect(() => {
    document.title = formatPageTitle(reportId === null ? null : route);
  }, [reportId, route]);

  const navigateTo = useCallback((view: ViewMode, { replace = false }: NavigateToOptions = {}) => {
    const target = view === VIEW_MODES.USER_DETAILS ? VIEW_MODES.USERS : view;
    history.navigate({ view: target, detail: null }, { replace });
  }, [history]);

  const selectUser = useCallback((user: SelectedUser) => {
    const parent = history.getSnapshot().route.view === VIEW_MODES.USERS;
    history.navigate({ view: VIEW_MODES.USER_DETAILS, detail: history.userToken(user) }, { parent });
  }, [history]);

  const backToUsers = useCallback(() => {
    history.closeUserDetails();
  }, [history]);

  const openReport = useCallback((id: number) => {
    history.openReport(id);
  }, [history]);

  const forgetReport = useCallback(() => history.forgetReport(), [history]);

  const resetNavigation = useCallback(() => {
    history.closeReport();
  }, [history]);

  const value = useMemo<NavigationContextValue>(
    () => ({
      reportId,
      currentView,
      selectedUser,
      navigateTo,
      selectUser,
      backToUsers,
      openReport,
      forgetReport,
      resetNavigation,
    }),
    [reportId, currentView, selectedUser, navigateTo, selectUser, backToUsers, openReport, forgetReport, resetNavigation]
  );

  return (
    <ReportHistoryContext.Provider value={history}>
      <EntryContext.Provider value={entry}>
        <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>
      </EntryContext.Provider>
    </ReportHistoryContext.Provider>
  );
};

export function useNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error('useNavigation must be used within a NavigationProvider');
  }
  return ctx;
}

export function useNavigationEntry() {
  return useContext(EntryContext);
}

export function useReportPage() {
  const history = useContext(ReportHistoryContext);
  if (!history) throw new Error('useReportPage must be used within a NavigationProvider');
  return usePageNavigationEffects(history);
}
