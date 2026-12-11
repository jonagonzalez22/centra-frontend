import { formatDiscountPercentage } from './priceList.types';

test.each([
    ['15.00', '15%'],
    ['10.00', '10%'],
    ['8.50', '8,5%'],
    ['7.25', '7,25%'],
    ['12,125', '12,125%'],
])('formats %s as an Argentine percentage label %s', (value, expected) => {
    expect(formatDiscountPercentage(value)).toBe(expected);
});
