import { useEffect, useRef, useState } from 'react';
import { Input } from 'antd';
import type { DecimalString } from '@/types/decimal';
import {
    formatLocalizedQuantity,
    formatLocalizedQuantityForEditing,
    parseLocalizedQuantityInput,
} from '@/utils/localizedQuantity';
import type { LocalizedQuantityState } from '@/utils/localizedQuantity';

type LocalizedQuantityFieldProps = {
    value?: DecimalString;
    onChange?: (value: DecimalString | undefined) => void;
    onStateChange?: (state: LocalizedQuantityState) => void;
    onDraftChange?: (hasUncommittedText: boolean) => void;
    onCommit?: (state: LocalizedQuantityState) => void;
    onBlur?: () => void;
    ariaLabel: string;
    placeholder?: string;
    disabled?: boolean;
    readOnly?: boolean;
    suffix?: React.ReactNode;
    className?: string;
    min?: string;
    max?: string;
    step?: string;
    role?: string;
    ariaInvalid?: boolean;
    ariaDescribedBy?: string;
};

/**
 * Localized quantity editor. It keeps unfinished user text local and only
 * emits canonical DecimalString values to its owner.
 */
export const LocalizedQuantityField = ({
    value,
    onChange,
    onStateChange,
    onDraftChange,
    onCommit,
    onBlur,
    ariaLabel,
    placeholder = '0',
    disabled = false,
    readOnly = false,
    suffix,
    className,
    min,
    max,
    step,
    role,
    ariaInvalid,
    ariaDescribedBy,
}: LocalizedQuantityFieldProps) => {
    const [text, setText] = useState(() => (value ? formatLocalizedQuantity(value) : ''));
    const textRef = useRef(text);
    const focusedRef = useRef(false);
    const lastExternalValueRef = useRef(value);
    const lastCommittedTextRef = useRef<string | null>(null);

    const updateText = (nextText: string) => {
        textRef.current = nextText;
        setText(nextText);
    };

    useEffect(() => {
        if (value === lastExternalValueRef.current) return;

        lastExternalValueRef.current = value;
        // While the user is typing, the local text is authoritative even if its
        // valid canonical value is immediately echoed by the controlled owner.
        // Once editing ends, every distinct controlled update must be rendered.
        if (!focusedRef.current) {
            queueMicrotask(() => {
                if (!focusedRef.current && lastExternalValueRef.current === value) {
                    updateText(value ? formatLocalizedQuantity(value) : '');
                }
            });
        }
    }, [value]);

    const publish = (nextText: string) => {
        const state = parseLocalizedQuantityInput(nextText);
        updateText(nextText);
        lastCommittedTextRef.current = null;
        onStateChange?.(state);
        onDraftChange?.(true);
        onChange?.(state.kind === 'valid' ? state.value : undefined);
        return state;
    };

    const commit = () => {
        const currentText = textRef.current;
        const state = parseLocalizedQuantityInput(currentText);
        onStateChange?.(state);
        onChange?.(state.kind === 'valid' ? state.value : undefined);
        if (state.kind === 'valid') updateText(formatLocalizedQuantity(state.value));
        onDraftChange?.(state.kind !== 'valid');

        if (lastCommittedTextRef.current !== currentText) {
            lastCommittedTextRef.current = currentText;
            onCommit?.(state);
        }
    };

    return (
        <Input
            aria-label={ariaLabel}
            role={role}
            aria-invalid={ariaInvalid}
            aria-describedby={ariaDescribedBy}
            placeholder={placeholder}
            inputMode="decimal"
            value={text}
            disabled={disabled}
            readOnly={readOnly}
            suffix={suffix}
            className={className}
            min={min}
            max={max}
            step={step}
            onFocus={() => {
                focusedRef.current = true;
                lastCommittedTextRef.current = null;
                if (value) updateText(formatLocalizedQuantityForEditing(value));
            }}
            onChange={(event) => publish(event.target.value)}
            onBlur={() => {
                focusedRef.current = false;
                commit();
                onBlur?.();
            }}
            onPressEnter={commit}
        />
    );
};
