// Rewrites the generated part of AI_SOURCE_MAP.md: every API operation and every tracked file.
// Run it from anywhere after files or routes change: node docs/source-map.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(root, "docs", "AI_SOURCE_MAP.md");
const MARKER = "<!-- source-map.mjs writes everything below this line -->";
const SKIPPED =
  /(^|\/)(package-lock\.json|\.gitkeep)$|\.(png|gif|ico|svg|jpg|webp|woff2)$/;

const read = (file) => readFileSync(path.join(root, file), "utf8");

function operations() {
  const { paths } = JSON.parse(read("contracts/openapi.json"));
  const rows = [];
  for (const [url, methods] of Object.entries(paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      const [status, answer] =
        Object.entries(operation.responses).find(([code]) => code[0] === "2") ??
        [];
      const types = Object.keys(answer?.content ?? {}).join(", ") || "—";
      rows.push(
        `| ${method.toUpperCase()} | \`${url}\` | ${operation.operationId} | ${status} | ${types} |`,
      );
    }
  }
  return { paths: Object.keys(paths).length, rows };
}

/** What a file offers: its exports, or how many tests it holds. */
function summary(file) {
  if (!/\.(ts|tsx|mts|mjs)$/.test(file) || file.endsWith(".d.ts")) return "";
  const text = read(file);
  if (/\.(spec|test)\.tsx?$|\.test\.mjs$/.test(file)) {
    const tests = text.match(/^\s*(it|test)(\.each)?\s*\(/gm) ?? [];
    return ` · ${tests.length} it/test`;
  }
  const names = [
    ...text.matchAll(
      /^export (?:default )?(?:abstract |async )*(?:class|function|const|enum) (\w+)/gm,
    ),
  ];
  return names.length ? ` · ${names.map((match) => match[1]).join(", ")}` : "";
}

function files() {
  const listed = execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
  }).split("\0");
  const folders = new Map();
  for (const file of listed) {
    if (!file || SKIPPED.test(file) || !existsSync(path.join(root, file)))
      continue;
    const folder = path.posix.dirname(file);
    folders.set(folder, [...(folders.get(folder) ?? []), file]);
  }
  return [...folders.keys()]
    .sort()
    .flatMap((folder) => [
      `### \`${folder}\``,
      "",
      ...folders
        .get(folder)
        .map(
          (file) =>
            `- [${path.posix.basename(file)}](<../${file}>)${summary(file)}`,
        ),
      "",
    ]);
}

const api = operations();
const [intro] = readFileSync(target, "utf8").split(MARKER);
const generated = [
  MARKER,
  "",
  "## API quản trị và API công khai",
  "",
  `${api.paths} đường dẫn, ${api.rows.length} thao tác. Gateway \`/gw\` nằm ngoài danh sách này. Dấu — là phản hồi không có nội dung.`,
  "",
  "| HTTP | Đường dẫn | operationId | 2xx | Kiểu nội dung |",
  "|---|---|---|---|---|",
  ...api.rows,
  "",
  "## Chỉ mục tệp",
  "",
  "Các tệp Git đang theo dõi, trừ ảnh và lockfile. Sau dấu · là tên được export, hoặc số ca kiểm thử.",
  "",
  ...files(),
];
writeFileSync(
  target,
  intro.trimEnd() + "\n\n" + generated.join("\n").trimEnd() + "\n",
);
console.log(`${api.rows.length} operations written to docs/AI_SOURCE_MAP.md`);
