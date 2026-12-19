# GitHub Copilot Usage Metrics Viewer

Visualize GitHub Copilot usage metrics from your organization. Upload metrics NDJSON files to analyze user engagement, feature usage, and adoption patterns.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-blue?logo=tailwindcss&logoColor=white)

## Features

- Upload and parse GitHub Copilot metrics NDJSON files
- Executive summary with key adoption metrics
- User breakdowns: unique users, chat users, agent users, CLI users, completion-only users
- Interactive charts for usage patterns and trends
- Drill down into individual user activity with feature adoption radar charts
- Model usage analysis
- CLI adoption trends, sessions, and token usage
- IDE, CLI, and Copilot App productivity-proxy comparison
- IDE and VS Code extension version analysis
- Statistics by programming language and Copilot feature
- Responsive layout, deployable as a static site to GitHub Pages

## Getting Started

Requires Node.js `^22.22.2 || ^24.15.0 || >=26.0.0` and npm.

```bash
git clone https://github.com/asizikov-demos/copilot-user-level-statistics-viewer.git
cd copilot-user-level-statistics-viewer
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and upload a metrics export, or try the bundled demo sample.

## Commands

```bash
npm run dev       # Start development server with Turbopack
npm run build     # Build for production (static export)
npm run lint      # Run ESLint
npm run test:run  # Run tests
npm run benchmark:worker  # Measure the production worker (3 runs, scale 2)
```

## Documentation

- [Data format and demo sample](docs/data-format.md)
- [Project overview and architecture](docs/project-overview.md)
- [Deployment](docs/deployment.md)
- [CI workflows](docs/ci-workflows.md): projections, Actions lockfile, agentic workflows
- [Worker benchmark](docs/worker-benchmark.md)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).
