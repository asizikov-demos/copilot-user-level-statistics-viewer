// @vitest-environment jsdom
import { StrictMode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  makeAggregatedMetrics,
  makeUserSummary,
} from '../../../../__tests__/factories/aggregatedMetrics';
import type {
  AggregatedMetrics,
  UserDetailedMetrics,
} from '../../../../types/aggregatedMetrics';
import type { UserDetailsViewModel } from '../../../../read-models/userDetails';
import {
  VIEW_MODES,
  type SelectedUser,
  type ViewMode,
} from '../../../../types/navigation';
import UserDetailsRoute from '../UserDetailsRoute';
import { makeUserDetails } from './helpers/userDetailsFixtures';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
}

const mocks = vi.hoisted(() => {
  const computeUserDetails = vi.fn<
    (userId: number) => Promise<UserDetailedMetrics | null>
  >();

  return {
    currentView: 'userDetails' as ViewMode,
    selectedUser: null as SelectedUser | null,
    aggregatedMetrics: null as AggregatedMetrics | null,
    navigateTo: vi.fn(),
    backToUsers: vi.fn(),
    computeUserDetails,
    workerOperations: {
      computeUserDetails,
      parseAndAggregate: vi.fn(),
      reset: vi.fn(),
    },
    deliverDetails: vi.fn<(details: UserDetailedMetrics) => void>(),
    userDetailsView: vi.fn<(model: UserDetailsViewModel) => void>(),
  };
});

vi.mock('../../../MetricsContext', () => ({
  useMetrics: () => ({
    aggregatedMetrics: mocks.aggregatedMetrics,
  }),
}));

vi.mock('../../../../state/NavigationContext', () => ({
  useNavigationEntry: () => null,
  useNavigation: () => ({
    currentView: mocks.currentView,
    selectedUser: mocks.selectedUser,
    navigateTo: mocks.navigateTo,
    backToUsers: mocks.backToUsers,
  }),
}));

vi.mock('../../../../state/MetricsWorkerContext', () => ({
  useMetricsWorker: () => mocks.workerOperations,
}));

vi.mock('../userDetailsRequest', async (importOriginal) => {
  const { runUserDetailsRequest } = await importOriginal<typeof import('../userDetailsRequest')>();
  return {
    runUserDetailsRequest: (options: Parameters<typeof runUserDetailsRequest>[0]) =>
      runUserDetailsRequest({
        ...options,
        onSuccess: (details) => {
          mocks.deliverDetails(details);
          options.onSuccess(details);
        },
      }),
  };
});

vi.mock('../UserDetailsView', () => ({
  default: ({ model }: { model: UserDetailsViewModel }) => {
    mocks.userDetailsView(model);
    return <div>{model.userLogin}</div>;
  },
}));

const details = makeUserDetails();

function makeDataset() {
  return makeAggregatedMetrics({
    users: {
      userSummaries: [
        makeUserSummary({ user_id: 1, user_login: 'testuser', total_user_initiated_interactions: 5 }),
        makeUserSummary({ user_id: 2, user_login: 'octocat', total_user_initiated_interactions: 9 }),
      ],
    },
  });
}

function deferred<T>(): Deferred<T> {
  let resolvePromise!: (value: T) => void;
  let rejectPromise!: (reason: Error) => void;
  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });

  return {
    promise,
    resolve: resolvePromise,
    reject: rejectPromise,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.currentView = VIEW_MODES.USER_DETAILS;
  mocks.selectedUser = { id: 1, login: 'testuser' };
  mocks.aggregatedMetrics = makeDataset();
});

afterEach(cleanup);

