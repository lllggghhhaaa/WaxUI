// Regenerates LucideIcon's data from the official lucide-static npm package:
//
//   npm run icons:generate --workspace WaxUI [-- <version>]   write the files
//   npm run icons:check --workspace WaxUI                     fail if they are not up to date
//
// Writes Icon/lucide-icons.txt (embedded in the assembly), Icon/LucideIcons.g.cs (the name
// constants) and THIRD-PARTY-NOTICES.txt (Lucide's license, packed into the NuGet package).
// All three are committed: the package is 60 MB, so normal builds never download it. Without
// a version the current one is used again; "latest" updates to the newest. Needs Node 22.18
// or later, which runs the imported TypeScript as it is.
import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compareIcons, createIconSet, formatData, formatNames, formatNotices, parseData } from "./icons/iconFiles.ts";

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoDir = join(projectDir, "..");
const dataFile = join(projectDir, "Icon", "lucide-icons.txt");
const namesFile = join(projectDir, "Icon", "LucideIcons.g.cs");
const noticesFile = join(repoDir, "THIRD-PARTY-NOTICES.txt");

const args = process.argv.slice(2);
const check = args.includes("--check");
const [requested, ...extra] = args.filter(arg => arg !== "--check");
if (extra.length > 0 || (check && requested)) {
    throw new Error("Usage: generate-icons.mjs [<version>] | --check");
}

const before = existsSync(dataFile) ? parseData(readFileSync(dataFile, "utf8")) : undefined;
const version = requested ?? before?.version ?? "latest";
if (!/^\w[\w.-]*$/.test(version)) {
    throw new Error(`"${version}" is not a version.`);
}

function download() {
    const work = mkdtempSync(join(tmpdir(), "waxui-icons-"));
    try {
        const archive = execSync(`npm pack lucide-static@${version} --silent`, { cwd: work, encoding: "utf8" }).trim();
        // Only what is read below: most of the package is fonts and sprites.
        const wanted = ["package.json", "LICENSE", "icon-nodes.json", "icons"].map(name => `package/${name}`);
        execSync(`tar -xzf ${archive} ${wanted.join(" ")}`, { cwd: work });

        const read = (...path) => readFileSync(join(work, "package", ...path), "utf8");
        // The icons folder also has the names Lucide changed; icon-nodes.json only the current ones.
        const svgs = readdirSync(join(work, "package", "icons"))
            .filter(file => file.endsWith(".svg"))
            .map(file => [file.slice(0, -4), read("icons", file)])
            .toSorted(([a], [b]) => (a < b ? -1 : 1));
        const currentNames = new Set(Object.keys(JSON.parse(read("icon-nodes.json"))));
        return {
            icons: createIconSet(JSON.parse(read("package.json")).version, new Map(svgs), currentNames),
            license: read("LICENSE"),
        };
    } finally {
        rmSync(work, { recursive: true, force: true });
    }
}

// Git may have checked the file out with CRLF, which is not a difference.
function isUpToDate(file, content) {
    return existsSync(file) && readFileSync(file, "utf8").replace(/\r\n/g, "\n") === content;
}

function list(label, names) {
    if (names.length > 0) {
        console.log(`  ${label} (${names.length}): ${names.join(", ")}`);
    }
}

function report(changes) {
    list("Added", changes.added);
    list("Redrawn", changes.redrawn);
    list("Renamed, constant gone", changes.renamed.map(([from, to]) => `${from} -> ${to}`));
    list("Removed", changes.removed);
}

const { icons, license } = download();

// Everything is built before the first write, so a failure can't leave the files out of step.
const outputs = [
    [dataFile, formatData(icons)],
    [namesFile, formatNames(icons)],
    [noticesFile, formatNotices(icons.version, license)],
];
const outdated = outputs.filter(([file, content]) => !isUpToDate(file, content));
const outdatedNames = outdated.map(([file]) => relative(repoDir, file).replaceAll("\\", "/")).join(", ");

console.log(`lucide-static ${icons.version}: ${icons.icons.size - icons.renamed.size} icons, ${icons.renamed.size} older names.`);
if (before) {
    report(compareIcons(before, icons));
}

if (outdated.length === 0) {
    console.log("The icon files are up to date.");
} else if (check) {
    console.error(`Not up to date: ${outdatedNames}. Run npm run icons:generate --workspace WaxUI.`);
    process.exitCode = 1;
} else {
    for (const [file, content] of outdated) {
        writeFileSync(file, content);
    }

    console.log(`Updated ${outdatedNames}.`);
}
