import { load as loadText, onProject, open, project, run, save as saveText } from "./bridge.js";
import { modulesFor, parse } from "./model.js";
import { createTree, make } from "./tree.js";

const PHASES = ["clean", "validate", "compile", "test", "package", "verify", "install", "site", "deploy"];
const TOLD_BY_LOAD = "Click Load to see all of them.";

const at = (id) => document.getElementById(id);
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
/** What find.sh told about the project on screen, and the text that it told it with. */
let found = null;
let told = "";
let name = "";
/** Counts the projects that were on screen. An answer to an earlier one is of no use any more. */
let turn = 0;
/** What is still being saved: a goal must not start before. */
let saving = Promise.resolve();
/** The project that waits to be deployed. */
let toDeploy = null;
let openItems = new Set();
let tree = null;

function say(id, message, isError = false) {
  at(id).textContent = message;
  at(id).classList.toggle("error", isError);
}

/** Runs a command in the background and gives what it printed. */
async function task(command, input) {
  const { code, output, error } = await run(command, input);
  if (code !== 0) throw new Error(error.trim() || "It was stopped.");
  return output;
}

/** For what the user started: tells when it did not work. */
const attempt = (action) => async (...values) => {
  const mine = turn;
  try {
    await action(...values);
  } catch (problem) {
    if (mine === turn) say("status", problem.message, true);
  }
};

// ---------- running ----------

/** `goal` is a phase, or the whole name of a goal of a plugin. */
const start = attempt(async (goal, node) => {
  const mine = turn;
  at("confirm").hidden = true;
  await saving;
  // It would run in the project that is on screen now.
  if (mine !== turn) return;
  const target = [node.root, modulesFor(node)];
  if (PHASES.includes(goal)) await open(goal, target.join("\t"));
  else await open("goal", [...target, goal].join("\t"));
});

function askToDeploy(node) {
  toDeploy = node;
  at("confirm-text").textContent = `Upload ${node.name}${node.children.length ? " and its modules" : ""} to the shared repository?`;
  at("confirm").hidden = false;
  at("confirm-no").focus();
}

const load = attempt(async () => {
  const mine = turn;
  await saving;
  if (mine !== turn) return;
  at("load").disabled = true;
  try {
    await open("load", found.roots.map(({ folder }) => folder).join("\n"));
    say("status", "Loading. The tab shows what Maven does.");
    await follow(mine);
  } finally {
    if (mine === turn) at("load").disabled = false;
  }
});

/** Shows what "Load" finds out, until it has ended. */
async function follow(mine) {
  for (let quiet = 0; mine === turn && quiet < 4; ) {
    await wait(1500);
    if (mine !== turn) return;
    await refresh();
    quiet = found?.loading ? 0 : quiet + 1;
  }
  if (mine === turn && found) drawStatus();
}

// ---------- the tree ----------

const hint = (id, label) => ({ id, label: "", detail: label });

function list(node, kind, label, picture, items) {
  const id = `${node.folder}:${kind}`;
  // Without "Load" only what is written in this pom.xml is known.
  const more = node.state === "unknown" ? [hint(`${id}:hint`, TOLD_BY_LOAD)] : items.length ? [] : [hint(`${id}:none`, "None")];
  return { id, label, icon: picture, children: [...items, ...more] };
}

const coordinates = ({ group, name: artifact, version }) => [group, artifact, version].filter(Boolean).join(":");

function pluginItem(node, plugin) {
  const whole = coordinates(plugin);
  const id = `${node.folder}:plugin:${plugin.group}:${plugin.name}`;
  const known = node.goals.get(whole);
  return {
    id,
    label: known?.prefix || plugin.name,
    detail: `(${whole})`,
    icon: "goal",
    title: whole,
    ...(known && {
      children: known.goals.map((goal) => ({
        id: `${id}:${goal}`,
        label: `${known.prefix}:${goal}`,
        icon: "goal",
        title: "Double-click to run",
        // With its version: the prefix alone could mean another one.
        run: () => void start(`${whole}:${goal}`, node),
      })),
    }),
  };
}

