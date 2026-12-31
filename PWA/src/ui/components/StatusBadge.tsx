import React from 'react';
import type {
  CapabilityRequirement,
  ImplementationStatus,
} from '../../core/registry/types';

export type StatusBadgeTone =
  | 'neutral'
  | 'ok'
  | 'planned'
  | 'attention'
  | 'danger'
  | 'accent';

export interface StatusBadgeProps {
  readonly label: string;
  readonly tone?: StatusBadgeTone;
  readonly dot?: boolean;
  readonly mono?: boolean;
  readonly className?: string;
}

export function getEffectStatusTone(
  implementationStatus: ImplementationStatus,
  capabilityRequirement: CapabilityRequirement,
): StatusBadgeTone {
  if (
    implementationStatus === 'phase-1-utility' ||
    implementationStatus === 'live'
  ) {
    return 'ok';
  }
  if (capabilityRequirement === 'native-ios') {
    return 'attention';
  }
  if (
    capabilityRequirement === 'second-device' ||
    capabilityRequirement === 'backend'
  ) {
    return 'accent';
  }
  return 'planned';
}

export function StatusBadge({
  label,
  tone = 'neutral',
  dot = false,
  mono = false,
  className,
}: StatusBadgeProps): React.ReactElement {
  const classes = ['apex-badge', mono ? 'apex-mono' : '', className ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes} data-tone={tone}>
      {dot ? <span className="apex-status-dot" aria-hidden="true" /> : null}
      <span>{label}</span>
    </span>
  );
}
