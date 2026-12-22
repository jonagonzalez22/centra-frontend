import { calculatePhysicalStockAvailability, type PhysicalStockAvailabilityLine } from './physicalStockAvailability';
import { addDecimalStrings } from '@/utils/quantity';

const availability = { 'source-A': '10000.1250' };
const bulk = (quantity: string): PhysicalStockAvailabilityLine => ({
    line_id: 'bulk', commercial_product_id: 'bulk-product', stock_source_id: 'source-A',
    commercial_quantity: quantity, sale_quantity_step: '0.5000', stock_consumption_quantity: '1.0000',
});
const bottle = (quantity: string): PhysicalStockAvailabilityLine => ({
    line_id: 'bottle', commercial_product_id: 'bottle-product', stock_source_id: 'source-A',
    commercial_quantity: quantity, sale_quantity_step: '1.0000', stock_consumption_quantity: '0.1250',
});

describe('calculatePhysicalStockAvailability', () => {
    it.each([
        ['A', [bulk('10000.0000'), bottle('1.0000')], true, '0.0000'],
        ['B', [bulk('10000.0000'), bottle('2.0000')], false, '-0.1250'],
        ['C', [bulk('9999.5000'), bottle('5.0000')], true, '0.0000'],
        ['D', [bulk('9999.5000'), bottle('6.0000')], false, '-0.1250'],
        ['E', [bulk('9999.0000'), bottle('9.0000')], true, '0.0000'],
        ['F', [bulk('9999.0000'), bottle('10.0000')], false, '-0.1250'],
        ['G', [bottle('80001.0000')], true, '0.0000'],
        ['H', [bottle('80001.0000'), bulk('0.5000')], false, '-0.5000'],
    ])('resolves matrix %s using shared physical stock', (_scenario, lines, sufficient, remaining) => {
        const result = calculatePhysicalStockAvailability(lines, availability);
        expect(result.is_sufficient).toBe(sufficient);
        expect(result.sources[0]).toMatchObject({ accumulated_consumption: sufficient ? '10000.1250' : expect.any(String), remaining_stock: remaining });
        expect(result.sources[0].excess_stock).toBe(sufficient ? '0.0000' : remaining === '-0.5000' ? '0.5000' : '0.1250');
    });

    it('updates individual maxima after reduction or removal without counting the line twice', () => {
        expect(calculatePhysicalStockAvailability([bulk('10000.0000'), bottle('1.0000')], availability).lines[1].maximum_commercial_quantity).toBe('1.0000');
        expect(calculatePhysicalStockAvailability([bulk('9999.5000'), bottle('1.0000')], availability).lines[1].maximum_commercial_quantity).toBe('5.0000');
        expect(calculatePhysicalStockAvailability([bottle('1.0000')], availability).lines[0].maximum_commercial_quantity).toBe('80001.0000');
    });

    it('is independent from line order', () => {
        const direct = calculatePhysicalStockAvailability([bulk('9999.0000'), bottle('9.0000')], availability);
        const reversed = calculatePhysicalStockAvailability([bottle('9.0000'), bulk('9999.0000')], availability);
        expect(reversed.sources).toEqual(direct.sources);
        expect(reversed.lines.sort((a, b) => a.line_id.localeCompare(b.line_id))).toEqual(
            direct.lines.sort((a, b) => a.line_id.localeCompare(b.line_id)),
        );
    });

    it('calculates individual maxima for four commercial products sharing a source', () => {
        const lines: PhysicalStockAvailabilityLine[] = [
            bulk('9990.0000'), bottle('5.0000'),
            { line_id: 'bottle-500', commercial_product_id: 'bottle-500', stock_source_id: 'source-A', commercial_quantity: '3.0000', sale_quantity_step: '1.0000', stock_consumption_quantity: '0.5000' },
            { line_id: 'container', commercial_product_id: 'container', stock_source_id: 'source-A', commercial_quantity: '1.0000', sale_quantity_step: '1.0000', stock_consumption_quantity: '5.0000' },
        ];
        const result = calculatePhysicalStockAvailability(lines, availability);
        expect(result.sources[0]).toMatchObject({ accumulated_consumption: '9997.1250', remaining_stock: '3.0000', is_sufficient: true });
        expect(Object.fromEntries(result.lines.map((line) => [line.line_id, line.maximum_commercial_quantity]))).toEqual({ bulk: '9993.0000', bottle: '29.0000', 'bottle-500': '9.0000', container: '1.0000' });
        expect(Object.fromEntries(result.lines.map((line) => [line.line_id, line.can_increment]))).toEqual({ bulk: true, bottle: true, 'bottle-500': true, container: false });
        for (const lineResult of result.lines) {
            const line = lines.find(({ line_id }) => line_id === lineResult.line_id)!;
            const maximum = lineResult.maximum_commercial_quantity!;
            const atMaximum = lines.map((candidate) => candidate.line_id === line.line_id ? { ...candidate, commercial_quantity: maximum } : candidate);
            const oneStepFurther = lines.map((candidate) => candidate.line_id === line.line_id ? { ...candidate, commercial_quantity: addDecimalStrings(maximum, line.sale_quantity_step) } : candidate);
            expect(calculatePhysicalStockAvailability(atMaximum, availability).is_sufficient).toBe(true);
            expect(calculatePhysicalStockAvailability(oneStepFurther, availability).is_sufficient).toBe(false);
        }
    });

    it('keeps sources independent and distinguishes invalid data from stock insufficiency', () => {
        const lines = [
            bulk('1.0000'),
            { ...bottle('1.0000'), line_id: 'other', stock_source_id: 'source-B' },
            { ...bottle('1.0000'), line_id: 'missing', stock_source_id: null },
        ];
        const result = calculatePhysicalStockAvailability(lines, { 'source-A': '1.0000', 'source-B': '1.0000' });
        expect(result.sources).toHaveLength(2);
        expect(result.has_invalid_data).toBe(true);
        expect(result.is_sufficient).toBeNull();
        expect(result.lines[2].issues).toContain('missing_stock_source');
    });

    it('uses the supplied post-reservation availability and keeps price-list lines distinct', () => {
        const result = calculatePhysicalStockAvailability([
            { ...bottle('1.0000'), line_id: 'bottle-list-a' },
            { ...bottle('1.0000'), line_id: 'bottle-list-b' },
        ], { 'source-A': '0.1250' });
        expect(result.sources[0]).toMatchObject({ accumulated_consumption: '0.2500', excess_stock: '0.1250', is_sufficient: false });
        expect(result.lines).toHaveLength(2);
    });

    it('supports the admitted DECIMAL(18,4) upper boundary exactly', () => {
        const result = calculatePhysicalStockAvailability([
            { ...bulk('99999999999999.9999'), sale_quantity_step: '0.0001' },
        ], { 'source-A': '99999999999999.9999' });
        expect(result.is_sufficient).toBe(true);
        expect(result.sources[0].remaining_stock).toBe('0.0000');
    });

    it('rejects invalid, duplicate and imprecise lines without mutating inputs', () => {
        const lines = [
            { ...bottle('1.0000'), line_id: 'same', stock_consumption_quantity: '0.0000' },
            { ...bottle('1.0000'), line_id: 'same' },
            { ...bottle('0.1250'), line_id: 'precision', sale_quantity_step: '0.1250', stock_consumption_quantity: '0.1250' },
        ];
        const before = structuredClone(lines);
        const result = calculatePhysicalStockAvailability(lines, availability);
        expect(lines).toEqual(before);
        expect(result.has_invalid_data).toBe(true);
        expect(result.lines[0].issues).toContain('invalid_stock_consumption_quantity');
        expect(result.lines[1].issues).toContain('duplicate_line_id');
        expect(result.lines[2].issues).toContain('physical_consumption_exceeds_precision');
    });

    it('reports a temporary excess but still permits recovery through quantity reduction or removal', () => {
        const exceeded = calculatePhysicalStockAvailability([bulk('10000.0000'), bottle('2.0000')], availability);
        expect(exceeded.exceeded_stock_source_ids).toEqual(['source-A']);
        expect(exceeded.lines[0].can_increment).toBe(false);
        expect(exceeded.lines[1].can_increment).toBe(false);
        expect(calculatePhysicalStockAvailability([bulk('10000.0000'), bottle('1.0000')], availability).is_sufficient).toBe(true);
        expect(calculatePhysicalStockAvailability([bottle('80001.0000')], availability).is_sufficient).toBe(true);
    });
});
