import { formatCurrencyWithCents, formatDateShort } from '@/utils/formatters';
import { formatQuantityWithUnit } from '@/utils/quantity';
import type {
    A4DocumentDefinition,
    PdfDocumentNode,
} from '@/features/store/sales/documents/a4-document.types';
import type { Budget, BudgetItem, BudgetRevision } from '../types/budget.types';

const COLORS = {
    border: '#d8d8d8',
    borderStrong: '#9a9a9a',
    header: '#f2f2f2',
    highlight: '#eeeeee',
    primary: '#111111',
    secondary: '#555555',
} as const;

const tableLayout = {
    fillColor: (rowIndex: number) => (rowIndex === 0 ? COLORS.header : null),
    hLineColor: () => COLORS.border,
    hLineWidth: () => 0.6,
    paddingBottom: () => 2.5,
    paddingLeft: () => 5,
    paddingRight: () => 5,
    paddingTop: () => 2.5,
    vLineColor: () => COLORS.border,
    vLineWidth: () => 0.6,
};

export interface BudgetPdfData {
    budget: Pick<Budget, 'budget_number' | 'status'>;
    revision: BudgetRevision;
    store: { name: string | null };
}

const money = (value: string) => formatCurrencyWithCents(Number(value));
const hasAmount = (value: string) => Number(value) !== 0;
const recipient = (revision: BudgetRevision) =>
    revision.recipient.display_name_snapshot ?? revision.recipient.occasional_name ?? null;
const revisionNotice = (budget: BudgetPdfData['budget'], revision: BudgetRevision) => {
    if (budget.status === 'cancelled') return 'PRESUPUESTO CANCELADO';
    if (revision.status === 'superseded') return 'VERSIÓN HISTÓRICA';
    if (revision.is_expired) return 'PRESUPUESTO VENCIDO';
    return null;
};

const productLabel = (item: BudgetItem): PdfDocumentNode => ({
    stack: [
        { text: item.product_name, fontSize: 10 },
        ...(hasAmount(item.discount_amount)
            ? [
                  {
                      text: `Descuento ${item.discount_percentage.replace('.', ',')}%`,
                      fontSize: 7.5,
                      color: COLORS.secondary,
                      margin: [0, 1, 0, 0],
                  },
              ]
            : []),
    ],
});

const totalRow = (label: string, value: string, emphasized = false): PdfDocumentNode[] => [
    { text: label, bold: emphasized, fontSize: emphasized ? 12 : 9 },
    { text: value, alignment: 'right', bold: emphasized, fontSize: emphasized ? 12 : 9 },
];

