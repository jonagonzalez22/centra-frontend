import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { QuantityInput } from './QuantityInput';
import { addDecimalStrings, compareDecimalStrings } from '@/utils/quantity';

const renderInput = (overrides: Partial<React.ComponentProps<typeof QuantityInput>> = {}) => {
    const props: React.ComponentProps<typeof QuantityInput> = {
        value: '1.5000',
        ariaLabel: 'Cantidad de prueba',
        onChange: vi.fn(),
        onCommit: vi.fn(),
        min: '0.0001',
        max: '9999999.0000',
        step: '0.5000',
        ...overrides,
    };
    const rendered = render(<QuantityInput {...props} />);
    return { props, ...rendered };
};

const ControlledQuantityInput = ({
    initialValue,
    min,
    max,
    step,
}: Pick<React.ComponentProps<typeof QuantityInput>, 'min' | 'max' | 'step'> & { initialValue: string }) => {
    const [value, setValue] = useState(initialValue);
    const increment = (base: string, direction: 1 | -1) => {
        setValue(addDecimalStrings(base, direction === 1 ? step ?? '1.0000' : `-${step ?? '1.0000'}`));
    };
    const nextValue = addDecimalStrings(value, step ?? '1.0000');

    return (
        <QuantityInput
            value={value}
            ariaLabel="Cantidad controlada"
            min={min}
            max={max}
            step={step}
            onChange={(nextValue) => {
                if (nextValue) setValue(nextValue);
            }}
            onCommit={(state) => {
                if (state.kind === 'valid') setValue(state.value);
            }}
            onDecrease={(base) => increment(base, -1)}
            onIncrease={(base) => increment(base, 1)}
            decreaseDisabled={!!min && compareDecimalStrings(value, min) <= 0}
            increaseDisabled={!!max && compareDecimalStrings(nextValue, max) > 0}
        />
    );
};

test('keeps localized text while editing and commits its canonical magnitude', () => {
    const { props } = renderInput();
    const input = screen.getByRole('spinbutton', { name: 'Cantidad de prueba' });

    fireEvent.focus(input);
    expect(input).toHaveValue('1,5');
    fireEvent.change(input, { target: { value: '1.500' } });
    expect(input).toHaveValue('1.500');
    expect(props.onChange).toHaveBeenLastCalledWith('1500.0000');

    fireEvent.blur(input);
    expect(props.onCommit).toHaveBeenCalledWith({ kind: 'valid', value: '1500.0000' });
    expect(input).toHaveValue('1.500');
});

test('does not commit an incomplete quantity as the previous canonical value', () => {
    const { props } = renderInput();
    const input = screen.getByRole('spinbutton', { name: 'Cantidad de prueba' });

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '1,' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(props.onChange).toHaveBeenLastCalledWith(null);
    expect(props.onCommit).toHaveBeenCalledWith({ kind: 'incomplete' });
});

test('uses the current valid draft for a stepper and blocks only incomplete or invalid text', () => {
    const onIncrease = vi.fn();
    renderInput({ onIncrease });
    const input = screen.getByRole('spinbutton', { name: 'Cantidad de prueba' });
    const increase = screen.getByRole('button', { name: 'Aumentar cantidad' });

    fireEvent.click(increase);
    expect(onIncrease).toHaveBeenCalledTimes(1);

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '1,25' } });
    expect(increase).toBeEnabled();
    fireEvent.click(increase);
    expect(onIncrease).toHaveBeenLastCalledWith('1.2500');

    fireEvent.change(input, { target: { value: '1,' } });
    expect(increase).toBeDisabled();
});

test('does not reinterpret a canonical backend value when focused repeatedly', () => {
    renderInput({ value: '1.5000' });
    const input = screen.getByRole('spinbutton', { name: 'Cantidad de prueba' });

    fireEvent.focus(input);
    fireEvent.blur(input);
    fireEvent.focus(input);
    expect(input).toHaveValue('1,5');
});

test('uses each controlled external update as the next step base', () => {
    const onIncrease = vi.fn();
    const onDecrease = vi.fn();
    const { props, rerender } = renderInput({ value: '1.0000', onIncrease, onDecrease, step: '1.0000' });
    const increase = screen.getByRole('button', { name: 'Aumentar cantidad' });
    const decrease = screen.getByRole('button', { name: 'Reducir cantidad' });

    fireEvent.click(increase);
    expect(onIncrease).toHaveBeenLastCalledWith('1.0000');
    props.value = '10.0000';
    rerender(<QuantityInput {...props} />);
    fireEvent.click(increase);
    expect(onIncrease).toHaveBeenLastCalledWith('10.0000');

    props.value = '25.0000';
    rerender(<QuantityInput {...props} />);
    fireEvent.click(decrease);
    expect(onDecrease).toHaveBeenLastCalledWith('25.0000');
});

test.each([
    ['1.0000', '1.0000', '5.0000', '1.0000', ['2', '3', '4', '5'], ['4', '3', '2', '1']],
    ['0.5000', '0.5000', '2.0000', '0.5000', ['1', '1,5', '2'], ['1,5', '1', '0,5']],
    ['0.1250', '0.1250', '0.3750', '0.1250', ['0,25', '0,375'], ['0,25', '0,125']],
])(
    'renders every controlled step in the %s sequence',
    async (initialValue, min, max, step, increases, decreases) => {
        const user = userEvent.setup();
        render(<ControlledQuantityInput initialValue={initialValue} min={min} max={max} step={step} />);

        const input = screen.getByRole('spinbutton', { name: 'Cantidad controlada' });
        const increase = screen.getByRole('button', { name: 'Aumentar cantidad' });
        const decrease = screen.getByRole('button', { name: 'Reducir cantidad' });

        for (const expected of increases) {
            await user.click(increase);
            expect(input).toHaveValue(expected);
        }
        expect(increase).toBeDisabled();

        for (const expected of decreases) {
            await user.click(decrease);
            expect(input).toHaveValue(expected);
        }
        expect(decrease).toBeDisabled();
    },
);

test('uses a manual draft as the immediate base for both controlled step directions', async () => {
    const user = userEvent.setup();
    render(<ControlledQuantityInput initialValue="1.0000" min="1.0000" max="20.0000" step="1.0000" />);

    const input = screen.getByRole('spinbutton', { name: 'Cantidad controlada' });
    const increase = screen.getByRole('button', { name: 'Aumentar cantidad' });
    const decrease = screen.getByRole('button', { name: 'Reducir cantidad' });

    await user.click(input);
    await user.clear(input);
    await user.type(input, '10');
    await user.click(increase);
    expect(input).toHaveValue('11');

    await user.click(input);
    await user.clear(input);
    await user.type(input, '10');
    await user.click(decrease);
    expect(input).toHaveValue('9');
});

