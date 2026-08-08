import { useEffect, useRef } from 'react';

export default function GoogleSignInButton({ onCredential, onError }) {
  const buttonRef = useRef(null);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId) {
      onError?.('Google Client ID is missing');
      return;
    }
    if (!window.google?.accounts?.id || !buttonRef.current) {
      onError?.('Google SDK not loaded');
      return;
    }

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (response) => {
        if (!response?.credential) {
          onError?.('Google sign-in failed');
          return;
        }
        onCredential?.(response.credential);
      }
    });

    buttonRef.current.innerHTML = '';
    window.google.accounts.id.renderButton(buttonRef.current, {
      type: 'standard',
      shape: 'rectangular',
      size: 'large',
      text: 'continue_with',
      width: 320
    });
  }, [clientId, onCredential, onError]);

  return <div className="flex justify-center" ref={buttonRef} />;
}
