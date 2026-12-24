'use client';

import {
  Component,
  Suspense,
  use,
  useEffect,
  useState,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { Banner, Spinner } from '@primer/react';
import ReportPageReady from './ReportPageReady';

export const SECTION_LOADING_DELAY_MS = 400;

export interface LazySection<P extends object> {
  (props: P): ReactNode;
  displayName?: string;
  /** Starts the download without rendering; failures are left for the next render to report. */
  preload: () => Promise<void>;
}

class SectionLoadError extends Error {
  constructor(label: string, cause: unknown) {
    super(`Could not load ${label}`, { cause });
    this.name = 'SectionLoadError';
  }
}

/**
 * Creates a component whose code is downloaded on first render or preload.
 * Unlike `React.lazy`, a failed download is not cached: "Try again" or the next
 * visit starts a new attempt. Render errors from the loaded section are passed
 * on to the surrounding error boundary.
 */
export function lazySection<P extends object>(
  label: string,
  load: () => Promise<ComponentType<P>>,
): LazySection<P> {
  let loaded: ComponentType<P> | null = null;
  let attempt: Promise<ComponentType<P>> | null = null;
  let failed = false;

  const start = () => {
    failed = false;
    attempt = load().then(
      (component) => {
        loaded = component;
        return component;
      },
      (error: unknown) => {
        failed = true;
        throw new SectionLoadError(label, error);
      },
    );
    return attempt;
  };
  // Render reuses a failed attempt so `use` reports it instead of retrying in a loop.
  const current = () => attempt ?? start();
  const retryIfFailed = () => {
    if (failed) attempt = null;
  };

  function LoadedSection(props: P) {
    const Section = loaded ?? use(current());
    return (
      <>
        <Section {...props} />
        <ReportPageReady />
      </>
    );
  }

  function Section(props: P) {
    useState(retryIfFailed);
    return (
      <SectionLoadBoundary label={label} onRetry={retryIfFailed}>
        <Suspense fallback={<SectionLoading label={label} />}>
          <LoadedSection {...props} />
        </Suspense>
      </SectionLoadBoundary>
    );
  }

  Section.displayName = `LazySection(${label})`;
  Section.preload = () => {
    if (loaded) return Promise.resolve();
    return (attempt && !failed ? attempt : start()).then(() => undefined, () => undefined);
  };

  return Section;
}

function SectionLoading({ label }: { label: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), SECTION_LOADING_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div role="status" aria-live="polite" className="flex h-64 items-center justify-center">
      {visible && (
        <div className="flex flex-col items-center gap-4 text-center">
          <Spinner size="medium" srText={null} />
          <p className="text-muted">Loading {label}…</p>
        </div>
      )}
    </div>
  );
}

interface SectionLoadBoundaryProps {
  label: string;
  onRetry: () => void;
  children: ReactNode;
}

class SectionLoadBoundary extends Component<SectionLoadBoundaryProps, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    if (error instanceof SectionLoadError) {
      console.error(error.message, error.cause, info.componentStack);
    }
  }

  render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (!(error instanceof SectionLoadError)) throw error;

    return (
      <div className="mx-auto max-w-xl py-16">
        <Banner
          variant="critical"
          title={`Could not load ${this.props.label}`}
          description="Check your connection and try again. Your metrics are still loaded."
          primaryAction={
            <Banner.PrimaryAction
              onClick={() => {
                this.props.onRetry();
                this.setState({ error: null });
              }}
            >
              Try again
            </Banner.PrimaryAction>
          }
        />
        <ReportPageReady />
      </div>
    );
  }
}
