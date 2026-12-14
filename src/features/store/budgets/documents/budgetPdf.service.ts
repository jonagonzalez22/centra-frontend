import { buildBudgetDocument, type BudgetPdfData } from './buildBudgetDocument';

export const createBudgetPdf = async (data: BudgetPdfData): Promise<Blob> => {
    const [{ default: pdfMake }, { default: virtualFileSystem }] = await Promise.all([
        import('pdfmake/build/pdfmake'),
        import('pdfmake/build/vfs_fonts'),
    ]);
    pdfMake.addVirtualFileSystem(virtualFileSystem);
    return pdfMake.createPdf(buildBudgetDocument(data)).getBlob();
};

export const downloadBudgetPdf = (pdfBlob: Blob, budgetNumber: string, revisionNumber: number) => {
    const url = URL.createObjectURL(pdfBlob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${budgetNumber}-v${revisionNumber}.pdf`;
    anchor.click();
    URL.revokeObjectURL(url);
};
