import { Empty, Select } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CommercialProductTable } from '@/components/CommercialProductTable';
import { QuantityInput } from '@/components/QuantityInput';
import { usePOSStore } from '../../stores/usePOSStore';
import type { POSItem } from '../../interfaces/sale.interface';
import type { LocalizedQuantityState } from '@/utils/localizedQuantity';
import { parseLocalizedQuantityInput } from '@/utils/localizedQuantity';
import { addDecimalStrings, compareDecimalStrings, formatQuantityWithUnit, isMultipleOfDecimalStrings, isPositiveDecimal } from '@/utils/quantity';
import { formatDiscountPercentage } from '@/features/store/price-lists/types/priceList.types';
import { formatCurrencyWithCents } from '@/utils/formatters';
import { calculatePOSPhysicalStockAvailability } from '../../utils/posPhysicalStockAvailability';
import '@/components/CommercialProductTable/CommercialProductTable.css';

type POSCartTableItem = Omit<POSItem, 'price' | 'subtotal'> & {
  source: POSItem;
  key: string;
  unit: string;
  price: string;
  subtotal: string;
  total: string;
  discount?: string;
};

export const POSCart: React.FC = () => {
  const items = usePOSStore((s) => s.items);
  const updateQuantity = usePOSStore((s) => s.updateQuantity);
  const removeItem = usePOSStore((s) => s.removeItem);
  const priceLists = usePOSStore((s) => s.available_price_lists);
  const changeItemPriceList = usePOSStore((s) => s.changeItemPriceList);
  const setQuantityDraftError = usePOSStore((s) => s.setQuantityDraftError);
  const invalidQuantityDrafts = usePOSStore((s) => s.invalid_quantity_drafts);
  const stockSourceAvailability = usePOSStore((s) => s.stock_source_availability);
  const [quantityInputs, setQuantityInputs] = useState<Record<string, string>>({});
  const physicalAvailability = useMemo(
    () => calculatePOSPhysicalStockAvailability(items, stockSourceAvailability),
    [items, stockSourceAvailability],
  );
  const physicalLineById = useMemo(
    () => new Map(physicalAvailability.lines.map((line) => [line.line_id, line])),
    [physicalAvailability.lines],
  );

  const quantityError = useCallback((item: POSItem, value: string | null): string | null => {
    if (value === null) return 'Ingresá una cantidad válida.';
    try {
      if (!isPositiveDecimal(value)) {
        return 'La cantidad debe ser mayor a cero.';
      }
      if (!isMultipleOfDecimalStrings(value, item.sale_quantity_step)) {
        return item.sale_quantity_step === '1.0000'
          ? 'Este producto se vende por unidad.'
          : `Este producto se vende en cantidades de ${formatQuantityWithUnit(item.sale_quantity_step, item.stock_measurement_unit_symbol)}.`;
      }
      const physicalLine = physicalLineById.get(item.line_key);
      const maximum = physicalLine?.maximum_commercial_quantity;
      if (maximum === null || maximum === undefined) {
        return 'No hay stock disponible para este producto.';
      }
      if (compareDecimalStrings(value, maximum) > 0) {
        if (!isPositiveDecimal(maximum)) return 'No hay stock disponible para este producto.';
        return `Stock insuficiente. Podés ingresar hasta ${formatQuantityWithUnit(maximum, item.stock_measurement_unit_symbol)}.`;
      }
      return null;
    } catch {
      return 'Ingresá una cantidad válida.';
    }
  }, [physicalLineById]);

  useEffect(() => {
    for (const [lineKey, draft] of Object.entries(quantityInputs)) {
      const item = items.find((candidate) => candidate.line_key === lineKey);
      if (!item) continue;
      const state = parseLocalizedQuantityInput(draft);
      setQuantityDraftError(
        lineKey,
        state.kind === 'valid' ? quantityError(item, state.value) : 'Ingresá una cantidad válida.',
      );
    }
  }, [items, physicalAvailability, quantityError, quantityInputs, setQuantityDraftError]);

  const changeQuantity = (item: POSItem, value: string | null) => {
    const error = quantityError(item, value);
    setQuantityDraftError(item.line_key, error);
    if (error || value === null) {
      return false;
    }
    return updateQuantity(item.line_key, value);
  };

  const handleQuantityStateChange = (item: POSItem, state: LocalizedQuantityState) => {
    const error = state.kind === 'valid'
      ? quantityError(item, state.value)
      : state.kind === 'empty'
        ? 'La cantidad es obligatoria.'
        : state.kind === 'incomplete'
          ? 'Ingresá una cantidad válida.'
          : state.reason === 'precision'
            ? 'La cantidad admite hasta 4 decimales.'
            : 'Ingresá una cantidad válida.';
    setQuantityDraftError(item.line_key, error);
  };

  const changePriceList = (item: POSItem, value: string) => {
    const selectedList = priceLists.find((list) => list.id === value);
    const nextLineKey = `${item.product_id}:${selectedList?.id ?? 'common'}`;
    changeItemPriceList(
      item.line_key,
      selectedList?.id ?? null,
      selectedList?.name ?? null,
      Number(selectedList?.discount_percentage ?? 0),
    );
    setQuantityInputs((current) => {
      const next = { ...current };
      delete next[item.line_key];
      delete next[nextLineKey];
      return next;
    });
    setQuantityDraftError(item.line_key, null);
    setQuantityDraftError(nextLineKey, null);
  };

  const priceListSelector = (
    record: POSItem,
    className = 'w-full max-w-[170px]',
    size: 'small' | 'middle' = 'small'
  ) => (
    <Select
      aria-label={`Lista de precios de ${record.name}`}
      size={size}
      value={record.price_list_id ?? '__common__'}
      className={className}
      options={[
        { value: '__common__', label: 'Común' },
        ...priceLists.map((list) => ({
          value: list.id,
          label: `${list.name} · ${formatDiscountPercentage(list.discount_percentage)}`,
        })),
      ]}
      onChange={(value) => changePriceList(record, value)}
    />
  );

  const quantityInput = (record: POSItem, className: string, unitClassName: string) => {
    const effectiveQuantity = quantityInputs[record.line_key] || record.quantity;
    const dynamicMaximum = physicalLineById.get(record.line_key)?.maximum_commercial_quantity ?? null;
    const canDecrease = compareDecimalStrings(effectiveQuantity, record.sale_quantity_step) > 0;
    const nextQuantity = addDecimalStrings(effectiveQuantity, record.sale_quantity_step);
    const canIncrease = dynamicMaximum !== null &&
      physicalAvailability.is_sufficient === true &&
      compareDecimalStrings(nextQuantity, dynamicMaximum) <= 0;
    const stepQuantity = (value: string, direction: 1 | -1) => {
      const nextValue = addDecimalStrings(value, direction === 1 ? record.sale_quantity_step : `-${record.sale_quantity_step}`);
      if (!changeQuantity(record, nextValue)) return;
      setQuantityInputs((current) => {
        const next = { ...current };
        delete next[record.line_key];
        return next;
      });
    };

    return <div>
      <QuantityInput
      ariaLabel={`Cantidad de ${record.name}`}
      value={quantityInputs[record.line_key] ?? record.quantity}
      min={record.sale_quantity_step}
      max={dynamicMaximum ?? undefined}
      step={record.sale_quantity_step}
      onChange={(value) => setQuantityInputs((current) => ({ ...current, [record.line_key]: value ?? '' }))}
      onStateChange={(state) => handleQuantityStateChange(record, state)}
      onCommit={(state) => {
        if (state.kind !== 'valid' || !changeQuantity(record, state.value)) return;
        setQuantityInputs((current) => {
          const next = { ...current };
          delete next[record.line_key];
          return next;
        });
      }}
      onDecrease={(value) => stepQuantity(value, -1)}
      onIncrease={(value) => stepQuantity(value, 1)}
      decreaseAriaLabel={`Reducir cantidad de ${record.name}`}
      increaseAriaLabel={`Aumentar cantidad de ${record.name}`}
      decreaseDisabled={!canDecrease}
      increaseDisabled={!canIncrease}
      unitSymbol={record.stock_measurement_unit_symbol}
      unitClassName={unitClassName}
      className={className}
      />
      {invalidQuantityDrafts[record.line_key] && (
        <div className="mt-1 text-xs text-red-600" role="alert">
          {invalidQuantityDrafts[record.line_key]}
        </div>
      )}
    </div>;
  };

  if (items.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center py-12">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={(
            <div className="space-y-1">
              <div className="text-sm text-gray-600">No hay productos en el carrito</div>
              <div className="text-xs text-gray-400">Buscá un producto para comenzar la venta.</div>
            </div>
          )}
        />
      </div>
    );
  }

  const tableItems: POSCartTableItem[] = items.map((item) => ({
      ...item,
      source: item,
      key: item.line_key,
      unit: item.stock_measurement_unit_symbol ?? '',
      price: formatCurrencyWithCents(Number(item.price)),
      subtotal: formatCurrencyWithCents(item.subtotal),
      total: formatCurrencyWithCents(Math.max(0, item.subtotal - item.discount_amount)),
      discount: item.discount_amount > 0 ? formatCurrencyWithCents(item.discount_amount) : undefined,
    }));

  return <CommercialProductTable<POSCartTableItem>
    items={tableItems}
    renderPriceList={(item, className, size) => priceListSelector(item.source, className, size)}
    renderQuantity={(item, className, unitClassName) => quantityInput(item.source, className, unitClassName)}
    onRemove={(item) => removeItem(item.source.line_key)}
    desktopTestId="pos-cart-desktop"
    mobileTestId="pos-cart-mobile"
    verticalScroll
  />;
};
