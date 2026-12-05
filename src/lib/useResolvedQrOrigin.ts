import { useState, useEffect, useCallback } from 'react';
import {
  QrUrlStatusInfo,
  fetchQrUrlStatus,
  getSharedPreviewOriginIfDev,
  loadCustomPublicBaseUrl,
  saveCustomPublicBaseUrl,
  isSafeHttpUrl
} from './appSettings';

export function useResolvedQrOrigin() {
  const [urlStatus, setUrlStatus] = useState<QrUrlStatusInfo>(() => {
    const sharedOrigin = getSharedPreviewOriginIfDev();
    return {
      checked: false,
      isDevHost: Boolean(sharedOrigin),
      sharedOrigin,
      sharedOriginIsLive: false
    };
  });
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [customPublicUrl, setCustomPublicUrl] = useState<string>(() => loadCustomPublicBaseUrl());
  const [urlMode, setUrlMode] = useState<'auto' | 'dev'>('auto');

  const recheckStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const next = await fetchQrUrlStatus();
      setUrlStatus(next);
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setCheckingStatus(true);
    fetchQrUrlStatus().then((next) => {
      if (active) {
        setUrlStatus(next);
        setCheckingStatus(false);
      }
    });

    const handleCustomUrlUpdate = () => {
      if (active) {
        setCustomPublicUrl(loadCustomPublicBaseUrl());
      }
    };
    window.addEventListener('scoreup-public-url-updated', handleCustomUrlUpdate);
    return () => {
      active = false;
      window.removeEventListener('scoreup-public-url-updated', handleCustomUrlUpdate);
    };
  }, []);

  const savePublicUrl = useCallback((rawUrl: string): boolean => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      saveCustomPublicBaseUrl('');
      setCustomPublicUrl('');
      setUrlMode('auto');
      return true;
    }
    if (!isSafeHttpUrl(trimmed)) {
      return false;
    }
    saveCustomPublicBaseUrl(trimmed);
    setCustomPublicUrl(trimmed);
    setUrlMode('auto');
    return true;
  }, []);

  const currentWindowOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  let resolvedBaseOrigin = currentWindowOrigin;
  let isExternallyScannable = !urlStatus.isDevHost;

  if (urlMode === 'auto') {
    if (customPublicUrl && isSafeHttpUrl(customPublicUrl)) {
      resolvedBaseOrigin = new URL(customPublicUrl).origin;
      isExternallyScannable = true;
    } else if (urlStatus.sharedOriginIsLive && urlStatus.sharedOrigin) {
      resolvedBaseOrigin = urlStatus.sharedOrigin;
      isExternallyScannable = true;
    }
  }

  return {
    resolvedBaseOrigin,
    urlStatus,
    checkingStatus,
    recheckStatus,
    customPublicUrl,
    savePublicUrl,
    isExternallyScannable,
    urlMode,
    setUrlMode
  };
}
