import {
    formatLocalizedQuantity,
    formatLocalizedQuantityForEditing,
    parseLocalizedQuantityInput,
} from './localizedQuantity';

describe('localized physical quantity input', () => {
    it.each([
        ['1', '1.0000'],
        ['10', '10.0000'],
        ['100', '100.0000'],
        ['999', '999.0000'],
        ['1000', '1000.0000'],
        ['1500', '1500.0000'],
        ['10000', '10000.0000'],
        ['1000000', '1000000.0000'],
        ['1.5', '1.5000'],
        ['1.50', '1.5000'],
        ['1.500', '1500.0000'],
        ['1.5000', '1.5000'],
        ['12.5', '12.5000'],
        ['12.50', '12.5000'],
        ['12.500', '12500.0000'],
        ['123.5', '123.5000'],
        ['123.45', '123.4500'],
        ['123.456', '123456.0000'],
        ['1,5', '1.5000'],
        ['1,500', '1.5000'],
        ['0,5', '0.5000'],
        ['0,125', '0.1250'],
        ['0,0001', '0.0001'],
        ['1,2345', '1.2345'],
        ['1500,5', '1500.5000'],
        ['1500,1250', '1500.1250'],
        ['1.500', '1500.0000'],
        ['1.500,5', '1500.5000'],
        ['1.000.000,125', '1000000.1250'],
        ['1500.5', '1500.5000'],
        ['0.125', '0.1250'],
        ['0.0001', '0.0001'],
        ['1500.125', '1500.1250'],
        ['1.000.000', '1000000.0000'],
        ['1.000.000,5', '1000000.5000'],
    ])('normalizes %s without numeric conversion', (input, expected) => {
        expect(parseLocalizedQuantityInput(input)).toEqual({ kind: 'valid', value: expected });
    });

    it('keeps canonical values separate from localized input parsing', () => {
        expect(formatLocalizedQuantity('1500.5000')).toBe('1.500,5');
        expect(formatLocalizedQuantityForEditing('1500.5000')).toBe('1500,5');
        expect(formatLocalizedQuantityForEditing('0.1250')).toBe('0,125');
    });

    it.each(['', '   ', null, undefined])('recognizes empty input %s', (input) => {
        expect(parseLocalizedQuantityInput(input)).toEqual({ kind: 'empty' });
    });

    it.each(['1,', '1.', '0,', '0.'])('recognizes incomplete input %s', (input) => {
        expect(parseLocalizedQuantityInput(input)).toEqual({ kind: 'incomplete' });
    });

    it.each([
        '1.23.456',
        '1.50,5',
        '1,2,3',
        '1.23.456',
        '1 000',
        '1e3',
    ])('rejects malformed or ambiguous input %s', (input) => {
        expect(parseLocalizedQuantityInput(input)).toMatchObject({ kind: 'invalid' });
    });

    it.each(['1,23456', '1.23456'])('reports excess decimal precision for %s', (input) => {
        expect(parseLocalizedQuantityInput(input)).toEqual({ kind: 'invalid', reason: 'precision' });
    });

    it.each(['-1', '-1.5'])('reports non-positive text for %s', (input) => {
        expect(parseLocalizedQuantityInput(input)).toEqual({ kind: 'invalid', reason: 'nonPositive' });
    });

    it('round-trips valid values through localized display without changing magnitude', () => {
        for (const value of ['1000.0000', '1500.5000', '0.1250', '1000000.1250']) {
            const parsed = parseLocalizedQuantityInput(formatLocalizedQuantity(value));
            expect(parsed).toEqual({ kind: 'valid', value });
        }
    });
});
