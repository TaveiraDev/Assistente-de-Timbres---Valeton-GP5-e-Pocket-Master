import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatParamDisplayValue,
  GP5ParameterDef,
} from '../data/gp5Definitions';

interface RotaryKnobProps {
  param: GP5ParameterDef;
  value: number;
  accentColor: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  param,
  value,
  accentColor,
  disabled = false,
  onChange,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const dragStartY = useRef(0);
  const dragStartValue = useRef(value);
  const containerRef = useRef<HTMLDivElement>(null);

  const range = param.max - param.min;
  const ratio = range > 0 ? Math.max(0, Math.min(1, (value - param.min) / range)) : 0;

  // Sweep from -135deg to +135deg (270deg total arc)
  const startAngle = -135;
  const sweepAngle = 270;
  const currentAngle = startAngle + ratio * sweepAngle;

  const snapValue = useCallback(
    (raw: number) => {
      const clamped = Math.max(param.min, Math.min(param.max, raw));
      const stepped = Math.round(clamped / param.step) * param.step;
      return Math.max(param.min, Math.min(param.max, stepped));
    },
    [param.max, param.min, param.step]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartY.current = e.clientY;
    dragStartValue.current = value;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || disabled) return;
    const deltaY = dragStartY.current - e.clientY;
    const sensitivity = e.shiftKey ? 360 : 140;
    const nextVal = snapValue(
      dragStartValue.current + (deltaY / sensitivity) * range
    );
    if (nextVal !== value) {
      onChange(nextVal);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheelHandler = (e: WheelEvent) => {
      if (disabled) return;
      e.preventDefault();
      const direction = e.deltaY < 0 ? 1 : -1;
      const stepSize = e.shiftKey ? param.step * 5 : param.step;
      const next = snapValue(value + direction * stepSize);
      if (next !== value) {
        onChange(next);
      }
    };

    el.addEventListener('wheel', onWheelHandler, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheelHandler);
    };
  }, [disabled, onChange, param.step, snapValue, value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(snapValue(value + param.step));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(snapValue(value - param.step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(param.defaultValue);
    }
  };

  // Arc path calculation
  const cx = 40;
  const cy = 40;
  const radius = 31;
  const polarToCartesian = (angleDeg: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  };

  const describeArc = (fromDeg: number, toDeg: number) => {
    if (Math.abs(toDeg - fromDeg) < 0.5) return '';
    const start = polarToCartesian(fromDeg);
    const end = polarToCartesian(toDeg);
    const largeArcFlag = toDeg - fromDeg <= 180 ? '0' : '1';
    return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x} ${end.y}`;
  };

  const trackArc = describeArc(startAngle, startAngle + sweepAngle);
  const valueArc = describeArc(startAngle, currentAngle);

  return (
    <div
      ref={containerRef}
      className={`flex flex-col items-center select-none p-3 rounded-lg border border-white/8 bg-[#131720] transition-colors ${
        disabled ? 'opacity-50' : 'hover:border-white/15'
      }`}
    >
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={param.name}
        aria-valuemin={param.min}
        aria-valuemax={param.max}
        aria-valuenow={value}
        aria-valuetext={formatParamDisplayValue(param, value)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => !disabled && onChange(param.defaultValue)}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        title={`${param.name} (Drag up/down, double-click to reset)`}
        className={`relative w-20 h-20 flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-orange-500 ${
          disabled ? 'cursor-not-allowed' : isDragging ? 'cursor-grabbing' : 'cursor-ns-resize'
        }`}
      >
        <svg viewBox="0 0 80 80" className="w-full h-full">
          {/* Background track arc */}
          <path
            d={trackArc}
            fill="none"
            stroke="#242B3A"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Active value arc */}
          {valueArc && (
            <path
              d={valueArc}
              fill="none"
              stroke={accentColor}
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          )}
          {/* Machined aluminum knob cap */}
          <circle
            cx={cx}
            cy={cy}
            r="22"
            fill="#1B212E"
            stroke={isDragging ? accentColor : '#30394D'}
            strokeWidth="1.5"
          />
          <circle cx={cx} cy={cy} r="17" fill="#141822" />
          {/* Rotating indicator pointer */}
          <g transform={`rotate(${currentAngle} ${cx} ${cy})`}>
            <line
              x1={cx}
              y1={cy - 6}
              x2={cx}
              y2={cy - 17}
              stroke="#F8FAFC"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        </svg>
      </div>

      <span className="mt-1.5 text-xs font-medium text-slate-300 truncate max-w-full">
        {param.name}
      </span>

      <span className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-100">
        {formatParamDisplayValue(param, value)}
      </span>

      <span className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
        0x{param.paramByte.toString(16).toUpperCase().padStart(2, '0')}
      </span>
    </div>
  );
};
