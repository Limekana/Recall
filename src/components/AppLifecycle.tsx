import { useEffect } from 'react';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useLocation, useNavigate } from 'react-router-dom';
import { canReloadOn, dismissTopLayer, parentPath } from '../lib/backStack';
import { useAppUpdate } from '../store/useAppUpdate';

/** Android's back button, and installing a new web version only when nothing would be lost. */
export function AppLifecycle() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const updateReady = useAppUpdate((state) => state.ready);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = NativeApp.addListener('backButton', () => {
      if (dismissTopLayer()) return;
      const parent = parentPath(pathname);
      if (parent) navigate(parent, { replace: true });
      else void NativeApp.minimizeApp();
    });
    return () => { void listener.then((handle) => handle.remove()); };
  }, [navigate, pathname]);

  useEffect(() => {
    if (!updateReady) return;
    // The delay lets a save that began on the previous screen finish. A dialog may be open, so try again.
    const timer = window.setInterval(() => { if (canReloadOn(pathname)) window.location.reload(); }, 1500);
    return () => window.clearInterval(timer);
  }, [pathname, updateReady]);

  return null;
}
