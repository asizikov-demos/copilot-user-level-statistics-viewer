import { lazySection } from '../../ui/lazySection';

export const LazyUserDetailsView = lazySection(
  'user profile',
  () => import('./UserDetailsView').then(module => module.default),
);
