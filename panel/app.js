import { onProject, open, project, run } from "./bridge.js";

const GOALS = [
  ["load", "Load", "Reads pom.xml again and downloads the libraries"],
  ["clean", "Clean", "Deletes what was built"],
  ["compile", "Compile", "Compiles the code"],
  ["test", "Test", "Runs the tests, also when tests are skipped otherwise"],
  ["package", "Package", "Builds the .jar or .war"],
  ["verify", "Verify", "Runs all checks, such as integration tests"],
  ["install", "Install", "Puts the result into the repository on this Mac"],
  ["deploy", "Deploy", "Uploads the result to the shared repository"],
];

const at = (id) => document.getElementById(id);
/** What find.sh told about the project on screen. */
let found = null;
/** The last time that the project was read. An answer to an earlier one is of no use any more. */
let turn = 0;
/** What is still being saved: a goal must not start before. */
let saving = Promise.resolve();

function make(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  // As text, never as HTML: names come from files that somebody else may have written.
  element.append(...children);
  return element;
}

function say(id, message, isError = false) {
  at(id).textContent = message;
  at(id).classList.toggle("error", isError);
}

/** Runs a command and gives what it printed. */
async function task(command, input) {
  const { code, output, error } = await run(command, input);
  if (code !== 0) throw new Error(error.trim() || "It was stopped.");
  return output;
}

// ---------- what find.sh tells ----------

const decode = (base64) => new TextDecoder().decode(Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0)));
const child = (element, name) => Array.from(element?.children ?? []).find(({ localName }) => localName === name);
const childrenOf = (element, name) => Array.from(element?.children ?? []).filter(({ localName }) => localName === name);
const textOf = (element, name) => child(element, name)?.textContent.trim() ?? "";

