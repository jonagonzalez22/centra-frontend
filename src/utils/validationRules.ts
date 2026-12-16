import type { Rule } from 'antd/es/form';

export const emailRules = (): Rule[] => [
    { required: true, message: 'El email es obligatorio.' },
    { type: 'email', message: 'Formato de email inválido.' },
];

export const passwordRules = (min = 8): Rule[] => [
    { required: true, message: 'La contraseña es obligatoria.' },
    { min, message: `Mínimo ${min} caracteres.` },
];

export const confirmPasswordRules = (): Rule[] => [
    { required: true, message: 'La confirmación de contraseña es obligatoria.' },
    ({ getFieldValue }) => ({
        validator: (_, value) => {
            if (!value || getFieldValue('password') === value) {
                return Promise.resolve();
            }
            return Promise.reject(new Error('Las contraseñas no coinciden.'));
        },
    }),
];

export const optionalPasswordRules = (min = 6): Rule[] => [
    ({ getFieldValue }) => ({
        validator: (_, value: string | undefined) => {
            if (!value) {
                return getFieldValue('password_confirmation')
                    ? Promise.reject(new Error('Ingresá una nueva contraseña.'))
                    : Promise.resolve();
            }

            return value.length >= min
                ? Promise.resolve()
                : Promise.reject(new Error(`Mínimo ${min} caracteres.`));
        },
    }),
];

export const optionalConfirmPasswordRules = (): Rule[] => [
    ({ getFieldValue }) => ({
        validator: (_, value: string | undefined) => {
            const password = getFieldValue('password') as string | undefined;

            if (!password && !value) return Promise.resolve();
            if (!password) return Promise.reject(new Error('Ingresá una nueva contraseña.'));
            if (!value) return Promise.reject(new Error('La confirmación de contraseña es obligatoria.'));
            if (password !== value) return Promise.reject(new Error('Las contraseñas no coinciden.'));

            return Promise.resolve();
        },
    }),
];

export const storeNameRules = (): Rule[] => [
    { required: true, message: 'El nombre de tienda es obligatorio.' },
    { min: 3, message: 'Mínimo 3 caracteres.' },
    { max: 100, message: 'Máximo 100 caracteres.' },
];

export const storePhoneRules = (): Rule[] => [
    { required: true, message: 'El teléfono es obligatorio.' },
    { pattern: /^\+?[0-9\s-]{8,20}$/, message: 'Formato de teléfono inválido.' },
];

export const roleRules = (): Rule[] => [{ required: true, message: 'El rol es obligatorio.' }];

export const requiredStringRules = (fieldName: string, min = 1, max?: number): Rule[] => {
    const rules: Rule[] = [{ required: true, message: `${fieldName} es obligatorio.` }];
    if (min > 1) rules.push({ min, message: `Mínimo ${min} caracteres.` });
    if (max) rules.push({ max, message: `Máximo ${max} caracteres.` });
    return rules;
};

export const optionalDocumentPairRules = (otherField: string): Rule[] => [
    ({ getFieldValue }) => ({
        validator: (_: unknown, value: unknown) => {
            const hasValue = (candidate: unknown) =>
                typeof candidate === 'string' ? candidate.trim().length > 0 : candidate != null;

            if (hasValue(value) === hasValue(getFieldValue(otherField))) {
                return Promise.resolve();
            }

            return Promise.reject(
                new Error('Completá el tipo y número de documento, o dejá ambos vacíos.')
            );
        },
    }),
];

export const planPriceRules = (): Rule[] => [
    { required: true, message: 'El precio es obligatorio.' },
    {
        validator: (_: unknown, value: number | undefined) => {
            if (value === undefined || value === null) return Promise.resolve();
            if (typeof value === 'number' && !isNaN(value) && value >= 0) {
                return Promise.resolve();
            }
            return Promise.reject(new Error('El precio debe ser mayor o igual a 0.'));
        },
    },
];

export const planBillingCycleRules = (): Rule[] => [
    { required: true, message: 'El ciclo de facturación es obligatorio.' },
];

export const featureCodeRules = (): Rule[] => [
    { required: true, message: 'El código es obligatorio.' },
    {
        pattern: /^[a-z][a-z0-9]*(_[a-z][a-z0-9]*)*$/,
        message: 'Formato snake_case requerido (ej: punto_venta).',
    },
];
