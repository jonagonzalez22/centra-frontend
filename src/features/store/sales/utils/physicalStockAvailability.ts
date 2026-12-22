import type { DecimalString } from '@/types/decimal';
import {
    addDecimalStrings,
    compareDecimalStrings,
    floorDivideDecimalStrings,
    isMultipleOfDecimalStrings,
    isPositiveDecimal,
    maxDecimalStrings,
    multiplyDecimalStrings,
    normalizeDecimalString,
    subtractDecimalStrings,
} from '@/utils/quantity';

export interface PhysicalStockAvailabilityLine {
    line_id: string;
    commercial_product_id: string;
    stock_source_id: string | null;
    commercial_quantity: DecimalString;
    sale_quantity_step: DecimalString;
    stock_consumption_quantity: DecimalString;
}

export type PhysicalStockAvailabilityBySource = Readonly<Record<string, DecimalString | null | undefined>>;

export type PhysicalStockAvailabilityIssue =
    | 'invalid_line_id'
    | 'duplicate_line_id'
    | 'invalid_commercial_product_id'
    | 'missing_stock_source'
    | 'missing_source_availability'
    | 'invalid_source_availability'
    | 'invalid_commercial_quantity'
    | 'invalid_sale_quantity_step'
    | 'invalid_stock_consumption_quantity'
    | 'commercial_quantity_not_multiple_of_step'
    | 'physical_consumption_exceeds_precision';

export interface PhysicalStockAvailabilitySourceResult {
    stock_source_id: string;
    available_stock: DecimalString | null;
    accumulated_consumption: DecimalString;
    remaining_stock: DecimalString | null;
    excess_stock: DecimalString | null;
    is_sufficient: boolean | null;
    issues: PhysicalStockAvailabilityIssue[];
}

export interface PhysicalStockAvailabilityLineResult {
    line_id: string;
    current_physical_consumption: DecimalString | null;
    maximum_commercial_quantity: DecimalString | null;
    can_increment: boolean | null;
    excess_commercial_quantity: DecimalString | null;
    issues: PhysicalStockAvailabilityIssue[];
}

export interface PhysicalStockAvailabilityResult {
    sources: PhysicalStockAvailabilitySourceResult[];
    lines: PhysicalStockAvailabilityLineResult[];
    is_sufficient: boolean | null;
    exceeded_stock_source_ids: string[];
    has_invalid_data: boolean;
}

interface ValidLine {
    line: PhysicalStockAvailabilityLine;
    commercialQuantity: DecimalString;
    saleStep: DecimalString;
    consumptionFactor: DecimalString;
    physicalConsumption: DecimalString;
}

const ZERO: DecimalString = '0.0000';

/**
 * Calculates shared physical-stock availability using the backend's exact
 * DECIMAL(18,4) quantity semantics. It is deliberately independent from the
 * source of the catalogue snapshot and never resolves conflicting snapshots.
 */
