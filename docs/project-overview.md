# GitHub Copilot User Level Metrics Viewer

Start here, then open the guide for the area you're changing. See
[PRODUCT.md](../PRODUCT.md) for product direction and [README.md](../README.md)
for setup and commands.

## Purpose and Supported Input

Engineering leaders and Copilot administrators explore adoption and usage by
user, IDE, language, feature, and model. The viewer accepts user-level NDJSON
exports from GitHub Copilot; files stay in the browser. There is no backend.
See [data format and sample](data-format.md) for upload requirements.

## Architecture Invariants

For static export, the Web Worker contract, or the shared report window, see
[architecture invariants](architecture.md#architecture-invariants).

## Data Flow

For parsing, integrity checks, worker requests, warnings, and upload recovery,
see [architecture and data flow](architecture.md#data-flow).

## Code Map and Ownership

For module responsibilities and ownership of the aggregate slices, see
[code map and ownership](architecture.md#code-map-and-ownership).

## Metric Interpretation

| If you're changing... | Read |
|---|---|
| Overview, working patterns, adoption, Impact, languages, or the Leadership Brief | [Adoption and impact metrics](adoption-and-impact.md) |
| Client traffic, client identity, App evidence, Fleet Health, or telemetry inputs | [Client metrics and reporting quality](client-metrics.md) |
| Users filters, profile charts, calendar, customizations, or the day dialog | [Users, profiles, and day details](user-profiles.md) |
| Model catalog, vendors, selection modes, Fusion, or custom providers | [Model metrics](model-metrics.md) |

## UI Conventions and Enforced Boundaries

### UI foundation

For Primer, theme tokens, navigation, tables, or UI tests, see the
[UI guide](ui-guide.md). Changes to chart behavior, options, styling, or
interactions also use the [chart instructions](../.github/instructions/charts.instructions.md).
Copilot code review checks reuse and consistency with the
[UI review instructions](../.github/instructions/ui-review.instructions.md).

### Dependency boundaries

For allowed imports and shared vs. feature-specific ownership, see
[dependency boundaries](architecture.md#dependency-boundaries).

### Advisory UI review workflow

For review scope, safe publication, packet limits, or workflow validation,
see [UI consistency review](ui-consistency-review.md).
