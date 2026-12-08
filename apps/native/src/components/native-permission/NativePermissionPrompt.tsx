/**
 * 첫 실행에서 시스템 권한 요청을 열기 전 알림·위치 권한의 용도와 선택 가능 여부를 안내한다.
 * 승인·건너뛰기와 요청 상태는 상위 호스트가 관리하고, 큰 글자나 작은 화면에서는 안내를 스크롤할 수 있다.
 */
import { wearroomColors } from '../../theme/wearroomTheme'
import { Image, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native'
import type { InitialPermission } from '../../permissions/initialPermissionSequence'

interface PermissionPromptCopy {
  artwork: ImageSourcePropType
  title: string
  description: string
  action: string
}

const permissionPromptCopy: Record<InitialPermission, PermissionPromptCopy> = {
  notifications: {
    artwork: require('../../../assets/permission-notifications.png'),
    title: '작업이 끝나면 알려드릴게요',
    description: 'AI 작업이 끝났을 때 앱을 계속 보고 있지 않아도 알려드려요.',
    action: '알림 허용하기',
  },
  location: {
    artwork: require('../../../assets/permission-location.png'),
    title: '내 위치의 날씨로 추천받기',
    description: '현재 위치의 날씨를 플래너와 코디 추천에 사용해요. 앱을 사용하지 않을 때는 위치를 확인하지 않아요.',
    action: '위치 허용하기',
  },
}

interface NativePermissionPromptProps {
  permission: InitialPermission | null
  step: number
  totalSteps: number
  isRequesting: boolean
  error: string | null
  onAllow: () => void
  onSkip: () => void
}

export function NativePermissionPrompt({
  permission,
  step,
  totalSteps,
  isRequesting,
  error,
  onAllow,
  onSkip,
}: NativePermissionPromptProps) {
  const copy = permission ? permissionPromptCopy[permission] : null

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={onSkip}
      statusBarTranslucent
      transparent
      visible={copy !== null}
    >
      <SafeAreaView style={styles.backdrop}>
        <ScrollView contentContainerStyle={styles.scrollContent} bounces={false}>
          {copy ? (
            <View accessibilityViewIsModal style={styles.cardShadow}>
              <View style={styles.card}>
                <View style={styles.artwork}>
                  <Image accessible={false} source={copy.artwork} resizeMode="contain" style={styles.illustration} />
                  <Text accessibilityLabel={`총 ${totalSteps}단계 중 ${step}단계`} style={styles.progress}>
                    {step} / {totalSteps}
                  </Text>
                </View>
                <View style={styles.content}>
                  <Text accessibilityRole="header" lineBreakStrategyIOS="hangul-word" style={styles.title}>{copy.title}</Text>
                  <Text lineBreakStrategyIOS="hangul-word" style={styles.description}>{copy.description}</Text>
                  <View style={styles.optional}>
                    <View style={styles.optionalDot} />
                    <Text lineBreakStrategyIOS="hangul-word" style={styles.optionalNote}>선택 권한이에요. 나중에 설정에서 변경할 수 있어요.</Text>
                  </View>

                  {error ? (
                    <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                  ) : null}

                  <View style={styles.actions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: isRequesting, busy: isRequesting }}
                      disabled={isRequesting}
                      onPress={onAllow}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        pressed && styles.buttonPressed,
                        isRequesting && styles.buttonDisabled,
                      ]}
                    >
                      <Text style={styles.primaryButtonText}>{isRequesting ? '권한 확인 중…' : copy.action}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isRequesting}
                      accessibilityState={{ disabled: isRequesting }}
                      onPress={onSkip}
                      style={({ pressed }) => [
                        styles.secondaryButton,
                        pressed && styles.buttonPressed,
                        isRequesting && styles.buttonDisabled,
                      ]}
                    >
                      <Text style={styles.secondaryButtonText}>나중에</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: wearroomColors.backdrop,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 24,
  },
  cardShadow: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    backgroundColor: wearroomColors.surface,
    shadowColor: wearroomColors.ink,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 9,
  },
  card: {
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: wearroomColors.surface,
  },
  artwork: {
    minHeight: 124,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: wearroomColors.secondarySoft,
    paddingVertical: 18,
    paddingHorizontal: 24,
  },
  illustration: {
    width: 88,
    height: 88,
  },
  progress: {
    position: 'absolute',
    top: 18,
    right: 20,
    color: wearroomColors.secondary,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 14,
  },
  title: {
    color: wearroomColors.ink,
    fontSize: 25,
    fontWeight: '700',
    letterSpacing: -0.7,
    lineHeight: 33,
  },
  description: {
    marginTop: 12,
    color: wearroomColors.muted,
    fontSize: 16,
    lineHeight: 25,
    minHeight: 75,
  },
  optional: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: wearroomColors.line,
  },
  optionalDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
    backgroundColor: wearroomColors.secondary,
  },
  optionalNote: {
    flex: 1,
    color: wearroomColors.muted,
    fontSize: 13,
    lineHeight: 20,
  },
  error: {
    marginTop: 12,
    color: wearroomColors.danger,
    fontSize: 13,
    lineHeight: 20,
  },
  actions: {
    gap: 4,
    marginTop: 24,
  },
  primaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 54,
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: wearroomColors.ink,
  },
  primaryButtonText: {
    color: wearroomColors.surface,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  secondaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: wearroomColors.muted,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  buttonPressed: {
    opacity: 0.78,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
})
