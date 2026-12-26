//! Gives the Windows program its icon and version details, with MinGW's `windres`.
//! Without it the program is the same, only plain.

use std::{env, fs, path::Path, process::Command};

fn main() {
    println!("cargo:rerun-if-changed=package/icon.ico");
    println!("cargo:rerun-if-changed=build.rs");
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") || env::var("CARGO_CFG_TARGET_ENV").as_deref() != Ok("gnu") {
        return;
    }
    let version = env::var("CARGO_PKG_VERSION").unwrap();
    let numbers = version.split(['.', '-']).take(3).collect::<Vec<_>>().join(",");
    let out = env::var("OUT_DIR").unwrap();
    let (script, object) = (Path::new(&out).join("viewer.rc"), Path::new(&out).join("viewer.o"));
    let text = format!(
        r#"1 ICON "package/icon.ico"
1 VERSIONINFO
FILEVERSION {numbers},0
PRODUCTVERSION {numbers},0
BEGIN
  BLOCK "StringFileInfo"
  BEGIN
    BLOCK "040904b0"
    BEGIN
      VALUE "CompanyName", "The Yapplay!"
      VALUE "FileDescription", "Defilade battle reports"
      VALUE "ProductName", "Defilade battle reports"
      VALUE "FileVersion", "{version}"
      VALUE "ProductVersion", "{version}"
    END
  END
  BLOCK "VarFileInfo"
  BEGIN
    VALUE "Translation", 0x409, 1200
  END
END
"#
    );
    fs::write(&script, text).unwrap();
    // Piped in, as windres cannot take a path with spaces.
    let made = Command::new("windres")
        .args(["-J", "rc", "-O", "coff", "-o"])
        .arg(&object)
        .stdin(fs::File::open(&script).unwrap())
        .status();
    if made.is_ok_and(|s| s.success()) {
        println!("cargo:rustc-link-arg-bins={}", object.display());
    } else {
        println!("cargo:warning=windres did not run, so the program has no icon");
    }
}
