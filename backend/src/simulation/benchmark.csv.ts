export type CsvValue =
    | string
    | number
    | boolean
    | null;


export type CsvRow =
    readonly CsvValue[];


function serializeCsvValue(
    value: CsvValue,
): string {

    if (value === null) {
        return "";
    }


    if (typeof value === "number") {

        if (!Number.isFinite(value)) {

            throw new Error(
                "CSV cannot contain non-finite numbers",
            );
        }

        return String(value);
    }


    if (typeof value === "boolean") {
        return String(value);
    }


    const escaped =
        value.replaceAll('"', '""');


    return `"${escaped}"`;
}


export function serializeCsv(
    headers: readonly string[],

    rows: readonly CsvRow[],
): string {

    if (headers.length === 0) {

        throw new Error(
            "CSV requires at least one column",
        );
    }


    if (
        new Set(headers).size !== headers.length
    ) {

        throw new Error(
            "CSV headers must be unique",
        );
    }


    const lines: string[] = [];


    lines.push(
        headers
            .map(serializeCsvValue)
            .join(","),
    );


    for (const row of rows) {

        if (row.length !== headers.length) {

            throw new Error(
                "CSV row length does not match header length",
            );
        }


        lines.push(
            row
                .map(serializeCsvValue)
                .join(","),
        );
    }


    return lines.join("\r\n") + "\r\n";
}