function projectItem(node) {
  if (node.broken) return { id: node.folder, label: node.name, icon: "project", detail: "pom.xml cannot be read" };
  const inOther = node.folder === node.root && node.folder !== "." && node.folder !== node.name;
  return {
    id: node.folder,
    label: node.name,
    icon: "project",
    detail: inOther ? node.folder : "",
    title: `${coordinates(node)}\n${node.folder === "." ? "" : `${node.folder}/`}pom.xml`,
    children: [
      {
        id: `${node.folder}:lifecycle`,
        label: "Lifecycle",
        icon: "lifecycle",
        children: PHASES.map((phase) => ({
          id: `${node.folder}:lifecycle:${phase}`,
          label: phase,
          icon: "goal",
          title: "Double-click to run",
          run: () => (phase === "deploy" ? askToDeploy(node) : void start(phase, node)),
        })),
      },
      list(node, "plugins", "Plugins", "lifecycle", node.plugins.map((plugin) => pluginItem(node, plugin))),
      list(
        node,
        "dependencies",
        "Dependencies",
        "dependencies",
        node.dependencies.map((item, index) => ({
          id: `${node.folder}:dependencies:${index}`,
          label: coordinates(item),
          detail: item.scope && item.scope !== "compile" ? `(${item.scope})` : "",
          icon: "library",
          title: coordinates(item),
        })),
      ),
      list(
        node,
        "repositories",
        "Repositories",
        "checked",
        node.repositories.map(({ id, url }, index) => ({ id: `${node.folder}:repositories:${index}`, label: id, detail: `(${url})`, icon: "library", title: url })),
      ),
      ...node.children.map(projectItem),
    ],
  };
}

const chosenProfiles = () => (found.choice.profiles ? found.choice.profiles.split(",") : []);

function drawTree() {
  const profiles = {
    id: "profiles",
    label: "Profiles",
    icon: "checked",
    children: found.profiles.map((profile) => ({
      id: `profiles:${profile}`,
      label: profile,
      checked: chosenProfiles().includes(profile),
      check(on) {
        const others = chosenProfiles().filter((other) => other !== profile);
        choose({ profiles: (on ? [...others, profile] : others).join(",") });
      },
    })),
  };
  tree.show([...(found.profiles.length ? [profiles] : []), ...found.roots.map(projectItem)]);
}

// ---------- the rest of the page ----------

function drawStatus() {
  const { roots, more, loading } = found;
  if (loading) return say("status", "Loading. The tab shows what Maven does.");
  if (!roots.length) return say("status", "There is no pom.xml in this project.");
  if (more) return say("status", "There are more projects in this repository than can be shown.");
  if (roots.some(({ state }) => state === "stale")) return say("status", "A pom.xml was changed. Click Load to update the tree.");
  say("status", "");
}

const nameOf = ({ version, source }) => `${version || "Unknown version"} · ${source}`;

/** The Maven that is used when nothing was chosen; the same as in common.sh. */
function automatic() {
  const { mavens, wrappers } = found;
  if (wrappers.has(".")) return { version: wrappers.get(".") || "wrapper", path: "./mvnw" };
  const first = mavens[0];
  if (wrappers.size) return { version: first?.version || "wrapper", path: `mvnw where a project has one${first ? `, otherwise ${first.path}` : ""}` };
  return first;
}

function drawMavens() {
  const { mavens, wrappers, choice } = found;
  const auto = automatic();
  const wanted = choice.maven || "auto";
  const options = [make("option", { value: "auto" }, auto ? `Auto (${auto.version})` : "Auto")];
  if (wrappers.size) options.push(make("option", { value: "wrapper" }, "Wrapper of this project"));
  const names = new Set();
  for (const maven of mavens) {
    // The wrapper of Maven can have the same version several times.
    if (names.has(nameOf(maven)) && maven.path !== wanted) continue;
    names.add(nameOf(maven));
    options.push(make("option", { value: maven.path }, nameOf(maven)));
  }
  const isThere = options.some(({ value }) => value === wanted);
  if (!isThere) options.push(make("option", { value: wanted }, "Not there any more"));
  at("maven").replaceChildren(...options);
  at("maven").value = wanted;

  const used = wanted === "auto" ? auto : wanted === "wrapper" ? { version: "wrapper", path: "mvnw of the project" } : mavens.find(({ path }) => path === wanted);
  at("versions").textContent = used && isThere ? `Maven ${used.version || "?"} ▾` : "No Maven ▾";
  at("versions").classList.toggle("danger", !used || !isThere);
  if (!isThere) say("maven-path", `${wanted} is not there any more. Choose another one.`, true);
  else if (!used) say("maven-path", "There is no Maven on this Mac. Download one below.", true);
  else say("maven-path", used.path);

  at("downloaded").replaceChildren(
    ...mavens.filter(({ source }) => source === "Downloaded").map(({ version }) => {
      const button = make("button", { type: "button" }, "Remove");
      button.onclick = () => {
        // There are no dialogs here, so the button asks itself.
        if (button.textContent === "Remove") {
          button.textContent = "Really remove?";
          button.className = "danger";
          // WebKit does not give a button the focus when it is clicked.
          button.focus();
          button.onblur = () => Object.assign(button, { textContent: "Remove", className: "" });
        } else void change("remove", version, `Removing ${version}…`, `Maven ${version} is removed.`);
      };
      return make("li", {}, `Maven ${version}`, button);
    }),
  );
}

