import { createBudgetPdf, downloadBudgetPdf } from './budgetPdf.service';

const addVirtualFileSystem = vi.fn();
const getBlob = vi.fn();
const createPdf = vi.fn(() => ({ getBlob }));

vi.mock('pdfmake/build/pdfmake', () => ({ default: { addVirtualFileSystem, createPdf } }));
vi.mock('pdfmake/build/vfs_fonts', () => ({ default: { 'Roboto-Regular.ttf': 'font-data' } }));

const data = {
    budget: { budget_number: 'PRES-000002', status: 'issued' as const },
    revision: {
        id: 'revision-1',
        revision_number: 1,
        status: 'issued' as const,
        is_current: true,
        lock_version: 0,
        is_expired: false,
        is_convertible: false,
        issued_at: null,
        valid_until: null,
        updated_at: null,
        recipient: {
            customer_id: null,
            display_name_snapshot: null,
            occasional_name: 'Mostrador',
            occasional_phone: null,
        },
        notes: null,
        terms: null,
        subtotal: '0.00',
        tax: '0.00',
        discount: '0.00',
        total: '0.00',
        items: [],
    },
    store: { name: 'Comercio' },
};

beforeEach(() => {
    addVirtualFileSystem.mockReset();
    createPdf.mockClear();
    getBlob.mockReset();
    getBlob.mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
});

afterEach(() => vi.unstubAllGlobals());

test('uses the existing pdfmake infrastructure to create a budget PDF', async () => {
    await createBudgetPdf(data);

    expect(addVirtualFileSystem).toHaveBeenCalledOnce();
    expect(createPdf).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 'A4' }));
    expect(getBlob).toHaveBeenCalledOnce();
});

test('downloads one stable versioned commercial filename', () => {
    const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
    const link = document.createElement('a');
    const createElement = vi.spyOn(document, 'createElement').mockReturnValue(link);
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:budget'), revokeObjectURL });

    downloadBudgetPdf(new Blob(['pdf']), 'PRES-000002', 4);

    expect(click).toHaveBeenCalledOnce();
    expect(link.download).toBe('PRES-000002-v4.pdf');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:budget');
    createElement.mockRestore();
    click.mockRestore();
});
