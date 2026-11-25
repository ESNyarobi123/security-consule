"""Point a prebuilt Android app at the shared HIGHLINK release keystore.

Reads mobile/.signing/credentials.txt. Writes android/keystore.properties
and patches app/build.gradle plus gradle.properties. Safe to run twice.
"""

from pathlib import Path
import sys

ROOT = Path("/Users/eunice/case/Security console/mobile")
CREDS = ROOT / ".signing" / "credentials.txt"
STORE = ROOT / ".signing" / "highlink-release.jks"


def load_creds() -> dict[str, str]:
    out: dict[str, str] = {}
    for line in CREDS.read_text().splitlines():
        if "=" not in line:
            continue
        key, value = line.split("=", 1)
        out[key.strip()] = value
    for key in ("storePassword", "keyPassword", "alias"):
        if not out.get(key):
            raise SystemExit(f"missing {key} in {CREDS}")
    return out


def patch_gradle(app_gradle: Path, creds: dict[str, str]) -> None:
    text = app_gradle.read_text()
    loader = """
def keystorePropertiesFile = rootProject.file("keystore.properties")
def keystoreProperties = new Properties()
keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
"""
    if "keystorePropertiesFile" not in text:
        anchor = "def jscFlavor = 'org.webkit:android-jsc:+'\n"
        if anchor not in text:
            raise SystemExit(f"jscFlavor anchor missing in {app_gradle}")
        text = text.replace(anchor, anchor + loader, 1)

    debug_block = """    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }"""
    release_block = """    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            storeFile file(keystoreProperties['storeFile'])
            storePassword keystoreProperties['storePassword']
            keyAlias keystoreProperties['keyAlias']
            keyPassword keystoreProperties['keyPassword']
        }
    }"""
    if debug_block not in text and "storeFile file(keystoreProperties['storeFile'])" not in text:
        raise SystemExit(f"signingConfigs block not found in {app_gradle}")
    text = text.replace(debug_block, release_block, 1)
    text = text.replace(
        """        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
""",
        """        release {
            signingConfig signingConfigs.release
""",
        1,
    )
    app_gradle.write_text(text)


def write_properties(android: Path, creds: dict[str, str]) -> None:
    # Gradle property values keep spaces; the store path is absolute.
    (android / "keystore.properties").write_text(
        f"storeFile={STORE}\n"
        f"storePassword={creds['storePassword']}\n"
        f"keyAlias={creds['alias']}\n"
        f"keyPassword={creds['keyPassword']}\n"
    )


def patch_project_properties(android: Path) -> None:
    path = android / "gradle.properties"
    text = path.read_text()
    text = text.replace(
        "org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m",
        "org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=512m -Dfile.encoding=UTF-8",
    )
    # Phone ABIs only. x86/x86_64 are emulator slices and roughly double the APK.
    text = text.replace(
        "reactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64",
        "reactNativeArchitectures=armeabi-v7a,arm64-v8a",
    )
    path.write_text(text)


def main() -> None:
    android = Path(sys.argv[1]).resolve()
    if not (android / "app" / "build.gradle").is_file():
        raise SystemExit(f"not an android project: {android}")
    creds = load_creds()
    write_properties(android, creds)
    patch_gradle(android / "app" / "build.gradle", creds)
    patch_project_properties(android)
    print(f"release signing applied: {android}")


if __name__ == "__main__":
    main()
