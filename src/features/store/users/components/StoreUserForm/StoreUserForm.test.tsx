import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StoreUserForm } from './StoreUserForm';

describe('StoreUserForm', () => {
    const completeRequiredFields = async (user: ReturnType<typeof userEvent.setup>) => {
        await user.type(screen.getByLabelText('Nombre'), 'Juan Pérez');
        await user.type(screen.getByLabelText('Email'), 'juan@centra.com');
        await user.click(screen.getByLabelText('Rol'));
        await user.click(screen.getByText('Empleado'));
    };

    test('shows friendly labels and submits the internal role value', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue(undefined);

        render(
            <StoreUserForm
                loading={false}
                isEditing={true}
                onSubmit={onSubmit}
                roleOptions={[
                    { label: 'Empleado', value: 'STORE_USER' },
                    { label: 'Repartidor', value: 'STORE_DRIVER' },
                ]}
            />
        );

        await user.type(screen.getByLabelText('Nombre'), 'Juan Pérez');
        await user.type(screen.getByLabelText('Email'), 'juan@centra.com');
        await user.click(screen.getByLabelText('Rol'));
        expect(await screen.findByText('Empleado')).toBeInTheDocument();
        expect(screen.getByText('Repartidor')).toBeInTheDocument();

        await user.click(screen.getByText('Repartidor'));
        fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

        await waitFor(() => {
            expect(onSubmit).toHaveBeenCalledWith(
                expect.objectContaining({ role: 'STORE_DRIVER' })
            );
        });
    });

    test('omits empty password fields and includes a valid password when editing', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue(undefined);

        render(
            <StoreUserForm
                loading={false}
                isEditing
                onSubmit={onSubmit}
                roleOptions={[{ label: 'Empleado', value: 'STORE_USER' }]}
            />
        );

        await completeRequiredFields(user);
        fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
        await waitFor(() => {
            expect(onSubmit).toHaveBeenCalledWith(expect.not.objectContaining({ password: expect.anything() }));
        });

        await user.type(screen.getByLabelText('Nueva contraseña'), 'secret6');
        await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'secret6');
        fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
        await waitFor(() => {
            expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({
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
        const onSubmit = vi.fn().mockResolvedValue(undefined);

        render(
            <StoreUserForm
                loading={false}
                isEditing
                onSubmit={onSubmit}
                roleOptions={[{ label: 'Empleado', value: 'STORE_USER' }]}
            />
        );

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

        render(
            <StoreUserForm
                loading={false}
                isEditing
                onSubmit={onSubmit}
                roleOptions={[{ label: 'Empleado', value: 'STORE_USER' }]}
            />
        );

        await completeRequiredFields(user);
        fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

        expect(await screen.findByText('Error del servidor.')).toBeInTheDocument();
    });
});
