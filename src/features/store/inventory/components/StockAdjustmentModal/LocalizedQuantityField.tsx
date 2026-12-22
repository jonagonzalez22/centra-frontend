import { LocalizedQuantityField as SharedLocalizedQuantityField } from '@/components/LocalizedQuantityField';
import type { DecimalString } from '@/types/decimal';
import type { LocalizedQuantityState } from '@/utils/localizedQuantity';

interface LocalizedQuantityFieldProps {
    value?: DecimalString;
    onChange?: (value: DecimalString | undefined) => void;
    onBlur?: () => void;
    onStateChange?: (state: LocalizedQuantityState) => void;
    onCommit?: (state: LocalizedQuantityState) => void;
    ariaInvalid?: boolean;
    ariaDescribedBy?: string;
    disabled?: boolean;
    unitSymbol?: string | null;
}

/**
 * Form-bound field for physical quantities. The form receives only canonical
 * DecimalString values; transient localized text stays local to the control.
 */
export const LocalizedQuantityField = ({
    value,
    onChange,
    onBlur,
    onStateChange,
    onCommit,
    ariaInvalid,
    ariaDescribedBy,
    disabled = false,
    unitSymbol,
}: LocalizedQuantityFieldProps) => (
    <SharedLocalizedQuantityField
        value={value}
        onChange={onChange}
        onStateChange={onStateChange}
        onCommit={onCommit}
        onBlur={onBlur}
        ariaLabel="Cantidad del ajuste"
        role="textbox"
        ariaInvalid={ariaInvalid}
        ariaDescribedBy={ariaDescribedBy}
        disabled={disabled}
        suffix={unitSymbol ? <span className="stockAdjustmentQuantityUnit">{unitSymbol}</span> : undefined}
    />
);
