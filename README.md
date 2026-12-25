# Maven for Work-AiO

Adds a **Maven** tab to **Carson CLI**, the terminal and code window of Work-AiO, to the left of *Files*. It finds the
versions of Maven on your Mac, downloads others, and runs Maven in the project that is open.

![The Maven tab](images/maven.png)

## Install

It needs Work-AiO 0.3.0 or later, and Java for Maven itself.

1. In Carson CLI click `⚙`.
2. Enter `github.com/work-aio/aio-plugins-java-maven`, press `Enter`, look at the programs that are shown, and click
   *Install*.
3. Choose a project and click *Maven*.

## Run Maven

Each button opens a tab, where you see the output and can stop it with `Ctrl+C`.

| Button | Runs | |
| --- | --- | --- |
| Load | `mvn --update-snapshots dependency:go-offline` | Downloads the libraries and plugins, and reads `pom.xml` again |
| Clean | `mvn clean` | Deletes what was built |
| Compile | `mvn compile` | |
| Test | `mvn test` | Also runs tests when *Skip tests* is on |
| Package | `mvn package` | Builds the `.jar` or `.war` |
| Verify | `mvn verify` | |
| Install | `mvn install` | Puts the result into `~/.m2` on this Mac |
| Deploy | `mvn deploy` | Uploads the result to the shared repository. Asks first |

*Load*, *Clean*, *Package* and *Install* are also in the menu of a project: right-click it on the left.

What you choose is saved for each project, and counts for the menu too:

- **Skip tests** adds `-DskipTests`.
- **Modules**: only these are built, and what they need from the project. *Clean* and *Deploy* only take the modules
  that you chose, and nothing else.
- **Profiles** are those in the `pom.xml` files of the project.

After you changed a `pom.xml`, click *Refresh* or *Load*.

## Which Maven is used

*Auto* takes the wrapper (`mvnw`) of the project if it has one. Otherwise it takes the `mvn` that a terminal would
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
- It connects to `repo.maven.apache.org`: to list versions when the tab is opened, and to download one. What Maven
  itself connects to depends on your project and settings.
- It saves downloads and choices in `~/Library/Application Support/aio-maven`. That folder stays when you remove the
  plugin; delete it if you do not need it any more.

## When something does not work

| | |
| --- | --- |
| *There is no Maven on this Mac* | Download a version in the tab |
| *… is not there any more* | The chosen version was removed or updated. Choose another one, or *Auto* |
| *This project has no pom.xml* | It has to be at the top of the project |
| A module or a profile is missing | Its name has a comma or begins with `-`, `!`, `+`, `?` or `:`; or its folder is more than 5 levels deep or below `src` or `target` |
| A download takes too long | It is stopped after 90 seconds. Try it again with a better connection |
| *JAVA_HOME* or *release version … not supported* | Maven uses the Java of your terminal. Set `JAVA_HOME` in the profile of your shell |

How to write plugins is explained in [aio-plugins-guide](https://github.com/work-aio/aio-plugins-guide).
