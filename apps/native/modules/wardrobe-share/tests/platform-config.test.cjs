const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const xcode = require(require.resolve('xcode', { paths: [require.resolve('expo/config-plugins')] }))
const { syncWardrobeShareTarget, writeExtensionFiles } = require('../../../plugins/with-wardrobe-share.cjs')
const { getAppVariant } = require('../../../config/appVariant.cjs')

/** 선택한 실제 iOS 생성 폴더에 의존하지 않고 Expo 앱 타깃의 최소 PBX 구조를 재현한다. */
function createProjectFixture() {
  const project = xcode.project('/dev/null')
  const host = {
    name: 'closet',
    isa: 'PBXNativeTarget',
    productType: '"com.apple.product-type.application"',
    buildConfigurationList: 'hostCfg',
    buildPhases: [],
    dependencies: [],
  }
  const objects = {
    PBXProject: { root: { mainGroup: 'rootGroup', productRefGroup: 'products', targets: [{ value: 'host', comment: 'closet' }], attributes: { TargetAttributes: { host: { DevelopmentTeam: 'EXISTING' } } } } },
    PBXGroup: { rootGroup: { children: [{ value: 'products', comment: 'Products' }] }, products: { name: 'Products', children: [] }, products_comment: 'Products' },
    PBXNativeTarget: { host, host_comment: 'closet' },
    XCConfigurationList: { hostCfg: { buildConfigurations: [{ value: 'debug', comment: 'Debug' }, { value: 'release', comment: 'Release' }] } },
    XCBuildConfiguration: {
      debug: { name: 'Debug', buildSettings: { DEVELOPMENT_TEAM: 'EXISTING', CURRENT_PROJECT_VERSION: '7', CODE_SIGN_STYLE: 'Automatic' } },
      release: { name: 'Release', buildSettings: { DEVELOPMENT_TEAM: 'EXISTING', CURRENT_PROJECT_VERSION: '8', CODE_SIGN_STYLE: 'Manual' } },
    },
    PBXBuildFile: {},
    PBXFileReference: {},
  }
  project.hash = { project: { rootObject: 'root', rootObject_comment: 'Project object', objects } }
  return { project, host, objects }
}

test('iOS 환경별 확장을 앱에 한 번만 추가하고 기존 서명·빌드 번호와 환경을 유지한다', () => {
  const { project, host, objects } = createProjectFixture()
  for (const [environment, version] of [['local', '1.0.0'], ['development', '1.0.1'], ['production', '1.2.3'], ['production', '1.2.4']]) {
    const bundleIdentifier = getAppVariant(environment).identifier
    syncWardrobeShareTarget(project, { bundleIdentifier, version, fallbackBuildNumber: '1' })
    assert.equal(objects.PBXProject.root.targets.length, 2)
    assert.equal(host.dependencies.length, 1)
    const extensionRef = objects.PBXProject.root.targets[1]
    const extension = objects.PBXNativeTarget[extensionRef.value]
    assert.match(extension.productType, /app-extension/)
    assert.equal(extension.buildPhases.length, 3)
    const extConfigs = objects.XCConfigurationList[extension.buildConfigurationList].buildConfigurations
      .map(ref => objects.XCBuildConfiguration[ref.value].buildSettings)
    assert.equal(extConfigs[0].DEVELOPMENT_TEAM, 'EXISTING')
    assert.equal(extConfigs[0].CURRENT_PROJECT_VERSION, '7')
    assert.equal(extConfigs[1].CURRENT_PROJECT_VERSION, '8')
    assert.equal(extConfigs[1].CODE_SIGN_STYLE, 'Manual')
    assert.equal(extConfigs[1].MARKETING_VERSION, version)
    assert.equal(extConfigs[1].PRODUCT_BUNDLE_IDENTIFIER, `"${bundleIdentifier}.wardrobe-share"`)
    assert.equal(extConfigs[1].APPLICATION_EXTENSION_API_ONLY, 'YES')
    assert.equal(objects.XCBuildConfiguration.release.buildSettings.CURRENT_PROJECT_VERSION, '8')
    const copy = host.buildPhases.map(ref => objects.PBXCopyFilesBuildPhase[ref.value]).find(Boolean)
    assert.equal(copy.dstSubfolderSpec, 13)
    assert.equal(copy.files.length, 1)
    assert.equal(objects.PBXBuildFile[copy.files[0].value].fileRef, extension.productReference)
    assert.deepEqual(objects.PBXBuildFile[copy.files[0].value].settings.ATTRIBUTES, ['RemoveHeadersOnCopy'])
  }
})

