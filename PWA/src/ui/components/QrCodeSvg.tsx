import React, { useMemo } from 'react';
import { generateQrMatrix } from '../../core/connectivity/qrMatrix';

export interface QrCodeSvgProps {
  readonly value: string;
  readonly size?: number;
  readonly label?: string;
}

export function QrCodeSvg({
  value,
  size = 184,
  label = 'Pairing QR Code',
}: QrCodeSvgProps): React.ReactElement {
  const matrix = useMemo(() => generateQrMatrix(value), [value]);
  const count = matrix.length;
  const quiet = 2;
  const viewSize = count + quiet * 2;

  return (
    <div
      style={{
        display: 'inline-flex',
        padding: 10,
        borderRadius: 16,
        background: '#ffffff',
        border: '1px solid rgba(255, 255, 255, 0.14)',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        role="img"
        aria-label={label}
        shapeRendering="crispEdges"
      >
        <rect width={viewSize} height={viewSize} fill="#ffffff" />
        {matrix.map((row, r) =>
          row.map((dark, c) =>
            dark ? (
              <rect
                key={`${r}-${c}`}
                x={c + quiet}
                y={r + quiet}
                width={1}
                height={1}
                fill="#050507"
              />
            ) : null,
          ),
        )}
      </svg>
    </div>
  );
}
