import { Empty, Input, Spin } from 'antd';
import { Search } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import type { CommercialProductSearchItem } from '@/features/store/orders/interfaces/commercial-product.interface';

type Props = {
    query: string;
    loading: boolean;
    open: boolean;
    results: CommercialProductSearchItem[];
    activeIndex: number;
    onQueryChange: (value: string) => void;
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
    onSelect: (product: CommercialProductSearchItem) => void;
};

/** POS-style presentation only; BudgetEditor owns catalogue and business state. */
export const BudgetProductSearch = ({
    query,
    loading,
    open,
    results,
    activeIndex,
    onQueryChange,
    onKeyDown,
    onSelect,
}: Props) => (
    <div className="relative">
        <Spin spinning={loading} size="small">
            <Input
                allowClear
                size="large"
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
                onKeyDown={onKeyDown}
                prefix={<Search size={16} className="text-gray-400" />}
                placeholder="Buscar producto por nombre, SKU o código de barras..."
            />
        </Spin>
        {open && (
            <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                {results.length ? (
                    results.map((product, index) => (
                        <button
                            type="button"
                            key={product.id}
                            className={`flex w-full items-center justify-between px-4 py-3 text-left ${index === activeIndex ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
                            onMouseDown={(event) => {
                                event.preventDefault();
                                onSelect(product);
                            }}
                        >
                            <span className="min-w-0">
                                <span className="block truncate text-sm font-medium">
                                    {product.name}
                                </span>
                                <span className="text-xs text-gray-500">{product.sku}</span>
                            </span>
                            <span className="ml-3 shrink-0 text-xs text-gray-500">
                                {product.stock_measurement_unit?.symbol}
                            </span>
                        </button>
                    ))
                ) : (
                    <Empty
                        className="py-3"
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Sin resultados"
                    />
                )}
            </div>
        )}
    </div>
);
