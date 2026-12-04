import React, { useEffect, useState, useCallback } from 'react';
import { Laptop, Monitor, ShieldAlert } from 'lucide-react';

interface DeviceGuardProps {
  children: React.ReactNode;
}

/**
 * Multi-Signal Desktop Device Eligibility Detector
 *
 * ARCHITECTURAL & SECURITY NOTE ON LIMITATIONS OF BROWSER-BASED DEVICE DETECTION:
 * 1. Client-Side Spoofing: Any browser signal (User-Agent string, User-Agent Client Hints,
 *    navigator.platform, screen dimensions, or pointer media queries) originates from the
 *    client environment and can be forged or overridden by browser DevTools, extensions,
 *    or custom HTTP clients.
 * 2. "Request Desktop Website" Mode on Mobile/Tablets: Modern iPadOS (iPadOS 13+) and
 *    Android browsers in "Desktop site" mode intentionally alter their User-Agent string
 *    to mimic macOS ("Macintosh; Intel Mac OS X") or desktop Linux/Windows. Therefore,
 *    relying solely on User-Agent or solely on viewport width is insufficient.
 * 3. Defense-in-Depth Heuristics Used Below:
 *    - Signal A: User-Agent & User-Agent Client Hints (`navigator.userAgentData?.mobile`
 *      and platform strings for Android, iOS, iPhone, iPad, iPod, Mobile, Tablet).
 *    - Signal B: iPadOS / Android "Desktop Mode" detection combining `navigator.maxTouchPoints > 1`
 *      with primary touch/coarse pointer characteristics (`(pointer: coarse)` and `(hover: none)`),
 *      which remain true on mobile/tablet hardware even when requesting the desktop site.
 *    - Signal C: Physical screen & viewport geometry (`window.innerWidth`, `window.screen.width`,
 *      and orientation listeners).
 * 4. Separation of Concerns: This device guard is strictly a UX and product access restriction
 *    to ensure fair physical-keyboard typing gameplay on Windows/macOS computers. It is NEVER
 *    used as an authentication or authorization boundary; all private user data and score writes
 *    are independently protected by Firebase Authentication and Cloud Firestore Security Rules.
 */
export function checkIsUnsupportedMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  // Signal 1: Modern User-Agent Client Hints API (Chromium / Edge / Opera)
  const uaData = (
    navigator as Navigator & {
      userAgentData?: { mobile?: boolean; platform?: string };
    }
  ).userAgentData;
  if (uaData?.mobile === true) {
    return true;
  }
  if (
    uaData?.platform &&
    /Android|iOS|iPhone|iPad|Windows Phone/i.test(uaData.platform)
  ) {
    return true;
  }

  // Signal 2: Classic User-Agent regex for Android phones, Android tablets, iPhones, iPads, etc.
  const isMobileUA =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet|Silk|Kindle/i.test(
      ua
    );
  if (isMobileUA) {
    return true;
  }

  // Signal 3: iPadOS 13+ or Android tablet requesting "Desktop Website"
  // iPadOS reports platform "MacIntel" or UA "Macintosh", while macOS desktops report maxTouchPoints === 0
  const isIPadDesktopMode =
    (platform === 'MacIntel' && maxTouchPoints > 1) ||
    (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  if (isIPadDesktopMode) {
    return true;
  }

  // Signal 4: Pointer & Hover hardware capabilities (detects Android tablets / phones in Desktop mode)
  const hasMatchMedia = typeof window.matchMedia === 'function';
  const isCoarsePrimaryPointer =
    hasMatchMedia && window.matchMedia('(pointer: coarse)').matches;
  const hasNoHoverCapability =
    hasMatchMedia && window.matchMedia('(hover: none)').matches;
  const hasNoFinePointer =
    hasMatchMedia && !window.matchMedia('(any-pointer: fine)').matches;

  // If the device has multi-touch and its primary pointer is coarse with no hover (or no fine pointer at all),
  // it is a touchscreen phone or tablet even if the User-Agent was spoofed to desktop Linux/Windows.
  if (
    maxTouchPoints > 0 &&
    isCoarsePrimaryPointer &&
    (hasNoHoverCapability || hasNoFinePointer)
  ) {
    return true;
  }

  // Signal 5: Small handheld viewport with touch points
  const minScreenDim = Math.min(
    window.innerWidth || 1024,
    window.screen?.width || 1024
  );
  if (minScreenDim < 768 && (maxTouchPoints > 0 || isCoarsePrimaryPointer)) {
    return true;
  }

  return false;
}

export const DesktopRequiredScreen: React.FC = () => (
  <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 relative overflow-hidden">
    {/* Ambient Mesh Background */}
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-violet-600/20 blur-3xl" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-blue-600/20 blur-3xl" />
    </div>

    <div className="relative z-10 max-w-md w-full bg-white/10 backdrop-blur-xl border border-white/25 rounded-2xl p-8 text-center shadow-2xl">
      <div className="mx-auto w-16 h-16 rounded-2xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-300 mb-6">
        <Monitor className="w-8 h-8" />
      </div>

      <h1 className="text-2xl font-bold tracking-tight text-white mb-3">
        Desktop Required
      </h1>

      <p className="text-sm text-slate-300 leading-relaxed mb-6">
        TypeRush is designed exclusively for Windows and macOS desktop and laptop computers. Please open this website on a supported desktop browser to play.
      </p>

      <div className="pt-5 border-t border-white/15 flex items-center justify-center gap-6 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Laptop className="w-4 h-4 text-violet-400" />
          Windows &amp; macOS
        </span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 text-blue-400" />
          Desktop Browser Required
        </span>
      </div>
    </div>
  </div>
);

export const DeviceGuard: React.FC<DeviceGuardProps> = ({ children }) => {
  const [isUnsupported, setIsUnsupported] = useState<boolean>(() =>
    checkIsUnsupportedMobileDevice()
  );

  const recheckDevice = useCallback(() => {
    setIsUnsupported(checkIsUnsupportedMobileDevice());
  }, []);

  useEffect(() => {
    recheckDevice();
    window.addEventListener('resize', recheckDevice);
    window.addEventListener('orientationchange', recheckDevice);
    window.addEventListener('focus', recheckDevice);
    document.addEventListener('visibilitychange', recheckDevice);

    return () => {
      window.removeEventListener('resize', recheckDevice);
      window.removeEventListener('orientationchange', recheckDevice);
      window.removeEventListener('focus', recheckDevice);
      document.removeEventListener('visibilitychange', recheckDevice);
    };
  }, [recheckDevice]);

  if (isUnsupported) {
    return <DesktopRequiredScreen />;
  }

  return <>{children}</>;
};
