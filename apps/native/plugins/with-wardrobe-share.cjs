const fs = require('node:fs')
const path = require('node:path')
const { withXcodeProject, withEntitlementsPlist } = require('expo/config-plugins')

const TARGET_NAME = 'WearroomWardrobeShare'
const GROUP_KEY = 'com.apple.security.application-groups'
const SOURCE_FILES = ['WardrobeShareViewController.swift', 'SharedWardrobePhotoStore.swift']
const MODULE_ROOT = path.join(__dirname, '../modules/wardrobe-share')

function appGroupId(bundleIdentifier) {
  return `group.${bundleIdentifier}.wardrobe-share`
}

function extensionId(bundleIdentifier) {
  return `${bundleIdentifier}.wardrobe-share`
}

function escapeXml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function plist(body) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n${body}\n</dict></plist>\n`
}

/** prebuild로 생성하는 확장 타깃의 Swift 소스와 plist를 갱신한다. 실행 중인 앱이나 사용자 파일은 수정하지 않는다. */
function writeExtensionFiles(iosRoot, { bundleIdentifier, displayName }) {
  const directory = path.join(iosRoot, TARGET_NAME)
  fs.mkdirSync(directory, { recursive: true })
  fs.copyFileSync(path.join(MODULE_ROOT, 'ios-extension/WardrobeShareViewController.swift'), path.join(directory, SOURCE_FILES[0]))
  fs.copyFileSync(path.join(MODULE_ROOT, 'ios/SharedWardrobePhotoStore.swift'), path.join(directory, SOURCE_FILES[1]))
  fs.writeFileSync(path.join(directory, 'Info.plist'), plist(`
  <key>CFBundleDevelopmentRegion</key><string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleDisplayName</key><string>${escapeXml(displayName)}</string>
  <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key><string>XPC!</string>
  <key>CFBundleShortVersionString</key><string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key><string>$(CURRENT_PROJECT_VERSION)</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key><string>com.apple.share-services</string>
    <key>NSExtensionPrincipalClass</key><string>$(PRODUCT_MODULE_NAME).WardrobeShareViewController</string>
    <key>NSExtensionAttributes</key>
    <dict>
      <key>NSExtensionActivationRule</key>
      <dict>
        <key>NSExtensionActivationDictionaryVersion</key><integer>2</integer>
        <key>NSExtensionActivationSupportsImageWithMaxCount</key><integer>20</integer>
        <key>NSExtensionActivationSupportsWebURLWithMaxCount</key><integer>1</integer>
      </dict>
    </dict>
  </dict>
