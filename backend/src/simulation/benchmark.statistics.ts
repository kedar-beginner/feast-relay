export interface StatisticalSummary {

    readonly count: number;

    readonly mean: number;

    readonly median: number;

    readonly minimum: number;

    readonly maximum: number;

    readonly standardDeviation: number | null;

    readonly confidenceInterval95: {
        readonly lower: number;

        readonly upper: number;
    } | null;
}


// Two-sided 95% Student's t critical values.
// Array index represents degrees of freedom.

const T_CRITICAL_95 = [

    0,

    12.706,
    4.303,
    3.182,
    2.776,
    2.571,

    2.447,
    2.365,
    2.306,
    2.262,
    2.228,

    2.201,
    2.179,
    2.160,
    2.145,
    2.131,

    2.120,
    2.110,
    2.101,
    2.093,
    2.086,

    2.080,
    2.074,
    2.069,
    2.064,
    2.060,

    2.056,
    2.052,
    2.048,
    2.045,
    2.042,

] as const;


function getCriticalValue(
    degreesOfFreedom: number,
): number {

    if (
        !Number.isInteger(degreesOfFreedom) ||
        degreesOfFreedom < 1
    ) {
        throw new RangeError(
            "Invalid degrees of freedom",
        );
    }

    // Conservative approximation for df above 30.

    return T_CRITICAL_95[
        Math.min(degreesOfFreedom, 30)
    ]!;
}


export function calculateStatistics(
    values: readonly number[],
): StatisticalSummary {

    if (values.length === 0) {

        throw new Error(
            "Cannot calculate statistics for empty input",
        );
    }

    if (
        values.some(
            (value) => !Number.isFinite(value),
        )
    ) {

        throw new Error(
            "Statistics require finite numbers",
        );
    }


    const count = values.length;


    const sorted = [...values].sort(
        (first, second) => first - second,
    );


    const sum = values.reduce(
        (total, value) => total + value,

        0,
    );


    const mean = sum / count;


    const middle = Math.floor(count / 2);


    const median =
        count % 2 === 0

            ? (
                sorted[middle - 1]! +
                sorted[middle]!
            ) / 2

            : sorted[middle]!;


    const minimum = sorted[0]!;

    const maximum = sorted[count - 1]!;


    if (count === 1) {

        return {

            count,

            mean,

            median,

            minimum,

            maximum,

            standardDeviation: null,

            confidenceInterval95: null,
        };
    }


    const squaredDifferences = values.reduce(
        (total, value) =>
            total + (value - mean) ** 2,

        0,
    );


    const variance =
        squaredDifferences / (count - 1);


    const standardDeviation =
        Math.sqrt(variance);


    const standardError =
        standardDeviation / Math.sqrt(count);


    const criticalValue =
        getCriticalValue(count - 1);


    const marginOfError =
        criticalValue * standardError;


    return {

        count,

        mean,

        median,

        minimum,

        maximum,

        standardDeviation,

        confidenceInterval95: {

            lower: mean - marginOfError,

            upper: mean + marginOfError,
        },
    };
}