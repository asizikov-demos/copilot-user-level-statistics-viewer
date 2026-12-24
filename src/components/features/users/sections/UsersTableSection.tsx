'use client';

import { useLayoutEffect, useMemo, useState } from 'react';
import { Button, Checkbox, FormControl, Label, TextInput } from '@primer/react';
import { FilterIcon, PeopleIcon, SearchIcon } from '@primer/octicons-react';
import type { UserSummary } from '../../../../types/metrics';
import { useUserFilters, type UserFilterState } from '../../../../hooks/useUserFilters';
import { useSortableTable, type SortDirection } from '../../../../hooks/useSortableTable';
import { usePagedList } from '../../../../hooks/usePagedList';
import { formatAiCreditCost, formatDeletedLines } from '../../../../utils/formatters';
import { formatIDEName } from '../../../../utils/ideNames';
import { getIDEIcon } from '../../../icons/IDEIcons';
import MetricsTable, { TableColumn } from '../../../ui/MetricsTable';
import TableCard from '../../../ui/TableCard';
import TablePagination from '../../../ui/TablePagination';
import EmptyState from '../../../ui/EmptyState';
import InitialAvatar from '../../../ui/InitialAvatar';
import { FEATURE_LABEL_VARIANT, type FeatureLabelKey } from '../../../ui/featureLabels';
import AiAdoptionPhaseLabel from '../../ai-adoption-phases/AiAdoptionPhaseLabel';
import UserFilterSelectPanel from '../UserFilterSelectPanel';

interface UsersTableSectionProps {
  sectionId: string;
  users: UserSummary[];
  onUserClick: (userLogin: string, userId: number) => void;
  entryKey?: object;
}

type SortField = 'user_login' | 'total_ai_credits_used' | 'days_active' | 'net_loc_contribution' | 'cloud_agent_days' | 'code_review_days' | 'top_client';

interface UsersTableState extends UserFilterState {
  sortField: SortField | null;
  sortDirection: SortDirection;
  currentPage: number;
}

// The history store releases these keys when a report is forgotten.
const savedTables = new WeakMap<object, UsersTableState>();

const USERS_PER_PAGE = 200;

const USER_FEATURE_LABELS: ReadonlyArray<{
  key: FeatureLabelKey;
  label: string;
  isUsed: (user: UserSummary) => boolean;
}> = [
  { key: 'chat', label: 'Chat', isUsed: (user) => user.used_chat },
  { key: 'ideAgent', label: 'Agent', isUsed: (user) => user.used_agent },
  { key: 'vscodeAgent', label: 'VS Code Agents window', isUsed: (user) => Boolean(user.used_vscode_agent) },
  { key: 'cli', label: 'CLI', isUsed: (user) => user.used_cli },
  { key: 'copilotApp', label: 'App', isUsed: (user) => user.used_copilot_app },
  { key: 'cloudAgent', label: 'Cloud Agent', isUsed: (user) => user.used_copilot_coding_agent },
  {
    key: 'codeReview',
    label: 'Code Review',
    isUsed: (user) => user.used_copilot_code_review_active || user.used_copilot_code_review_passive,
  },
  { key: 'autoMode', label: 'Auto Mode', isUsed: (user) => Boolean(user.used_auto_mode) },
  { key: 'localByok', label: 'Local BYOK', isUsed: (user) => user.used_local_byok === true },
  { key: 'completions', label: 'Completions', isUsed: (user) => user.used_code_completion },
];

function ClientIcon({ client }: { client: string }) {
  const Icon = getIDEIcon(client);

  return (
    <span aria-hidden="true" className="inline-flex h-5 w-5 flex-shrink-0 items-center justify-center">
      <Icon />
    </span>
  );
}

