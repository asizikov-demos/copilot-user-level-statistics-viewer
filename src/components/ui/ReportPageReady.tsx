import { useNavigationEntry } from '../../state/NavigationContext';

/** Place inside the content boundary, not in its loading fallback. */
export default function ReportPageReady() {
  const entry = useNavigationEntry();
  return <span hidden data-report-page-ready={entry?.id} />;
}
