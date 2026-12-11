import { budgetStatusLabel, priceListSnapshotLabel, revisionStatusLabel } from './budgetPresentation';

test('translates commercial and version statuses without changing API values', () => {
    expect(budgetStatusLabel('draft')).toBe('Borrador');
    expect(budgetStatusLabel('issued')).toBe('Emitido');
    expect(revisionStatusLabel('draft')).toBe('En preparación');
    expect(revisionStatusLabel('superseded')).toBe('Reemplazada');
});

test('formats historical price-list snapshots with localized percentages', () => {
    expect(priceListSnapshotLabel(null, '0.00', null)).toBe('Común');
    expect(priceListSnapshotLabel('Distribuidor', '15.00', 'list-1')).toBe('Distribuidor · 15%');
    expect(priceListSnapshotLabel('Revendedor', '8.50', 'list-2')).toBe('Revendedor · 8,5%');
});
