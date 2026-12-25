// Makes the projects that the tree shows from what scripts/find.sh prints.

const PLUGIN_GROUP = "org.apache.maven.plugins";

const decode = (base64) => new TextDecoder().decode(Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0)));
const childrenOf = (element, name) => Array.from(element?.children ?? []).filter(({ localName }) => localName === name);
const child = (element, name) => childrenOf(element, name)[0];
const textOf = (element, name) => child(element, name)?.textContent.trim() ?? "";

/** `web` and `../core` as Maven means it: from the folder of the pom.xml that names it. */
function join(folder, path) {
  const parts = folder === "." ? [] : folder.split("/");
  for (const part of path.replace(/(^|\/)pom\.xml$/, "").split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/") || ".";
}

/** Whether a name can be in a list for Maven, where some characters have a meaning. */
const isPlain = (name) => /^[^\s,!+?:-][^,\t\n\r]*$/.test(name);

const byName = (a, b) => a.name.localeCompare(b.name);

/** One pom.xml. What Maven would add, such as versions that a parent sets, is not known here. */
function readPom(folder, text) {
  const root = new DOMParser().parseFromString(text, "text/xml").documentElement;
  // What comes before a mistake can still be there, with "parsererror" in it.
  if (root.localName !== "project" || root.getElementsByTagName("parsererror").length) {
    return { folder, broken: true, name: folder, properties: {}, modules: [], profiles: [], dependencies: [], plugins: [], repositories: [], goals: new Map() };
  }
  const parent = child(root, "parent");
  const inProfiles = childrenOf(child(root, "profiles"), "profile");
  const group = textOf(root, "groupId") || textOf(parent, "groupId");
  const version = textOf(root, "version") || textOf(parent, "version");
  const properties = Object.fromEntries(Array.from(child(root, "properties")?.children ?? [], ({ localName, textContent }) => [localName, textContent.trim()]));
  return {
    folder,
    group,
    name: textOf(root, "artifactId") || folder,
    version,
    properties: { ...properties, "project.version": version, "project.groupId": group },
    modules: [root, ...inProfiles].flatMap((owner) => childrenOf(child(owner, "modules"), "module").map(({ textContent }) => join(folder, textContent.trim()))),
    profiles: inProfiles.map((profile) => textOf(profile, "id")).filter(isPlain),
    dependencies: childrenOf(child(root, "dependencies"), "dependency").map((item) => ({
      group: textOf(item, "groupId"),
      name: textOf(item, "artifactId"),
      version: textOf(item, "version"),
      scope: textOf(item, "scope"),
    })),
    plugins: childrenOf(child(child(root, "build"), "plugins"), "plugin").map((item) => ({
      group: textOf(item, "groupId") || PLUGIN_GROUP,
      name: textOf(item, "artifactId"),
      version: textOf(item, "version"),
    })),
    repositories: childrenOf(child(root, "repositories"), "repository").map((item) => ({ id: textOf(item, "id"), url: textOf(item, "url") })),
  };
}

/** Puts in what properties of the project and of those above it stand for. */
function fillIn(node, above) {
  const properties = { ...above, ...node.properties };
  const fill = (text) => {
    // A property can stand for another one, but not for ever.
    for (let time = 0; time < 5 && text.includes("${"); time += 1) text = text.replace(/\$\{([^}]+)\}/g, (all, name) => properties[name] ?? all);
    return text.includes("${") ? "" : text;
  };
  for (const list of [node.dependencies, node.plugins]) {
    for (const item of list) for (const field of ["group", "version"]) item[field] = fill(item[field]);
  }
  node.version = fill(node.version ?? "");
  for (const module of node.children) fillIn(module, properties);
}

/** The projects that no other one has as a module, each with its modules in it. */
function treeOf(poms) {
  const isModule = new Set([...poms.values()].flatMap(({ folder, modules }) => modules.filter((module) => module !== folder)));
  const seen = new Set();
  const build = (pom, root) => {
    seen.add(pom.folder);
    const node = { ...pom, root: root ?? pom.folder, state: "unknown", goals: new Map() };
    node.children = pom.modules.flatMap((folder) => (poms.has(folder) && !seen.has(folder) ? [build(poms.get(folder), node.root)] : [])).sort(byName);
    return node;
  };
  const roots = [...poms.values()].filter(({ folder }) => !isModule.has(folder)).map((pom) => build(pom));
  // Two that name each other have none above them.
  for (const pom of poms.values()) if (!seen.has(pom.folder)) roots.push(build(pom));
  for (const root of roots) fillIn(root, {});
  return roots;
}

/** A project and all modules in it. */
export const withModules = (node) => [node, ...node.children.flatMap(withModules)];

/** The path of a folder from another one that it is in, or beside. */
export function pathFrom(root, folder) {
  const from = root === "." ? [] : root.split("/");
  const to = folder === "." ? [] : folder.split("/");
  while (from.length && from[0] === to[0]) {
    from.shift();
    to.shift();
  }
  return [...from.map(() => ".."), ...to].join("/") || ".";
}

export function parse(output) {
  const result = { mavens: [], wrappers: new Map(), choice: {}, loading: false, more: false };
  const poms = new Map();
  const models = new Map();
  let model = null;
  let owner = null;
  for (const line of output.split("\n")) {
    const [kind, ...fields] = line.split("\t");
    if (kind === "maven") result.mavens.push({ source: fields[0], version: fields[1], path: fields[2] });
    else if (kind === "wrapper") result.wrappers.set(fields[0], fields[1]);
    else if (kind === "choice") result.choice[fields[0]] = fields[1];
    else if (kind === "loading" || kind === "more") result[kind] = true;
    else if (kind === "pom") poms.set(fields[0], readPom(fields[0], decode(fields[1])));
    else if (kind === "root") models.set(fields[0], (model = { state: fields[1], projects: new Map(), profiles: [], goals: new Map() }));
    else if (kind === "project") {
      owner = { group: fields[0], version: fields[2], dependencies: [], plugins: [], repositories: [] };
      model.projects.set(fields[1], owner);
    } else if (kind === "dependency") owner.dependencies.push({ group: fields[0], name: fields[1], version: fields[2], scope: fields[3] });
    else if (kind === "plugin") owner.plugins.push({ group: fields[0], name: fields[1], version: fields[2] });
    else if (kind === "repository") owner.repositories.push({ id: fields[0], url: fields[1] });
    else if (kind === "profile") model.profiles.push(fields[0]);
    else if (kind === "goals") model.goals.set(fields[0], { prefix: fields[1], goals: fields[2].split(" ").filter(Boolean) });
  }
  const roots = treeOf(poms);
  const profiles = new Set([...poms.values()].flatMap(({ profiles: own }) => own));
  for (const root of roots) {
    const loaded = models.get(root.folder);
    if (!loaded) continue;
    for (const id of loaded.profiles) if (isPlain(id)) profiles.add(id);
    for (const node of withModules(root)) {
      const known = loaded.projects.get(node.name);
      // Maven knows better than the file alone.
      if (known) Object.assign(node, known, { state: loaded.state, goals: loaded.goals });
    }
  }
  return { ...result, roots, profiles: [...profiles].sort() };
}

/** The modules that a goal is meant for, as a list for Maven. Empty for a whole project. */
export function modulesFor(node) {
  if (node.folder === node.root) return "";
  // Never left out: without it the goal would run for the whole project.
  if (!isPlain(pathFrom(node.root, node.folder))) throw new Error(`Maven cannot be given the folder "${node.folder}" as a module.`);
  return withModules(node)
    .map(({ folder }) => pathFrom(node.root, folder))
    .filter(isPlain)
    .join(",");
}
