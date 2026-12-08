
import fs from "node:fs";

const [, , fileA, fileB] = process.argv;

if (!fileA || !fileB) {
    console.log("Uso:");
    console.log(
        "node compare.js archivoA.json archivoB.json"
    );
    process.exit(1);
}

const a = JSON.parse(
    fs.readFileSync(fileA, "utf8")
);

const b = JSON.parse(
    fs.readFileSync(fileB, "utf8")
);

function compare(a, b, path = "") {
    if (JSON.stringify(a) === JSON.stringify(b)) {
        return;
    }

    if (a === undefined) {
        console.log("[+] NUEVO:", path);
        console.log("    ", JSON.stringify(b));
        return;
    }

    if (b === undefined) {
        console.log("[-] ELIMINADO:", path);
        return;
    }

    if (
        a !== null &&
        b !== null &&
        typeof a === "object" &&
        typeof b === "object" &&
        !Array.isArray(a) &&
        !Array.isArray(b)
    ) {
        const keys = new Set([
            ...Object.keys(a),
            ...Object.keys(b)
        ]);

        for (const key of keys) {
            compare(
                a[key],
                b[key],
                path ? `${path}.${key}` : key
            );
        }

        return;
    }

    console.log("[~] MODIFICADO:", path);
    console.log("    Antes:", JSON.stringify(a));
    console.log("    Después:", JSON.stringify(b));
}

compare(a, b);