export default function UsersTableSection({
  sectionId,
  users,
  onUserClick,
  entryKey,
}: UsersTableSectionProps) {
  const [initial] = useState(() => entryKey ? savedTables.get(entryKey) : undefined);
  const {
    searchQuery,
    setSearchQuery,
    isSearchPending,
    selectedClients,
    setSelectedClients,
    selectedFeatures,
    setSelectedFeatures,
    serverSideOnlyTelemetry,
    setServerSideOnlyTelemetry,
    clientOptions,
    featureOptions,
    hasActiveFilters,
    clearFilters,
    filteredUsers,
  } = useUserFilters(users, initial);
  const clientFilterOptions = useMemo(
    () => clientOptions.map(option => ({ ...option, leadingVisual: getIDEIcon(option.value) })),
    [clientOptions]
  );
  const { sortField, sortDirection, sortedItems: sortedUsers, handleSort } = useSortableTable<UserSummary, SortField>(
    filteredUsers,
    initial?.sortField ?? 'days_active',
    initial?.sortDirection ?? 'desc'
  );
  const { currentPage, pagedItems: pagedUsers, setPage: setCurrentPage } = usePagedList(sortedUsers, USERS_PER_PAGE, initial?.currentPage);

  useLayoutEffect(() => {
    if (entryKey) {
      savedTables.set(entryKey, {
        searchQuery, selectedClients, selectedFeatures, serverSideOnlyTelemetry, sortField, sortDirection,
        currentPage: isSearchPending ? 1 : currentPage,
      });
    }
  }, [entryKey, searchQuery, isSearchPending, selectedClients, selectedFeatures, serverSideOnlyTelemetry, sortField, sortDirection, currentPage]);

  const handleUserClick = (user: UserSummary) => {
    onUserClick(user.user_login, user.user_id);
  };

  const tableSortState = { field: sortField as string, direction: sortDirection };

  const headerBaseClass = 'px-6 py-3 text-left';
  const headerRightClass = 'px-6 py-3 text-right';
  const valueCellClass = 'px-6 py-4 whitespace-nowrap text-sm text-default text-right';

  const columns: TableColumn<UserSummary>[] = [
    {
      id: 'user_login',
      header: 'User',
      sortable: true,
      headerClassName: `${headerBaseClass} w-1/4`,
      className: 'px-6 py-4 whitespace-nowrap',
      renderCell: (user) => (
        <div className="flex items-center">
          <InitialAvatar name={user.user_login} />
          <div className="ml-4">
            <div className="text-sm font-medium text-default">{user.user_login}</div>
            <div className="text-sm text-muted">ID: {user.user_id}</div>
          </div>
        </div>
      ),
    },
    {
      id: 'days_active',
      header: 'Days Active',
      sortable: true,
      accessor: 'days_active',
      headerClassName: `${headerRightClass} w-1/8 hidden @min-[100rem]/users:table-cell`,
      className: `${valueCellClass} hidden @min-[100rem]/users:table-cell`,
    },
    {
      id: 'total_ai_credits_used',
      header: 'AI Cost',
      sortable: true,
      headerClassName: `${headerRightClass} w-1/8`,
      className: valueCellClass,
      renderCell: (user) => formatAiCreditCost(user.total_ai_credits_used),
    },
    {
      id: 'net_loc_contribution',
      header: 'LOC Impact',
      sortable: true,
      headerClassName: `${headerRightClass} w-1/8`,
      className: valueCellClass,
      renderCell: (user) => (
        <span className="whitespace-nowrap tabular-nums">
          <span className="text-success">+{user.total_loc_added.toLocaleString()}</span>
          <span className="text-disabled">/</span>
          <span className="text-danger">{formatDeletedLines(user.total_loc_deleted)}</span>
        </span>
      ),
    },
    {
      id: 'cloud_agent_days',
      header: 'Cloud Agent',
      sortable: true,
      accessor: 'cloud_agent_days',
      headerClassName: `${headerRightClass} w-1/8 hidden @min-[100rem]/users:table-cell`,
      className: `${valueCellClass} hidden @min-[100rem]/users:table-cell`,
    },
    {
      id: 'code_review_days',
      header: 'Code Review',
      sortable: true,
      accessor: 'code_review_days',
      headerClassName: `${headerRightClass} w-1/8 hidden @min-[100rem]/users:table-cell`,
      className: `${valueCellClass} hidden @min-[100rem]/users:table-cell`,
    },
    {
      id: 'top_client',
      header: 'Client',
      sortable: true,
      headerClassName: `${headerRightClass} w-1/8`,
      className: valueCellClass,
      renderCell: (user) => user.top_client ? (
        <span className="inline-flex items-center justify-end gap-2">
          <ClientIcon client={user.top_client} />
          {formatIDEName(user.top_client)}
        </span>
      ) : '-',
    },
    {
      id: 'ai_adoption_phase',
      header: 'AI Adoption',
      headerClassName: `${headerRightClass} w-[15%] whitespace-nowrap`,
      className: 'px-6 py-4 whitespace-nowrap text-right',
      renderCell: (user) => <AiAdoptionPhaseLabel phase={user.ai_adoption_phase} />,
    },
    {
      id: 'features_used',
      header: 'Features Used',
      headerClassName: `${headerRightClass} w-1/4 hidden @min-[80rem]/users:table-cell`,
      className: 'px-6 py-4 whitespace-nowrap min-w-[280px] text-right hidden @min-[80rem]/users:table-cell',
      renderCell: (user) => (
        <div className="flex flex-wrap gap-1 justify-end">
          {USER_FEATURE_LABELS.filter(({ isUsed }) => isUsed(user)).map(({ key, label }) => (
            <Label key={key} variant={FEATURE_LABEL_VARIANT[key]}>
              {label}
            </Label>
          ))}
        </div>
      ),
    },
  ];

  return (
    <TableCard
      id={sectionId}
      className="@container/users mt-6"
      title="Users"
      description="Search and filter users by their Copilot activity. Click a row for user details."
      toolbar={
        <>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(180px,0.35fr)_minmax(180px,0.35fr)_auto] md:items-end">
            <FormControl id="userSearch">
              <FormControl.Label>Search by user login</FormControl.Label>
              <TextInput
                block
                type="search"
                leadingVisual={SearchIcon}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Start typing a username..."
              />
            </FormControl>
            <UserFilterSelectPanel
              id="clientFilter"
              label="Clients used"
              placeholder="All clients"
              options={clientFilterOptions}
              selectedValues={selectedClients}
              onSelectionChange={setSelectedClients}
            />
            <UserFilterSelectPanel
              id="featureFilter"
              label="Feature used"
              placeholder="All features"
              options={featureOptions}
              selectedValues={selectedFeatures}
              onSelectionChange={setSelectedFeatures}
            />
            <Button onClick={clearFilters} disabled={!hasActiveFilters}>
              Clear
            </Button>
          </div>
          <FormControl id="serverSideOnlyTelemetry">
            <Checkbox
              checked={serverSideOnlyTelemetry}
              onChange={event => setServerSideOnlyTelemetry(event.target.checked)}
            />
            <FormControl.Label>Server Side Only Telemetry</FormControl.Label>
            <FormControl.Caption>
              Users with at least one day explicitly reporting missing client telemetry.
            </FormControl.Caption>
          </FormControl>
          <p className="m-0 text-sm text-muted">
            Showing {sortedUsers.length.toLocaleString()} of {users.length.toLocaleString()} users
          </p>
        </>
      }
      footer={sortedUsers.length > 0 && (
        <TablePagination
          itemCount={sortedUsers.length}
          currentPage={currentPage}
          itemLabel="users"
          pageSize={USERS_PER_PAGE}
          onPageChange={setCurrentPage}
        />
      )}
    >
      <div className="overflow-x-auto">
        <MetricsTable<UserSummary>
          data={pagedUsers}
          columns={columns}
          sortState={tableSortState}
          onSortChange={({ field }) => handleSort(field as SortField)}
          rowClassName={() => 'hover:bg-muted cursor-pointer transition-colors'}
          tableClassName="w-full divide-y divide-default"
          theadClassName="bg-muted"
          onRowClick={(user) => handleUserClick(user)}
          emptyState={users.length === 0 ? (
            <EmptyState icon={PeopleIcon} heading="No user data available" />
          ) : (
            <EmptyState
              icon={FilterIcon}
              heading="No users match the selected filters"
              description="Try a different search or clear the filters."
            />
          )}
        />
      </div>
    </TableCard>
  );
}
