import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserForm } from './UserForm';

const renderEditingForm = (onSubmit = vi.fn().mockResolvedValue(undefined)) => {
    render(
        <UserForm
            loading={false}
            isEditing
            onSubmit={onSubmit}
            roleOptions={[{ label: 'Administrador de tienda', value: 'STORE_ADMIN' }]}
        />
    );

    return onSubmit;
};

const completeRequiredFields = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText('Nombre'), 'Ana Pérez');
    await user.type(screen.getByLabelText('Email'), 'ana@example.test');
    await user.click(screen.getByLabelText('Rol'));
    await user.click(screen.getByText('Administrador de tienda'));
};

describe('UserForm', () => {
    test('omits empty password fields when editing', async () => {
        const user = userEvent.setup();
        const onSubmit = renderEditingForm();

        await completeRequiredFields(user);
        fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

        await waitFor(() => {
            expect(onSubmit).toHaveBeenCalledWith({
                name: 'Ana Pérez',
                email: 'ana@example.test',
                role: 'STORE_ADMIN',
                is_active: true,
            });
        });
    });

    test('includes a valid new password and confirmation when editing', async () => {
        const user = userEvent.setup();
        const onSubmit = renderEditingForm();

        await completeRequiredFields(user);
        await user.type(screen.getByLabelText('Nueva contraseña'), 'secret6');
        await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'secret6');
        fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

        await waitFor(() => {
            expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
                password: 'secret6',
                password_confirmation: 'secret6',
            }));
        });

        await user.clear(screen.getByLabelText('Nueva contraseña'));
        await user.clear(screen.getByLabelText('Confirmar nueva contraseña'));
        fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
        await waitFor(() => {
            expect(onSubmit).toHaveBeenLastCalledWith(expect.not.objectContaining({ password: expect.anything() }));
        });
    });

    test.each([
        ['short password', 'short', 'short', 'Mínimo 6 caracteres.'],
        ['different confirmation', 'secret6', 'other67', 'Las contraseñas no coinciden.'],
        ['missing confirmation', 'secret6', '', 'La confirmación de contraseña es obligatoria.'],
        ['confirmation without password', '', 'secret6', 'Ingresá una nueva contraseña.'],
    ])('rejects $0 while editing', async (_case, password, confirmation, error) => {
        const user = userEvent.setup();
        const onSubmit = renderEditingForm();

        await completeRequiredFields(user);
        if (password) await user.type(screen.getByLabelText('Nueva contraseña'), password);
        if (confirmation) await user.type(screen.getByLabelText('Confirmar nueva contraseña'), confirmation);
        fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

        expect((await screen.findAllByText(error)).length).toBeGreaterThan(0);
        expect(onSubmit).not.toHaveBeenCalled();
    });

    test('shows a 422 field error returned by the update flow', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockRejectedValue({ errors: { password: ['Error del servidor.'] } });
        renderEditingForm(onSubmit);

        await completeRequiredFields(user);
        fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

        expect(await screen.findByText('Error del servidor.')).toBeInTheDocument();
    });
});
