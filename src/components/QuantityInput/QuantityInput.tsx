import { MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { Space, Tooltip } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/Button';
import { LocalizedQuantityField } from '@/components/LocalizedQuantityField';
import type { DecimalString } from '@/types/decimal';
import type { LocalizedQuantityState } from '@/utils/localizedQuantity';
import { addDecimalStrings } from '@/utils/quantity';

type QuantityInputProps = {
    value: string;
    ariaLabel: string;
    /** Called only with a canonical quantity; unfinished text emits null. */
    onChange: (value: DecimalString | null) => void;
    /** Receives the exact state that was committed by blur or Enter. */
    onCommit: (state: LocalizedQuantityState) => void;
    onStateChange?: (state: LocalizedQuantityState) => void;
    min?: string;
    max?: string;
    step?: string;
    onDecrease?: (value: DecimalString) => void;
    onIncrease?: (value: DecimalString) => void;
    decreaseAriaLabel?: string;
    increaseAriaLabel?: string;
    decreaseDisabled?: boolean;
    increaseDisabled?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    unitSymbol?: string | null;
    unitClassName?: string;
    className?: string;
};

/**
 * Shared quantity editing controls. Domain-specific validation, bounds and
 * increments are supplied by the caller; this component only owns the UX.
 */
export const QuantityInput = ({
    value,
    ariaLabel,
    onChange,
    onCommit,
    onStateChange,
    min,
    max,
    step,
    onDecrease,
    onIncrease,
    decreaseAriaLabel = 'Reducir cantidad',
    increaseAriaLabel = 'Aumentar cantidad',
    decreaseDisabled = false,
    increaseDisabled = false,
    disabled = false,
    readOnly = false,
    unitSymbol,
    unitClassName = 'text-sm text-gray-500',
    className = 'w-16 [&_.ant-input]:text-center',
}: QuantityInputProps) => {
    const [hasInvalidDraft, setHasInvalidDraft] = useState(false);
    // A valid draft is only a temporary stepping base. The controlled value
    // remains the canonical source whenever there is no active edit.
    const validDraftValue = useRef<DecimalString | null>(null);
    const steppedValue = useRef<DecimalString | null>(null);
    const previousExternalValue = useRef(value);

    useEffect(() => {
        if (value === previousExternalValue.current) return;

        previousExternalValue.current = value;
        steppedValue.current = null;
        // A different external value supersedes a draft from an earlier edit.
        // Keep an equal value: it is the controlled echo of that same draft.
        if (validDraftValue.current !== value) validDraftValue.current = null;
    }, [value]);

    const handleStateChange = (state: LocalizedQuantityState) => {
        validDraftValue.current = state.kind === 'valid' ? state.value : null;
        setHasInvalidDraft(state.kind !== 'valid');
        onStateChange?.(state);
    };

    const stepFromCurrentValue = (
        action: ((value: DecimalString) => void) | undefined,
        direction: 1 | -1,
    ) => {
        if (!action || hasInvalidDraft) return;

        const stepBase = validDraftValue.current ?? steppedValue.current ?? (value as DecimalString);
        // The consumer becomes authoritative after a step. A subsequent click
        // uses the exact next value while React publishes that controlled update.
        validDraftValue.current = null;
        steppedValue.current = addDecimalStrings(
            stepBase,
            direction === 1 ? (step ?? '1.0000') : `-${step ?? '1.0000'}`,
        );
        action(stepBase);
    };

    return <div className="flex self-center items-center gap-2">
    <Space.Compact>
        {onDecrease && (
            <Tooltip title="Reducir cantidad">
                <Button
                    variant="primary"
                    styles={{ root: { boxShadow: 'none' } }}
                    className="disabled:!border-gray-300 disabled:!bg-gray-100 disabled:!text-gray-400 disabled:!opacity-100"
                    aria-label={decreaseAriaLabel}
                    icon={<MinusOutlined />}
                    disabled={disabled || readOnly || decreaseDisabled || hasInvalidDraft}
                    action={() => stepFromCurrentValue(onDecrease, -1)}
                />
            </Tooltip>
        )}
        <div className={`ant-input-number ${className}`}>
            <LocalizedQuantityField
                ariaLabel={ariaLabel}
                role="spinbutton"
                className="w-full [&_.ant-input]:text-center"
                value={value}
                min={min}
                max={max}
                step={step}
                disabled={disabled}
                readOnly={readOnly}
                onChange={(nextValue) => onChange(nextValue ?? null)}
                onStateChange={handleStateChange}
                onCommit={onCommit}
            />
        </div>
        {onIncrease && (
            <Tooltip title="Aumentar cantidad">
                <Button
                    variant="primary"
                    styles={{ root: { boxShadow: 'none' } }}
                    aria-label={increaseAriaLabel}
                    icon={<PlusOutlined />}
                    disabled={disabled || readOnly || increaseDisabled || hasInvalidDraft}
                    action={() => stepFromCurrentValue(onIncrease, 1)}
                />
            </Tooltip>
        )}
    </Space.Compact>
    {unitSymbol && <span className={unitClassName}>{unitSymbol}</span>}
</div>;
};
