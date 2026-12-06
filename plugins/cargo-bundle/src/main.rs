use clap::Parser;
use serde_json::Value;
use std::error::Error;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use zip::ZipWriter;
use zip::write::SimpleFileOptions;

type Result<T> = std::result::Result<T, Box<dyn Error>>;

struct Plugin {
    name: String,
    version: String,
    author: String,
    package_id: String,
}

#[derive(Parser)]
#[command(
    name = "cargo bundle",
    version,
    about = "Build and bundle Cargo WebAssembly plugins"
)]
struct Args {
    #[arg(long, default_value = "dist")]
    output_dir: PathBuf,

    #[arg(long)]
    release: bool,
}

fn main() -> Result<()> {
    run(Args::parse())
}

fn run(args: Args) -> Result<()> {
    clear_previous_bundle(&args.output_dir)?;
    let metadata = Command::new("cargo")
        .args(["metadata", "--no-deps", "--format-version", "1"])
        .output()?;
    if !metadata.status.success() {
        return Err("cargo metadata failed".into());
    }
    let metadata: Value = serde_json::from_slice(&metadata.stdout)?;
    let workspace_members = metadata["workspace_members"]
        .as_array()
        .ok_or("cargo metadata did not return workspace members")?;
    let is_workspace = workspace_members.len() > 1;
    let packages = metadata["packages"]
        .as_array()
        .ok_or("cargo metadata did not return packages")?;
    let mut plugins = Vec::new();

    for package in packages {
        let id = string_at(package, &["id"])?;
        if !workspace_members
            .iter()
            .any(|member| member.as_str() == Some(id))
        {
            continue;
        }
        let Some(_target) = package["targets"].as_array().and_then(|targets| {
            targets.iter().find(|target| {
                target["kind"]
                    .as_array()
                    .is_some_and(|kinds| kinds.iter().any(|kind| kind == "cdylib"))
            })
        }) else {
            continue;
        };

        let authors = package["authors"]
            .as_array()
            .map(|authors| {
                authors
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join(", ")
            })
            .unwrap_or_default();
        plugins.push(Plugin {
            name: string_at(package, &["name"])?.to_owned(),
            version: string_at(package, &["version"])?.to_owned(),
            author: if authors.is_empty() {
                "Unknown".to_owned()
            } else {
                authors
            },
            package_id: id.to_owned(),
        });
    }

    if plugins.is_empty() {
        return Err("workspace contains no cdylib package to bundle".into());
    }

    for plugin in &plugins {
        let mut command = Command::new("cargo");
        command
            .args([
                "build",
                "--package",
                &plugin.name,
                "--target",
                "wasm32-unknown-unknown",
                "--message-format=json-render-diagnostics",
            ])
            .stdout(Stdio::piped());
        if args.release {
            command.arg("--release");
        }
        let mut child = command.spawn()?;
        let stdout = child
            .stdout
            .take()
            .ok_or("could not capture cargo build output")?;
        let mut wasm = None;
        for line in BufReader::new(stdout).lines() {
            let line = line?;
            let Ok(message) = serde_json::from_str::<Value>(&line) else {
                continue;
            };
            if message["reason"] != "compiler-artifact"
                || message["package_id"].as_str() != Some(&plugin.package_id)
            {
                continue;
            }
            wasm = message["filenames"].as_array().and_then(|files| {
                files
                    .iter()
                    .filter_map(Value::as_str)
                    .map(PathBuf::from)
                    .find(|path| {
                        path.extension()
                            .is_some_and(|extension| extension == "wasm")
                    })
            });
        }
        if !child.wait()?.success() {
            return Err(format!("failed to build {}", plugin.name).into());
        }
        let wasm = wasm
            .ok_or_else(|| format!("cargo did not report a wasm artifact for {}", plugin.name))?;
        write_bundle(&args.output_dir, plugin, &wasm)?;
    }
    if is_workspace {
        let folders = plugins
            .iter()
            .map(|plugin| plugin.name.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        fs::write(args.output_dir.join("list.txt"), format!("{folders}\n"))?;
        zip_directory(&args.output_dir)?;
    }
    println!(
        "Bundled {} plugin(s) in {}",
        plugins.len(),
        args.output_dir.display()
    );
    Ok(())
}

fn clear_previous_bundle(directory: &Path) -> Result<()> {
    let current_dir = std::env::current_dir()?;
    let output_dir = normalize_path(if directory.is_absolute() {
        directory.to_owned()
    } else {
        current_dir.join(directory)
    });
    if current_dir.starts_with(&output_dir) {
        return Err("refusing to clear the current directory or one of its parents".into());
    }
    match fs::symlink_metadata(directory) {
        Ok(metadata) if metadata.file_type().is_dir() => fs::remove_dir_all(directory)?,
        Ok(_) => fs::remove_file(directory)?,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(error.into()),
    }

    let archive = directory.with_extension("zip");
    match fs::symlink_metadata(&archive) {
        Ok(metadata) if metadata.file_type().is_file() || metadata.file_type().is_symlink() => {
            fs::remove_file(archive)?
        }
        Ok(_) => return Err("bundle archive path exists and is not a file".into()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(error.into()),
    }
    Ok(())
}

fn normalize_path(path: PathBuf) -> PathBuf {
    let mut normalized = PathBuf::new();
    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                normalized.pop();
            }
            component => normalized.push(component.as_os_str()),
        }
    }
    normalized
}

fn zip_directory(directory: &Path) -> Result<()> {
    let archive_path = directory.with_extension("zip");
    let file = fs::File::create(archive_path)?;
    let mut archive = ZipWriter::new(file);
    add_directory_files(&mut archive, directory, directory)?;
    archive.finish()?;
    Ok(())
}

fn add_directory_files(
    archive: &mut ZipWriter<fs::File>,
    root: &Path,
    directory: &Path,
) -> Result<()> {
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        let path = entry.path();
        let file_type = entry.file_type()?;
        if file_type.is_dir() {
            add_directory_files(archive, root, &path)?;
        } else if file_type.is_file() {
            let name = path
                .strip_prefix(root)?
                .to_string_lossy()
                .replace('\\', "/");
            archive.start_file(name, SimpleFileOptions::default())?;
            std::io::copy(&mut fs::File::open(path)?, archive)?;
        }
    }
    Ok(())
}

fn write_bundle(
    output_dir: &std::path::Path,
    plugin: &Plugin,
    wasm: &std::path::Path,
) -> Result<()> {
    fs::create_dir_all(output_dir)?;
    let destination = output_dir.join(&plugin.name);
    fs::create_dir_all(&destination)?;
    fs::write(
        destination.join("manifest.toml"),
        format!(
            "name = \"{}\"\nauthor = \"{}\"\nversion = \"{}\"\n",
            toml_escape(&plugin.name),
            toml_escape(&plugin.author),
            toml_escape(&plugin.version)
        ),
    )?;
    fs::copy(wasm, destination.join("main.wasm"))?;
    Ok(())
}

fn string_at<'a>(value: &'a Value, path: &[&str]) -> Result<&'a str> {
    let value = path.iter().try_fold(value, |value, key| {
        value
            .get(*key)
            .ok_or_else(|| std::io::Error::other("missing metadata field"))
    })?;
    value
        .as_str()
        .ok_or_else(|| std::io::Error::other("metadata field is not a string").into())
}

fn toml_escape(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', "\\n")
        .replace('\r', "\\r")
}
