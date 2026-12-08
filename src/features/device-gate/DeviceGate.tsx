import { useMemo, type ReactNode } from 'react';
import { DesktopRequiredScreen } from './DesktopRequiredScreen';
import {
  collectBrowserDeviceSignals,
  detectDeviceEligibility,
  type DeviceSignals,
} from './detectDevice';

interface DeviceGateProps {
  children: ReactNode;
  signals?: DeviceSignals;
}

export function DeviceGate({ children, signals }: DeviceGateProps) {
  const result = useMemo(
    () => detectDeviceEligibility(signals ?? collectBrowserDeviceSignals()),
    [signals],
  );

  if (!result.allowed) {
    return <DesktopRequiredScreen result={result} />;
  }

  return <>{children}</>;
}
