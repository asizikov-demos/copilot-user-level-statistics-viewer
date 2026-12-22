export function copyUserLogin(userLogin: string): void {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(userLogin).catch((error: unknown) => {
      console.error('Failed to copy username to clipboard:', error);
    });
    return;
  }

  try {
    const textArea = document.createElement('textarea');
    textArea.value = userLogin;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand('copy');
    if (!successful) {
      throw new Error('document.execCommand("copy") failed');
    }
    document.body.removeChild(textArea);
  } catch (error) {
    console.error('Failed to copy username to clipboard: Clipboard API not available and fallback failed.', error);
  }
}
