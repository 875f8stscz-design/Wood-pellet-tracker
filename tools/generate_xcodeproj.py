#!/usr/bin/env python3
"""Generates PelletTracker.xcodeproj/project.pbxproj for the Swift sources in PelletTracker/."""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "PelletTracker")
OUT = os.path.join(ROOT, "PelletTracker.xcodeproj", "project.pbxproj")

SWIFT_FILES = [
    "PelletTrackerApp.swift",
    "Models/Entry.swift",
    "Models/AppSettings.swift",
    "Logic/BunkerMath.swift",
    "CloudKit/CloudKitStore.swift",
    "Views/ContentView.swift",
    "Views/LogListView.swift",
    "Views/EntryFormView.swift",
    "Views/BunkerStatusView.swift",
    "Views/StatsView.swift",
    "Views/SettingsView.swift",
]
RESOURCE_FILES = ["Assets.xcassets"]
OTHER_FILES = ["Info.plist", "PelletTracker.entitlements"]

FILE_TYPES = {
    "Info.plist": "text.plist.xml",
    "PelletTracker.entitlements": "text.plist.entitlements",
    "Assets.xcassets": "folder.assetcatalog",
}


class Project:
    def __init__(self):
        self.objects = {}
        self._counter = 0

    def uuid(self):
        self._counter += 1
        return "%024X" % (0xA17E57000000000000000000 + self._counter)

    def add(self, body):
        u = self.uuid()
        self.objects[u] = body
        return u


