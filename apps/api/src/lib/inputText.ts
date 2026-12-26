import { ServiceError } from '../graphql/errors.js'

/** 표시용 텍스트는 그대로 보존하되 제어문자를 거절한다. 메모에서는 탭과 줄바꿈을 허용한다. */
export function assertTextCharacters(value: string | null | undefined, code: string, multiline = false) {
  if (!value) return
  const text = multiline ? value.replace(/[\t\r\n]/g, '') : value
  if (/[\p{Cc}\p{Cs}]/u.test(text)) {
    throw new ServiceError('입력할 수 없는 문자가 있어요.', code)
  }
}
