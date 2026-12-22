import { render, screen, within } from '@testing-library/react';
import { commercialStockErrorPresentation } from './stockErrorPresentation';

test('uses the structured source for one insufficient stock source, not Laravel summary text', () => {
    const presentation = commercialStockErrorPresentation({
        status: 422,
        message: 'Stock insuficiente para los productos que consumen Jabon Dove x 1/2 litro. (and 1 more error)',
        errors: {
            items: ['Stock insuficiente para los productos que consumen Jabon Dove x 1/2 litro.'],
            stock_sources: ['Jabon Dove x 1/2 litro'],
        },
    });

    expect(presentation).toEqual({
        kind: 'stock',
        title: 'Stock insuficiente de Jabon Dove x 1/2 litro. Revisá las cantidades ingresadas.',
    });
});

test('presents unique insufficient physical sources as a vertical list', () => {
    const presentation = commercialStockErrorPresentation({
        status: 422,
        message: 'Stock insuficiente para los productos que consumen una fuente compartida. (and 2 more errors)',
        errors: {
            items: ['Stock insuficiente para los productos que consumen una fuente compartida.'],
            stock_sources: ['Lavandina Ala', 'Esponja cocina', 'Lavandina Ala'],
        },
    });

    expect(presentation?.title).toBe('Stock insuficiente');
    render(<>{presentation?.description}</>);

    expect(
        screen.getByText('No hay stock suficiente para completar la operación. Revisá la disponibilidad de:')
    ).toBeInTheDocument();
    const sources = screen.getByLabelText('Fuentes de stock insuficiente');
    expect(within(sources).getAllByRole('listitem')).toHaveLength(2);
    expect(sources).toHaveTextContent('Lavandina Ala');
    expect(sources).toHaveTextContent('Esponja cocina');
});

test('keeps commercial errors independent from the structured stock representation', () => {
    const presentation = commercialStockErrorPresentation({
        status: 422,
        message: 'Stock insuficiente. (and 2 more errors)',
        errors: {
            items: ['Stock insuficiente para los productos que consumen Lavandina Ala.'],
            stock_sources: ['Lavandina Ala', 'Esponja cocina'],
            requested_delivery_date: ['La fecha de entrega debe ser igual o posterior a hoy.'],
        },
    });

    render(<>{presentation?.description}</>);

    expect(screen.getByLabelText('Otros errores de la operación')).toHaveTextContent(
        'La fecha de entrega debe ser igual o posterior a hoy.'
    );
    expect(screen.queryByText(/and \d+ more error/)).not.toBeInTheDocument();
});

test('does not reinterpret a 422 unrelated to stock', () => {
    expect(
        commercialStockErrorPresentation({
            status: 422,
            message: 'Error de validación.',
            errors: { requested_delivery_date: ['La fecha de entrega debe ser igual o posterior a hoy.'] },
        })
    ).toBeUndefined();
});