/** `web` and `../core` as Maven means it: from the folder of the pom.xml that names it. */
function join(folder, path) {
  const parts = folder === "." ? [] : folder.split("/");
  for (const part of path.replace(/\/pom\.xml$/, "").split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/") || ".";
}

/** Whether a name can be in a list for Maven, where some characters have a meaning. */
const isPlain = (name) => /^[^\s,!+?:-][^,\t\n\r]*$/.test(name);

function readPoms(poms) {
  const modules = [];
  const profiles = new Set();
  const seen = new Set();
  let canDeploy = false;
  let problem = "";
  const visit = (folder) => {
    if (seen.has(folder) || !poms.has(folder)) return;
    seen.add(folder);
    const root = new DOMParser().parseFromString(poms.get(folder), "text/xml").documentElement;
    // What comes before the mistake can still be there, with this element in it.
    if (root.localName !== "project" || root.getElementsByTagName("parsererror").length) {
      problem ||= `${folder === "." ? "" : `${folder}/`}pom.xml cannot be read.`;
      return;
    }
    if (folder !== ".") modules.push(folder);
    const inProfiles = childrenOf(child(root, "profiles"), "profile");
    for (const profile of inProfiles) if (isPlain(textOf(profile, "id"))) profiles.add(textOf(profile, "id"));
    for (const owner of [root, ...inProfiles]) {
      canDeploy ||= Boolean(child(owner, "distributionManagement"));
      for (const { textContent } of childrenOf(child(owner, "modules"), "module")) visit(join(folder, textContent.trim()));
    }
  };
  visit(".");
  return { modules: modules.filter(isPlain), profiles: [...profiles], canDeploy, problem };
}

function parse(output) {
  const result = { mavens: [], wrapper: null, auto: "", choice: {} };
  const poms = new Map();
  for (const line of output.split("\n")) {
    const [kind, ...fields] = line.split("\t");
    if (kind === "maven") result.mavens.push({ source: fields[0], version: fields[1], path: fields[2] });
    else if (kind === "wrapper") result.wrapper = { version: fields[0] };
    else if (kind === "auto") result.auto = fields[0];
    else if (kind === "choice") result.choice[fields[0]] = fields[1];
    else if (kind === "pom") poms.set(fields[0], decode(fields[1]));
  }
  return { ...result, hasPom: poms.has("."), ...readPoms(poms) };
}

// ---------- drawing ----------

const nameOf = ({ version, source }) => `${version || "Unknown version"} · ${source}`;
const listOf = (text) => (text ? text.split(",") : []);

function checks(id, names, chosen) {
  at(`${id}-box`).hidden = !names.length;
  at(id).replaceChildren(
    ...names.map((name) =>
      make("label", { className: "check" }, make("input", { type: "checkbox", value: name, checked: chosen.includes(name), onchange: save }), name),
    ),
  );
}

const checked = (id) => Array.from(at(id).querySelectorAll("input:checked"), ({ value }) => value);

function describeMaven() {
  const { mavens, auto } = found;
  const value = at("maven").value;
  const path = value === "auto" ? auto : value;
  if (!path) return say("maven-path", "There is no Maven on this Mac. Download one below.", true);
  if (path !== "wrapper" && !mavens.some((maven) => maven.path === path)) {
    return say("maven-path", `${path} is not there any more. Choose another one.`, true);
  }
  say("maven-path", path === "wrapper" ? "./mvnw of this project" : path);
}

function drawMavens() {
  const { mavens, wrapper, auto, choice } = found;
  const automatic = auto === "wrapper" ? wrapper.version || "wrapper" : mavens.find(({ path }) => path === auto)?.version;
  const wanted = choice.maven || "auto";
  const options = [make("option", { value: "auto" }, automatic ? `Auto (${automatic})` : "Auto")];
  if (wrapper) options.push(make("option", { value: "wrapper" }, nameOf({ version: wrapper.version, source: "Wrapper of this project" })));
  const names = new Set();
  for (const maven of mavens) {
    // The wrapper of Maven can have the same version several times.
    if (names.has(nameOf(maven)) && maven.path !== wanted) continue;
    names.add(nameOf(maven));
    options.push(make("option", { value: maven.path }, nameOf(maven)));
  }
  if (!options.some(({ value }) => value === wanted)) options.push(make("option", { value: wanted }, "Not there any more"));
  at("maven").replaceChildren(...options);
  at("maven").value = wanted;
  describeMaven();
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
  const { choice, modules, profiles, hasPom, problem } = found;
  say("status", hasPom ? problem : "This project has no pom.xml.", Boolean(hasPom && problem));
  at("project").hidden = !hasPom;
  at("tools").hidden = false;
  at("confirm").hidden = true;
  at("skip-tests").checked = choice["skip-tests"] === "yes";
  checks("modules", modules, listOf(choice.modules));
  checks("profiles", profiles, listOf(choice.profiles));
  drawMavens();
}

// ---------- what the user does ----------

async function refresh() {
  turn += 1;
  const mine = turn;
  const now = await project().catch(() => null);
  if (mine !== turn) return;
  if (!now) {
    found = null;
    at("project").hidden = true;
    at("tools").hidden = true;
    say("status", "Choose a project first.");
    return;
  }
  try {
    const next = parse(await task("find"));
    if (mine !== turn) return;
    found = next;
    draw();
  } catch (problem) {
    if (mine === turn) say("status", problem.message, true);
  }
}

function save() {
  const mine = turn;
  found.choice = {
    maven: at("maven").value,
    "skip-tests": at("skip-tests").checked ? "yes" : "no",
    modules: checked("modules").join(","),
    profiles: checked("profiles").join(","),
  };
  describeMaven();
  const lines = Object.entries(found.choice).map(([name, value]) => `${name}\t${value}\n`);
  const last = saving.catch(() => {}).then(() => {
    // The app would save it for the project that is on screen now.
    if (mine !== turn) throw new Error("The project was changed meanwhile.");
    return task("choose", lines.join(""));
  });
  saving = last;
  last.catch((problem) => mine === turn && say("status", problem.message, true));
}

async function start(goal) {
  const mine = turn;
  at("confirm").hidden = true;
  try {
    await saving;
    if (mine !== turn) return;
    await open(goal);
    if (goal === "load") await refresh();
  } catch (problem) {
    if (mine === turn) say("status", problem.message, true);
  }
}

function askToDeploy() {
  const chosen = checked("modules");
  at("confirm-text").textContent = [
    `Upload ${chosen.length ? chosen.join(", ") : "the whole project"} to the shared repository?`,
    found.canDeploy ? "" : "No pom.xml here names one; it may come from a parent or from your settings.",
  ].join(" ").trim();
  at("confirm").hidden = false;
  at("confirm-no").focus();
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
  await refresh();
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

at("goals").append(
  ...GOALS.map(([id, label, title]) =>
    make("button", { type: "button", title, onclick: () => (id === "deploy" ? askToDeploy() : start(id)) }, label),
  ),
);
at("confirm-yes").onclick = () => start("deploy");
at("confirm-no").onclick = () => (at("confirm").hidden = true);
at("skip-tests").onchange = save;
at("maven").onchange = save;
at("download").onclick = () => {
  const { value } = at("version");
  void change("download", value, `Downloading ${value}…`, `Maven ${value} is ready. Choose it above.`);
};
at("refresh").onclick = async () => {
  await refresh();
  if (found) await listVersions();
};
onProject(async () => {
  await refresh();
  if (found) await listVersions();
});

await refresh();
// Commands need a project, also this one.
if (found) await listVersions();
