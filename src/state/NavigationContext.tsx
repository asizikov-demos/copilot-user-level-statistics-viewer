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

interface NavigationContextValue extends NavigationState, NavigationActions {}

const NavigationContext = createContext<NavigationContextValue | undefined>(undefined);

function scrollToPageTop(): void {
  window.requestAnimationFrame(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  });
}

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
  const currentView = route.view;
  const selectedUser = currentView === VIEW_MODES.USER_DETAILS ? history.resolveUser(route.detail) : null;

  useEffect(() => {
    document.title = formatPageTitle(reportId === null ? null : route);
  }, [reportId, route]);

  const navigateTo = useCallback((view: ViewMode, { replace = false }: NavigateToOptions = {}) => {
    const target = view === VIEW_MODES.USER_DETAILS ? VIEW_MODES.USERS : view;
    history.navigate({ view: target, detail: null }, { replace });
    scrollToPageTop();
  }, [history]);

  const selectUser = useCallback((user: SelectedUser) => {
    const parent = history.getSnapshot().route.view === VIEW_MODES.USERS;
    history.navigate({ view: VIEW_MODES.USER_DETAILS, detail: history.userToken(user) }, { parent });
    scrollToPageTop();
  }, [history]);

  const backToUsers = useCallback(() => {
    if (history.closeUserDetails() !== 'back') scrollToPageTop();
  }, [history]);

  const openReport = useCallback((id: number) => {
    history.openReport(id);
    scrollToPageTop();
  }, [history]);

  const forgetReport = useCallback(() => history.forgetReport(), [history]);

  const resetNavigation = useCallback(() => {
    history.closeReport();
    scrollToPageTop();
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
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  );
};

export function useNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error('useNavigation must be used within a NavigationProvider');
  }
  return ctx;
}
