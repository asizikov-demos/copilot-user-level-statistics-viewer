'use client';

import React from 'react';
import { Banner } from '@primer/react';
import { VIEW_MODES } from '../../types/navigation';
import { useNavigation } from '../../state/NavigationContext';
import { useMetrics } from '../MetricsContext';
import { useFileUpload } from '../../hooks/useFileUpload';
import { useResetAppState } from '../../hooks/useResetAppState';
import { useIsReportShown } from '../../hooks/useIsReportShown';
import { FileUploadArea } from '../features/file-upload';
import { UserDetailsRoute } from '../features/user-details';
import { StandardRouteOutlet } from './routes';
import { useSectionPrefetch } from './routes/sectionPrefetch';
import ViewErrorBoundary from './ViewErrorBoundary';
import ReportPageReady from '../ui/ReportPageReady';

const ViewRouter: React.FC = () => {
  const { status, enterpriseName, aggregatedMetrics, isLoading, error, warning } = useMetrics();
  const { currentView, selectedUser, selectUser, navigateTo, backToUsers } = useNavigation();
  const { handleFileUpload, handleSampleLoad, uploadProgress } = useFileUpload();
  const resetAppState = useResetAppState();
  const isReportShown = useIsReportShown();
  useSectionPrefetch(isLoading, aggregatedMetrics !== null);
  const profileUnavailable = currentView === VIEW_MODES.USER_DETAILS && status === 'detailsLost';

  const handleUserClick = (userLogin: string, userId: number) => {
    selectUser({ login: userLogin, id: userId });
  };

  if (!aggregatedMetrics || !isReportShown) {
    return (
      <>
        <FileUploadArea
          onFileUpload={handleFileUpload}
          onSampleLoad={handleSampleLoad}
          isLoading={isLoading}
          error={error}
          uploadProgress={uploadProgress}
        />
        <ReportPageReady />
      </>
    );
  }

  return (
    <>
      {status === 'detailsLost' && (
        <div className="mb-4 print:hidden">
          <Banner
            variant="warning"
            title="User details are unavailable"
            description="The metrics worker stopped. Summary views still work. Upload your files or load the sample again to restore user details."
            primaryAction={<Banner.PrimaryAction onClick={resetAppState}>Return to upload</Banner.PrimaryAction>}
            secondaryAction={profileUnavailable
              ? <Banner.SecondaryAction onClick={backToUsers}>Back to Users</Banner.SecondaryAction>
              : undefined}
          />
          {profileUnavailable && <ReportPageReady />}
        </div>
      )}
      <ViewErrorBoundary
        resetKeys={[currentView, selectedUser?.id, selectedUser?.login, aggregatedMetrics, profileUnavailable]}
        onGoToOverview={() => navigateTo(VIEW_MODES.OVERVIEW)}
      >
        {status === 'ready' && <UserDetailsRoute />}
        {currentView !== VIEW_MODES.USER_DETAILS && (
          <StandardRouteOutlet
            view={currentView}
            aggregatedMetrics={aggregatedMetrics}
            enterpriseName={enterpriseName}
            dataWarning={warning}
            onUserSelect={handleUserClick}
          />
        )}
      </ViewErrorBoundary>
    </>
  );
};

export default React.memo(ViewRouter);
