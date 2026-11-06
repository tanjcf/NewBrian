function pathKey(value: string) {
  return value.replace(/[\\/]+$/g, "").replace(/\\/g, "/").toLowerCase();
}

export function normalizeProjectDirectory(value: unknown) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || !/^([a-zA-Z]:[\\/]|\\\\|\/)/.test(trimmed)) return "";
  return trimmed.replace(/[\\/]+$/g, "");
}

function parentOf(directory: string) {
  const trimmed = directory.replace(/[\\/]+$/g, "");
  const index = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (index <= 0) return "";
  const parent = trimmed.slice(0, index);
  if (/^[a-zA-Z]:$/.test(parent)) return `${parent}\\`;
  return parent;
}

export function suggestProjectDirectory(workspacePaths: readonly string[]) {
  const counts = new Map<string, { path: string; count: number }>();
  for (const raw of workspacePaths) {
    const normalized = normalizeProjectDirectory(raw);
    const parent = normalized ? parentOf(normalized) : "";
    if (!parent) continue;
    const key = pathKey(parent);
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { path: parent, count: 1 });
  }
  let best: { path: string; count: number } | null = null;
  for (const item of counts.values()) {
    if (!best || item.count > best.count) best = item;
  }
  return best?.path ?? "";
}

export function sanitizeProjectFolderName(name: string) {
  return name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/[. ]+$/g, "")
    .trim();
}

export function allocateBlankProjectPath(input: {
  parentDirectory: string;
  name: string;
  reservedPaths?: Iterable<string>;
  exists?: (candidate: string) => boolean;
}) {
  const parent = normalizeProjectDirectory(input.parentDirectory);
  if (!parent) throw new Error("请先选择项目目录。");
  const base = sanitizeProjectFolderName(input.name);
  if (!base) throw new Error("Project name is required.");
  const reserved = new Set([...(input.reservedPaths ?? [])].map((item) => pathKey(item)).filter(Boolean));
  const exists = input.exists ?? (() => false);
  const separator = parent.includes("\\") ? "\\" : "/";
  for (let suffix = 1; suffix < 100; suffix += 1) {
    const folderName = suffix === 1 ? base : `${base}-${suffix}`;
    const projectPath = `${parent}${separator}${folderName}`;
    if (reserved.has(pathKey(projectPath)) || exists(projectPath)) continue;
    return projectPath;
  }
  throw new Error("Unable to create a unique project folder.");
}

export function projectPathsEqual(left: string, right: string) {
  return pathKey(left) === pathKey(right);
}

/** Opening an existing project folder must not replace the saved parent directory. */
export function projectDirectoryAfterExistingFolder(savedDirectory: string, _openedFolder: string) {
  return normalizeProjectDirectory(savedDirectory);
}
