import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import {
  captureWardrobePhoto,
  isNativeWebViewRuntime,
} from '../../../native-bridge'
import { createFileFromNativeWardrobePhoto } from '../utils/nativeWardrobePhoto'
import { isWardrobePhotoFile, type PreparedWardrobePhoto } from '../utils/wardrobePhotoCrop'

export type WardrobeImagePickerStep =
  | 'closed'
  | 'source'
  | 'capturing'
  | 'edit'

interface UseWardrobeImagePickerOptions {
  /** 플래너에서 첫 옷 등록으로 이동했을 때만 사진 추가창부터 보여준다. */
  initiallyOpen?: boolean
  onImagesPrepared: (photos: PreparedWardrobePhoto[]) => boolean
  onError: (message: string) => void
}

/** 웹과 앱의 사진 선택을 같은 자르기 화면에 연결하고, 편집을 확인한 사진만 분석에 전달한다. */
export function useWardrobeImagePicker({
  initiallyOpen = false,
  onImagesPrepared,
  onError,
}: UseWardrobeImagePickerOptions) {
  const isNativeApp = isNativeWebViewRuntime()
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)
  const albumInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  // 앨범을 여는 동안 추가 버튼의 중복 요청을 막고, 화면 이동 시 사진 응답을 폐기한다.
  const albumRequestRef = useRef<AbortController | null>(null)
  const isMountedRef = useRef(true)
  const [pickerStep, setPickerStep] =
    useState<WardrobeImagePickerStep>(initiallyOpen ? 'source' : 'closed')
  const [editingPhotos, setEditingPhotos] = useState<{ files: File[]; fromCamera: boolean } | null>(null)
  const restoreAddButtonFocus = useCallback(() => {
    window.requestAnimationFrame(() => {
      const opener = openerRef.current
      if (opener?.isConnected && !opener.disabled) opener.focus()
      else addButtonRef.current?.focus()
    })
  }, [])

  useEffect(() => {
    isMountedRef.current = true

    return () => {
      isMountedRef.current = false
      albumRequestRef.current?.abort()
      albumRequestRef.current = null
    }
  }, [])

  useEffect(() => {
    const albumInput = albumInputRef.current
    const cameraInput = cameraInputRef.current
    if (!albumInput || !cameraInput) return

    const handleCameraCancel = () => setPickerStep('source')
    const handleAlbumCancel = () => {
      if (isNativeApp) restoreAddButtonFocus()
    }
    albumInput.addEventListener('cancel', handleAlbumCancel)
    cameraInput.addEventListener('cancel', handleCameraCancel)
    return () => {
      albumInput.removeEventListener('cancel', handleAlbumCancel)
      cameraInput.removeEventListener('cancel', handleCameraCancel)
    }
  }, [isNativeApp, restoreAddButtonFocus])

  const acceptImages = (files: File[], fromCamera = false) => {
    if (files.length === 0) return false
    const valid = files.filter(isWardrobePhotoFile)
    if (valid.length === 0) {
      onError('10MB 이하의 JPEG, PNG, WEBP만 추가할 수 있어요.')
      return false
    }
    if (valid.length !== files.length) onError('일부 파일은 형식 또는 10MB 제한 때문에 제외했어요.')
    setEditingPhotos({ files: valid, fromCamera })
    setPickerStep('edit')
    return true
  }

  const captureWithNativeBridge = async () => {
    setPickerStep('capturing')

    try {
      const result = await captureWardrobePhoto()
      if (!isMountedRef.current) return

      if (result.status === 'cancelled') {
        setPickerStep('source')
        return
      }

      if (result.status === 'permission-denied') {
        onError(
          result.canAskAgain
            ? '사진 촬영을 사용하려면 카메라 접근을 허용해주세요.'
            : '설정에서 카메라 권한을 허용해주세요.',
        )
        setPickerStep('source')
        return
      }

      if (result.status === 'error') {
        onError(result.message || '카메라로 사진을 촬영하지 못했어요.')
        setPickerStep('source')
        return
      }

      if (!acceptImages([createFileFromNativeWardrobePhoto(result.asset)], true)) setPickerStep('source')
    } catch (error) {
      if (!isMountedRef.current) return

      onError(
        error instanceof Error
          ? error.message
          : '카메라를 열지 못했어요.',
      )
      setPickerStep('source')
    }
  }

  const startCameraCapture = () => {
    if (isNativeApp) {
      void captureWithNativeBridge()
      return
    }

    cameraInputRef.current?.click()
  }

  /** 클릭한 추가 버튼을 기억해 사진 추가창을 닫은 뒤 키보드 포커스를 돌려준다. */
  const openPicker = (opener = addButtonRef.current) => {
    if (albumRequestRef.current) return
    openerRef.current = opener
    setPickerStep('source')
  }

  const resetPicker = () => {
    setEditingPhotos(null)
    setPickerStep('closed')
    restoreAddButtonFocus()
  }

  const closePicker = resetPicker

  /** 앱에서 시스템 앨범을 열고 선택한 사진 묶음을 자르기 화면에 전달한다. */
  const chooseAlbum = async () => {
    if (albumRequestRef.current) return

    if (isNativeApp) setPickerStep('closed')
    const selectPhotos = isNativeApp ? window.ClosetNative?.selectWardrobePhotos : undefined
    if (!selectPhotos) {
      albumInputRef.current?.click()
      return
    }

    const request = new AbortController()
    albumRequestRef.current = request
    const files: File[] = []
    let accepted = false

    try {
      const result = await selectPhotos((photo) => {
        files.push(createFileFromNativeWardrobePhoto(photo))
      }, request.signal)
      if (request.signal.aborted || result.status === 'cancelled') return

      if (files.length === 0) {
        onError('선택한 사진을 추가하지 못했어요. 10MB 이하의 사진으로 다시 시도해주세요.')
        return
      }
      if (result.skippedCount > 0) {
        onError(`사진 ${result.skippedCount}장을 읽지 못해 제외했어요.`)
      }
      accepted = acceptImages(files)
    } catch {
      if (!request.signal.aborted) onError('앨범을 열거나 사진을 불러오지 못했어요.')
    } finally {
      if (albumRequestRef.current === request) {
        albumRequestRef.current = null
        if (!accepted) restoreAddButtonFocus()
      }
    }
  }

  const handleAlbumChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    const accepted = acceptImages(files)
    if (isNativeApp && !accepted) restoreAddButtonFocus()
  }

  const handleCameraChange = (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = Array.from(event.target.files ?? [])
    event.target.value = ''

    if (!file) {
      setPickerStep('source')
      return
    }

    if (!acceptImages([file], true)) setPickerStep('source')
  }

  const retakePhoto = () => {
    setEditingPhotos(null)
    setPickerStep('source')
    startCameraCapture()
  }

  const analyzeEditedPhotos = (photos: PreparedWardrobePhoto[]) => {
    if (onImagesPrepared(photos)) resetPicker()
  }

  return {
    isNativeApp,
    addButtonRef,
    albumInputRef,
    cameraInputRef,
    editingPhotos,
    pickerStep,
    openPicker,
    closePicker,
    chooseAlbum,
    acceptImages,
    startCameraCapture,
    handleAlbumChange,
    handleCameraChange,
    retakePhoto,
    analyzeEditedPhotos,
  }
}
