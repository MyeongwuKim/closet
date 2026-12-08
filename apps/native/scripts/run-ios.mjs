import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { confirmIosVersion } from './confirm-ios-version.mjs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { loadBuildEnvironment } from './build-environment.mjs'
import { renameIosProject, selectNamedIosWorkspace } from './rename-ios-project.mjs'
import { prebuildReleaseIos, publishDevWorkspace } from './prepare-release-ios.mjs'
import { syncXcodeEnvironment } from './xcode-environment.mjs'
import { runWithIosProvisioning } from './ios-provisioning.mjs'

const require = createRequire(import.meta.url)
const nativeRoot = fileURLToPath(new URL('..', import.meta.url))
const expoCli = require.resolve('expo/bin/cli')
const { variant, env, envFile } = loadBuildEnvironment(process.argv[2])
env.CLOSET_BUILD_PLATFORM = 'ios'
const device = process.argv.slice(3).includes('--device')
const simulator = process.argv.slice(3).includes('--simulator')
if (device && simulator) throw new Error('실기기와 시뮬레이터 빌드는 동시에 선택할 수 없습니다.')
const versions = JSON.parse(readFileSync(new URL('../app-versions.json', import.meta.url), 'utf8'))
const channel = variant.environment === 'production' ? 'prod' : 'dev'
const version = versions[channel].ios
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('iOS 앱 버전은 x.y.z 형식이어야 합니다.')
if (!await confirmIosVersion({ ...variant, version })) {
  console.log('빌드를 취소했습니다. app-versions.json의 버전을 수정한 뒤 다시 실행해주세요.')
  process.exit(0)
}
const isRelease = variant.environment !== 'local'
console.log(`wearroom 빌드: ${variant.name} / ${envFile} / ${isRelease ? 'Release' : 'Debug'}`)

/** 현재 Node와 선택한 환경을 자식 작업에 전달하며 실패한 빌드 단계에서 즉시 중단한다. */
function run(command, args, { refreshProvisioning = false, cwd = nativeRoot } = {}) {
  const spawn = refreshProvisioning ? runWithIosProvisioning : spawnSync
  const result = spawn(command, args, { cwd, env, encoding: 'utf8', stdio: 'inherit' })
  if (result.error) throw result.error
  if (['SIGINT', 'SIGTERM'].includes(result.signal) || [130, 143].includes(result.status)) {
    throw Object.assign(new Error('iOS 실행을 중단했습니다.'), { code: 'IOS_INTERRUPTED', exitCode: result.signal === 'SIGTERM' || result.status === 143 ? 143 : 130 })
  }
  if (result.status !== 0) throw new Error(`${command} 실행 실패 (${result.status ?? result.signal ?? 'unknown'})`)
}

const localIosRoot = path.join(nativeRoot, 'ios')
const iosRoot = isRelease ? path.join(nativeRoot, `ios-${channel}`) : localIosRoot

if (isRelease) env.CLOSET_IOS_ISOLATED_WEB_BUNDLE = '1'
run(process.execPath, [fileURLToPath(new URL('./sync-web-build.mjs', import.meta.url))])
const prebuild = (cwd) => run(process.execPath, [expoCli, 'prebuild', '--platform', 'ios', '--no-install'], { cwd })

if (isRelease) {
  prebuildReleaseIos({ nativeRoot, iosRoot, localIosRoot, prebuild })
  const project = readdirSync(iosRoot).find(name => name.endsWith('.xcodeproj'))
  if (!project) throw new Error('prebuild에서 iOS 프로젝트를 만들지 못했습니다.')
  const projectName = path.basename(project, '.xcodeproj').normalize('NFC')
  if (projectName !== variant.xcodeScheme) renameIosProject(iosRoot, projectName, variant.xcodeScheme)
  syncXcodeEnvironment(iosRoot, env)
  run('pod', ['install'], { cwd: iosRoot })
  const workspace = path.join(iosRoot, `${variant.xcodeScheme}.xcworkspace`)
  if (!existsSync(path.join(workspace, 'contents.xcworkspacedata'))) {
    throw new Error('CocoaPods가 Xcode 워크스페이스를 만들지 못했습니다.')
  }
  const openWorkspace = variant.environment === 'development'
    ? publishDevWorkspace(localIosRoot, variant.xcodeScheme)
    : workspace
  console.log(`Xcode 워크스페이스: ${path.relative(nativeRoot, openWorkspace)}`)
} else if (device || simulator) {
  // Metro 중단 시에도 finally에서 개발용 워크스페이스를 복원한다.
  const handleInterrupt = () => { process.exitCode = 130 }
  const handleTerminate = () => { process.exitCode = 143 }
  process.on('SIGINT', handleInterrupt)
  process.on('SIGTERM', handleTerminate)
  try {
    selectNamedIosWorkspace(iosRoot)
    const restoredDefaultProject = ['웨어룸(T)', '웨어룸', 'wearroomT'].some(name => renameIosProject(iosRoot, name, 'closet'))
    prebuild(nativeRoot)
    syncXcodeEnvironment(iosRoot, env)
    if (restoredDefaultProject) run('pod', ['install'], { cwd: iosRoot })
    // Expo 54는 명시한 Debug 구성에서 --no-bundler를 무시한다. 시뮬레이터는 기본 Debug 구성으로 설치만 한다.
    run(process.execPath, [expoCli, 'run:ios', '--scheme', variant.xcodeScheme, ...(device ? ['--configuration', 'Debug', '--device'] : ['--no-bundler'])], { refreshProvisioning: device })
  } catch (error) {
    if (error.code !== 'IOS_INTERRUPTED') throw error
    process.exitCode = error.exitCode
  } finally {
    process.off('SIGINT', handleInterrupt)
    process.off('SIGTERM', handleTerminate)
    if (existsSync(path.join(nativeRoot, 'ios-dev', '웨어룸(T).xcworkspace'))) {
      publishDevWorkspace(localIosRoot, '웨어룸(T)')
    }
  }
} else {
  run(process.execPath, [expoCli, 'start', '--dev-client', '--ios', '--scheme', variant.scheme])
}
