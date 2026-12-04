import { useEffect } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

function isReducedMotionActive() {
  if (typeof window === 'undefined') return false;
  const mediaReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const themeReduced = document.documentElement?.dataset?.motion === 'reduced';
  return mediaReduced || themeReduced;
}

function isNodeInScrollerViewport(node, scroller) {
  const rect = node.getBoundingClientRect();
  if (scroller && scroller instanceof HTMLElement) {
    const sRect = scroller.getBoundingClientRect();
    return rect.top <= sRect.bottom * 0.96 && rect.bottom >= sRect.top;
  }
  return rect.top <= window.innerHeight * 0.96 && rect.bottom >= 0;
}

/**
 * Tự động áp dụng hiệu ứng xuất hiện GSAP + ScrollTrigger cho các khối thành phần
 * (cards, panels, sections trong các module/tool con) chưa bọc trực tiếp <AnimatedContent>.
 */
export function useGlobalAnimatedElements(scopeRef, routeKey = '') {
  useEffect(() => {
    const root = scopeRef?.current;
    if (!root || typeof window === 'undefined') return undefined;

    if (isReducedMotionActive()) {
      return undefined;
    }

    const boundNodes = new Set();
    let rafId = 0;

    const ctx = gsap.context(() => {}, root);

    const animateDiscoveredNodes = () => {
      if (!root.isConnected || isReducedMotionActive()) return;

      const candidates = root.querySelectorAll('.os-card, .nhost-card, [data-ac-auto]');

      let batchIndex = 0;
      candidates.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        if (node.dataset.acBound === '1') return;
        if (node.closest('[data-animated-content="true"]')) return;
        if (node.parentElement?.closest('.os-card, .nhost-card')) return;

        const computed = window.getComputedStyle(node);
        if (computed.position === 'fixed' || computed.position === 'sticky') return;

        node.dataset.acBound = '1';
        boundNodes.add(node);

        const staggerDelay = Math.min(batchIndex * 0.04, 0.22);
        batchIndex += 1;

        ctx.add(() => {
          let played = false;
          const playOnce = () => {
            if (played) return;
            played = true;
            tl.play();
          };

          const tl = gsap.timeline({
            paused: true,
            onComplete: () => {
              node.dataset.acDone = '1';
              gsap.set(node, { clearProps: 'transform,opacity,filter' });
            },
          });

          tl.fromTo(
            node,
            { y: 22, opacity: 0, scale: 0.985 },
            {
              y: 0,
              opacity: 1,
              scale: 1,
              duration: 0.52,
              delay: staggerDelay,
              ease: 'power3.out',
               immediateRender: false,
            }
          );

          if (isNodeInScrollerViewport(node, root)) {
            gsap.set(node, { y: 22, opacity: 0, scale: 0.985 });
            playOnce();
          } else {
            gsap.set(node, { y: 22, opacity: 0, scale: 0.985 });
            ScrollTrigger.create({
              trigger: node,
              scroller: root,
              start: 'top 95%',
              once: true,
              onEnter: playOnce,
            });
          }
        });
      });

      ScrollTrigger.refresh();
    };

    const scheduleScan = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(animateDiscoveredNodes);
    };

    scheduleScan();

    const observer = new MutationObserver(() => {
      scheduleScan();
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      ctx.revert();
      boundNodes.forEach((node) => {
        if (node.dataset.acDone !== '1') {
          delete node.dataset.acBound;
        }
        gsap.set(node, { clearProps: 'transform,opacity,filter' });
      });
      boundNodes.clear();
    };
  }, [scopeRef, routeKey]);
}
