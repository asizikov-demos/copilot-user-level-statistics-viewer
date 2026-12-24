'use client';

import { useEffect, useState } from 'react';
import { Dialog, Link, Text } from '@primer/react';
import { CANONICAL_APP_URL, isGitHubPagesBuild, isOriginalGitHubPagesDeployment } from '../../../utils/deployment';
import styles from './DomainMovedModal.module.css';

const STORAGE_KEY = 'copilot-metrics-domain-moved-dismissed';
const canonicalHostname = new URL(CANONICAL_APP_URL).hostname;

export function DomainMovedModal() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isGitHubPagesBuild() || !isOriginalGitHubPagesDeployment(window.location)) return;

    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(STORAGE_KEY) === 'true';
    } catch (error) {
      console.warn('Unable to read the saved moved-domain preference.', error);
    }
    setIsOpen(!dismissed);
  }, []);

  if (!isOpen) return null;

  const stayHere = () => {
    setIsOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, 'true');
    } catch (error) {
      console.warn('Unable to save the moved-domain preference.', error);
    }
  };

  return (
    <Dialog
      title="This app has moved"
      onClose={stayHere}
      footerButtons={[
        { buttonType: 'default', content: 'Stay here', onClick: stayHere },
        {
          buttonType: 'primary',
          content: 'Take me there',
          onClick: () => window.location.assign(CANONICAL_APP_URL),
          autoFocus: true,
          className: styles.accentButton,
        },
      ]}
    >
      <Text as="p" size="medium">
        The GitHub Copilot User Level Metrics Viewer now lives on its own domain:{' '}
        <Link href={CANONICAL_APP_URL}>{canonicalHostname}</Link>. This GitHub Pages copy may stop receiving updates.
      </Text>
    </Dialog>
  );
}