def build():
    p = Project()

    # File references
    file_refs = {}
    build_files = {}
    for rel in SWIFT_FILES + RESOURCE_FILES + OTHER_FILES:
        name = os.path.basename(rel)
        if rel.endswith(".swift"):
            ftype = "sourcecode.swift"
        else:
            ftype = FILE_TYPES[name]
        file_refs[rel] = p.add(
            "{isa = PBXFileReference; lastKnownFileType = %s; path = %s; sourceTree = \"<group>\"; }" % (ftype, name)
        )
        if rel.endswith(".swift"):
            build_files[rel] = p.add(
                "{isa = PBXBuildFile; fileRef = %s /* %s */; }" % (file_refs[rel], name)
            )

    assets_build_file = p.add(
        "{isa = PBXBuildFile; fileRef = %s /* Assets.xcassets */; }" % file_refs["Assets.xcassets"]
    )

    product_ref = p.add(
        "{isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; "
        "path = PelletTracker.app; sourceTree = BUILT_PRODUCTS_DIR; }"
    )

    # Groups
    def group(path, children):
        child_text = "\n".join("\t\t\t\t%s," % c for c in children)
        return p.add(
            "{isa = PBXGroup; children = (\n%s\n\t\t\t); path = %s; sourceTree = \"<group>\"; }"
            % (child_text, path if path else "")
        )

    models_group = group("Models", [file_refs[f] for f in SWIFT_FILES if f.startswith("Models/")])
    logic_group = group("Logic", [file_refs[f] for f in SWIFT_FILES if f.startswith("Logic/")])
    cloudkit_group = group("CloudKit", [file_refs[f] for f in SWIFT_FILES if f.startswith("CloudKit/")])
    views_group = group("Views", [file_refs[f] for f in SWIFT_FILES if f.startswith("Views/")])

    top_files = [file_refs[f] for f in SWIFT_FILES if "/" not in f] + \
                [file_refs[f] for f in OTHER_FILES]
    pellet_group = group("PelletTracker", top_files + [models_group, logic_group, cloudkit_group, views_group, file_refs["Assets.xcassets"]])
    products_group = group("Products", [product_ref])
    main_group = p.add(
        "{isa = PBXGroup; children = (\n\t\t\t\t%s,\n\t\t\t\t%s,\n\t\t\t); sourceTree = \"<group>\"; }"
        % (pellet_group, products_group)
    )

    # Build phases
    sources_files = "\n".join("\t\t\t\t%s /* %s in Sources */," % (build_files[f], os.path.basename(f)) for f in SWIFT_FILES)
    sources_phase = p.add(
        "{isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = (\n%s\n\t\t\t); "
        "runOnlyForDeploymentPostprocessing = 0; }" % sources_files
    )
    frameworks_phase = p.add(
        "{isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = (\n\t\t\t); "
        "runOnlyForDeploymentPostprocessing = 0; }"
    )
    resources_phase = p.add(
        "{isa = PBXResourcesBuildPhase; buildActionMask = 2147483647; files = (\n\t\t\t\t%s /* Assets.xcassets in Resources */,\n\t\t\t); "
        "runOnlyForDeploymentPostprocessing = 0; }" % assets_build_file
    )

    # Target
    target = p.add(
        "{isa = PBXNativeTarget; buildConfigurationList = TARGET_CONFIG_LIST; buildPhases = (\n"
        "\t\t\t\t%s /* Sources */,\n\t\t\t\t%s /* Frameworks */,\n\t\t\t\t%s /* Resources */,\n"
        "\t\t\t); name = PelletTracker; productName = PelletTracker; productReference = %s /* PelletTracker.app */; "
        "productType = \"com.apple.product-type.application\"; }" % (sources_phase, frameworks_phase, resources_phase, product_ref)
    )

    # Configurations
    def config(name, settings):
        lines = ",\n".join("\t\t\t\t%s = %s;" % kv for kv in settings)
        return p.add("{isa = XCBuildConfiguration; buildSettings = {\n%s\n\t\t\t}; name = %s; }" % (lines, name))

    project_debug = config("Debug", [
        ("ALWAYS_SEARCH_USER_PATHS", "NO"),
        ("COPY_PHASE_STRIP", "NO"),
        ("DEBUG_INFORMATION_FORMAT", "dwarf"),
        ("ENABLE_TESTABILITY", "YES"),
        ("GCC_OPTIMIZATION_LEVEL", "0"),
        ("IPHONEOS_DEPLOYMENT_TARGET", "16.0"),
        ("ONLY_ACTIVE_ARCH", "YES"),
        ("SDKROOT", "iphoneos"),
        ("SWIFT_ACTIVE_COMPILATION_CONDITIONS", "\"DEBUG $(inherited)\""),
        ("SWIFT_OPTIMIZATION_LEVEL", "\"-Onone\""),
        ("SWIFT_VERSION", "5.0"),
    ])
    project_release = config("Release", [
        ("ALWAYS_SEARCH_USER_PATHS", "NO"),
        ("COPY_PHASE_STRIP", "YES"),
        ("DEBUG_INFORMATION_FORMAT", "\"dwarf-with-dsym\""),
        ("ENABLE_NS_ASSERTIONS", "NO"),
        ("IPHONEOS_DEPLOYMENT_TARGET", "16.0"),
        ("SDKROOT", "iphoneos"),
        ("SWIFT_OPTIMIZATION_LEVEL", "\"-O\""),
        ("SWIFT_VERSION", "5.0"),
        ("VALIDATE_PRODUCT", "YES"),
    ])
    target_debug = config("Debug", [
        ("CODE_SIGN_ENTITLEMENTS", "PelletTracker/PelletTracker.entitlements"),
        ("CODE_SIGN_STYLE", "Automatic"),
        ("CURRENT_PROJECT_VERSION", "1"),
        ("GENERATE_INFOPLIST_FILE", "NO"),
        ("INFOPLIST_FILE", "PelletTracker/Info.plist"),
        ("MARKETING_VERSION", "1.0"),
        ("PRODUCT_BUNDLE_IDENTIFIER", "com.pellettracker.PelletTracker"),
        ("PRODUCT_NAME", "\"$(TARGET_NAME)\""),
        ("SWIFT_EMIT_LOC_STRINGS", "NO"),
        ("SWIFT_VERSION", "5.0"),
        ("TARGETED_DEVICE_FAMILY", "\"1,2\""),
    ])
    target_release = config("Release", [
        ("CODE_SIGN_ENTITLEMENTS", "PelletTracker/PelletTracker.entitlements"),
        ("CODE_SIGN_STYLE", "Automatic"),
        ("CURRENT_PROJECT_VERSION", "1"),
        ("GENERATE_INFOPLIST_FILE", "NO"),
        ("INFOPLIST_FILE", "PelletTracker/Info.plist"),
        ("MARKETING_VERSION", "1.0"),
        ("PRODUCT_BUNDLE_IDENTIFIER", "com.pellettracker.PelletTracker"),
        ("PRODUCT_NAME", "\"$(TARGET_NAME)\""),
        ("SWIFT_EMIT_LOC_STRINGS", "NO"),
        ("SWIFT_VERSION", "5.0"),
        ("TARGETED_DEVICE_FAMILY", "\"1,2\""),
    ])

    project_config_list = p.add(
        "{isa = XCConfigurationList; buildConfigurations = (\n\t\t\t\t%s,\n\t\t\t\t%s,\n\t\t\t); "
        "defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; }" % (project_debug, project_release)
    )
    target_config_list = p.add(
        "{isa = XCConfigurationList; buildConfigurations = (\n\t\t\t\t%s,\n\t\t\t\t%s,\n\t\t\t); "
        "defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; }" % (target_debug, target_release)
    )

    # Project object (patch config list reference)
    project = p.add(
        "{isa = PBXProject; attributes = { LastUpgradeCheck = 1540; }; buildConfigurationList = %s; "
        "compatibilityVersion = \"Xcode 14.0\"; developmentRegion = en; hasScannedForEncodings = 0; "
        "knownRegions = (en, Base); mainGroup = %s; productRefGroup = %s /* Products */; projectDirPath = \"\"; "
        "projectRoot = \"\"; targets = (\n\t\t\t\t%s,\n\t\t\t); }"
        % (project_config_list, main_group, products_group, target)
    )
    p.objects[target] = p.objects[target].replace("TARGET_CONFIG_LIST", target_config_list)

    # Emit
    order = ["PBXBuildFile", "PBXFileReference", "PBXFrameworksBuildPhase", "PBXGroup",
             "PBXNativeTarget", "PBXProject", "PBXResourcesBuildPhase", "PBXSourcesBuildPhase",
             "XCBuildConfiguration", "XCConfigurationList"]
    lines = ["// !$*UTF8*$!", "{", "\tarchiveVersion = 1;", "\tclasses = {", "\t};",
             "\tobjectVersion = 56;", "\tobjects = {", ""]
    for isa in order:
        section = [(u, b) for u, b in p.objects.items() if ("isa = %s;" % isa) in b]
        if not section:
            continue
        lines.append("/* Begin %s section */" % isa)
        for u, b in sorted(section):
            lines.append("\t\t%s /* obj */ = %s;" % (u, b))
        lines.append("/* End %s section */" % isa)
        lines.append("")
    lines.append("\t};")
    lines.append("\trootObject = %s /* Project object */;" % project)
    lines.append("}")
    return "\n".join(lines) + "\n", p


def validate(text, project):
    defined = set(re.findall(r"^\t\t([0-9A-F]{24}) /\* obj \*/", text, re.M))
    referenced = set(re.findall(r"\b([0-9A-F]{24})\b", text)) - defined
    missing = referenced - set(project.objects.keys())
    if missing:
        print("MISSING UUIDS:", missing)
        return False
    if text.count("{") != text.count("}"):
        print("UNBALANCED BRACES")
        return False
    print("OK: %d objects, braces balanced" % len(project.objects))
    return True


if __name__ == "__main__":
    text, project = build()
    if not validate(text, project):
        sys.exit(1)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        f.write(text)
    print("wrote", OUT)
