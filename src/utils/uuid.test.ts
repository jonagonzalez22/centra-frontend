import { generateUuidV4 } from './uuid';

afterEach(() => vi.unstubAllGlobals());

test('uses randomUUID when it is available', () => {
    const randomUUID = vi.fn(() => '00000000-0000-4000-8000-000000000001');
    vi.stubGlobal('crypto', { randomUUID, getRandomValues: vi.fn() });

    expect(generateUuidV4()).toBe('00000000-0000-4000-8000-000000000001');
    expect(randomUUID).toHaveBeenCalledOnce();
});

test('builds a standards-compliant UUID v4 with getRandomValues when randomUUID is unavailable', () => {
    const getRandomValues = vi.fn((bytes: Uint8Array) => {
        bytes.set([...Array(16).keys()]);
        return bytes;
    });
    vi.stubGlobal('crypto', { getRandomValues });

    expect(generateUuidV4()).toBe('00010203-0405-4607-8809-0a0b0c0d0e0f');
    expect(getRandomValues).toHaveBeenCalledOnce();
});

test('does not replace cryptographic randomness with Math.random', () => {
    vi.stubGlobal('crypto', {});

    expect(generateUuidV4).toThrow('fuente criptográficamente segura');
});