`))
  fs.writeFileSync(path.join(directory, 'WardrobeShare.entitlements'), plist(`<key>${GROUP_KEY}</key><array><string>${escapeXml(appGroupId(bundleIdentifier))}</string></array>`))
}

function settingsByName(project, target) {
  const list = project.pbxXCConfigurationList()[target.buildConfigurationList]
  const configs = project.pbxXCBuildConfigurationSection()
  return Object.fromEntries((list?.buildConfigurations ?? []).map(ref => {
    const cfg = configs[ref.value]
    return [cfg.name.replaceAll('"', ''), cfg.buildSettings]
  }))
}

/** 호스트 앱의 기존 타깃·서명을 유지하며 Share Extension 타깃을 한 번 추가하고 매 prebuild에서 채널별 ID와 앱 버전을 갱신한다. */
function syncWardrobeShareTarget(project, options) {
  const { bundleIdentifier, version, fallbackBuildNumber } = options
  const objects = project.hash.project.objects
  const nativeTargets = project.pbxNativeTargetSection()
  const host = project.getFirstTarget()
  if (String(host.firstTarget.productType).replaceAll('"', '') !== 'com.apple.product-type.application') {
    throw new Error('공유 확장을 연결할 앱 타깃을 확인할 수 없습니다.')
  }
  const existing = Object.entries(nativeTargets).find(([key, target]) =>
    !key.endsWith('_comment') && String(target.name).replaceAll('"', '') === TARGET_NAME)
  let extensionUuid
  let extension
  if (existing) {
    [extensionUuid, extension] = existing
  } else {
    objects.PBXTargetDependency ??= {}
    objects.PBXContainerItemProxy ??= {}
    const added = project.addTarget(TARGET_NAME, 'app_extension', TARGET_NAME, extensionId(bundleIdentifier))
    extensionUuid = added.uuid
    extension = added.pbxNativeTarget
    const sourcePhase = project.addBuildPhase(SOURCE_FILES.map(file => `${TARGET_NAME}/${file}`), 'PBXSourcesBuildPhase', 'Sources', extensionUuid)
    project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', extensionUuid)
    project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', extensionUuid)
    // 빌드 소스 파일을 메인 그룹에 넣어 Xcode에서 경로를 해석·표시할 수 있도록 한다.
    const rootGroup = objects.PBXGroup[project.getFirstProject().firstProject.mainGroup]
    for (const ref of sourcePhase.buildPhase.files) {
      const file = objects.PBXBuildFile[ref.value]
      rootGroup.children.push({ value: file.fileRef, comment: file.fileRef_comment })
    }
  }
  const hostSettings = settingsByName(project, host.firstTarget)
  for (const [name, settings] of Object.entries(settingsByName(project, extension))) {
    const source = hostSettings[name] ?? hostSettings.Release
    Object.assign(settings, {
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      CODE_SIGN_ENTITLEMENTS: `${TARGET_NAME}/WardrobeShare.entitlements`,
      CODE_SIGN_STYLE: source?.CODE_SIGN_STYLE ?? 'Automatic',
      CURRENT_PROJECT_VERSION: source?.CURRENT_PROJECT_VERSION ?? fallbackBuildNumber ?? '1',
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: `${TARGET_NAME}/Info.plist`,
      IPHONEOS_DEPLOYMENT_TARGET: source?.IPHONEOS_DEPLOYMENT_TARGET ?? '15.1',
      MARKETING_VERSION: version,
      PRODUCT_BUNDLE_IDENTIFIER: `"${extensionId(bundleIdentifier)}"`,
      PRODUCT_NAME: `"${TARGET_NAME}"`,
      SKIP_INSTALL: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: source?.TARGETED_DEVICE_FAMILY ?? '"1,2"',
      LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
    })
    if (source?.DEVELOPMENT_TEAM) settings.DEVELOPMENT_TEAM = source.DEVELOPMENT_TEAM
  }
  const attributes = project.getFirstProject().firstProject.attributes ??= {}
  const targetAttributes = attributes.TargetAttributes ??= {}
  const extensionAttributes = targetAttributes[extensionUuid] ??= {}
  if (targetAttributes[host.uuid]?.DevelopmentTeam) extensionAttributes.DevelopmentTeam = targetAttributes[host.uuid].DevelopmentTeam
  extensionAttributes.ProvisioningStyle = 'Automatic'

  // node-xcode가 만든 임베드 빌드 파일은 호스트의 PlugIns(13) 단계에 있어야 한다.
  const phases = host.firstTarget.buildPhases ?? []
  const copyIndex = phases.findIndex(ref => {
    const phase = objects.PBXCopyFilesBuildPhase?.[ref.value]
    return Number(phase?.dstSubfolderSpec) === 13
      && phase.files.some(fileRef => objects.PBXBuildFile[fileRef.value]?.fileRef === extension.productReference)
  })
  if (copyIndex < 0) throw new Error('공유 확장 임베드 단계를 확인할 수 없습니다.')
  const copyPhase = objects.PBXCopyFilesBuildPhase[phases[copyIndex].value]
  const embedded = copyPhase.files.find(ref => objects.PBXBuildFile[ref.value]?.fileRef === extension.productReference)
  objects.PBXBuildFile[embedded.value].settings = { ATTRIBUTES: ['RemoveHeadersOnCopy'] }

  // 앱 Info.plist 처리는 확장 복사가 먼저 완료되어야 한다. AdMob처럼 처리된 plist를 입력으로 읽는
  // 스크립트 뒤에 복사 단계가 있으면 Xcode 순환 의존성이 발생한다. 아직 Pod 스크립트가 생성되지 않은
  // 최초 prebuild와 재실행에서도 공유 확장 복사를 먼저 두고, 다른 단계들의 상대 순서는 유지한다.
  if (copyIndex > 0) phases.unshift(...phases.splice(copyIndex, 1))
  return project
}

/** 환경별 App Group과 확장 식별자를 앱 설정/EAS 서명 설정에 선언하고 네이티브 생성 시 타깃을 연결한다. */
function withWardrobeShare(config, { version }) {
  const bundleIdentifier = config.ios?.bundleIdentifier
  if (!bundleIdentifier) throw new Error('공유 확장을 등록할 iOS 식별자가 필요합니다.')
  const group = appGroupId(bundleIdentifier)
  const groups = config.ios.entitlements?.[GROUP_KEY] ?? []
  config.ios.entitlements = { ...config.ios.entitlements, [GROUP_KEY]: [...new Set([...groups, group])] }

  const extra = config.extra ??= {}
  const eas = extra.eas ??= {}
  const build = eas.build ??= {}
  const experimental = build.experimental ??= {}
  const ios = experimental.ios ??= {}
  ios.appExtensions = [
    ...(ios.appExtensions ?? []).filter(extension => extension.targetName !== TARGET_NAME),
    { targetName: TARGET_NAME, bundleIdentifier: extensionId(bundleIdentifier), entitlements: { [GROUP_KEY]: [group] } },
  ]

  config = withEntitlementsPlist(config, mod => {
    mod.modResults[GROUP_KEY] = [...new Set([...(mod.modResults[GROUP_KEY] ?? []), group])]
    return mod
  })
  return withXcodeProject(config, mod => {
    const options = {
      bundleIdentifier, displayName: config.name, version: version ?? config.version,
      fallbackBuildNumber: config.ios.buildNumber,
    }
    writeExtensionFiles(mod.modRequest.platformProjectRoot, options)
    mod.modResults = syncWardrobeShareTarget(mod.modResults, options)
    return mod
  })
}

module.exports = withWardrobeShare
module.exports.syncWardrobeShareTarget = syncWardrobeShareTarget
module.exports.writeExtensionFiles = writeExtensionFiles
