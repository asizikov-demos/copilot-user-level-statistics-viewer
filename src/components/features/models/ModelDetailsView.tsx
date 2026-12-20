'use client';

import React from 'react';
import ModelsUsageChart from '../../charts/ModelsUsageChart';
import ModelCategoryDistributionChart from '../../charts/ModelCategoryDistributionChart';
import ModelSelectionModeCharts from '../../charts/ModelSelectionModeCharts';
import FusionModelSelectionCharts from '../../charts/FusionModelSelectionCharts';
import ModelVendorDistributionChart from '../../charts/ModelVendorDistributionChart';
import FusionAdoptionTrendChart from '../../charts/FusionAdoptionTrendChart';
import LocalByokSessionsChart from '../../charts/LocalByokSessionsChart';
import ModelCategoryBreakdown from './ModelCategoryBreakdown';
import ModelVendorBreakdown from './ModelVendorBreakdown';
import CustomModelProvidersTable from './CustomModelProvidersTable';
import type { ModelDetailsReadModel } from '../../../read-models/models';
import { ViewPanel } from '../../ui';
import { MODEL_DETAILS_SECTIONS } from '../../layout/contextSections';

interface ModelDetailsViewProps {
  model: ModelDetailsReadModel;
}

export default function ModelDetailsView({ model }: ModelDetailsViewProps) {
  const {
    allModels,
    modelCategories,
    selectionModeRequests,
    modelVendors,
    autoModels,
    fusionAdoptionTrend,
    dates,
    modelTotal,
    autoTotal,
    categoryTables,
    vendorTables,
    customModelProviders,
    localByokUsage,
    reportStartDay,
    reportEndDay,
  } = model;
  const [
    allModelsSection,
    fusionSection,
    fusionAdoptionSection,
    modelTypesSection,
    selectionModesSection,
    modelsByCategorySection,
    modelVendorsSection,
    modelsByVendorSection,
    autoModelsSection,
    customProvidersSection,
    localByokSection,
  ] = MODEL_DETAILS_SECTIONS;

  return (
    <ViewPanel
      headerProps={{
        title: 'Model Usage',
        description: 'Detailed model insights along with model usage trends.',
      }}
      contentClassName="space-y-6"
    >
      <div className="space-y-6">
        <div id={allModelsSection.id} className="scroll-mt-28">
          <ModelsUsageChart modelEntries={allModels} dates={dates} totalInteractions={modelTotal} variant="all" />
        </div>
        <div id={fusionSection.id} className="scroll-mt-28">
          <FusionModelSelectionCharts data={selectionModeRequests} />
        </div>
        <div id={fusionAdoptionSection.id} className="scroll-mt-28">
          <FusionAdoptionTrendChart data={fusionAdoptionTrend} />
        </div>
        <div id={modelTypesSection.id} className="scroll-mt-28">
          <ModelCategoryDistributionChart
            entries={modelCategories}
            dates={dates}
            totalInteractions={modelTotal}
          />
        </div>
        <div id={selectionModesSection.id} className="scroll-mt-28">
          <ModelSelectionModeCharts data={selectionModeRequests} />
        </div>
        <div id={modelsByCategorySection.id} className="scroll-mt-28">
          <ModelCategoryBreakdown categoryTables={categoryTables} />
        </div>
        <div id={modelVendorsSection.id} className="scroll-mt-28">
          <ModelVendorDistributionChart
            entries={modelVendors}
            dates={dates}
            totalInteractions={modelTotal}
          />
        </div>
        <div id={modelsByVendorSection.id} className="scroll-mt-28">
          <ModelVendorBreakdown vendorTables={vendorTables} />
        </div>
        <div id={autoModelsSection.id} className="scroll-mt-28">
          <ModelsUsageChart modelEntries={autoModels} dates={dates} totalInteractions={autoTotal} variant="auto" />
        </div>
        <div id={customProvidersSection.id} className="scroll-mt-28">
          <CustomModelProvidersTable providers={customModelProviders} totalInteractions={modelTotal} />
        </div>
        <div id={localByokSection.id} className="scroll-mt-28">
          <LocalByokSessionsChart
            data={localByokUsage}
            reportStartDay={reportStartDay}
            reportEndDay={reportEndDay}
          />
        </div>
      </div>
    </ViewPanel>
  );
}
