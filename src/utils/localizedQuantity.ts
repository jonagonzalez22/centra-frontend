import type { DecimalString } from '@/types/decimal';
import { formatQuantityForDisplay, normalizeDecimalString } from '@/utils/quantity';

export type LocalizedQuantityState =
    | { kind: 'empty' }
    | { kind: 'incomplete' }
    | { kind: 'invalid'; reason: 'format' | 'precision' | 'nonPositive' }
    | { kind: 'valid'; value: DecimalString };

/**
 * Parses a user-entered physical quantity using the Argentine convention.
 *
 * A single point is thousands grouping only when it has the exact Argentine
 * grouping structure (for example, `1.500`). Otherwise it is a decimal point
 * when the decimal structure is valid (for example, `1.5`). Canonical
 * DecimalString values must bypass this parser and be handled by arithmetic
 * utilities directly.
 */
export function parseLocalizedQuantityInput(value: string | null | undefined): LocalizedQuantityState {
    if (value === null || value === undefined || value === '') return { kind: 'empty' };

    const raw = value.trim();
    if (raw === '') return { kind: 'empty' };
    if (raw !== value || /\s/.test(raw)) return invalid('format');
    if (raw.startsWith('-')) return invalid('nonPositive');

    if (raw.includes(',')) {
        if (raw.split(',').length !== 2) return invalid('format');

        const [integerPart, fractionalPart] = raw.split(',');
        if (fractionalPart === '') return isLocalizedInteger(integerPart)
            ? { kind: 'incomplete' }
            : invalid('format');
        if (!isLocalizedInteger(integerPart)) return invalid('format');
        if (!/^\d+$/.test(fractionalPart)) return invalid('format');
        if (fractionalPart.length > 4) {
            return invalid('precision');
        }

        return valid(`${integerPart.replace(/\./g, '')}.${fractionalPart}`);
    }

    if (raw.endsWith('.')) {
        return /^\d+\.$/.test(raw) ? { kind: 'incomplete' } : invalid('format');
    }

    if (/^\d+$/.test(raw)) return valid(raw);

    const pointCount = raw.split('.').length - 1;
    if (pointCount > 1) {
        return /^\d{1,3}(?:\.\d{3})+$/.test(raw)
            ? valid(raw.replace(/\./g, ''))
            : invalid('format');
    }

    if (isSimpleThousandsGroup(raw)) return valid(raw.replace('.', ''));

    const decimalMatch = raw.match(/^(\d+)\.(\d+)$/);
    if (decimalMatch) {
        return decimalMatch[2].length <= 4 ? valid(raw) : invalid('precision');
    }

    return invalid('format');
}

/** Formats a canonical DecimalString for a blurred/read-only Argentine UI. */
export function formatLocalizedQuantity(value: DecimalString): string {
    return formatQuantityForDisplay(value);
}

/** Formats a canonical value for editing without thousands grouping. */
export function formatLocalizedQuantityForEditing(value: DecimalString): string {
    const normalized = normalizeDecimalString(value);
    const [integer, fraction] = normalized.split('.');
    const trimmedFraction = fraction.replace(/0+$/, '');

    return trimmedFraction ? `${integer},${trimmedFraction}` : integer;
}

function isLocalizedInteger(value: string): boolean {
    return /^\d+$/.test(value) || /^\d{1,3}(?:\.\d{3})+$/.test(value);
}

function isSimpleThousandsGroup(value: string): boolean {
    return /^[1-9]\d{0,2}\.\d{3}$/.test(value);
}

function invalid(reason: Extract<LocalizedQuantityState, { kind: 'invalid' }>['reason']): LocalizedQuantityState {
    return { kind: 'invalid', reason };
}

function valid(value: string): LocalizedQuantityState {
    return { kind: 'valid', value: normalizeDecimalString(value) };
}
