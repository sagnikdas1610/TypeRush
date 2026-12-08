export type DevicePlatformCategory =
  | 'windows'
  | 'macos'
  | 'android-phone'
  | 'android-tablet'
  | 'iphone'
  | 'ipad'
  | 'mobile-other'
  | 'tablet-other'
  | 'unsupported-os';

export type DeviceBlockReason =
  | 'ALLOWED_WINDOWS_DESKTOP'
  | 'ALLOWED_MACOS_DESKTOP'
  | 'BLOCKED_UA_DATA_MOBILE'
  | 'BLOCKED_MOBILE_OS'
  | 'BLOCKED_TABLET_OS'
  | 'BLOCKED_IPADOS_DESKTOP_MODE'
  | 'BLOCKED_TOUCH_ONLY_ENVIRONMENT'
  | 'BLOCKED_UNSUPPORTED_DESKTOP_OS';

export interface DeviceSignals {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  uaDataMobile?: boolean;
  uaDataPlatform?: string;
  hasCoarsePrimaryPointer: boolean;
  hasFineAnyPointer: boolean;
  hasHoverCapability: boolean;
  hasNoHover: boolean;
}

export interface DeviceEligibilityResult {
  allowed: boolean;
  category: DevicePlatformCategory;
  reason: DeviceBlockReason;
  platformLabel: string;
  explanation: string;
}

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    mobile?: boolean;
    platform?: string;
  };
}

function safeMatchMedia(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(query).matches;
}

export function collectBrowserDeviceSignals(): DeviceSignals {
  if (typeof navigator === 'undefined') {
    return {
      userAgent: '',
      platform: '',
      maxTouchPoints: 0,
      hasCoarsePrimaryPointer: false,
      hasFineAnyPointer: true,
      hasHoverCapability: true,
      hasNoHover: false,
    };
  }

  const nav = navigator as NavigatorWithUAData;
  return {
    userAgent: nav.userAgent ?? '',
    platform: nav.platform ?? '',
    maxTouchPoints: typeof nav.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0,
    uaDataMobile: nav.userAgentData?.mobile,
    uaDataPlatform: nav.userAgentData?.platform,
    hasCoarsePrimaryPointer: safeMatchMedia('(pointer: coarse)'),
    hasFineAnyPointer: safeMatchMedia('(any-pointer: fine)'),
    hasHoverCapability: safeMatchMedia('(hover: hover)'),
    hasNoHover: safeMatchMedia('(hover: none)'),
  };
}

/**
 * Classifies whether the current environment is an eligible Windows or macOS
 * desktop/laptop computer. Never uses viewport width or height so desktop
 * browser window resizing is always permitted and landscape tablets stay blocked.
 */
