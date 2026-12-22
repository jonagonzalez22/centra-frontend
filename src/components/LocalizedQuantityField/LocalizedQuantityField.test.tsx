import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { LocalizedQuantityField } from './LocalizedQuantityField';

const ExternalValueConsumer = () => {
    const [value, setValue] = useState('1.0000');

    return (
        <>
            <button type="button" onClick={() => setValue('2.0000')}>Dos</button>
            <button type="button" onClick={() => setValue('1.0000')}>Uno</button>
            <LocalizedQuantityField ariaLabel="Cantidad externa" value={value} />
        </>
    );
};

test('renders every external controlled value after returning to its initial value', async () => {
    const user = userEvent.setup();
    render(<ExternalValueConsumer />);

    const input = screen.getByRole('textbox', { name: 'Cantidad externa' });
    expect(input).toHaveValue('1');

    await user.click(screen.getByRole('button', { name: 'Dos' }));
    expect(input).toHaveValue('2');

    await user.click(screen.getByRole('button', { name: 'Uno' }));
    expect(input).toHaveValue('1');
});
