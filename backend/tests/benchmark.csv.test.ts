import test from "node:test";

import assert from "node:assert/strict";

import {
    serializeCsv,
} from "../src/simulation/benchmark.csv.js";


test(
    "CSV should serialize headers and rows",

    () => {

        const csv = serializeCsv(

            ["name", "quantity"],

            [
                ["Rice", 100],

                ["Dal", 200],
            ],
        );

        assert.equal(
            csv,

            '"name","quantity"\r\n' +
            '"Rice",100\r\n' +
            '"Dal",200\r\n',
        );
    },
);


test(
    "CSV should escape commas inside strings",

    () => {

        const csv = serializeCsv(

            ["location"],

            [
                ["Mumbai, Maharashtra"],
            ],
        );

        assert.ok(
            csv.includes(
                '"Mumbai, Maharashtra"',
            ),
        );
    },
);


test(
    "CSV should escape quotation marks",

    () => {

        const csv = serializeCsv(

            ["name"],

            [
                ['Festival "Special" Kitchen'],
            ],
        );

        assert.ok(
            csv.includes(
                '"Festival ""Special"" Kitchen"',
            ),
        );
    },
);


test(
    "CSV should preserve multiline fields",

    () => {

        const csv = serializeCsv(

            ["description"],

            [
                ["First line\nSecond line"],
            ],
        );

        assert.ok(
            csv.includes(
                '"First line\nSecond line"',
            ),
        );
    },
);


test(
    "CSV should represent missing values as empty fields",

    () => {

        const csv = serializeCsv(

            ["value", "confidence"],

            [
                [10, null],
            ],
        );

        assert.equal(
            csv,

            '"value","confidence"\r\n10,\r\n',
        );
    },
);


test(
    "CSV should preserve boolean values",

    () => {

        const csv = serializeCsv(

            ["active"],

            [
                [true],

                [false],
            ],
        );

        assert.equal(
            csv,

            '"active"\r\ntrue\r\nfalse\r\n',
        );
    },
);


test(
    "CSV should reject empty headers",

    () => {

        assert.throws(
            () => serializeCsv([], []),

            /at least one column/,
        );
    },
);


test(
    "CSV should reject duplicate headers",

    () => {

        assert.throws(
            () => serializeCsv(
                ["seed", "seed"],

                [],
            ),

            /unique/,
        );
    },
);


test(
    "CSV should reject inconsistent row lengths",

    () => {

        assert.throws(
            () => serializeCsv(
                ["seed", "meals"],

                [[42]],
            ),

            /row length/,
        );
    },
);


test(
    "CSV should reject invalid numeric values",

    () => {

        assert.throws(
            () => serializeCsv(
                ["value"],

                [[Infinity]],
            ),
        );

        assert.throws(
            () => serializeCsv(
                ["value"],

                [[NaN]],
            ),
        );
    },
);