export function detectDeviceEligibility(signals: DeviceSignals): DeviceEligibilityResult {
  const ua = signals.userAgent ?? '';
  const platform = signals.platform ?? '';
  const uaDataPlatform = signals.uaDataPlatform?.trim() ?? '';
  const uaDataPlatformLower = uaDataPlatform.toLowerCase();
  const combined = `${ua} ${platform}`.trim();

  // 1. User-Agent Client Hints mobile flag
  if (signals.uaDataMobile === true) {
    if (/iPhone|iPod/i.test(ua) || uaDataPlatformLower === 'ios') {
      return {
        allowed: false,
        category: 'iphone',
        reason: 'BLOCKED_UA_DATA_MOBILE',
        platformLabel: 'iPhone / iOS Mobile',
        explanation:
          'Mobile phone environments are not supported. TypeRush 2.0 requires a Windows or macOS desktop or laptop computer with a physical keyboard.',
      };
    }
    if (/Android/i.test(ua) || uaDataPlatformLower === 'android') {
      return {
        allowed: false,
        category: 'android-phone',
        reason: 'BLOCKED_UA_DATA_MOBILE',
        platformLabel: 'Android Smartphone',
        explanation:
          'Android smartphones are not supported. Please open TypeRush 2.0 on a Windows or macOS desktop or laptop.',
      };
    }
    return {
      allowed: false,
      category: 'mobile-other',
      reason: 'BLOCKED_UA_DATA_MOBILE',
      platformLabel: 'Mobile Device',
      explanation:
        'Mobile devices are not supported. Please access TypeRush 2.0 from a Windows or macOS computer.',
    };
  }

  // 2. Explicit UA-CH mobile/tablet OS platforms
  if (uaDataPlatformLower === 'android') {
    const isPhone = /\bMobile\b/i.test(ua);
    return {
      allowed: false,
      category: isPhone ? 'android-phone' : 'android-tablet',
      reason: isPhone ? 'BLOCKED_MOBILE_OS' : 'BLOCKED_TABLET_OS',
      platformLabel: isPhone ? 'Android Smartphone' : 'Android Tablet',
      explanation:
        'Android phones and tablets (including landscape mode) are not supported. TypeRush 2.0 requires a Windows or macOS desktop or laptop.',
    };
  }

  if (uaDataPlatformLower === 'ios') {
    const isIpad = /iPad/i.test(ua) || signals.maxTouchPoints > 1;
    return {
      allowed: false,
      category: isIpad ? 'ipad' : 'iphone',
      reason: isIpad ? 'BLOCKED_TABLET_OS' : 'BLOCKED_MOBILE_OS',
      platformLabel: isIpad ? 'iPad / iPadOS' : 'iPhone / iOS',
      explanation:
        'iOS and iPadOS devices are not supported. Please open TypeRush 2.0 on a Windows PC or Apple Mac.',
    };
  }

  // 3. Explicit iPhone / iPod UA
  if (/iPhone|iPod/i.test(ua)) {
    return {
      allowed: false,
      category: 'iphone',
      reason: 'BLOCKED_MOBILE_OS',
      platformLabel: 'iPhone / iPod',
      explanation:
        'iPhone devices are not supported. TypeRush 2.0 is built exclusively for Windows and macOS computers.',
    };
  }

  // 4. Explicit Android UA (differentiate phone vs tablet; both blocked)
  if (/Android/i.test(ua)) {
    const isPhone = /\bMobile\b/i.test(ua);
    return {
      allowed: false,
      category: isPhone ? 'android-phone' : 'android-tablet',
      reason: isPhone ? 'BLOCKED_MOBILE_OS' : 'BLOCKED_TABLET_OS',
      platformLabel: isPhone ? 'Android Smartphone' : 'Android Tablet',
      explanation:
        'Android phones and tablets—even in landscape orientation—are blocked. Please switch to a Windows or macOS desktop or laptop.',
    };
  }

  // 5. Explicit iPad UA (check before generic Mobile token since iPad Safari UA includes "Mobile/")
  if (/iPad/i.test(ua)) {
    return {
      allowed: false,
      category: 'ipad',
      reason: 'BLOCKED_TABLET_OS',
      platformLabel: 'iPad',
      explanation:
        'iPad devices (including landscape mode and external keyboards) are not supported. Please use a Windows PC or Mac.',
    };
  }

  // 6. Other tablet UAs (check before generic Mobile token)
  if (/Tablet|Silk|Kindle|PlayBook/i.test(ua)) {
    return {
      allowed: false,
      category: 'tablet-other',
      reason: 'BLOCKED_TABLET_OS',
      platformLabel: 'Tablet Device',
      explanation:
        'Tablet devices are not supported. TypeRush 2.0 requires a Windows or macOS desktop or laptop computer.',
    };
  }

  // 7. Other mobile OS tokens
  if (/Windows Phone|IEMobile|BlackBerry|BB10|Opera Mini|Opera Mobi|webOS|\bMobile\b/i.test(ua)) {
    return {
      allowed: false,
      category: 'mobile-other',
      reason: 'BLOCKED_MOBILE_OS',
      platformLabel: 'Mobile Browser',
      explanation:
        'Mobile browsers are not supported. TypeRush 2.0 requires a Windows or macOS desktop or laptop computer.',
    };
  }

  // 8. iPadOS desktop-mode spoofing Macintosh / MacIntel + multi-touch
  const looksLikeApplePlatform =
    platform === 'MacIntel' || /Macintosh|Mac OS X/i.test(ua) || uaDataPlatformLower === 'macos';
  if (looksLikeApplePlatform && signals.maxTouchPoints > 1) {
    return {
      allowed: false,
      category: 'ipad',
      reason: 'BLOCKED_IPADOS_DESKTOP_MODE',
      platformLabel: 'iPad (Desktop Mode)',
      explanation:
        'iPadOS in desktop browser mode was detected and is blocked. TypeRush 2.0 is restricted to macOS and Windows computers.',
    };
  }

  // 9. Touch-only coarse-pointer / no-hover environment (preserves Windows touchscreen laptops
  //    which report fine pointer availability and hover capability)
  if (
    signals.hasCoarsePrimaryPointer &&
    signals.hasNoHover &&
    !signals.hasFineAnyPointer &&
    signals.maxTouchPoints > 0
  ) {
    return {
      allowed: false,
      category: 'tablet-other',
      reason: 'BLOCKED_TOUCH_ONLY_ENVIRONMENT',
      platformLabel: 'Touchscreen Tablet / Non-Desktop',
      explanation:
        'A touch-only pointer environment without desktop mouse/trackpad hover was detected. Please use a Windows or macOS desktop or laptop.',
    };
  }

  // 10. Allowlisted Desktop OSes: Windows & macOS
  if (uaDataPlatformLower === 'windows' || /Windows NT|Win32|Win64|WOW64/i.test(combined)) {
    return {
      allowed: true,
      category: 'windows',
      reason: 'ALLOWED_WINDOWS_DESKTOP',
      platformLabel: 'Windows Desktop / Laptop',
      explanation: 'Eligible Windows desktop or laptop environment.',
    };
  }

  if (uaDataPlatformLower === 'macos' || /Macintosh|Mac OS X|MacIntel|MacPPC|Mac68K/i.test(combined)) {
    return {
      allowed: true,
      category: 'macos',
      reason: 'ALLOWED_MACOS_DESKTOP',
      platformLabel: 'macOS Desktop / MacBook',
      explanation: 'Eligible macOS desktop or MacBook environment.',
    };
  }

  return {
    allowed: false,
    category: 'unsupported-os',
    reason: 'BLOCKED_UNSUPPORTED_DESKTOP_OS',
    platformLabel: 'Unsupported Device or OS',
    explanation:
      'TypeRush 2.0 currently supports Windows and macOS desktop/laptop computers exclusively.',
  };
}
