import React, { useCallback, useEffect, useRef, useState } from "react";
import Navigation from './components/navigation/navigation';
import Layout from './components/layout';
import { useAppSelector } from "./store/hooks";

const App = () => {
  const loading = useAppSelector((state) => state.initMap.loading);

  const [showQueryControls, setShowQueryControls] = useState(false);
  const menuToggleRef = useRef(null);
  const hideQueryControls = useCallback(() => setShowQueryControls(false), []);
  const restoreMenuFocus = useCallback(() => {
    if (window.matchMedia('(max-width: 767.98px)').matches) {
      menuToggleRef.current?.focus();
    }
  }, []);

  // Do not reopen the drawer when returning to mobile after a desktop resize.
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const handleBreakpointChange = () => {
      if (desktop.matches) hideQueryControls();
    };
    desktop.addEventListener('change', handleBreakpointChange);
    return () => desktop.removeEventListener('change', handleBreakpointChange);
  }, [hideQueryControls]);

  return (
    <div className="app-shell">
      <Navigation
        isloading={loading}
        onShowQueryControls={() => setShowQueryControls(true)}
        menuToggleRef={menuToggleRef}
      />
      <Layout
        showQueryControls={showQueryControls}
        onHideQueryControls={hideQueryControls}
        onQueryControlsExited={restoreMenuFocus}
      />
    </div>
  );
};

export default App;