describe('UserDetailsRoute', () => {
  it('does not access population summaries while the route is inactive', () => {
    mocks.currentView = VIEW_MODES.USERS;
    const dataset = makeDataset();
    Object.defineProperty(dataset.users, 'userSummaries', {
      get: () => { throw new Error('Inactive population scan'); },
    });
    mocks.aggregatedMetrics = dataset;

    const { container } = render(<UserDetailsRoute />);

    expect(container.firstChild).toBeNull();
    expect(mocks.computeUserDetails).not.toHaveBeenCalled();
  });

  it('reuses the rank lookup during detail loading and unrelated rerenders', async () => {
    const request = deferred<UserDetailedMetrics | null>();
    mocks.computeUserDetails.mockReturnValueOnce(request.promise);
    const dataset = makeDataset();
    const summaries = dataset.users.userSummaries;
    const getSummaries = vi.fn(() => summaries);
    Object.defineProperty(dataset.users, 'userSummaries', { get: getSummaries });
    mocks.aggregatedMetrics = dataset;

    const { rerender } = render(<UserDetailsRoute />);
    const reads = getSummaries.mock.calls.length;
    await act(async () => { request.resolve(details); });
    rerender(<UserDetailsRoute />);

    expect(getSummaries).toHaveBeenCalledTimes(reads);
  });

  it.each([
    { name: 'selection', selectedUser: null },
    { name: 'user summary', selectedUser: { id: 99, login: 'ghost' } },
  ])('redirects a missing $name after render without starting a request', ({ selectedUser }) => {
    mocks.selectedUser = selectedUser;

    // Server rendering runs no effects, proving the redirect is not triggered during render.
    renderToStaticMarkup(<UserDetailsRoute />);
    expect(mocks.navigateTo).not.toHaveBeenCalled();

    const { container } = render(<UserDetailsRoute />);

    expect(container.firstChild).toBeNull();
    expect(mocks.navigateTo).toHaveBeenCalledWith(VIEW_MODES.USERS, { replace: true });
    expect(mocks.computeUserDetails).not.toHaveBeenCalled();
  });

  it('loads and delivers the selected user view model', async () => {
    const request = deferred<UserDetailedMetrics | null>();
    mocks.computeUserDetails.mockReturnValueOnce(request.promise);

    render(<UserDetailsRoute />);

    expect(mocks.computeUserDetails).toHaveBeenCalledWith(1);
    expect(screen.getByText('Loading user details...')).toBeTruthy();

    await act(async () => { request.resolve(details); });
    expect(await screen.findByText('testuser')).toBeTruthy();
    expect(mocks.deliverDetails).toHaveBeenCalledWith(details);

    expect(mocks.userDetailsView).toHaveBeenCalledWith({
      userDetails: details,
      userSummary: mocks.aggregatedMetrics?.users.userSummaries[0],
      interactionRank: { rank: 2, totalUsers: 2 },
      userLogin: 'testuser',
      userId: 1,
    });
  });

  it('renders recoverable errors and supports retry and back actions', async () => {
    const failedRequest = deferred<UserDetailedMetrics | null>();
    const retryRequest = deferred<UserDetailedMetrics | null>();
    mocks.computeUserDetails
      .mockReturnValueOnce(failedRequest.promise)
      .mockReturnValueOnce(retryRequest.promise);
    render(<UserDetailsRoute />);

    await act(async () => { failedRequest.reject(new Error('Worker unavailable')); });
    expect(screen.getByText('Failed to load user details')).toBeTruthy();
    expect(screen.getByText('Worker unavailable')).toBeTruthy();

    // Primer renders both responsive copies of each banner action in jsdom.
    fireEvent.click(screen.getAllByRole('button', { name: 'Back to Users' })[0]);
    expect(mocks.backToUsers).toHaveBeenCalledOnce();

    fireEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0]);
    expect(mocks.computeUserDetails).toHaveBeenCalledTimes(2);

    await act(async () => { retryRequest.resolve(details); });
    await screen.findByText('testuser');
    expect(mocks.userDetailsView).toHaveBeenCalledOnce();
  });

  it.each([
    {
      change: 'selected user id',
      apply: () => { mocks.selectedUser = { id: 2, login: 'octocat' }; },
      expected: { userId: 2, userLogin: 'octocat' },
    },
    {
      change: 'selected user login',
      apply: () => { mocks.selectedUser = { id: 1, login: 'renamed-user' }; },
      expected: { userId: 1, userLogin: 'renamed-user' },
    },
    {
      change: 'aggregate dataset',
      apply: () => { mocks.aggregatedMetrics = makeDataset(); },
      expected: { userId: 1, userLogin: 'testuser' },
    },
  ])('starts a fresh request and ignores the obsolete one when the $change changes', async ({ apply, expected }) => {
    const originalRequest = deferred<UserDetailedMetrics | null>();
    const replacementRequest = deferred<UserDetailedMetrics | null>();
    mocks.computeUserDetails
      .mockReturnValueOnce(originalRequest.promise)
      .mockReturnValueOnce(replacementRequest.promise);
    const { rerender } = render(<UserDetailsRoute />);

    apply();
    rerender(<UserDetailsRoute />);
    expect(mocks.computeUserDetails).toHaveBeenNthCalledWith(2, expected.userId);

    await act(async () => { originalRequest.reject(new Error('Obsolete request')); });
    expect(screen.queryByText('Obsolete request')).toBeNull();
    expect(screen.getByText('Loading user details...')).toBeTruthy();
    expect(mocks.userDetailsView).not.toHaveBeenCalled();

    await act(async () => { replacementRequest.resolve(details); });
    await screen.findByText(expected.userLogin);
    expect(mocks.userDetailsView).toHaveBeenCalledOnce();
    expect(mocks.userDetailsView).toHaveBeenCalledWith(
      expect.objectContaining(expected)
    );
  });

  it('ignores request completion after unmount cleanup', async () => {
    const request = deferred<UserDetailedMetrics | null>();
    mocks.computeUserDetails.mockReturnValueOnce(request.promise);
    const { container, unmount } = render(<UserDetailsRoute />);

    expect(mocks.computeUserDetails).toHaveBeenCalledWith(1);
    unmount();
    await act(async () => { request.resolve(details); });

    expect(container.firstChild).toBeNull();
    // React ignores state updates after unmount; check that the request never delivers one.
    expect(mocks.deliverDetails).not.toHaveBeenCalled();
    expect(mocks.userDetailsView).not.toHaveBeenCalled();
  });

  it('starts one request when the mounted boundary activates in Strict Mode', async () => {
    const activeRequest = deferred<UserDetailedMetrics | null>();
    mocks.currentView = VIEW_MODES.USERS;
    mocks.computeUserDetails.mockReturnValueOnce(activeRequest.promise);
    const strictRoute = () => (
      <StrictMode>
        <UserDetailsRoute />
      </StrictMode>
    );

    const { container, rerender } = render(strictRoute());

    expect(container.firstChild).toBeNull();
    expect(mocks.computeUserDetails).not.toHaveBeenCalled();

    mocks.currentView = VIEW_MODES.USER_DETAILS;
    rerender(strictRoute());
    expect(mocks.computeUserDetails).toHaveBeenCalledOnce();

    await act(async () => { activeRequest.resolve(details); });
    await screen.findByText('testuser');
    expect(mocks.userDetailsView).toHaveBeenCalled();
  });
});
