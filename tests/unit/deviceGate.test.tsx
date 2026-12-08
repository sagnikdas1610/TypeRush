import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppProviders, AppRoutes } from '@/app/App';
import {
  detectDeviceEligibility,
  type DeviceSignals,
} from '@/features/device-gate/detectDevice';

const WINDOWS_DESKTOP: DeviceSignals = {
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  platform: 'Win32',
  maxTouchPoints: 0,
  uaDataMobile: false,
  uaDataPlatform: 'Windows',
  hasCoarsePrimaryPointer: false,
  hasFineAnyPointer: true,
  hasHoverCapability: true,
  hasNoHover: false,
};

const WINDOWS_TOUCHSCREEN_LAPTOP: DeviceSignals = {
  ...WINDOWS_DESKTOP,
  maxTouchPoints: 10,
  hasFineAnyPointer: true,
  hasHoverCapability: true,
  hasNoHover: false,
};

const MACOS_DESKTOP: DeviceSignals = {
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  platform: 'MacIntel',
  maxTouchPoints: 0,
  uaDataMobile: false,
  uaDataPlatform: 'macOS',
  hasCoarsePrimaryPointer: false,
  hasFineAnyPointer: true,
  hasHoverCapability: true,
  hasNoHover: false,
};

const ANDROID_PHONE: DeviceSignals = {
  userAgent:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36',
  platform: 'Linux armv8l',
  maxTouchPoints: 5,
  uaDataMobile: true,
  uaDataPlatform: 'Android',
  hasCoarsePrimaryPointer: true,
  hasFineAnyPointer: false,
  hasHoverCapability: false,
  hasNoHover: true,
};

const IPHONE: DeviceSignals = {
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  platform: 'iPhone',
  maxTouchPoints: 5,
  hasCoarsePrimaryPointer: true,
  hasFineAnyPointer: false,
  hasHoverCapability: false,
  hasNoHover: true,
};

const IPAD_CLASSIC: DeviceSignals = {
  userAgent:
    'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  platform: 'iPad',
  maxTouchPoints: 5,
  hasCoarsePrimaryPointer: true,
  hasFineAnyPointer: false,
  hasHoverCapability: false,
  hasNoHover: true,
};

const IPADOS_DESKTOP_MODE: DeviceSignals = {
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  platform: 'MacIntel',
  maxTouchPoints: 5,
  hasCoarsePrimaryPointer: true,
  hasFineAnyPointer: false,
  hasHoverCapability: false,
  hasNoHover: true,
};

const ANDROID_TABLET_LANDSCAPE: DeviceSignals = {
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; SM-X810) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  platform: 'Linux armv8l',
  maxTouchPoints: 10,
  uaDataMobile: false,
  uaDataPlatform: 'Android',
  hasCoarsePrimaryPointer: true,
  hasFineAnyPointer: false,
  hasHoverCapability: false,
  hasNoHover: true,
};

const GENERIC_TOUCH_ONLY_TABLET: DeviceSignals = {
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36',
  platform: 'Linux x86_64',
  maxTouchPoints: 5,
  hasCoarsePrimaryPointer: true,
  hasFineAnyPointer: false,
  hasHoverCapability: false,
  hasNoHover: true,
};

describe('detectDeviceEligibility', () => {
  it('allows Windows desktop computers', () => {
    const res = detectDeviceEligibility(WINDOWS_DESKTOP);
    expect(res.allowed).toBe(true);
    expect(res.category).toBe('windows');
    expect(res.reason).toBe('ALLOWED_WINDOWS_DESKTOP');
  });

  it('allows Windows touchscreen laptops with fine pointer and hover support', () => {
    const res = detectDeviceEligibility(WINDOWS_TOUCHSCREEN_LAPTOP);
    expect(res.allowed).toBe(true);
    expect(res.category).toBe('windows');
  });

  it('allows macOS desktops and MacBooks', () => {
    const res = detectDeviceEligibility(MACOS_DESKTOP);
    expect(res.allowed).toBe(true);
    expect(res.category).toBe('macos');
    expect(res.reason).toBe('ALLOWED_MACOS_DESKTOP');
  });

  it('blocks Android smartphones', () => {
    const res = detectDeviceEligibility(ANDROID_PHONE);
    expect(res.allowed).toBe(false);
    expect(res.category).toBe('android-phone');
  });

  it('blocks iPhones', () => {
    const res = detectDeviceEligibility(IPHONE);
    expect(res.allowed).toBe(false);
    expect(res.category).toBe('iphone');
  });

  it('blocks classic iPads', () => {
    const res = detectDeviceEligibility(IPAD_CLASSIC);
    expect(res.allowed).toBe(false);
    expect(res.category).toBe('ipad');
  });

  it('blocks iPads spoofing macOS Desktop Mode via MacIntel + maxTouchPoints > 1', () => {
    const res = detectDeviceEligibility(IPADOS_DESKTOP_MODE);
    expect(res.allowed).toBe(false);
    expect(res.category).toBe('ipad');
    expect(res.reason).toBe('BLOCKED_IPADOS_DESKTOP_MODE');
  });

  it('blocks Android tablets even without Mobile UA token (landscape mode)', () => {
    const res = detectDeviceEligibility(ANDROID_TABLET_LANDSCAPE);
    expect(res.allowed).toBe(false);
    expect(res.category).toBe('android-tablet');
  });

  it('blocks touch-only coarse-pointer environments with no hover', () => {
    const res = detectDeviceEligibility(GENERIC_TOUCH_ONLY_TABLET);
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('BLOCKED_TOUCH_ONLY_ENVIRONMENT');
  });
});

describe('DeviceGate & DesktopRequiredScreen', () => {
  it('renders login flow on eligible desktop and stays unlocked when window is resized small', async () => {
    render(
      <AppProviders deviceSignals={WINDOWS_DESKTOP}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Sign In to Play' }),
    ).toBeInTheDocument();

    // Simulate resizing desktop browser window to narrow dimensions
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 480 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 640 });
    fireEvent(window, new Event('resize'));

    expect(screen.getByRole('heading', { name: 'Sign In to Play' })).toBeInTheDocument();
    expect(screen.queryByText('Desktop or Laptop Required')).not.toBeInTheDocument();
  });

  it.each([
    ['Android Smartphone', ANDROID_PHONE],
    ['iPhone', IPHONE],
    ['iPad (Desktop Mode)', IPADOS_DESKTOP_MODE],
    ['Android Tablet', ANDROID_TABLET_LANDSCAPE],
  ])('blocks %s with DesktopRequiredScreen and hides game routes', (_label, signals) => {
    render(
      <AppProviders deviceSignals={signals}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(screen.getByRole('heading', { name: 'Desktop or Laptop Required' })).toBeInTheDocument();
    expect(screen.getByText('Supported Computers')).toBeInTheDocument();
    expect(screen.getByText('Unsupported Devices')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary Navigation' })).not.toBeInTheDocument();
  });
});