export function calculatePhysicalStockAvailability(
    lines: readonly PhysicalStockAvailabilityLine[],
    availabilityBySource: PhysicalStockAvailabilityBySource,
): PhysicalStockAvailabilityResult {
    const lineIssues = lines.map((): PhysicalStockAvailabilityIssue[] => []);
    const sourceIssues = new Map<string, Set<PhysicalStockAvailabilityIssue>>();
    const validLines = new Map<number, ValidLine>();
    const sourceConsumptions = new Map<string, DecimalString>();
    const sourceIds = new Set(Object.keys(availabilityBySource));
    const seenLineIds = new Set<string>();

    const addLineIssue = (index: number, issue: PhysicalStockAvailabilityIssue) => {
        if (!lineIssues[index].includes(issue)) lineIssues[index].push(issue);
    };
    const addSourceIssue = (sourceId: string, issue: PhysicalStockAvailabilityIssue) => {
        sourceIds.add(sourceId);
        const issues = sourceIssues.get(sourceId) ?? new Set<PhysicalStockAvailabilityIssue>();
        issues.add(issue);
        sourceIssues.set(sourceId, issues);
    };

    lines.forEach((line, index) => {
        const hasLineId = line.line_id.trim() !== '';
        if (!hasLineId) addLineIssue(index, 'invalid_line_id');
        if (hasLineId && seenLineIds.has(line.line_id)) addLineIssue(index, 'duplicate_line_id');
        if (hasLineId) seenLineIds.add(line.line_id);
        if (line.commercial_product_id.trim() === '') addLineIssue(index, 'invalid_commercial_product_id');
        if (line.stock_source_id === null || line.stock_source_id.trim() === '') {
            addLineIssue(index, 'missing_stock_source');
            return;
        }

        const sourceId = line.stock_source_id;
        sourceIds.add(sourceId);
        if (lineIssues[index].length > 0) {
            for (const issue of lineIssues[index]) addSourceIssue(sourceId, issue);
            return;
        }
        let quantity: DecimalString;
        let step: DecimalString;
        let factor: DecimalString;
        try {
            quantity = normalizeDecimalString(line.commercial_quantity);
            if (!isPositiveDecimal(quantity)) throw new Error();
        } catch {
            addLineIssue(index, 'invalid_commercial_quantity');
            addSourceIssue(sourceId, 'invalid_commercial_quantity');
            return;
        }
        try {
            step = normalizeDecimalString(line.sale_quantity_step);
            if (!isPositiveDecimal(step)) throw new Error();
        } catch {
            addLineIssue(index, 'invalid_sale_quantity_step');
            addSourceIssue(sourceId, 'invalid_sale_quantity_step');
            return;
        }
        try {
            factor = normalizeDecimalString(line.stock_consumption_quantity);
            if (!isPositiveDecimal(factor)) throw new Error();
        } catch {
            addLineIssue(index, 'invalid_stock_consumption_quantity');
            addSourceIssue(sourceId, 'invalid_stock_consumption_quantity');
            return;
        }
        if (!isMultipleOfDecimalStrings(quantity, step)) {
            addLineIssue(index, 'commercial_quantity_not_multiple_of_step');
            addSourceIssue(sourceId, 'commercial_quantity_not_multiple_of_step');
            return;
        }

        try {
            const physicalConsumption = multiplyDecimalStrings(quantity, factor);
            validLines.set(index, { line, commercialQuantity: quantity, saleStep: step, consumptionFactor: factor, physicalConsumption });
            sourceConsumptions.set(
                sourceId,
                addDecimalStrings(sourceConsumptions.get(sourceId) ?? ZERO, physicalConsumption),
            );
        } catch {
            addLineIssue(index, 'physical_consumption_exceeds_precision');
            addSourceIssue(sourceId, 'physical_consumption_exceeds_precision');
        }
    });

    const sourceAvailability = new Map<string, DecimalString>();
    for (const sourceId of sourceIds) {
        const value = availabilityBySource[sourceId];
        if (value === null || value === undefined) {
            addSourceIssue(sourceId, 'missing_source_availability');
            continue;
        }
        try {
            const normalized = normalizeDecimalString(value);
            if (compareDecimalStrings(normalized, ZERO) < 0) throw new Error();
            sourceAvailability.set(sourceId, normalized);
        } catch {
            addSourceIssue(sourceId, 'invalid_source_availability');
        }
    }

    const sources = [...sourceIds].map((sourceId): PhysicalStockAvailabilitySourceResult => {
        const available = sourceAvailability.get(sourceId);
        const consumption = sourceConsumptions.get(sourceId) ?? ZERO;
        const issues = [...(sourceIssues.get(sourceId) ?? new Set())];
        if (available === undefined || issues.length > 0) {
            return { stock_source_id: sourceId, available_stock: available ?? null, accumulated_consumption: consumption, remaining_stock: null, excess_stock: null, is_sufficient: null, issues };
        }
        const remaining = subtractDecimalStrings(available, consumption);
        const exceeded = compareDecimalStrings(remaining, ZERO) < 0;
        return {
            stock_source_id: sourceId,
            available_stock: available,
            accumulated_consumption: consumption,
            remaining_stock: remaining,
            excess_stock: exceeded ? subtractDecimalStrings(ZERO, remaining) : ZERO,
            is_sufficient: !exceeded,
            issues,
        };
    });
    const sourceById = new Map(sources.map((source) => [source.stock_source_id, source]));

    const lineResults = lines.map((line, index): PhysicalStockAvailabilityLineResult => {
        const valid = validLines.get(index);
        const issues = [...lineIssues[index]];
        if (!valid || line.stock_source_id === null) {
            return { line_id: line.line_id, current_physical_consumption: null, maximum_commercial_quantity: null, can_increment: null, excess_commercial_quantity: null, issues };
        }
        const source = sourceById.get(line.stock_source_id);
        if (!source || source.is_sufficient === null || source.available_stock === null) {
            return { line_id: line.line_id, current_physical_consumption: valid.physicalConsumption, maximum_commercial_quantity: null, can_increment: null, excess_commercial_quantity: null, issues };
        }

        const otherConsumption = subtractDecimalStrings(source.accumulated_consumption, valid.physicalConsumption);
        const availableForLine = maxDecimalStrings(ZERO, subtractDecimalStrings(source.available_stock, otherConsumption));
        let maximum: DecimalString | null = null;
        try {
            const perStep = multiplyDecimalStrings(valid.saleStep, valid.consumptionFactor);
            const steps = floorDivideDecimalStrings(availableForLine, perStep);
            maximum = multiplyDecimalStrings(steps, valid.saleStep);
        } catch {
            issues.push('physical_consumption_exceeds_precision');
        }
        if (maximum === null) {
            return { line_id: line.line_id, current_physical_consumption: valid.physicalConsumption, maximum_commercial_quantity: null, can_increment: null, excess_commercial_quantity: null, issues };
        }
        const excessive = compareDecimalStrings(valid.commercialQuantity, maximum) > 0;
        const next = addDecimalStrings(valid.commercialQuantity, valid.saleStep);
        return {
            line_id: line.line_id,
            current_physical_consumption: valid.physicalConsumption,
            maximum_commercial_quantity: maximum,
            can_increment: !excessive && source.is_sufficient && compareDecimalStrings(next, maximum) <= 0,
            excess_commercial_quantity: excessive ? subtractDecimalStrings(valid.commercialQuantity, maximum) : ZERO,
            issues,
        };
    });

    const hasInvalidData = sources.some((source) => source.is_sufficient === null) || lineResults.some((line) => line.issues.length > 0);
    const exceededStockSourceIds = sources.filter((source) => source.is_sufficient === false).map((source) => source.stock_source_id);
    return {
        sources,
        lines: lineResults,
        is_sufficient: hasInvalidData ? null : exceededStockSourceIds.length === 0,
        exceeded_stock_source_ids: exceededStockSourceIds,
        has_invalid_data: hasInvalidData,
    };
}

