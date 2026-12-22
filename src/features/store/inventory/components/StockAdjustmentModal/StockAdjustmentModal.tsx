import { useEffect, useMemo, useRef, useState } from 'react';
import { Form, InputNumber, message, notification } from 'antd';
import type { FormInstance } from 'antd';
import { Button } from '@/components/Button';
import Card from '@/components/Card/Card';
import Modal from '@/components/Modal/Modal';
import SelectField from '@/components/SelectField/SelectField';
import Input from '@/components/Input/Input';
import { Checkbox } from '@/components/Checkbox';
import { InventoryMovementsService } from '../../services/inventoryMovements.service';
import type { Product } from '@/features/store/products/interfaces/product.interface';
import type { CreateStockMovementDto } from '../../interfaces/inventory-movement.interface';
import type { ApiError } from '@/interfaces/ApiErrors.interface';
import './StockAdjustmentModal.css';
import type { DecimalString } from '@/types/decimal';
import { formatMoneyInput, normalizeMoneyInput, parseMoneyInput } from '@/utils/moneyInput';
import type { LocalizedQuantityState } from '@/utils/localizedQuantity';
import {
    addDecimalStrings,
    compareDecimalStrings,
    formatQuantityWithUnit,
    isZeroDecimal,
    normalizeDecimalString,
    subtractDecimalStrings,
} from '@/utils/quantity';
import { LocalizedQuantityField } from './LocalizedQuantityField';

interface StockAdjustmentModalProps {
    open: boolean;
    onClose: () => void;
    onSuccess?: (response?: unknown) => void;
    product: Product;
}

interface AdjustmentFormValues {
    type: 'input' | 'output' | 'adjustment';
    quantity?: DecimalString;
    concept: string;
    unit_cost?: string;
    update_product_cost?: boolean;
}

const TYPE_OPTIONS = [
    { label: 'Entrada', value: 'input' },
    { label: 'Salida', value: 'output' },
    { label: 'Ajuste', value: 'adjustment' },
];

const getQuantityValidationMessage = (state: LocalizedQuantityState): string | null => {
    if (state.kind === 'empty') return 'La cantidad es obligatoria.';
    if (state.kind === 'incomplete') return 'Ingresá una cantidad válida.';
    if (state.kind === 'invalid') {
        if (state.reason === 'precision') return 'La cantidad admite hasta 4 decimales.';
        if (state.reason === 'nonPositive') return 'La cantidad debe ser mayor a cero.';
        return 'Ingresá una cantidad válida.';
    }
    if (isZeroDecimal(state.value)) return 'La cantidad debe ser mayor a cero.';

    return null;
};

