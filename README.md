# Maven for Work-AiO

Adds a **Maven** tab to **Carson CLI**, the terminal and code window of Work-AiO, to the left of *Files*. It shows the
Maven projects of a repository as a tree and runs their goals. It also finds the versions of Maven on your Mac, and
downloads others.

![The Maven tab](images/maven.png)

## Install

It needs Work-AiO 0.3.0 or later, and Java for Maven itself.

1. In Carson CLI click `⚙`.
2. Enter `github.com/work-aio/aio-plugins-java-maven`, press `Enter`, look at the programs that are shown, and click
   *Install*.
3. Choose a project and click *Maven*.

## The tree

All Maven projects of the repository are there: the one at the top with its modules, and those in other folders that no
`pom.xml` has as a module. Each one has:

- **Lifecycle**: `clean`, `validate`, `compile`, `test`, `package`, `verify`, `install`, `site` and `deploy`
- **Plugins** with their goals
- **Dependencies** with their versions
- **Repositories**
- its modules

**Double-click** a phase or a goal to run it, click its `▶`, or press `Enter`. It runs in a tab, where you see the
output
and can stop it with `Ctrl+C`. The arrow keys work as in any tree.

### Load

When the tab is opened, it only reads the `pom.xml` files, and Maven is not started. Click **Load** to ask Maven for the
rest: profiles, plugins and versions that come from a parent, such as those of Spring Boot, and the goals of plugins. It
also downloads all libraries, and shows what it does in a tab.

After a `pom.xml` was changed, the tab says so. Click *Load* again.

### What runs

| You run | Maven gets |
| --- | --- |
| A phase of a project that has modules | The phase for all of it |
| `validate`, `compile`, `test`, `package`, `verify` or `install` of a module | `--projects` with the module and those in it, and `--also-make`: what it needs from the project is built too |
| `clean`, `site` or `deploy` of a module, or a goal of a plugin | `--projects` only: nothing else is deleted, uploaded or started |

`deploy` uploads to the shared repository of your project, so it asks first when you run it here.

These are saved for each project, and also count for the menu:

- **Profiles**: tick those that Maven should use.
- **Skip tests** adds `-DskipTests`, except when you run `test`.

*Load*, *Clean*, *Package* and *Install* are also in the menu of a project: right-click it on the left. There they are
for the `pom.xml` at the top.

## Which Maven is used

The button at the top right of the tab shows the version, and opens the choice. *Auto* takes the wrapper (`mvnw`) in the
folder of the Maven project, or the one at the top of the repository. Otherwise it takes the `mvn` that a terminal would
start, and then any other that was found. You can also choose one yourself. The list has what is in:

- the project itself (`mvnw`)
- `PATH`
- Homebrew and SDKMAN
- `~/.m2/wrapper`, where the wrappers of all projects keep theirs
- folders such as `/opt/apache-maven-3.9.9`, `/usr/local/maven` and `~/apache-maven-3.9.9`
- IntelliJ IDEA in *Applications*

## Download a version

Choose a version under *Download*. It comes from Maven Central, and is only kept when its checksum is right. Alpha, beta
and rc versions are not in the list. Then choose it above, for each project that should use it.

It is only used by this plugin: `PATH` and other installations stay as they are. *Remove* deletes only what was
downloaded here.

## What it does on your Mac

- It runs the scripts in [`scripts`](scripts), and `mvn` or `mvnw` when you ask for it. Maven runs code of the project,
  as it does in a terminal.
- It connects to `repo.maven.apache.org`: to list versions when you open the choice of Maven, and to download one.
  What Maven
  itself connects to depends on your project and settings.
- *Load* uses the `help` and `dependency` plugins of Maven.
- It saves downloads, choices and what *Load* found out in `~/Library/Application Support/aio-maven`. That folder
  stays when you remove the
  plugin; delete it if you do not need it any more.

## When something does not work

| | |
| --- | --- |
| *There is no Maven on this Mac* | Download a version in the tab |
| *… is not there any more* | The chosen version was removed or updated. Choose another one, or *Auto* |
| Profiles, versions or goals are missing | Click *Load* |
| *Not everything could be loaded* | The tab of *Load* tells why, for example a server that needs a password. What was found is shown |
| A project is missing | It is more than 5 folders deep, or in a folder that is hidden or called `src`, `target` or `node_modules` |
| A module cannot find another one | Run `install` for the whole project once |
| A download takes too long | It is stopped after 90 seconds. Try it again with a better connection |
| *JAVA_HOME* or *release version … not supported* | Maven uses the Java of your terminal. Set `JAVA_HOME` in the profile of your shell |

How to write plugins is explained in [aio-plugins-guide](https://github.com/work-aio/aio-plugins-guide).
