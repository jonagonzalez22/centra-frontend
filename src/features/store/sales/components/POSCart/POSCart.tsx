import { Empty, Select, message } from 'antd';
import { useState } from 'react';
import { CommercialProductTable } from '@/components/CommercialProductTable';
import { QuantityInput } from '@/components/QuantityInput';
import { usePOSStore } from '../../stores/usePOSStore';
import type { POSItem } from '../../interfaces/sale.interface';
import { addDecimalStrings, compareDecimalStrings, formatQuantityWithUnit, isMultipleOfDecimalStrings, isPositiveDecimal } from '@/utils/quantity';
import { formatDiscountPercentage } from '@/features/store/price-lists/types/priceList.types';
import { formatCurrencyWithCents } from '@/utils/formatters';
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
  const [quantityInputs, setQuantityInputs] = useState<Record<string, string>>({});

  const changeQuantity = (item: POSItem, value: string | null) => {
    if (value === null) return;
    try {
      if (!isPositiveDecimal(value) || !isMultipleOfDecimalStrings(value, item.sale_quantity_step)) {
        message.error(item.sale_quantity_step === '1.0000'
          ? 'Este producto se vende por unidad.'
          : `Este producto se vende en cantidades de ${formatQuantityWithUnit(item.sale_quantity_step, item.stock_measurement_unit_symbol)}.`);
        return;
      }
      if (compareDecimalStrings(value, item.commercial_available_quantity) > 0) {
        message.error(`Disponible: ${formatQuantityWithUnit(item.commercial_available_quantity, item.stock_measurement_unit_symbol)}.`);
        return;
      }
      updateQuantity(item.line_key, value);
    } catch {
      message.error('Ingresá una cantidad válida.');
    }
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
    const canDecrease = compareDecimalStrings(record.quantity, record.sale_quantity_step) > 0;
    const nextQuantity = addDecimalStrings(record.quantity, record.sale_quantity_step);
    const canIncrease = compareDecimalStrings(nextQuantity, record.commercial_available_quantity) <= 0;

    return <QuantityInput
      ariaLabel={`Cantidad de ${record.name}`}
      value={quantityInputs[record.line_key] ?? record.quantity}
      min={record.sale_quantity_step}
      max={record.commercial_available_quantity}
      step={record.sale_quantity_step}
      onChange={(value) => setQuantityInputs((current) => ({ ...current, [record.line_key]: value ?? '' }))}
      onCommit={() => {
        changeQuantity(record, quantityInputs[record.line_key] ?? record.quantity);
        setQuantityInputs((current) => {
          const next = { ...current };
          delete next[record.line_key];
          return next;
        });
      }}
      onDecrease={() => changeQuantity(record, addDecimalStrings(record.quantity, `-${record.sale_quantity_step}`))}
      onIncrease={() => changeQuantity(record, nextQuantity)}
      decreaseAriaLabel={`Reducir cantidad de ${record.name}`}
      increaseAriaLabel={`Aumentar cantidad de ${record.name}`}
      decreaseDisabled={!canDecrease}
      increaseDisabled={!canIncrease}
      unitSymbol={record.stock_measurement_unit_symbol}
      unitClassName={unitClassName}
      className={className}
    />;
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