export const StockAdjustmentModal = ({
    open,
    onClose,
    onSuccess,
    product,
}: StockAdjustmentModalProps) => {
    const onSuccessCb = onSuccess ?? (() => {});
    const [form] = Form.useForm<AdjustmentFormValues>();
    const [loading, setLoading] = useState(false);
    const [quantityState, setQuantityState] = useState<LocalizedQuantityState>({ kind: 'empty' });
    const wasOpen = useRef(false);

    const typeValue = Form.useWatch('type', form);
    const unitCostValue = Form.useWatch('unit_cost', form);
    const conceptValue = Form.useWatch('concept', form);
    // The field emits only canonical values into Form. This is the single
    // source used for preview, validation and submission.
    const quantityValue = form.getFieldValue('quantity') as DecimalString | undefined;

    const stockResultante = useMemo(() => {
        if (!typeValue || !quantityValue || isZeroDecimal(quantityValue)) {
            return product.available_stock;
        }

        if (typeValue === 'input') {
            return addDecimalStrings(product.available_stock, quantityValue);
        }
        if (typeValue === 'output') {
            return subtractDecimalStrings(product.available_stock, quantityValue);
        }
        if (typeValue === 'adjustment') {
            return addDecimalStrings(product.available_stock, quantityValue);
        }
        return product.available_stock;
    }, [typeValue, quantityValue, product.available_stock]);

    const isStockResultanteValid = compareDecimalStrings(stockResultante, '0.0000') >= 0;
    const stockIncreased = compareDecimalStrings(stockResultante, product.available_stock) > 0;
    const stockDecreased = compareDecimalStrings(stockResultante, product.available_stock) < 0;

    const quantityValidationMessage = getQuantityValidationMessage(quantityState);
    const hasConcept = typeof conceptValue === 'string' && conceptValue.trim().length > 0;
    const isSaveDisabled =
        loading ||
        !typeValue ||
        !hasConcept ||
        !!quantityValidationMessage ||
        !isStockResultanteValid ||
        !quantityValue;

    const measurementUnitSymbol = product.stock_measurement_unit?.symbol;
    const isPositiveManualInput =
        (typeValue === 'input' || typeValue === 'adjustment') &&
        !!quantityValue &&
        compareDecimalStrings(quantityValue, '0.0000') > 0;
    const hasUnitCost =
        unitCostValue !== undefined && unitCostValue !== null && unitCostValue !== '';

    const handleQuantityStateChange = (state: LocalizedQuantityState) => {
        form.setFieldValue('quantity', state.kind === 'valid' ? state.value : undefined);
        // This classification is intentionally not a second numeric value; it
        // lets the UI rerender safely while the form remains the value source.
        setQuantityState(state);
    };

    const handleQuantityCommit = (state: LocalizedQuantityState) => {
        const error = getQuantityValidationMessage(state);
        form.setFields([{ name: 'quantity', errors: error ? [error] : [] }]);
    };

    useEffect(() => {
        if (open && !wasOpen.current) {
            form.resetFields();
            setQuantityState({ kind: 'empty' });
        }
        wasOpen.current = open;
    }, [open, form]);

    useEffect(() => {
        if (!isPositiveManualInput || !hasUnitCost) {
            form.setFieldValue('update_product_cost', false);
        }
    }, [form, hasUnitCost, isPositiveManualInput]);

    const handleSubmit = async (values: AdjustmentFormValues) => {
        setLoading(true);
        try {
            const normalizedUnitCost = values.unit_cost
                ? normalizeMoneyInput(values.unit_cost)
                : null;
            const dto: CreateStockMovementDto = {
                product_id: product.id,
                type: values.type,
                quantity: normalizeDecimalString(values.quantity as DecimalString),
                concept: values.concept,
                ...(normalizedUnitCost !== null
                    ? {
                          unit_cost: normalizedUnitCost,
                          update_product_cost: values.update_product_cost === true,
                      }
                    : {}),
            };
            const response = await InventoryMovementsService.create(dto);
            notification.success({ message: 'Stock actualizado correctamente.' });
            onSuccessCb(response);
        } catch (err) {
            const apiError = err as ApiError;
            message.error(apiError.message || 'Error al realizar el ajuste de stock.');
            if (apiError.errors) {
                const fieldErrors = Object.entries(apiError.errors).map(([field, messages]) => ({
                    name: [field],
                    errors: messages,
                }));
                form.setFields(fieldErrors as Parameters<FormInstance['setFields']>[0]);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        if (!loading) {
            onClose();
        }
    };

    return (
        <Modal
            open={open}
            onClose={handleClose}
            title={`Ajustar Stock - ${product.name}`}
            width={480}
            loading={loading}
            footer={
                <div className="stockAdjustmentModalFooter">
                    <Button
                        variant="default"
                        label="Cancelar"
                        action={handleClose}
                        disabled={loading}
                    />
                    <Button
                        variant="primary"
                        label="Guardar"
                        loading={loading}
                        disabled={isSaveDisabled}
                        htmlType="button"
                        action={() => {
                            const formEl = document.getElementById(
                                'stockAdjustmentForm'
                            ) as HTMLFormElement | null;
                            if (formEl) {
                                formEl.dispatchEvent(
                                    new Event('submit', { cancelable: true, bubbles: true })
                                );
                            }
                        }}
                    />
                </div>
            }
            destroyOnClose={false}
        >
            <Card className="stockAdjustmentCard">
                <div className="stockAdjustmentCardRow">
                    <div className="stockAdjustmentCardItem">
                        <span className="stockAdjustmentCardLabel">Stock Actual</span>
                        <span className="stockAdjustmentCardValue">
                            {formatQuantityWithUnit(product.available_stock, measurementUnitSymbol)}
                        </span>
                    </div>
                    <span className="stockAdjustmentCardArrow">→</span>
                    <div className="stockAdjustmentCardItem">
                        <span className="stockAdjustmentCardLabel">Stock Resultante</span>
                        <span
                            className={`stockAdjustmentCardValue ${
                                stockIncreased
                                    ? 'stockAdjustmentCardValue--increased'
                                    : stockDecreased
                                      ? 'stockAdjustmentCardValue--decreased'
                                      : ''
                            }`}
                        >
                            {formatQuantityWithUnit(stockResultante, measurementUnitSymbol)}
                        </span>
                    </div>
                </div>
            </Card>

            {!isStockResultanteValid && (
                <div className="stockAdjustmentError">
                    El stock resultante no puede ser menor a 0.
                </div>
            )}

            <Form
                form={form}
                id="stockAdjustmentForm"
                layout="vertical"
                onFinish={handleSubmit}
                validateTrigger="onBlur"
            >
                <SelectField
                    name="type"
                    label="Tipo de Ajuste"
                    options={TYPE_OPTIONS}
                    rules={[{ required: true, message: 'El tipo de ajuste es obligatorio.' }]}
                />

                <Form.Item
                    name="quantity"
                    label="Cantidad"
                    required
                    getValueFromEvent={(value: DecimalString | undefined) => value}
                    rules={[
                        {
                            validator: () => {
                                return quantityValidationMessage
                                    ? Promise.reject(new Error(quantityValidationMessage))
                                    : Promise.resolve();
                            },
                        },
                    ]}
                >
                    <LocalizedQuantityField
                        key={`${product.id}-${open ? 'open' : 'closed'}`}
                        onStateChange={handleQuantityStateChange}
                        onCommit={handleQuantityCommit}
                        ariaInvalid={!!quantityValidationMessage}
                        ariaDescribedBy={quantityValidationMessage ? 'stock-adjustment-quantity-error' : undefined}
                        unitSymbol={measurementUnitSymbol}
                    />
                </Form.Item>
                {quantityValidationMessage && (
                    <div id="stock-adjustment-quantity-error" className="sr-only" aria-live="polite">
                        {quantityValidationMessage}
                    </div>
                )}

                <Form.Item
                    name="concept"
                    label="Motivo / Concepto"
                    rules={[
                        {
                            required: true,
                            whitespace: true,
                            message: 'El concepto es obligatorio.',
                        },
                    ]}
                    validateTrigger={['onBlur', 'onChange']}
                >
                    <Input placeholder="Ej: Reposición por faltante, Ajuste de inventario..." />
                </Form.Item>

                {isPositiveManualInput && (
                    <>
                        <Form.Item
                            name="unit_cost"
                            label="Precio de costo de las unidades ingresadas"
                            extra="Informalo si conocés el costo de esta mercadería."
                        >
                            <InputNumber<string>
                                stringMode
                                aria-label="Precio de costo de las unidades ingresadas"
                                placeholder="0,00"
                                className="w-full"
                                min="0"
                                precision={2}
                                step="1"
                                prefix="$"
                                inputMode="decimal"
                                formatter={formatMoneyInput}
                                parser={parseMoneyInput}
                            />
                        </Form.Item>

                        <Form.Item
                            name="update_product_cost"
                            valuePropName="checked"
                            hidden={!hasUnitCost}
                            extra="Usa este importe como nuevo costo del producto."
                        >
                            <Checkbox disabled={!hasUnitCost}>
                                Actualizar el precio de costo del producto
                            </Checkbox>
                        </Form.Item>
                    </>
                )}
            </Form>
        </Modal>
    );
};
