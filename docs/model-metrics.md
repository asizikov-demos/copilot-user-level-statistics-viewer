# Model metrics

Use this guide for model identity, comparisons, vendor filtering, and Fusion.
For user-level measure selection, see [profiles](user-profiles.md#model-and-day-breakdowns).

## Catalog and vendor filtering

- [The model catalog](../src/domain/modelConfig.ts) owns canonical names,
  normalization, aliases, vendors, and unknown/empty detection. Keep historical
  entries for older exports. Text models use Lightweight, Versatile, or
  Powerful as listed in the [pricing tables](https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing).
  Models listed in the separate image generation table use Image Generation
  after those capability categories and before Uncategorized.
- Models Daily Usage lists only reported vendors in a Primer single-select
  menu. Use shared vendor icons in the options and selected button.
  **All Vendors** restores the full series. Clear a selection when the vendor
  disappears from refreshed data. Auto, CLI, and App model charts remain
  unfiltered. Daily model series use canonical display names, falling back to
  reported IDs for uncatalogued models.

## Selection mode and Fusion

- Model Types by Selection Mode shows three side-by-side doughnuts for
  `user_selected`, `auto`, and `product_selected`. The worker sums model
  requests across clients/days and groups them by catalog category.
  Unknown models from `code_review` appear as Code Review Model; other
  unknown/unmapped models remain Uncategorized. Shares use that mode's model
  requests, never legacy interactions or client-level totals. Show the
  excluded request count for other, unknown, and future modes (not Fusion).
  Coverage distinguishes unreported traffic from reported empty traffic.
- Below All Models, Fusion Selection uses three doughnuts for
  `fusion_standard`, `fusion_high`, and `fusion_max` requests summed by the
  worker across clients/days. Use one color per model across all cards and
  gray for unknown models.
- Directly below Fusion Selection, Fusion Adoption Trend counts users, not
  requests: at least one Fusion request, deduplicated across models, tiers,
  and clients per day. The worker computes new, returning, and cumulative
  users over the full report window.

## Custom model providers

- Group positive model-feature interactions by the raw prefix before `/`,
  preserving the remaining model spelling. HTTP(S) labels use their origin
  as provider and remaining path as model. Match existing model counts,
  including assumed completion interactions; don't mix client requests or
  language-model rows into them. Deduplicate provider and model users
  independently across dates/features.
- Provider labels are evidence of neither BYOK nor underlying vendor
  identity. Standard and unprefixed labels remain out of the table.
  Directly above Local BYOK, Model Details shows category-style provider
  disclosures with model counts, interactions, report-wide interaction
  shares, and distinct users. Provider/model lists paginate independently
  at 10 rows. Use catalog vendor icons for display-only matches (including
  hyphenated version spellings), a generic icon for unknown models, and
  neutral provider headings without changing catalog classifications.
