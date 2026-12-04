import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from '@/components/os/Sidebar';
import TopBar from '@/components/os/TopBar';
import BottomNavigation from '@/components/os/BottomNavigation';
import CommandPalette from '@/components/os/CommandPalette';
import { useGlobalAnimatedElements } from '@/components/ui/AnimatedContent/useGlobalAnimatedElements';

export default function MainLayout({ children }) {
  const mainRef = useRef(null);
  const location = useLocation();

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  useGlobalAnimatedElements(mainRef, location.pathname);

  return (
    <div className="os-app-canvas flex h-[100dvh] w-full overflow-hidden">
      <div className="os-ambient-backdrop" aria-hidden="true" />

      <Sidebar />

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <TopBar />

        <main
          ref={mainRef}
          id="main-content"
          data-animated-scroller="true"
          className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden custom-scrollbar px-3.5 pt-4 pb-24 sm:px-5 sm:pt-5 md:px-6 md:pb-6"
        >
          {children}
        </main>
      </div>

      <BottomNavigation />
      <CommandPalette />
    </div>
  );
}