export const buildBudgetDocument = ({
    budget,
    revision,
    store,
}: BudgetPdfData): A4DocumentDefinition => {
    const notice = revisionNotice(budget, revision);
    const itemRows: PdfDocumentNode[][] = [
        [
            { text: 'Producto', bold: true, fontSize: 8.5 },
            { text: 'Cant.', bold: true, fontSize: 9, alignment: 'center' },
            { text: 'Precio unit.', bold: true, fontSize: 9, alignment: 'right' },
            { text: 'Descuento', bold: true, fontSize: 9, alignment: 'right' },
            { text: 'Total', bold: true, fontSize: 9, alignment: 'right' },
        ],
        ...revision.items.map((item) => [
            productLabel(item),
            {
                text: formatQuantityWithUnit(item.quantity, item.measurement_unit.symbol),
                alignment: 'center',
                fontSize: 10,
            },
            { text: money(item.unit_price), alignment: 'right', fontSize: 10 },
            {
                text: hasAmount(item.discount_amount) ? `-${money(item.discount_amount)}` : '—',
                alignment: 'right',
                fontSize: 10,
            },
            { text: money(item.line_total), alignment: 'right', bold: true, fontSize: 10 },
        ]),
    ];
    const totalsRows: PdfDocumentNode[][] = [totalRow('Subtotal', money(revision.subtotal))];
    if (hasAmount(revision.discount))
        totalsRows.push(totalRow('Descuentos', `-${money(revision.discount)}`));
    if (hasAmount(revision.tax)) totalsRows.push(totalRow('Impuestos', money(revision.tax)));
    totalsRows.push(totalRow('TOTAL', money(revision.total), true));

    return {
        pageSize: 'A4',
        pageMargins: [32, 30, 32, 26],
        defaultStyle: { color: COLORS.primary, font: 'Roboto', fontSize: 9, lineHeight: 1.1 },
        header: (currentPage) =>
            currentPage === 1
                ? null
                : {
                      columns: [
                          {
                              text: store.name ?? '',
                              bold: true,
                              fontSize: 7.5,
                              color: COLORS.secondary,
                          },
                          {
                              text: `${budget.budget_number} · Versión ${revision.revision_number}`,
                              alignment: 'right',
                              fontSize: 7.5,
                              color: COLORS.secondary,
                          },
                      ],
                      margin: [32, 10, 32, 0],
                  },
        footer: (currentPage, pageCount) => ({
            text: `Página ${currentPage} de ${pageCount}`,
            alignment: 'center',
            color: COLORS.secondary,
            fontSize: 7.5,
            margin: [32, 0, 32, 8],
        }),
        content: [
            {
                columns: [
                    {
                        width: '*',
                        stack: [
                            {
                                text: store.name ?? '',
                                bold: true,
                                fontSize: 14,
                                margin: [0, 0, 0, 3],
                            },
                        ],
                    },
                    {
                        width: 205,
                        stack: [
                            { text: 'PRESUPUESTO', alignment: 'right', bold: true, fontSize: 11 },
                            {
                                text: `N.º ${budget.budget_number}`,
                                alignment: 'right',
                                bold: true,
                                fontSize: 10,
                                margin: [0, 1, 0, 0],
                            },
                            {
                                text: `Versión ${revision.revision_number}`,
                                alignment: 'right',
                                color: COLORS.secondary,
                                fontSize: 9,
                                margin: [0, 1, 0, 0],
                            },
                        ],
                    },
                ],
                columnGap: 18,
            },
            {
                canvas: [
                    {
                        type: 'line',
                        x1: 0,
                        y1: 0,
                        x2: 531,
                        y2: 0,
                        lineWidth: 0.7,
                        lineColor: '#777777',
                    },
                ],
                margin: [0, 8, 0, 6],
            },
            ...(notice
                ? [
                      {
                          text: notice,
                          alignment: 'center',
                          bold: true,
                          fontSize: 10,
                          margin: [0, 0, 0, 7],
                      },
                  ]
                : []),
            {
                columns: [
                    {
                        width: '*',
                        stack: [
                            {
                                text: 'DESTINATARIO',
                                bold: true,
                                fontSize: 8,
                                color: COLORS.secondary,
                            },
                            ...(recipient(revision)
                                ? [
                                      {
                                          text: recipient(revision)!,
                                          bold: true,
                                          fontSize: 10,
                                          margin: [0, 2, 0, 0],
                                      },
                                  ]
                                : []),
                            ...(revision.recipient.occasional_phone
                                ? [
                                      {
                                          text: revision.recipient.occasional_phone,
                                          fontSize: 8.5,
                                          color: COLORS.secondary,
                                      },
                                  ]
                                : []),
                        ],
                    },
                    {
                        width: 205,
                        stack: [
                            ...(revision.issued_at
                                ? [
                                      {
                                          text: `Fecha de emisión: ${formatDateShort(revision.issued_at)}`,
                                          alignment: 'right',
                                          fontSize: 8.5,
                                      },
                                  ]
                                : []),
                            ...(revision.valid_until
                                ? [
                                      {
                                          text: `Válido hasta: ${formatDateShort(revision.valid_until)}`,
                                          alignment: 'right',
                                          fontSize: 8.5,
                                          margin: [0, 2, 0, 0],
                                      },
                                  ]
                                : []),
                        ],
                    },
                ],
                margin: [0, 0, 0, 10],
            },
            {
                table: {
                    body: itemRows,
                    dontBreakRows: true,
                    headerRows: 1,
                    keepWithHeaderRows: 1,
                    widths: ['*', 42, 76, 76, 76],
                },
                layout: tableLayout,
            },
            {
                stack: [
                    {
                        table: { body: totalsRows, widths: ['*', 'auto'] },
                        layout: {
                            fillColor: (rowIndex: number) =>
                                rowIndex === totalsRows.length - 1 ? COLORS.highlight : '#ffffff',
                            hLineColor: (index: number) =>
                                index === totalsRows.length - 1
                                    ? COLORS.borderStrong
                                    : COLORS.border,
                            hLineWidth: (index: number) =>
                                index === totalsRows.length - 1 ? 0.8 : 0.6,
                            paddingBottom: (rowIndex: number) =>
                                rowIndex === totalsRows.length - 1 ? 5 : 3,
                            paddingLeft: () => 7,
                            paddingRight: () => 7,
                            paddingTop: (rowIndex: number) =>
                                rowIndex === totalsRows.length - 1 ? 5 : 3,
                            vLineColor: () => COLORS.border,
                            vLineWidth: () => 0.6,
                        },
                        margin: [330, 8, 0, 0],
                    },
                ],
                unbreakable: true,
            },
            ...(revision.notes
                ? [
                      {
                          text: [{ text: 'Observaciones\n', bold: true }, { text: revision.notes }],
                          margin: [0, 12, 0, 0],
                      },
                  ]
                : []),
            ...(revision.terms
                ? [
                      {
                          text: [{ text: 'Condiciones\n', bold: true }, { text: revision.terms }],
                          margin: [0, 10, 0, 0],
                      },
                  ]
                : []),
        ],
    };
};
