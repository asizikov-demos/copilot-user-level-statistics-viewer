# Deployment

The GitHub Actions workflow publishes two static exports from `main`: the existing GitHub Pages site under `/copilot-user-level-statistics-viewer`, and an Azure Storage static website at the root of `copilot-adoption.cloud-eng.nl`. The Azure build uses `NEXT_PUBLIC_BASE_PATH=/`; leave it unset for GitHub Pages.

The upload screen shows a moved-domain notice only on the original GitHub Pages hostname and project path. Visitors can open the custom domain or dismiss the notice for future visits in the same browser.

The Azure job uses the `copilot-adoption` GitHub environment with `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, and `AZURE_STORAGE_ACCOUNT`. The Azure identity uses GitHub OIDC and needs Storage Blob Data Contributor on the site's `$web` container. Enable static website hosting with `index.html` and `404.html`, and configure the custom hostname in Cloudflare and Azure.
