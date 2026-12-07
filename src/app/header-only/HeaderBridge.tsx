'use client';

import { useEffect } from 'react';

export default function HeaderBridge() {
  useEffect(() => {
    // Notify extension when header is ready
    window.parent.postMessage({ type: 'HEADER_READY' }, '*');
    
    // Listen for messages from direct parent extension container only
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'EXTENSION_READY') {
        console.log('Connected to extension');
      }
    };
    
    window.addEventListener('message', handleMessage);
    
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  return null;
}