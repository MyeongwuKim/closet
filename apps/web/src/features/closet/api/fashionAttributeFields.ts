/** 분류, 등록, 수정과 재조회에서 같은 추천용 속성을 보존한다. */
export const fashionAttributeFields = `
  fashionAttributes {
    layerRole silhouette pattern material texture warmth formality confidence
    ribbedCuffs ribbedHem ribbedNeckline
    necklineStyle frontOpeningStyle pocketStyle
    bottomLegShape bottomWaistStyle bottomFrontPleats
    primaryStyle secondaryStyles designType designDescription
    length shoulderType designComplexity visualWeight designDetails logoVisibility colorComposition
  }
`