function draw() {
  at("bar").hidden = false;
  at("load").disabled = !found.roots.length || found.loading;
  at("skip-tests").setAttribute("aria-pressed", String(found.choice["skip-tests"] === "yes"));
  drawStatus();
  drawMavens();
  drawTree();
}

/** Reads the project again. Nothing is drawn when nothing is different. */
async function refresh() {
  const mine = turn;
  await saving.catch(() => {});
  const text = await task("find");
  if (mine !== turn || text === told) return;
  told = text;
  found = parse(text);
  draw();
}

/** Shows the project that is on screen now. */
const showProject = attempt(async () => {
  turn += 1;
  const mine = turn;
  found = null;
  told = "";
  for (const id of ["bar", "tools", "confirm"]) at(id).hidden = true;
  at("versions").setAttribute("aria-expanded", "false");
  at("tree").replaceChildren();
  say("status", "");
  const now = await project();
  if (mine !== turn) return;
  if (!now) return say("status", "Choose a project first.");
  name = now.name;
  const kept = await loadText(`open:${name}`);
  if (mine !== turn) return;
  openItems = new Set(kept ? JSON.parse(kept) : ["profiles", "."]);
  tree = createTree(at("tree"), openItems, () => void saveText(`open:${name}`, JSON.stringify([...openItems])).catch(() => {}));
  await refresh();
  if (mine === turn && found.loading) void attempt(follow)(mine);
});

function choose(change) {
  const mine = turn;
  found.choice = { maven: "auto", "skip-tests": "no", profiles: "", ...found.choice, ...change };
  told = "";
  draw();
  const lines = Object.entries(found.choice).map(([key, value]) => `${key}\t${value}\n`);
  const saved = saving.catch(() => {}).then(() => {
    // The app would save it for the project that is on screen now.
    if (mine !== turn) throw new Error("The project was changed meanwhile.");
    return task("choose", lines.join(""));
  });
  saving = saved;
  void saved.catch(async (problem) => {
    // What waits for it does not start. After that the buttons are of use again, with what is really saved.
    if (saving === saved) saving = Promise.resolve();
    if (mine !== turn) return;
    told = "";
    await refresh().catch(() => {});
    if (mine === turn) say("status", problem.message, true);
  });
}

/** Downloads or removes a version. */
async function change(command, version, doing, done) {
  at("download").disabled = true;
  say("download-status", doing);
  try {
    await task(command, `${version}\n`);
    say("download-status", done);
  } catch (problem) {
    say("download-status", problem.message, true);
  }
  at("download").disabled = false;
  await attempt(refresh)();
}

async function listVersions() {
  if (at("version").options.length) return;
  at("download").disabled = true;
  try {
    const versions = (await task("versions")).split("\n").filter(Boolean);
    at("version").replaceChildren(...versions.map((version) => make("option", { value: version }, version)));
    at("download").disabled = false;
    say("download-status", "");
  } catch (problem) {
    say("download-status", `The versions could not be listed. ${problem.message}`, true);
  }
}

at("load").onclick = () => void load();
at("skip-tests").onclick = () => choose({ "skip-tests": found.choice["skip-tests"] === "yes" ? "no" : "yes" });
at("versions").onclick = () => {
  const isOpen = at("tools").hidden;
  at("tools").hidden = !isOpen;
  at("versions").setAttribute("aria-expanded", String(isOpen));
  if (isOpen) void listVersions();
};
at("maven").onchange = () => choose({ maven: at("maven").value });
at("download").onclick = () => {
  const { value } = at("version");
  void change("download", value, `Downloading ${value}…`, `Maven ${value} is ready. Choose it above.`);
};
at("confirm-yes").onclick = () => void start("deploy", toDeploy);
at("confirm-no").onclick = () => (at("confirm").hidden = true);
// The page is not told when it is shown again, or when a pom.xml was changed.
document.documentElement.addEventListener("mouseenter", () => found && void attempt(refresh)());
onProject(() => void showProject());
await showProject();