test('공유 확장 복사는 plist를 입력으로 읽는 기존·추가 CocoaPods 스크립트보다 먼저 실행된다', () => {
  const { project, host, objects } = createProjectFixture()
  const addPhase = (value, comment, section, phase, prepend = false) => {
    objects[section] ??= {}
    objects[section][value] = phase
    const reference = { value, comment }
    if (prepend) host.buildPhases.unshift(reference)
    else host.buildPhases.push(reference)
    return reference
  }
  const sources = addPhase('sources', 'Sources', 'PBXSourcesBuildPhase', { files: [] })
  const ads = addPhase('ads', '[CP-User] [RNGoogleMobileAds] Configuration', 'PBXShellScriptBuildPhase', {
    inputPaths: ['"$(BUILT_PRODUCTS_DIR)/$(INFOPLIST_PATH)"'],
  })
  const options = { bundleIdentifier: getAppVariant('local').identifier, version: '1.0.0' }
  syncWardrobeShareTarget(project, options)
  const extensionCopy = host.buildPhases[0]
  assert.equal(objects.PBXCopyFilesBuildPhase[extensionCopy.value].dstSubfolderSpec, 13)
  assert.deepEqual(host.buildPhases, [extensionCopy, sources, ads])

  // pod install이 추가 스크립트를 앞/뒤에 넣고 기존 복사 단계를 끝에 두는 경우에도 다음 prebuild에서 복구한다.
  const manifestCheck = addPhase('pods', '[CP] Check Pods Manifest.lock', 'PBXShellScriptBuildPhase', { inputPaths: ['Podfile.lock'] }, true)
  const anotherPlistScript = addPhase('plist', 'Read generated Info.plist', 'PBXShellScriptBuildPhase', {
    inputPaths: ['"$(TARGET_BUILD_DIR)/$(INFOPLIST_PATH)"'],
  })
  assert.ok(host.buildPhases.indexOf(extensionCopy) < host.buildPhases.indexOf(anotherPlistScript))
  host.buildPhases.push(...host.buildPhases.splice(host.buildPhases.indexOf(extensionCopy), 1))
  syncWardrobeShareTarget(project, options)
  syncWardrobeShareTarget(project, options)
  assert.deepEqual(host.buildPhases, [extensionCopy, manifestCheck, sources, ads, anotherPlistScript])
  assert.equal(host.dependencies.length, 1)
})

test('iOS 확장은 이미지와 웹 이미지 URL 공유를 등록하며 환경별 App Group과 앱 표시명을 사용한다', t => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'wearroom-share-'))
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }))
  for (const environment of ['local', 'development', 'production']) {
    const variant = getAppVariant(environment)
    writeExtensionFiles(temporary, { bundleIdentifier: variant.identifier, displayName: variant.name })
    const root = path.join(temporary, 'WearroomWardrobeShare')
    const info = fs.readFileSync(path.join(root, 'Info.plist'), 'utf8')
    assert.ok(info.includes(`<string>${variant.name}</string>`))
    assert.match(info, /com\.apple\.share-services/)
    assert.match(info, /NSExtensionActivationSupportsImageWithMaxCount<\/key><integer>20/)
    assert.match(info, /NSExtensionActivationDictionaryVersion<\/key><integer>2/)
    assert.match(info, /NSExtensionActivationSupportsWebURLWithMaxCount<\/key><integer>1/)
    assert.doesNotMatch(info, /TRUEPREDICATE|NSExtensionActivationSupportsText|NSExtensionActivationSupportsWebPageWithMaxCount/)
    const entitlements = fs.readFileSync(path.join(root, 'WardrobeShare.entitlements'), 'utf8')
    assert.ok(entitlements.includes(`<string>group.${variant.identifier}.wardrobe-share</string>`))
    assert.ok(fs.existsSync(path.join(root, 'WardrobeShareViewController.swift')))
    assert.ok(fs.existsSync(path.join(root, 'SharedWardrobePhotoStore.swift')))
  }
})

test('Android 공유 수신 매니페스트는 SEND/SEND_MULTIPLE 이미지에만 별도 Activity를 노출한다', () => {
  const manifest = fs.readFileSync(path.join(__dirname, '../android/src/main/AndroidManifest.xml'), 'utf8')
  assert.match(manifest, /android:name="expo\.modules\.wardrobeshare\.WardrobeShareActivity"/)
  assert.match(manifest, /android:exported="true"/)
  assert.match(manifest, /android:taskAffinity=""/)
  assert.doesNotMatch(manifest, /android:noHistory="true"/)
  assert.match(manifest, /android\.intent\.action\.SEND"/)
  assert.match(manifest, /android\.intent\.action\.SEND_MULTIPLE"/)
  assert.equal((manifest.match(/android:mimeType="image\/\*"/g) ?? []).length, 2)
  assert.doesNotMatch(manifest, /uses-permission|mimeType="\*\/\*"/)
})

test('Android 공유 수신 완료는 메인 앱을 열지 않고 안내한 뒤 종료한다', () => {
  const source = fs.readFileSync(path.join(__dirname, '../android/src/main/java/expo/modules/wardrobeshare/WardrobeShareActivity.kt'), 'utf8')
  assert.doesNotMatch(source, /getLaunchIntentForPackage|startActivity\(/)
  assert.match(source, /웨어룸을 열면 확인할 수 있어요/)
  assert.match(source, /Toast\.makeText\(applicationContext, message, Toast\.LENGTH_LONG\)\.show\(\)[\s\r\n]+finish\(\)/)
})
